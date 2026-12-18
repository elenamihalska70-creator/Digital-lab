// LOT DL-THEME-05 — estimator and contact in Light, checks F1 to F12, on the LOCAL preview build (VITE_LIGHT_PREVIEW=true,
// never published). "Dark" below is the Dark theme of the same preview build (the public Dark build is checked by the
// existing Dark harness). Reference for F1 / F11: the LOT 4 preview build (commit c34247a), THEME_REF_DIST or
// theme-review.local/dist-preview-ref. Read-only: builds are made beforehand. Every request outside 127.0.0.1 is aborted;
// no form is sent, no e-mail is opened (the mailto: actions are never activated).
// Chromium runs with --disable-lcd-text: between two builds with identical computed styles it may switch a section's text
// from subpixel to grayscale antialiasing (seen on the LOT 4 Articles section at 390 px); grayscale everywhere keeps the
// F1 / F11 pixel comparison strict.
// Exit 0 = blocking checks green, 1 = failure, 3 = environment error.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer, openPage, fingerprint, diffFingerprints, pixelDiff, pageInfo, MASK, PROD_HOST } from "./theme-harness.mjs";
import { measureInPage, pixelArbitrate, LOT3_CHROME } from "./theme-contrast.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const refDist = process.env.THEME_REF_DIST || join(root, "theme-review.local", "dist-preview-ref");
const out = join(root, "theme-review.local", "light-forms");
const capDir = join(out, "captures");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!existsSync(join(previewDist, "index.html"))) envError("preview build missing");
if (!existsSync(join(refDist, "index.html"))) envError("LOT 4 reference preview build missing (THEME_REF_DIST)");
await mkdir(capDir, { recursive: true });
const t0 = Date.now();
const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };
const captures = [];

const SCOPE = ".estimator-section, .contact-section, .sm-request";
const SOCIAL = "/services/gestion-reseaux-sociaux/";
const ROUTES = [["/", "fr"], ["/en/", "en"], [SOCIAL, "social"]];
const RING = /61, 69, 201/; // --focus
const PRISM = /41, 181, 218/; // first stop of --prism-edge
const ACCENT_FILLS = [[61, 69, 201], [75, 79, 232], [91, 94, 242]]; // --accent, --btn, --btn-h: tokens, not Dark surfaces
const HIDE = ".navbar-frame, .navbar, .scroll-progress, .mobile-sticky-cta, .consent-banner { visibility: hidden !important; }";

const browser = await chromium.launch({ args: ["--no-proxy-server", `--host-resolver-rules=MAP ${PROD_HOST} 127.0.0.1`, "--disable-lcd-text"] }).catch((e) => envError(`Chromium: ${e.message}`));
const P = await startServer(previewDist, 4421).catch((e) => envError(`server: ${e.message}`));
const R = await startServer(refDist, 4422).catch((e) => envError(`reference server: ${e.message}`));
const helper = await browser.newPage();
const net = { blocked: 0, writes: 0 }; const pageErrors = [];
const open = async (server, path, opts) => { const o = await openPage(browser, server.origin + path, opts); await o.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.origin }); return o; };
const close = async (o) => { net.blocked += o.net.blocked; net.writes += o.net.writes; pageErrors.push(...o.errors); await o.context.close(); };
const shotOpts = (tab) => ({ animations: "disabled", mask: [tab.locator(MASK)], maskColor: "#808080" });
const hide = (tab) => tab.evaluate((css) => { if (!document.getElementById("f-hide")) document.head.append(Object.assign(document.createElement("style"), { id: "f-hide", textContent: css })); }, HIDE);

// One screenshot per main > section, flagged in or out of the LOT 5 scope.
async function sections(tab) {
  await hide(tab);
  const list = await tab.evaluate((SCOPE) => [...document.querySelectorAll("main > section")].map((s, i) => ({ i, inScope: s.matches(SCOPE), name: `s${String(i).padStart(2, "0")}-${s.matches(".sm-request") ? "sm-request" : [...s.classList].find((c) => c.endsWith("-section") && c !== "sm-section") || [...s.classList].find((c) => c.endsWith("-section")) || "section"}` })), SCOPE);
  for (const s of list) {
    const loc = tab.locator("main > section").nth(s.i); const box = await loc.boundingBox();
    if (box && box.height > 0 && box.height < 16000) s.png = await loc.screenshot(shotOpts(tab));
  }
  await tab.evaluate(() => { document.getElementById("f-hide")?.remove(); scrollTo(0, 0); });
  return list;
}

// Rendered text, links, amounts and accessibility attributes of the scope (F8), plus the sticky flag (F9).
const signature = (tab) => tab.evaluate((SCOPE) => {
  const out = [];
  for (const r of document.querySelectorAll(`${SCOPE}, dialog[open]`)) {
    out.push(`# ${r.id || r.className}`, (r.innerText || "").replace(/\s+/g, " ").trim());
    for (const e of [r, ...r.querySelectorAll("*")]) {
      const a = [...e.attributes].filter((x) => /^(href|aria-|role|disabled|data-sticky-fits|tabindex|type|for|value)/.test(x.name)).map((x) => `${x.name}=${x.value}`);
      if (e.matches("textarea, input")) a.push(`value=${e.value}`);
      if (e.matches("dialog")) a.push(`open=${e.open}`);
      if (a.length) out.push(`${e.tagName.toLowerCase()}#${e.id}: ${a.join(" ")}`);
    }
  }
  return out;
}, SCOPE);

// Surfaces (F3), glass (F4), primary buttons and targets (F5) in the scope, plus an open dialog.
const scan = (tab) => tab.evaluate(({ SCOPE, ACCENT_FILLS }) => {
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lum = (c) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  const accent = (c) => ACCENT_FILLS.some(([r, g, b]) => c.r === r && c.g === g && c.b === b);
  const name = (e) => `${e.closest("section, dialog")?.id || "-"} ${e.tagName.toLowerCase()}.${[...e.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").slice(0, 2).join(".")}`;
  const visible = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== "none" && cs.visibility === "visible" && r.width >= 4 && r.height >= 4; };
  const dark = []; const glass = []; const btn = []; const small = [];
  const roots = [...document.querySelectorAll(`${SCOPE}, dialog[open]`)];
  for (const r of roots) for (const e of [r, ...r.querySelectorAll("*")]) {
    if (!visible(e)) continue;
    const cs = getComputedStyle(e);
    for (const pseudo of [null, "::before", "::after"]) {
      const ps = pseudo ? getComputedStyle(e, pseudo) : cs;
      if (pseudo && (ps.content === "none" || ps.content === "normal" || parseFloat(ps.opacity) === 0)) continue;
      const bg = parse(ps.backgroundColor);
      const stops = [...ps.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));
      const d = [bg, ...stops].find((c) => c && c.a >= 0.3 && lum(c) < 0.45 && !accent(c));
      if (d) dark.push(`${name(e)}${pseudo || ""} rgba(${d.r},${d.g},${d.b},${d.a})`);
    }
    if (cs.backdropFilter && cs.backdropFilter !== "none") glass.push(`${name(e)} ${cs.backdropFilter}`);
  }
  const isPrimary = (e) => /75, 79, 232|91, 94, 242/.test(getComputedStyle(e).backgroundColor);
  const zones = [[".estimator-result", ""], [".quote-email-panel", ""], [".contact-section", ".quote-email-panel"], [".sm-request", ".quote-email-panel"], [".estimator-help", ""]];
  for (const [z, minus] of zones) for (const zone of document.querySelectorAll(z)) {
    const p = [...zone.querySelectorAll("a, button")].filter((e) => visible(e) && isPrimary(e) && !(minus && e.closest(minus)));
    if (p.length > 1) btn.push(`${z}: ${p.length} primary buttons (${p.map((e) => e.textContent.trim()).join(", ")})`);
  }
  if (innerWidth <= 400) for (const r of roots) for (const e of r.querySelectorAll("a.btn, button.btn, .estimator-options button, .contact-email-copy, .estimator-help a, .social-icon-link")) {
    if (!visible(e)) continue; const h = Math.round(e.getBoundingClientRect().height); const w = Math.round(e.getBoundingClientRect().width);
    if (h < 44) (e.matches(".btn") ? btn : small).push(`${name(e)} « ${e.textContent.trim().slice(0, 30)} » ${w}×${h} px`);
  }
  return { dark: [...new Set(dark)], glass: [...new Set(glass)], btn, small };
}, { SCOPE, ACCENT_FILLS });

// Transient states (the copy statuses reset after 4 s): text color against the first opaque background, < 4.5:1 reported.
const ratios = (tab, sels) => tab.evaluate((sels) => {
  const parse = (s) => { const v = s.match(/rgba?\(([^)]+)\)/)[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const L = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const out = [];
  for (const sel of sels) for (const e of document.querySelectorAll(sel)) {
    if (!e.textContent.trim() || e.getBoundingClientRect().height === 0) continue;
    let bg = null; for (let x = e; x && !bg; x = x.parentElement) { const c = parse(getComputedStyle(x).backgroundColor); if (c.a === 1) bg = c; }
    const fg = parse(getComputedStyle(e).color); const [a, b] = [L(fg), L(bg || { r: 255, g: 255, b: 255 })].sort((m, n) => n - m); const r = (a + 0.05) / (b + 0.05);
    if (r < 4.5) out.push(`${sel} "${e.textContent.trim().slice(0, 30)}" ${r.toFixed(2)}`);
  }
  return out;
}, sels);


const f1 = []; let f1n = 0; const f2 = []; const f3 = []; const f4 = []; const f5 = []; const f5info = []; const f6 = []; const f7 = []; const f8 = []; const f9 = []; const f10 = []; const f11 = [];
let measured = 0;
const contrast = async (tab, route, w, roots, state) => {
  const items = await tab.evaluate(measureInPage, { route, roots, chrome: LOT3_CHROME });
  await pixelArbitrate(tab, helper, items, { hideOverlays: true });
  measured += items.length;
  const mine = (i) => i.owner === "LOT 5" || /sm-request/.test(i.where);
  f2.push(...items.filter((i) => mine(i) && (i.verdict === "confirmed" || i.verdict === "undetermined")).map((i) => `${route}@${w} ${state} ${i.where} "${i.text}" ${i.ratio}${i.px !== undefined ? `/${i.px}px` : ""}`));
};

try {
  // ---------- Pass 1: at rest. Light vs LOT 4 Light (F1, F11), Light vs Dark (F1 Hero, F8, F9), scans, captures ----------
  for (const [route, lang] of ROUTES) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const cell = `${route}@${w}`;
    const ref = await open(R, route, { width: w, height: h, seed: "light" });
    const refFp = await fingerprint(ref.tab, "header, main > section:not(.estimator-section, .contact-section, .sm-request), footer");
    const refShots = await sections(ref.tab);
    await close(ref);
    const data = {};
    for (const seed of ["dark", "light"]) {
      const o = await open(P, route, { width: w, height: h, seed });
      const tab = o.tab;
      const theme = await tab.evaluate(() => document.documentElement.getAttribute("data-theme"));
      if (theme !== seed) envError(`${cell}: data-theme=${theme} with seed ${seed}`);
      const fp = seed === "light" ? await fingerprint(tab, "header, main > section:not(.estimator-section, .contact-section, .sm-request), footer") : null;
      data[seed] = { info: await pageInfo(tab), sig: await signature(tab) };
      if (route !== SOCIAL) {
        data[seed].heroFp = await fingerprint(tab, ".hero.hero--glass");
        await tab.evaluate(() => scrollTo(0, 0));
        data[seed].hero = await tab.locator(".hero.hero--glass").first().screenshot(shotOpts(tab));
      }
      const shots = await sections(tab);
      for (const s of shots) if (s.inScope && s.png) { const f = `${seed}-${lang}-${w}-${s.name}.png`; await writeFile(join(capDir, f), s.png); captures.push({ file: f, lang, w, theme: seed, state: "repos", name: s.name }); }
      if (seed === "light") {
        // F1 / F11: everything outside the scope identical to the LOT 4 build (styles and pixels).
        const d = diffFingerprints(refFp, fp); f1n += Object.keys(fp).length;
        if (d.length) (route === SOCIAL ? f11 : f1).push(`${cell}: ${d.length} style diff(s) outside the scope — ${d.slice(0, 3).map((x) => `${x.ctx} ${x.prop} ${String(x.a).slice(0, 40)}→${String(x.b).slice(0, 40)}`).join("; ")}`);
        for (const s of shots) {
          if (s.inScope || !s.png) continue;
          const r = refShots.find((x) => x.name === s.name);
          const px = r?.png ? await pixelDiff(helper, r.png, s.png) : { pixels: -1, size: "missing in reference" };
          if (px.pixels !== 0) (route === SOCIAL ? f11 : f1).push(`${cell} ${s.name}: ${px.pixels} px differ from the LOT 4 build (${px.size})`);
        }
        await contrast(tab, route, w, SCOPE, "repos");
        const r = await scan(tab);
        f3.push(...r.dark.map((x) => `${cell} ${x}`)); f4.push(...r.glass.map((x) => `${cell} ${x}`)); f5.push(...r.btn.map((x) => `${cell} ${x}`)); f5info.push(...r.small.map((x) => `${cell} ${x}`));
      }
      await close(o);
    }
    if (route !== SOCIAL) {
      const d = diffFingerprints(data.dark.heroFp, data.light.heroFp); const px = await pixelDiff(helper, data.dark.hero, data.light.hero); f1n += Object.keys(data.dark.heroFp).length;
      if (d.length || px.pixels !== 0) f1.push(`${cell} Hero: ${d.length} style diff(s), ${px.pixels} px between Light and Dark`);
    }
    const [A, B] = [data.dark.info, data.light.info];
    A.sections.forEach((s, i) => { const b = B.sections[i]; if (!b || b.cls !== s.cls) f9.push(`${cell} section order differs at ${i}`); else if (Math.abs(b.h - s.h) > 2) f9.push(`${cell} ${s.cls} ${s.h} → ${b.h} px`); });
    if (B.overflow > 0) f9.push(`${cell} horizontal overflow ${B.overflow} px`);
    for (const k of ["text", "links", "media"]) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) f8.push(`${cell} repos: page ${k} differ`);
    if (JSON.stringify(data.dark.sig) !== JSON.stringify(data.light.sig)) f8.push(`${cell} repos: scope text / attributes differ`);
  }
  for (const [route] of ROUTES) { const o = await open(P, route, { width: 320, height: 700, seed: "light" }); const ov = await o.tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) f9.push(`${route}@320 horizontal overflow ${ov} px`); await close(o); }

  // ---------- Pass 2: the estimator path, Dark then Light, same steps; Light-only checks ----------
  for (const [route, lang, w, h] of [["/", "fr", 1440, 900], ["/en/", "en", 1440, 900], ["/", "fr", 390, 844], ["/en/", "en", 390, 844], [SOCIAL, "social", 1440, 900], [SOCIAL, "social", 390, 844]]) {
    const cell = `${route}@${w}`; const sigs = {};
    for (const seed of ["dark", "light"]) {
      const L = seed === "light";
      const o = await open(P, route, { width: w, height: h, seed });
      const tab = o.tab; sigs[seed] = [];
      let step = ""; const at = (x) => { step = x; };
      const sig = async (s) => sigs[seed].push({ s, v: await signature(tab) });
      const shot = async (sel, name, note) => { const loc = tab.locator(sel).first(); if (!(await loc.count())) return; await hide(tab); await loc.scrollIntoViewIfNeeded(); const f = `${seed}-${lang}-${w}-etat-${name}.png`; await loc.screenshot({ path: join(capDir, f), ...shotOpts(tab) }); captures.push({ file: f, lang, w, theme: seed, state: name, name: note }); await tab.evaluate(() => document.getElementById("f-hide")?.remove()); };
      const est = tab.locator(".estimator-section").first();
      const chip = (re) => est.locator(".estimator-options button", { hasText: re }).first();
      const probe = (loc) => loc.evaluate((e) => { const cs = getComputedStyle(e); return { sh: cs.boxShadow, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, tr: cs.transform, td: cs.transitionDuration, bg: `${cs.backgroundImage} ${cs.backgroundColor}`, color: cs.color, cls: e.className }; });
      const ringOn = (p) => RING.test(p.sh) || (p.outline.startsWith("solid") || p.outline.startsWith("auto")) && parseFloat(p.outline.split(" ")[1]) >= 2;
      const unfreeze = (on) => tab.evaluate((on) => { for (const s of document.querySelectorAll("style")) if (s.textContent.startsWith("*, *::before, *::after { animation: none")) s.disabled = on; }, on);
      try {
        at("repos"); await est.scrollIntoViewIfNeeded(); await sig("repos");

        if (L) {
          // F6: every visible choice is reached with Tab and shows the focus ring.
          at("clavier");
          const total = await est.evaluate((r) => { const list = [...r.querySelectorAll(".estimator-options button, .estimator-checkboxes input")].filter((e) => (e.closest("label") || e).getBoundingClientRect().height > 0); list.forEach((e, i) => e.setAttribute("data-f-choice", i)); return list.length; });
          await est.locator(".estimator-options button").first().focus();
          const seen = new Set(); const noRing = [];
          for (let i = 0; i < 160; i += 1) {
            const f = await tab.evaluate((RINGSRC) => { const e = document.activeElement; if (!e || !e.closest(".estimator-section")) return null; const t = e.closest("label") && e.matches("input") ? e.closest("label") : e; const cs = getComputedStyle(t); const ring = new RegExp(RINGSRC).test(cs.boxShadow) || (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2); const choice = e.matches(".estimator-options button, .estimator-checkboxes input"); return { key: e.getAttribute("data-f-choice") ?? `${e.tagName}#${e.id}|${(t.textContent || "").trim().slice(0, 40)}`, label: (t.textContent || "").trim().slice(0, 40), ring, choice }; }, RING.source);
            if (!f) break;
            if (f.choice) seen.add(f.key);
            if (!f.ring) noRing.push(f.label || f.key);
            await tab.keyboard.press("Tab");
          }
          if (seen.size < total) f6.push(`${cell}: ${seen.size}/${total} choices reached with Tab`);
          if (noRing.length) f6.push(`${cell}: no visible focus on ${[...new Set(noRing)].slice(0, 5).join(", ")}`);
          // F10: hover and choice without transform nor transition (reduced motion, harness freeze lifted for the probe).
          at("mouvement");
          await unfreeze(true);
          const targets = [[est.locator(".estimator-options button:not(.is-selected)").first(), "chip"], [est.locator(".estimator-options button.is-selected").first(), "selected chip"], [est.locator(".estimator-checkboxes label").first(), "checkbox"], [est.locator(".estimator-help a").first(), "help link"], [tab.locator(".contact-section .contact-points li").first(), "contact point"], [tab.locator(".contact-section .social-icon-link").first(), "social icon"], [tab.locator(":is(.contact-section, .sm-request) .contact-email-copy").first(), "copy button"]];
          for (const [loc, label] of targets) {
            if (!(await loc.count()) || !(await loc.isVisible())) continue;
            await loc.scrollIntoViewIfNeeded(); await loc.hover(); await tab.waitForTimeout(60);
            const p = await probe(loc);
            if (p.tr !== "none" || p.td.split(",").some((v) => parseFloat(v) > 0.001)) f10.push(`${cell} ${label}: transform ${p.tr}, transition ${p.td}`);
          }
          await unfreeze(false); await tab.mouse.move(0, 0);
          await est.evaluate((r) => r.querySelectorAll("[data-f-choice]").forEach((e) => e.removeAttribute("data-f-choice")));
        }
        const hov = est.locator(".estimator-options button:not(.is-selected)").nth(1);
        await hov.scrollIntoViewIfNeeded(); await hov.hover(); await tab.waitForTimeout(60);
        await shot(".estimator-section .estimator-question", "survol", "Choix au survol (2e choix non sélectionné)");
        if (L) await contrast(tab, route, w, ".estimator-section .estimator-question", "survol");
        await tab.mouse.move(0, 0);

        at("choisi");
        const bi = await est.evaluate((r) => [...r.querySelectorAll(".estimator-checkboxes input")].findIndex((e) => !e.checked && e.closest("label").getBoundingClientRect().height > 0));
        const box = est.locator(".estimator-checkboxes input").nth(Math.max(bi, 0));
        if (bi >= 0) {
          await box.focus(); await tab.keyboard.press("Space"); await tab.waitForTimeout(80);
          if (L) {
            const p = await box.evaluate((e) => { const l = e.closest("label"); const s = l.querySelector("span"); const b = s ? getComputedStyle(s, "::before") : null; return { sel: l.classList.contains("is-selected"), check: b ? `${b.content}|${b.opacity}|${b.color}|${b.backgroundColor}` : "" }; });
            if (!p.sel) f7.push(`${cell}: checkbox not selected with Space`);
            if (!/✓/.test(p.check)) f7.push(`${cell}: selected checkbox without a visible check mark (${p.check})`);
          }
          await shot(".estimator-section .estimator-question:has(.estimator-checkboxes label.is-selected)", "choisi-focus", "Case cochée au clavier, focus visible");
        }
        await sig("choisi");

        at("erreur");
        const repair = chip(/Réparer \/ améliorer|Repair \/ improve/);
        await repair.focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
        await est.locator(".repair-details summary").first().focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(100);
        const url = est.locator(".repair-field input").first();
        await url.fill("pas une url"); await tab.keyboard.press("Tab"); await tab.waitForTimeout(100);
        await sig("erreur");
        const err = await url.evaluate((e) => { const ids = (e.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean); const msgs = ids.map((i) => document.getElementById(i)).filter(Boolean); const errEl = msgs.find((m) => m.matches(".repair-error")); const btn = e.closest(".estimator-section").querySelector(".estimator-result .btn-primary"); return { invalid: e.getAttribute("aria-invalid"), described: Boolean(errEl), text: errEl?.textContent.trim() || "", color: errEl ? getComputedStyle(errEl).color : "", border: getComputedStyle(e).borderColor, disabled: btn?.disabled, btnColor: btn ? getComputedStyle(btn).color : "", btnBg: btn ? getComputedStyle(btn).backgroundColor : "", btnOpacity: btn ? getComputedStyle(btn).opacity : "" }; });
        if (L) {
          if (err.invalid !== "true" || !err.described || !err.text) f7.push(`${cell}: repair error not exposed (aria-invalid=${err.invalid}, described=${err.described})`);
          if (!/180, 35, 47/.test(err.color) || !/180, 35, 47/.test(err.border)) f7.push(`${cell}: repair error not in --danger (${err.color} / ${err.border})`);
          if (!err.disabled) f7.push(`${cell}: request button not disabled with an invalid field`);
          if (!/85, 90, 117/.test(err.btnColor) || !/231, 236, 245/.test(err.btnBg) || err.btnOpacity !== "1") f7.push(`${cell}: disabled request button not in the readable style (${err.btnColor} on ${err.btnBg}, opacity ${err.btnOpacity})`);
          await contrast(tab, route, w, ".estimator-section", "erreur et désactivé");
          const r = await scan(tab); f3.push(...r.dark.map((x) => `${cell} erreur ${x}`)); f4.push(...r.glass.map((x) => `${cell} erreur ${x}`));
        }
        await shot(".estimator-section .repair-details", "erreur-champ", "Diagnostic de réparation : champ en erreur");
        await shot(".estimator-section .estimator-result", "resultat-desactive", "Résultat : demande désactivée et message d'erreur");

        at("résultat");
        await url.fill(""); await tab.keyboard.press("Tab"); await tab.waitForTimeout(80);
        if (L && (await url.getAttribute("aria-invalid")) !== "false") f7.push(`${cell}: aria-invalid not reset after correction`);
        await chip(/^\s*Créer un site web\s*$|^\s*Create a website\s*$/).focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
        await sig("résultat");
        if (L) {
          const res = await probe(est.locator(".estimator-result").first());
          if (!PRISM.test(res.bg) || !/255, 255, 255/.test(res.bg)) f7.push(`${cell}: result not white with the prismatic edge (${res.bg.slice(0, 80)})`);
          const r = await scan(tab); f3.push(...r.dark.map((x) => `${cell} résultat ${x}`)); f5.push(...r.btn.map((x) => `${cell} résultat ${x}`));
          await contrast(tab, route, w, ".estimator-section .estimator-result", "résultat");
        }
        await shot(".estimator-section .estimator-result", "resultat", "Résultat indicatif");

        at("fenêtre");
        const det = est.locator(".summary-details-button").first();
        await det.focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
        await sig("fenêtre");
        const dlg = await tab.evaluate((RINGSRC) => { const d = document.querySelector("dialog.estimate-details-dialog[open]"); const a = document.activeElement; const cs = a ? getComputedStyle(a) : null; return { open: Boolean(d), inside: Boolean(d && d.contains(a)), ring: cs ? new RegExp(RINGSRC).test(cs.boxShadow) || (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) : false }; }, RING.source);
        if (L) {
          if (!dlg.open || !dlg.inside) f6.push(`${cell}: details dialog open=${dlg.open}, focus inside=${dlg.inside}`);
          if (!dlg.ring) f6.push(`${cell}: no visible focus in the details dialog`);
          await contrast(tab, route, w, "dialog.estimate-details-dialog[open]", "fenêtre ouverte");
          const r = await scan(tab); f3.push(...r.dark.map((x) => `${cell} fenêtre ${x}`)); f4.push(...r.glass.map((x) => `${cell} fenêtre ${x}`));
        }
        { const f = `${seed}-${lang}-${w}-etat-fenetre.png`; await hide(tab); await tab.screenshot({ path: join(capDir, f), ...shotOpts(tab) }); captures.push({ file: f, lang, w, theme: seed, state: "fenetre", name: "Fenêtre « détail et conditions » ouverte (vue de la fenêtre)" }); await tab.evaluate(() => document.getElementById("f-hide")?.remove()); }
        await tab.keyboard.press("Escape"); await tab.waitForTimeout(120);
        const back = await tab.evaluate(() => ({ open: Boolean(document.querySelector("dialog.estimate-details-dialog[open]")), back: document.activeElement?.classList.contains("summary-details-button") }));
        if (L && (back.open || !back.back)) f6.push(`${cell}: after Escape dialog open=${back.open}, focus back on « Voir le détail »=${back.back}`);

        at("devis");
        await est.locator(".estimator-result .btn-primary").first().focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(400);
        await sig("devis");
        const q = await tab.evaluate(() => { const p = document.querySelector(".quote-email-panel"); return { panel: Boolean(p && p.getBoundingClientRect().height > 0), focus: Boolean(p && p.contains(document.activeElement)), focusId: document.activeElement?.id || document.activeElement?.tagName }; });
        if (L && (!q.panel || !q.focus)) f6.push(`${cell}: quote panel shown=${q.panel}, focused=${q.focus} (${q.focusId})`);
        if (L) {
          await contrast(tab, route, w, ".quote-email-panel", "panneau de devis");
          const r = await scan(tab); f3.push(...r.dark.map((x) => `${cell} devis ${x}`)); f4.push(...r.glass.map((x) => `${cell} devis ${x}`)); f5.push(...r.btn.map((x) => `${cell} devis ${x}`));
        }
        await shot(".quote-email-panel", "panneau-devis", "Panneau « Votre demande de devis »");

        at("copié");
        await tab.locator(".quote-email-panel .btn-primary").first().focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
        await sig("copié");
        await shot(".quote-email-panel", "copie-recapitulatif", "Récapitulatif copié (statut annoncé)");
        const c1 = await tab.evaluate(() => { const s = document.querySelector(".quote-email-status"); return { cls: s?.className || "", text: s?.textContent.trim() || "", live: s?.getAttribute("aria-live"), role: s?.getAttribute("role"), color: s ? getComputedStyle(s).color : "" }; });
        if (L) {
          if (!/is-copied/.test(c1.cls) || !c1.text || c1.live !== "polite" || c1.role !== "status") f7.push(`${cell}: quote summary copy not announced (${c1.cls}, live=${c1.live})`);
          else if (!/17, 115, 74/.test(c1.color)) f7.push(`${cell}: quote copy confirmation not in --success (${c1.color})`);
          f2.push(...(await ratios(tab, [".quote-email-status"])).map((x) => `${cell} récapitulatif copié ${x}`));
        }

        at("adresse copiée");
        await tab.locator(":is(.contact-section, .sm-request) .contact-email-copy").first().focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(150);
        await sig("adresse copiée");
        await shot(":is(.contact-section, .sm-request) .contact-email-card", "adresse-copiee", "« Copier l'adresse » : état copié");
        const c2 = await tab.evaluate(() => { const b = document.querySelector(":is(.contact-section, .sm-request) .contact-email-copy"); const s = b?.closest(".contact-email-card")?.querySelector(".contact-email-copy-status"); return { btn: b?.className || "", color: b ? getComputedStyle(b).color : "", text: s?.textContent.trim() || "", live: s?.getAttribute("aria-live"), scolor: s ? getComputedStyle(s).color : "" }; });
        if (L) {
          if (!/is-copied/.test(c2.btn) || !c2.text || c2.live !== "polite") f7.push(`${cell}: address copy not announced (${c2.btn}, live=${c2.live})`);
          else if (!/17, 115, 74/.test(c2.color)) f7.push(`${cell}: copied button not in --success (${c2.color})`);
          f2.push(...(await ratios(tab, [":is(.contact-section, .sm-request) .contact-email-copy", ":is(.contact-section, .sm-request) .contact-email-copy span", ":is(.contact-section, .sm-request) .contact-email-copy-status"])).map((x) => `${cell} adresse copiée ${x}`));
        }
      } catch (e) { throw new Error(`${cell} ${seed} ${step}: ${e.message.split("\n")[0]}`); }
      await close(o);
    }
    for (const { s, v } of sigs.dark) { const l = sigs.light.find((x) => x.s === s); if (!l) f8.push(`${cell} ${s}: step missing in Light`); else if (JSON.stringify(l.v) !== JSON.stringify(v)) { const i = v.findIndex((x, k) => x !== l.v[k]); f8.push(`${cell} ${s}: differ at « ${String(v[i]).slice(0, 80)} » vs « ${String(l.v[i]).slice(0, 80)} »`); } }
    console.log(`  … ${cell} done (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
} catch (e) {
  await browser.close().catch(() => {}); await P.close().catch(() => {}); await R.close().catch(() => {});
  envError(`run interrupted: ${e.message.split("\n")[0]}`);
}

const list = (a, n = 10) => [...new Set(a)].slice(0, n).join(" | ");
check("F1", "Hero identical in Light and Dark (styles + pixels); header, LOT 4 sections and footer identical to the LOT 4 build (styles + pixels), FR/EN × 1440/390", !f1.length, `${f1n} element/pseudo records compared${f1.length ? `; ${list(f1)}` : ""}`);
check("F2", "contrast of the LOT 5 elements (improved measure), at rest, hover, focus, selected, error, disabled, result, dialog, quote panel, copied: 0 confirmed or undetermined", !f2.length, `${measured} measured items${f2.length ? `; ${list(f2, 12)}` : ""}`);
check("F3", "surfaces: no Dark background left in the scope (accent tokens excepted), every step", !f3.length, list(f3) || "3 routes × 1440/390 + states");
check("F4", "glass: no active backdrop-filter in the scope (20 before)", !f4.length, list(f4) || "0");
check("F5", "buttons: one indigo primary at most per estimator result, quote panel, contact section and request block; .btn targets ≥ 44 px at 390 px", !f5.length, (list(f5) || "OK") + (f5info.length ? ` — information, other targets < 44 px (sizes unchanged from Dark): ${list(f5info, 6)}` : ""));
check("F6", "keyboard: every choice reached with Tab with the focus ring; details dialog focus in and back; « Demander ce devis » focuses the quote panel", !f6.length, list(f6) || "FR/EN/Social × 1440/390");
check("F7", "states: selected with check mark, disabled readable, repair error with aria-invalid / aria-describedby in --danger, copies announced (aria-live) in --success, white result with prismatic edge", !f7.length, list(f7) || "FR/EN/Social × 1440/390");
check("F8", "content: rendered text, amounts, href (mailto:), aria-* and values identical between Light and Dark at every step", !f8.length, list(f8) || "3 routes at rest + 8 steps × 6 cells");
check("F9", "layout: section order and heights within ± 2 px of Dark, sticky flag in F8 signatures, no horizontal overflow at 390 and 320 px", !f9.length, list(f9) || "3 routes × 1440/390/320");
check("F10", "reduced motion: no transform nor transition on hover or choice (chips, checkboxes, help link, contact points, social icons, copy button)", !f10.length, list(f10) || "OK");
check("F11", "isolation: the Social Media page outside .sm-request and the estimator identical to the LOT 4 build (styles + pixels)", !f11.length, list(f11) || "1440/390");
check("F12", "captures for the visual review (scope sections at rest and every state, Light and Dark, FR/EN/Social, 1440/390)", captures.length > 0, `${captures.length} captures in theme-review.local/light-forms/captures`);
check("NET", "no request outside the local servers, no write request, no page error", net.blocked === 0 && net.writes === 0 && !pageErrors.length, `${net.blocked} blocked, ${net.writes} writes, ${pageErrors.length} page errors${pageErrors.length ? `: ${pageErrors.slice(0, 2).join(" | ")}` : ""}`);
await P.close(); await R.close(); await browser.close();

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const failed = results.filter((r) => !r.ok);
await writeFile(join(out, "report.json"), JSON.stringify({ results, captures, f5info, minutes }, null, 2));
await writeFile(join(out, "report.md"), ["# LOT DL-THEME-05 — estimateur et contact Light, étape 1 : contrôles F1 à F12", "", `Build de prévisualisation local. Durée : ${minutes} min. ${failed.length ? `${failed.length} échec(s)` : "Tous les contrôles verts"}.`, "", "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|", ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), ""].join("\n"));
// Review board: Dark | Light side by side for every capture.
const pairs = captures.filter((c) => c.theme === "light").map((c) => ({ ...c, dark: c.file.replace(/^light-/, "dark-") }));
const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
await writeFile(join(out, "planche.html"), `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>LOT DL-THEME-05 — planche intermédiaire</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;background:#eef1f7;color:#121535}h2{margin:40px 0 8px;font-size:16px}figure{margin:0}figcaption{font-size:12px;color:#555a75;margin:4px 0}.row{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.row.m{grid-template-columns:repeat(2,minmax(0,420px))}img{max-width:100%;border:1px solid #dce2ee;background:#fff}</style><h1>LOT DL-THEME-05 — estimateur et contact : planche intermédiaire (Dark | Light)</h1><p>Build de prévisualisation local, jamais publié. Mouvement réduit, horloge fixe.</p>${pairs.map((p) => `<h2>${esc(p.lang.toUpperCase())} · ${p.w} px · ${esc(p.state)} · ${esc(p.name)}</h2><div class="row${p.w < 500 ? " m" : ""}"><figure><figcaption>Dark</figcaption><img loading="lazy" src="captures/${esc(p.dark)}" alt="Dark"></figure><figure><figcaption>Light</figcaption><img loading="lazy" src="captures/${esc(p.file)}" alt="Light"></figure></div>`).join("")}</html>`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${minutes} min — ${captures.length} captures`);
process.exit(failed.length ? 1 : 0);
