import { supabase } from "./supabaseClient.js";

// Register a new user
export async function registerUser(email, password, name) {
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name
      },
      emailRedirectTo: window.location.origin
    }
  });
}

// Login with email and password
export async function loginUser(email, password) {
  return supabase.auth.signInWithPassword({
    email,
    password
  });
}

// Login with Google
export async function loginWithGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin
    }
  });
}

// Request a password reset
export async function resetPassword(email) {
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  });
}

// Update password after recovery
export async function updatePassword(password) {
  return supabase.auth.updateUser({ password });
}

// Logout
export async function logoutUser() {
  return supabase.auth.signOut();
}

// Get current session
export async function getCurrentSession() {
  return supabase.auth.getSession();
}

// Listen for authentication changes
export function listenToAuthChanges(callback) {
  return supabase.auth.onAuthStateChange(callback);
}