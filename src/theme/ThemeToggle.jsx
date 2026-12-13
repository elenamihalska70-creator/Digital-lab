// DL-THEME-03: Dark / Light switch of the site header.
// Rendered only when the Light Mode is enabled (lightModeReleased, or a local VITE_LIGHT_PREVIEW build) and never on
// the routes kept in Dark: with the Light Mode disabled the public site is unchanged, to the pixel.
// Its styles (both themes) are injected with the component itself, so the normal build gets no new CSS rule.
// Two pressed / not pressed buttons; in the compact desktop header, a single button naming the action instead.
import { useState, useSyncExternalStore } from "react";
import toggleCss from "./theme-toggle.css?inline";
import { lightModeEnabled, isThemeLockedPath } from "../config/theme.js";
import { getTheme, setTheme, subscribe } from "./theme.js";

const COPY = {
  fr: {
    group: "Thème d’affichage",
    light: "Thème clair",
    dark: "Thème sombre",
    toLight: "Passer au thème clair",
    toDark: "Passer au thème sombre",
    current: "actif",
    onLight: "Thème clair activé",
    onDark: "Thème sombre activé",
  },
  en: {
    group: "Display theme",
    light: "Light theme",
    dark: "Dark theme",
    toLight: "Switch to the light theme",
    toDark: "Switch to the dark theme",
    current: "on",
    onLight: "Light theme on",
    onDark: "Dark theme on",
  },
};

const subscribeTheme = (onChange) => subscribe(onChange);

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ThemeToggleControl({ isEnglish }) {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "dark");
  const [announcement, setAnnouncement] = useState("");
  const copy = isEnglish ? COPY.en : COPY.fr;

  const choose = (next) => {
    if (next === theme) return;
    if (setTheme(next)) setAnnouncement(next === "light" ? copy.onLight : copy.onDark);
  };

  const target = theme === "light" ? "dark" : "light";
  const targetAction = target === "light" ? copy.toLight : copy.toDark;
  const TargetIcon = target === "light" ? SunIcon : MoonIcon;

  const options = [
    { value: "dark", label: copy.dark, action: copy.toDark, Icon: MoonIcon },
    { value: "light", label: copy.light, action: copy.toLight, Icon: SunIcon },
  ];

  return (
    <div className="theme-toggle" role="group" aria-label={copy.group}>
      <style>{toggleCss}</style>
      {options.map(({ value, label, action, Icon }) => {
        const isCurrent = theme === value;
        return (
          <button
            key={value}
            type="button"
            className={`theme-toggle-button${isCurrent ? " is-active" : ""}`}
            aria-pressed={isCurrent}
            data-tooltip={isCurrent ? `${label} (${copy.current})` : action}
            onClick={() => choose(value)}
          >
            <Icon />
            <span className="theme-toggle-label">{label}</span>
          </button>
        );
      })}
      {/* Compact desktop header only (shown by theme-toggle.css): one icon button naming the action. */}
      <button
        type="button"
        className="theme-toggle-switch"
        aria-label={targetAction}
        data-tooltip={targetAction}
        onClick={() => choose(target)}
      >
        <TargetIcon />
      </button>
      <span className="theme-toggle-status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}

export default function ThemeToggle({ isEnglish = false, pathname = "/" }) {
  if (!lightModeEnabled || isThemeLockedPath(pathname)) return null;
  return <ThemeToggleControl isEnglish={isEnglish} />;
}
