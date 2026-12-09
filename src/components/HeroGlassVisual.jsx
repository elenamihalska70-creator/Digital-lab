import { useEffect, useRef, useState } from "react";
import "./HeroGlassVisual.css";
import { createHeroSound } from "./heroGlassSound";

// DL-HERO-WEBSITE-01 — Glass Cubes hero visual (validated in DigitalLab-Design-Lab/prototypes/hero-final-01).
// The poster is the first frame of the loop, so the video takes over without a visible jump.
const VIDEO_SRC = "/media/hero/glass-cubes-loop.mp4";
const POSTER_SRC = "/media/hero/glass-cubes-poster.webp";
const motionQuery = "(prefers-reduced-motion: reduce)";

// Video policy (docs/DL-VIDEO-OPTIMIZATION.md): this is the only clip the site downloads without interaction.
// It is never requested with prefers-reduced-motion, with the browser's data saver (Save-Data) or on 2G.
// The download starts well after the load event: the build prerender captures the DOM 300 ms after load,
// so prerendered HTML only ever contains the poster (asserted by scripts/check-hero-ui.mjs).
const LOAD_DELAY_MS = 1200;

function prefersLowData() {
  const connection = navigator.connection;
  return Boolean(connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || "")));
}

export function HeroGlassVisual({ isEnglish = false }) {
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(motionQuery).matches,
  );
  const [shouldLoad, setShouldLoad] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  // DL-HERO-05 — optional original sound, off by default, started only by a click on the sound button.
  const soundRef = useRef(null);
  const [soundOn, setSoundOn] = useState(false);
  const [soundAvailable] = useState(() => typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext));

  useEffect(() => {
    const media = window.matchMedia(motionQuery);
    const change = () => {
      setReducedMotion(media.matches);
      if (media.matches) setSoundOn(false); // the video and its sound stop together
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  // Load the clip only once the page itself has loaded and the browser is idle: the poster is the first paint.
  useEffect(() => {
    if (reducedMotion || shouldLoad || prefersLowData()) return undefined;
    let idleId;
    let timerId;
    const load = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(() => setShouldLoad(true), { timeout: 1500 });
      else setShouldLoad(true);
    };
    const start = () => { timerId = window.setTimeout(load, LOAD_DELAY_MS); };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (idleId && "cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      window.clearTimeout(timerId);
    };
  }, [reducedMotion, shouldLoad]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || !("IntersectionObserver" in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Play only while the hero is on screen, motion is allowed and the visitor has not paused it.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;
    if (reducedMotion || paused || !visible) {
      video.pause();
      return;
    }
    video.muted = true;
    const playback = video.play();
    if (playback) playback.catch(() => {});
  }, [shouldLoad, reducedMotion, paused, visible]);

  const animated = shouldLoad && !reducedMotion;

  // The sound engine follows the video element: created lazily, told when the element changes, closed on unmount.
  useEffect(() => {
    const sound = soundRef.current;
    if (!sound) return;
    if (animated) sound.videoChanged();
    else {
      // no video any more (reduced motion switched on): the sound has nothing to follow
      sound.disable();
      sound.videoChanged();
    }
  }, [animated]);
  useEffect(() => () => soundRef.current?.destroy(), []);
  useEffect(() => {
    if (!rootRef.current) return;
    // read-only diagnostics for scripts/check-hero-sound.mjs
    rootRef.current.dlHeroSoundState = () => soundRef.current?.state() ?? null;
  }, []);

  const toggleSound = () => {
    soundRef.current ||= createHeroSound({ getVideo: () => videoRef.current });
    if (soundOn) {
      setSoundOn(false);
      soundRef.current.disable();
      return;
    }
    setSoundOn(true);
    // called synchronously inside the click: the browser only allows audio after a user gesture
    soundRef.current.enable().catch(() => {
      setSoundOn(false);
      soundRef.current?.disable();
    });
  };

  return (
    <div className="hero-glass-visual" ref={rootRef} aria-hidden={animated ? undefined : "true"}>
      <div className={`hero-glass-media${animated && isPlaying ? " is-playing" : ""}`} aria-hidden="true">
        <img className="hero-glass-poster" src={POSTER_SRC} alt="" width="1280" height="720" decoding="async" />
        {animated && (
          <video
            ref={videoRef}
            className="hero-glass-video"
            src={VIDEO_SRC}
            poster={POSTER_SRC}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            tabIndex={-1}
            onPlaying={() => setIsPlaying(true)}
          />
        )}
      </div>
      {animated && (
        <button
          type="button"
          className="hero-glass-pause"
          aria-pressed={paused}
          aria-label={paused
            ? (isEnglish ? "Play the background animation" : "Reprendre l’animation d’arrière-plan")
            : (isEnglish ? "Pause the background animation" : "Mettre en pause l’animation d’arrière-plan")}
          onClick={() => setPaused((value) => !value)}
        >
          <span aria-hidden="true">{paused ? "▶" : "Ⅱ"}</span>
        </button>
      )}
      {animated && soundAvailable && (
        <button
          type="button"
          className="hero-glass-sound"
          aria-pressed={soundOn}
          aria-label={soundOn
            ? (isEnglish ? "Turn the sound off" : "Couper le son")
            : (isEnglish ? "Turn the sound on" : "Activer le son")}
          onClick={toggleSound}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
            {soundOn
              ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
              : <path d="m16 9 5 6M21 9l-5 6" />}
          </svg>
        </button>
      )}
    </div>
  );
}
