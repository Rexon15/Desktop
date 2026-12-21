(() => {
  const menuToggle = document.querySelector(".menu-toggle");
  const primaryNav = document.querySelector("#primary-nav");

  if (!document.body || document.querySelector(".dynamic-island")) return;

  const style = document.createElement("style");
  style.textContent = `
    .menu-toggle { display: none !important; }
    .dynamic-island {
      position: fixed; top: 14px; left: 50%; z-index: 90;
      width: min(290px, calc(100vw - 32px)); overflow: hidden;
      border-radius: 28px; background: #0e0e0f; color: #f6f3ee;
      box-shadow: 0 16px 40px rgba(14,14,15,.28);
      transform: translateX(-50%);
      transition: width .3s ease, border-radius .25s ease, box-shadow .25s ease;
      font: 600 13px/1.4 "Segoe UI", sans-serif;
    }
    .dynamic-island.is-expanded {
      width: min(560px, calc(100vw - 24px)); border-radius: 22px;
      box-shadow: 0 24px 70px rgba(14,14,15,.42);
    }
    .dynamic-island-progress { height: 2px; background: rgba(255,255,255,.12); }
    .dynamic-island-progress span {
      display: block; width: 100%; height: 100%;
      background: linear-gradient(90deg, #d7c4a5, #fff0cf);
      transform: scaleX(0); transform-origin: left;
    }
    .dynamic-island-trigger {
      display: flex; width: 100%; min-height: 42px; align-items: center;
      gap: 12px; padding: 8px 14px; border: 0; background: transparent;
      color: inherit; cursor: pointer; font: inherit; text-align: left;
    }
    .dynamic-island-kicker {
      color: #d7c4a5; font-size: 10px; letter-spacing: .14em;
      text-transform: uppercase;
    }
    .dynamic-island-current { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dynamic-island-chevron { color: #d7c4a5; transition: transform .2s ease; }
    .dynamic-island.is-expanded .dynamic-island-chevron { transform: rotate(180deg); }
    .dynamic-island-panel {
      display: none; grid-template-columns: 1fr 1fr; gap: 14px;
      max-height: min(52vh, 420px); padding: 0 14px 14px; overflow: auto;
    }
    .dynamic-island.is-expanded .dynamic-island-panel { display: grid; }
    .dynamic-island-search, .dynamic-island-empty { grid-column: 1 / -1; }
    .dynamic-island-search { display: grid; gap: 6px; }
    .dynamic-island-search input {
      width: 100%; min-height: 40px; padding: 0 12px;
      border: 1px solid rgba(255,255,255,.16); border-radius: 12px;
      outline: none; background: rgba(255,255,255,.08); color: inherit; font: inherit;
    }
    .dynamic-island-search input:focus-visible {
      border-color: #d7c4a5; box-shadow: 0 0 0 3px rgba(215,196,165,.18);
    }
    .dynamic-island-search input::placeholder,
    .dynamic-island-results, .dynamic-island-empty { color: #b7b1a8; }
    .dynamic-island-results, .dynamic-island-empty { margin: 0; font-size: 11px; }
    .dynamic-island-group h3 {
      margin: 0 0 8px; color: #b7b1a8; font-size: 10px;
      letter-spacing: .14em; text-transform: uppercase;
    }
    .dynamic-island-group ul {
      display: grid; gap: 4px; margin: 0; padding: 0; list-style: none;
    }
    .dynamic-island-group li[hidden], .dynamic-island-group[hidden],
    .dynamic-island-empty[hidden] { display: none !important; }
    .dynamic-island-group button {
      width: 100%; padding: 8px 10px; border: 0; border-radius: 12px;
      background: rgba(255,255,255,.06); color: inherit; cursor: pointer;
      font: inherit; text-align: left;
    }
    .dynamic-island-group button:hover,
    .dynamic-island-group button:focus-visible { background: rgba(255,255,255,.14); }
    .dynamic-island-group button[aria-current="location"] {
      background: rgba(215,196,165,.18); color: #fff0cf;
    }
    .dynamic-island-group button.is-trial { background: #f3efe6; color: #171717; }
    @media (max-width: 560px) { .dynamic-island-panel { grid-template-columns: 1fr; } }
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
})();