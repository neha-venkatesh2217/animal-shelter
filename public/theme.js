// Apply the saved preference before the page renders, including account pages.
(() => {
  const key = "animal-shelter-theme";
  let theme = "light";
  try {
    if (localStorage.getItem(key) === "dark") theme = "dark";
  } catch { /* The selector still works when browser storage is unavailable. */ }

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll("[data-theme-select]").forEach((select) => {
      select.value = theme;
    });
  }

  applyTheme();
  document.addEventListener("DOMContentLoaded", applyTheme);
  document.addEventListener("change", (event) => {
    if (!event.target.matches("[data-theme-select]")) return;
    theme = event.target.value === "dark" ? "dark" : "light";
    applyTheme();
    try { localStorage.setItem(key, theme); } catch { /* Keep the session preference. */ }
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== key && event.key !== null) return;
    theme = event.newValue === "dark" ? "dark" : "light";
    applyTheme();
  });
})();
