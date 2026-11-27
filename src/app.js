
import './nexoraUpgrade.js'
import './style.css'
import './university.css'
import './nexora-reference.css'
import { enhanceUniversityPage } from './university.js'

import { Calendar } from '@fullcalendar/core'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'

// =====================================================
// NEXORA — MAIN APPLICATION
// =====================================================

const STORAGE_KEYS = {
  notes: 'nexora-notes',
  assignments: 'nexora-assignments',
  events: 'nexora-events',
  focusSessions: 'nexora-focus-sessions'
}

const $ = (selector, parent = document) =>
  parent.querySelector(selector)

const $$ = (selector, parent = document) =>
  [...parent.querySelectorAll(selector)]

function safeLoad(key, fallback = []) {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return fallback

    const parsed = JSON.parse(stored)
    return Array.isArray(fallback) && !Array.isArray(parsed)
      ? fallback
      : parsed
  } catch (error) {
    console.error(`NEXORA could not load ${key}:`, error)
    return fallback
  }
}

function safeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (error) {
    console.error(`NEXORA could not save ${key}:`, error)
    showToast('Could not save your changes. Check your browser storage.')
    return false
  }
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character])
}

function localDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function formatDate(value) {
  if (!value) return 'Date not set'

  // Avoid timezone shifting for YYYY-MM-DD values.
  const parts = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/)

  if (parts) {
    const date = new Date(
      Number(parts[1]),
      Number(parts[2]) - 1,
      Number(parts[3])
    )

    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return String(value)
  }

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

// =====================================================
// TOAST NOTIFICATIONS
// =====================================================

let toastTimeout = null

function showToast(message) {
  let toast = $('#nexora-toast')

  if (!toast) {
    toast = document.createElement('div')
    toast.id = 'nexora-toast'

    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '25px',
      left: '50%',
      transform: 'translateX(-50%) translateY(15px)',
      zIndex: '99999',
      padding: '13px 20px',
      borderRadius: '12px',
      color: '#fff',
      background: 'rgba(25, 27, 48, .96)',
      border: '1px solid rgba(160, 130, 255, .35)',
      boxShadow: '0 12px 35px rgba(0,0,0,.3)',
      fontSize: '13px',
      opacity: '0',
      transition: 'opacity .2s ease, transform .2s ease',
      maxWidth: '90vw',
      textAlign: 'center'
    })

    document.body.appendChild(toast)
  }

  toast.textContent = message
  toast.style.opacity = '1'
  toast.style.transform = 'translateX(-50%) translateY(0)'

  clearTimeout(toastTimeout)

  toastTimeout = setTimeout(() => {
    toast.style.opacity = '0'
    toast.style.transform = 'translateX(-50%) translateY(15px)'
  }, 2600)
}

// =====================================================
// LOAD SAVED DATA
// =====================================================

let notes = safeLoad(STORAGE_KEYS.notes)
let assignments = safeLoad(STORAGE_KEYS.assignments)
let calendarEvents = safeLoad(STORAGE_KEYS.events)

let editingNoteId = null
let calendarInstance = null

function saveNotes() {
  return safeSave(STORAGE_KEYS.notes, notes)
}

function saveAssignments() {
  return safeSave(STORAGE_KEYS.assignments, assignments)
}

function saveCalendarEvents() {
  return safeSave(STORAGE_KEYS.events, calendarEvents)
}

function getFocusSessionCount() {
  try {
    const value = Number(
      localStorage.getItem(STORAGE_KEYS.focusSessions) || 0
    )

    return Number.isFinite(value) && value >= 0
      ? Math.floor(value)
      : 0
  } catch {
    return 0
  }
}

// =====================================================
// PAGE CONTENT
// =====================================================

const pages = {
  Dashboard: `
    <section class="welcome-card">
      <div>
        <span class="welcome-tag">YOUR JOURNEY STARTS HERE</span>
        <h1>Welcome back! ✨</h1>
        <p>Make today a great day to learn something new.</p>
      </div>
      <div class="welcome-decoration">✦</div>
    </section>

    <section class="stats-grid">
      <div class="stat-card">
        <span class="stat-icon purple">✓</span>
        <p>Completed tasks</p>
        <h2 id="dashboard-completed">0</h2>
        <small>Keep making progress</small>
      </div>

      <div class="stat-card">
        <span class="stat-icon blue">▤</span>
        <p>My notes</p>
        <h2 id="dashboard-note-count">0</h2>
        <small>Your ideas live here</small>
      </div>

      <div class="stat-card">
        <span class="stat-icon mint">◷</span>
        <p>Pending assignments</p>
        <h2 id="dashboard-pending">0</h2>
        <small>Stay on track</small>
      </div>
    </section>

    <section class="content-grid">
      <div class="panel">
        <h3>Today's tasks</h3>
        <p>Your daily priorities</p>
        <div class="empty-state">
          <div class="empty-icon">✦</div>
          <h4>A fresh start!</h4>
          <p>Your tasks will appear here.</p>
        </div>
      </div>

      <div class="panel">
        <h3>Continue learning</h3>
        <p>Pick up where you left off</p>
        <div class="empty-state">
          <div class="empty-icon">✎</div>
          <h4>Your next chapter awaits</h4>
          <p>Save your first learning thread soon.</p>
        </div>
      </div>
    </section>
  `,

  'My Notes': `
    <div class="panel">
      <h3>My Notes ✎</h3>
      <p>Create and organize your study notes.</p>

      <form id="note-form" style="margin-top:25px;">
        <input id="note-title" type="text"
          placeholder="Enter note title..." maxlength="100" required>

        <textarea id="note-content"
          placeholder="Write your notes here..." rows="6" required></textarea>

        <button class="primary-button" type="submit" id="save-note">
          + Save Note
        </button>

        <button class="icon-button" type="button"
          id="cancel-edit" hidden>Cancel edit</button>
      </form>

      <div style="margin-top:25px;">
        <input id="note-search" type="search"
          placeholder="Search your notes...">
      </div>

      <div id="notes-list" style="margin-top:20px;"></div>
    </div>
  `,

  Assignments: `
    <div class="panel">
      <h3>Assignments 📚</h3>
      <p>Organize your homework and school deadlines.</p>

      <form id="assignment-form" style="margin-top:25px;">
        <input id="assignment-title" type="text"
          placeholder="Assignment title..." maxlength="100" required>

        <select id="assignment-subject" required>
          <option value="">Choose a subject</option>
          <option>Mathematics</option>
          <option>Science</option>
          <option>English</option>
          <option>Social Studies</option>
          <option>Computer Science</option>
          <option>Arabic</option>
          <option>Other</option>
        </select>

        <label for="assignment-date">Due date</label>
        <input id="assignment-date" type="date" required>

        <label for="assignment-priority">Priority</label>
        <select id="assignment-priority">
          <option value="Low">Low priority</option>
          <option value="Medium" selected>Medium priority</option>
          <option value="High">High priority</option>
        </select>

        <button class="primary-button" type="submit">
          + Add Assignment
        </button>
      </form>

      <div class="stats-grid" style="margin-top:25px;">
        <div class="stat-card">
          <p>Total</p>
          <h2 id="assignment-total">0</h2>
        </div>
        <div class="stat-card">
          <p>Pending</p>
          <h2 id="assignment-pending">0</h2>
        </div>
        <div class="stat-card">
          <p>Completed</p>
          <h2 id="assignment-completed">0</h2>
        </div>
      </div>

      <div style="margin-top:25px;">
        <h3>Your schoolwork</h3>
        <div id="assignments-list" style="margin-top:15px;"></div>
      </div>
    </div>
  `,

  Calendar: `
    <div class="panel">
      <h3>My Calendar 📅</h3>
      <p>Plan your schoolwork, exams and important dates.</p>

      <form id="event-form" style="margin-top:25px;">
        <input id="event-title" type="text"
          placeholder="Event title..." maxlength="100" required>

        <label for="event-date">Event date</label>
        <input id="event-date" type="date" required>

        <label for="event-type">Event type</label>
        <select id="event-type">
          <option value="Event">General event</option>
          <option value="Exam">Exam</option>
          <option value="Study">Study session</option>
          <option value="Personal">Personal</option>
        </select>

        <button class="primary-button" type="submit">
          + Add to Calendar
        </button>
      </form>

      <div style="margin-top:30px;">
        <div id="calendar-container"></div>
      </div>

      <div style="margin-top:30px;">
        <h3>Upcoming dates ✦</h3>
        <div id="upcoming-events" style="margin-top:15px;"></div>
      </div>
    </div>
  `,

  'Focus Mode': `
    <div class="panel focus-panel">
      <span class="welcome-tag">YOUR PERSONAL STUDY SPACE</span>
      <h3>Focus Mode ◷</h3>
      <p>One task at a time. Make every minute count.</p>

      <div class="focus-timer">
        <div class="focus-mode-label" id="focus-mode-label">
          STUDY SESSION
        </div>

        <div class="timer-display" id="timer-display">25:00</div>

        <p id="focus-message">Ready when you are.</p>

        <div class="focus-controls">
          <button class="primary-button" id="timer-start" type="button">
            Start Focus
          </button>

          <button class="icon-button" id="timer-reset" type="button">
            Reset
          </button>
        </div>

        <button class="icon-button" id="timer-switch" type="button">
          Switch to Break
        </button>
      </div>

      <div class="stats-grid" style="margin-top:25px;">
        <div class="stat-card">
          <span class="stat-icon purple">✓</span>
          <p>Completed sessions</p>
          <h2 id="focus-sessions">0</h2>
          <small>Your study progress</small>
        </div>

        <div class="stat-card">
          <span class="stat-icon mint">◷</span>
          <p>Study duration</p>
          <h2>25 min</h2>
          <small>Per focus session</small>
        </div>
      </div>

      <div class="empty-state">
        <div class="empty-icon">✦</div>
        <h4>Small steps create big results.</h4>
        <p>Take a break when you need one. Consistency matters more than perfection.</p>
      </div>
    </div>
  `
}

// =====================================================
// NOTES
// =====================================================

function displayNotes(searchText = '') {
  const list = $('#notes-list')
  if (!list) return

  const search = String(searchText).toLowerCase().trim()

  const filtered = notes.filter(note =>
    String(note.title || '').toLowerCase().includes(search) ||
    String(note.content || '').toLowerCase().includes(search)
  )

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✎</div>
        <h4>${search ? 'No matching notes' : 'No notes yet'}</h4>
        <p>${search ? 'Try another search.' : 'Create your first note!'}</p>
      </div>
    `
    return
  }

  list.innerHTML = filtered.map(note => `
    <div class="stat-card" style="margin-bottom:15px;">
      <h3>${escapeHTML(note.title)}</h3>

      <p style="white-space:pre-wrap;margin:12px 0;">
        ${escapeHTML(note.content)}
      </p>

      <button class="icon-button"
        data-note-action="edit"
        data-id="${escapeHTML(note.id)}">
        Edit
      </button>

      <button class="icon-button"
        data-note-action="delete"
        data-id="${escapeHTML(note.id)}">
        Delete
      </button>
    </div>
  `).join('')
}

function resetNoteForm() {
  const form = $('#note-form')
  if (!form) return

  form.reset()
  editingNoteId = null

  const saveButton = $('#save-note')
  const cancelButton = $('#cancel-edit')

  if (saveButton) saveButton.textContent = '+ Save Note'
  if (cancelButton) cancelButton.hidden = true
}

// =====================================================
// ASSIGNMENTS
// =====================================================

function displayAssignments() {
  const list = $('#assignments-list')
  if (!list) return

  const completed = assignments.filter(item => item.completed).length
  const pending = assignments.length - completed

  const totalElement = $('#assignment-total')
  const pendingElement = $('#assignment-pending')
  const completedElement = $('#assignment-completed')

  if (totalElement) totalElement.textContent = assignments.length
  if (pendingElement) pendingElement.textContent = pending
  if (completedElement) completedElement.textContent = completed

  if (!assignments.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📚</div>
        <h4>No assignments yet</h4>
        <p>Add your first school assignment above!</p>
      </div>
    `
    return
  }

  const sorted = [...assignments].sort((a, b) =>
    Number(Boolean(a.completed)) - Number(Boolean(b.completed)) ||
    String(a.dueDate || '').localeCompare(String(b.dueDate || ''))
  )

  list.innerHTML = sorted.map(item => `
    <div class="stat-card" style="margin-bottom:15px;">
      <h3 style="${item.completed ? 'text-decoration:line-through;opacity:.6;' : ''}">
        ${escapeHTML(item.title)}
      </h3>

      <p style="margin:10px 0;">
        Subject: ${escapeHTML(item.subject || 'Other')}
      </p>

      <p style="margin:8px 0;">
        Due: ${escapeHTML(formatDate(item.dueDate))}
      </p>

      <p style="margin:8px 0;">
        Priority: ${escapeHTML(item.priority || 'Medium')}
      </p>

      <p style="margin:8px 0;">
        Status: ${item.completed ? 'Completed ✓' : 'Pending'}
      </p>

      <button class="icon-button"
        data-assignment-action="toggle"
        data-id="${escapeHTML(item.id)}">
        ${item.completed ? 'Mark Pending' : 'Mark Completed'}
      </button>

      <button class="icon-button"
        data-assignment-action="delete"
        data-id="${escapeHTML(item.id)}">
        Delete
      </button>
    </div>
  `).join('')
}

// =====================================================
// CALENDAR
// =====================================================

function getCalendarItems() {
  const userEvents = calendarEvents
    .filter(item => item.date)
    .map(item => ({
      id: `event-${item.id}`,
      title: item.title,
      start: item.date,
      allDay: true,
      backgroundColor:
        item.type === 'Exam' ? '#e87979' :
        item.type === 'Study' ? '#36D6C3' :
        item.type === 'Personal' ? '#9675ff' :
        '#6c9bff',
      borderColor: 'transparent',
      extendedProps: {
        source: 'event',
        type: item.type || 'Event'
      }
    }))

  const assignmentEvents = assignments
    .filter(item => !item.completed && item.dueDate)
    .map(item => ({
      id: `assignment-${item.id}`,
      title: `Assignment: ${item.title}`,
      start: item.dueDate,
      allDay: true,
      backgroundColor: '#9675ff',
      borderColor: 'transparent',
      extendedProps: {
        source: 'assignment',
        subject: item.subject || 'Other'
      }
    }))

  return [...userEvents, ...assignmentEvents]
}

function displayUpcomingEvents() {
  const list = $('#upcoming-events')
  if (!list) return

  const today = localDateString()

  const upcoming = [
    ...calendarEvents.map(item => ({
      title: item.title,
      date: item.date,
      type: item.type || 'Event'
    })),

    ...assignments
      .filter(item => !item.completed)
      .map(item => ({
        title: item.title,
        date: item.dueDate,
        type: 'Assignment'
      }))
  ]
    .filter(item => item.date && item.date >= today)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 8)

  if (!upcoming.length) {
    list.innerHTML = `
      <div class="empty-state">
        <h4>Nothing coming up yet!</h4>
        <p>Your upcoming events and deadlines will appear here.</p>
      </div>
    `
    return
  }

  list.innerHTML = upcoming.map(item => `
    <div class="stat-card" style="margin-bottom:12px;">
      <h4>${escapeHTML(item.title)}</h4>
      <p style="margin-top:8px;">
        ${escapeHTML(formatDate(item.date))} · ${escapeHTML(item.type)}
      </p>
    </div>
  `).join('')
}

function renderCalendar() {
  const container = $('#calendar-container')
  if (!container) return

  if (calendarInstance) {
    calendarInstance.destroy()
    calendarInstance = null
  }

  calendarInstance = new Calendar(container, {
    plugins: [dayGridPlugin, interactionPlugin],
    initialView: 'dayGridMonth',
    firstDay: 0,
    height: 'auto',
    contentHeight: 'auto',

    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: ''
    },

    events: getCalendarItems(),

    dateClick(info) {
      const dateInput = $('#event-date')
      const titleInput = $('#event-title')

      if (dateInput && titleInput) {
        dateInput.value = info.dateStr
        titleInput.focus()
      }
    },

    eventClick(info) {
      const event = info.event
      const details = event.extendedProps

      if (details.source === 'assignment') {
        alert(
          `Assignment: ${event.title}\n` +
          `Subject: ${details.subject}\n` +
          `Due date: ${event.startStr}`
        )
      } else {
        alert(
          `Event: ${event.title}\n` +
          `Type: ${details.type}\n` +
          `Date: ${event.startStr}`
        )
      }
    }
  })

  calendarInstance.render()
  displayUpcomingEvents()
}

// =====================================================
// FOCUS MODE
// =====================================================

let focusMode = 'study'
let remainingSeconds = 25 * 60
let timerInterval = null
let timerRunning = false
let completedSessions = getFocusSessionCount()

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
}

function updateFocusDisplay() {
  const display = $('#timer-display')
  if (!display) return

  const label = $('#focus-mode-label')
  const message = $('#focus-message')
  const sessions = $('#focus-sessions')
  const startButton = $('#timer-start')
  const switchButton = $('#timer-switch')

  display.textContent = formatTime(remainingSeconds)

  if (label) {
    label.textContent =
      focusMode === 'study' ? 'STUDY SESSION' : 'BREAK TIME'
  }

  if (sessions) sessions.textContent = completedSessions

  if (startButton) {
    startButton.textContent = timerRunning ? 'Pause' : 'Start Focus'
  }

  if (switchButton) {
    switchButton.textContent =
      focusMode === 'study' ? 'Switch to Break' : 'Back to Study'
  }

  if (message) {
    if (!timerRunning && remainingSeconds === 0) {
      message.textContent = focusMode === 'study'
        ? 'Great work! Your study session is complete. 🎉'
        : 'Break finished! Ready for another session?'
    } else if (timerRunning) {
      message.textContent = focusMode === 'study'
        ? 'Stay focused. You are making progress.'
        : 'Relax and recharge. You deserve a break.'
    } else {
      message.textContent = 'Ready when you are.'
    }
  }
}

function stopFocusTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval)
    timerInterval = null
  }

  timerRunning = false
}

function startFocusTimer() {
  if (timerRunning) {
    stopFocusTimer()
    updateFocusDisplay()
    return
  }

  if (remainingSeconds <= 0) return

  stopFocusTimer()
  timerRunning = true
  updateFocusDisplay()

  timerInterval = setInterval(() => {
    remainingSeconds = Math.max(0, remainingSeconds - 1)

    if (remainingSeconds === 0) {
      stopFocusTimer()

      if (focusMode === 'study') {
        completedSessions++

        try {
          localStorage.setItem(
            STORAGE_KEYS.focusSessions,
            String(completedSessions)
          )
        } catch (error) {
          console.error('Could not save focus sessions:', error)
        }
      }

      updateFocusDisplay()

      alert(
        focusMode === 'study'
          ? 'Study session completed! Time for a break. 🎉'
          : 'Break finished! Ready for another study session?'
      )

      return
    }

    updateFocusDisplay()
  }, 1000)
}

function resetFocusTimer() {
  stopFocusTimer()

  remainingSeconds = focusMode === 'study'
    ? 25 * 60
    : 5 * 60

  updateFocusDisplay()
}

function switchFocusMode() {
  stopFocusTimer()

  focusMode = focusMode === 'study' ? 'break' : 'study'

  remainingSeconds = focusMode === 'study'
    ? 25 * 60
    : 5 * 60

  updateFocusDisplay()
}

// =====================================================
// MAIN WEBSITE LAYOUT
// =====================================================

const appRoot = $('#app')

if (!appRoot) {
  throw new Error('NEXORA could not start: the #app element is missing.')
}

appRoot.innerHTML = `
  <div class="app-layout">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-icon">N</div>
        <span>NEXORA</span>
      </div>

      <p class="nav-label">MENU</p>

      <nav class="navigation">
        <a href="#" class="nav-item active" data-page="Dashboard">
          <span>⌂</span> Dashboard
        </a>

        <a href="#" class="nav-item" data-page="My Notes">
          <span>▤</span> My Notes
        </a>

        <a href="#" class="nav-item" data-page="Assignments">
          <span>✓</span> Assignments
        </a>

        <a href="#" class="nav-item" data-page="Calendar">
          <span>▦</span> Calendar
        </a>

        <a href="#" class="nav-item" data-page="Focus Mode">
          <span>◷</span> Focus Mode
        </a>
      </nav>

      <div class="sidebar-bottom">
        <div class="profile-avatar">S</div>
        <div>
          <strong>Student</strong>
          <p>My workspace</p>
        </div>
      </div>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <div>
          <p class="date-label">YOUR LEARNING SPACE</p>
          <h2 id="page-title">Dashboard</h2>
        </div>

        <div class="top-actions">
          <button class="icon-button" aria-label="Notifications" type="button">
            ♧
          </button>
          <div class="top-avatar">S</div>
        </div>
      </header>

      <div id="page-content"></div>

      <footer>
        Made for your next big achievement. <span>✦ NEXORA</span>
      </footer>
    </main>
  </div>
`

const pageTitle = $('#page-title')
const pageContent = $('#page-content')
const navItems = $$('.nav-item')

// =====================================================
// DASHBOARD STATISTICS
// =====================================================

function updateDashboardStats() {
  const noteCount = $('#dashboard-note-count')
  const completedCount = $('#dashboard-completed')
  const pendingCount = $('#dashboard-pending')

  if (noteCount) noteCount.textContent = notes.length

  if (completedCount) {
    completedCount.textContent =
      assignments.filter(item => item.completed).length
  }

  if (pendingCount) {
    pendingCount.textContent =
      assignments.filter(item => !item.completed).length
  }
}

// =====================================================
// NAVIGATION
// =====================================================

function openPage(page) {
  if (!Object.prototype.hasOwnProperty.call(pages, page)) {
    console.error(`NEXORA: Unknown page "${page}"`)
    return
  }

  if (calendarInstance) {
    calendarInstance.destroy()
    calendarInstance = null
  }

  if (pageTitle) pageTitle.textContent = page

  pageContent.innerHTML = pages[page]

  navItems.forEach(item => {
    item.classList.toggle('active', item.dataset.page === page)
  })

  // The University dashboard replaces the old Dashboard HTML.
  // Do not try to update the old dashboard elements afterwards.
  if (page === 'Dashboard') {
    try {
      enhanceUniversityPage(page)
    } catch (error) {
      console.error('NEXORA University dashboard error:', error)
      pageContent.innerHTML = `
        <div class="panel">
          <h3>Dashboard could not load</h3>
          <p>There was a problem displaying the University dashboard.</p>
          <button class="primary-button" id="retry-dashboard" type="button">
            Try again
          </button>
        </div>
      `
    }

    updateDashboardStats()
  }

  if (page === 'My Notes') {
    displayNotes()
  }

  if (page === 'Assignments') {
    displayAssignments()
  }

  if (page === 'Calendar') {
    renderCalendar()
  }

  if (page === 'Focus Mode') {
    updateFocusDisplay()
  }

  window.scrollTo({ top: 0, behavior: 'smooth' })
}

navItems.forEach(item => {
  item.addEventListener('click', event => {
    event.preventDefault()
    openPage(item.dataset.page)
  })
})

// =====================================================
// FORM SUBMISSIONS
// =====================================================

pageContent.addEventListener('submit', event => {
  const form = event.target

  // -------------------------------
  // SAVE OR UPDATE NOTE
  // -------------------------------

  if (form.id === 'note-form') {
    event.preventDefault()

    const title = $('#note-title')?.value.trim()
    const content = $('#note-content')?.value.trim()

    if (!title || !content) {
      showToast('Please enter a title and note content.')
      return
    }

    if (editingNoteId !== null) {
      notes = notes.map(note =>
        String(note.id) === String(editingNoteId)
          ? { ...note, title, content, updatedAt: new Date().toISOString() }
          : note
      )

      showToast('Your note has been updated.')
    } else {
      notes.unshift({
        id: createId(),
        title,
        content,
        createdAt: new Date().toISOString()
      })

      showToast('Your note has been saved.')
    }

    saveNotes()
    resetNoteForm()
    displayNotes($('#note-search')?.value || '')
    return
  }

  // -------------------------------
  // ADD ASSIGNMENT
  // -------------------------------

  if (form.id === 'assignment-form') {
    event.preventDefault()

    const title = $('#assignment-title')?.value.trim()
    const subject = $('#assignment-subject')?.value
    const dueDate = $('#assignment-date')?.value
    const priority = $('#assignment-priority')?.value

    if (!title || !subject || !dueDate) {
      showToast('Please complete all assignment fields.')
      return
    }

    assignments.unshift({
      id: createId(),
      title,
      subject,
      dueDate,
      priority: priority || 'Medium',
      completed: false,
      createdAt: new Date().toISOString()
    })

    saveAssignments()
    form.reset()
    displayAssignments()
    showToast('Assignment added successfully.')
    return
  }

  // -------------------------------
  // ADD CALENDAR EVENT
  // -------------------------------

  if (form.id === 'event-form') {
    event.preventDefault()

    const title = $('#event-title')?.value.trim()
    const date = $('#event-date')?.value
    const type = $('#event-type')?.value || 'Event'

    if (!title || !date) {
      showToast('Please enter an event title and date.')
      return
    }

    calendarEvents.unshift({
      id: createId(),
      title,
      date,
      type,
      createdAt: new Date().toISOString()
    })

    saveCalendarEvents()
    form.reset()

    renderCalendar()
    showToast('Event added to your calendar.')
  }
})

// =====================================================
// BUTTON CLICKS
// =====================================================

pageContent.addEventListener('click', event => {
  const target = event.target

  // Retry dashboard
  if (target.closest('#retry-dashboard')) {
    openPage('Dashboard')
    return
  }

  // University quick links
  const universityButton = target.closest('[data-university-page]')

  if (universityButton) {
    openPage(universityButton.dataset.universityPage)
    return
  }

  // Focus timer
  if (target.closest('#timer-start')) {
    startFocusTimer()
    return
  }

  if (target.closest('#timer-reset')) {
    resetFocusTimer()
    return
  }

  if (target.closest('#timer-switch')) {
    switchFocusMode()
    return
  }

  // Cancel note edit
  if (target.closest('#cancel-edit')) {
    resetNoteForm()
    return
  }

  // -------------------------------
  // NOTE ACTIONS
  // -------------------------------

  const noteButton = target.closest('[data-note-action]')

  if (noteButton) {
    const id = noteButton.dataset.id
    const note = notes.find(item => String(item.id) === String(id))

    if (!note) return

    if (noteButton.dataset.noteAction === 'edit') {
      editingNoteId = note.id

      const titleInput = $('#note-title')
      const contentInput = $('#note-content')
      const saveButton = $('#save-note')
      const cancelButton = $('#cancel-edit')

      if (titleInput) titleInput.value = note.title || ''
      if (contentInput) contentInput.value = note.content || ''
      if (saveButton) saveButton.textContent = 'Update Note'
      if (cancelButton) cancelButton.hidden = false

      titleInput?.focus()
      return
    }

    if (noteButton.dataset.noteAction === 'delete') {
      if (!confirm('Are you sure you want to delete this note?')) return

      notes = notes.filter(item => String(item.id) !== String(id))

      if (String(editingNoteId) === String(id)) {
        resetNoteForm()
      }

      saveNotes()
      displayNotes($('#note-search')?.value || '')
      showToast('Note deleted.')
      return
    }
  }

  // -------------------------------
  // ASSIGNMENT ACTIONS
  // -------------------------------

  const assignmentButton = target.closest('[data-assignment-action]')

  if (assignmentButton) {
    const id = assignmentButton.dataset.id
    const action = assignmentButton.dataset.assignmentAction

    if (action === 'toggle') {
      assignments = assignments.map(item =>
        String(item.id) === String(id)
          ? { ...item, completed: !item.completed }
          : item
      )

      saveAssignments()
      displayAssignments()
      showToast('Assignment status updated.')
      return
    }

    if (action === 'delete') {
      if (!confirm('Delete this assignment?')) return

      assignments = assignments.filter(
        item => String(item.id) !== String(id)
      )

      saveAssignments()
      displayAssignments()
      showToast('Assignment deleted.')
    }
  }
})

// =====================================================
// SEARCH
// =====================================================

pageContent.addEventListener('input', event => {
  if (event.target.id === 'note-search') {
    displayNotes(event.target.value)
  }
})

// =====================================================
// KEEP DASHBOARD DATA UPDATED
// =====================================================

window.addEventListener('storage', event => {
  if (!event.key) return

  if (event.key === STORAGE_KEYS.notes) {
    notes = safeLoad(STORAGE_KEYS.notes)
  }

  if (event.key === STORAGE_KEYS.assignments) {
    assignments = safeLoad(STORAGE_KEYS.assignments)
  }

  if (event.key === STORAGE_KEYS.events) {
    calendarEvents = safeLoad(STORAGE_KEYS.events)
  }

  if (event.key === STORAGE_KEYS.notes ||
      event.key === STORAGE_KEYS.assignments ||
      event.key === STORAGE_KEYS.events) {
    if (pageTitle?.textContent === 'Dashboard') {
      openPage('Dashboard')
    }

    if (pageTitle?.textContent === 'My Notes') {
      displayNotes($('#note-search')?.value || '')
    }

    if (pageTitle?.textContent === 'Assignments') {
      displayAssignments()
    }

    if (pageTitle?.textContent === 'Calendar') {
      renderCalendar()
    }
  }
})

// =====================================================
// START NEXORA
// =====================================================

try {
  openPage('Dashboard')
  console.log('NEXORA started successfully.')
} catch (error) {
  console.error('NEXORA startup error:', error)

  pageContent.innerHTML = `
    <div class="panel">
      <h3>Something went wrong.</h3>
      <p>Check the browser console for the error.</p>
      <button class="primary-button" onclick="location.reload()">
        Reload NEXORA
      </button>
    </div>
  `
}
