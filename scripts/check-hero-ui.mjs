// DL-HERO-WEBSITE-01 — browser checks for the Glass Cubes hero on the FR and EN homepages.
// Run after `npm run build`: node scripts/check-hero-ui.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";

const VIDEO = "/media/hero/glass-cubes-loop.mp4";
const POSTER = "/media/hero/glass-cubes-poster.webp";
const pages = [
  { path: "/", file: "dist/index.html", h1: "Transformons vos idées en solutions digitales.", primary: "Demander mon audit gratuit", secondary: ["Découvrir nos solutions", "#services"], pause: "Mettre en pause l’animation d’arrière-plan", resume: "Reprendre l’animation d’arrière-plan" },
  { path: "/en/", file: "dist/en/index.html", h1: "Turning your ideas into digital solutions.", primary: "Request my free audit", secondary: ["Explore our services", "#en-services"], pause: "Pause the background animation", resume: "Play the background animation" },
];
const widths = [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844]];
// The prerender captures the DOM 300 ms after load; the hero must not request its clip before this margin.
const MIN_DELAY_AFTER_LOAD_MS = 1000;
const dataSaver = () => Object.defineProperty(Navigator.prototype, "connection", {
  get: () => ({ saveData: true, effectiveType: "4g", addEventListener() {}, removeEventListener() {} }),
});

// 1. Prerendered HTML ships the poster and no hero video source.
for (const { file } of pages) {
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes('class="hero hero--glass"'), `${file}: glass hero missing`);
  assert.ok(html.includes(POSTER), `${file}: poster missing from prerendered HTML`);
  assert.ok(!html.includes(VIDEO), `${file}: prerendered HTML must not contain the hero video`);
}

const server = await preview({ preview: { port: 4329, strictPort: true }, logLevel: "silent" });
const origin = "http://localhost:4329";
const browser = await chromium.launch();
const results = [];
try {
  for (const page of pages) {
    for (const [width, height] of widths) {
      const mobile = width < 600;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
      await context.addInitScript(() => {
        window.__heroShifts = 0;
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput && entry.sources?.some(source => source.node?.closest?.(".hero"))) window.__heroShifts += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      const requested = [];
      const mp4 = [];
      context.on("request", request => {
        const { pathname } = new URL(request.url());
        if (pathname === VIDEO) requested.push(Date.now());
        else if (pathname.endsWith(".mp4")) mp4.push(pathname);
      });
      const tab = await context.newPage();
      await tab.goto(origin + page.path, { waitUntil: "load" });

      // 2. Existing content, CTAs and destinations are unchanged.
      const hero = tab.locator("section.hero.hero--glass");
      assert.equal((await hero.locator("h1").innerText()).replace(/\s+/g, " ").trim(), page.h1);
      const primary = hero.locator(".hero-buttons a.btn-primary");
      assert.ok((await primary.innerText()).includes(page.primary));
      assert.ok((await primary.getAttribute("href"))?.length, "primary CTA lost its destination");
      const secondary = hero.locator(".hero-buttons a.btn-secondary");
      assert.equal((await secondary.innerText()).trim(), page.secondary[0]);
      assert.equal(await secondary.getAttribute("href"), page.secondary[1]);

      // 3. Video: deferred, then autoplay + muted + loop + playsInline, and actually playing.
      const video = hero.locator("video.hero-glass-video");
      await video.waitFor({ state: "attached", timeout: 8000 });
      const attributes = await video.evaluate(element => ({ autoplay: element.autoplay, muted: element.muted, loop: element.loop, playsInline: element.playsInline, src: new URL(element.currentSrc || element.src).pathname }));
      assert.deepEqual(attributes, { autoplay: true, muted: true, loop: true, playsInline: true, src: VIDEO });
      await tab.waitForFunction(() => document.querySelector(".hero-glass-media")?.classList.contains("is-playing"), null, { timeout: 15000 });
      const t0 = await video.evaluate(element => element.currentTime);
      await tab.waitForTimeout(700);
      assert.ok((await video.evaluate(element => element.currentTime)) > t0, "hero video is not advancing");
      // real browser: the clip is requested, only after load + margin, and no other MP4 is fetched while idle
      const loadedAt = await tab.evaluate(() => performance.timeOrigin + performance.getEntriesByType("navigation")[0].loadEventEnd);
      assert.ok(requested.length > 0, "hero clip was not requested");
      const delay = Math.round(requested[0] - loadedAt);
      assert.ok(delay >= MIN_DELAY_AFTER_LOAD_MS, `hero clip requested ${delay} ms after load`);
      assert.deepEqual(mp4, [], "another MP4 was downloaded without interaction");

      // CTAs: one row when they fit, otherwise stacked at one shared width (no lone wrapped button)
      const ctas = await hero.locator(".hero-buttons > a").evaluateAll(links => links.map(link => link.getBoundingClientRect()).map(box => ({ top: Math.round(box.top), width: Math.round(box.width) })));
      const sameRow = ctas[0].top === ctas[1].top;
      if (!sameRow) assert.equal(ctas[0].width, ctas[1].width, "stacked CTAs must share one width");

      // 4. Layout: no horizontal overflow, no text / crystal overlap on desktop, no hero layout shift.
      const layout = await tab.evaluate(() => {
        const box = element => element.getBoundingClientRect();
        const copy = document.querySelector(".hero.hero--glass .hero-content"), crystal = document.querySelector(".hero-glass-visual");
        const ink = Math.max(...[...copy.querySelectorAll("h1, p, .hero-buttons > a, .badge")].map(element => box(element).right));
        return { overflow: document.documentElement.scrollWidth > innerWidth, inkRight: ink, crystalLeft: box(crystal).left, crystalRight: box(crystal).right,
          copyLeft: box(copy).left, stacked: box(crystal).top >= box(copy).bottom - 1, shifts: window.__heroShifts, h1: getComputedStyle(copy.querySelector("h1")).fontSize };
      });
      assert.equal(layout.overflow, false, "horizontal overflow");
      assert.ok(layout.crystalRight <= width, "crystals leave the viewport");
      if (width > 960) assert.ok(layout.crystalLeft - layout.inkRight >= 16, `text and crystals too close: ${layout.crystalLeft - layout.inkRight}px`);
      else assert.ok(layout.stacked, "crystals must follow the text on tablet and mobile");
      assert.ok(layout.shifts < 0.01, `hero layout shift ${layout.shifts}`);

      // 5. Pause control: labelled, toggles playback, and the video stays muted.
      if (width === 1440 || width === 390) {
        await tab.getByRole("button", { name: page.pause }).click();
        await tab.waitForTimeout(150);
        assert.equal(await video.evaluate(element => element.paused), true, "pause control did not pause");
        const control = hero.locator(".hero-glass-pause");
        assert.equal(await control.getAttribute("aria-pressed"), "true");
        assert.equal(await control.getAttribute("aria-label"), page.resume);
        await control.click();
        await tab.waitForFunction(() => !document.querySelector(".hero-glass-video").paused);
        // off screen: playback stops, back on screen: it resumes
        await tab.evaluate(() => window.scrollTo(0, document.querySelector(".hero").getBoundingClientRect().bottom + scrollY + 400));
        await tab.waitForFunction(() => document.querySelector(".hero-glass-video").paused, null, { timeout: 3000 });
        await tab.evaluate(() => window.scrollTo(0, 0));
        await tab.waitForFunction(() => !document.querySelector(".hero-glass-video").paused, null, { timeout: 3000 });
      }

      // 6. Loop: at 4x speed the clip wraps without ever ending.
      if (width === 1440) {
        const loop = await video.evaluate(element => new Promise(resolve => {
          let wraps = 0, ended = 0, last = element.currentTime;
          element.addEventListener("ended", () => ended++);
          element.playbackRate = 4;
          const timer = setInterval(() => { if (element.currentTime + 0.5 < last) wraps++; last = element.currentTime; }, 50);
          setTimeout(() => { clearInterval(timer); element.playbackRate = 1; resolve({ wraps, ended, paused: element.paused, duration: element.duration }); }, element.duration / 4 * 1000 * 1.6);
        }));
        assert.ok(loop.wraps >= 1 && loop.ended === 0 && !loop.paused, `loop failed ${JSON.stringify(loop)}`);
      }
      results.push({ page: page.path, width, ...layout, heroRequests: requested.length, firstRequestAfterLoadMs: delay, ctas: sameRow ? "row" : `stacked ${ctas[0].width}px` });
      await context.close();
    }

    // 7. prefers-reduced-motion: poster only, no video element, no download, no control.
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", isMobile: width < 600, hasTouch: width < 600 });
      const requested = [];
      context.on("request", request => { if (new URL(request.url()).pathname === VIDEO) requested.push(request.url()); });
      const tab = await context.newPage();
      await tab.goto(origin + page.path, { waitUntil: "load" });
      await tab.waitForTimeout(2500);
      const state = await tab.evaluate(async () => {
        const poster = document.querySelector(".hero-glass-poster");
        await poster.decode();
        return { video: !!document.querySelector(".hero video"), pause: !!document.querySelector(".hero-glass-pause"), posterWidth: poster.naturalWidth,
          posterVisible: getComputedStyle(poster).visibility === "visible" && poster.getBoundingClientRect().width > 0, hidden: document.querySelector(".hero-glass-visual").getAttribute("aria-hidden") };
      });
      assert.deepEqual(state, { video: false, pause: false, posterWidth: 1280, posterVisible: true, hidden: "true" });
      assert.deepEqual(requested, [], "reduced motion must not download the video");
      results.push({ page: page.path, width, reducedMotion: true, ...state });
      await context.close();
    }

    // 8. Data saver (Save-Data): poster only, the clip is never requested.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(dataSaver);
    const requested = [];
    context.on("request", request => { if (new URL(request.url()).pathname === VIDEO) requested.push(request.url()); });
    const tab = await context.newPage();
    await tab.goto(origin + page.path, { waitUntil: "load" });
    await tab.waitForTimeout(2500);
    assert.equal(await tab.locator(".hero video").count(), 0);
    assert.deepEqual(requested, [], "data saver must not download the video");
    results.push({ page: page.path, width: 1440, dataSaver: true, video: false, requests: 0 });
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
for (const result of results) console.log(JSON.stringify(result));
console.log("check-hero-ui: FR/EN prerender, content, deferred autoplay, loop, pause, layout (5 widths), reduced motion and data saver passed");
