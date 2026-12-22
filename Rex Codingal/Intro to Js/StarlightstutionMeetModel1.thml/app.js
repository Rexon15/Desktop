(() => {
  const menuToggle = document.querySelector(".menu-toggle");
  const primaryNav = document.querySelector("#primary-nav");

  if (!document.body || document.querySelector(".dynamic-island")) return;

  const style = document.createElement("style");
  style.textContent = `
    .menu-toggle { display: none !important; }
    .dynamic-island {
      position: fixed; top: 14px; left: 50%; z-index: 90;
      width: min(320px, calc(100vw - 32px)); overflow: hidden;
      border-radius: 28px; background: #0e0e0f; color: #f6f3ee;
      border: 1px solid rgba(255,255,255,.18);
      box-shadow: 0 16px 40px rgba(14,14,15,.36);
      transform: translateX(-50%);
      transition: width .3s ease, border-radius .25s ease, box-shadow .25s ease;
      font: 600 14px/1.5 "Segoe UI", Arial, sans-serif;
    }
    .dynamic-island.is-expanded {
      width: min(620px, calc(100vw - 24px)); border-radius: 22px;
      box-shadow: 0 24px 70px rgba(14,14,15,.42);
    }
    .dynamic-island-progress { height: 3px; background: rgba(255,255,255,.18); }
    .dynamic-island-progress span {
      display: block; width: 100%; height: 100%;
      background: linear-gradient(90deg, #d7c4a5, #fff0cf);
      transform: scaleX(0); transform-origin: left;
    }
    .dynamic-island-trigger {
      display: flex; width: 100%; min-height: 48px; align-items: center;
      gap: 12px; padding: 10px 14px; border: 0; background: transparent;
      color: #fff; cursor: pointer; font: inherit; text-align: left;
    }
    .dynamic-island-trigger:focus-visible {
      outline: 3px solid #fff0cf; outline-offset: -5px;
      border-radius: 24px;
    }
    .dynamic-island-kicker {
      color: #f0dbaa; font-size: 11px; letter-spacing: .14em;
      text-transform: uppercase;
    }
    .dynamic-island-current { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dynamic-island-chevron { color: #d7c4a5; transition: transform .2s ease; }
    .dynamic-island.is-expanded .dynamic-island-chevron { transform: rotate(180deg); }
    .dynamic-island-panel {
      display: none; grid-template-columns: 1fr 1fr; gap: 16px;
      max-height: min(60vh, 460px); padding: 2px 14px 14px; overflow: auto;
      overscroll-behavior: contain;
    }
    .dynamic-island-panel[hidden] { display: none !important; }
    .dynamic-island.is-expanded .dynamic-island-panel { display: grid; }
    .dynamic-island-search, .dynamic-island-empty { grid-column: 1 / -1; }
    .dynamic-island-search { display: grid; gap: 6px; }
    .dynamic-island-search input {
      width: 100%; min-height: 44px; padding: 0 12px;
      border: 2px solid rgba(255,255,255,.38); border-radius: 12px;
      outline: none; background: rgba(255,255,255,.08); color: inherit; font: inherit;
    }
    .dynamic-island-search input:focus-visible {
      border-color: #fff0cf; box-shadow: 0 0 0 3px rgba(255,240,207,.24);
    }
    .dynamic-island-search input::placeholder,
    .dynamic-island-results, .dynamic-island-empty { color: #ddd8cf; }
    .dynamic-island-results, .dynamic-island-empty { margin: 0; font-size: 12px; }
    .dynamic-island-group h3 {
      margin: 0 0 8px; color: #e8e2d8; font-size: 12px;
      letter-spacing: .14em; text-transform: uppercase;
    }
    .dynamic-island-group ul {
      display: grid; gap: 4px; margin: 0; padding: 0; list-style: none;
    }
    .dynamic-island-group li[hidden], .dynamic-island-group[hidden],
    .dynamic-island-empty[hidden] { display: none !important; }
    .dynamic-island-group button {
      width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid rgba(255,255,255,.10);
      border-radius: 12px; background: rgba(255,255,255,.08); color: #fff;
      cursor: pointer; font: inherit; line-height: 1.35; text-align: left;
    }
    .dynamic-island-group button:hover { background: rgba(255,255,255,.18); }
    .dynamic-island-group button:focus-visible {
      outline: 3px solid #fff0cf; outline-offset: 2px;
      background: rgba(255,255,255,.18);
    }
    .dynamic-island-group button[aria-current="location"] {
      background: #d9bd82; color: #111; border-color: #fff0cf;
    }
    .dynamic-island-group button.is-trial { background: #fff; color: #171717; border-color: #fff; }
    .dynamic-island-group button.is-trial:focus-visible { outline-color: #d9bd82; }
    @media (max-width: 560px) {
      .dynamic-island { top: 8px; }
      .dynamic-island-panel { grid-template-columns: 1fr; gap: 12px; }
    }
    @media (prefers-contrast: more) {
      .dynamic-island { border: 2px solid #fff; }
      .dynamic-island-group button { border: 2px solid #fff; }
      .dynamic-island-search input { border: 2px solid #fff; }
    }
    @media (prefers-reduced-motion: reduce) {
      .dynamic-island, .dynamic-island-chevron { transition: none; }
    }
  `;
  document.head.append(style);

  if (menuToggle) menuToggle.hidden = true;

  const visibleLabel = (element, fallback) => {
    const heading = element.querySelector("h1, h2, h3, .form-heading, legend");
    return heading?.textContent.replace(/\s+/g, " ").trim() || fallback;
  };

  const pages = [];
  const seen = new Set();
  const addPage = (id, label) => {
    if (!id || seen.has(id) || !document.getElementById(id)) return;
    seen.add(id);
    pages.push({ id, label });
  };

  primaryNav?.querySelectorAll('a[href^="#"]').forEach((link) => {
    addPage(
      link.getAttribute("href").slice(1),
      link.textContent.replace(/\s+/g, " ").replace(/[↗↓]/g, "").trim()
    );
  });

  document.querySelectorAll("main section[id]").forEach((section) => {
    addPage(section.id, visibleLabel(section, section.id));
  });

  const formNames = {
    "trial-form": "Book a trial",
    "auth-form": "Sign in",
    "lumina-form": "Ask Lumina"
  };
  const forms = [...document.querySelectorAll("form")].filter((form) => form.id).map((form) => ({
    id: form.id,
    label: formNames[form.id] || form.getAttribute("aria-label") || visibleLabel(form, form.id),
    trial: form.id === "trial-form"
  }));

  const island = document.createElement("div");
  island.className = "dynamic-island";

  const progress = document.createElement("div");
  progress.className = "dynamic-island-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "Page scroll progress");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  const progressFill = document.createElement("span");
  progress.append(progressFill);

  const trigger = document.createElement("button");
  trigger.className = "dynamic-island-trigger";
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "dynamic-island-panel");
  trigger.setAttribute("aria-label", "Open quick navigation");

  const kicker = document.createElement("span");
  kicker.className = "dynamic-island-kicker";
  kicker.textContent = "Starlight";

  const current = document.createElement("span");
  current.className = "dynamic-island-current";
  current.textContent = "Pages and forms";

  const chevron = document.createElement("span");
  chevron.className = "dynamic-island-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "⌄";
  trigger.append(kicker, current, chevron);

  const panel = document.createElement("div");
  panel.className = "dynamic-island-panel";
  panel.id = "dynamic-island-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", "Quick navigation");
  panel.hidden = true;

  const searchWrap = document.createElement("div");
  searchWrap.className = "dynamic-island-search";
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search pages and forms…";
  search.setAttribute("aria-label", "Search pages and forms");

  const results = document.createElement("p");
  results.className = "dynamic-island-results";
  results.setAttribute("role", "status");
  results.setAttribute("aria-live", "polite");
  searchWrap.append(search, results);
  panel.append(searchWrap);

  const emptyState = document.createElement("p");
  emptyState.className = "dynamic-island-empty";
  emptyState.textContent = "No matching pages or forms.";
  emptyState.hidden = true;

  const entries = [];
  const pageButtons = new Map();

  function addGroup(title, items, kind) {
    const group = document.createElement("div");
    group.className = "dynamic-island-group";

    const heading = document.createElement("h3");
    heading.textContent = title;

    const list = document.createElement("ul");
    items.forEach((item) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.label;
      button.dataset.search = item.label.toLowerCase();
      if (item.trial) button.classList.add("is-trial");

      button.addEventListener("click", () => {
        current.textContent = item.label;
        setOpen(false);
        openTarget(item, kind);
      });

      if (kind === "page") pageButtons.set(item.id, button);
      entries.push({ button, row });
      row.append(button);
      list.append(row);
    });

    group.append(heading, list);
    panel.append(group);
  }

  addGroup("Pages", pages, "page");
  addGroup("Forms", forms, "form");
  panel.append(emptyState);

  function filterItems() {
    const query = search.value.trim().toLowerCase();
    let count = 0;

    entries.forEach(({ button, row }) => {
      const matches = !query || button.dataset.search.includes(query);
      row.hidden = !matches;
      if (matches) count += 1;
    });

    panel.querySelectorAll(".dynamic-island-group").forEach((group) => {
      group.hidden = ![...group.querySelectorAll("li")].some((row) => !row.hidden);
    });

    results.textContent = `${count} ${count === 1 ? "result" : "results"}`;
    emptyState.hidden = count > 0;
  }

  function setOpen(open, focusSearch = false) {
    island.classList.toggle("is-expanded", open);
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    trigger.setAttribute("aria-label", open ? "Close quick navigation" : "Open quick navigation");

    if (open && focusSearch) search.focus();
    if (!open) {
      search.value = "";
      filterItems();
    }
  }

  function openTarget(item, kind) {
    if (kind === "form" && item.id === "auth-form") {
      document.querySelector("[data-auth-open]")?.click();
      return;
    }
    if (kind === "form" && item.id === "lumina-form") {
      if (typeof setLuminaOpen === "function") setLuminaOpen(true);
      return;
    }

    const target = document.getElementById(item.id);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (kind === "form") {
      target?.querySelector("input:not([type=hidden]), select, textarea, button")?.focus({ preventScroll: true });
    }
  }

  trigger.addEventListener("click", () => {
    setOpen(trigger.getAttribute("aria-expanded") !== "true", true);
  });
  search.addEventListener("input", filterItems);

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setOpen(true, true);
    } else if (event.key === "Escape" && island.classList.contains("is-expanded")) {
      if (search.value) {
        search.value = "";
        filterItems();
      } else {
        setOpen(false);
        trigger.focus();
      }
    }
  });

  document.addEventListener("click", (event) => {
    if (!island.contains(event.target) && island.classList.contains("is-expanded")) {
      setOpen(false);
    }
  });

  const sections = pages.map((page) => document.getElementById(page.id)).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((observed) => {
      const visible = observed
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;

      const page = pages.find((item) => item.id === visible.target.id);
      if (!page) return;

      current.textContent = page.label;
      pageButtons.forEach((button) => button.removeAttribute("aria-current"));
      pageButtons.get(page.id)?.setAttribute("aria-current", "location");
    }, { threshold: 0.35 });

    sections.forEach((section) => observer.observe(section));
  }

  let frame = 0;
  function updateProgress() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const percent = max > 0 ? Math.round((window.scrollY / max) * 100) : 0;
      progressFill.style.transform = `scaleX(${percent / 100})`;
      progress.setAttribute("aria-valuenow", String(percent));
    });
  }

  window.addEventListener("scroll", updateProgress, { passive: true });
  window.addEventListener("resize", updateProgress);
  island.append(progress, trigger, panel);
  document.body.append(island);
  filterItems();
  updateProgress();

  const trialForm = document.getElementById("trial-form");

  if (trialForm) {
    const countrySelect = trialForm.querySelector("#country");
    const countryOptions = trialForm.querySelectorAll('input[name="countryOption"]');

    countryOptions.forEach((option) => {
      option.addEventListener("change", () => {
        if (option.checked && countrySelect) {
          countrySelect.value = option.value;
        }
      });
    });

    trialForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const submittedCountry = trialForm.querySelector('input[name="countryOption"]:checked');
      if (submittedCountry && countrySelect) {
        countrySelect.value = submittedCountry.value;
      }

      if (!trialForm.reportValidity()) return;

      const data = new FormData(trialForm);
      const selectedCountry = data.get("countryOption") || data.get("country");
      const subject = "Free trial booking request";
      const body = [
        "Hello Starlight Online Tuition,",
        "",
        "I would like to arrange a free trial.",
        "",
        `Name: ${data.get("contactName")}`,
        `Email: ${data.get("email")}`,
        `Phone: ${data.get("phone")}`,
        `Country: ${selectedCountry}`,
        `Student name: ${data.get("studentName")}`,
        `Referral code: ${data.get("referralCode") || "None"}`
      ].join("\n");
      const mailtoLink = `mailto:starlightstuition@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const status = document.getElementById("form-status");

      if (status) status.textContent = "Opening your email app...";
      window.location.href = mailtoLink;
    });
  }

  const authDialog = document.getElementById("auth-dialog");
  const authForm = document.getElementById("auth-form");
  const authNameField = document.getElementById("auth-name-field");
  const authName = document.getElementById("auth-name");
  const authEmail = document.getElementById("auth-email");
  const authPassword = document.getElementById("auth-password");
  const authSubmit = document.getElementById("auth-submit");
  const authTitle = document.getElementById("auth-title");
  const authDescription = document.getElementById("auth-description");
  const authSetupNotice = document.getElementById("auth-setup-notice");
  const authNavButton = document.querySelector("[data-auth-open]");
  let authMode = "signin";
  let supabaseClient = null;

  if (window.supabase?.createClient) {
    supabaseClient = window.supabase.createClient(
      "https://jnahvzwfugspjxeibrtd.supabase.co",
      "sb_publishable_Gsi9Ij38-7aiqySUGZLPLw_PBAoL8xB"
    );
  }

  function setAuthMode(mode) {
    authMode = mode;
    const signingUp = mode === "signup";

    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.authMode === mode));
    });

    if (authNameField) authNameField.hidden = !signingUp;
    if (authName) authName.disabled = !signingUp;
    if (authName) authName.required = signingUp;
    if (authPassword) authPassword.autocomplete = signingUp ? "new-password" : "current-password";
    if (authTitle) authTitle.textContent = signingUp ? "Create your account." : "Welcome back.";
    if (authDescription) authDescription.textContent = signingUp
      ? "Create a Starlight account to start learning."
      : "Sign in to continue to Starlight Online Tuition.";
    if (authSubmit) authSubmit.textContent = signingUp ? "Create account" : "Sign in";
  }

  function setSignedIn(session) {
    const user = session?.user;
    if (authNavButton) {
      authNavButton.textContent = user
        ? `Account (${user.email?.split("@")[0] || "signed in"})`
        : "Sign in";
      authNavButton.dataset.authOpen = user ? "signout" : "signin";
    }
  }

  if (authDialog) {
    if (supabaseClient) {
      if (authSetupNotice) authSetupNotice.hidden = true;
      [authName, authEmail, authPassword, authSubmit].forEach((field) => {
        if (field) field.disabled = false;
      });
    } else if (authSetupNotice) {
      authSetupNotice.textContent = "Sign-in could not start. Please refresh the page.";
    }

    document.querySelectorAll("[data-auth-open]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (button.dataset.authOpen === "signout" && supabaseClient) {
          await supabaseClient.auth.signOut();
          setSignedIn(null);
          return;
        }

        setAuthMode("signin");
        authDialog.showModal();
      });
    });

    document.querySelectorAll("[data-auth-close]").forEach((control) => {
      control.addEventListener("click", () => authDialog.close());
    });

    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
      button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
    });

    authDialog.addEventListener("click", (event) => {
      if (event.target === authDialog) authDialog.close();
    });

    authForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!supabaseClient || !authForm.reportValidity()) return;

      authSubmit.disabled = true;
      const email = authEmail.value.trim();
      const password = authPassword.value;

      try {
        if (authMode === "signup") {
          const { error } = await supabaseClient.auth.signUp({
            email,
            password,
            options: {
              data: { name: authName.value.trim() }
            }
          });
          if (error) throw error;
          if (authSetupNotice) {
            authSetupNotice.hidden = false;
            authSetupNotice.textContent = "Account created. Check your email if confirmation is required.";
          }
        } else {
          const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
          if (error) throw error;
          authDialog.close();
        }
      } catch (error) {
        if (authSetupNotice) {
          authSetupNotice.hidden = false;
          authSetupNotice.textContent = error.message || "Unable to sign in or create the account.";
        }
      } finally {
        authSubmit.disabled = false;
      }
    });

    if (supabaseClient) {
      supabaseClient.auth.getSession().then(({ data }) => setSignedIn(data.session));
      supabaseClient.auth.onAuthStateChange((_event, session) => setSignedIn(session));
    }
  }
})();