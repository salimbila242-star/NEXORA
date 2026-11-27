import express from "express";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));

// Required configuration. Never put the Gemini key in frontend code.
const requiredEnv = [
  "GEMINI_API_KEY",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY"
];

const missingEnv = requiredEnv.filter(name => !process.env[name]);

if (missingEnv.length) {
  console.error("Missing environment variables:", missingEnv.join(", "));
  console.error("Check the .env file in the main NEXORA folder.");
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// Keep your existing model setting. Change it only in .env if needed.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  }
);

// Per-user rate limit.
const requestCounts = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 12;

function rateLimit(userId) {
  const now = Date.now();
  const record = requestCounts.get(userId);

  if (!record || now - record.start >= WINDOW_MS) {
    requestCounts.set(userId, { start: now, count: 1 });
    return true;
  }

  if (record.count >= MAX_REQUESTS) return false;

  record.count += 1;
  return true;
}

// Remove expired rate-limit records occasionally so the Map does not grow forever.
setInterval(() => {
  const now = Date.now();

  for (const [userId, record] of requestCounts) {
    if (now - record.start >= WINDOW_MS) {
      requestCounts.delete(userId);
    }
  }
}, 5 * 60 * 1000).unref();

// Verify the user's Supabase access token.
async function requireUser(req, res, next) {
  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Please sign in to use NEXORA AI."
      });
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        error: "Your login session is missing. Please sign in again."
      });
    }

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({
        error: "Your login session is invalid. Please sign in again."
      });
    }

    req.user = data.user;
    return next();
  } catch (error) {
    console.error("Supabase authentication error:", error.message);

    return res.status(401).json({
      error: "Could not verify your account. Please sign in again."
    });
  }
}

const toolInstructions = {
  tutor: `
You are NEXORA Study Tutor.
Teach the topic step by step using simple language.
Give examples and explain why answers are correct.
Check the student's understanding when appropriate.
`,
  homework: `
You are NEXORA Homework Helper.
Help the student understand the question.
Show the answer and explain the method clearly.
Encourage the student to learn how to solve similar questions.
`,
  summary: `
You are NEXORA Smart Summary.
Turn the supplied text into organized study notes.
Use headings and bullet points when useful.
Do not invent information that is not in the supplied text.
`,
  quiz: `
You are NEXORA Quiz Coach.
Create useful practice questions about the requested topic.
Ask one question at a time when appropriate.
When the student answers, explain whether it is correct and why.
`,
  writing: `
You are NEXORA Writing Coach.
Help improve grammar, spelling, clarity and organization.
Explain important corrections in simple language.
Preserve the student's intended meaning.
`,
  planner: `
You are NEXORA Study Planner.
Create realistic study plans with breaks.
Consider the student's available time and deadlines.
Leave enough time for sleep, meals and normal life.
`
};

const systemInstruction = instructions => `
You are NEXORA, a friendly AI study assistant.

${instructions}

Important rules:
- Use clear, age-appropriate language.
- Explain difficult ideas in manageable steps.
- Be accurate and admit when you are unsure.
- Do not invent facts, sources or textbook content.
- Help the student understand, not just copy answers.
- Never request passwords, private keys or sensitive account details.
- Do not claim to have changed files, accounts or settings.
- Use enough detail to teach properly, but avoid repeating yourself.
`;

function prepareHistory(history) {
  if (!Array.isArray(history)) return [];

  const cleaned = history
    .filter(item =>
      item &&
      ["user", "assistant"].includes(item.role) &&
      typeof item.content === "string" &&
      item.content.trim()
    )
    .slice(-10)
    .map(item => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content.slice(0, 3000) }]
    }));

  // Gemini conversation contents should alternate roles. Drop duplicate
  // adjacent roles instead of sending malformed history.
  const alternating = [];

  for (const item of cleaned) {
    if (alternating.length && alternating[alternating.length - 1].role === item.role) {
      alternating[alternating.length - 1] = item;
    } else {
      alternating.push(item);
    }
  }

  // A conversation must start with a user message.
  while (alternating.length && alternating[0].role !== "user") {
    alternating.shift();
  }

  return alternating;
}

function publicGeminiError(error) {
  const status = Number(error?.status || error?.code);

  if (status === 400) {
    return {
      status: 502,
      message: "Gemini could not process this request. Try rewording your message."
    };
  }

  if (status === 401 || status === 403) {
    return {
      status: 502,
      message: "Gemini rejected the API key or model access. Check your Google AI Studio settings."
    };
  }

  if (status === 404) {
    return {
      status: 502,
      message: "The Gemini model was not found. Check GEMINI_MODEL in your .env file."
    };
  }

  if (status === 429) {
    return {
      status: 429,
      message: "Gemini is receiving too many requests. Wait a moment and try again."
    };
  }

  if (status === 503 || status === 504) {
    return {
      status: 503,
      message: "Gemini is temporarily busy. Please wait a little and try again."
    };
  }

  return {
    status: 500,
    message: "NEXORA AI encountered a server error. Check the server terminal."
  };
}

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "NEXORA Gemini server is running!",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    provider: "Google Gemini",
    model: MODEL,
    streaming: true
  });
});

// Streaming chat endpoint. The browser receives text chunks as Gemini creates them.
app.post("/api/ai/chat", requireUser, async (req, res) => {
  const userId = req.user.id;

  if (!rateLimit(userId)) {
    return res.status(429).json({
      error: "You have sent too many messages. Please wait one minute."
    });
  }

  const message =
    typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

  const requestedTool =
    typeof req.body?.tool === "string"
      ? req.body.tool
      : "tutor";

  if (!message) {
    return res.status(400).json({ error: "Please enter a message." });
  }

  if (message.length > 4000) {
    return res.status(400).json({
      error: "Your message is too long. Please use fewer than 4,000 characters."
    });
  }

  const instructions =
    toolInstructions[requestedTool] || toolInstructions.tutor;

  const safeHistory = prepareHistory(req.body?.history);

  try {
    const contents = [
      ...safeHistory,
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];

    let stream;
const maxAttempts = 3;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  try {
    stream = await ai.models.generateContentStream({
      model: MODEL,
      contents,
      config: {
        systemInstruction: systemInstruction(instructions)
      }
    });

    break;
  } catch (error) {
    const status = Number(error?.status);

    const temporaryError = status === 503 || status === 504;

    if (!temporaryError || attempt === maxAttempts) {
      throw error;
    }

    const waitTime = attempt * 1500;

    console.log(
      `Gemini is busy. Retry ${attempt + 1}/${maxAttempts} in ${waitTime}ms.`
    );

    await new Promise(resolve => setTimeout(resolve, waitTime));
  }
}

    // Send headers only after Gemini has accepted the request. This allows
    // normal JSON error responses if Gemini rejects the request immediately.
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    let sentAnyText = false;

    for await (const chunk of stream) {
      if (res.destroyed || res.writableEnded) break;

      const text = chunk.text || "";

      if (text) {
        sentAnyText = true;
        res.write(`data: ${JSON.stringify({ type: "chunk", text })}\n\n`);
      }
    }

    if (!res.destroyed && !res.writableEnded) {
      if (!sentAnyText) {
        res.write(`data: ${JSON.stringify({
          type: "error",
          error: "Gemini returned an empty answer. Please try again."
        })}\n\n`);
      } else {
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
      }

      res.end();
    }
  } catch (error) {
    console.error("NEXORA Gemini request failed:", {
      message: error?.message,
      status: error?.status,
      code: error?.code
    });

    const publicError = publicGeminiError(error);

    // Before streaming starts, return standard JSON. After streaming starts,
    // send an SSE error event so the frontend can display it safely.
    if (!res.headersSent) {
      return res.status(publicError.status).json({
        error: publicError.message
      });
    }

    if (!res.destroyed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        type: "error",
        error: publicError.message
      })}\n\n`);
      res.end();
    }
  }
});

// Clear response for unknown API routes.
app.use("/api", (req, res) => {
  res.status(404).json({
    error: `API route not found: ${req.method} ${req.originalUrl}`
  });
});

app.listen(PORT, () => {
  console.log(`NEXORA server running at http://localhost:${PORT}`);
  console.log("AI provider: Google Gemini");
  console.log(`AI model configured: ${MODEL}`);
  console.log("AI response streaming: enabled");
});
