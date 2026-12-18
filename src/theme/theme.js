// DL-THEME-01: theme attribute, stored preference and route lock.
// Disabled (default): Dark forced, the preference is neither read nor written, no listener is installed.
// Enabled: Light by default, explicit choice kept in localStorage["dl-theme"], synced across tabs,
// Design System and portal routes kept in Dark. Nothing is written on page load.
import "./theme.css";
import "./light/tokens.css";
import "./light/base.css";
import "./light/chrome.css";
import "./light/home.css";
import "./light/forms.css";
import "./light/pages-case.css";
import "./light/pages-editorial.css";
import "./light/pages-audit.css";
import "./light/pages-social.css";
import { lightModeEnabled, lightModePreview, THEME_STORAGE_KEY, LIGHT_THEME_COLOR, isThemeLockedPath } from "../config/theme.js";

const THEMES = ["light", "dark"];
const DEFAULT_THEME = "light";
const OWNED_META = 'meta[name="theme-color"][data-dl-theme]';
const listeners = new Set();
let switchToken = 0;
let currentPath = typeof window === "undefined" ? "/" : window.location.pathname;

const isTheme = (value) => THEMES.includes(value);

function readStoredTheme() {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null; // storage unavailable (strict private mode, blocked cookies): fall back to the default
  }
}

function writeStoredTheme(theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

// Only the meta created by the theme scripts is touched (also when it was serialized by the prerender).
function syncThemeColor(theme) {
  const head = document.head;
  if (!head) return;
  const owned = [...head.querySelectorAll(OWNED_META)];
  let meta = theme === "light" ? owned.shift() : null;
  owned.forEach((extra) => extra.remove()); // never more than one, none in Dark
  if (theme !== "light") return;
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("data-dl-theme", "");
    head.appendChild(meta);
  }
  meta.setAttribute("content", LIGHT_THEME_COLOR);
}

function applyTheme(theme, animate) {
  const root = document.documentElement;
  if (root.getAttribute("data-theme") === theme) {
    syncThemeColor(theme);
    return false;
  }
  if (animate) root.classList.add("theme-switching");
  root.setAttribute("data-theme", theme);
  syncThemeColor(theme);
  if (animate) {
    // Removed after two frames, or after 100 ms when frames are not running (hidden tab synced by `storage`).
    // Only the latest change removes the class.
    const token = ++switchToken;
    const done = () => { if (token === switchToken) root.classList.remove("theme-switching"); };
    requestAnimationFrame(() => requestAnimationFrame(done));
    setTimeout(done, 100);
  }
  return true;
}

function notify() {
  const theme = getTheme();
  listeners.forEach((listener) => listener(theme));
}

/** Theme chosen by the visitor (or the default), whatever the current route. */
export function getPreferredTheme() {
  if (!lightModeEnabled) return "dark";
  return readStoredTheme() ?? DEFAULT_THEME;
}

/** Theme displayed on the current route. */
export function getTheme() {
  if (!lightModeEnabled) return "dark";
  return isThemeLockedPath(currentPath) ? "dark" : getPreferredTheme();
}

/** Explicit choice of the visitor. No effect while the Light Mode is disabled. */
export function setTheme(theme) {
  if (!lightModeEnabled || !isTheme(theme)) return false;
  writeStoredTheme(theme);
  applyTheme(isThemeLockedPath(currentPath) ? "dark" : theme, true);
  notify();
  return true;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Called on every route change: locked routes are shown in Dark, the preference is restored elsewhere. */
export function applyRouteLock(pathname) {
  currentPath = pathname;
  if (!lightModeEnabled) {
    if (document.documentElement.getAttribute("data-theme") !== "dark") applyTheme("dark", false);
    return;
  }
  if (applyTheme(getTheme(), false)) notify();
}

if (lightModeEnabled && typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
    if (applyTheme(getTheme(), true)) notify();
  });
}

// Local preview builds only (VITE_LIGHT_PREVIEW=true, never published): hook used by check:theme:core.
// lightModePreview is a build-time constant, so this block is removed from normal builds (checked).
if (lightModePreview && typeof window !== "undefined") {
  window.__DL_THEME__ = { getTheme, getPreferredTheme, setTheme };
}
