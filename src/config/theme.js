// DL-THEME-01: theme configuration. The Light Mode stays disabled unless lightModeReleased is true or a local
// build sets VITE_LIGHT_PREVIEW=true (never published).
import { lightModeReleased } from "./themeRelease.js";

export { lightModeReleased };
export const lightModePreview = import.meta.env.VITE_LIGHT_PREVIEW === "true";
export const lightModeEnabled = lightModeReleased || lightModePreview;
export const THEME_STORAGE_KEY = "dl-theme";
export const LIGHT_THEME_COLOR = "#F0F3F9";

// Routes kept in Dark for this first version: Design System and client area / portal.
// Must stay identical to the regular expression of the inline script in index.html (checked by check:theme:core).
export const THEME_LOCKED_PATH = /^\/(?:design-system|login|dashboard|espace-client|admin|sign-up|signup|register)(?:\/|$)/i;
export const isThemeLockedPath = (pathname) => THEME_LOCKED_PATH.test(pathname || "/");
