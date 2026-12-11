// DL-HOME-GLOW-G2-01 — isolation and equivalence check against main.
// Compares a build of main (HOME_GLOW_MAIN_DIST) with the branch build (./dist, run `npm run build` first),
// at 1440 and 390 px, one browser at a time, every non-local request aborted.
// Level 1 — deterministic computed-style fingerprint of header / main / footer (and ::before / ::after) for every
//   prerendered route. main is fingerprinted twice: properties that differ between those two runs are "unstable"
//   and must be none. Expected on the branch: 0 difference outside the homepage; on / and /en/ only the light FAQ
//   and the articles-carousel room (padding / margin) may differ; texts, links, media, section order and heights
//   (+/- 1 px) identical; `.home-page` on the homepage only (also /en without trailing slash).
// Level 2 — masked full-page screenshots of the non-home routes: branch vs main must not differ beyond the noise
//   measured between the two main runs.
// Also: keyboard walk (same tab order as main, visible focus at every stop), SPA navigation without residue, and
//   existing effects identical to main on hover (project video preview, services icon, articles glow).
import assert from "node:assert/strict";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { chromium } from "playwright";

const mainDist = process.env.HOME_GLOW_MAIN_DIST;
assert.ok(mainDist, "Set HOME_GLOW_MAIN_DIST to a build of main (npm run build on main, copied outside the repo).");
const branchDist = fileURLToPath(new URL("../dist/", import.meta.url));
const artifacts = new URL("../home-glow-review.local/isolation/", import.meta.url);
await mkdir(artifacts, { recursive: true });

const listRoutes = async (root, base = "/") => {
  const out = [];
  for (const name of await readdir(root)) {
    const full = join(root, name);
    if (name === "index.html") out.push(base);
    else if ((await stat(full)).isDirectory() && !["assets", "media", "videos"].includes(name)) out.push(...(await listRoutes(full, `${base}${name}/`)));
  }
  return out;
};
const only = process.env.HOME_GLOW_ONLY?.split(","); // optional route filter, for investigation only
const routes = (await listRoutes(branchDist)).sort().filter((r) => !only || only.includes(r));
const HOME = ["/", "/en/"];
const OTHER = routes.filter((r) => !HOME.includes(r));
assert.deepEqual((await listRoutes(mainDist)).sort().filter((r) => !only || only.includes(r)), routes, "main and branch do not prerender the same routes");

const servers = {
  main: await preview({ configFile: false, build: { outDir: mainDist }, preview: { host: "127.0.0.1", port: 4351, strictPort: true }, logLevel: "error" }),
  branch: await preview({ configFile: false, build: { outDir: branchDist }, preview: { host: "127.0.0.1", port: 4352, strictPort: true }, logLevel: "error" }),
};
const origin = { main: "http://127.0.0.1:4351", branch: "http://127.0.0.1:4352" };
const browser = await chromium.launch();
const report = { routes: {}, home: {}, keyboard: {}, spa: {}, effects: {}, unstable: [] };
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const PROPS = ["color", "-webkit-text-fill-color", "background-color", "background-image",
  ...["top", "right", "bottom", "left"].flatMap((s) => [`border-${s}-color`, `border-${s}-width`]),
  "box-shadow", "text-shadow", "outline-color", "outline-style", "outline-width", "outline-offset", "opacity", "filter",
  ...["top", "right", "bottom", "left"].flatMap((s) => [`padding-${s}`, `margin-${s}`])];

const FREEZE = "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } html { scroll-behavior: auto !important; }";

async function openPage(width, height, which, path, { reduced = true, freeze = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: reduced ? "reduce" : "no-preference" });
  await context.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
  await context.addInitScript(() => { let s = 42; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; });
  const tab = await context.newPage();
  await tab.clock.setFixedTime(new Date("2026-12-11T10:00:00Z"));
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(`${origin[which]}${path}`, { waitUntil: "load" });
  if (freeze) await tab.addStyleTag({ content: FREEZE });
  else await tab.addStyleTag({ content: "html { scroll-behavior: auto !important; }" });
  const refuse = tab.getByRole("button", { name: /Tout refuser|Reject all/ });
  if (await refuse.count()) await refuse.first().click();
  await tab.evaluate(() => document.fonts.ready);
  await tab.evaluate(() => document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; }));
  const h = await tab.evaluate(() => document.documentElement.scrollHeight);
  // Slow full scroll, twice, so that every observer-driven section is mounted before measuring.
  for (let pass = 0; pass < 2; pass += 1) for (let y = 0; y < h; y += 500) { await tab.evaluate((v) => scrollTo(0, v), y); await tab.waitForTimeout(120); }
  await tab.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); })))));
  await tab.evaluate(() => scrollTo(0, 0));
  if (freeze) await tab.evaluate(() => document.querySelectorAll("video").forEach((v) => { v.pause(); v.removeAttribute("autoplay"); try { v.currentTime = 0; } catch { /* not loaded */ } }));
  // The header highlights the section in view (asynchronous scroll-spy): wait until its classes are stable.
  const signature = () => tab.evaluate(() => [...document.querySelectorAll("header *")].map((e) => e.className).join("|"));
  let previous = "";
  for (let i = 0; i < 12; i += 1) { await tab.waitForTimeout(350); const now = await signature(); if (now === previous) break; previous = now; }
  await tab.mouse.move(0, 0);
  await tab.waitForTimeout(300);
  return { context, tab, errors };
}

const fingerprint = (tab) => tab.evaluate((PROPS) => {
  const out = {};
  const pathOf = (e) => { const parts = []; for (let x = e; x && x !== document.body; x = x.parentElement) { const i = [...x.parentElement.children].filter((c) => c.tagName === x.tagName).indexOf(x); parts.unshift(`${x.tagName.toLowerCase()}${i}`); } return parts.join(">"); };
  const ctxOf = (e) => { const s = e.closest("section"); return `${s ? [...s.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").join(".") : "-"}|${[...e.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible" && c !== "home-page").join(".")}`; };
  const roots = [...document.querySelectorAll("body > #root header, body > #root main, body > #root footer, body header, body main, body footer")].filter((r, i, a) => a.indexOf(r) === i && !a.some((o) => o !== r && o.contains(r)));
  for (const root of roots) {
    for (const e of [root, ...root.querySelectorAll("*")]) {
      if (e.closest("video, canvas, iframe") && !e.matches("video, canvas, iframe")) continue;
      const reveal = [...e.classList].some((c) => c.startsWith("reveal"));
      const p = pathOf(e); const ctx = ctxOf(e);
      for (const pseudo of ["", "::before", "::after"]) {
        const cs = getComputedStyle(e, pseudo || null);
        if (pseudo && (cs.content === "none" || cs.content === "normal")) continue;
        const props = {};
        // The two builds are served from different local ports: drop the origin from url() values.
        for (const k of PROPS) { if (reveal && k === "opacity") continue; props[k] = cs.getPropertyValue(k).split(location.origin).join(""); }
        if (pseudo) props.content = cs.content;
        out[`${p}${pseudo}`] = { ctx, props };
      }
    }
  }
  return out;
}, PROPS);

const pageInfo = (tab) => tab.evaluate(() => ({
  homePage: document.querySelectorAll(".home-page").length,
  homeMain: document.querySelectorAll("main.home-page").length,
  sections: [...document.querySelectorAll("main > section")].map((s) => ({ cls: [...s.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").join("."), h: Math.round(s.getBoundingClientRect().height * 10) / 10 })),
  text: (document.querySelector("main")?.innerText || "").replace(/\s+/g, " ").trim(),
  links: [...document.querySelectorAll("header a, main a, footer a")].map((a) => a.getAttribute("href")),
  media: [...document.querySelectorAll("main img, main video, main source")].map((m) => `${m.tagName}:${m.getAttribute("src") || ""}:${m.getAttribute("poster") || ""}`),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));

// Fingerprint taken until two consecutive readings in the same page are identical (late layout settles first).
async function stableFingerprint(tab) {
  let previous = await fingerprint(tab);
  for (let i = 0; i < 6; i += 1) {
    await tab.waitForTimeout(400);
    const now = await fingerprint(tab);
    if (JSON.stringify(now) === JSON.stringify(previous)) return now;
    previous = now;
  }
  return previous;
}

function diffFp(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]); const out = [];
  for (const k of keys) {
    if (!a[k] || !b[k]) { out.push({ k, prop: "(element)", ctx: (a[k] || b[k]).ctx, a: !!a[k], b: !!b[k] }); continue; }
    for (const p of Object.keys({ ...a[k].props, ...b[k].props })) if (a[k].props[p] !== b[k].props[p]) out.push({ k, prop: p, ctx: b[k].ctx, a: a[k].props[p], b: b[k].props[p] });
  }
  return out;
}

async function shot(tab) {
  return tab.screenshot({ fullPage: true, animations: "disabled", mask: [tab.locator("video, iframe, canvas, .hero-smoke")], maskColor: "#808080" });
}

async function pixelDiff(tab, A, B) {
  return tab.evaluate(async ([a, b]) => {
    const load = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: x.getImageData(0, 0, i.width, i.height).data }; };
    const [p, q] = [await load(a), await load(b)];
    if (p.w !== q.w || p.h !== q.h) return { size: `${p.w}x${p.h} vs ${q.w}x${q.h}`, pixels: Infinity };
    let n = 0; for (let i = 0; i < p.d.length; i += 4) if (Math.max(Math.abs(p.d[i] - q.d[i]), Math.abs(p.d[i + 1] - q.d[i + 1]), Math.abs(p.d[i + 2] - q.d[i + 2])) > 24) n += 1;
    return { size: `${p.w}x${p.h}`, pixels: n };
  }, [A.toString("base64"), B.toString("base64")]);
}

try {
  // ---------------- Level 1 + 2 for every route ----------------
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    for (const route of routes) {
      const label = `${route} @${width}`;
      const runs = {};
      for (const which of ["main", "main2", "branch"]) {
        const { context, tab, errors } = await openPage(width, height, which === "main2" ? "main" : which, route);
        try {
          runs[which] = { fp: await stableFingerprint(tab), info: await pageInfo(tab), errors, png: HOME.includes(route) ? null : await shot(tab) };
          if (which === "branch" && HOME.includes(route) && width === 1440) runs.branch.slash = route === "/en/" ? await (async () => { await tab.goto(`${origin.branch}/en`, { waitUntil: "load" }); return tab.evaluate(() => document.querySelectorAll("main.home-page").length); })() : null;
          if (which === "branch" && runs.main.png) runs.pixels = { noise: await pixelDiff(tab, runs.main.png, runs.main2.png), real: await pixelDiff(tab, runs.main.png, runs.branch.png) };
        } finally { await context.close(); }
      }
      const unstable = diffFp(runs.main.fp, runs.main2.fp);
      const unstableKeys = new Set(unstable.map((u) => `${u.k}|${u.prop}`));
      const diffs = diffFp(runs.main.fp, runs.branch.fp).filter((d) => !unstableKeys.has(`${d.k}|${d.prop}`));
      if (unstable.length) report.unstable.push({ label, count: unstable.length, sample: unstable.slice(0, 8) });
      check(unstable.length === 0, `${label}: ${unstable.length} unstable properties between two runs of main`);
      const { info } = runs.branch;
      check(runs.branch.errors.length === 0, `${label}: page errors ${runs.branch.errors.join(" | ")}`);
      check(info.overflow === 0, `${label}: horizontal overflow ${info.overflow}`);
      check(info.text === runs.main.info.text, `${label}: main text differs from main`);
      check(JSON.stringify(info.links) === JSON.stringify(runs.main.info.links), `${label}: links differ from main`);
      check(JSON.stringify(info.media) === JSON.stringify(runs.main.info.media), `${label}: media differ from main`);
      const sectionsA = runs.main.info.sections; const sectionsB = info.sections;
      check(sectionsA.map((s) => s.cls).join() === sectionsB.map((s) => s.cls).join(), `${label}: section order differs`);
      const heightDelta = sectionsB.map((s, i) => ({ cls: s.cls.split(".")[1] || s.cls, main: sectionsA[i]?.h, branch: s.h, delta: Math.round((s.h - (sectionsA[i]?.h ?? 0)) * 10) / 10 }));
      heightDelta.forEach((h) => check(Math.abs(h.delta) <= 1, `${label}: section ${h.cls} height ${h.main} -> ${h.branch}`));
      if (HOME.includes(route)) {
        check(info.homeMain === 1 && info.homePage === 1, `${label}: .home-page count ${info.homePage}`);
        if (runs.branch.slash !== null && runs.branch.slash !== undefined) check(runs.branch.slash === 1, `/en (no slash): main.home-page count ${runs.branch.slash}`);
        const allowed = (d) => d.ctx.startsWith("section.faq-section") || (d.ctx.endsWith("|articles-carousel") && /^(padding|margin)-(top|bottom)$/.test(d.prop));
        const unexpected = diffs.filter((d) => !allowed(d));
        check(unexpected.length === 0, `${label}: ${unexpected.length} unexpected homepage differences, e.g. ${JSON.stringify(unexpected.slice(0, 3))}`);
        const summary = {};
        for (const d of diffs) { const key = d.ctx.startsWith("section.faq-section") ? `faq-section: ${d.prop}` : `articles-carousel: ${d.prop}`; summary[key] = (summary[key] || 0) + 1; }
        report.home[label] = { differences: diffs.length, byKind: summary, unexpected: unexpected.length, heights: heightDelta, textSame: info.text === runs.main.info.text };
        await writeFile(new URL(`home-diff-${route === "/" ? "fr" : "en"}-${width}.json`, artifacts), JSON.stringify(diffs, null, 1));
      } else {
        check(info.homePage === 0, `${label}: .home-page present outside the homepage`);
        check(diffs.length === 0, `${label}: ${diffs.length} computed-style differences, e.g. ${JSON.stringify(diffs.slice(0, 3))}`);
        const { noise, real } = runs.pixels;
        const verdict = real.pixels === 0 ? "Identique" : real.pixels <= noise.pixels ? "Variation normale" : "Différence réelle";
        check(verdict !== "Différence réelle", `${label}: masked screenshot differs (${real.pixels} px, noise ${noise.pixels} px)`);
        report.routes[label] = { styleDiffs: diffs.length, unstable: unstable.length, noisePixels: noise.pixels, realPixels: real.pixels, size: real.size, verdict, homePage: info.homePage };
        const slug = route.replace(/\//g, "_") || "_";
        await writeFile(new URL(`route${slug}-${width}-main.png`, artifacts), runs.main.png);
        await writeFile(new URL(`route${slug}-${width}-branch.png`, artifacts), runs.branch.png);
      }
      console.log(`${failures.length ? "…" : "PASS"} isolation ${label}${HOME.includes(route) ? ` — homepage: ${diffs.length} expected differences (FAQ / carousel room)` : ` — ${report.routes[label].verdict} (${diffs.length} style diffs, ${runs.pixels.real.pixels} px, noise ${runs.pixels.noise.pixels} px)`}`);
    }
  }

  // ---------------- Homepage section order and heights at the other widths ----------------
  report.heights = {};
  for (const [width, height] of [[1280, 800], [960, 900], [768, 1024], [320, 640]]) {
    for (const route of HOME) {
      const label = `${route} @${width}`;
      const infos = {};
      for (const which of ["main", "branch"]) {
        const { context, tab, errors } = await openPage(width, height, which, route);
        try { infos[which] = await pageInfo(tab); if (which === "branch") check(errors.length === 0, `${label}: page errors`); } finally { await context.close(); }
      }
      check(infos.main.sections.map((x) => x.cls).join() === infos.branch.sections.map((x) => x.cls).join(), `${label}: section order differs`);
      const deltas = infos.branch.sections.map((x, i) => Math.round((x.h - infos.main.sections[i].h) * 10) / 10);
      deltas.forEach((d, i) => check(Math.abs(d) <= 1, `${label}: section ${infos.branch.sections[i].cls} height delta ${d}`));
      check(infos.branch.overflow === 0, `${label}: horizontal overflow`);
      check(infos.branch.text === infos.main.text, `${label}: text differs from main`);
      report.heights[label] = { maxDelta: Math.max(...deltas.map(Math.abs)), sections: deltas.length };
      console.log(`PASS heights ${label} — ${deltas.length} sections, max delta ${Math.max(...deltas.map(Math.abs))} px`);
    }
  }

  // ---------------- Keyboard walk: same order as main, visible focus everywhere ----------------
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    for (const route of HOME) {
      const label = `${route} @${width}`;
      const walks = {};
      for (const which of ["main", "branch"]) {
        const { context, tab } = await openPage(width, height, which, route);
        try {
          await tab.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute("tabindex"); });
          const STYLE = (e) => { const out = []; for (const x of [e, e.closest("article, details, li, .project-card, .article-card") || e]) for (const ps of [null, "::before", "::after"]) { const c = getComputedStyle(x, ps); out.push(c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.backgroundColor, c.backgroundImage, c.borderTopColor, c.color, c.textDecorationLine, c.opacity); } return out.join("|"); };
          await tab.evaluate((src) => { window.__STYLE = new Function(`return (${src})`)(); window.__stops = []; }, STYLE.toString());
          const stops = [];
          for (let i = 0; i < 400; i += 1) {
            await tab.keyboard.press("Tab");
            const s = await tab.evaluate(() => {
              const e = document.activeElement; if (!e || e === document.body) return null;
              const parts = []; for (let x = e; x && x !== document.body; x = x.parentElement) { const i = [...x.parentElement.children].filter((c) => c.tagName === x.tagName).indexOf(x); parts.unshift(`${x.tagName.toLowerCase()}${i}`); }
              window.__stops.push(e);
              return { path: parts.join(">"), label: `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 28)}"`, focused: window.__STYLE(e), visible: e.matches(":focus-visible") };
            });
            if (!s) break;
            if (stops.length && s.path === stops[0].path) break;
            stops.push(s);
          }
          const rest = await tab.evaluate(() => { document.activeElement?.blur(); return window.__stops.map((e) => window.__STYLE(e)); });
          walks[which] = stops.map((s, i) => ({ path: s.path, label: s.label, visible: s.focused !== rest[i] }));
        } finally { await context.close(); }
      }
      const orderSame = walks.main.map((s) => s.path).join() === walks.branch.map((s) => s.path).join();
      check(orderSame, `${label}: tab order differs from main (${walks.main.length} vs ${walks.branch.length} stops)`);
      const invisible = walks.branch.filter((s) => !s.visible);
      const invisibleMain = walks.main.filter((s) => !s.visible);
      const newInvisible = invisible.filter((s) => !invisibleMain.some((m) => m.path === s.path));
      check(newInvisible.length === 0, `${label}: new stops without visible focus ${newInvisible.map((s) => s.label).join(", ")}`);
      report.keyboard[label] = { stops: walks.branch.length, orderSame, invisibleBranch: invisible.map((s) => s.label), invisibleMain: invisibleMain.map((s) => s.label) };
      console.log(`PASS keyboard ${label} — ${walks.branch.length} stops, order ${orderSame ? "identical" : "DIFFERENT"}; no visible focus: branch ${invisible.length}, main ${invisibleMain.length}`);
    }
  }

  // ---------------- SPA navigation without residue ----------------
  for (const [start, target] of [["/", "/audit-site-web"], ["/en/", "/audit-site-web"]]) {
    const fps = {};
    for (const which of ["main", "branch"]) {
      const { context, tab } = await openPage(1440, 900, which, start);
      try {
        await tab.evaluate((t) => { history.pushState({}, "", t); dispatchEvent(new PopStateEvent("popstate")); }, target);
        await tab.waitForTimeout(800); await tab.addStyleTag({ content: FREEZE }); await tab.evaluate(() => scrollTo(0, 0)); await tab.waitForTimeout(300);
        const away = await tab.evaluate(() => document.querySelectorAll(".home-page").length);
        fps[which] = await fingerprint(tab);
        await tab.goBack(); await tab.waitForTimeout(800);
        const back = await tab.evaluate(() => document.querySelectorAll("main.home-page").length);
        if (which === "branch") { check(away === 0, `SPA ${start} -> ${target}: .home-page left on the page`); check(back === 1, `SPA back to ${start}: .home-page count ${back}`); report.spa[`${start} -> ${target} -> ${start}`] = { homePageOnTarget: away, homePageBack: back }; }
      } finally { await context.close(); }
    }
    const d = diffFp(fps.main, fps.branch);
    check(d.length === 0, `SPA ${start} -> ${target}: ${d.length} style differences with main, e.g. ${JSON.stringify(d.slice(0, 2))}`);
    report.spa[`${start} -> ${target} -> ${start}`].styleDiffs = d.length;
    console.log(`PASS spa ${start} -> ${target} -> ${start} — no .home-page on ${target}, ${d.length} style differences with main`);
  }

  // ---------------- Existing effects identical to main (normal motion, hover) ----------------
  for (const route of HOME) {
    const res = {};
    for (const which of ["main", "branch"]) {
      const { context, tab } = await openPage(1440, 900, which, route, { reduced: false, freeze: false });
      try {
        const project = tab.locator("main .projects-section .project-card").filter({ has: tab.locator("video") }).first();
        await project.evaluate((e) => e.scrollIntoView({ block: "center" })); await tab.waitForTimeout(300);
        await project.hover({ position: { x: 60, y: 40 } }); await tab.waitForTimeout(1500);
        const video = await project.evaluate((e) => { const v = e.querySelector("video"); const h = e.querySelector("[data-hover-preview]") || v.parentElement; return { paused: v.paused, attrs: [...h.attributes].map((a) => `${a.name}=${a.value}`).filter((a) => !a.startsWith("style")).join(" "), cls: h.className }; });
        await tab.mouse.move(1, 1); await tab.waitForTimeout(400);
        const service = tab.locator("main .services-section .service-accordion-card").nth(1);
        await service.evaluate((e) => e.scrollIntoView({ block: "center" })); await tab.waitForTimeout(300);
        await service.hover({ position: { x: 40, y: 24 } }); await tab.waitForTimeout(700);
        const icon = await service.evaluate((e) => { const i = e.querySelector(".solution-icon"); const c = getComputedStyle(i); return { transform: c.transform, animation: c.animationName, shadow: c.boxShadow, before: getComputedStyle(e, "::before").opacity }; });
        await tab.mouse.move(1, 1); await tab.waitForTimeout(400);
        const article = tab.locator("main .articles-section .article-card").first();
        await article.evaluate((e) => e.scrollIntoView({ block: "center" })); await tab.waitForTimeout(300);
        await article.hover({ position: { x: 40, y: 24 } }); await tab.waitForTimeout(700);
        const art = await article.evaluate((e) => ({ before: getComputedStyle(e, "::before").opacity, afterExists: getComputedStyle(e, "::after").content !== "none" }));
        res[which] = { video, icon, article: art };
      } finally { await context.close(); }
    }
    const same = JSON.stringify(res.main.video) === JSON.stringify(res.branch.video) && JSON.stringify(res.main.icon) === JSON.stringify(res.branch.icon) && res.main.article.before === res.branch.article.before && res.branch.article.afterExists;
    check(same, `${route}: existing hover effects differ from main ${JSON.stringify(res)}`);
    report.effects[route] = res;
    console.log(`PASS effects ${route} — video preview ${res.branch.video.paused ? "paused" : "playing"} (main ${res.main.video.paused ? "paused" : "playing"}), services icon and article glow identical to main`);
  }
} finally {
  await browser.close();
  for (const s of Object.values(servers)) await new Promise((r) => s.httpServer.close(r));
  report.failures = failures;
  await writeFile(new URL("isolation-report.json", artifacts), JSON.stringify(report, null, 1));
}
if (failures.length) {
  console.error(`FAIL home-glow isolation — ${failures.length} problem(s):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`PASS home-glow isolation — ${OTHER.length} other routes identical at 1440 and 390, homepage differences limited to the FAQ and the carousel room, keyboard, SPA and effects identical to main`);
