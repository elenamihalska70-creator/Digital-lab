// DL-HERO-05 — browser checks for the optional Glass Cubes hero sound (docs/DL-HERO-05-SOUND.md).
// Run after `npm run build`: node scripts/check-hero-sound.mjs   (about 3 minutes: 10 full loops are played)
// HERO_SOUND_CYCLES=n shortens the long run (default 10).
// Drift = position the audio is scheduled at minus the video's real position (+ output latency), read from the
// component's read-only diagnostics; the video is the reference clock. video.currentTime moves in ~15 ms steps in
// Chromium, so single readings scatter by about ±10 ms: the checks use medians of several readings.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";

const SOUND = "/media/hero/glass-cubes-sound.mp3";
const CYCLES = Number(process.env.HERO_SOUND_CYCLES || 10);
const MAX_DRIFT = 0.030; // s, smoothed drift at any time while playing (less than one video frame, 41.7 ms)
const SETTLED_DRIFT = 0.020; // s, median after a start, a resume or a loop wrap: half a video frame, far below the
// ~45 ms at which audio ahead of the image becomes perceptible (ITU-R BT.1359)
const pages = [
  { path: "/", file: "dist/index.html", on: "Activer le son", off: "Couper le son", pause: "Mettre en pause l’animation d’arrière-plan" },
  { path: "/en/", file: "dist/en/index.html", on: "Turn the sound on", off: "Turn the sound off", pause: "Pause the background animation" },
];

// 1. Prerendered HTML: no sound button and no sound file (they only exist once the animation runs).
for (const { file } of pages) {
  const html = readFileSync(file, "utf8");
  assert.ok(!html.includes(SOUND), `${file}: prerendered HTML must not reference the sound`);
  assert.ok(!html.includes("hero-glass-sound"), `${file}: prerendered HTML must not contain the sound button`);
}

const server = await preview({ preview: { port: 4331, strictPort: true }, logLevel: "silent" });
const origin = "http://localhost:4331";
const browser = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] });
const results = [];
// Records what the page actually outputs (everything connected to the AudioContext destination), as 1024-sample
// blocks: level and largest second difference, to detect clicks (isolated jumps) and dips (sudden level drops).
const recordOutput = () => {
  const blocks = (window.__heroAudioBlocks = []);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (destination, ...rest) {
    const ctx = this.context;
    if (destination === ctx.destination && !ctx.__recorder) {
      const recorder = ctx.createScriptProcessor(1024, 2, 2);
      recorder.onaudioprocess = ({ inputBuffer }) => {
        let sum = 0, d2 = 0;
        for (let c = 0; c < inputBuffer.numberOfChannels; c++) {
          const x = inputBuffer.getChannelData(c);
          for (let i = 0; i < x.length; i++) { sum += x[i] * x[i]; if (i > 1) d2 = Math.max(d2, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); }
        }
        blocks.push([ctx.currentTime, Math.sqrt(sum / (inputBuffer.length * inputBuffer.numberOfChannels)), d2]);
      };
      connect.call(recorder, ctx.destination);
      ctx.__recorder = recorder;
    }
    if (destination === ctx.destination && ctx.__recorder && this !== ctx.__recorder) connect.call(this, ctx.__recorder);
    return connect.call(this, destination, ...rest);
  };
};
const analyseOutput = tab => tab.evaluate(() => {
  const blocks = window.__heroAudioBlocks, db = x => 20 * Math.log10(x || 1e-12), med = a => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
  let clicks = 0, dips = 0, audible = 0; const where = [];
  for (let i = 10; i < blocks.length - 10; i++) {
    const around = [...blocks.slice(i - 10, i), ...blocks.slice(i + 1, i + 11)];
    const level = db(blocks[i][1]), levelAround = db(med(around.map(b => b[1])));
    if (levelAround < -45) continue; // seam, paused or off: nothing to hear
    audible++;
    if (blocks[i][2] > 0.01 && blocks[i][2] > 4 * med(around.map(b => b[2]))) { clicks++; where.push(`click @${blocks[i][0].toFixed(2)}s`); }
    if (level < levelAround - 12) { dips++; where.push(`dip @${blocks[i][0].toFixed(2)}s ${level.toFixed(1)} vs ${levelAround.toFixed(1)} dB`); }
  }
  return { blocks: blocks.length, audible, clicks, dips, where: where.slice(0, 10) };
});
const sound = tab => tab.evaluate(() => document.querySelector(".hero-glass-visual").dlHeroSoundState());
const waitSound = (tab, predicate, timeout = 5000) => tab.waitForFunction(predicate, null, { timeout, polling: 50 });

async function settledDrift(tab) {
  // after (re)starts the drift must be small; sample a few times
  const values = [];
  for (let i = 0; i < 15; i++) { await tab.waitForTimeout(40); const state = await sound(tab); if (state.rawDrift !== null) values.push(state.rawDrift); }
  return Math.abs(values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
}

try {
  for (const [index, page] of pages.entries()) {
    const long = index === 0;
    const [width, height] = long ? [1440, 900] : [390, 844];
    const mobile = width < 600;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    await context.addInitScript(recordOutput);
    const requested = [];
    context.on("request", request => { if (new URL(request.url()).pathname === SOUND) requested.push(Date.now()); });
    const tab = await context.newPage();
    await tab.goto(origin + page.path, { waitUntil: "load" });
    await tab.waitForFunction(() => document.querySelector(".hero-glass-media")?.classList.contains("is-playing"), null, { timeout: 15000 });
    const button = tab.locator(".hero.hero--glass .hero-glass-sound");

    // 2. Off by default: nothing downloaded or created before the click.
    await tab.waitForTimeout(2000);
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    assert.equal(await button.getAttribute("aria-label"), page.on);
    assert.deepEqual(requested, [], "sound downloaded without interaction");
    assert.equal(await sound(tab), null, "sound engine created without interaction");
    const box = await button.boundingBox();
    assert.ok(box.width >= (mobile ? 44 : 36) && box.height >= (mobile ? 44 : 36), `sound button ${box.width}x${box.height}`);
    const pauseBox = await tab.locator(".hero-glass-pause").boundingBox();
    assert.ok(box.x + box.width <= pauseBox.x - 4 && Math.abs(box.y - pauseBox.y) < 1, "sound button must sit next to the pause button");
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "horizontal overflow");

    // 3. Click: the original track loads once, fades in, and starts at the video position.
    if (mobile) await button.tap(); else await button.click();
    await waitSound(tab, () => document.querySelector(".hero-glass-visual").dlHeroSoundState()?.playing);
    await tab.waitForTimeout(150); // the ramp is applied by the audio thread from the next render quantum
    const early = await sound(tab);
    assert.equal(early.context, "running");
    assert.ok(early.master > 0 && early.master < 0.35, `fade-in should be progressive, master ${early.master}`);
    assert.equal(requested.length, 1, "sound must be requested once, after the click");
    // the file is the loop plus 50 ms of silence (never played: each pass is limited to the video loop)
    assert.ok(early.bufferSeconds >= early.loopSeconds - 0.002 && early.bufferSeconds <= early.loopSeconds + 0.06, `audio ${early.bufferSeconds}s vs video loop ${early.loopSeconds}s`);
    await tab.waitForTimeout(1400);
    const full = await sound(tab);
    assert.ok(Math.abs(full.master - 0.35) < 0.001, `fade-in did not reach the volume: ${full.master}`);
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await button.getAttribute("aria-label"), page.off);
    const startDrift = await settledDrift(tab);
    assert.ok(startDrift <= SETTLED_DRIFT, `drift after start ${startDrift}`);
    assert.equal(await tab.evaluate(() => document.querySelector(".hero-glass-video").muted), true, "the video must stay muted");

    // 4. Long run: the audio stays on the video over many loops (wraps are counted on the video clock).
    const cycles = long ? CYCLES : 1;
    const run = await tab.evaluate(cycles => new Promise(resolve => {
      const root = document.querySelector(".hero-glass-visual"), video = document.querySelector(".hero-glass-video");
      let wraps = 0, last = video.currentTime, maxDrift = 0, samples = 0, silent = 0; const afterWrap = []; let pendingWrap = false; let window5 = []; const all = []; let seam = 0;
      const timer = setInterval(() => {
        const state = root.dlHeroSoundState(); const time = video.currentTime;
        if (time + 5 < last) { wraps++; pendingWrap = true; }
        last = time;
        if (!state.playing) { silent++; return; }
        if (state.rawDrift === null) { seam++; return; } // silent seam: the track has ended and waits for the video wrap
        samples++; all.push(state.rawDrift); window5 = [...window5.slice(-4), state.rawDrift];
        const med = [...window5].sort((a, b) => a - b)[Math.floor(window5.length / 2)];
        if (window5.length === 5) maxDrift = Math.max(maxDrift, Math.abs(med));
        if (pendingWrap && time > 0.8 && window5.length === 5) { afterWrap.push(Math.abs(med)); pendingWrap = false; }
        if (wraps >= cycles && time > 1.2) { clearInterval(timer); const sorted = [...all].sort((a, b) => a - b);
          resolve({ wraps, samples, seam, silent, maxDrift, afterWrapMax: Math.max(...afterWrap), final: med, medianAll: sorted[Math.floor(sorted.length / 2)], resyncs: state.resyncs }); }
      }, 100);
    }), cycles);
    assert.ok(run.wraps >= cycles, `only ${run.wraps} loops`);
    assert.equal(run.silent, 0, "sound stopped during playback");
    assert.ok(run.maxDrift <= MAX_DRIFT, `max drift ${run.maxDrift}`);
    assert.ok(run.afterWrapMax <= SETTLED_DRIFT, `drift after a loop wrap ${run.afterWrapMax}`);
    assert.ok(Math.abs(run.final) <= SETTLED_DRIFT, `final drift ${run.final}`);
    assert.ok(run.resyncs.mid <= Math.max(1, Math.ceil(cycles / 5)), `too many mid-loop corrections ${JSON.stringify(run.resyncs)}`);
    // what was heard over the whole run: no click, no dip (seam, starts and corrections included)
    const heard = await analyseOutput(tab);
    assert.ok(heard.audible > 0, "no audible output recorded");
    assert.equal(heard.clicks, 0, `clicks in the output ${JSON.stringify(heard.where)}`);
    assert.equal(heard.dips, 0, `dips in the output ${JSON.stringify(heard.where)}`);

    // 5. Pause / resume with the animation control: the sound stops, then comes back at the matching position.
    await tab.getByRole("button", { name: page.pause }).click();
    await waitSound(tab, () => !document.querySelector(".hero-glass-visual").dlHeroSoundState().playing, 1500);
    assert.equal(await tab.evaluate(() => document.querySelector(".hero-glass-video").paused), true);
    await tab.waitForTimeout(1500);
    assert.equal((await sound(tab)).playing, false, "sound must stay off while the video is paused");
    await tab.locator(".hero-glass-pause").click();
    await waitSound(tab, () => document.querySelector(".hero-glass-visual").dlHeroSoundState().playing, 3000);
    const resumeDrift = await settledDrift(tab);
    assert.ok(resumeDrift <= SETTLED_DRIFT, `drift after resume ${resumeDrift}`);

    // 6. Off screen: the video pauses and the sound with it; back on screen, sound and sync come back.
    await tab.evaluate(() => window.scrollTo(0, document.querySelector(".hero").getBoundingClientRect().bottom + scrollY + 400));
    await waitSound(tab, () => !document.querySelector(".hero-glass-visual").dlHeroSoundState().playing, 3000);
    await tab.waitForTimeout(800);
    await tab.evaluate(() => window.scrollTo(0, 0));
    await waitSound(tab, () => document.querySelector(".hero-glass-visual").dlHeroSoundState().playing, 4000);
    const returnDrift = await settledDrift(tab);
    assert.ok(returnDrift <= SETTLED_DRIFT, `drift after returning to the hero ${returnDrift}`);

    // 7. Off again: soft fade-out, the animation keeps playing (muted).
    if (mobile) await button.tap(); else await button.click();
    await tab.waitForTimeout(200);
    const fading = await sound(tab);
    assert.ok(fading.master > 0 && fading.master < 0.35, `fade-out should be progressive, master ${fading.master}`);
    await tab.waitForTimeout(600);
    const off = await sound(tab);
    assert.ok(off.master === 0 && !off.playing && !off.enabled, `sound not off ${JSON.stringify(off)}`);
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    assert.equal(await tab.evaluate(() => { const v = document.querySelector(".hero-glass-video"); return v.muted && !v.paused; }), true);

    // 8. Keyboard: Enter and Space toggle it (desktop run).
    if (!mobile) {
      await button.focus();
      await tab.keyboard.press("Enter");
      await waitSound(tab, () => document.querySelector(".hero-glass-visual").dlHeroSoundState().playing, 3000);
      await tab.keyboard.press("Space");
      await waitSound(tab, () => !document.querySelector(".hero-glass-visual").dlHeroSoundState().enabled, 3000);
      assert.equal(requested.length, 1, "the track must be downloaded only once");
    }
    results.push({ page: page.path, width, cycles: run.wraps, medianDriftMs: +(run.medianAll * 1000).toFixed(1), maxDriftMs: +(run.maxDrift * 1000).toFixed(1), afterWrapMaxMs: +(run.afterWrapMax * 1000).toFixed(1),
      finalDriftMs: +(run.final * 1000).toFixed(1), startDriftMs: +(startDrift * 1000).toFixed(1), resumeDriftMs: +(resumeDrift * 1000).toFixed(1), returnDriftMs: +(returnDrift * 1000).toFixed(1),
      resyncs: run.resyncs, samples: run.samples, seamSamples: run.seam, output: { blocks: heard.blocks, audible: heard.audible, clicks: heard.clicks, dips: heard.dips } });
    await context.close();
  }

  // 9. Reduced motion and Save-Data: no video, so no sound button and no sound download.
  for (const [name, options, init] of [
    ["reduced motion", { reducedMotion: "reduce" }, null],
    ["data saver", {}, () => Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: true, effectiveType: "4g", addEventListener() {}, removeEventListener() {} }) })],
  ]) {
    for (const page of pages) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
      if (init) await context.addInitScript(init);
      const requested = [];
      context.on("request", request => { if (new URL(request.url()).pathname === SOUND) requested.push(request.url()); });
      const tab = await context.newPage();
      await tab.goto(origin + page.path, { waitUntil: "load" });
      await tab.waitForTimeout(2500);
      assert.equal(await tab.locator(".hero-glass-sound").count(), 0, `${name}: no sound button expected`);
      assert.deepEqual(requested, [], `${name}: no sound download expected`);
      results.push({ page: page.path, [name]: "no button, no download" });
      await context.close();
    }
  }

  // 10. The loop seam of the file itself is silent (no click when the track wraps).
  const context = await browser.newContext();
  const tab = await context.newPage();
  await tab.goto(origin + "/");
  const seam = await tab.evaluate(async src => {
    const data = await (await fetch(src)).arrayBuffer();
    const buffer = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(data);
    const rms = (from, to) => { let sum = 0, n = 0; for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = Math.max(0, from); i < Math.min(d.length, to); i++) { sum += d[i] * d[i]; n++; } } return 20 * Math.log10(Math.sqrt(sum / n) || 1e-12); };
    const n = Math.round(712000 * buffer.sampleRate / 48000), w = Math.round(buffer.sampleRate * 0.05); // loop = 14.833 s
    let beyond = 0; for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = n; i < d.length; i++) beyond = Math.max(beyond, Math.abs(d[i])); }
    return { seconds: buffer.duration, startDb: rms(0, w), endDb: rms(n - w, n), beyondLoopDb: 20 * Math.log10(beyond || 1e-12) };
  }, SOUND);
  assert.ok(seam.startDb < -50 && seam.endDb < -50, `loop seam not silent ${JSON.stringify(seam)}`);
  assert.ok(seam.seconds >= 14.833 && seam.seconds < 14.9, `file length ${seam.seconds}`);
  results.push({ file: SOUND, seconds: +seam.seconds.toFixed(3), seamStartDb: +seam.startDb.toFixed(1), seamEndDb: +seam.endDb.toFixed(1), beyondLoopDb: +seam.beyondLoopDb.toFixed(1) });
  await context.close();
} finally {
  await browser.close();
  await server.close();
}
for (const result of results) console.log(JSON.stringify(result));
console.log(`check-hero-sound: off by default, click-only, fades, ${CYCLES}-loop sync, pause/resume, off-screen, keyboard, reduced motion, data saver and silent seam passed`);
