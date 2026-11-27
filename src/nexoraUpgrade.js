import './nexoraUpgrade.css'
import { supabase } from './supabaseClient.js'

/* =========================================================
   NEXORA UPGRADE ENGINE
   Keeps the original app intact and adds new features beside it.
   ========================================================= */

const STORAGE = {
  profile: 'nexora-upgrade-profile',
  rewards: 'nexora-upgrade-rewards',
  history: 'nexora-upgrade-history',
  chat: 'nexora-upgrade-ai-chat'
}

const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    return value ?? fallback
  } catch {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn('NEXORA could not save data:', error)
  }
}

function safeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char])
}

const defaultProfile = {
  xp: 0,
  level: 1,
  streak: 0,
  lastVisit: '',
  longestStreak: 0,
  createdAt: new Date().toISOString()
}

let profile = {
  ...defaultProfile,
  ...readJSON(STORAGE.profile, {})
}

let rewardHistory = readJSON(STORAGE.rewards, [])
let activityHistory = readJSON(STORAGE.history, [])
let chatHistory = readJSON(STORAGE.chat, [])

const ACHIEVEMENTS = [
  { id: 'first-note', icon: '✎', name: 'First Thought', description: 'Create your first note', xp: 15 },
  { id: 'first-assignment', icon: '📚', name: 'Getting Serious', description: 'Complete your first assignment', xp: 20 },
  { id: 'first-focus', icon: '◷', name: 'Deep Focus', description: 'Finish your first focus session', xp: 25 },
  { id: 'five-focus', icon: '⚡', name: 'Focus Machine', description: 'Finish five focus sessions', xp: 50 },
  { id: 'five-notes', icon: '📝', name: 'Knowledge Keeper', description: 'Create five notes', xp: 35 },
  { id: 'five-assignments', icon: '🎓', name: 'Homework Hero', description: 'Complete five assignments', xp: 50 },
  { id: 'streak-three', icon: '🔥', name: 'Three-Day Spark', description: 'Visit NEXORA three days in a row', xp: 30 },
  { id: 'level-five', icon: '👑', name: 'Rising Star', description: 'Reach level five', xp: 100 }
]

const QUESTS = [
  { id: 'note', title: 'Capture an idea', detail: 'Create a study note today', reward: 15 },
  { id: 'assignment', title: 'Finish a mission', detail: 'Complete an assignment today', reward: 25 },
  { id: 'focus', title: 'Enter focus mode', detail: 'Complete a focus session today', reward: 30 }
]

function persistProfile() {
  saveJSON(STORAGE.profile, profile)
}

function levelForXP(xp) {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1
}

function levelFloor(level) {
  return Math.pow(level - 1, 2) * 100
}

function nextLevelXP(level) {
  return Math.pow(level, 2) * 100
}

function progressForLevel() {
  const floor = levelFloor(profile.level)
  const next = nextLevelXP(profile.level)
  return Math.min(100, Math.max(0, ((profile.xp - floor) / (next - floor)) * 100))
}

function updateStreak() {
  const today = todayKey()

  if (profile.lastVisit === today) return

  if (profile.lastVisit) {
    const previous = new Date(`${profile.lastVisit}T12:00:00`)
    const current = new Date(`${today}T12:00:00`)
    const difference = Math.round((current - previous) / 86400000)

    profile.streak = difference === 1 ? profile.streak + 1 : 1
  } else {
    profile.streak = 1
  }

  profile.lastVisit = today
  profile.longestStreak = Math.max(profile.longestStreak, profile.streak)
  persistProfile()

  if (profile.streak === 3) unlockAchievement('streak-three')
}

function awardXP(amount, reason, dailyId = '') {
  if (!Number.isFinite(amount) || amount <= 0) return

  const today = todayKey()
  const uniqueId = dailyId ? `${today}:${dailyId}` : ''

  if (uniqueId && rewardHistory.some(item => item.id === uniqueId)) return

  const previousLevel = profile.level
  profile.xp += amount
  profile.level = levelForXP(profile.xp)

  if (uniqueId) {
    rewardHistory.push({ id: uniqueId, reason, amount, date: today })
    saveJSON(STORAGE.rewards, rewardHistory)
  }

  activityHistory.unshift({
    id: Date.now(),
    type: 'xp',
    title: reason,
    amount,
    date: today
  })

  activityHistory = activityHistory.slice(0, 100)
  saveJSON(STORAGE.history, activityHistory)
  persistProfile()

  showToast(`+${amount} XP · ${reason}`)

  if (profile.level > previousLevel) {
    showToast(`LEVEL UP! You reached Level ${profile.level} ✨`)
    if (profile.level >= 5) unlockAchievement('level-five')
  }

  renderUpgradeWidgets()
}

function questDone(id) {
  return rewardHistory.some(item => item.id === `${todayKey()}:quest-${id}`)
}

function completeQuest(id) {
  const quest = QUESTS.find(item => item.id === id)
  if (!quest || questDone(id)) return

  rewardHistory.push({
    id: `${todayKey()}:quest-${id}`,
    reason: `Daily quest: ${quest.title}`,
    amount: quest.reward,
    date: todayKey()
  })

  saveJSON(STORAGE.rewards, rewardHistory)
  awardXP(quest.reward, `Quest complete: ${quest.title}`)
  renderUpgradeWidgets()
}

function unlockAchievement(id) {
  const achievement = ACHIEVEMENTS.find(item => item.id === id)
  if (!achievement) return

  const unlocked = readJSON('nexora-achievements', [])

  if (unlocked.includes(id)) return

  unlocked.push(id)
  saveJSON('nexora-achievements', unlocked)

  profile.xp += achievement.xp
  profile.level = levelForXP(profile.xp)
  persistProfile()

  showToast(`🏆 Achievement unlocked: ${achievement.name} (+${achievement.xp} XP)`)
  renderUpgradeWidgets()
}

function showToast(message) {
  let stack = document.querySelector('#nexora-toast-stack')

  if (!stack) {
    stack = document.createElement('div')
    stack.id = 'nexora-toast-stack'
    document.body.appendChild(stack)
  }

  const toast = document.createElement('div')
  toast.className = 'nx-toast'
  toast.textContent = message
  stack.appendChild(toast)

  requestAnimationFrame(() => toast.classList.add('show'))

  setTimeout(() => {
    toast.classList.remove('show')
    setTimeout(() => toast.remove(), 350)
  }, 3200)
}

/* ---------------- DAILY QUEST TRACKING ---------------- */

function completeTrackedAction(type) {
  if (type === 'note') {
    awardXP(10, 'New note created', `note-${Date.now()}`)
    completeQuest('note')
    const count = readJSON('nexora-notes', []).length
    if (count >= 1) unlockAchievement('first-note')
    if (count >= 5) unlockAchievement('five-notes')
  }

  if (type === 'assignment') {
    awardXP(20, 'Assignment completed', `assignment-${Date.now()}`)
    completeQuest('assignment')
    const count = readJSON('nexora-assignments', []).filter(item => item.completed).length
    if (count >= 1) unlockAchievement('first-assignment')
    if (count >= 5) unlockAchievement('five-assignments')
  }

  if (type === 'focus') {
    awardXP(25, 'Focus session completed', `focus-${Date.now()}`)
    completeQuest('focus')
    const count = Number(localStorage.getItem('nexora-focus-sessions') || 0)
    if (count >= 1) unlockAchievement('first-focus')
    if (count >= 5) unlockAchievement('five-focus')
  }
}

/* ---------------- NAVIGATION INJECTION ---------------- */

const EXTRA_PAGES = {
  'NEXORA AI': '✦',
  'NEXORA Universe': '🏆'
}

function addUpgradeNavigation() {
  const navigation = document.querySelector('.navigation')
  if (!navigation) return

  Object.entries(EXTRA_PAGES).forEach(([page, icon]) => {
    if (navigation.querySelector(`[data-page="${page}"]`)) return

    const link = document.createElement('a')
    link.href = '#'
    link.className = 'nav-item nx-extra-nav'
    link.dataset.page = page
    link.innerHTML = `<span>${icon}</span> ${page}`
    navigation.appendChild(link)
  })
}

function setActivePage(page) {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page)
  })

  const title = document.querySelector('#page-title')
  if (title) title.textContent = page
}

/* ---------------- DASHBOARD SURPRISE PANEL ---------------- */

function dashboardPanel() {
  const notes = readJSON('nexora-notes', [])
  const assignments = readJSON('nexora-assignments', [])
  const completed = assignments.filter(item => item.completed).length
  const pending = assignments.length - completed
  const unlocked = readJSON('nexora-achievements', []).length

  return `
    <section class="nx-dashboard-panel">
      <div class="nx-hero">
        <div>
          <span class="nx-eyebrow">YOUR NEXT LEVEL STARTS HERE</span>
          <h2>Your NEXORA Universe ✨</h2>
          <p>Every small step counts. Keep learning at your own pace.</p>
        </div>
        <div class="nx-hero-orb">N</div>
      </div>

      <div class="nx-stats-grid">
        <article class="nx-stat">
          <span>⚡ TOTAL XP</span>
          <strong>${profile.xp.toLocaleString()}</strong>
          <small>Level ${profile.level} learner</small>
        </article>
        <article class="nx-stat">
          <span>🔥 STREAK</span>
          <strong>${profile.streak} day${profile.streak === 1 ? '' : 's'}</strong>
          <small>Longest: ${profile.longestStreak} days</small>
        </article>
        <article class="nx-stat">
          <span>📝 NOTES</span>
          <strong>${notes.length}</strong>
          <small>Ideas saved</small>
        </article>
        <article class="nx-stat">
          <span>🎓 TASKS DONE</span>
          <strong>${completed}</strong>
          <small>${pending} still pending</small>
        </article>
      </div>

      <div class="nx-level-card">
        <div class="nx-level-top">
          <div><strong>LEVEL ${profile.level}</strong><span> · Keep going!</span></div>
          <strong>${Math.round(progressForLevel())}%</strong>
        </div>
        <div class="nx-progress"><span style="width:${progressForLevel()}%"></span></div>
        <small>${Math.max(0, nextLevelXP(profile.level) - profile.xp)} XP until your next level</small>
      </div>

      <div class="nx-two-columns">
        <section class="nx-inner-card">
          <div class="nx-card-heading"><h3>🎯 Daily quests</h3><span>Reset daily</span></div>
          ${QUESTS.map(quest => `
            <div class="nx-quest ${questDone(quest.id) ? 'is-done' : ''}">
              <div class="nx-quest-check">${questDone(quest.id) ? '✓' : '○'}</div>
              <div><strong>${safeText(quest.title)}</strong><small>${safeText(quest.detail)}</small></div>
              <b>+${quest.reward} XP</b>
            </div>
          `).join('')}
        </section>

        <section class="nx-inner-card">
          <div class="nx-card-heading"><h3>🏆 Your achievements</h3><span>${unlocked}/${ACHIEVEMENTS.length}</span></div>
          <div class="nx-mini-achievements">
            ${ACHIEVEMENTS.slice(0, 4).map(item => {
              const active = readJSON('nexora-achievements', []).includes(item.id)
              return `<div class="nx-mini-badge ${active ? 'earned' : ''}" title="${safeText(item.description)}">
                <span>${item.icon}</span><small>${safeText(item.name)}</small>
              </div>`
            }).join('')}
          </div>
          <button class="nx-link-button" data-nx-open="NEXORA Universe">View all achievements →</button>
        </section>
      </div>

      <section class="nx-quote">
        <span>✦ TODAY'S REMINDER</span>
        <p id="nx-daily-quote">You don't need to be perfect. You just need to keep moving.</p>
      </section>
    </section>
  `
}

const DAILY_QUOTES = [
  'You do not have to learn everything today. Just learn one thing well.',
  'Small progress is still progress. Keep going.',
  'Your future self will thank you for the effort you make today.',
  'Focus on understanding, not just finishing.',
  'A little consistency can build something amazing.'
]

function renderUpgradeWidgets() {
  const content = document.querySelector('#page-content')
  if (!content) return

  if (document.querySelector('#nx-dashboard-extra')) {
    document.querySelector('#nx-dashboard-extra').innerHTML = dashboardPanel()
  }

  const quote = document.querySelector('#nx-daily-quote')
  if (quote) quote.textContent = DAILY_QUOTES[new Date().getDate() % DAILY_QUOTES.length]
}

/* ---------------- UNIVERSE PAGE ---------------- */

function renderUniverse() {
  const unlocked = readJSON('nexora-achievements', [])

  return `
    <div class="nx-page">
      <div class="nx-page-heading">
        <span class="nx-eyebrow">YOUR PROGRESS, YOUR STORY</span>
        <h2>Welcome to your Universe 🪐</h2>
        <p>Earn XP by using NEXORA. Unlock achievements as you build good study habits.</p>
      </div>

      <div class="nx-level-card nx-big-level">
        <div class="nx-level-top">
          <div><strong>LEVEL ${profile.level}</strong><span> · ${profile.xp.toLocaleString()} XP total</span></div>
          <strong>${Math.round(progressForLevel())}%</strong>
        </div>
        <div class="nx-progress"><span style="width:${progressForLevel()}%"></span></div>
        <small>${Math.max(0, nextLevelXP(profile.level) - profile.xp)} XP to level ${profile.level + 1}</small>
      </div>

      <div class="nx-stats-grid">
        <article class="nx-stat"><span>🔥 CURRENT STREAK</span><strong>${profile.streak}</strong><small>Days in a row</small></article>
        <article class="nx-stat"><span>🏅 LONGEST STREAK</span><strong>${profile.longestStreak}</strong><small>Personal record</small></article>
        <article class="nx-stat"><span>🏆 BADGES</span><strong>${unlocked.length}</strong><small>Achievements unlocked</small></article>
        <article class="nx-stat"><span>⚡ TOTAL XP</span><strong>${profile.xp}</strong><small>Experience points</small></article>
      </div>

      <section class="nx-inner-card nx-achievement-section">
        <div class="nx-card-heading"><h3>Achievement collection</h3><span>${unlocked.length} unlocked</span></div>
        <div class="nx-achievement-grid">
          ${ACHIEVEMENTS.map(item => {
            const earned = unlocked.includes(item.id)
            return `<article class="nx-achievement ${earned ? 'earned' : 'locked'}">
              <div class="nx-achievement-icon">${earned ? item.icon : '🔒'}</div>
              <strong>${safeText(item.name)}</strong>
              <p>${safeText(item.description)}</p>
              <small>${earned ? 'UNLOCKED' : `REWARD · ${item.xp} XP`}</small>
            </article>`
          }).join('')}
        </div>
      </section>

      <section class="nx-inner-card">
        <div class="nx-card-heading"><h3>Recent activity</h3><span>Latest rewards</span></div>
        ${activityHistory.length ? activityHistory.slice(0, 10).map(item => `
          <div class="nx-activity-row">
            <span>✦</span><div><strong>${safeText(item.title)}</strong><small>${safeText(item.date)}</small></div>
            <b>+${Number(item.amount) || 0} XP</b>
          </div>
        `).join('') : '<p class="nx-muted">Your achievements and study rewards will appear here.</p>'}
      </section>
    </div>
  `
}

/* ---------------- AI STUDY PARTNER ---------------- */

const AI_TOOLS = [
  { id: 'tutor', icon: '🎓', title: 'Study Tutor', prompt: 'Teach me this topic step by step in simple language. Give an example and check if I understand.' },
  { id: 'homework', icon: '📘', title: 'Homework Helper', prompt: 'Help me solve this homework. Show the method and explain why each step is correct.' },
  { id: 'summary', icon: '🧠', title: 'Smart Summary', prompt: 'Summarize the text I provide into clear study notes with the important points.' },
  { id: 'quiz', icon: '⚡', title: 'Quiz Me', prompt: 'Create a short quiz about this topic. Ask one question at a time and wait for my answer.' },
  { id: 'writing', icon: '✍️', title: 'Writing Coach', prompt: 'Help me improve my writing while keeping the language natural and easy to understand.' },
  { id: 'planner', icon: '🗓️', title: 'Study Planner', prompt: 'Help me make a realistic study plan based on my subjects, deadlines and available time.' }
]

function renderChatMessages() {
  if (!chatHistory.length) {
    return `<div class="nx-ai-welcome">
      <div class="nx-ai-orb">✦</div>
      <h2>Hey, learner. I'm NEXORA AI.</h2>
      <p>Ask me to explain a lesson, help with homework, make a quiz or organize your study time.</p>
      <small>I'll explain the reasoning so you can understand the answer.</small>
    </div>`
  }

  return chatHistory.map(message => `
    <article class="nx-chat-message ${message.role === 'user' ? 'user' : 'assistant'}">
      <div class="nx-chat-avatar">${message.role === 'user' ? '🙂' : '✦'}</div>
      <div class="nx-chat-bubble">
        <strong>${message.role === 'user' ? 'You' : 'NEXORA AI'}</strong>
        <p>${safeText(message.content).replace(/\n/g, '<br>')}</p>
      </div>
    </article>
  `).join('')
}

function renderAIPage() {
  return `
    <div class="nx-page nx-ai-page">
      <div class="nx-ai-header">
        <div>
          <span class="nx-eyebrow">YOUR PERSONAL LEARNING PARTNER</span>
          <h2>NEXORA AI <span class="nx-online-dot"></span></h2>
          <p>Learn it. Understand it. Remember it.</p>
        </div>
        <button class="nx-clear-chat" type="button" data-nx-action="clear-chat">Clear chat</button>
      </div>

      <div class="nx-ai-tools">
        ${AI_TOOLS.map(tool => `
          <button class="nx-ai-tool" type="button" data-ai-tool="${tool.id}">
            <span>${tool.icon}</span><strong>${safeText(tool.title)}</strong>
          </button>
        `).join('')}
      </div>

      <section class="nx-ai-chat">
        <div id="nx-chat-messages" class="nx-chat-messages">${renderChatMessages()}</div>
        <div id="nx-ai-status" class="nx-ai-status" aria-live="polite"></div>
        <form id="nx-ai-form" class="nx-ai-form">
          <textarea id="nx-ai-input" rows="2" maxlength="6000"
            placeholder="Ask NEXORA AI anything about your studies..." required></textarea>
          <button type="submit" id="nx-ai-send">Send ✦</button>
        </form>
        <small class="nx-ai-disclaimer">Check important school answers against your textbook and teacher's instructions.</small>
      </section>
    </div>
  `
}

let selectedTool = ''

async function sendAIMessage(text) {
  const message = text.trim()
  if (!message) return

  chatHistory.push({ role: 'user', content: message, createdAt: new Date().toISOString() })
  chatHistory = chatHistory.slice(-40)
  saveJSON(STORAGE.chat, chatHistory)

  const messages = document.querySelector('#nx-chat-messages')
  const status = document.querySelector('#nx-ai-status')
  const sendButton = document.querySelector('#nx-ai-send')
  const input = document.querySelector('#nx-ai-input')

  if (messages) messages.innerHTML = renderChatMessages()
  if (status) status.textContent = 'NEXORA AI is thinking…'
  if (sendButton) sendButton.disabled = true
  if (input) input.value = ''

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError

    const token = sessionData?.session?.access_token
    if (!token) throw new Error('Please sign in again to use NEXORA AI.')

    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        message,
        tool: selectedTool || 'general',
        history: chatHistory.slice(-12).map(item => ({
          role: item.role,
          content: item.content
        }))
      })
    })

    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result.error || `AI service error (${response.status})`)

    const answer = String(result.reply || result.answer || '').trim()
    if (!answer) throw new Error('The AI returned an empty answer. Please try again.')

    chatHistory.push({ role: 'assistant', content: answer, createdAt: new Date().toISOString() })
    chatHistory = chatHistory.slice(-40)
    saveJSON(STORAGE.chat, chatHistory)

    if (messages) messages.innerHTML = renderChatMessages()
    if (messages) messages.scrollTop = messages.scrollHeight
    awardXP(2, 'Used your study partner', `ai-${Date.now()}`)
  } catch (error) {
    chatHistory.push({
      role: 'assistant',
      content: `I couldn't connect right now. ${error.message}\n\nYour message is still saved in this chat. Check that the NEXORA AI backend is running and configured.`
    })
    chatHistory = chatHistory.slice(-40)
    saveJSON(STORAGE.chat, chatHistory)
    if (messages) messages.innerHTML = renderChatMessages()
  } finally {
    if (status) status.textContent = ''
    if (sendButton) sendButton.disabled = false
    if (input) input.focus()
  }
}

/* ---------------- EVENT HANDLERS ---------------- */

function handleUpgradeNavigation(event) {
  const link = event.target.closest('[data-page]')
  if (!link) return

  const page = link.dataset.page
  if (!EXTRA_PAGES[page]) return

  event.preventDefault()
  event.stopPropagation()
  setActivePage(page)

  const content = document.querySelector('#page-content')
  if (!content) return

  content.innerHTML = page === 'NEXORA AI' ? renderAIPage() : renderUniverse()
}

function handleUpgradeClick(event) {
  const action = event.target.closest('[data-nx-action]')
  if (action?.dataset.nxAction === 'clear-chat') {
    if (!confirm('Clear your saved NEXORA AI conversation?')) return
    chatHistory = []
    saveJSON(STORAGE.chat, chatHistory)
    const messages = document.querySelector('#nx-chat-messages')
    if (messages) messages.innerHTML = renderChatMessages()
    return
  }

  const open = event.target.closest('[data-nx-open]')
  if (open) {
    const page = open.dataset.nxOpen
    setActivePage(page)
    const content = document.querySelector('#page-content')
    if (content) content.innerHTML = renderUniverse()
    return
  }

  const toolButton = event.target.closest('[data-ai-tool]')
  if (toolButton) {
    const tool = AI_TOOLS.find(item => item.id === toolButton.dataset.aiTool)
    if (!tool) return

    selectedTool = tool.id
    const input = document.querySelector('#nx-ai-input')
    if (input) {
      input.value = `${tool.prompt}\n\nMy topic or question: `
      input.focus()
    }

    document.querySelectorAll('.nx-ai-tool').forEach(button => {
      button.classList.toggle('selected', button === toolButton)
    })
    return
  }

  if (event.target.closest('#timer-start')) {
    // Focus completion is detected from the saved session counter below.
  }
}

function handleUpgradeSubmit(event) {
  if (event.target.id !== 'nx-ai-form') return
  event.preventDefault()

  const input = document.querySelector('#nx-ai-input')
  if (!input) return

  sendAIMessage(input.value)
}

function watchExistingApp() {
  const navigation = document.querySelector('.navigation')
  const pageContent = document.querySelector('#page-content')
  if (!navigation || !pageContent) return false

  addUpgradeNavigation()

  navigation.addEventListener('click', handleUpgradeNavigation)
  pageContent.addEventListener('click', handleUpgradeClick)
  pageContent.addEventListener('submit', handleUpgradeSubmit)

  // Detect when the original app re-renders its Dashboard.
  const pageObserver = new MutationObserver(() => {
    addUpgradeNavigation()

    if (document.querySelector('#page-title')?.textContent === 'Dashboard') {
      let panel = document.querySelector('#nx-dashboard-extra')
      if (!panel) {
        panel = document.createElement('div')
        panel.id = 'nx-dashboard-extra'
        pageContent.appendChild(panel)
      }
      panel.innerHTML = dashboardPanel()
      renderUpgradeWidgets()
    }
  })

  pageObserver.observe(pageContent, { childList: true, subtree: false })

  // Track original app actions without modifying its existing handlers.
  pageContent.addEventListener('submit', event => {
    if (event.target.id === 'note-form') {
      setTimeout(() => completeTrackedAction('note'), 100)
    }
  }, true)

  pageContent.addEventListener('click', event => {
    const assignment = event.target.closest('[data-assignment-action="toggle"]')
    if (assignment) {
      const id = Number(assignment.dataset.id)
      const before = readJSON('nexora-assignments', []).find(item => item.id === id)

      setTimeout(() => {
        const after = readJSON('nexora-assignments', []).find(item => item.id === id)
        if (before && after && !before.completed && after.completed) {
          completeTrackedAction('assignment')
        }
      }, 100)
    }
  }, true)

  // Focus sessions are saved by the original Focus Mode code.
  let lastFocusCount = Number(localStorage.getItem('nexora-focus-sessions') || 0)

  setInterval(() => {
    const current = Number(localStorage.getItem('nexora-focus-sessions') || 0)
    if (current > lastFocusCount) {
      for (let i = lastFocusCount; i < current; i++) completeTrackedAction('focus')
    }
    lastFocusCount = current
  }, 1500)

  return true
}

/* ---------------- STARTUP ---------------- */

function startNexoraUpgrade() {
  updateStreak()

  const start = Date.now()
  const timer = setInterval(() => {
    if (watchExistingApp()) {
      clearInterval(timer)
      renderUpgradeWidgets()
      return
    }

    if (Date.now() - start > 15000) {
      clearInterval(timer)
      console.warn('NEXORA upgrade could not find the main dashboard.')
    }
  }, 250)
}

startNexoraUpgrade()