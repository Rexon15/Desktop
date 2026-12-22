export function initializeSiteContent() {
  const banner = document.querySelector(".seasonal-banner[data-show-from][data-show-until]");
  if (banner) {
    const now = Date.now();
    const start = Date.parse(`${banner.dataset.showFrom}T00:00:00Z`);
    const end = Date.parse(`${banner.dataset.showUntil}T23:59:59Z`);
    banner.hidden = !Number.isFinite(start) || !Number.isFinite(end) || now < start || now > end;
  }

  const currentYear = document.getElementById("current-year");
  if (currentYear) currentYear.textContent = String(new Date().getFullYear());
}
