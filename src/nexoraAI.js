import { supabase } from "./supabaseClient.js";

const HISTORY_KEY = "nexora-ai-history";

const tools = [
  { id: "tutor", label: "📚 Study Tutor", prompt: "Explain this topic step by step:" },
  { id: "homework", label: "✏️ Homework", prompt: "Help me understand and solve this homework question. Explain how:" },
  { id: "summary", label: "📝 Summarize", prompt: "Summarize this text into clear study notes:" },
  { id: "quiz", label: "🧠 Make a Quiz", prompt: "Create a practice quiz about:" },
  { id: "writing", label: "✍️ Writing Help", prompt: "Help me improve this writing and explain the corrections:" },
  { id: "planner", label: "📅 Study Planner", prompt: "Help me make a realistic study plan for:" }
];

let activeTool = "tutor";
let messages = loadHistory();
let isSending = false;

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");

    if (!Array.isArray(saved)) return [];

    return saved
      .filter(item =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string"
      )
      .slice(-60);
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
  } catch (error) {
    console.error("Could not save NEXORA AI history:", error);
  }
}

function escapeAIText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatAIText(value) {
  return escapeAIText(value)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function selectedTool() {
  return tools.find(tool => tool.id === activeTool) || tools[0];
}

function renderMessages() {
  const area = document.querySelector("#nexora-ai-messages");
  if (!area) return;

  if (!messages.length) {
    area.innerHTML = `
      <div class="nexora-ai-welcome">
        <div class="nexora-ai-orb">✦</div>
        <h2>Welcome to NEXORA AI</h2>
        <p>Your personal learning assistant. Ask a question or choose a tool to get started.</p>
      </div>
    `;
    return;
  }

  area.innerHTML = messages.map(message => `
    <article class="nexora-ai-message ${message.role === "user" ? "user" : "assistant"}">
      <div class="nexora-ai-message-name">
        ${message.role === "user" ? "You" : "✦ NEXORA AI"}
      </div>
      <div class="nexora-ai-message-text">
        ${formatAIText(message.content)}
      </div>
    </article>
  `).join("");

  area.scrollTop = area.scrollHeight;
}

function renderToolButtons() {
  const area = document.querySelector("#nexora-ai-tools");
  if (!area) return;

  area.innerHTML = tools.map(tool => `
    <button
      type="button"
      class="nexora-ai-tool ${activeTool === tool.id ? "active" : ""}"
      data-ai-tool="${tool.id}"
      ${isSending ? "disabled" : ""}
    >
      ${tool.label}
    </button>
  `).join("");
}

function addMessage(role, content) {
  const message = {
    role,
    content,
    time: new Date().toISOString()
  };

  messages.push(message);
  messages = messages.slice(-60);
  saveHistory();
  renderMessages();

  return message;
}

function showTyping(show) {
  const area = document.querySelector("#nexora-ai-typing");
  if (area) area.hidden = !show;
}

function setSending(value) {
  isSending = value;

  const sendButton = document.querySelector("#nexora-ai-send");
  const input = document.querySelector("#nexora-ai-input");

  if (sendButton) {
    sendButton.disabled = value;
    sendButton.textContent = value ? "Generating..." : "Send ✦";
  }

  if (input) input.disabled = value;

  renderToolButtons();
}

function appendStreamText(messageElement, text) {
  if (!messageElement) return;

  // textContent prevents streamed model output from being interpreted as HTML.
  messageElement.textContent += text;

  const area = document.querySelector("#nexora-ai-messages");
  if (area) area.scrollTop = area.scrollHeight;
}

async function readError(response) {
  const data = await response.json().catch(() => ({}));
  return data.error || `The AI server returned error ${response.status}.`;
}

async function sendMessage(text) {
  const question = String(text || "").trim();

  if (!question || isSending) return;

  if (question.length > 4000) {
    addMessage("assistant", "Your message is too long. Please keep it under 4,000 characters.");
    return;
  }

  const tool = selectedTool();
  const fullQuestion = tool.id === "tutor"
    ? question
    : `${tool.prompt}\n\n${question}`;

  // Capture history before adding the new question.
  const previousHistory = messages.slice(-10).map(item => ({
    role: item.role,
    content: item.content
  }));

  addMessage("user", question);

  const input = document.querySelector("#nexora-ai-input");
  if (input) input.value = "";

  setSending(true);
  showTyping(true);

  let assistantMessage = null;
  let assistantTextElement = null;

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    const accessToken = sessionData?.session?.access_token;

    if (sessionError || !accessToken) {
      throw new Error("Your session has expired. Please sign out and sign in again.");
    }

    const response = await fetch("/api/ai/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${accessToken}`,
        "Accept": "text/event-stream"
      },
      body: JSON.stringify({
        message: fullQuestion,
        tool: tool.id,
        history: previousHistory
      })
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("The AI endpoint was not found. Restart the NEXORA server and Vite website.");
      }

      if (response.status === 401) {
        throw new Error("Your login session is not valid. Please sign out and sign in again.");
      }

      throw new Error(await readError(response));
    }

    if (!response.body) {
      throw new Error("Your browser does not support streaming responses. Try updating your browser.");
    }

    // Create the assistant bubble immediately. Text will appear inside it.
    assistantMessage = {
      role: "assistant",
      content: "",
      time: new Date().toISOString()
    };

    messages.push(assistantMessage);
    messages = messages.slice(-60);
    saveHistory();

    const area = document.querySelector("#nexora-ai-messages");
    const article = document.createElement("article");
    article.className = "nexora-ai-message assistant";

    const name = document.createElement("div");
    name.className = "nexora-ai-message-name";
    name.textContent = "✦ NEXORA AI";

    assistantTextElement = document.createElement("div");
    assistantTextElement.className = "nexora-ai-message-text";

    article.append(name, assistantTextElement);
    area?.appendChild(article);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let receivedDone = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() || "";

      for (const eventText of events) {
        const dataLine = eventText
          .split("\n")
          .find(line => line.startsWith("data:"));

        if (!dataLine) continue;

        let event;

        try {
          event = JSON.parse(dataLine.slice(5).trim());
        } catch {
          continue;
        }

        if (event.type === "chunk" && typeof event.text === "string") {
          assistantMessage.content += event.text;
          appendStreamText(assistantTextElement, event.text);
        }

        if (event.type === "error") {
          throw new Error(event.error || "The AI stream stopped unexpectedly.");
        }

        if (event.type === "done") {
          receivedDone = true;
        }
      }
    }

    // Process a final event that may not have ended with a blank line.
    buffer += decoder.decode();

    if (buffer.trim()) {
      const dataLine = buffer.split("\n").find(line => line.startsWith("data:"));

      if (dataLine) {
        try {
          const event = JSON.parse(dataLine.slice(5).trim());

          if (event.type === "error") {
            throw new Error(event.error || "The AI stream stopped unexpectedly.");
          }

          if (event.type === "chunk" && typeof event.text === "string") {
            assistantMessage.content += event.text;
            appendStreamText(assistantTextElement, event.text);
          }

          if (event.type === "done") receivedDone = true;
        } catch (error) {
          if (error instanceof Error && error.message !== "Unexpected end of JSON input") {
            throw error;
          }
        }
      }
    }

    if (!assistantMessage.content.trim()) {
      throw new Error("Gemini returned an empty answer. Please try again.");
    }

    // Save the complete answer and apply the existing bold/newline formatting.
    saveHistory();
    renderMessages();

    if (!receivedDone) {
      console.warn("NEXORA stream ended without a completion event.");
    }
  } catch (error) {
    console.error("NEXORA AI request failed:", error);

    if (assistantMessage) {
      if (assistantMessage.content.trim()) {
        assistantMessage.content += "\n\n[The response was interrupted. Please try again if anything is missing.]";
      } else {
        assistantMessage.content = `I couldn't complete that request.\n\n${error.message}`;
      }

      saveHistory();
      renderMessages();
    } else {
      addMessage(
        "assistant",
        `I couldn't complete that request.\n\n${error.message}\n\nYour message is still saved in this chat.`
      );
    }
  } finally {
    showTyping(false);
    setSending(false);
    document.querySelector("#nexora-ai-input")?.focus();
  }
}

export function renderNexoraAI(container) {
  container.innerHTML = `
    <section class="nexora-ai-layout">

      <div class="nexora-ai-heading">
        <div>
          <span class="welcome-tag">YOUR PERSONAL AI STUDY PARTNER</span>
          <h1>✦ NEXORA AI</h1>
          <p>Learn better, understand more and make progress.</p>
        </div>

        <button id="nexora-ai-clear" class="icon-button" type="button">
          Clear chat
        </button>
      </div>

      <div class="nexora-ai-tool-panel">
        <h3>What do you want help with?</h3>
        <div id="nexora-ai-tools" class="nexora-ai-tools"></div>
      </div>

      <div class="nexora-ai-chat-panel">
        <div class="nexora-ai-chat-header">
          <div>
            <strong>✦ NEXORA AI Assistant</strong>
            <p>Your learning conversation</p>
          </div>
          <span class="nexora-ai-status">Study mode</span>
        </div>

        <div id="nexora-ai-messages" class="nexora-ai-messages"></div>

        <div id="nexora-ai-typing" class="nexora-ai-typing" hidden>
          NEXORA AI is connecting...
        </div>

        <form id="nexora-ai-form" class="nexora-ai-form">
          <textarea
            id="nexora-ai-input"
            placeholder="Ask a question, paste homework or enter a topic..."
            rows="3"
            maxlength="4000"
            required
          ></textarea>

          <div class="nexora-ai-form-bottom">
            <small>Answers appear as NEXORA generates them.</small>
            <button id="nexora-ai-send" class="primary-button" type="submit">
              Send ✦
            </button>
          </div>
        </form>
      </div>

      <p class="nexora-ai-disclaimer">
        AI can make mistakes. Check important school answers with your teacher or textbook.
      </p>
    </section>
  `;

  activeTool = "tutor";
  renderToolButtons();
  renderMessages();

  container.querySelector("#nexora-ai-form").addEventListener("submit", event => {
    event.preventDefault();

    const input = container.querySelector("#nexora-ai-input");
    sendMessage(input.value);
  });

  container.querySelector("#nexora-ai-tools").addEventListener("click", event => {
    const button = event.target.closest("[data-ai-tool]");

    if (!button || isSending) return;

    activeTool = button.dataset.aiTool;
    renderToolButtons();
  });

  container.querySelector("#nexora-ai-clear").addEventListener("click", () => {
    if (isSending) {
      alert("Please wait until NEXORA finishes the current answer.");
      return;
    }

    if (!confirm("Clear your NEXORA AI conversation on this device?")) return;

    messages = [];
    saveHistory();
    renderMessages();
  });
}
