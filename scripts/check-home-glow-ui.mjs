// DL-HOME-GLOW-G2-01 — regression check for the homepage Cinematic Glow (G2) cards and the light FAQ.
// FR (/) and EN (/en/), at 1440, 1280, 960, 768, 390 and 320 px:
// - main.home-page present on the homepage; no horizontal overflow, no page error;
// - G2 on Articles / Projects / Services cards on hover and on keyboard focus inside the card (Services: also open),
//   cards at rest unchanged; existing lifts kept on hover, no movement on keyboard focus;
// - pixel-measured text contrast inside the cards in the G2 states (worst background pixel behind each text),
//   article tags >= 4.5:1, Services focus ring >= 3:1; only the known D2 button (.project-link) is tolerated;
// - articles carousel: room for the halo with exact negative-margin compensation, arrows and dots still work;
// - light FAQ: AI lab band, heading and item colours, rest / hover / focus / open states and their contrasts;
// - whole-page text audit: the known D1 link (.audit-secondary-link) is the only allowed failure;
// - prefers-reduced-motion: no card moves on hover or keyboard focus.
// Local only: every non-local request is aborted. HOME_GLOW_DIST=<dist folder> checks a built dist instead of src
// (used to prove that the check fails on main).
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer, preview } from "vite";
import { chromium } from "playwright";

const artifacts = new URL("../home-glow-review.local/", import.meta.url);
await mkdir(artifacts, { recursive: true });

const PORT = 4341;
const PAGES = [
  { lang: "fr", path: "/" },
  { lang: "en", path: "/en/" },
];
const VIEWPORTS = [[1440, 900], [1280, 800], [960, 900], [768, 1024], [390, 844], [320, 640]];
const PIXEL_WIDTHS = new Set([1440, 390]);
const G2_SHADOW = "rgba(91, 44, 230, 0.32)";
// Hover lifts measured on main (c42adfa): articles do not lift below 600 px, the EN project card lifts 4 px (FR 6 px).
const CARDS = {
  articles: { sel: "main.home-page .articles-section .article-card", idx: 0, focus: "button", lift: (w) => (w < 600 ? 0 : -4) },
  projects: { sel: "main.home-page .projects-section .project-card", idx: 0, focus: ".project-link, .project-detail-button", lift: (w, lang) => (lang === "fr" ? -6 : -4) },
  services: { sel: "main.home-page .services-section .service-accordion-card", idx: 1, focus: "summary", lift: () => -4 },
};

const dist = process.env.HOME_GLOW_DIST;
const server = dist
  ? await preview({ configFile: false, build: { outDir: dist }, preview: { host: "127.0.0.1", port: PORT, strictPort: true }, logLevel: "error" })
  : await createServer({ server: { host: "127.0.0.1", port: PORT, strictPort: true }, logLevel: "error" }).then(async (s) => { await s.listen(); return s; });
const browser = await chromium.launch();
const results = [];

// ---------- helpers executed in the page ----------
const ratioFns = `
  const parse = (c) => { const m = (c.match(/[\\d.]+/g) || []).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
`;

// Pixel measurement: screenshot of the card area with texts and outlines made transparent, then each text colour
// against the worst background pixel behind it; a focus ring against the background band next to it.
async function measure(tab, sel, idx, clip) {
  const info = await tab.evaluate(({ sel, idx }) => {
    const root = document.querySelectorAll(sel)[idx];
    const texts = [];
    root.querySelectorAll("*").forEach((e) => {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
      if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return;
      if (e.closest("video, figure, .project-media, .service-gallery")) return;
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
      const cs = getComputedStyle(e);
      const fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color && !/,\s*0\)$/.test(cs.webkitTextFillColor) ? cs.webkitTextFillColor : cs.color;
      texts.push({ t: e.textContent.trim().slice(0, 32), known: !!e.closest(".project-link"), c: fill, fs: parseFloat(cs.fontSize), fw: Number(cs.fontWeight), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
    });
    const f = document.activeElement && root.contains(document.activeElement) && document.activeElement.matches(":focus-visible") ? document.activeElement : null;
    let ring = null;
    if (f) { const cs = getComputedStyle(f), r = f.getBoundingClientRect(); ring = { c: cs.outlineColor, w: parseFloat(cs.outlineWidth), o: parseFloat(cs.outlineOffset), style: cs.outlineStyle, x: r.left + scrollX, y: r.top + scrollY, wd: r.width, h: r.height }; }
    root.dataset.glowMeasure = "";
    return { texts, ring };
  }, { sel, idx });
  const hide = await tab.addStyleTag({ content: "[data-glow-measure], [data-glow-measure] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; outline: none !important; } [data-glow-measure] svg { visibility: hidden !important; }" });
  await tab.waitForTimeout(80);
  const buffer = await tab.screenshot({ fullPage: true, clip });
  await hide.evaluate((e) => e.remove());
  return tab.evaluate(async ({ b64, clip, info, fns }) => {
    const { parse, lum, over, ratio } = new Function(`${fns}; return { parse, lum, over, ratio };`)();
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const canvas = document.createElement("canvas"); canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext("2d"); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const region = (x, y, w, h) => { const out = []; const x0 = Math.max(0, Math.round(x - clip.x)), y0 = Math.max(0, Math.round(y - clip.y)), x1 = Math.min(img.width, Math.round(x - clip.x + w)), y1 = Math.min(img.height, Math.round(y - clip.y + h));
      for (let j = y0; j < y1; j += 2) for (let i = x0; i < x1; i += 2) { const k = (j * img.width + i) * 4; out.push([px[k], px[k + 1], px[k + 2]]); } return out; };
    const res = { min: 99, fails: [], known: [] };
    for (const t of info.texts) {
      const fg = parse(t.c); const pixels = region(t.x, t.y, t.w, t.h); if (!pixels.length) continue;
      const light = lum(fg) > 0.4; const pick = pixels.reduce((a, b) => ((light ? lum(b) > lum(a) : lum(b) < lum(a)) ? b : a));
      const r = ratio(over(fg, pick), pick); const need = t.fs >= 24 || (t.fw >= 700 && t.fs >= 18.66) ? 3 : 4.5;
      if (t.known) { res.known.push(+r.toFixed(2)); continue; }
      res.min = Math.min(res.min, +r.toFixed(2)); if (r < need) res.fails.push(`"${t.t}" ${r.toFixed(2)}`);
    }
    if (info.ring) {
      const g = info.ring;
      if (g.style === "none" || !g.w) res.ring = { none: true };
      else if (g.style === "auto") res.ring = { native: true };
      else {
        const band = g.o < 0
          ? (() => { const o = -g.o; return [...region(g.x + o, g.y + o, g.wd - 2 * o, 3), ...region(g.x + o, g.y + g.h - o - 3, g.wd - 2 * o, 3), ...region(g.x + o, g.y + o, 3, g.h - 2 * o), ...region(g.x + g.wd - o - 3, g.y + o, 3, g.h - 2 * o)]; })()
          : (() => { const o = g.o, w = g.w; return [...region(g.x - o - w - 3, g.y - o - w - 3, g.wd + 2 * (o + w + 3), 3), ...region(g.x - o - w - 3, g.y + g.h + o + w, g.wd + 2 * (o + w + 3), 3), ...region(g.x - o - w - 3, g.y - o - w, 3, g.h + 2 * (o + w)), ...region(g.x + g.wd + o + w, g.y - o - w, 3, g.h + 2 * (o + w))]; })();
        const fg = parse(g.c); let mn = 99; for (const b of band) mn = Math.min(mn, ratio(over(fg, b), b));
        res.ring = { min: +mn.toFixed(2), width: g.w };
      }
    }
    document.querySelectorAll("[data-glow-measure]").forEach((e) => delete e.dataset.glowMeasure);
    return res;
  }, { b64: buffer.toString("base64"), clip, info, fns: ratioFns });
}

async function prepare(tab, path) {
  await tab.goto(`http://127.0.0.1:${PORT}${path}`, { waitUntil: "load" });
  // Test-only: instant scrolling (the site uses smooth scrolling, which would move cards away from the pointer).
  await tab.addStyleTag({ content: "html { scroll-behavior: auto !important; }" });
  const refuse = tab.getByRole("button", { name: /Tout refuser|Reject all/ });
  if (await refuse.count()) await refuse.first().click();
  await tab.evaluate(() => document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; }));
  const height = await tab.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) { await tab.evaluate((v) => scrollTo(0, v), y); await tab.waitForTimeout(40); }
  await tab.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); })))));
  await tab.evaluate(() => scrollTo(0, 0));
  await tab.addStyleTag({ content: ".mobile-sticky-cta { display: none !important; }" });
  await tab.waitForTimeout(300);
}

const cardState = (tab, sel, idx) => tab.evaluate(({ sel, idx }) => {
  const e = document.querySelectorAll(sel)[idx]; const cs = getComputedStyle(e);
  const m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform);
  return { border: cs.borderTopColor, shadow: cs.boxShadow, ty: Math.round(m.m42 * 10) / 10 + 0, before: getComputedStyle(e, "::before").opacity, after: getComputedStyle(e, "::after").opacity, afterContent: getComputedStyle(e, "::after").content };
}, { sel, idx });

async function setState(tab, card, d, state) {
  await tab.mouse.move(1, 1); await tab.evaluate(() => document.activeElement?.blur()); await tab.waitForTimeout(60);
  if (state === "hover") await card.hover({ position: { x: 40, y: 24 } });
  if (state === "focus") { await card.locator(d.focus).first().focus(); await tab.keyboard.press("Shift+Tab"); await tab.keyboard.press("Tab"); }
  await tab.waitForTimeout(state === "rest" ? 250 : 650);
}

// Mean brightness (r+g+b) of a page area, decoded in the page from a screenshot.
async function brightness(tab, clip) {
  const buffer = await tab.screenshot({ fullPage: true, clip });
  return tab.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
    return t / (d.length / 4);
  }, buffer.toString("base64"));
}

try {
  for (const page of PAGES) {
    for (const [width, height] of VIEWPORTS) {
      const label = `${page.lang} ${width}px`;
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "no-preference" });
      await context.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
      const tab = await context.newPage();
      const errors = [];
      tab.on("pageerror", (error) => errors.push(error.message));
      try {
        await prepare(tab, page.path);
        assert.equal(await tab.locator("main.home-page").count(), 1, `${label}: main.home-page missing`);
        const nav = await tab.addStyleTag({ content: ".navbar { visibility: hidden !important; }" });
        const row = { label, cards: {} };

        // ---- cards ----
        for (const [name, d] of Object.entries(CARDS)) {
          const card = tab.locator(d.sel).nth(d.idx);
          assert.ok(await card.count(), `${label}: ${name} card missing`);
          await card.evaluate((e) => e.scrollIntoView({ block: "center" }));
          const rest = await (async () => { await setState(tab, card, d, "rest"); return cardState(tab, d.sel, d.idx); })();
          assert.ok(!rest.shadow.includes(G2_SHADOW), `${label}: ${name} has G2 at rest`);
          assert.ok(!/rgba\(220, 198, 255/.test(rest.border), `${label}: ${name} G2 border at rest`);
          if (name === "services") assert.equal(rest.afterContent, "none", `${label}: services ::after exists at rest`);
          row.cards[name] = { rest };
          // Articles halo must not be clipped by the carousel: light above and below the hovered card.
          let haloRest = null; let haloBox = null;
          if (name === "articles" && PIXEL_WIDTHS.has(width)) {
            haloBox = await card.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, top: r.top + scrollY, bottom: r.bottom + scrollY, w: r.width }; });
            const above = { x: haloBox.x + 20, y: haloBox.top - 22, width: haloBox.w - 40, height: 10 };
            const below = { x: haloBox.x + 20, y: haloBox.bottom + 10, width: haloBox.w - 40, height: 14 };
            haloRest = { above: await brightness(tab, above), below: await brightness(tab, below), clips: { above, below } };
          }
          for (const state of ["hover", "focus"]) {
            await setState(tab, card, d, state);
            const s = await cardState(tab, d.sel, d.idx);
            assert.ok(s.shadow.includes(G2_SHADOW), `${label}: ${name} ${state} without G2 halo (${s.shadow.slice(0, 80)})`);
            assert.match(s.border, /rgba\(220, 198, 255, 0\.(66|68|72)\)/, `${label}: ${name} ${state} border ${s.border}`);
            assert.equal(s.after, "1", `${label}: ${name} ${state} rim not visible`);
            if (name !== "projects") assert.equal(s.before, "1", `${label}: ${name} ${state} existing ::before glow not at 1 (${s.before})`);
            if (haloRest && state === "hover") {
              const halo = { above: await brightness(tab, haloRest.clips.above), below: await brightness(tab, haloRest.clips.below) };
              assert.ok(halo.above - haloRest.above >= 6 && halo.below - haloRest.below >= 6, `${label}: articles halo clipped ${JSON.stringify({ rest: haloRest, halo })}`);
              row.halo = { restAbove: +haloRest.above.toFixed(1), hoverAbove: +halo.above.toFixed(1), restBelow: +haloRest.below.toFixed(1), hoverBelow: +halo.below.toFixed(1) };
            }
            if (state === "hover") assert.equal(s.ty, d.lift(width, page.lang), `${label}: ${name} hover lift ${s.ty} instead of ${d.lift(width, page.lang)}`);
            if (state === "focus") assert.equal(s.ty, 0, `${label}: ${name} moves on keyboard focus (${s.ty})`);
            if (name === "services" && state === "focus") {
              const o = await tab.evaluate(() => { const cs = getComputedStyle(document.activeElement); return `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`; });
              assert.equal(o, "solid 3px rgb(244, 238, 255)", `${label}: services focus ring ${o}`);
            }
            if (PIXEL_WIDTHS.has(width)) {
              const box = await card.evaluate((e) => { const r = (e.closest(".service-pole") || e).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
              const pad = 24;
              const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(width - Math.max(0, box.x - pad), box.w + 2 * pad), height: box.h + 2 * pad };
              const m = await measure(tab, d.sel, d.idx, clip);
              assert.deepEqual(m.fails, [], `${label}: ${name} ${state} text contrast ${m.fails.join("; ")}`);
              if (name === "services" && state === "focus") assert.ok(m.ring?.min >= 3, `${label}: services focus ring ${JSON.stringify(m.ring)}`);
              if (name === "articles" && state === "focus") assert.ok(m.ring?.min >= 3, `${label}: articles focus ring ${JSON.stringify(m.ring)}`);
              row.cards[name][state] = { ...s, textMin: m.min, ring: m.ring, knownD2: m.known };
            } else row.cards[name][state] = s;
          }
          await tab.mouse.move(1, 1); await tab.evaluate(() => document.activeElement?.blur());
          if (name === "services") {
            if (await card.evaluate((e) => e.open)) await card.locator("summary").click();
            const summary = card.locator("summary");
            await summary.focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(300);
            assert.equal(await card.evaluate((e) => e.open), true, `${label}: services does not open with Enter`);
            await tab.keyboard.press("Space"); await tab.waitForTimeout(300);
            assert.equal(await card.evaluate((e) => e.open), false, `${label}: services does not close with Space`);
            await tab.evaluate(() => document.activeElement?.blur());
            if (!(await card.evaluate((e) => e.open))) await card.locator("summary").click();
            await tab.mouse.move(1, 1); await tab.evaluate(() => document.activeElement?.blur()); await tab.waitForTimeout(650);
            const o = await cardState(tab, d.sel, d.idx);
            assert.ok((await card.evaluate((e) => e.open)) && o.shadow.includes(G2_SHADOW) && o.after === "1", `${label}: services open state without G2`);
            row.cards.services.open = o;
            await card.locator("summary").click(); await tab.mouse.move(1, 1); await tab.waitForTimeout(650);
            const closed = await cardState(tab, d.sel, d.idx);
            assert.ok(!closed.shadow.includes(G2_SHADOW) && closed.afterContent === "none", `${label}: services keeps G2 after closing`);
          }
          await tab.waitForTimeout(200);
        }

        // ---- articles carousel: compensated room, arrows and dots ----
        const car = await tab.evaluate(() => {
          const c = getComputedStyle(document.querySelector("main.home-page .articles-carousel"));
          return { pt: parseFloat(c.paddingTop), pb: parseFloat(c.paddingBottom), mt: parseFloat(c.marginTop), mb: parseFloat(c.marginBottom), oy: c.overflowY };
        });
        // Above 768 px the room is exactly compensated (main: padding 4px / 16px); at 768 px and below main stacks the
        // cards with overflow visible and no padding, which the branch keeps untouched.
        if (width > 768) {
          assert.deepEqual([car.pt, car.mt, car.pb, car.mb], [30, -26, 46, -30], `${label}: carousel room ${JSON.stringify(car)}`);
          assert.equal(car.pt + car.mt, 4, `${label}: carousel top compensation ${JSON.stringify(car)}`);
          assert.equal(car.pb + car.mb, 16, `${label}: carousel bottom compensation ${JSON.stringify(car)}`);
        } else assert.deepEqual([car.pt, car.mt, car.pb, car.mb, car.oy], [0, 0, 0, 0, "visible"], `${label}: mobile carousel changed ${JSON.stringify(car)}`);
        row.carousel = car;
        await tab.locator("main.home-page .articles-section").evaluate((e) => e.scrollIntoView({ block: "start" }));
        await tab.waitForTimeout(250);
        const arrows = tab.locator("main.home-page .articles-controls button");
        if (await arrows.nth(1).isVisible()) {
          const before = await tab.evaluate(() => document.querySelector("main.home-page .articles-carousel").scrollLeft);
          await arrows.nth(1).click(); await tab.waitForTimeout(900);
          const after = await tab.evaluate(() => document.querySelector("main.home-page .articles-carousel").scrollLeft);
          assert.ok(after > before, `${label}: next arrow does not scroll (${before} -> ${after})`);
        }
        const dots = tab.locator("main.home-page .articles-pagination button");
        if ((await dots.count()) > 1 && (await dots.nth(1).isVisible())) {
          await dots.nth(1).click(); await tab.waitForTimeout(900);
          assert.ok(await dots.nth(1).evaluate((e) => e.classList.contains("is-active")), `${label}: pagination dot 2 not active after click`);
        }

        // ---- light FAQ ----
        const faq = await tab.evaluate(() => {
          const s = document.querySelector("main.home-page .faq-section"); const cs = getComputedStyle(s);
          const h2 = getComputedStyle(s.querySelector(".section-heading h2")); const span = getComputedStyle(s.querySelector(".section-heading span"));
          const item = s.querySelector(".faq-item"); const ic = getComputedStyle(item); const sum = getComputedStyle(item.querySelector("summary")); const icon = getComputedStyle(item.querySelector("summary"), "::after");
          return { bg: cs.backgroundImage, h2: h2.color, h2fill: h2.webkitTextFillColor, span: span.color, border: `${ic.borderTopWidth} ${ic.borderTopColor}`, itemBg: ic.backgroundColor, summary: sum.color, icon: `${icon.color} ${icon.borderTopColor} ${icon.backgroundColor}` };
        });
        assert.ok(faq.bg.includes("rgb(246, 248, 252)") && faq.bg.includes("rgb(232, 238, 245)"), `${label}: FAQ band ${faq.bg.slice(0, 90)}`);
        assert.equal(faq.h2, "rgb(13, 20, 38)"); assert.equal(faq.h2fill, "rgb(13, 20, 38)"); assert.equal(faq.span, "rgb(84, 40, 214)");
        assert.equal(faq.border, "1px rgb(110, 122, 155)"); assert.equal(faq.itemBg, "rgb(255, 255, 255)"); assert.equal(faq.summary, "rgb(13, 20, 38)");
        assert.equal(faq.icon, "rgb(84, 40, 214) rgb(84, 40, 214) rgb(241, 235, 255)");
        const items = tab.locator("main.home-page .faq-section .faq-item");
        await items.nth(2).scrollIntoViewIfNeeded(); await items.nth(2).hover(); await tab.waitForTimeout(450);
        const fh = await items.nth(2).evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, border: c.borderTopColor, text: getComputedStyle(e.querySelector("summary")).color }; });
        assert.deepEqual(fh, { bg: "rgb(247, 244, 255)", border: "rgb(84, 40, 214)", text: "rgb(74, 34, 196)" }, `${label}: FAQ hover`);
        await tab.mouse.move(1, 1);
        await items.nth(1).locator("summary").click(); await tab.waitForTimeout(500);
        const fo = await items.nth(1).evaluate((e) => { const c = getComputedStyle(e); const i = getComputedStyle(e.querySelector("summary"), "::after"); return { open: e.open, border: `${c.borderTopWidth} ${c.borderTopColor}`, icon: `${i.color} ${i.backgroundColor}`, answer: getComputedStyle(e.querySelector("p")).color }; });
        assert.deepEqual(fo, { open: true, border: "2px rgb(84, 40, 214)", icon: "rgb(255, 255, 255) rgb(84, 40, 214)", answer: "rgb(43, 51, 71)" }, `${label}: FAQ open`);
        await items.nth(1).locator("summary").press("Enter"); await tab.waitForTimeout(400);
        assert.equal(await items.nth(1).evaluate((e) => e.open), false, `${label}: FAQ does not close with Enter`);
        await items.nth(3).locator("summary").focus(); await tab.keyboard.press("Shift+Tab"); await tab.keyboard.press("Tab");
        const ff = await tab.evaluate(() => { const c = getComputedStyle(document.activeElement); return `${document.activeElement.tagName} ${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`; });
        assert.equal(ff, "SUMMARY solid 3px rgb(84, 40, 214)", `${label}: FAQ focus ${ff}`);
        await tab.evaluate(() => document.activeElement?.blur());
        // FAQ contrasts (computed): border vs band and card, texts, icon
        const fc = await tab.evaluate((fns) => {
          const { parse, ratio } = new Function(`${fns}; return { parse, ratio };`)();
          const P = (c) => parse(c).slice(0, 3);
          return { borderBand: ratio(P("rgb(110,122,155)"), P("rgb(246,248,252)")), borderCard: ratio(P("rgb(110,122,155)"), P("rgb(255,255,255)")), summary: ratio(P("rgb(13,20,38)"), P("rgb(255,255,255)")), summaryHover: ratio(P("rgb(74,34,196)"), P("rgb(247,244,255)")), answer: ratio(P("rgb(43,51,71)"), P("rgb(255,255,255)")), icon: ratio(P("rgb(84,40,214)"), P("rgb(241,235,255)")), iconOpen: ratio(P("rgb(255,255,255)"), P("rgb(84,40,214)")), ringBand: ratio(P("rgb(84,40,214)"), P("rgb(232,238,245)")) };
        }, ratioFns);
        for (const [k, v] of Object.entries(fc)) assert.ok(v >= (/^(summary|answer)/.test(k) ? 4.5 : 3), `${label}: FAQ ${k} ${v.toFixed(2)}`);
        // FAQ band sampled in the side gutter at mid-height: within #E8EEF5..#F6F8FC, +/-14 per channel.
        const fb = await tab.locator("main.home-page .faq-section").evaluate((e) => { const r = e.getBoundingClientRect(); return { y: r.top + scrollY + r.height / 2 }; });
        const sample = await (async () => {
          const buffer = await tab.screenshot({ fullPage: true, clip: { x: 2, y: fb.y, width: 6, height: 6 } });
          return tab.evaluate(async (b64) => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, img.width, img.height).data; const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k += 1) m[k] += d[i + k]; return m.map((v) => Math.round(v / (d.length / 4))); }, buffer.toString("base64"));
        })();
        [[232, 246], [238, 248], [245, 252]].forEach(([lo, hi], k) => assert.ok(sample[k] >= lo - 14 && sample[k] <= hi + 14, `${label}: FAQ band sample ${sample}`));
        row.faqSample = sample;
        row.faq = Object.fromEntries(Object.entries(fc).map(([k, v]) => [k, +v.toFixed(2)]));

        await nav.evaluate((e) => e.remove());
        // ---- whole-page text audit (accordions open): D1 is the only allowed failure ----
        await tab.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; })); await tab.waitForTimeout(400);
        const audit = await tab.evaluate((fns) => {
          const { parse, lum, over } = new Function(`${fns}; return { parse, lum, over };`)();
          const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];
          const firstColor = (img) => { const m = img.match(/linear-gradient\([^)]*?(rgba?\([^)]*\)|#[0-9a-fA-F]{6})/); return m ? (m[1][0] === "#" ? hx(m[1]) : parse(m[1])) : null; };
          const secBg = (s) => (s.classList.contains("ai-lab-section") || s.classList.contains("faq-section") ? "#E8EEF5" : "#07010F");
          const bgOf = (e) => { const chain = []; for (let x = e; x; x = x.parentElement) chain.push(x); let c = [7, 1, 15, 1];
            for (const x of chain.reverse()) { if (x.matches?.("main > section.section")) { c = hx(secBg(x)); continue; } const cs = getComputedStyle(x); const bc = parse(cs.backgroundColor); if (bc[3] > 0) c = over(bc, c).concat(1); else if (cs.backgroundImage !== "none" && x.tagName !== "BODY" && !x.matches("main > section")) { const f = firstColor(cs.backgroundImage); if (f) c = over(f, c).concat(1); } } return c; };
          const res = { n: 0, fails: [], min: 99 };
          document.querySelectorAll("main > section.section *").forEach((e) => {
            if (e.closest("figure, video, .hero, .ai-lab-carousel, .project-media, .service-gallery, .audit-video-media, .ai-transformation-visual")) return;
            if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
            const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; const cs = getComputedStyle(e); if (cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
            if (/gradient/.test(cs.backgroundImage) && /111, 61, 255/.test(cs.backgroundImage)) { res.n += 1; return; }
            const bg = bgOf(e); const fill = cs.webkitTextFillColor && !/,\s*0\)$/.test(cs.webkitTextFillColor) ? cs.webkitTextFillColor : cs.color; const fg = over(parse(fill), bg);
            const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
            const fs = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700; const need = fs >= 24 || (bold && fs >= 18.66) ? 3 : 4.5;
            res.n += 1; res.min = Math.min(res.min, +ratio.toFixed(2));
            if (ratio < need) res.fails.push({ d1: !!e.closest(".audit-secondary-link"), t: `${e.className.toString().split(" ")[0] || e.tagName} "${e.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}` });
          });
          return res;
        }, ratioFns);
        const unexpected = audit.fails.filter((f) => !f.d1);
        assert.deepEqual(unexpected.map((f) => f.t), [], `${label}: text contrast failures besides D1`);
        row.audit = { texts: audit.n, d1: audit.fails.filter((f) => f.d1).length };

        const overflow = await tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.equal(overflow, 0, `${label}: horizontal overflow ${overflow}px`);
        assert.deepEqual(errors, [], `${label}: page errors`);
        row.overflow = overflow;
        results.push(row);
        const c = row.cards;
        console.log(`PASS home-glow ${label} — G2 on hover/focus for articles, projects, services; ${PIXEL_WIDTHS.has(width) ? `text min ${["articles", "projects", "services"].map((n) => `${n} ${Math.min(c[n].hover.textMin, c[n].focus.textMin)}`).join(", ")}; services ring ${c.services.focus.ring.min}:1; ` : ""}FAQ light, ${audit.n} texts audited (D1 only)`);
      } finally {
        await context.close();
      }
    }
  }

  // ---- prefers-reduced-motion: no card moves on hover or focus ----
  for (const page of PAGES) {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const label = `${page.lang} ${width}px reduced motion`;
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
      await context.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
      const tab = await context.newPage();
      try {
        await prepare(tab, page.path);
        const motion = {};
        for (const [name, d] of Object.entries(CARDS)) {
          const card = tab.locator(d.sel).nth(d.idx);
          await card.evaluate((e) => e.scrollIntoView({ block: "center" }));
          for (const state of ["hover", "focus"]) {
            await setState(tab, card, d, state);
            const s = await cardState(tab, d.sel, d.idx);
            const anim = await card.evaluate((e) => getComputedStyle(e).animationName);
            const durations = await card.evaluate((e) => [e, ...e.querySelectorAll("*")].flatMap((x) => [getComputedStyle(x), getComputedStyle(x, "::after"), getComputedStyle(x, "::before")]).flatMap((cs) => cs.transitionDuration.split(",").map((v) => parseFloat(v) * (v.trim().endsWith("ms") ? 1 : 1000))));
            assert.ok(Math.max(...durations) <= 0.01, `${label}: ${name} transition not neutralised (${Math.max(...durations)} ms)`);
            assert.equal(s.ty, 0, `${label}: ${name} ${state} moves (${s.ty})`);
            assert.equal(anim, "none", `${label}: ${name} animation ${anim}`);
            assert.ok(s.shadow.includes(G2_SHADOW), `${label}: ${name} ${state} without G2 light`);
            motion[`${name}-${state}`] = s.ty;
          }
          await tab.mouse.move(1, 1); await tab.evaluate(() => document.activeElement?.blur());
          if (name === "services" && (await card.evaluate((e) => e.open))) await card.locator("summary").click();
        }
        results.push({ label, motion });
        console.log(`PASS home-glow ${label} — no movement on hover or keyboard focus, G2 light kept`);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close?.();
  await new Promise((resolve) => server.httpServer?.close(resolve) ?? resolve());
  await writeFile(new URL("home-glow-results.json", artifacts), JSON.stringify(results, null, 1));
}
console.log(`PASS ${results.length} home-glow scenarios: G2 cards (hover, focus, open), pixel contrast, carousel room, light FAQ states, text audit, overflow, reduced motion`);
