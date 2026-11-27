
import {
  registerUser,
  loginUser,
  loginWithGoogle,
  resetPassword,
  updatePassword
} from './auth.js'

// =====================================
// NEXORA AUTHENTICATION SCREEN
// =====================================

export function showAuthScreen(container, onSuccess) {
  let currentMode = 'login'
  let busy = false

  function render() {
    container.innerHTML = `
      <div class="auth-page">
        <div class="auth-card">

          <div class="brand auth-brand">
            <div class="brand-icon">N</div>
            <span>NEXORA</span>
          </div>

          <h1>
            ${currentMode === 'login'
              ? 'Welcome back!'
              : currentMode === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
          </h1>

          <p class="auth-description">
            ${currentMode === 'login'
              ? 'Sign in to continue your learning journey.'
              : currentMode === 'signup'
                ? 'Join NEXORA and organize your learning.'
                : 'We will send you a password reset link.'}
          </p>

          <div
            id="auth-message"
            class="auth-message"
            role="status"
            aria-live="polite"
          ></div>

          ${currentMode === 'reset' ? `
            <form id="reset-form">
              <label for="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                placeholder="you@example.com"
                autocomplete="email"
                required
              >

              <button class="primary-button" type="submit">
                Send reset link
              </button>
            </form>
          ` : `
            <form id="auth-form">

              ${currentMode === 'signup' ? `
                <label for="auth-name">Your name</label>
                <input
                  id="auth-name"
                  type="text"
                  placeholder="Your name"
                  maxlength="60"
                  autocomplete="name"
                  required
                >
              ` : ''}

              <label for="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                placeholder="you@example.com"
                autocomplete="email"
                required
              >

              <label for="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                placeholder="At least 8 characters"
                minlength="8"
                autocomplete="${
                  currentMode === 'login'
                    ? 'current-password'
                    : 'new-password'
                }"
                required
              >

              ${currentMode === 'login' ? `
                <button
                  class="auth-text-button"
                  type="button"
                  id="forgot-password"
                >
                  Forgot password?
                </button>
              ` : ''}

              <button class="primary-button" type="submit">
                ${currentMode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>

            <div class="auth-divider">
              <span>OR</span>
            </div>

            <button
              class="google-button"
              type="button"
              id="google-login"
            >
              Continue with Google
            </button>
          `}

          <div class="auth-switch">
            ${currentMode === 'login'
              ? `Don't have an account?
                 <button type="button" id="switch-auth">
                   Sign up
                 </button>`
              : currentMode === 'signup'
                ? `Already have an account?
                   <button type="button" id="switch-auth">
                     Sign in
                   </button>`
                : `<button type="button" id="back-auth">
                     Back to sign in
                   </button>`}
          </div>

        </div>
      </div>
    `
  }

  function showMessage(message, type = 'error') {
    const element = container.querySelector('#auth-message')

    if (!element) return

    element.textContent = message
    element.className = `auth-message ${type}`
  }

  function setBusy(value, button, originalText) {
    busy = value

    container.querySelectorAll('button').forEach(item => {
      item.disabled = value
    })

    if (button) {
      button.textContent = value
        ? 'Please wait...'
        : originalText
    }
  }

  function friendlyError(error) {
    const message = String(error?.message || '').toLowerCase()

    if (
      message.includes('invalid login credentials')
    ) {
      return 'Email or password is incorrect. If you just signed up, check your email and confirm your account first.'
    }

    if (
      message.includes('email not confirmed')
    ) {
      return 'Your email is not confirmed yet. Open the confirmation email from Supabase, then try signing in.'
    }

    if (
      message.includes('already registered') ||
      message.includes('user already registered')
    ) {
      return 'An account with this email already exists. Try signing in instead.'
    }

    if (
      message.includes('password should be at least')
    ) {
      return 'Your password does not meet the minimum length requirement.'
    }

    if (
      message.includes('unsupported provider')
    ) {
      return 'Google sign-in is not enabled in Supabase yet. We need to configure the Google provider.'
    }

    if (
      message.includes('network') ||
      message.includes('fetch')
    ) {
      return 'Connection problem. Check your internet connection and try again.'
    }

    return error?.message || 'Something went wrong. Please try again.'
  }

  // =====================================
  // FORM SUBMISSION
  // =====================================

  async function handleSubmit(event) {
    const form = event.target

    if (![
      'auth-form',
      'reset-form'
    ].includes(form.id)) return

    event.preventDefault()

    if (busy) return

    const button = form.querySelector(
      'button[type="submit"]'
    )

    const originalText = button.textContent

    setBusy(true, button, originalText)
    showMessage('Connecting securely to NEXORA...', 'success')

    try {
      if (form.id === 'auth-form') {
        const email = container
          .querySelector('#auth-email')
          .value
          .trim()

        const password = container
          .querySelector('#auth-password')
          .value

        if (currentMode === 'signup') {
          const name = container
            .querySelector('#auth-name')
            .value
            .trim()

          if (!name) {
            throw new Error('Please enter your name.')
          }

          const { data, error } = await registerUser(
            email,
            password,
            name
          )

          if (error) throw error

          if (data.session) {
            showMessage('Account created successfully!', 'success')
            await onSuccess?.()
          } else {
            showMessage(
              'Your account was created. Check your email for the confirmation link. Confirm it before signing in.',
              'success'
            )
          }
        } else {
          const { error } = await loginUser(email, password)

          if (error) throw error

          showMessage('Sign-in successful!', 'success')
          await onSuccess?.()
        }
      }

      if (form.id === 'reset-form') {
        const email = container
          .querySelector('#auth-email')
          .value
          .trim()

        const { error } = await resetPassword(email)

        if (error) throw error

        showMessage(
          'If an account exists for that email, a password reset link will be sent.',
          'success'
        )
      }
    } catch (error) {
      console.error('NEXORA authentication error:', error)
      showMessage(friendlyError(error))
    } finally {
      if (button.isConnected) {
        setBusy(false, button, originalText)
      } else {
        busy = false
      }
    }
  }

  // =====================================
  // BUTTON CLICKS
  // =====================================

  async function handleClick(event) {
    const target = event.target.closest('button')

    if (!target || busy) return

    if (target.id === 'switch-auth') {
      currentMode = currentMode === 'login'
        ? 'signup'
        : 'login'

      render()
      return
    }

    if (target.id === 'forgot-password') {
      currentMode = 'reset'
      render()
      return
    }

    if (target.id === 'back-auth') {
      currentMode = 'login'
      render()
      return
    }

    if (target.id === 'google-login') {
      const originalText = target.textContent

      setBusy(true, target, originalText)

      showMessage(
        'Connecting to Google...',
        'success'
      )

      try {
        const { error } = await loginWithGoogle()

        if (error) throw error

      } catch (error) {
        console.error('Google sign-in error:', error)
        showMessage(friendlyError(error))

        if (target.isConnected) {
          setBusy(false, target, originalText)
        } else {
          busy = false
        }
      }
    }
  }

  container.addEventListener('submit', handleSubmit)
  container.addEventListener('click', handleClick)

  render()

  return function cleanup() {
    container.removeEventListener('submit', handleSubmit)
    container.removeEventListener('click', handleClick)
  }
}

// =====================================
// PASSWORD RECOVERY SCREEN
// =====================================

export function showPasswordUpdateScreen(container, onSuccess) {
  let busy = false

  container.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">

        <div class="brand auth-brand">
          <div class="brand-icon">N</div>
          <span>NEXORA</span>
        </div>

        <h1>Choose a new password</h1>

        <p class="auth-description">
          Create a new password for your account.
        </p>

        <div
          id="auth-message"
          class="auth-message"
          role="status"
          aria-live="polite"
        ></div>

        <form id="recovery-password-form">

          <label for="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <label for="confirm-new-password">
            Confirm password
          </label>

          <input
            id="confirm-new-password"
            type="password"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <button class="primary-button" type="submit">
            Update password
          </button>

        </form>
      </div>
    </div>
  `

  function showMessage(message, type = 'error') {
    const element = container.querySelector('#auth-message')

    element.textContent = message
    element.className = `auth-message ${type}`
  }

  async function handleRecovery(event) {
    if (event.target.id !== 'recovery-password-form') return

    event.preventDefault()

    if (busy) return

    const button = container.querySelector(
      'button[type="submit"]'
    )

    const originalText = button.textContent

    busy = true
    button.disabled = true
    button.textContent = 'Please wait...'

    try {
      const password = container
        .querySelector('#new-password')
        .value

      const confirmation = container
        .querySelector('#confirm-new-password')
        .value

      if (password !== confirmation) {
        throw new Error('The passwords do not match.')
      }

      const { error } = await updatePassword(password)

      if (error) throw error

      showMessage(
        'Your password has been updated successfully!',
        'success'
      )

      setTimeout(() => {
        onSuccess?.()
      }, 1000)

    } catch (error) {
      console.error('Password recovery error:', error)

      showMessage(
        error.message || 'Could not update your password.'
      )

    } finally {
      busy = false

      if (button.isConnected) {
        button.disabled = false
        button.textContent = originalText
      }
    }
  }

  container.addEventListener('submit', handleRecovery)

  return function cleanupRecovery() {
    container.removeEventListener('submit', handleRecovery)
  }
}
