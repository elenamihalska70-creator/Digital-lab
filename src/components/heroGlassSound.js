// DL-HERO-05 — optional sound of the Glass Cubes hero: the original audio of the source clip, prepared as a loop of
// exactly the video loop (14.833 s, docs/DL-HERO-05-SOUND.md).
//
// The video is the clock. The audio never loops on its own: each pass is started at the video's real position, plays
// to the end of the track and stops; the next pass starts when the video itself wraps back to 0. The seam of the
// track is silent (start and end below -55 dB), so waiting for the video there cannot be heard, and no drift can
// build up from one loop to the next (the video also freezes ~0.1 s on its last frame before wrapping).
// Within a pass the drift is measured continuously against video.currentTime; after a video micro-stall the audio
// is re-anchored with a short equal-power crossfade (no click, no dip).
// video.currentTime advances in steps of about 15 ms in some browsers, so decisions use the median of recent readings.
// Nothing is downloaded or created before the visitor's click; Web Audio gain drives the fades (iOS ignores
// HTMLMediaElement.volume). The audio follows the video: paused, buffering, off screen or hidden tab = silent.

export const HERO_SOUND_SRC = "/media/hero/glass-cubes-sound.mp3";

const VOLUME = 0.35;
const FADE_ON = 1.2; // activation
const FADE_OFF = 0.5; // deactivation
const FADE_RESUME = 0.35; // video resumes
const FADE_PAUSE = 0.2; // video pauses or stalls
const CROSSFADE = 0.08; // mid-loop re-anchoring (equal power)
const LEAD = 0.03; // scheduling margin
const CHECK_MS = 100;
const RESYNC_MID = 0.025; // s of (median) drift tolerated in the middle of the loop
// Right after a start or a wrap the video can sit on a frame for a few ms, so the first anchor is approximate:
// once, REFINE_AFTER_MS later (the track is still very soft there), a finer re-anchor is made if needed.
const REFINE_AFTER_MS = 600;
const RESYNC_FINE = 0.006;

// equal-power crossfade curves
const CURVE_STEPS = 32;
const FADE_IN_CURVE = Float32Array.from({ length: CURVE_STEPS }, (_, i) => Math.sin((i / (CURVE_STEPS - 1)) * Math.PI / 2));
const FADE_OUT_CURVE = Float32Array.from({ length: CURVE_STEPS }, (_, i) => Math.cos((i / (CURVE_STEPS - 1)) * Math.PI / 2));

const wrap = (value, length) => ((value % length) + length) % length;

export function createHeroSound({ getVideo, src = HERO_SOUND_SRC, fetchImpl = (url) => fetch(url) }) {
  const AudioContextClass = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  let ctx = null;
  let master = null;
  let buffer = null;
  let loading = null;
  let voice = null; // { source, gain, anchorCtx, anchorPos, endCtx }
  let enabled = false;
  let timer = 0;
  let lastVideoTime = 0;
  let resyncs = { wrap: 0, mid: 0, fine: 0 };
  let refineAt = 0;
  let samples = []; // recent drift readings: a median decides mid-loop corrections, never a single noisy reading
  const median = () => (samples.length ? [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)] : null);
  const listeners = [];

  const supported = () => Boolean(AudioContextClass);
  const loopLength = () => {
    const video = getVideo();
    return video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : buffer ? buffer.duration : 0;
  };
  const latency = () => (ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0);
  // A real stall is a "waiting" that lasts. Browsers fire waiting/playing pairs a millisecond apart at every loop
  // wrap and on micro-stalls: reacting to those would dip the sound, so a stall counts only after STALL_MS.
  let stalledSince = 0;
  const STALL_MS = 250;
  const stalled = () => stalledSince > 0 && performance.now() - stalledSince > STALL_MS;
  const videoRunning = (video) => video && !video.paused && !video.ended && !stalled() && !document.hidden;

  // where the audio should be when it is heard at ctx time `when`: the video position at that moment
  function targetPosition(video, when) {
    const length = loopLength();
    const ahead = Math.max(0, when - ctx.currentTime) + latency();
    return wrap(video.currentTime + ahead * (video.playbackRate || 1), length);
  }
  // the pass has played to the end of the track and waits, silent, for the video to wrap
  const voiceEnded = (v) => ctx.currentTime >= v.endCtx - 0.005;
  function drift(video) {
    if (!voice || voiceEnded(voice)) return null;
    const length = loopLength();
    const position = voice.anchorPos + (ctx.currentTime - voice.anchorCtx);
    return wrap(position - targetPosition(video, ctx.currentTime) + length / 2, length) - length / 2;
  }

  // fade: "linear" from silence (start, resume), "crossfade" against the current pass, or none (silent seam)
  function startVoice(video, fadeSeconds, mode = "linear") {
    const when = ctx.currentTime + LEAD;
    const length = Math.min(buffer.duration, loopLength());
    const position = Math.min(targetPosition(video, when), length - 0.001);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    if (!fadeSeconds) gain.gain.setValueAtTime(1, when);
    else if (mode === "crossfade" || mode === "fine") gain.gain.setValueCurveAtTime(FADE_IN_CURVE, when, fadeSeconds);
    else {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(1, when + fadeSeconds);
    }
    source.connect(gain).connect(master);
    source.start(when, position, length - position); // one pass, never a free-running loop
    const next = { source, gain, anchorCtx: when, anchorPos: position, endCtx: when + (length - position) };
    refineAt = mode === "fine" ? 0 : performance.now() + REFINE_AFTER_MS;
    const previous = voice;
    voice = next;
    if (previous) stopVoice(previous, fadeSeconds || 0.01, when, mode !== "linear");
    return next;
  }

  function stopVoice(v, fadeSeconds, from = ctx.currentTime, equalPower = false) {
    try {
      v.gain.gain.cancelScheduledValues(from);
      if (equalPower && v.gain.gain.value > 0.999) v.gain.gain.setValueCurveAtTime(FADE_OUT_CURVE, from, fadeSeconds);
      else {
        v.gain.gain.setValueAtTime(v.gain.gain.value, from);
        v.gain.gain.linearRampToValueAtTime(0, from + fadeSeconds);
      }
      v.source.stop(from + fadeSeconds + 0.02);
    } catch {
      // already stopped
    }
    v.source.onended = () => { v.source.disconnect(); v.gain.disconnect(); };
  }

  function rampMaster(target, seconds) {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(target, now + seconds);
  }

  function silence(seconds) {
    if (!ctx || !voice) return;
    stopVoice(voice, seconds);
    voice = null;
  }

  // keep the audio on the video: start, stop or re-anchor according to the video's real state
  function follow() {
    if (!enabled || !ctx || !buffer || ctx.state !== "running") return;
    const video = getVideo();
    if (!videoRunning(video)) {
      if (voice) silence(FADE_PAUSE);
      lastVideoTime = video ? video.currentTime : 0;
      return;
    }
    const now = video.currentTime;
    const wrapped = now + loopLength() / 2 < lastVideoTime;
    lastVideoTime = now;
    if (!voice) {
      samples = [];
      startVoice(video, FADE_RESUME);
      return;
    }
    if (wrapped) {
      // the video is back at 0: next pass of the track, in the silent seam
      resyncs.wrap += 1;
      samples = [];
      startVoice(video, 0);
      return;
    }
    if (voiceEnded(voice)) {
      // the track reached its (silent) end before the video wrapped: wait for the wrap, unless the video is clearly
      // elsewhere (it jumped), in which case the pass starts again from the video's position
      if (now < loopLength() - 0.3) startVoice(video, FADE_RESUME);
      return;
    }
    samples = [...samples.slice(-6), drift(video)];
    if (refineAt && performance.now() >= refineAt && samples.length >= 5) {
      refineAt = 0;
      if (Math.abs(median()) > RESYNC_FINE) {
        resyncs.fine += 1;
        samples = [];
        startVoice(video, CROSSFADE, "fine");
        return;
      }
    }
    if (samples.length >= 3 && Math.abs(median()) > RESYNC_MID) {
      resyncs.mid += 1;
      samples = [];
      startVoice(video, CROSSFADE, "crossfade");
    }
  }

  function onVideoEvent(event) {
    if (event.type === "waiting") {
      stalledSince ||= performance.now();
      window.setTimeout(follow, STALL_MS + 20); // silence only if the stall is still there
      return;
    }
    if (event.type === "playing" || event.type === "pause" || event.type === "emptied") stalledSince = 0;
    follow();
  }
  function onVisibility() {
    if (!ctx || !enabled) return;
    if (document.hidden) {
      silence(0.05);
      ctx.suspend().catch(() => {});
    } else {
      ctx.resume().then(follow).catch(() => {});
    }
  }

  function attachVideo() {
    const video = getVideo();
    if (!video || listeners.length) return;
    for (const type of ["playing", "pause", "waiting", "ended", "emptied"]) {
      video.addEventListener(type, onVideoEvent);
      listeners.push([video, type]);
    }
  }
  function detachVideo() {
    for (const [video, type] of listeners.splice(0)) video.removeEventListener(type, onVideoEvent);
  }

  async function load() {
    if (buffer) return buffer;
    loading ||= fetchImpl(src)
      .then((response) => {
        if (!response.ok) throw new Error(`hero sound ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
      .then((decoded) => { buffer = decoded; return decoded; })
      .catch((error) => { loading = null; throw error; });
    return loading;
  }

  // must be called from the click handler: the AudioContext is created and resumed inside the user gesture
  async function enable() {
    if (!supported()) throw new Error("Web Audio unavailable");
    enabled = true;
    if (!ctx) {
      ctx = new AudioContextClass();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      document.addEventListener("visibilitychange", onVisibility);
    }
    const resumed = ctx.resume();
    await load();
    await resumed;
    if (!enabled) return;
    if (ctx.state !== "running") throw new Error("audio blocked by the browser");
    attachVideo();
    rampMaster(VOLUME, FADE_ON);
    follow();
    window.clearInterval(timer);
    timer = window.setInterval(follow, CHECK_MS);
  }

  function disable() {
    enabled = false;
    window.clearInterval(timer);
    if (!ctx) return;
    rampMaster(0, FADE_OFF);
    if (voice) {
      const v = voice;
      voice = null;
      stopVoice(v, FADE_OFF);
    }
  }

  // the video element was replaced or removed (reduced motion, unmount)
  function videoChanged() {
    detachVideo();
    if (voice && ctx) silence(0.05);
    if (enabled) {
      attachVideo();
      follow();
    }
  }

  function destroy() {
    disable();
    detachVideo();
    document.removeEventListener("visibilitychange", onVisibility);
    if (ctx) ctx.close().catch(() => {});
    ctx = null;
  }

  // read-only diagnostics, used by scripts/check-hero-sound.mjs
  function state() {
    const video = getVideo();
    return {
      enabled,
      context: ctx ? ctx.state : null,
      loaded: Boolean(buffer),
      bufferSeconds: buffer ? buffer.duration : null,
      loopSeconds: loopLength() || null,
      playing: Boolean(voice),
      atSeam: Boolean(voice && ctx && voiceEnded(voice)), // end of the track reached, waiting (silent) for the video to wrap
      master: master ? master.gain.value : 0,
      drift: voice ? median() : null, // smoothed (median of the last readings)
      rawDrift: video && voice && ctx ? drift(video) : null,
      resyncs: { ...resyncs },
      videoTime: video ? video.currentTime : null,
    };
  }

  return { supported, enable, disable, videoChanged, destroy, state };
}
