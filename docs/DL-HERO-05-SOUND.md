# DL-HERO-05 — Optional sound of the Glass Cubes hero

The FR/EN homepage hero has an optional sound button. The sound is off by default and starts only after a click (or Enter / Space) on that button.

## Track

`public/media/hero/glass-cubes-sound.mp3`:
- **Format:** 239,116 bytes, MP3 128 kb/s, 44.1 kHz stereo.
- **Duration:** the 14.833 s loop, then 50 ms of silence. Decoders can leave a stray value on the very last sample of an MP3; the engine limits every pass to the video loop, so that tail is never played.
- **SHA-256:** `3481bee3…925fc17a`.

Source and preparation (full report in DigitalLab-Design-Lab `assets/hero-sound/REPORT.md`):
- **Source.** The track is the original audio of the clip the hero loop was made from: `Glass_cubes_transforming_into_st…_23475f46.mp4`, AAC stereo 48 kHz, 6.04 s. The match was made frame by frame (48 of 59 loop frames).
- **Preparation.** The hero video is that clip slowed to 80 % and played forward then backward (ping-pong). The track is prepared the same way:
  - time-stretched to 80 % at the original pitch;
  - the track is first extended with its own mirrored tail, so the stretcher latency eats only that extension;
  - first 7.5 s forward, then backward, cut to 14.833 s;
  - the turn is spliced, not mirrored. A plain mirror breaks the waveform's slope, and a crossfade with the reversed copy cancels phases. The backward pass starts at the point, within ±20 ms of the mirror point (−9.3 ms here), whose reversed waveform best matches the forward one, with a 10 ms raised-cosine join;
  - +13 dB gain;
  - 40 ms fades at the seam.
- **Seam.** The loop seam falls in silence: −136 dB at the start, −54 dB at the end.
- **File check.** No click and no dip: the worst 10 ms window is 3.1 dB under its surroundings.
- **Rights.** The source carries Google C2PA credentials: AI-generated (`trainedAlgorithmicMedia`), with a SynthID watermark.
  - **Commercial use of the track must be confirmed before this is published.**

## Behaviour

`src/components/heroGlassSound.js`, used by `HeroGlassVisual.jsx`:

- **Nothing before the click.** No download, and no `AudioContext` is created. The `AudioContext` is created and resumed inside the click, as browsers require.
- **Gain and fades.** Volume is set with a Web Audio `GainNode` (iOS ignores `HTMLMediaElement.volume`).
  - Fade-in 1.2 s to 0.35, fade-out 0.5 s.
  - When the video pauses or resumes, the fades are 0.2 / 0.35 s.
- **The video is the clock.** There are never two independent loops: the audio is always scheduled at `video.currentTime`, plus the output latency.
  - **One pass per video loop.** Each pass plays the track from the video's position to the end of the loop and stops. The next pass starts when the video itself wraps back to 0.
  - **The wrap is silent.** The track is silent there, and the video sits ~0.1 s on its last frame before wrapping, so waiting cannot be heard and no drift can build up.
  - **A finer re-anchor, once.** 0.6 s after each start or wrap, if the median drift exceeds 6 ms, the audio is re-anchored with an 80 ms equal-power crossfade. The track is still very soft at that point.
  - **In the middle of the loop,** it is re-anchored only if the median drift exceeds 25 ms (after a video micro-stall), with the same crossfade.
  - Chromium's `video.currentTime` moves in ~15 ms steps, so decisions use the median of recent readings, never a single reading.
- **The sound follows the video.**
  - Pause button, hero off screen, or a real stall (`waiting` lasting more than 250 ms) silence the sound.
  - When playback resumes, the sound restarts at the matching position.
  - Brief `waiting`/`playing` pairs (loop wrap, micro-stalls) are ignored.
  - The `AudioContext` is suspended while the tab is hidden.
- **No video, no button.** The button only exists while the video exists. So there is none with `prefers-reduced-motion: reduce`, with Save-Data or on 2G, and switching reduced motion on stops the sound.
- **The control.**
  - A 36 px round button (44 px on phones), next to the pause button, in the same style.
  - `aria-pressed`, with FR/EN labels: « Activer le son » / « Couper le son », "Turn the sound on" / "Turn the sound off".

## Measured (local, Chromium, 2026-12-09)

Desktop 1440 px, 10 loops:
- **Drift:** median 1.3 ms, maximum 22 ms (smoothed), at most 11 ms after a wrap, 4.8 ms at the end.
- **After a start, a resume or a return to the hero:** 2.1 / 2.3 / 5.6 ms.
- **Corrections:** 10 wrap re-anchors, 7 fine re-anchors, no mid-loop correction.
- **Recorded output:** 0 clicks and 0 dips over 6,007 audible blocks.

One video frame is 41.7 ms. Audio ahead of the image becomes perceptible at about 45 ms (ITU-R BT.1359).

## Check

`npm run check:hero:sound`, after `npm run build`. It takes about 3 minutes, because 10 full loops are played; `HERO_SOUND_CYCLES=n` shortens it.

It covers:
- prerendered HTML without sound;
- no download or audio engine before the click;
- button placement;
- progressive fade-in and fade-out;
- loop length equal to the video loop;
- drift over 10 loops, after each wrap, after pause/resume and after leaving and returning to the hero;
- what is actually heard: everything sent to the audio output is recorded and checked for clicks and dips;
- keyboard control;
- no button and no download with reduced motion or Save-Data;
- silent seam in the file.
