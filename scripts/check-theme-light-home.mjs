// LOT DL-THEME-04 — homepage FR / EN in Light, checks K1 to K12, on the LOCAL preview build (VITE_LIGHT_PREVIEW=true,
// never published). "Dark" below is the Dark theme of the same preview build (the public Dark build is checked by the
// existing Dark harness). Read-only: builds are made beforehand. Every request outside 127.0.0.1 is aborted.
// Out of scope here: estimator and contact components (LOT 5), chrome (LOT 3), Hero island (never changed).
// Exit 0 = blocking checks green, 1 = failure, 3 = environment error.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer, openPage, fingerprint, diffFingerprints, pixelDiff, pageInfo, sectionShots, MASK } from "./theme-harness.mjs";
import { measureInPage, pixelArbitrate, LOT3_CHROME } from "./theme-contrast.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const out = join(root, "theme-review.local", "light-home");
const capDir = join(out, "captures");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!existsSync(join(previewDist, "index.html"))) envError("preview build missing");
await mkdir(capDir, { recursive: true });
const t0 = Date.now();
const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };
const captures = [];

const LOT4 = [".brand-story-section", ".audit-spotlight-section", ".services-section", ".ai-transformation-section", ".projects-section", ".ai-lab-section", ".articles-section", ".method-section", ".about-section", ".trust-section", ".proof-section", ".faq-section", ".improvements-section", ".included-section"];
// Dark on purpose: product screenshots, video frames and their controls, primary buttons.
const MEDIA = ".hero--glass, video, .project-media, .audit-video-media, .ai-transformation-video-frame, .service-gallery-frame, .ai-lab-carousel, .hover-preview-play, .btn-primary";
const BANDS = [".projects-section", ".method-section", ".faq-section"];

const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const P = await startServer(previewDist, 4411).catch((e) => envError(`server: ${e.message}`));
const helper = await browser.newPage();
const net = { blocked: 0, writes: 0 }; const pageErrors = [];
const open = async (path, opts) => { const o = await openPage(browser, P.origin + path, opts); return o; };
const close = async (o) => { net.blocked += o.net.blocked; net.writes += o.net.writes; pageErrors.push(...o.errors); await o.context.close(); };
const tag = (route, w, theme) => `${theme}-${route === "/" ? "fr" : "en"}-${w}`;

const k1 = []; let k1n = 0; const k2 = []; const k3 = []; const k4 = []; const k5 = []; const k8 = []; const k9 = []; const k11 = [];
let measured = 0;
try {
  // ---------- Pass 1: Light and Dark at rest, FR / EN, 1440 / 390 ----------
  // --states-only: investigation of pass 2 alone (report not valid for validation).
  if (!process.argv.includes("--states-only")) for (const route of ["/", "/en/"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const data = {};
    for (const seed of ["dark", "light"]) {
      const o = await open(route, { width: w, height: h, seed });
      const tab = o.tab;
      const theme = await tab.evaluate(() => document.documentElement.getAttribute("data-theme"));
      if (theme !== seed) envError(`${route}@${w}: data-theme=${theme} with seed ${seed}`);
      data[seed] = { info: await pageInfo(tab), fp: await fingerprint(tab, ".hero.hero--glass") };
      await tab.evaluate(() => scrollTo(0, 0));
      data[seed].hero = await tab.locator(".hero.hero--glass").first().screenshot({ animations: "disabled", mask: [tab.locator(MASK)], maskColor: "#808080" });
      if (seed === "light") {
        // K2 at rest — improved contrast measure (LOT 3), LOT 4 elements only.
        const items = await tab.evaluate(measureInPage, { route, chrome: LOT3_CHROME });
        await pixelArbitrate(tab, helper, items);
        measured += items.length;
        k2.push(...items.filter((i) => i.owner === "LOT 4" && (i.verdict === "confirmed" || i.verdict === "undetermined")).map((i) => `${route}@${w} ${i.where} "${i.text}" ${i.ratio}${i.px !== undefined ? `/${i.px}px` : ""}`));
        // K3 surfaces, K4 glass, K5 buttons, K11 bands.
        const r = await tab.evaluate(({ LOT4, MEDIA, BANDS }) => {
          const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
          const lum = (c) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
          const dark = []; const glass = []; const btn = []; const bands = [];
          for (const sel of LOT4) for (const sec of document.querySelectorAll(`main.home-page ${sel}`)) {
            const sb = getComputedStyle(sec);
            const isBand = BANDS.some((b) => sec.matches(b));
            const hasBand = /231, 236, 245/.test(sb.backgroundImage) || /231, 236, 245/.test(sb.backgroundColor);
            if (isBand !== hasBand) bands.push(`${sel}: ${isBand ? "expected --band" : "unexpected --band"}`);
            for (const e of [sec, ...sec.querySelectorAll("*")]) {
              if (e.closest(MEDIA)) continue;
              const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility !== "visible") continue;
              const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
              const bg = parse(cs.backgroundColor);
              const stops = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));
              // Prisme accent fills (--accent #3D45C9, --btn #4B4FE8, --btn-h #5B5EF2) are tokens, not Dark surfaces.
              const accent = (c) => [[61, 69, 201], [75, 79, 232], [91, 94, 242]].some(([r, g, b]) => c.r === r && c.g === g && c.b === b);
              const darkStop = [bg, ...stops].find((c) => c && c.a >= 0.3 && lum(c) < 0.45 && !accent(c));
              if (darkStop) dark.push(`${sel} ${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 2).join(".")} rgba(${darkStop.r},${darkStop.g},${darkStop.b},${darkStop.a})`);
              if (cs.backdropFilter && cs.backdropFilter !== "none") glass.push(`${sel} ${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 2).join(".")} ${cs.backdropFilter}`);
            }
          }
          for (const card of document.querySelectorAll("main.home-page .project-card")) {
            const primaries = [...card.querySelectorAll("a, button")].filter((a) => /75, 79, 232|91, 94, 242/.test(getComputedStyle(a).backgroundColor));
            const link = card.querySelector(".project-link");
            const audit = link && /homepage_portfolio/.test(link.getAttribute("href") || "");
            const isPrimary = link && /75, 79, 232/.test(getComputedStyle(link).backgroundColor);
            if (primaries.length > 1) btn.push(`${card.querySelector("h3")?.textContent}: ${primaries.length} primary buttons`);
            if (link && audit !== isPrimary) btn.push(`${card.querySelector("h3")?.textContent}: « ${link.textContent.trim()} » ${isPrimary ? "primary" : "secondary"}, expected ${audit ? "primary" : "secondary"}`);
            if (innerWidth <= 400) for (const a of card.querySelectorAll(".project-link, .btn")) { const h = a.getBoundingClientRect().height; if (h < 44) btn.push(`« ${a.textContent.trim()} » ${Math.round(h)} px high`); }
          }
          return { dark: [...new Set(dark)], glass: [...new Set(glass)], btn, bands };
        }, { LOT4, MEDIA, BANDS });
        k3.push(...r.dark.map((x) => `${route}@${w} ${x}`)); k4.push(...r.glass.map((x) => `${route}@${w} ${x}`)); k5.push(...r.btn.map((x) => `${route}@${w} ${x}`)); k11.push(...r.bands.map((x) => `${route}@${w} ${x}`));
      }
      // K12 captures, every section, both themes.
      // The mobile sticky CTA (LOT 3 chrome) would cover the section being captured: hidden for the captures only.
      await tab.addStyleTag({ content: ".mobile-sticky-cta { visibility: hidden !important; }" });
      for (const s of await sectionShots(tab)) if (s.png) { const f = `${tag(route, w, seed)}-${s.name}.png`; await writeFile(join(capDir, f), s.png); captures.push({ file: f, route, w, seed, name: s.name }); }
      await close(o);
    }
    // K1 Hero identical (styles + pixels).
    const d = diffFingerprints(data.dark.fp, data.light.fp); const px = await pixelDiff(helper, data.dark.hero, data.light.hero); k1n += Object.keys(data.dark.fp).length;
    if (d.length || px.pixels !== 0) k1.push(`${route}@${w}: ${d.length} style diff(s) ${d.slice(0, 2).map((x) => `${x.ctx} ${x.prop} ${x.a}→${x.b}`).join("; ")}, ${px.pixels} px`);
    // K8 layout (section heights ± 2 px, overflow) and K9 content.
    const [A, B] = [data.dark.info, data.light.info];
    A.sections.forEach((s, i) => { const b = B.sections[i]; if (!b || b.cls !== s.cls) k8.push(`${route}@${w} section order differs at ${i}`); else if (Math.abs(b.h - s.h) > 2) k8.push(`${route}@${w} ${s.cls} ${s.h} → ${b.h} px`); });
    if (B.overflow > 0) k8.push(`${route}@${w} horizontal overflow ${B.overflow} px`);
    for (const k of ["text", "links", "media"]) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) k9.push(`${route}@${w} ${k} differ`);
  }

  // 320 px: no horizontal overflow.
  for (const route of ["/", "/en/"]) { const o = await open(route, { width: 320, height: 700, seed: "light" }); const ov = await o.tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) k8.push(`${route}@320 horizontal overflow ${ov} px`); await close(o); }

  check("K1", "Hero Glass Cubes identical in Light and Dark (computed styles of the island and descendants + pixels), FR/EN × 1440/390", !k1.length, `${k1n} element/pseudo records compared${k1.length ? `; ${k1.join(" | ")}` : ""}`);

  // ---------- Pass 2: states (Light), FR / EN 1440, FR 390 ----------
  const k6 = []; const k7 = []; const k10 = [];
  for (const [route, w, h] of [["/", 1440, 900], ["/en/", 1440, 900], ["/", 390, 844]]) {
    const o = await open(route, { width: w, height: h, seed: "light", scroll: true });
    const tab = o.tab; const id = tag(route, w, "light");
    let step = ""; const at = (x) => { step = `${route}@${w} ${x}`; };
    try {
    const probe = (sel) => tab.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); const a = getComputedStyle(e, "::after"); return { bg: cs.backgroundImage + " " + cs.backgroundColor, sh: cs.boxShadow, tr: cs.transform, tn: cs.transitionDuration, after: `${a.content}|${a.opacity}|${a.backgroundImage.slice(0, 40)}`, open: e.hasAttribute("open") }; }, sel);
    const stateShot = async (sel, name, note) => { const loc = tab.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); await tab.evaluate(() => { const s = document.getElementById("k12-hide") || Object.assign(document.createElement("style"), { id: "k12-hide", textContent: ".navbar-frame, .scroll-progress, .mobile-sticky-cta, .consent-banner { visibility: hidden !important; }" }); document.head.append(s); }); const f = `${id}-state-${name}.png`; await loc.screenshot({ path: join(capDir, f), animations: "disabled", mask: [tab.locator(MASK)], maskColor: "#808080" }); captures.push({ file: f, route, w, seed: "light", name: `state-${name}`, note }); };
    const contrastIn = async (rootsSel, state) => { const items = await tab.evaluate(measureInPage, { route, roots: rootsSel, chrome: LOT3_CHROME }); await pixelArbitrate(tab, helper, items, { hideOverlays: true }); measured += items.length; k2.push(...items.filter((i) => i.owner === "LOT 4" && (i.verdict === "confirmed" || i.verdict === "undetermined")).map((i) => `${route}@${w} ${state} ${i.where} "${i.text}" ${i.ratio}`)); };
    at("project hover");
    const card = ".projects-section .project-card:nth-child(2)";
    await tab.locator(card).scrollIntoViewIfNeeded(); await tab.locator(card).hover(); await tab.waitForTimeout(120);
    const ph = await probe(card);
    if (/9, 5, 18/.test(ph.bg) || /91, 44, 230|140, 92, 255/.test(ph.sh)) k10.push(`${route}@${w} project card hover still G2: ${ph.bg.slice(0, 80)}`);
    if (!/41, 181, 218/.test(ph.bg)) k6.push(`${route}@${w} project card hover without the prismatic edge`);
    if (ph.tr !== "none") k7.push(`${route}@${w} project card lifted on hover with reduced motion (${ph.tr})`);
    await contrastIn(card, "hover");
    if (w === 1440) await stateShot(card, "project-hover", "Carte projet au survol");
    at("accordion");
    const acc = ".services-section .service-accordion-card";
    await tab.locator(`${acc} summary`).first().focus({ timeout: 8000 }); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
    const pa = await probe(acc);
    if (!pa.open) k6.push(`${route}@${w} accordion not opened with Enter`);
    if (!/41, 181, 218/.test(pa.bg)) k6.push(`${route}@${w} open accordion without the prismatic edge`);
    if (/9, 5, 18/.test(pa.bg) || /^"/.test(pa.after)) k10.push(`${route}@${w} accordion open still G2 (${pa.after})`);
    const ringA = await tab.evaluate(() => getComputedStyle(document.activeElement.closest("details")).boxShadow); // ring drawn on the card, the summary is clipped
    if (!/61, 69, 201/.test(ringA)) k6.push(`${route}@${w} accordion summary focus without the double ring (${ringA.slice(0, 60)})`);
    await contrastIn(acc, "accordion open");
    await stateShot(acc, "accordion-open-focus", "Accordéon Services ouvert au clavier, focus visible");
    at("faq");
    const faq = ".faq-section .faq-item";
    await tab.locator(`${faq} summary`).first().focus({ timeout: 8000 }); await tab.keyboard.press("Enter"); await tab.waitForTimeout(450);
    const pf = await probe(faq);
    if (!pf.open) k6.push(`${route}@${w} FAQ not opened with Enter`);
    if (!/41, 181, 218/.test(pf.bg)) k6.push(`${route}@${w} open FAQ without the prismatic edge`);
    const ringF = await tab.evaluate(() => getComputedStyle(document.activeElement.closest("details")).boxShadow);
    if (!/61, 69, 201/.test(ringF)) k6.push(`${route}@${w} FAQ summary focus without the double ring`);
    await contrastIn(".faq-section", "FAQ open");
    await stateShot(faq, "faq-open-focus", "FAQ ouverte au clavier, focus visible");
    at("project focus");
    await tab.locator(`${card} :is(.project-link, .project-detail-button)`).last().focus({ timeout: 8000 }); // EN cards have no « View project » link await tab.waitForTimeout(80);
    const pk = await probe(card); const ringK = await tab.evaluate(() => getComputedStyle(document.activeElement).boxShadow);
    if (/9, 5, 18/.test(pk.bg)) k10.push(`${route}@${w} project card focus still G2`);
    if (!/61, 69, 201/.test(ringK)) k6.push(`${route}@${w} project card action focus without the double ring`);
    if (w === 1440) await stateShot(card, "project-focus", "Carte projet, focus clavier sur son action");
    at("carousel");
    const before = await tab.evaluate(() => document.querySelector(".ai-lab-carousel [aria-current='true'], .ai-lab-carousel .is-active")?.outerHTML || document.querySelector(".ai-lab-carousel-slides")?.style.transform || "");
    const arrow = tab.locator(".ai-lab-carousel-arrow").nth(1);
    if (await arrow.count()) { await arrow.scrollIntoViewIfNeeded(); await arrow.click(); await tab.waitForTimeout(250); const after = await tab.evaluate(() => document.querySelector(".ai-lab-carousel [aria-current='true'], .ai-lab-carousel .is-active")?.outerHTML || document.querySelector(".ai-lab-carousel-slides")?.style.transform || ""); if (after === before) k6.push(`${route}@${w} AI lab carousel arrow did not change the slide`); }
    } catch (e) { throw new Error(`${step}: ${e.message.split("\n")[0]}`); }
    await close(o);
  }
  check("K2", "contrast of the LOT 4 elements with the improved measure (M1–M3), at rest, hover, accordion and FAQ open: 0 confirmed or undetermined", !k2.length, `${measured} measured items reported by M0 or M1+M2${k2.length ? `; ${[...new Set(k2)].slice(0, 10).join(" | ")}` : ""}`);
  check("K3", "surfaces: no Dark background left in the LOT 4 sections (product screenshots, video frames, primary buttons and the three Prisme accent tokens excepted)", !k3.length, k3.length ? [...new Set(k3)].slice(0, 10).join(" | ") : "14 sections × FR/EN × 1440/390");
  check("K4", "glass: no active backdrop-filter in the LOT 4 sections (120 before)", !k4.length, k4.length ? [...new Set(k4)].slice(0, 10).join(" | ") : "0");
  check("K5", "buttons: « Voir le projet » / « Voir la vidéo » secondary, audit CTA primary, at most one primary per card, targets ≥ 44 px at 390 px", !k5.length, k5.length ? [...new Set(k5)].slice(0, 10).join(" | ") : "6 project cards × FR/EN × 1440/390");
  check("K6", "interactions: project card hover with prismatic edge, accordion and FAQ open with Enter, focus double ring, AI lab carousel arrows", !k6.length, k6.length ? k6.join(" | ") : "FR/EN 1440, FR 390");
  check("K7", "reduced motion: no lift on hover", !k7.length, k7.join(" | ") || "project cards");
  check("K8", "layout: section order and heights within ± 2 px of Dark, no horizontal overflow at 390 and 320 px", !k8.length, k8.length ? k8.slice(0, 10).join(" | ") : "FR/EN × 1440/390/320");
  check("K9", "content: rendered text, links and media identical between Light and Dark", !k9.length, k9.join(" | ") || "FR/EN × 1440/390");
  check("K10", "G2 replaced in Light: no dark glow on project card hover / focus nor on the open accordion", !k10.length, k10.join(" | ") || "FR/EN 1440, FR 390");
  check("K11", "section backgrounds: --band on Projects, Method and FAQ (soft fades), --bg elsewhere", !k11.length, k11.length ? [...new Set(k11)].join(" | ") : "14 sections");
} catch (e) {
  await browser.close().catch(() => {}); await P.close().catch(() => {});
  envError(`run interrupted: ${e.message.split("\n")[0]}`);
}
check("K12", "captures for the visual review (every section, Light and Dark, FR/EN, 1440/390, plus states)", captures.length > 0, `${captures.length} captures in theme-review.local/light-home/captures`);
check("NET", "no request outside the local server, no write request, no page error", net.blocked === 0 && net.writes === 0 && !pageErrors.length, `${net.blocked} blocked, ${net.writes} writes, ${pageErrors.length} page errors`);
await P.close(); await browser.close();

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const failed = results.filter((r) => !r.ok);
await writeFile(join(out, "report.json"), JSON.stringify({ results, captures, minutes }, null, 2));
await writeFile(join(out, "report.md"), ["# LOT DL-THEME-04 — homepage Light, étape 1 : contrôles K1 à K12", "", `Build de prévisualisation local. Durée : ${minutes} min. ${failed.length ? `${failed.length} échec(s)` : "Tous les contrôles verts"}.`, "", "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|", ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), ""].join("\n"));
console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${minutes} min — ${captures.length} captures`);
process.exit(failed.length ? 1 : 0);
