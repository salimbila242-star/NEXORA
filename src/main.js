import './style.css'

import {
  showAuthScreen,
  showPasswordUpdateScreen
} from './authScreen.js'

import {
  getCurrentSession,
  listenToAuthChanges,
  logoutUser
} from './auth.js'

// =====================================
// NEXORA AUTHENTICATION STARTUP
// =====================================

const app = document.querySelector('#app')

let dashboardStarted = false
let authScreenCleanup = null
let authSubscription = null
let currentSession = null
let recoveryMode = false

// =====================================
// SHOW LOGIN / SIGNUP
// =====================================

function showLogin() {
  dashboardStarted = false
  recoveryMode = false

  if (authScreenCleanup) {
    authScreenCleanup()
    authScreenCleanup = null
  }

  app.innerHTML = ''

  authScreenCleanup = showAuthScreen(
    app,
    async () => {
      const { data, error } = await getCurrentSession()

      if (error) {
        alert(error.message)
        return
      }

      if (data.session) {
        startDashboard(data.session)
      }
    }
  )
}

// =====================================
// SHOW PASSWORD RECOVERY
// =====================================

function showPasswordRecovery() {
  recoveryMode = true
  dashboardStarted = false

  if (authScreenCleanup) {
    authScreenCleanup()
    authScreenCleanup = null
  }

  app.innerHTML = ''

  authScreenCleanup = showPasswordUpdateScreen(
    app,
    async () => {
      const { data, error } = await getCurrentSession()

      if (error) {
        alert(error.message)
        return
      }

      if (data.session) {
        startDashboard(data.session)
      } else {
        showLogin()
      }
    }
  )
}

// =====================================
// START THE DASHBOARD
// =====================================

async function startDashboard(session) {
  if (!session || dashboardStarted) return

  dashboardStarted = true
  currentSession = session

  if (authScreenCleanup) {
    authScreenCleanup()
    authScreenCleanup = null
  }

  app.innerHTML = `
    <div style="
      min-height:100vh;
      display:flex;
      align-items:center;
      justify-content:center;
      color:white;
      font-family:Arial,sans-serif;
    ">
      <div style="text-align:center;">
        <h2>Welcome to NEXORA ✨</h2>
        <p>Preparing your learning space...</p>
      </div>
    </div>
  `

  try {
    await import('./app.js')
  } catch (error) {
    dashboardStarted = false

    console.error('NEXORA startup error:', error)

    app.innerHTML = `
      <div style="
        padding:40px;
        color:white;
        font-family:Arial,sans-serif;
      ">
        <h2>Something went wrong.</h2>
        <p>Check the browser console for the error.</p>
        <button onclick="location.reload()">
          Reload NEXORA
        </button>
      </div>
    `
  }
}

// =====================================
// LOGOUT
// =====================================

async function handleLogout() {
  const confirmed = confirm(
    'Are you sure you want to log out of NEXORA?'
  )

  if (!confirmed) return

  const { error } = await logoutUser()

  if (error) {
    alert(error.message)
    return
  }

  // Reload so the app module and its timer are fully reset.
  window.location.reload()
}

// =====================================
// AUTHENTICATION LISTENER
// =====================================

function setupAuthListener() {
  const { data } = listenToAuthChanges(
    (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        showPasswordRecovery()
        return
      }

      if (event === 'SIGNED_OUT') {
        window.location.reload()
        return
      }

      if (
        (event === 'SIGNED_IN' ||
          event === 'INITIAL_SESSION') &&
        session
      ) {
        currentSession = session

        if (!recoveryMode) {
          startDashboard(session)
        }
      }
    }
  )

  authSubscription = data.subscription
}

// =====================================
// INITIAL STARTUP
// =====================================

async function initializeNexora() {
  setupAuthListener()

  const { data, error } = await getCurrentSession()

  if (error) {
    console.error('Session error:', error)
    showLogin()
    return
  }

  if (recoveryMode) return

  if (data.session) {
    startDashboard(data.session)
  } else if (!dashboardStarted) {
    showLogin()
  }
}

// =====================================
// START
// =====================================

initializeNexora()

// =====================================
// CLEANUP
// =====================================

window.addEventListener('beforeunload', () => {
  if (authSubscription) {
    authSubscription.unsubscribe()
  }

  if (authScreenCleanup) {
    authScreenCleanup()
  }
})