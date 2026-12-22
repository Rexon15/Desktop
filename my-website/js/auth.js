import { getSupabaseClient } from "./config.js";

export function initializeAuth() {
  const dialog = document.getElementById("auth-dialog");
  const form = document.getElementById("auth-form");
  const nameField = document.getElementById("auth-name-field");
  const name = document.getElementById("auth-name");
  const email = document.getElementById("auth-email");
  const password = document.getElementById("auth-password");
  const submit = document.getElementById("auth-submit");
  const title = document.getElementById("auth-title");
  const description = document.getElementById("auth-description");
  const notice = document.getElementById("auth-setup-notice");
  const navButton = document.querySelector("[data-auth-open]");
  if (!dialog || !form) return;

  const client = getSupabaseClient();
  let mode = "signin";

  function setMode(nextMode) {
    mode = nextMode;
    const signingUp = mode === "signup";
    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.authMode === mode));
    });
    if (nameField) nameField.hidden = !signingUp;
    if (name) {
      name.disabled = !signingUp;
      name.required = signingUp;
    }
    if (password) password.autocomplete = signingUp ? "new-password" : "current-password";
    if (title) title.textContent = signingUp ? "Create your account." : "Welcome back.";
    if (description) description.textContent = signingUp
      ? "Create a Starlight account to start learning."
      : "Sign in to continue to Starlight Online Tuition.";
    if (submit) submit.textContent = signingUp ? "Create account" : "Sign in";
  }

  function showNotice(message) {
    if (!notice) return;
    notice.hidden = false;
    notice.textContent = message;
  }

  function setSignedIn(session) {
    const user = session?.user;
    if (!navButton) return;
    navButton.textContent = user ? `Account (${user.email?.split("@")[0] || "signed in"})` : "Sign in";
    navButton.dataset.authOpen = user ? "signout" : "signin";
  }

  if (client) {
    [name, email, password, submit].forEach((field) => {
      if (field) field.disabled = false;
    });
    notice.hidden = true;
    client.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        setSignedIn(data.session);
      })
      .catch((error) => showNotice(`Could not check your session: ${error.message}`));
    client.auth.onAuthStateChange((_event, session) => setSignedIn(session));
  } else {
    showNotice("Sign-in is unavailable because the authentication service did not load. Please try again later.");
  }

  document.querySelectorAll("[data-auth-open]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.dataset.authOpen === "signout" && client) {
        const { error } = await client.auth.signOut();
        if (error) {
          showNotice(`Could not sign out: ${error.message}`);
          return;
        }
        setSignedIn(null);
        return;
      }
      setMode("signin");
      dialog.showModal();
    });
  });

  document.querySelectorAll("[data-auth-close]").forEach((control) => {
    control.addEventListener("click", () => dialog.close());
  });
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.authMode));
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client || !form.reportValidity()) return;
    submit.disabled = true;
    try {
      if (mode === "signup") {
        const { error } = await client.auth.signUp({
          email: email.value.trim(),
          password: password.value,
          options: { data: { name: name.value.trim() } }
        });
        if (error) throw error;
        showNotice("Account created. Check your email if confirmation is required.");
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: email.value.trim(),
          password: password.value
        });
        if (error) throw error;
        dialog.close();
      }
    } catch (error) {
      showNotice(error.message || "Unable to sign in or create the account.");
    } finally {
      submit.disabled = false;
    }
  });
}
