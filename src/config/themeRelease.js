// DL-THEME-01: release switch of the Light Mode. Plain constant (no import.meta) so that both the app and
// vite.config.js (Node) can read it. While false, every route is forced to Dark and the stored preference is
// neither read nor written. Turning it on is LOT DL-THEME-07 only.
export const lightModeReleased = false;
