// LOT DL-THEME-06 — interior pages in Light, checks P1 to P12, on the LOCAL preview build (VITE_LIGHT_PREVIEW=true,
// never published). "Dark" below is the Dark theme of the same preview build (the public Dark build is checked by the
// existing Dark harness). Reference for P1 / P11: the LOT 5 preview build (commit 9d1bb26), THEME_REF_DIST or
// theme-review.local/dist-preview-ref. Read-only: builds are made beforehand. Every request outside 127.0.0.1 is aborted.
// Part 1 (owner decision of 14/12/2026): services, case studies, blog, legal pages (group "pages").
// Part 2 (owner decision of 14/12/2026): Audit and Social Media (group "part2"); the Social Media Hero is a Dark island
// and is checked against the Dark rendering (P5), not by the contrast measure.
// Groups, run one after the other to keep each run under 10 minutes: THEME_PAGES_GROUP=pages | part2 | isolation.
// Chromium runs with --disable-lcd-text (method accepted at LOT 5): grayscale antialiasing everywhere keeps the pixel
// comparisons strict between two builds.
// Exit 0 = blocking checks green, 1 = failure, 3 = environment error.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer, openPage, fingerprint, diffFingerprints, pixelDiff, sectionShots, MASK, PROD_HOST } from "./theme-harness.mjs";
import { measureInPage, pixelArbitrate, LOT3_CHROME } from "./theme-contrast.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const refDist = process.env.THEME_REF_DIST || join(root, "theme-review.local", "dist-preview-ref");
const group = process.env.THEME_PAGES_GROUP || "pages";
const out = process.env.THEME_PAGES_OUT || join(root, "theme-review.local", "light-pages");
const capDir = join(out, "captures");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!["pages", "part2", "isolation"].includes(group)) envError(`unknown THEME_PAGES_GROUP ${group}`);
if (!existsSync(join(previewDist, "index.html"))) envError("preview build missing");
if (!existsSync(join(refDist, "index.html"))) envError("LOT 5 reference preview build missing (THEME_REF_DIST)");
await mkdir(capDir, { recursive: true });
const t0 = Date.now();
const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };
const captures = [];
const contrastEvidence = []; const layoutEvidence = [];
const data8 = {};
// Captures are written at once (never kept in memory): the article alone is ~10 000 px tall.
const capture = async (c) => { await writeFile(join(capDir, c.file), c.png); const { png, ...meta } = c; captures.push(meta); };

const PART1 = [
  ["/services/creation-site-web/", "service"], ["/services/creation-site-web-besancon/", "service"], ["/services/automatisation-pme/", "service"], ["/services/chatbot-ia/", "service"],
  ["/projects/microassist/", "projet"], ["/projects/microassist-expert/", "projet"], ["/projects/assistant-reservation-ia/", "projet"], ["/projects/socle-local/", "projet"],
  ["/blog/", "blog"], ["/blog/5-taches-automatiser-chatbot-ia-pme/", "article"],
  ["/mentions-legales/", "legal"], ["/politique-de-confidentialite/", "legal"],
];
const PART2 = [["/audit-site-web/", "audit"], ["/services/gestion-reseaux-sociaux/", "social"]];
const ROUTESET = group === "part2" ? PART2 : PART1;
const ISOLATION = ["/", "/en/"];
const WIDTHS = [[1440, 900], [390, 844]];
const RING = /61, 69, 201/; // --focus
const LINK = "rgb(52, 60, 184)"; // --link
const ACCENT_FILLS = [[61, 69, 201], [75, 79, 232], [91, 94, 242], [63, 60, 187]]; // --accent, --btn, --btn-h, --btn-a
const HIDE = ".navbar-frame, .navbar, .scroll-progress, .mobile-sticky-cta, .consent-banner { visibility: hidden !important; }";
const CHROME_ROOTS = "header:not(main header), footer:not(main footer)"; // the site chrome, not the article <header>
const BLOCKS = "main > section, main > article > header, main > article > div, main + .audit-footer-reminder";
// Intentional Dark exceptions, content untouched: project and audit media, the Social Media Hero island, photos, Reels phones.
const EXCEPTIONS = ".case-media, .project-media, .sm-hero, .sm-photo, .sm-reels-visual";

const browser = await chromium.launch({ args: ["--no-proxy-server", `--host-resolver-rules=MAP ${PROD_HOST} 127.0.0.1`, "--disable-lcd-text"] }).catch((e) => envError(`Chromium: ${e.message}`));
const P = await startServer(previewDist, 4431).catch((e) => envError(`server: ${e.message}`));
const R = await startServer(refDist, 4432).catch((e) => envError(`reference server: ${e.message}`));
const helper = await browser.newPage();
const net = { blocked: 0, writes: 0 }; const pageErrors = [];
const open = (server, path, opts) => openPage(browser, server.origin + path, opts);
const close = async (o) => { net.blocked += o.net.blocked; net.writes += o.net.writes; pageErrors.push(...o.errors); await o.context.close(); };
const shotOpts = (tab) => ({ animations: "disabled", mask: [tab.locator(MASK)], maskColor: "#808080" });
const hide = (tab) => tab.evaluate((css) => { if (!document.getElementById("p-hide")) document.head.append(Object.assign(document.createElement("style"), { id: "p-hide", textContent: css })); }, HIDE);
const unhide = (tab) => tab.evaluate(() => { document.getElementById("p-hide")?.remove(); scrollTo(0, 0); });

// Keep the shared contrast tool frozen. Its M3 boxes are viewport-relative;
// Playwright screenshot clips are document-relative. Adapt only part 2 here.
const contrastTab = (tab) => group !== "part2" ? tab : new Proxy(tab, {
  get(target, key) {
    if (key === "screenshot") return async (opts) => {
      if (!opts?.clip) return target.screenshot(opts);
      const y = await target.evaluate(() => scrollY);
      return target.screenshot({ ...opts, fullPage: true, clip: { ...opts.clip, y: opts.clip.y + y } });
    };
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

// One capture per content block; blocks taller than 12 000 px are cut into page-clip slices.
async function blocks(tab) {
  await hide(tab);
  const list = await tab.evaluate((BLOCKS) => [...document.querySelectorAll(BLOCKS)].map((s, i) => ({ i, name: `b${String(i).padStart(2, "0")}-${[...s.classList].find((c) => /(hero|section|panel|cta)/.test(c) && !c.startsWith("reveal")) || s.tagName.toLowerCase()}` })), BLOCKS);
  for (const s of list) {
    const loc = tab.locator(BLOCKS).nth(s.i); await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox();
    if (!box || box.height < 1) continue;
    if (box.height <= 12000) { s.pngs = [await loc.screenshot(shotOpts(tab))]; continue; }
    const top = await loc.evaluate((e) => e.getBoundingClientRect().top + scrollY);
    s.pngs = [];
    for (let y = 0; y < box.height; y += 6000) s.pngs.push(await tab.screenshot({ fullPage: true, clip: { x: box.x, y: top + y, width: box.width, height: Math.min(6000, box.height - y) }, ...shotOpts(tab) }));
  }
  await unhide(tab);
  return list;
}

// Footer capture on whole pixel rows: its box starts at a fractional y, and the partial first row shows the page
// background above it (Dark in the LOT 5 build, --bg now), which is not a chrome change.
async function footerShot(tab, referenceY = null) {
  // The border correction moves the Audit footer by exactly 4px versus LOT 5.
  // Chromium rasterizes one rounded logo-edge pixel differently at these two
  // document origins. Compare chrome at the same origin; no pixel tolerance added.
  if (referenceY !== null) {
    const top = await tab.locator("footer").first().evaluate((e) => e.getBoundingClientRect().top + scrollY);
    const delta = referenceY - top;
    const style = await tab.addStyleTag({ content: `footer:not(main footer) { position: relative; top: ${delta}px; }` });
    await style.evaluate((e) => e.id = "p-footer-align");
  }
  const loc = tab.locator("footer").first(); await loc.scrollIntoViewIfNeeded(); await hide(tab);
  const top = await loc.evaluate((e) => e.getBoundingClientRect().top + scrollY); const box = await loc.boundingBox();
  const y = Math.ceil(top) + 1; const png = await tab.screenshot({ fullPage: true, clip: { x: box.x, y, width: box.width, height: Math.floor(top + box.height) - y - 1 }, ...shotOpts(tab) });
  await tab.evaluate(() => document.getElementById("p-footer-align")?.remove());
  await unhide(tab); return png;
}

// Intentional Dark exceptions of part 2: computed styles (buttons excepted: the LOT 2 base styles them on every page)
// and pixels, inset from the rounded corners (the page background shows there). The Hero is captured with its
// buttons masked; the media are captured unmasked (poster and photos are static).
async function exceptionShots(tab, kind) {
  const out = {};
  // The Reels caption belongs to the Light section, not to the preserved phone media.
  // Inset the Hero by 1px so a fractional last row cannot include the following section.
  const targets = kind === "audit" ? [[".audit-video-media", 28]] : [[".sm-hero", 1], [".sm-photo", 24], [".sm-reel-phone", 28]];
  await hide(tab);
  for (const [sel, inset] of targets) {
    const n = await tab.locator(sel).count();
    for (let i = 0; i < n; i += 1) {
      const loc = tab.locator(sel).nth(i); if (!(await loc.isVisible())) continue;
      await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox(); if (!box || box.width < 2 * inset + 8) continue;
      await tab.evaluate(([s, k]) => document.querySelectorAll(s)[k].setAttribute("data-p-ex", ""), [sel, i]);
      const fp = await fingerprint(tab, "[data-p-ex]");
      await tab.evaluate(() => document.querySelector("[data-p-ex]")?.removeAttribute("data-p-ex"));
      // screenshot.clip is in document coordinates, boundingBox is in viewport coordinates.
      const scrollY = await tab.evaluate(() => window.scrollY);
      const clip = { x: box.x + inset, y: box.y + scrollY + inset, width: box.width - 2 * inset, height: Math.min(box.height - 2 * inset, 3000) };
      if (kind === "audit") {
        // object-fit:contain leaves transparent side bands showing the adapted card.
        // Compare the entire fitted poster and its play control, excluding only a 1px edge.
        const fitted = await loc.locator("img.hover-preview-artwork").evaluate((img) => {
          const r = img.getBoundingClientRect(); const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
          const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
          return { x: r.x + (r.width - w) / 2 + 1, y: r.y + scrollY + (r.height - h) / 2 + 1, width: w - 2, height: h - 2 };
        });
        Object.assign(clip, fitted);
      }
      // The LOT 2 buttons are excepted, including their shadows outside the button box.
      if (sel === ".sm-hero") await tab.addStyleTag({ content: ".sm-hero .btn { visibility: hidden !important; }", }).then((s) => s.evaluate((e) => e.id = "p-hide-hero-buttons"));
      // Audit is at rest: compare its real poster/artwork, not a grey mask over the whole media.
      const png = await tab.screenshot({ clip, fullPage: true, animations: "disabled", ...(kind === "audit" ? {} : { mask: [tab.locator(MASK)], maskColor: "#808080" }) });
      if (group === "part2") await capture({ file: `${await tab.evaluate(() => document.documentElement.dataset.theme)}-${kind}-${tab.viewportSize().width}-exception-${sel.slice(1)}-${i}.png`, route: kind === "audit" ? "/audit-site-web/" : "/services/gestion-reseaux-sociaux/", w: tab.viewportSize().width, theme: await tab.evaluate(() => document.documentElement.dataset.theme), state: "exception", name: `Média préservé : ${sel} (${i + 1})`, png });
      await tab.evaluate(() => document.getElementById("p-hide-hero-buttons")?.remove());
      out[`${sel}#${i}`] = { fp, png };
    }
  }
  await unhide(tab);
  return out;
}

// Page facts compared between Light and Dark: text, links, media, block heights, anchors, overflow.
const facts = (tab) => tab.evaluate((BLOCKS) => ({
  blocks: [...document.querySelectorAll(BLOCKS)].map((s) => ({ cls: [...s.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").join(".") || s.tagName, h: Math.round(s.getBoundingClientRect().height * 10) / 10 })),
  text: (document.querySelector("main")?.innerText || "").replace(/\s+/g, " ").trim(),
  links: [...document.querySelectorAll("main a")].map((a) => `${a.getAttribute("href")}|${a.getAttribute("target") || ""}|${a.getAttribute("rel") || ""}`),
  media: [...document.querySelectorAll("main img, main video, main source")].map((m) => `${m.tagName}:${m.getAttribute("src") || ""}:${m.getAttribute("poster") || ""}:${m.getAttribute("alt") ?? ""}`),
  aria: [...document.querySelectorAll("main [aria-label], main [aria-current], main [role], main [tabindex], main [id]")].map((e) => `${e.tagName}#${e.id}|${e.getAttribute("aria-label") || ""}|${e.getAttribute("aria-current") || ""}|${e.getAttribute("role") || ""}|${e.getAttribute("tabindex") || ""}`),
  anchors: [...document.querySelectorAll("main [id]")].map((e) => `${e.id}:${getComputedStyle(e).scrollMarginTop}`),
  mainH: Math.round(document.querySelector("main").getBoundingClientRect().height),
  readW: (() => { const r = document.querySelector(".blog-reading"); return r ? Math.round(r.getBoundingClientRect().width) : null; })(),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}), BLOCKS);

// Surfaces (P3), glass (P4), buttons, links and targets (P6) in main, the intentional exceptions left out.
const scan = (tab) => tab.evaluate(({ ACCENT_FILLS, EXCEPTIONS, LINK }) => {
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lum = (c) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  const accent = (c) => ACCENT_FILLS.some(([r, g, b]) => c.r === r && c.g === g && c.b === b);
  const name = (e) => `${e.tagName.toLowerCase()}.${[...e.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").slice(0, 2).join(".")}`;
  const visible = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== "none" && cs.visibility === "visible" && r.width >= 4 && r.height >= 4; };
  const dark = []; const glass = []; const btn = []; const small = []; const links = []; const light = [];
  const main = document.querySelector("main");
  for (const e of [main, ...main.querySelectorAll("*")]) {
    if (!visible(e) || e.closest(EXCEPTIONS) || e.closest(".sm-request, .estimator-section")) continue;
    const cs = getComputedStyle(e);
    for (const pseudo of [null, "::before", "::after"]) {
      const ps = pseudo ? getComputedStyle(e, pseudo) : cs;
      if (pseudo && (ps.content === "none" || ps.content === "normal" || parseFloat(ps.opacity) === 0 || ps.display === "none")) continue;
      const bg = parse(ps.backgroundColor);
      const stops = [...ps.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));
      const d = [bg, ...stops].find((c) => c && c.a >= 0.3 && lum(c) < 0.45 && !accent(c));
      if (d) dark.push(`${name(e)}${pseudo || ""} rgba(${d.r},${d.g},${d.b},${d.a})`);
    }
    if (cs.backdropFilter && cs.backdropFilter !== "none") glass.push(`${name(e)} ${cs.backdropFilter}`);
    if (!e.closest(".btn") && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      const c = parse(cs.color), bg = parse(cs.backgroundColor);
      // Only accept the Audit glyph when its actual solid accent background provides >= 4.5:1.
      const L = (v) => { const f = (x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126*f(v.r)+.7152*f(v.g)+.0722*f(v.b); };
      const onAccent = e.matches(".audit-trust-points li > span") && c && bg && bg.a === 1 && accent(bg) && (Math.max(L(c),L(bg))+.05)/(Math.min(L(c),L(bg))+.05) >= 4.5;
      if (c && lum(c) > 0.7 && !onAccent) light.push(`${name(e)} « ${e.textContent.trim().slice(0, 30)} » ${cs.color}`);
    }
  }
  const isPrimary = (e) => /75, 79, 232|91, 94, 242/.test(getComputedStyle(e).backgroundColor);
  for (const zone of main.querySelectorAll(".case-actions, .case-cta-panel, .blog-related, .case-panel, .sm-plan, .sm-reels-offer, .audit-landing-actions, .sm-hero-actions")) {
    const p = [...zone.querySelectorAll("a, button")].filter((e) => visible(e) && isPrimary(e));
    if (p.length > 1) btn.push(`${name(zone)}: ${p.length} primary buttons`);
  }
  for (const a of main.querySelectorAll(".case-section .case-panel > a:not(.btn), .case-section p > a:not(.btn), .blog-reading a:not(.btn), .blog-breadcrumbs a, .blog-entry a, .legal-grid a, .sm-section:not(.sm-request) a:not(.btn), .audit-secondary-link a, .audit-breadcrumb a")) {
    if (!visible(a)) continue; const cs = getComputedStyle(a); const ink = a.closest(".blog-entry h3");
    if (!ink && cs.color !== LINK) links.push(`${name(a)} « ${a.textContent.trim().slice(0, 30)} » ${cs.color}`);
    if (!ink && !cs.textDecorationLine.includes("underline")) links.push(`${name(a)} « ${a.textContent.trim().slice(0, 30)} » not underlined`);
  }
  if (innerWidth <= 400) for (const e of main.querySelectorAll("a.btn, button.btn, .back-button")) {
    if (!visible(e)) continue; const r = e.getBoundingClientRect();
    if (r.height < 44) (e.matches(".btn") ? btn : small).push(`${name(e)} « ${e.textContent.trim().slice(0, 30)} » ${Math.round(r.width)}×${Math.round(r.height)} px`);
  }
  return { dark: [...new Set(dark)], glass: [...new Set(glass)], btn, small, links: [...new Set(links)], light: [...new Set(light)] };
}, { ACCENT_FILLS, EXCEPTIONS, LINK });

const p1 = []; let p1n = 0; const p2 = []; const p3 = []; const p4 = []; const p5 = []; const p6 = []; const p6info = []; const p7 = []; const p8 = []; const p9 = []; const p10 = []; const p11 = [];
let measured = 0; let focusStops = 0; let exCount = 0; const p7info = new Set(); const p8info = [];
const list = (a, n = 10) => [...new Set(a)].slice(0, n).join(" | ");

try {
  if (group === "isolation") {
    // ---------- P11: the routes outside part 1 (homepage FR/EN, Social Media, Audit) identical to the LOT 5 build ----------
    for (const route of ISOLATION) for (const [w, h] of WIDTHS) {
      const cell = `${route}@${w}`; const got = {};
      for (const [server, k] of [[R, "ref"], [P, "cur"]]) {
        const o = await open(server, route, { width: w, height: h, seed: "light" });
        got[k] = { fp: await fingerprint(o.tab, "header, main, footer"), shots: await sectionShots(o.tab) };
        await close(o);
      }
      const d = diffFingerprints(got.ref.fp, got.cur.fp); p1n += Object.keys(got.cur.fp).length;
      if (d.length) p11.push(`${cell}: ${d.length} style diff(s) — ${d.slice(0, 3).map((x) => `${x.ctx} ${x.prop} ${String(x.a).slice(0, 40)}→${String(x.b).slice(0, 40)}`).join("; ")}`);
      for (const s of got.cur.shots) {
        const r = got.ref.shots.find((x) => x.name === s.name);
        const px = r?.png && s.png ? await pixelDiff(helper, r.png, s.png) : { pixels: -1, size: "missing" };
        if (px.pixels !== 0) p11.push(`${cell} ${s.name}: ${px.pixels} px differ (${px.size})`);
      }
      console.log(`  … ${cell} done (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
  } else {
    for (const [route, kind] of ROUTESET) for (const [w, h] of WIDTHS) {
      const cell = `${route}@${w}`;
      // P1: header and footer identical to the LOT 5 build (styles + pixels).
      const ref = await open(R, route, { width: w, height: h, seed: "light" });
      const refFp = await fingerprint(ref.tab, CHROME_ROOTS);
      const refFoot = await footerShot(ref.tab);
      const refFooterY = group === "part2" ? await ref.tab.locator("footer").first().evaluate((e) => e.getBoundingClientRect().top + scrollY) : null;
      await close(ref);
      const data = {};
      for (const seed of ["dark", "light"]) {
        const o = await open(P, route, { width: w, height: h, seed });
        const tab = o.tab; const L = seed === "light";
        const theme = await tab.evaluate(() => document.documentElement.getAttribute("data-theme"));
        if (theme !== seed) envError(`${cell}: data-theme=${theme} with seed ${seed}`);
        const chromeFp = L ? await fingerprint(tab, CHROME_ROOTS) : null;
        data[seed] = { facts: await facts(tab), media: kind === "projet" ? await fingerprint(tab, ".case-media") : null };
        if (kind === "audit" || kind === "social") data[seed].ex = await exceptionShots(tab, kind);
        if (kind === "projet") { await tab.locator(".case-media").first().scrollIntoViewIfNeeded(); await hide(tab); const m = tab.locator(".case-media video, .case-media img").first(); const mb = await m.boundingBox(); data[seed].mediaPng = await tab.screenshot({ clip: { x: mb.x + 36, y: mb.y + 36, width: mb.width - 72, height: mb.height - 72 }, animations: "disabled" }); await unhide(tab); }
        const shots = await blocks(tab);
        for (const s of shots) for (const [k, png] of (s.pngs || []).entries()) await capture({ file: `${seed}-${route.replace(/\//g, "_").replace(/^_|_$/g, "")}-${w}-${s.name}${s.pngs.length > 1 ? `-${k + 1}` : ""}.png`, route, w, theme: seed, state: "repos", name: `${s.name}${s.pngs.length > 1 ? ` (${k + 1}/${s.pngs.length})` : ""}`, png });
        if (L) {
          const fp = chromeFp; p1n += Object.keys(fp).length;
          const d = diffFingerprints(refFp, fp);
          if (d.length) p1.push(`${cell}: ${d.length} style diff(s) in the chrome — ${d.slice(0, 3).map((x) => `${x.ctx} ${x.prop}`).join("; ")}`);
          const foot = await footerShot(tab, refFooterY); const px = await pixelDiff(helper, refFoot, foot);
          if (px.pixels !== 0) {
            p1.push(`${cell} footer: ${px.pixels} px differ from the LOT 5 build`);
            await writeFile(join(out, `footer-${kind}-${w}-ref.png`), refFoot); await writeFile(join(out, `footer-${kind}-${w}-cur.png`), foot);
            const details = await helper.evaluate(async ([a,b]) => {
              const decode = async (x) => {const i=new Image();i.src='data:image/png;base64,'+x;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return {w:c.width,h:c.height,d:g.getImageData(0,0,c.width,c.height).data};};
              const A=await decode(a),B=await decode(b),locations=[];if(A.w!==B.w||A.h!==B.h)return {dimensions:[A.w,A.h,B.w,B.h]};
              for(let k=0;k<A.d.length;k+=4)if(Math.max(...[0,1,2].map(j=>Math.abs(A.d[k+j]-B.d[k+j])))>24&&locations.length<20)locations.push({x:k/4%A.w,y:Math.floor(k/4/A.w),a:[...A.d.slice(k,k+3)],b:[...B.d.slice(k,k+3)]});return locations;
            }, [refFoot.toString('base64'),foot.toString('base64')]);
            await writeFile(join(out, `footer-${kind}-${w}-diff.json`), JSON.stringify(details,null,2));
          }
          // P2: contrast, at rest.
          const items = await tab.evaluate(measureInPage, { route, roots: "main, main + .audit-footer-reminder", exclude: ".hero--glass, .sm-hero", chrome: LOT3_CHROME });
          await pixelArbitrate(contrastTab(tab), helper, items, { hideOverlays: true }); measured += items.length;
          if (group === "part2") contrastEvidence.push({ cell, state: "repos", items });
          p2.push(...items.filter((i) => i.verdict === "confirmed" || i.verdict === "undetermined").map((i) => `${cell} ${i.verdict} ${i.where} "${i.text}" ${i.ratio}${i.px !== undefined ? `/${i.px}px` : ""}`));
          // P3, P4, P6.
          const r = await scan(tab);
          p3.push(...r.dark.map((x) => `${cell} ${x}`), ...r.light.map((x) => `${cell} light text ${x}`)); p4.push(...r.glass.map((x) => `${cell} ${x}`));
          p6.push(...r.btn.map((x) => `${cell} ${x}`), ...r.links.map((x) => `${cell} ${x}`)); p6info.push(...r.small.map((x) => `${cell} ${x}`));
          // P7: every focusable element of main reached with Tab, with the focus ring.
          if (w === 1440) {
            const total = await tab.evaluate(() => { const l = [...document.querySelectorAll("main a, main button, main summary, main [tabindex]:not([tabindex='-1'])")].filter((e) => e.getBoundingClientRect().height > 0); l.forEach((e, i) => e.setAttribute("data-p-focus", i)); return l.length; });
            await tab.locator("[data-p-focus='0']").focus();
            const seen = new Set(); const noRing = []; const skipped = new Set();
            for (let i = 0; i < total + 10; i += 1) {
              const f = await tab.evaluate((RINGSRC) => { const e = document.activeElement; if (!e || !e.closest("main")) return null; if (!e.hasAttribute("data-p-focus")) return { skip: e.tagName }; const cs = getComputedStyle(e); const card = e.matches(".sm-faq-item > summary") ? getComputedStyle(e.parentElement) : null; return { key: e.getAttribute("data-p-focus"), label: (e.textContent || "").trim().slice(0, 30), ring: new RegExp(RINGSRC).test(cs.boxShadow) || (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) || (card && new RegExp(RINGSRC).test(card.boxShadow)) }; }, RING.source);
              if (!f) break; if (f.skip) { skipped.add(f.skip); await tab.keyboard.press("Tab"); continue; } seen.add(f.key); if (!f.ring) noRing.push(f.label || f.key);
              await tab.keyboard.press("Tab");
            }
            focusStops += seen.size; if (skipped.size) p7info.add(`${cell}: ${[...skipped].join(", ")} (native controls)`);
            if (seen.size < total) p7.push(`${cell}: ${seen.size}/${total} focusable elements reached with Tab`);
            if (noRing.length) p7.push(`${cell}: no visible focus on ${[...new Set(noRing)].slice(0, 5).join(", ")}`);
            await tab.evaluate(() => document.querySelectorAll("[data-p-focus]").forEach((e) => e.removeAttribute("data-p-focus")));
          }
          // P10: hover without transform nor transition (reduced motion, harness freeze lifted for the probe).
          await tab.evaluate((on) => { for (const s of document.querySelectorAll("style")) if (s.textContent.startsWith("*, *::before, *::after { animation: none")) s.disabled = on; }, true);
          for (const sel of [".back-button", ".case-stack span", ".legal-grid article", ".case-panel a:not(.btn)", ".blog-entry h3 a", "main .btn-secondary", ".sm-plan", ".sm-faq-item", ".sm-benefit", ".audit-ecosystem-card", ".audit-info-card", ".audit-trust-points li"]) {
            const loc = tab.locator(sel).first(); if (!(await loc.count()) || !(await loc.isVisible())) continue;
            await loc.scrollIntoViewIfNeeded(); await loc.hover(); await tab.waitForTimeout(60);
            const p = await loc.evaluate((e) => { const cs = getComputedStyle(e); return { tr: cs.transform, td: cs.transitionDuration }; });
            if (p.tr !== "none" || p.td.split(",").some((v) => parseFloat(v) > 0.001)) p10.push(`${cell} ${sel}: transform ${p.tr}, transition ${p.td}`);
          }
          await tab.evaluate(() => { for (const s of document.querySelectorAll("style")) s.disabled = false; });
          await tab.mouse.move(0, 0);
        }
        // Social Media: first FAQ item opened with the keyboard, both themes (P7 / P2 / capture).
        if (kind === "social" && (w === 1440 || group === "part2")) {
          const sum = tab.locator(".sm-faq-item summary").first(); await sum.scrollIntoViewIfNeeded(); await sum.focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(500);
          const st = await tab.evaluate((RINGSRC) => { const d = document.querySelector(".sm-faq-item"); const card = getComputedStyle(d); const s = getComputedStyle(d.querySelector("summary")); return { open: d.open, ring: new RegExp(RINGSRC).test(s.boxShadow) || new RegExp(RINGSRC).test(card.boxShadow) || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2), prism: /41, 181, 218/.test(card.backgroundImage) }; }, RING.source);
          if (L) {
            if (!st.open) p7.push(`${cell}: FAQ item not opened with Enter`); if (!st.ring) p7.push(`${cell}: FAQ summary without visible focus`); if (!st.prism) p6.push(`${cell}: open FAQ item without the prismatic edge`);
            const items = await tab.evaluate(measureInPage, { route, roots: ".sm-faq-item[open]", chrome: LOT3_CHROME }); await pixelArbitrate(contrastTab(tab), helper, items, { hideOverlays: true }); measured += items.length;
            if (group === "part2") contrastEvidence.push({ cell, state: "faq-ouverte-stabilisee-500ms", items });
            p2.push(...items.filter((i) => i.verdict === "confirmed" || i.verdict === "undetermined").map((i) => `${cell} FAQ ouverte ${i.where} "${i.text}" ${i.ratio}`));
          }
          await hide(tab); await capture({ file: `${seed}-services_gestion-reseaux-sociaux-${w}-etat-faq-ouverte.png`, route, w, theme: seed, state: "faq", name: "Première question de la FAQ ouverte au clavier", png: await tab.locator(".sm-faq-item").first().screenshot(shotOpts(tab)) }); await unhide(tab);
        }
        // State captures, both themes, 1440 px: focus on the back button (or first link), hover on a running-text link.
        if ((w === 1440 || group === "part2") && ["/services/creation-site-web/", "/projects/microassist/", "/blog/5-taches-automatiser-chatbot-ia-pme/", "/mentions-legales/", "/audit-site-web/", "/services/gestion-reseaux-sociaux/"].includes(route)) {
          const slug = route.replace(/\//g, "_").replace(/^_|_$/g, "");
          const target = tab.locator("main .back-button, main .blog-breadcrumbs a, main .audit-breadcrumb a").first();
          await target.focus(); await hide(tab);
          await capture({ file: `${seed}-${slug}-${w}-etat-focus.png`, route, w, theme: seed, state: "focus", name: "Focus clavier (bouton Retour ou fil d'Ariane)", png: await tab.screenshot(shotOpts(tab)) });
          const link = tab.locator("main .case-panel a:not(.btn), main .blog-reading p a, main .legal-grid a, main .audit-secondary-link a, main .sm-section:not(.sm-request) a:not(.btn)").first();
          if (await link.count()) { await tab.evaluate(() => document.activeElement?.blur()); await link.scrollIntoViewIfNeeded(); await link.hover(); await tab.waitForTimeout(60); const panel = link.locator("xpath=ancestor::*[self::article or self::section or self::p][1]"); await capture({ file: `${seed}-${slug}-${w}-etat-survol-lien.png`, route, w, theme: seed, state: "survol", name: "Lien de texte au survol", png: await panel.screenshot(shotOpts(tab)) }); await tab.mouse.move(0, 0); }
          await unhide(tab);
        }
        await close(o);
      }
      // P5: project media identical between Light and Dark, except the frame (border colour, drop shadow).
      if (kind === "projet") {
        const d = diffFingerprints(data.dark.media, data.light.media).filter((x) => !(x.k.split(">").length === Math.min(...Object.keys(data.light.media).map((k) => k.split(">").length)) && !x.k.includes("::") && /^(border-.*-color|box-shadow)$/.test(x.prop)));
        if (d.length) p5.push(`${cell}: ${d.length} media style diff(s) — ${d.slice(0, 3).map((x) => `${x.k.split(">").pop()} ${x.prop}`).join("; ")}`);
        const px = await pixelDiff(helper, data.dark.mediaPng, data.light.mediaPng);
        if (px.pixels !== 0) p5.push(`${cell}: media ${px.pixels} px differ between Light and Dark (${px.size})`);
      }
      if (data.dark.ex) for (const [name, d] of Object.entries(data.dark.ex)) {
        const l = data.light.ex[name]; if (!l) { p5.push(`${cell} ${name}: missing in Light`); continue; }
        const diff = diffFingerprints(d.fp, l.fp).filter((x) => !/\bbtn\b/.test(x.ctx));
        if (diff.length) p5.push(`${cell} ${name}: ${diff.length} style diff(s) — ${diff.slice(0, 3).map((x) => `${x.ctx} ${x.prop} ${String(x.a).slice(0, 30)}→${String(x.b).slice(0, 30)}`).join("; ")}`);
        const px = await pixelDiff(helper, d.png, l.png);
        if (px.pixels !== 0) p5.push(`${cell} ${name}: ${px.pixels} px differ between Light and Dark (${px.size})`);
        exCount += 1;
      }
      // P8, P9.
      const [A, B] = [data.dark.facts, data.light.facts];
      for (const k of ["text", "links", "media", "aria", "anchors"]) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) p8.push(`${cell}: ${k} differ between Light and Dark`);
      A.blocks.forEach((s, i) => { const b = B.blocks[i]; if (!b || b.cls !== s.cls) p9.push(`${cell} block order differs at ${i}`); else if (Math.abs(b.h - s.h) > 2) p9.push(`${cell} ${s.cls} ${s.h} → ${b.h} px`); });
      if (Math.abs(A.mainH - B.mainH) > 2) p9.push(`${cell} main ${A.mainH} → ${B.mainH} px`);
      if (A.readW !== B.readW) p9.push(`${cell} reading width ${A.readW} → ${B.readW} px`);
      if (B.overflow > 0) p9.push(`${cell} horizontal overflow ${B.overflow} px`);
      if (group === "part2") layoutEvidence.push({ cell, dark: { blocks: A.blocks, mainH: A.mainH }, light: { blocks: B.blocks, mainH: B.mainH } });
      console.log(`  … ${cell} done (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    // P8: the #cookies anchor reached, below the header, in both themes.
    if (group === "pages") for (const seed of ["dark", "light"]) {
      const o = await open(P, "/politique-de-confidentialite/#cookies", { width: 1440, height: 900, seed, scroll: false });
      await o.tab.evaluate(() => document.getElementById("cookies")?.scrollIntoView()); await o.tab.waitForTimeout(150);
      const a = await o.tab.evaluate(() => { const c = document.getElementById("cookies"); const hd = document.querySelector(".navbar") || document.querySelector("header"); const h2 = c?.querySelector("h2"); return c ? { top: Math.round(c.getBoundingClientRect().top), h2: Math.round(h2?.getBoundingClientRect().top ?? 0), smt: getComputedStyle(c).scrollMarginTop, header: Math.round(hd?.getBoundingClientRect().bottom ?? 0) } : null; });
      await capture({ file: `${seed}-politique-de-confidentialite-1440-etat-ancre-cookies.png`, route: "/politique-de-confidentialite/", w: 1440, theme: seed, state: "ancre", name: "Arrivée sur #cookies (vue de l'écran)", png: await o.tab.screenshot({ animations: "disabled" }) });
      if (!a) p8.push(`#cookies missing (${seed})`); else if (a.top < a.header - 1) p8info.push(`${seed}: #cookies top ${a.top} px, heading ${a.h2} px, header bottom ${a.header} px (scroll-margin-top ${a.smt})`);
      data8[seed] = a; await close(o);
    }
    if (group === "pages" && JSON.stringify(data8.dark) !== JSON.stringify(data8.light)) p8.push(`#cookies position differs: ${JSON.stringify(data8)}`);
    // P9: no horizontal overflow at 320 px.
    for (const [route] of ROUTESET) { const o = await open(P, route, { width: 320, height: 700, seed: "light", scroll: false }); const ov = await o.tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) p9.push(`${route}@320 horizontal overflow ${ov} px`); await close(o); }
  }
} catch (e) {
  await browser.close().catch(() => {}); await P.close().catch(() => {}); await R.close().catch(() => {});
  envError(`run interrupted: ${e.message.split("\n")[0]}`);
}

if (group === "isolation") {
  check("P11", "isolation: homepage FR/EN identical to the LOT 5 build (styles + section pixels, AuditFooterReminder included), 1440/390", !p11.length, `${p1n} element/pseudo records compared${p11.length ? `; ${list(p11)}` : ""}`);
} else {
  check("P1", `header and footer of the ${ROUTESET.length} routes identical to the LOT 5 build (styles + footer pixels), 1440/390`, !p1.length, `${p1n} element/pseudo records compared${p1.length ? `; ${list(p1)}` : ""}`);
  check("P2", `contrast of main and of the footer reminder (improved measure, pixel arbitration), ${ROUTESET.length} routes × 1440/390, plus the open FAQ: 0 confirmed or undetermined`, !p2.length, `${measured} items left to arbitrate${p2.length ? `; ${list(p2, 12)}` : ""}`);
  check("P3", "surfaces: no Dark background and no light text left in main (accent tokens and project media excepted)", !p3.length, list(p3) || "0");
  check("P4", "glass: no active backdrop-filter in main", !p4.length, list(p4) || "0");
  check("P5", group === "part2" ? "intentional Dark exceptions identical between Light and Dark (styles + pixels): audit video, Social Media Hero island (buttons excepted), photos, Reels phones" : "intentional exception: project media identical between Light and Dark (styles + pixels), only the frame adapted", !p5.length, list(p5) || (group === "part2" ? `${exCount} exception blocks compared` : "4 projects × 1440/390"));
  check("P6", "buttons and links: one indigo primary at most per zone; running-text links in --link and underlined; .btn ≥ 44 px at 390 px", !p6.length, (list(p6) || "OK") + (p6info.length ? ` — information, other targets < 44 px (sizes unchanged from Dark): ${list(p6info, 4)}` : ""));
  check("P7", "keyboard: every focusable element of main reached with Tab, with the double focus ring (1440 px)", !p7.length, `${focusStops} stops${p7.length ? `; ${list(p7)}` : ""}${p7info.size ? ` — information, also reached without the Prisme ring: ${list([...p7info], 4)}` : ""}`);
  check("P8", "content: text, links, media, aria / id attributes and scroll-margin-top identical between Light and Dark" + (group === "pages" ? "; #cookies reached below the header" : ""), !p8.length, (list(p8) || `${ROUTESET.length} routes × 1440/390${group === "pages" ? "; #cookies identical in Light and Dark" : ""}`) + (p8info.length ? ` — information, preexisting (same in Dark): ${p8info.join(" | ")}` : ""));
  check("P9", "layout: blocks in the same order within ± 2 px of Dark, same reading width, no horizontal overflow at 390 and 320 px", !p9.length, list(p9) || "OK");
  check("P10", "reduced motion: no transform nor transition on hover (back button, tags, legal cards, links, secondary buttons)", !p10.length, list(p10) || "OK");
  check("P12", "captures for the visual review (every block, Light and Dark, 1440/390, plus focus and hover states)", captures.length > 0, `${captures.length} captures in ${capDir}`);
}
check("NET", "no request outside the local servers, no write request, no page error", net.blocked === 0 && net.writes === 0 && !pageErrors.length, `${net.blocked} blocked, ${net.writes} writes, ${pageErrors.length} page errors${pageErrors.length ? `: ${pageErrors.slice(0, 2).join(" | ")}` : ""}`);
await P.close(); await R.close(); await browser.close();

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const failed = results.filter((r) => !r.ok);
const meta = captures;
await writeFile(join(out, `report-${group}.json`), JSON.stringify({ group, results, captures: meta, p6info, minutes, contrastEvidence, layoutEvidence }, null, 2));
await writeFile(join(out, `report-${group}.md`), [`# LOT DL-THEME-06 — pages intérieures Light : contrôles (${group})`, "", `Build de prévisualisation local. Durée : ${minutes} min. ${failed.length ? `${failed.length} échec(s)` : "Tous les contrôles verts"}.`, "", "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|", ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), ""].join("\n"));
if (group !== "isolation") {
  // Review board: Dark | Light side by side for every capture, grouped by route.
  const pairs = meta.filter((c) => c.theme === "light").map((c) => ({ ...c, dark: c.file.replace(/^light-/, "dark-") }));
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
  const part = group === "part2" ? "partie 2 : Audit et Social Media" : "partie 1 : services, projets, blog, pages légales";
  await writeFile(join(out, group === "part2" ? "planche-partie-2.html" : "planche.html"), `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>LOT DL-THEME-06 — ${part}, planche de revue</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;background:#eef1f7;color:#121535}h2{margin:48px 0 4px;font-size:18px}h3{margin:24px 0 6px;font-size:14px;font-weight:600}figure{margin:0}figcaption{font-size:12px;color:#555a75;margin:4px 0}.row{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.row.m{grid-template-columns:repeat(2,minmax(0,420px))}img{max-width:100%;border:1px solid #dce2ee;background:#fff}nav a{margin-right:12px}</style><h1>LOT DL-THEME-06 — ${part} (Dark | Light)</h1><p>Build de prévisualisation local, jamais publié. Mouvement réduit, horloge fixe, lissage en niveaux de gris. Les pages intérieures n'existent qu'en français. Vidéos masquées en gris par le harnais.</p><nav>${ROUTESET.map(([r]) => `<a href="#${esc(r)}">${esc(r)}</a>`).join("")}</nav>${ROUTESET.map(([r]) => `<h2 id="${esc(r)}">${esc(r)}</h2>${pairs.filter((p) => p.route === r).map((p) => `<h3>${p.w} px · ${esc(p.state)} · ${esc(p.name)}</h3><div class="row${p.w < 500 ? " m" : ""}"><figure><figcaption>Dark</figcaption><img loading="lazy" src="captures/${esc(p.dark)}" alt="Dark"></figure><figure><figcaption>Light</figcaption><img loading="lazy" src="captures/${esc(p.file)}" alt="Light"></figure></div>`).join("")}`).join("")}</html>`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${minutes} min — ${captures.length} captures`);
process.exit(failed.length ? 1 : 0);
