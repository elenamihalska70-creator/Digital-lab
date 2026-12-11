// DL-HOME-AI-LAB-01 — regression check for the homepage "AI lab" section (editorial layout, Ice Silver band).
// FR (/) and EN (/en/), at 1440, 1280, 960, 768, 390 and 320 px: structure and gallery sizes, alternating
// desktop layout / visual-above-text mobile layout, image size and ratio (contain, no filter), compact control
// bar with nothing covering the illustration, touch targets, WCAG AA text contrast, carousel navigation,
// no horizontal overflow and no page error. Local only: every non-local request is aborted.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";

const artifacts = new URL("../ai-lab-review.local/", import.meta.url);
await mkdir(artifacts, { recursive: true });

const NAMES = ["Local Business Discovery", "ReelsMaker", "Digital Lab AI OS"];
const SLIDES = [2, 3, 3];
const PAGES = [
  { lang: "fr", path: "/", section: "#laboratoire-ia", caption: "Illustrations conceptuelles", statuses: ["Prototype en validation", "MVP, en partie manuel", "Prototype interne"] },
  { lang: "en", path: "/en/", section: "#en-ai-lab", caption: "Concept illustrations", statuses: ["Prototype in validation", "MVP, partly manual", "Internal prototype"] },
];
const VIEWPORTS = [[1440, 900], [1280, 800], [960, 900], [768, 1024], [390, 844], [320, 640]];
const MAX_HEIGHT = { 1440: 1550, 390: 2250 };

const server = await createServer({ server: { host: "127.0.0.1", port: 4332, strictPort: true }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch();
const rows = [];

try {
  for (const page of PAGES) {
    for (const [width, height] of VIEWPORTS) {
      const mobile = width < 600;
      const label = `${page.lang} ${width}px`;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
      await context.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
      const tab = await context.newPage();
      const errors = [];
      tab.on("pageerror", (error) => errors.push(error.message));
      try {
        await tab.goto(`http://127.0.0.1:4332${page.path}`, { waitUntil: "load" });
        const section = tab.locator(page.section);
        await section.waitFor();
        await section.scrollIntoViewIfNeeded();
        await tab.evaluate((selector) => Promise.all([...document.querySelectorAll(`${selector} img[src]`)].map((image) =>
          image.complete ? 0 : new Promise((resolve) => { image.onload = image.onerror = resolve; setTimeout(resolve, 8000); }))), page.section);

        const m = await section.evaluate((s) => {
          const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
          const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const items = [...s.querySelectorAll(".ai-lab-experiment")].map((li) => {
            const figure = li.querySelector(".ai-lab-carousel");
            const stage = box(li.querySelector(".ai-lab-carousel-slides"));
            const image = li.querySelector(".ai-lab-carousel-slide.is-active img");
            const controls = [...li.querySelectorAll(".ai-lab-carousel-arrow, .ai-lab-carousel-pause, .ai-lab-carousel-dots button, figcaption")];
            const boxes = controls.map(box);
            let pairwise = 0;
            for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) if (area(boxes[i], boxes[j]) > 1) pairwise += 1;
            const fig = box(figure);
            return {
              name: li.querySelector("h3").textContent.trim(),
              status: li.querySelector(".ai-lab-status").textContent.trim(),
              caption: figure.querySelector("figcaption").textContent.trim(),
              slides: li.querySelectorAll(".ai-lab-carousel-slide").length,
              dots: li.querySelectorAll(".ai-lab-carousel-dots button").length,
              figure: fig,
              stage,
              content: box(li.querySelector(".ai-lab-experiment-content")),
              bar: parseFloat(getComputedStyle(figure).paddingBottom),
              fit: getComputedStyle(image).objectFit,
              filter: getComputedStyle(image).filter,
              covered: boxes.reduce((sum, b) => sum + area(b, stage), 0),
              pairwise,
              outside: boxes.filter((b) => b.left < fig.left - 1 || b.right > fig.right + 1 || b.bottom > fig.bottom + 1).length,
              arrows: [...li.querySelectorAll(".ai-lab-carousel-arrow, .ai-lab-carousel-pause")].map((e) => Math.min(e.offsetWidth, e.offsetHeight)),
              dotTargets: [...li.querySelectorAll(".ai-lab-carousel-dots button")].map((e) => Math.min(e.offsetWidth, e.offsetHeight)),
            };
          });
          return {
            height: s.getBoundingClientRect().height,
            inner: s.querySelector(".section-inner").getBoundingClientRect().width,
            h2: s.querySelectorAll("h2").length,
            removed: s.innerHTML.includes("local-business-discovery-2"),
            items,
          };
        });

        // Structure and content
        assert.equal(m.h2, 1, `${label}: one h2`);
        assert.deepEqual(m.items.map((item) => item.name), NAMES, `${label}: experiment names`);
        assert.deepEqual(m.items.map((item) => item.status), page.statuses, `${label}: statuses`);
        assert.deepEqual(m.items.map((item) => item.slides), SLIDES, `${label}: slides per gallery`);
        assert.deepEqual(m.items.map((item) => item.dots), SLIDES, `${label}: dots per gallery`);
        assert.ok(m.items.every((item) => item.caption === page.caption), `${label}: caption visible on every gallery`);
        assert.equal(m.removed, false, `${label}: the Commercial Roofing illustration is not referenced`);
        if (MAX_HEIGHT[width]) assert.ok(m.height <= MAX_HEIGHT[width], `${label}: section height ${Math.round(m.height)} > ${MAX_HEIGHT[width]}`);

        for (const [index, item] of m.items.entries()) {
          const at = `${label} ${item.name}`;
          // Layout: alternating rows above 900 px, visual above its text below.
          if (width > 900) {
            const visualLeft = item.figure.left < item.content.left;
            assert.equal(visualLeft, index % 2 === 0, `${at}: alternating sides`);
            assert.ok(item.figure.top < item.content.bottom && item.content.top < item.figure.bottom, `${at}: visual and text on the same row`);
          } else {
            assert.ok(item.figure.bottom <= item.content.top + 1, `${at}: visual above text`);
          }
          // Image size and ratio, whole illustration, no filter.
          // Desktop: validated ~533 px at 1440/1280 (visual close to 50/50 with the text), never full width.
          const minWidth = width >= 1280 ? 520 : width > 900 ? 400 : width > 600 ? m.inner - 2 : width - 1;
          assert.ok(item.stage.width >= minWidth, `${at}: image width ${Math.round(item.stage.width)} < ${Math.round(minWidth)}`);
          if (width >= 1280) assert.ok(item.stage.width <= 545, `${at}: image width ${Math.round(item.stage.width)} > 545`);
          if (width > 900) assert.ok(item.content.width >= item.stage.width, `${at}: text column narrower than the visual`);
          assert.ok(Math.abs(item.stage.height - item.stage.width * 9 / 16) <= 1.5, `${at}: 16:9 stage`);
          assert.equal(item.fit, "contain", `${at}: object-fit contain`);
          assert.equal(item.filter, "none", `${at}: no filter`);
          // Compact bar: nothing covers the illustration, no control overlaps another.
          assert.equal(item.bar, width > 600 ? 44 : width > 360 ? 52 : 76, `${at}: bar height`);
          assert.equal(item.covered, 0, `${at}: controls cover the image`);
          assert.equal(item.pairwise, 0, `${at}: overlapping controls`);
          assert.equal(item.outside, 0, `${at}: control outside the visual`);
          assert.ok(item.arrows.every((size) => size >= (mobile ? 44 : 34)), `${at}: arrow/pause target ${item.arrows}`);
          assert.ok(item.dotTargets.every((size) => size >= 32), `${at}: dot target ${item.dotTargets}`);
        }

        // WCAG AA contrast of every text of the section outside the illustrations.
        const contrast = await section.evaluate((s) => {
          const parse = (c) => { const v = (c.match(/[\d.]+/g) || []).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
          const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];
          const lum = ([r, g, b]) => [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
          const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
          const firstStop = (image) => { const found = image.match(/linear-gradient\([^)]*?(rgba?\([^)]*\)|#[0-9a-fA-F]{6})/); return found ? (found[1][0] === "#" ? hex(found[1]) : parse(found[1])) : null; };
          const background = (e) => {
            const chain = []; for (let x = e; x; x = x.parentElement) chain.push(x);
            let c = [7, 1, 15, 1];
            for (const x of chain.reverse()) {
              const cs = getComputedStyle(x); const color = parse(cs.backgroundColor);
              if (color[3] > 0) c = over(color, c); else if (cs.backgroundImage !== "none") { const stop = firstStop(cs.backgroundImage); if (stop) c = over(stop, c); }
            }
            return c;
          };
          const failures = []; let min = 99, count = 0;
          s.querySelectorAll("*").forEach((e) => {
            if (e.closest(".ai-lab-carousel-slides")) return;
            if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
            if (!e.getBoundingClientRect().width) return;
            const cs = getComputedStyle(e); const bg = background(e); const fg = over(parse(cs.color), bg);
            const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a); const ratio = (hi + 0.05) / (lo + 0.05);
            const size = parseFloat(cs.fontSize); const large = size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66);
            count += 1; min = Math.min(min, ratio);
            if (ratio < (large ? 3 : 4.5)) failures.push(`"${e.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
          });
          return { count, min: Math.round(min * 100) / 100, failures };
        });
        assert.deepEqual(contrast.failures, [], `${label}: contrast`);

        // Carousel: real pointer/touch activation of the controls in the bar (no forced clicks).
        for (const [index, count] of SLIDES.entries()) {
          const root = section.locator(".ai-lab-carousel").nth(index);
          const active = () => root.locator(".ai-lab-carousel-slide").evaluateAll((slides) => slides.findIndex((slide) => slide.classList.contains("is-active")));
          const press = (locator) => (mobile ? locator.tap() : locator.click());
          await root.scrollIntoViewIfNeeded();
          await press(root.locator(".ai-lab-carousel-arrow.is-next"));
          assert.equal(await active(), 1, `${label} gallery ${index + 1}: next`);
          assert.equal(await root.locator(".ai-lab-carousel-dots button").nth(1).getAttribute("aria-current"), "true");
          await press(root.locator(".ai-lab-carousel-dots button").nth(count - 1));
          assert.equal(await active(), count - 1, `${label} gallery ${index + 1}: last dot`);
          await press(root.locator(".ai-lab-carousel-arrow.is-previous"));
          assert.equal(await active(), count - 2, `${label} gallery ${index + 1}: previous`);
          await press(root.locator(".ai-lab-carousel-dots button").first());
          assert.equal(await active(), 0, `${label} gallery ${index + 1}: first dot`);
          assert.equal(await root.locator(".ai-lab-carousel-slide[aria-hidden='false']").count(), 1);
          const shown = await root.locator(".ai-lab-carousel-slide.is-active img").evaluate((image) => image.complete && image.naturalWidth > 0);
          assert.ok(shown, `${label} gallery ${index + 1}: active image decoded`);
        }

        assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: horizontal overflow`);
        assert.deepEqual(errors, [], `${label}: page errors`);
        await tab.evaluate(() => document.activeElement?.blur());
        await section.screenshot({ path: fileURLToPath(new URL(`ai-lab-${page.lang}-${width}.png`, artifacts)) });

        rows.push({ lang: page.lang, width, height: Math.round(m.height), image: m.items.map((item) => `${Math.round(item.stage.width)}x${Math.round(item.stage.height)}`), bar: m.items[0].bar, contrastMin: contrast.min, texts: contrast.count });
        console.log(`PASS ai-lab ${label} — section ${Math.round(m.height)} px, image ${Math.round(m.items[0].stage.width)} px, bar ${m.items[0].bar} px, contrast min ${contrast.min}:1`);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
  await writeFile(new URL("ai-lab-results.json", artifacts), JSON.stringify(rows, null, 2) + "\n");
}

assert.equal(rows.length, PAGES.length * VIEWPORTS.length);
console.log(`PASS ${rows.length} ai-lab scenarios: structure, galleries 2/3/3, layout, image size and ratio, compact bar without overlap, targets, contrast, carousel, overflow`);
