import { useEffect, useRef, useState } from "react";
import "./HeroGlassVisual.css";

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

  useEffect(() => {
    const media = window.matchMedia(motionQuery);
    const change = () => setReducedMotion(media.matches);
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
    </div>
  );
}
