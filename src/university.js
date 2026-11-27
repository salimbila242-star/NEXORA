
function readItems(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatDate(value) {
  if (!value) return "Date not set";

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function makeListItem(icon, title, detail) {
  return `
    <div class="uni-list-item">
      <div class="uni-list-icon">${icon}</div>
      <div class="uni-list-copy">
        <strong>${safeText(title)}</strong>
        <span>${safeText(detail)}</span>
      </div>
    </div>
  `;
}

export function enhanceUniversityPage(page) {
  if (page !== "Dashboard") return;

  const container = document.querySelector("#page-content");
  if (!container) return;

  const notes = readItems("nexora-notes");
  const assignments = readItems("nexora-assignments");
  const events = readItems("nexora-events");

  const completed = assignments.filter(item => item.completed).length;
  const pending = assignments.filter(item => !item.completed);
  const completion = assignments.length
    ? Math.round((completed / assignments.length) * 100)
    : 0;

  const today = new Date();
  const todayLabel = today.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  });

  const upcoming = [
    ...pending.map(item => ({
      title: item.title,
      date: item.dueDate,
      detail: `${item.subject || "Assignment"} · ${item.priority || "Normal"} priority`
    })),
    ...events.map(item => ({
      title: item.title,
      date: item.date,
      detail: item.type || "Event"
    }))
  ]
    .filter(item => item.date && item.date >= today.toLocaleDateString("en-CA"))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 5);

  const recentNotes = notes.slice(0, 4);

  container.innerHTML = `
    <div class="uni-dashboard">

      <section class="uni-hero">
        <div>
          <span class="uni-eyebrow">NEXORA UNIVERSITY · YOUR LEARNING SPACE</span>
          <h1>Your next chapter<br>starts here.</h1>
          <p>
            Keep learning, stay organized and make progress one day at a time.
            Your study journey continues today.
          </p>
          <div class="uni-eyebrow" style="margin-top:18px;">
            ${safeText(todayLabel)}
          </div>
        </div>

        <div class="uni-hero-art" aria-hidden="true">✦</div>
      </section>

      <div class="uni-section-heading">
        <h3>Your overview</h3>
        <span>Live from your workspace</span>
      </div>

      <section class="uni-stats">
        <article class="uni-stat">
          <div class="uni-stat-top">
            <span class="uni-stat-icon purple">✓</span>
            <small>YOUR PROGRESS</small>
          </div>
          <h2>${completed}</h2>
          <p>Completed assignments</p>
        </article>

        <article class="uni-stat">
          <div class="uni-stat-top">
            <span class="uni-stat-icon cyan">▤</span>
            <small>YOUR KNOWLEDGE</small>
          </div>
          <h2>${notes.length}</h2>
          <p>Saved study notes</p>
        </article>

        <article class="uni-stat">
          <div class="uni-stat-top">
            <span class="uni-stat-icon green">◷</span>
            <small>STAY ON TRACK</small>
          </div>
          <h2>${pending.length}</h2>
          <p>Pending assignments</p>
        </article>
      </section>

      <div class="uni-section-heading">
        <h3>Your study workspace</h3>
        <span>Everything in one place</span>
      </div>

      <section class="uni-dashboard-grid">

        <article class="uni-panel">
          <h3>Upcoming schedule</h3>
          <p class="uni-panel-subtitle">
            Your next assignments and important dates
          </p>

          <div class="uni-list">
            ${
              upcoming.length
                ? upcoming.map(item =>
                    makeListItem("◷", item.title,
                      `${formatDate(item.date)} · ${item.detail}`)
                  ).join("")
                : `<div class="uni-empty">
                     You're all clear! Add an assignment or calendar event
                     and it will appear here.
                   </div>`
            }
          </div>
        </article>

        <article class="uni-panel">
          <h3>Assignment progress</h3>
          <p class="uni-panel-subtitle">
            Keep moving forward, one task at a time
          </p>

          <div style="display:flex;align-items:baseline;gap:8px;">
            <strong style="font-size:38px;color:white;">
              ${completion}%
            </strong>
            <span style="font-size:12px;color:var(--uni-muted);">
              completed
            </span>
          </div>

          <div class="uni-progress-track">
            <div class="uni-progress-fill"
              data-progress="${completion}%"></div>
          </div>

          <div class="uni-progress-label">
            <span>${completed} completed</span>
            <span>${pending.length} remaining</span>
          </div>

          <div style="margin-top:24px;">
            <div class="uni-list">
              ${
                pending.slice(0, 3).map(item =>
                  makeListItem("📚", item.title,
                    `${item.subject || "Assignment"} · Due ${formatDate(item.dueDate)}`)
                ).join("") ||
                `<div class="uni-empty">
                   No pending assignments. Great work!
                 </div>`
              }
            </div>
          </div>
        </article>

      </section>

      <div class="uni-section-heading">
        <h3>Continue your journey</h3>
        <span>Quick access</span>
      </div>

      <section class="uni-quick-links">
        <button class="uni-quick-link" data-university-page="My Notes">
          <span>✎</span>
          <strong>My Notes</strong>
          <small>Save your knowledge</small>
        </button>

        <button class="uni-quick-link" data-university-page="Assignments">
          <span>✓</span>
          <strong>Assignments</strong>
          <small>Manage your schoolwork</small>
        </button>

        <button class="uni-quick-link" data-university-page="Calendar">
          <span>▦</span>
          <strong>Calendar</strong>
          <small>Plan your schedule</small>
        </button>

        <button class="uni-quick-link" data-university-page="Focus Mode">
          <span>◷</span>
          <strong>Focus Studio</strong>
          <small>Make time for learning</small>
        </button>
      </section>

      <section class="uni-panel">
        <h3>Recently saved notes</h3>
        <p class="uni-panel-subtitle">
          Pick up where you left off
        </p>

        <div class="uni-list">
          ${
            recentNotes.length
              ? recentNotes.map(note =>
                  makeListItem("✎", note.title, "Saved study note")
                ).join("")
              : `<div class="uni-empty">
                   Your first study note is waiting to be created.
                 </div>`
          }
        </div>
      </section>

    </div>
  `;

  const progress = container.querySelector(".uni-progress-fill");
  if (progress) {
    requestAnimationFrame(() => {
      progress.style.width = progress.dataset.progress;
    });
  }

  container.querySelectorAll("[data-university-page]").forEach(button => {
    button.addEventListener("click", () => {
      const target = button.dataset.universityPage;
      const navLink = document.querySelector(
        `.nav-item[data-page="${target}"]`
      );

      if (navLink) navLink.click();
    });
  });
}
