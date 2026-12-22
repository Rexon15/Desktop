export function initializeWidgets() {
  const launcher = document.querySelector(".whatsapp-launcher");
  if (!launcher || launcher.parentElement?.classList.contains("whatsapp-widget")) return;

  const widget = document.createElement("aside");
  widget.className = "whatsapp-widget";
  widget.setAttribute("aria-label", "WhatsApp contact");
  const toggle = document.createElement("button");
  toggle.className = "whatsapp-collapse";
  toggle.type = "button";
  toggle.textContent = "−";
  toggle.setAttribute("aria-expanded", "true");
  toggle.setAttribute("aria-label", "Minimize WhatsApp contact");
  launcher.querySelector(":scope > span:last-child")?.classList.add("whatsapp-label");

  launcher.before(widget);
  widget.append(toggle, launcher);

  const setCollapsed = (collapsed) => {
    widget.classList.toggle("is-collapsed", collapsed);
    toggle.textContent = collapsed ? "+" : "−";
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute("aria-label", collapsed ? "Expand WhatsApp contact" : "Minimize WhatsApp contact");
  };

  toggle.addEventListener("click", () => setCollapsed(!widget.classList.contains("is-collapsed")));
  if (window.matchMedia("(max-width: 600px)").matches) setCollapsed(true);
}
