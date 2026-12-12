// Light theme only. The old day/night switch button has been removed.
// This also clears any dark-mode choice a visitor saved earlier, so everyone sees the light site.
(function () {
  try { localStorage.removeItem("vasista-theme"); } catch (e) {}
  document.documentElement.removeAttribute("data-theme");
})();
