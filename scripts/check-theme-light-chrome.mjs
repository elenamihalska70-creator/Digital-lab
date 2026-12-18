// LOT DL-THEME-03 — Light chrome checks on the LOCAL preview build (VITE_LIGHT_PREVIEW=true, never published).
// Step 1 (validated by the owner, 13/12/2026): theme switch, header (initial / compact), mobile menu, cookie interfaces.
// Step 2 (--step2): footer, project window, mobile sticky CTA, scroll progress; contrast with scripts/theme-contrast.mjs.
// --header: targeted re-check of the corrected compact header (option C).
// H0 also reads the normal build (./dist): the switch must be absent from it. Read-only: builds are made beforehand.
// Every request outside 127.0.0.1 (and the production hostname mapped to it) is aborted.
// Exit 0 = blocking checks green, 1 = failure, 3 = environment error.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer, openPage } from "./theme-harness.mjs";
import { measureInPage, pixelArbitrate, LOT3_CHROME } from "./theme-contrast.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const normalDist = join(root, "dist");
const out = join(root, "theme-review.local", "light-chrome");
const shots = join(out, "captures");
// --header: targeted re-check of the header after option C (compact single icon, 8 px links); other parts reused.
const HEADER_ONLY = process.argv.includes("--header");
const STEP2 = process.argv.includes("--step2");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
for (const [n, d] of [["preview build", previewDist], ["./dist", normalDist]]) if (!existsSync(join(d, "index.html"))) envError(`${n} missing`);
await mkdir(shots, { recursive: true });
const t0 = Date.now();
const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };
const captures = [];
const shot = async (tab, file, opts, note) => { await tab.screenshot({ path: join(shots, file), animations: "disabled", ...opts }); captures.push({ file, note }); };

// ---------- H0: the switch is absent from the normal build (HTML, CSS and JS) ----------
{
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(html|css|js)$/.test(f.name)) files.push(p); } };
  walk(normalDist);
  const hits = files.filter((f) => /theme-toggle|Thème clair|Light theme on/.test(readFileSync(f, "utf8")));
  check("H0", "normal build: no theme switch in any HTML, CSS or JS file", !hits.length, `${files.length} files read${hits.length ? `; found in ${hits.join(", ")}` : ""}`);
}

const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const P = await startServer(previewDist, 4393).catch((e) => envError(`preview server: ${e.message}`));
const N = await startServer(normalDist, 4394).catch((e) => envError(`normal server: ${e.message}`));
const net = { blocked: 0, writes: 0 };
const pageErrors = [];
const open = async (origin, path, opts) => {
  const o = await openPage(browser, origin + path, { scroll: false, ...opts });
  await o.tab.waitForTimeout(150);
  return o;
};
const close = async (o) => { net.blocked += o.net.blocked; net.writes += o.net.writes; pageErrors.push(...o.errors); await o.tab.context().close(); };
const theme = (tab) => tab.evaluate(() => document.documentElement.getAttribute("data-theme"));

const height = (w) => (w > 1390 ? 900 : w > 800 ? 820 : 844);

// ================= Step 2: footer, project window, sticky CTA, scroll progress =================
if (STEP2) {
  const helper = await browser.newPage();
  const label = (t) => (t === "light" ? "Light" : "Dark (prévisualisation)");
  const measured = [];
  const measure = async (tab, roots, state, route, opts) => {
    const items = await tab.evaluate(measureInPage, { route, roots, chrome: LOT3_CHROME, exclude: ".hero--glass" });
    await pixelArbitrate(tab, helper, items, opts);
    measured.push(...items.map((i) => ({ ...i, state })));
  };
  const toFooter = async (tab) => { await tab.evaluate(() => document.querySelector(".footer").scrollIntoView({ block: "end" })); await tab.waitForTimeout(200); };

  // Footer: 4 routes, Light and Dark, 1440 and 390 (FR and EN home).
  const fx = []; 
  for (const seed of ["light", "dark"]) for (const [route, w] of [["/", 1440], ["/", 390], ["/en/", 1440], ["/blog/", 1440], ["/mentions-legales/", 390]]) {
    const o = await open(P.origin, route, { width: w, height: height(w), seed });
    const t = await theme(o.tab);
    await toFooter(o.tab);
    const f = await o.tab.evaluate(() => { const cs = getComputedStyle(document.querySelector(".footer")); return { bg: cs.backgroundColor, img: cs.backgroundImage, blur: cs.backdropFilter, smoke: getComputedStyle(document.querySelector(".footer-smoke")).display }; });
    if (t === "light" && (f.bg !== "rgb(231, 236, 245)" || f.img !== "none" || (f.blur && f.blur !== "none") || f.smoke !== "none")) fx.push(`${route} @${w}: ${JSON.stringify(f)}`);
    if (t === "light") await measure(o.tab, ".footer", `light ${w} footer ${route}`, route);
    if (route === "/" || (route === "/en/" && t === "light")) {
      const box = await o.tab.evaluate(() => { const r = document.querySelector(".footer").getBoundingClientRect(); return { y: Math.max(0, r.top), h: Math.min(r.height, innerHeight - Math.max(0, r.top)) }; });
      await o.tab.evaluate(() => { const s = document.createElement("style"); s.textContent = ".navbar-frame, .scroll-progress, .mobile-sticky-cta { visibility: hidden !important; }"; document.head.append(s); });
      await shot(o.tab, `${t}-${w}-${route === "/" ? "fr" : "en"}-footer.png`, { clip: { x: 0, y: box.y, width: w, height: box.h } }, `Footer, ${label(t)}, ${route === "/" ? "FR" : "EN"}, ${w} px`);
    }
    // Hover state of a footer link (Light): underline, link colour, no lift with reduced motion.
    if (t === "light" && route === "/" && w === 1440) {
      await o.tab.locator(".footer-nav a").nth(1).hover();
      const h = await o.tab.evaluate(() => { const a = document.querySelectorAll(".footer-nav a")[1]; const cs = getComputedStyle(a); return { c: cs.color, d: cs.textDecorationLine, tr: cs.transform }; });
      if (h.c !== "rgb(52, 60, 184)" || h.d !== "underline" || h.tr !== "none") fx.push(`hover ${JSON.stringify(h)}`);
    }
    await close(o);
  }
  check("F1", "footer Light: --band surface, no gradient, no blur, no smoke; link hover --link underlined, not lifted (reduced motion)", !fx.length, fx.join("; ") || "4 routes × 1440 / 390, FR and EN");

  // Project window: open from the first project card, both themes, 1440 and 390, FR and EN.
  const mx = [];
  for (const seed of ["light", "dark"]) for (const [route, w] of [["/", 1440], ["/", 390], ["/en/", 1440]]) {
    if (route === "/en/" && seed === "dark") continue;
    const o = await open(P.origin, route, { width: w, height: height(w), seed });
    const tab = o.tab; const t = await theme(tab); const tag = `${route} @${w} ${t}`;
    const trigger = tab.locator(".project-detail-button").first();
    await trigger.scrollIntoViewIfNeeded(); await trigger.click();
    await tab.waitForSelector(".project-modal", { timeout: 3000 }).catch(() => mx.push(`${tag}: window not opened`));
    await tab.waitForTimeout(120);
    const st = await tab.evaluate(() => { const m = document.querySelector(".project-modal"); const ov = document.querySelector(".project-modal-overlay"); if (!m) return null; const cs = getComputedStyle(m); const os = getComputedStyle(ov); const c = document.querySelector(".project-modal-close"); const r = c.getBoundingClientRect(); return { role: m.getAttribute("role"), modal: m.getAttribute("aria-modal"), label: !!document.getElementById(m.getAttribute("aria-labelledby")), focus: document.activeElement === c, closeName: c.getAttribute("aria-label"), closeSize: [Math.round(r.width), Math.round(r.height)], bg: cs.backgroundColor, img: cs.backgroundImage, blur: cs.backdropFilter, ovBg: os.backgroundColor, ovImg: os.backgroundImage, ovBlur: os.backdropFilter, overflow: document.body.style.overflow }; });
    if (st) {
      if (st.role !== "dialog" || st.modal !== "true" || !st.label || !st.focus || !st.closeName) mx.push(`${tag}: a11y ${JSON.stringify(st)}`);
      if (t === "light" && (st.bg !== "rgb(255, 255, 255)" || st.img !== "none" || (st.blur && st.blur !== "none") || st.ovBg !== "rgba(18, 21, 53, 0.55)" || st.ovImg !== "none" || (st.ovBlur && st.ovBlur !== "none"))) mx.push(`${tag}: surfaces ${JSON.stringify(st)}`);
      if (st.overflow !== "hidden") mx.push(`${tag}: page scroll not locked`);
      if (t === "light") await measure(tab, ".project-modal", `light ${w} project window ${route}`, route, { hideOverlays: false });
      await shot(tab, `${t}-${w}-${route === "/" ? "fr" : "en"}-project-window.png`, { fullPage: false }, `Fenêtre projet, ${label(t)}, ${route === "/" ? "FR" : "EN"}, ${w} px`);
      // Keyboard: Tab stays inside? (recorded, compared Light / Dark), Escape closes, focus after closing (recorded).
      await tab.keyboard.press("Tab");
      const inside = await tab.evaluate(() => !!document.activeElement.closest(".project-modal"));
      await tab.keyboard.press("Escape"); await tab.waitForTimeout(100);
      const after = await tab.evaluate(() => ({ open: !!document.querySelector(".project-modal"), focus: document.activeElement?.className || document.activeElement?.tagName, overflow: document.body.style.overflow }));
      if (after.open) mx.push(`${tag}: Escape did not close`);
      if (after.focus !== "project-detail-button") mx.push(`${tag}: focus after Escape on ${after.focus}, not on the trigger`);
      // Closing with the close button (Enter) also gives the focus back to the trigger.
      await trigger.focus(); await tab.keyboard.press("Enter"); await tab.waitForTimeout(120);
      await tab.keyboard.press("Enter"); await tab.waitForTimeout(120);
      const back = await tab.evaluate(() => ({ open: !!document.querySelector(".project-modal"), focus: document.activeElement?.className }));
      if (back.open || back.focus !== "project-detail-button") mx.push(`${tag}: close button: ${JSON.stringify(back)}`);
      mx.behaviour = mx.behaviour || {}; mx.behaviour[t] = mx.behaviour[t] || `Tab inside: ${inside}; focus after Escape: ${after.focus}; scroll: "${after.overflow}"`;
    }
    await close(o);
  }
  // Public build (normal dist): behaviour kept as it is (focus on <body> after closing).
  let publicFocus = "?";
  {
    const o = await open(N.origin, "/", { width: 1440, height: 900, seed: "light" });
    const trigger = o.tab.locator(".project-detail-button").first();
    await trigger.scrollIntoViewIfNeeded(); await trigger.click(); await o.tab.waitForTimeout(150);
    await o.tab.keyboard.press("Escape"); await o.tab.waitForTimeout(100);
    publicFocus = await o.tab.evaluate(() => document.activeElement?.className || document.activeElement?.tagName);
    await close(o);
  }
  if (publicFocus !== "BODY") mx.push(`public build: focus after closing on ${publicFocus} (expected unchanged: BODY)`);
  const beh = mx.behaviour || {};
  const parity = beh.light === beh.dark;
  check("F2", "project window, both themes, FR/EN, 1440 / 390: dialog named, close button focused on opening, Light surface white and scrim --scrim-modal without blur, scroll locked, Escape closes; focus back on « Voir le détail » after closing (Escape or close button) in the preview, both themes; public build unchanged", !mx.length && parity,
    `${mx.join("; ") || "5 renders"}; Light: ${beh.light}; Dark: ${beh.dark}; public build: focus on ${publicFocus} after closing (unchanged)`);

  // Sticky CTA (390) and cookie banner; scroll progress.
  const sx = [];
  for (const seed of ["light", "dark"]) {
    const o = await open(P.origin, "/", { width: 390, height: 844, seed });
    const tab = o.tab; const t = await theme(tab);
    await tab.evaluate(() => scrollTo(0, document.querySelector(".services-section, #services")?.offsetTop ?? 1600)); await tab.waitForTimeout(400);
    const st = await tab.evaluate(() => { const a = document.querySelector(".mobile-sticky-cta"); const cs = getComputedStyle(a); const r = a.getBoundingClientRect(); const p = getComputedStyle(document.querySelector(".scroll-progress span")); return { visible: a.classList.contains("is-visible"), bg: cs.backgroundColor, img: cs.backgroundImage, color: cs.color, h: Math.round(r.height), progress: p.backgroundColor, progressImg: p.backgroundImage }; });
    if (!st.visible) sx.push(`${t}: sticky CTA not shown after scrolling`);
    if (st.h < 44) sx.push(`${t}: sticky CTA ${st.h}px`);
    if (t === "light" && (st.bg !== "rgb(75, 79, 232)" || st.img !== "none" || st.color !== "rgb(255, 255, 255)")) sx.push(`light sticky ${JSON.stringify(st)}`);
    if (t === "light" && (st.progress !== "rgb(61, 69, 201)" || st.progressImg !== "none")) sx.push(`light progress ${st.progress} ${st.progressImg}`);
    if (t === "light") await measure(tab, ".mobile-sticky-cta", "light 390 sticky CTA", "/", { hideOverlays: false });
    await shot(tab, `${t}-390-fr-sticky-cta.png`, { fullPage: false }, `CTA « Audit gratuit » collant, ${label(t)}, FR, 390 px`);
    await close(o);
    // With the cookie banner (production hostname mapped locally).
    const c = await open(P.prodOrigin, "/", { width: 390, height: 844, seed, refuseConsent: false });
    await c.tab.evaluate(() => scrollTo(0, document.querySelector(".services-section, #services")?.offsetTop ?? 1600)); await c.tab.waitForTimeout(400);
    const ov = await c.tab.evaluate(() => { const a = document.querySelector(".mobile-sticky-cta"); const b = document.querySelector(".consent-banner"); if (!b) return { banner: false }; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); const inter = Math.max(0, Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)) * Math.max(0, Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)); const top = document.elementFromPoint(ra.left + ra.width / 2, ra.top + ra.height / 2); return { banner: true, visible: a.classList.contains("is-visible"), covered: inter / (ra.width * ra.height), onTop: top?.closest(".consent-banner") ? "banner" : top?.closest(".mobile-sticky-cta") ? "sticky" : top?.tagName }; });
    const hid = await c.tab.evaluate(() => { const cs = getComputedStyle(document.querySelector(".mobile-sticky-cta")); return { visibility: cs.visibility, pointer: cs.pointerEvents }; });
    sx.stack = sx.stack || {}; sx.stack[t] = { ...ov, ...hid };
    await shot(c.tab, `${t}-390-fr-sticky-cta-cookies.png`, { fullPage: false }, `CTA collant et bandeau cookies ouvert, ${label(t)}, FR, 390 px`);
    // Close the banner (Refuse): the sticky CTA comes back.
    await c.tab.locator(".consent-banner .consent-button").first().click(); await c.tab.waitForTimeout(300);
    sx.after = sx.after || {}; sx.after[t] = await c.tab.evaluate(() => { const a = document.querySelector(".mobile-sticky-cta"); const cs = getComputedStyle(a); const r = a.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { banner: !!document.querySelector(".consent-banner"), visibility: cs.visibility, opacity: cs.opacity, onTop: !!top?.closest(".mobile-sticky-cta") }; });
    if (t === "light") await shot(c.tab, `${t}-390-fr-sticky-cta-after-cookies.png`, { fullPage: false }, `CTA collant revenu après fermeture du bandeau, ${label(t)}, FR, 390 px`);
    await close(c);
  }
  const stack = sx.stack || {};
  const after = sx.after || {};
  const stackOk = stack.light?.banner && stack.light.visibility === "hidden" && stack.light.pointer === "none"
    && stack.dark?.banner && stack.dark.visibility === "visible" && stack.dark.covered >= 0.999 && stack.dark.onTop === "banner"
    && ["light", "dark"].every((t) => after[t] && !after[t].banner && after[t].visibility === "visible" && after[t].opacity === "1" && after[t].onTop);
  check("F3", "mobile sticky CTA (390 px): shown after the hero, ≥ 44 px, Light primary indigo; with the cookie banner open: hidden in Light (owner decision), unchanged in Dark (entirely under the banner); back in both themes once the banner is closed; scroll progress --accent", !sx.length && stackOk,
    `${sx.join("; ") || "both themes"}; banner open: Light ${JSON.stringify(stack.light)}, Dark ${JSON.stringify(stack.dark)}; banner closed: Light ${JSON.stringify(after.light)}, Dark ${JSON.stringify(after.dark)}`);

  // Contrast (improved measure), blocking for every LOT 3 element measured above.
  const bad = measured.filter((i) => i.verdict === "confirmed" || i.verdict === "undetermined" || (i.verdict === undefined && i.ratio + 1e-6 < i.min));
  check("F4", "contrast of the footer, project window and sticky CTA in Light with the improved measure (M1–M3): 0 confirmed or undetermined", !bad.length,
    `${measured.length} element(s) reported by M0 or M1+M2 (others pass both), ${measured.filter((i) => i.method === "M3").length} arbitrated on screen${bad.length ? `; failing: ${[...new Set(bad.map((i) => `${i.state} ${i.where} "${i.text}" ${i.ratio}${i.px !== undefined ? `/${i.px}px` : ""}`))].slice(0, 8).join("; ")}` : ""}`);

  // Glass (step 2 scope).
  {
    const o = await open(P.origin, "/", { width: 1440, height: 900, seed: "light" });
    await o.tab.locator(".project-detail-button").first().scrollIntoViewIfNeeded(); await o.tab.locator(".project-detail-button").first().click(); await o.tab.waitForTimeout(150);
    const g = await o.tab.evaluate(() => [".footer", ".footer-contact-column", ".project-modal-overlay", ".project-modal", ".mobile-sticky-cta"].map((s) => { const e = document.querySelector(s); return e ? `${s}:${getComputedStyle(e).backdropFilter}` : `${s}:absent`; }));
    await close(o);
    const active = g.filter((x) => !/:none$|:absent$/.test(x));
    check("F5", "glass (step 2 scope): no backdrop-filter on the Light footer, project window and sticky CTA", !active.length, g.join(", "));
  }
  check("NET", "no request outside the local servers, no write request, no page error", net.blocked === 0 && net.writes === 0 && !pageErrors.length, `${net.blocked} blocked, ${net.writes} writes, ${pageErrors.length} page errors`);
  await Promise.all([P.close(), N.close()]); await browser.close();
  const minutes = Math.round((Date.now() - t0) / 600) / 100;
  const failed = results.filter((r) => !r.ok);
  await writeFile(join(out, "report-step2.json"), JSON.stringify({ results, measured: measured.map(({ fg, box, ...r }) => r), captures, minutes }, null, 2));
  await writeFile(join(out, "report-step2.md"), ["# LOT DL-THEME-03 — étape 2 : footer, fenêtre projet, CTA collant, barre de progression", "", `Build de prévisualisation local. Durée : ${minutes} min. ${failed.length ? `${failed.length} échec(s)` : "Tous les contrôles verts"}.`, "", "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|", ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), ""].join("\n"));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${minutes} min — ${captures.length} captures`);
  process.exit(failed.length ? 1 : 0);
}

// ---------- in-page helpers ----------
// Text contrast inside the given roots. Background: ancestors composited up to the first opaque layer; when none is
// opaque (translucent header), the worst of a white and a black page underneath is kept. Opacity of ancestors applies
// to the text. Non-text: the theme switch icons (currentColor) need 3:1.
const contrastIn = (tab, roots) => tab.evaluate((roots) => {
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const bgOf = (e) => {
    const layers = [];
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
      const cs = getComputedStyle(x);
      const stops = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));
      const c = parse(cs.backgroundColor);
      if (c && c.a === 1) return [layers.reduceRight((acc, l) => over(l, acc), c)];
      if (c && c.a > 0) layers.push(c);
      if (stops.length) layers.push({ ...stops.reduce((w, s) => (L(s) > L(w) ? s : w)), a: Math.max(...stops.map((s) => s.a)) });
      // Translucent chrome surface: what lies underneath varies with the scroll position, so it is not composited.
      if (x.matches(".navbar, .navbar-menu, .consent-banner, .consent-dialog") && ((c && c.a > 0) || stops.length)) break;
    }
    const bases = dark ? [{ r: 0, g: 0, b: 0, a: 1 }] : [{ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }];
    return bases.map((b) => layers.reduceRight((acc, l) => over(l, acc), b));
  };
  const opacity = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };
  const items = [];
  for (const e of document.querySelectorAll(roots)) {
    for (const el of [e, ...e.querySelectorAll("*")]) {
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || cs.visibility !== "visible" || cs.display === "none" || cs.clip !== "auto" && cs.position === "absolute") continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const icon = el.matches(".theme-toggle-button");
      if (!hasText && !icon) continue;
      const fg = parse(cs.color); if (!fg) continue;
      const o = opacity(el); const f = { ...fg, a: fg.a * o };
      const ratio = Math.min(...bgOf(el).map((b) => cr(over(f, b), b)));
      const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const min = hasText ? (large ? 3 : 4.5) : 3;
      items.push({ where: `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`, text: (el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30), ratio: Math.round(ratio * 100) / 100, min, kind: hasText ? "text" : "icon" });
    }
  }
  return items;
}, roots);

const rect = (tab, sel) => tab.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }, sel);
const geometry = (tab, width) => tab.evaluate((width) => {
  const overflow = document.documentElement.scrollWidth - innerWidth;
  const h = document.querySelector(".navbar");
  const boxes = [...h.querySelectorAll(".navbar-brand, .navbar-menu > a, .navbar-cta, .lang-switcher, .theme-toggle")].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden").map((el) => { const r = el.getBoundingClientRect(); return { t: el.className.split(" ")[0] || el.textContent.trim().slice(0, 12), x: r.x, y: r.y, right: r.right, bottom: r.bottom, cy: r.y + r.height / 2, h: r.height }; });
  const issues = [];
  if (overflow > 0) issues.push(`page overflow ${overflow}px`);
  if (width > 1180) {
    for (const b of boxes) if (b.x < 0 || b.right > width) issues.push(`clipped ${b.t}`);
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) { const a = boxes[i], b = boxes[j]; if (Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1) issues.push(`overlap ${a.t}/${b.t}`); }
  }
  const lang = boxes.find((b) => b.t === "lang-switcher"), tog = boxes.find((b) => b.t === "theme-toggle");
  return { height: Math.round(h.getBoundingClientRect().height * 10) / 10, scrolled: h.classList.contains("is-scrolled"), issues, align: lang && tog ? Math.round(Math.abs(lang.cy - tog.cy) * 10) / 10 : null, langH: lang?.h, togH: tog?.h, togGap: lang && tog ? Math.round((tog.x - lang.right) * 10) / 10 : null };
}, width);
const compact = async (tab) => { await tab.evaluate(() => scrollTo(0, 420)); await tab.waitForFunction(() => document.querySelector(".navbar")?.classList.contains("is-scrolled"), null, { timeout: 3000 }).catch(() => {}); await tab.waitForTimeout(120); };
const top = async (tab) => { await tab.evaluate(() => scrollTo(0, 0)); await tab.waitForFunction(() => !document.querySelector(".navbar")?.classList.contains("is-scrolled"), null, { timeout: 3000 }).catch(() => {}); await tab.waitForTimeout(120); };

const WIDTHS = HEADER_ONLY ? [1440, 1280, 1208, 1200, 1196, 1180] : [1920, 1680, 1440, 1280, 1208, 1200, 1196, 1181, 1180, 768, 390, 320];
const COMPACT_SHOTS = HEADER_ONLY ? [1440, 1280, 1208, 1200, 1196] : [1440, 1181];

// ---------- H2: header geometry, both themes, FR / EN; captures of the header ----------
const geo = []; const geoIssues = []; const contrastItems = [];
for (const w of WIDTHS) for (const en of [false, true]) {
  const path = en ? "/en/" : "/";
  // Reference: normal build (production rendering, Dark, no switch).
  const ref = await open(N.origin, path, { width: w, height: height(w) });
  const refTop = await geometry(ref.tab, w); const refLang = await rect(ref.tab, ".lang-switcher");
  let refCompact = null; if (w > 1180) { await compact(ref.tab); refCompact = await geometry(ref.tab, w); if (HEADER_ONLY && !en && w !== 1440) await shot(ref.tab, `ref-dark-${w}-fr-header-compact.png`, { clip: { x: 0, y: 0, width: w, height: 130 } }, `Header compact à ${w} px, FR, production actuelle (build normal, Dark)`); }
  if (!en && w === 1440 && !HEADER_ONLY) { await top(ref.tab); await shot(ref.tab, "ref-dark-1440-fr-header.png", { clip: { x: 0, y: 0, width: w, height: 200 } }, "Production actuelle (build normal, Dark), header initial"); }
  await close(ref);
  for (const seed of ["light", "dark"]) {
    const o = await open(P.origin, path, { width: w, height: height(w), seed });
    const t = await theme(o.tab);
    const g = await geometry(o.tab, w); const lang = await rect(o.tab, ".lang-switcher");
    const row = { w, lang: en ? "en" : "fr", theme: t, top: g.height, refTop: refTop.height, align: g.align, langH: g.langH, togH: g.togH, gap: g.togGap, langShift: lang && refLang ? Math.round((lang.x - refLang.x) * 10) / 10 : null };
    const expect = w > 1180 ? 150 : 68;
    if (t !== seed) geoIssues.push(`${w} ${row.lang} ${seed}: data-theme=${t}`);
    if (Math.abs(g.height - expect) > 0.5) geoIssues.push(`${w} ${row.lang} ${t}: initial height ${g.height} (expected ${expect})`);
    if (Math.abs(g.height - refTop.height) > 0.5) geoIssues.push(`${w} ${row.lang} ${t}: initial height ${g.height} ≠ production ${refTop.height}`);
    for (const i of g.issues) geoIssues.push(`${w} ${row.lang} ${t} initial: ${i}`);
    if (w > 1180 && (g.align === null || g.align > 1)) geoIssues.push(`${w} ${row.lang} ${t}: FR/EN and switch not aligned (${g.align})`);
    if (w <= 1180 && !(await o.tab.locator(".theme-toggle").count())) geoIssues.push(`${w} ${row.lang} ${t}: switch missing`);
    // Switching theme moves nothing in the header.
    const before = await rect(o.tab, ".navbar"); const beforeLang = await rect(o.tab, ".lang-switcher");
    if (w > 1180) {
      await o.tab.locator(`.theme-toggle-button[aria-pressed="false"]`).click();
      const after = await rect(o.tab, ".navbar"); const afterLang = await rect(o.tab, ".lang-switcher");
      if (JSON.stringify(before) !== JSON.stringify(after) || JSON.stringify(beforeLang) !== JSON.stringify(afterLang)) geoIssues.push(`${w} ${row.lang} ${t}: header moved on theme change ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
      await o.tab.locator(`.theme-toggle-button[aria-pressed="false"]`).click();
      await o.tab.mouse.move(0, height(w) - 1);
    }
    if (w > 1180) {
      if (!HEADER_ONLY && (w === 1440 || w === 1181)) {
        await shot(o.tab, `${t}-${w}-${row.lang}-header.png`, { clip: { x: 0, y: 0, width: w, height: 200 } }, `Header initial, ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${row.lang.toUpperCase()}, ${w} px`);
      }
      if (!en && w === 1440) contrastItems.push(...(await contrastIn(o.tab, ".navbar")).map((x) => ({ ...x, state: `${t} 1440 initial` })));
      await compact(o.tab);
      const c = await geometry(o.tab, w);
      row.compact = c.height; row.refCompact = refCompact.height;
      if (!c.scrolled) geoIssues.push(`${w} ${row.lang} ${t}: compact state not reached`);
      if (c.height > 120) geoIssues.push(`${w} ${row.lang} ${t}: compact height ${c.height} > 120`);
      for (const i of c.issues) geoIssues.push(`${w} ${row.lang} ${t} compact: ${i}`);
      if (c.align === null || c.align > 1) geoIssues.push(`${w} ${row.lang} ${t} compact: FR/EN and switch not aligned (${c.align})`);
      const single = await o.tab.evaluate(() => [...document.querySelectorAll(".theme-toggle button")].filter((b) => b.getClientRects().length).map((b) => b.className).join(","));
      if (single !== "theme-toggle-switch") geoIssues.push(`${w} ${row.lang} ${t} compact: visible switch buttons "${single}"`);
      row.compactGap = await o.tab.evaluate(() => getComputedStyle(document.querySelector(".navbar-menu")).columnGap);
      if (row.compactGap !== "8px") geoIssues.push(`${w} ${row.lang} ${t} compact: link gap ${row.compactGap}`);
      if (COMPACT_SHOTS.includes(w) && (!en || w === 1200 || w === 1280)) await shot(o.tab, `${t}-${w}-${row.lang}-header-compact.png`, { clip: { x: 0, y: 0, width: w, height: 130 } }, `Header compact (après défilement), ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${row.lang.toUpperCase()}, ${w} px`);
      if (!en && w === 1440) contrastItems.push(...(await contrastIn(o.tab, ".navbar")).map((x) => ({ ...x, state: `${t} 1440 compact` })));
    } else if (w === 390 || w === 768) {
      await shot(o.tab, `${t}-${w}-${row.lang}-header.png`, { clip: { x: 0, y: 0, width: w, height: 100 } }, `Header mobile fermé, ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${row.lang.toUpperCase()}, ${w} px`);
    }
    geo.push(row);
    await close(o);
  }
}
check("H2", `header geometry in both themes, FR/EN, ${WIDTHS.join(" / ")} px: initial 150 / 68 px as in production, compact ≤ 120 px, no overlap or overflow, FR/EN and switch aligned, nothing moves on theme change`, !geoIssues.length,
  `${geo.length} renders; ${geoIssues.length ? geoIssues.slice(0, 8).join("; ") : "all equal to production"}`);

// ---------- H2b: compact header, width by width (1181 → 1320 px): same number of rows as production? ----------
const scan = {};
for (const en of [false, true]) for (const [S, name, seed] of [[N, "production", "dark"], [P, "dark", "dark"], [P, "light", "light"]]) {
  const o = await open(S.origin, en ? "/en/" : "/", { width: 1320, height: 820, seed });
  await compact(o.tab);
  const heights = {};
  for (let w = 1181; w <= 1320; w += 1) { await o.tab.setViewportSize({ width: w, height: 820 }); heights[w] = await o.tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(Math.round(document.querySelector(".navbar").getBoundingClientRect().height))))); }
  scan[`${en ? "en" : "fr"}-${name}`] = heights;
  if (!en) {
    await o.tab.setViewportSize({ width: 1280, height: 820 }); await o.tab.waitForTimeout(80);
    await shot(o.tab, `${name === "production" ? "ref-dark" : name}-1280-fr-header-compact.png`, { clip: { x: 0, y: 0, width: 1280, height: 130 } }, `Header compact à 1280 px, FR, ${name === "production" ? "production actuelle (build normal, Dark)" : name === "light" ? "Light" : "Dark (prévisualisation)"}`);
  }
  await close(o);
}
const ranges = (a, b) => { const out = []; let start = null; for (let w = 1181; w <= 1321; w += 1) { const d = w <= 1320 && a[w] !== b[w]; if (d && start === null) start = w; if (!d && start !== null) { out.push(start === w - 1 ? `${start}` : `${start}–${w - 1}`); start = null; } } return out; };
const scanDiff = [];
for (const lang of ["fr", "en"]) for (const t of ["dark", "light"]) { const r = ranges(scan[`${lang}-production`], scan[`${lang}-${t}`]); if (r.length) scanDiff.push(`${lang.toUpperCase()} ${t}: ${r.join(", ")} px (${scan[`${lang}-${t}`][Number(r[0].split("–")[0])]} px instead of ${scan[`${lang}-production`][Number(r[0].split("–")[0])]} px)`); }
check("H2b", "compact header, 1181 → 1320 px step 1 px: same height as production at every width", !scanDiff.length, scanDiff.join("; ") || "identical at the 140 widths, FR and EN");

// ---------- H1c: compact single switch, accessibility (FR / EN, both themes, 1440 and 1280 px) ----------
const h1c = [];
for (const [path, en] of [["/", false], ["/en/", true]]) for (const seed of ["dark", "light"]) for (const w of [1440, 1280]) {
  const o = await open(P.origin, path, { width: w, height: 820, seed });
  const tab = o.tab; const tag = `${w} ${en ? "en" : "fr"} ${seed}`;
  await compact(tab);
  const action = (t) => (en ? (t === "light" ? "Switch to the light theme" : "Switch to the dark theme") : t === "light" ? "Passer au thème clair" : "Passer au thème sombre");
  const other = seed === "light" ? "dark" : "light";
  const sw = await tab.evaluate(() => { const b = document.querySelector(".theme-toggle-switch"); return { name: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), tip: b.dataset.tooltip, visible: !!b.getClientRects().length }; });
  if (!sw.visible || sw.name !== action(other) || sw.pressed !== null || sw.tip !== action(other)) h1c.push(`${tag}: ${JSON.stringify(sw)}`);
  await tab.locator(".lang-switcher-link").last().focus();
  await tab.keyboard.press("Tab");
  const focused = await tab.evaluate(() => ({ cls: document.activeElement.className, tip: getComputedStyle(document.activeElement, "::after").visibility, ring: getComputedStyle(document.activeElement).boxShadow, outline: getComputedStyle(document.activeElement).outlineStyle }));
  if (focused.cls !== "theme-toggle-switch" || focused.tip !== "visible") h1c.push(`${tag}: Tab after FR/EN → ${focused.cls}, tooltip ${focused.tip}`);
  if (seed === "light" && !/0px 0px 0px 6px/.test(focused.ring)) h1c.push(`${tag}: Light focus ring ${focused.ring}`);
  if (seed === "dark" && focused.outline !== "solid") h1c.push(`${tag}: Dark focus outline ${focused.outline}`);
  if (w === 1440 && !en) await shot(tab, `${seed}-1440-fr-compact-switch-focus.png`, { clip: { x: 840, y: 0, width: 600, height: 110 } }, `Header compact, ${seed === "light" ? "Light" : "Dark (prévisualisation)"} : focus clavier sur l’icône unique, info-bulle de l’action`);
  if (w === 1440 && !en) contrastItems.push(...(await contrastIn(tab, ".theme-toggle")).map((x) => ({ ...x, state: `${seed} 1440 compact switch` })));
  await tab.keyboard.press("Enter");
  const after = await tab.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), name: document.querySelector(".theme-toggle-switch").getAttribute("aria-label"), live: document.querySelector(".theme-toggle [aria-live]").textContent, focus: document.activeElement.className }));
  const onText = en ? (other === "light" ? "Light theme on" : "Dark theme on") : other === "light" ? "Thème clair activé" : "Thème sombre activé";
  if (after.theme !== other || after.name !== action(seed) || after.live !== onText || after.focus !== "theme-toggle-switch") h1c.push(`${tag}: Enter → ${JSON.stringify(after)}`);
  await top(tab);
  const back = await tab.evaluate(() => [...document.querySelectorAll(".theme-toggle button")].filter((b) => b.getClientRects().length).map((b) => `${b.className.split(" ")[0]}:${b.getAttribute("aria-pressed")}`).join(","));
  const expectBack = other === "light" ? "theme-toggle-button:false,theme-toggle-button:true" : "theme-toggle-button:true,theme-toggle-button:false";
  if (back !== expectBack) h1c.push(`${tag}: back to the initial header → ${back}`);
  await close(o);
}
{
  const weak = contrastItems.filter((x) => /compact switch/.test(x.state) && x.ratio + 1e-6 < x.min);
  check("H1c", "compact desktop header: a single icon button named by its action (no aria-pressed), reached by Tab after FR/EN, tooltip and focus ring, Enter switches and announces, icon ≥ 3:1; two buttons again at the top", !h1c.length && !weak.length,
    h1c.concat(weak.map((x) => `${x.state} ${x.ratio}:1`)).join("; ") || "FR/EN × Dark/Light × 1440/1280 px");
}

if (!HEADER_ONLY) {
// ---------- H1: switch accessibility; tooltip; focus ring ----------
const h1 = [];
for (const [path, en] of [["/", false], ["/en/", true]]) {
  const o = await open(P.origin, path, { width: 1440, height: 900, seed: "dark" });
  const tab = o.tab;
  const info = await tab.evaluate(() => { const g = document.querySelector(".theme-toggle"); const live = g?.querySelector("[aria-live]"); return { role: g?.getAttribute("role"), label: g?.getAttribute("aria-label"), buttons: [...(g?.querySelectorAll("button") ?? [])].map((b) => ({ name: b.textContent.trim(), pressed: b.getAttribute("aria-pressed"), type: b.type })), live: live?.getAttribute("aria-live"), liveText: live?.textContent ?? null }; });
  const names = en ? ["Dark theme", "Light theme"] : ["Thème sombre", "Thème clair"];
  if (info.role !== "group" || info.label !== (en ? "Display theme" : "Thème d’affichage")) h1.push(`${path}: group ${info.role}/${info.label}`);
  if (JSON.stringify(info.buttons.map((b) => b.name)) !== JSON.stringify(names)) h1.push(`${path}: names ${info.buttons.map((b) => b.name)}`);
  if (info.buttons.some((b) => b.type !== "button")) h1.push(`${path}: button type`);
  if (info.buttons.map((b) => b.pressed).join() !== "true,false") h1.push(`${path}: aria-pressed on load ${info.buttons.map((b) => b.pressed)}`);
  if (info.live !== "polite" || info.liveText !== "") h1.push(`${path}: live region on load "${info.liveText}"`);
  // Keyboard: Tab from the language switcher reaches the two buttons; Enter, then Space.
  await tab.locator(".lang-switcher-link").last().focus();
  await tab.keyboard.press("Tab");
  const first = await tab.evaluate(() => document.activeElement?.textContent.trim());
  await tab.keyboard.press("Tab");
  const second = await tab.evaluate(() => document.activeElement?.textContent.trim());
  if (first !== names[0] || second !== names[1]) h1.push(`${path}: tab order ${first} → ${second}`);
  const tip = await tab.evaluate(() => { const s = getComputedStyle(document.activeElement, "::after"); return { text: s.content, visible: s.visibility, focusRing: getComputedStyle(document.activeElement).boxShadow }; });
  if (tip.visible !== "visible" || !/Passer au thème clair|Switch to the light theme/.test(tip.text)) h1.push(`${path}: tooltip on focus ${tip.visible} ${tip.text}`);
  if (!en) await shot(tab, "dark-1440-fr-switch-focus.png", { clip: { x: 900, y: 0, width: 540, height: 130 } }, "Dark (prévisualisation) : focus clavier sur « Thème clair », info-bulle de l’action");
  await tab.keyboard.press("Enter");
  const afterEnter = await tab.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), pressed: [...document.querySelectorAll(".theme-toggle button")].map((b) => b.getAttribute("aria-pressed")).join(), live: document.querySelector(".theme-toggle [aria-live]").textContent, stored: localStorage.getItem("dl-theme") }));
  if (afterEnter.theme !== "light" || afterEnter.pressed !== "false,true" || afterEnter.live !== (en ? "Light theme on" : "Thème clair activé") || afterEnter.stored !== "light") h1.push(`${path}: Enter → ${JSON.stringify(afterEnter)}`);
  const ring = await tab.evaluate(() => getComputedStyle(document.activeElement).boxShadow);
  if (!/0px 0px 0px 6px/.test(ring)) h1.push(`${path}: Light focus ring ${ring}`);
  const tip2 = await tab.evaluate(() => getComputedStyle(document.activeElement, "::after").content);
  if (!/actif|\(on\)/.test(tip2)) h1.push(`${path}: tooltip of the current theme ${tip2}`);
  if (!en) await shot(tab, "light-1440-fr-switch-focus.png", { clip: { x: 900, y: 0, width: 540, height: 130 } }, "Light : focus clavier sur « Thème clair » (actif), double anneau et info-bulle d’état");
  await tab.keyboard.press("Shift+Tab");
  await tab.keyboard.press("Space");
  const afterSpace = await tab.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), live: document.querySelector(".theme-toggle [aria-live]").textContent }));
  if (afterSpace.theme !== "dark" || afterSpace.live !== (en ? "Dark theme on" : "Thème sombre activé")) h1.push(`${path}: Space → ${JSON.stringify(afterSpace)}`);
  if (!en) {
    // Hover tooltip, Light, not focused.
    await tab.locator(".theme-toggle-button").last().click();
    await tab.evaluate(() => document.activeElement.blur());
    await tab.locator(".theme-toggle-button").first().hover();
    await shot(tab, "light-1440-fr-switch-hover.png", { clip: { x: 900, y: 0, width: 540, height: 130 } }, "Light : survol de « Thème sombre », info-bulle de l’action");
  }
  await close(o);
}
check("H1", "switch: group and names FR/EN, aria-pressed, Tab order after FR/EN, Enter and Space, one polite announcement (none on load), tooltip on focus and hover, Light focus ring", !h1.length, h1.join("; ") || "FR and EN at 1440 px");

// ---------- H3: persistence, no flash, two tabs ----------
{
  const issues = [];
  const o = await open(P.origin, "/", { width: 1440, height: 900, seed: "none" });
  if ((await theme(o.tab)) !== "light") issues.push(`default ${await theme(o.tab)}`);
  await o.tab.locator(".theme-toggle-button").first().click();
  const other = await o.tab.context().newPage();
  await other.goto(P.origin + "/en/", { waitUntil: "load" });
  const firstPaint = await other.evaluate(() => document.documentElement.getAttribute("data-theme"));
  if (firstPaint !== "dark") issues.push(`stored Dark not applied on load: ${firstPaint}`);
  await o.tab.locator(".theme-toggle-button").last().click();
  await other.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light", null, { timeout: 3000 }).catch(() => issues.push("other tab not synced"));
  const pressed = await other.evaluate(() => [...document.querySelectorAll(".theme-toggle button")].map((b) => b.getAttribute("aria-pressed")).join());
  if (pressed !== "false,true") issues.push(`other tab aria-pressed ${pressed}`);
  const raw = await (await fetch(P.origin + "/")).text();
  const inline = raw.indexOf("dl-theme") > -1 && raw.indexOf("dl-theme") < raw.indexOf("<link");
  if (!inline) issues.push("anti-flash script not before the stylesheet");
  await other.reload({ waitUntil: "commit" });
  const early = await other.evaluate(() => document.documentElement.getAttribute("data-theme"));
  if (early !== "light") issues.push(`reload: data-theme at commit ${early}`);
  await close(o);
  check("H3", "persistence: Light by default, choice kept on reload (set before the stylesheet), synced across tabs with aria-pressed", !issues.length, issues.join("; ") || "default Light, reload, second tab");
}

// ---------- H4: mobile menu, both themes ----------
const h4 = [];
for (const w of [1180, 768, 390]) for (const seed of ["light", "dark"]) for (const en of [false, true]) {
  if (en && w !== 390) continue;
  const o = await open(P.origin, en ? "/en/" : "/", { width: w, height: height(w), seed });
  const tab = o.tab; const t = await theme(tab); const tag = `${w} ${en ? "en" : "fr"} ${t}`;
  await tab.locator(".navbar-burger").click();
  await tab.waitForTimeout(80);
  const st = await tab.evaluate(() => { const m = document.querySelector(".navbar-menu"); const cs = getComputedStyle(m); const tb = [...document.querySelectorAll(".theme-toggle-button")].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, label: getComputedStyle(b.querySelector(".theme-toggle-label")).position }; }); const sr = document.querySelector(".navbar-frame"); return { open: document.querySelector(".navbar").classList.contains("is-menu-open"), visible: cs.visibility, bg: cs.backgroundColor, blur: cs.backdropFilter, tb, scrim: getComputedStyle(sr, "::before").backgroundColor, scrimContent: getComputedStyle(sr, "::before").content }; });
  if (!st.open || st.visible !== "visible") h4.push(`${tag}: menu not open`);
  if (st.tb.some((b) => b.h < 44)) h4.push(`${tag}: switch target ${st.tb.map((b) => b.h)}`);
  if (st.tb.some((b) => b.label !== "static")) h4.push(`${tag}: switch label hidden`);
  if (t === "light" && (!/rgb\(240, 243, 249\)/.test(st.bg) || (st.blur && st.blur !== "none"))) h4.push(`${tag}: panel ${st.bg} ${st.blur}`);
  if (t === "light" && !/rgba\(18, 21, 53, 0\.35\)/.test(st.scrim)) h4.push(`${tag}: scrim ${st.scrim}`);
  if (t === "dark" && st.scrimContent !== "none") h4.push(`${tag}: scrim present in Dark`);
  // Order: links, CTA, FR, EN, switch (walk from the burger).
  await tab.locator(".navbar-burger").focus();
  const order = [];
  for (let i = 0; i < 14; i += 1) { await tab.keyboard.press("Tab"); order.push(await tab.evaluate(() => { const a = document.activeElement; return a.closest(".theme-toggle") ? "theme" : a.closest(".lang-switcher") ? "lang" : a.classList.contains("navbar-cta") ? "cta" : a.closest(".navbar-menu") ? "link" : "out"; })); }
  const seq = order.join(" ").replace(/(\w+)( \1)+/g, "$1");
  if (!seq.startsWith("link cta lang theme")) h4.push(`${tag}: order ${seq}`);
  if (w === 390 || (w === 768 && !en)) {
    await tab.evaluate(() => document.activeElement.blur());
    await shot(tab, `${t}-${w}-${en ? "en" : "fr"}-menu.png`, { fullPage: false }, `Menu mobile ouvert, ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${en ? "EN" : "FR"}, ${w} px`);
  }
  if (w === 390 && !en) contrastItems.push(...(await contrastIn(tab, ".navbar")).map((x) => ({ ...x, state: `${t} 390 menu` })));
  await tab.keyboard.press("Escape");
  await tab.waitForTimeout(60);
  if (await tab.evaluate(() => document.querySelector(".navbar").classList.contains("is-menu-open"))) h4.push(`${tag}: Escape did not close`);
  await close(o);
}
// Production reference of the menu, for the board.
{ const o = await open(N.origin, "/", { width: 390, height: 844 }); await o.tab.locator(".navbar-burger").click(); await o.tab.waitForTimeout(80); await shot(o.tab, "ref-dark-390-fr-menu.png", { fullPage: false }, "Production actuelle (build normal, Dark), menu mobile ouvert"); await close(o); }
check("H4", "mobile menu at 1180 / 768 / 390 px, both themes: opens, order links → CTA → FR/EN → switch, labelled switch ≥ 44 px, opaque Light panel and scrim, Escape closes", !h4.length, h4.join("; ") || "10 renders");

// ---------- H6: locked routes ----------
{
  const issues = [];
  for (const path of ["/design-system", "/login"]) {
    const o = await open(P.origin, path, { width: 1440, height: 900, seed: "light" });
    const s = await o.tab.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), toggle: document.querySelectorAll(".theme-toggle").length }));
    if (s.theme !== "dark" || s.toggle) issues.push(`${path}: ${JSON.stringify(s)}`);
    await close(o);
  }
  check("H6", "locked routes /design-system and /login: Dark, no switch", !issues.length, issues.join("; ") || "both Dark, no switch");
}

// ---------- H7: cookie banner and dialog, both themes ----------
const h7 = [];
const BUTTON_PROPS = ["backgroundColor", "color", "borderTopColor", "borderTopWidth", "borderRadius", "fontSize", "fontWeight", "boxShadow", "height"];
for (const seed of ["light", "dark"]) for (const w of [1440, 390]) for (const en of [false, true]) {
  if (en && w !== 1440) continue;
  const o = await open(P.prodOrigin, en ? "/en/" : "/", { width: w, height: height(w), seed, refuseConsent: false });
  const tab = o.tab; const t = await theme(tab); const tag = `${w} ${en ? "en" : "fr"} ${t}`;
  const banner = tab.locator(".consent-banner");
  if (!(await banner.count())) { h7.push(`${tag}: banner not shown`); await close(o); continue; }
  const styles = (scope) => tab.evaluate(([scope, props]) => [...document.querySelectorAll(`${scope} .consent-button`)].filter((b) => b.getClientRects().length).map((b) => { const cs = getComputedStyle(b); return props.map((p) => (p === "height" ? Math.round(b.getBoundingClientRect().height) : cs[p])).join("|"); }), [scope, BUTTON_PROPS]);
  const bs = await styles(".consent-banner");
  if (bs.length !== 3 || new Set(bs).size !== 1) h7.push(`${tag}: banner buttons differ ${[...new Set(bs)].join(" / ")}`);
  const surf = await tab.evaluate(() => { const cs = getComputedStyle(document.querySelector(".consent-banner")); return { bg: cs.backgroundColor, blur: cs.backdropFilter }; });
  if (t === "light" && surf.bg !== "rgb(255, 255, 255)") h7.push(`${tag}: banner ${surf.bg}`);
  await shot(tab, `${t}-${w}-${en ? "en" : "fr"}-cookies-banner.png`, { fullPage: false }, `Bandeau cookies, ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${en ? "EN" : "FR"}, ${w} px`);
  if (!en) contrastItems.push(...(await contrastIn(tab, ".consent-banner")).map((x) => ({ ...x, state: `${t} ${w} cookie banner` })));
  await tab.getByRole("button", { name: /Personnaliser|Customize|Customise/ }).first().click();
  await tab.waitForTimeout(80);
  const dlg = await tab.evaluate(() => { const d = document.querySelector(".consent-dialog"); return { open: d?.open, bg: d && getComputedStyle(d).backgroundColor, backdrop: d && getComputedStyle(d, "::backdrop").backgroundColor }; });
  if (!dlg.open) h7.push(`${tag}: dialog not open`);
  if (t === "light" && (dlg.bg !== "rgb(255, 255, 255)" || dlg.backdrop !== "rgba(18, 21, 53, 0.45)")) h7.push(`${tag}: dialog ${dlg.bg} backdrop ${dlg.backdrop}`);
  if (t === "dark" && dlg.backdrop !== "rgba(4, 0, 10, 0.72)") h7.push(`${tag}: Dark backdrop changed ${dlg.backdrop}`);
  const ds = await styles(".consent-dialog");
  if (new Set(ds).size > 1) h7.push(`${tag}: dialog buttons differ ${[...new Set(ds)].join(" / ")}`);
  await shot(tab, `${t}-${w}-${en ? "en" : "fr"}-cookies-dialog.png`, { fullPage: false }, `Dialogue des préférences cookies, ${t === "light" ? "Light" : "Dark (prévisualisation)"}, ${en ? "EN" : "FR"}, ${w} px`);
  if (!en) contrastItems.push(...(await contrastIn(tab, ".consent-dialog")).map((x) => ({ ...x, state: `${t} ${w} cookie dialog` })));
  await close(o);
}
{ const o = await open(N.prodOrigin, "/", { width: 1440, height: 900, refuseConsent: false }); if (await o.tab.locator(".consent-banner").count()) await shot(o.tab, "ref-dark-1440-fr-cookies-banner.png", { fullPage: false }, "Production actuelle (build normal, Dark), bandeau cookies"); await close(o); }
check("H7", "cookies in both themes, FR/EN: banner and dialog shown, the three buttons have identical computed styles, Light surface white, ::backdrop rgba(18,21,53,.45); Dark unchanged", !h7.length, h7.join("; ") || "6 renders, banner and dialog");

// Audit page: header variant (CTA "Besoin d’aide ?").
for (const seed of ["light", "dark"]) {
  const o = await open(P.origin, "/audit-site-web/", { width: 1440, height: 900, seed });
  contrastItems.push(...(await contrastIn(o.tab, ".navbar")).map((x) => ({ ...x, state: `${seed} 1440 audit page` })));
  if (seed === "light") await shot(o.tab, "light-1440-fr-header-audit.png", { clip: { x: 0, y: 0, width: 1440, height: 200 } }, "Header initial, Light, page Audit (CTA « Besoin d’aide ? »)");
  await close(o);
}

// ---------- H5 (step 1 scope): contrast of the header, menu and cookie interfaces, both themes ----------
{
  const weakAll = contrastItems.filter((x) => x.ratio + 1e-6 < x.min);
  const isSwitch = (x) => /theme-toggle/.test(x.where);
  const weak = weakAll.filter((x) => x.state.startsWith("light") || isSwitch(x));
  const darkExisting = [...new Set(weakAll.filter((x) => !weak.includes(x)).map((x) => `${x.where} "${x.text}" ${x.ratio}:1`))];
  const light = contrastItems.filter((x) => x.state.startsWith("light"));
  const minOf = (arr, k) => (arr.filter((x) => x.kind === k).length ? Math.min(...arr.filter((x) => x.kind === k).map((x) => x.ratio)) : "-");
  check("H5", "contrast (step 1 scope: header initial / compact, mobile menu, cookie banner and dialog), both themes: text ≥ 4.5:1 (3:1 large), switch icons ≥ 3:1 (Dark: only the switch is new and blocking; existing Dark elements are reported, unchanged)", !weak.length,
    `${contrastItems.length} measures; Light min ${minOf(light, "text")}:1 text, ${minOf(light, "icon")}:1 icons; Dark min ${minOf(contrastItems.filter((x) => x.state.startsWith("dark")), "text")}:1 text${weak.length ? `; weak: ${weak.slice(0, 10).map((x) => `${x.state} ${x.where} "${x.text}" ${x.ratio}`).join("; ")}` : ""}${darkExisting.length ? `; existing Dark, unchanged: ${darkExisting.join(", ")}` : ""}`);
}

// ---------- H10 (step 1 scope) and H11 ----------
{
  const o = await open(P.prodOrigin, "/", { width: 390, height: 844, seed: "light", refuseConsent: false });
  await o.tab.locator(".navbar-burger").click();
  const glass = await o.tab.evaluate(() => [".navbar", ".navbar-menu", ".consent-banner", ".theme-toggle", ".lang-switcher"].map((s) => { const e = document.querySelector(s); return e ? `${s}:${getComputedStyle(e).backdropFilter}` : `${s}:absent`; }));
  await close(o);
  const o2 = await open(P.origin, "/", { width: 1440, height: 900, seed: "light" });
  const g2 = await o2.tab.evaluate(() => [".navbar", ".lang-switcher", ".theme-toggle"].map((s) => `${s}:${getComputedStyle(document.querySelector(s)).backdropFilter}`));
  await o2.tab.locator(".navbar-menu > a").first().hover();
  const motion = await o2.tab.evaluate(() => { const a = document.querySelector(".navbar-menu > a"); const cta = document.querySelector(".navbar-cta"); return { link: getComputedStyle(a).transform, linkT: getComputedStyle(a).transitionDuration, cta: getComputedStyle(cta).transitionDuration }; });
  await close(o2);
  const active = [...glass, ...g2].filter((x) => !/:none$|:absent$/.test(x));
  check("H10", "glass (step 1 scope): no backdrop-filter on the Light header, menu, switches and cookie banner", !active.length, active.join(", ") || [...glass, ...g2].join(", "));
  check("H11", "reduced motion (Light): hovered link not lifted, no transition on links and CTA", motion.link === "none" && /^0s/.test(motion.linkT) && /^0s/.test(motion.cta), JSON.stringify(motion));
}

}

check("NET", "no request outside the local servers, no write request, no page error", net.blocked === 0 && net.writes === 0 && !pageErrors.length, `${net.blocked} blocked, ${net.writes} writes, ${pageErrors.length} page errors${pageErrors.length ? `: ${[...new Set(pageErrors)].slice(0, 3).join(" | ")}` : ""}`);

await Promise.all([P.close(), N.close()]);
await browser.close();

// ---------- report and board ----------
const minutes = Math.round((Date.now() - t0) / 600) / 100;
const failed = results.filter((r) => !r.ok);
const suffix = HEADER_ONLY ? "-header" : "";
await writeFile(join(out, `report${suffix}.json`), JSON.stringify({ results, geo, contrast: contrastItems, captures, minutes }, null, 2));
const md = [
  HEADER_ONLY ? "# LOT DL-THEME-03 — étape 1, header corrigé (option C) : contrôles ciblés" : "# LOT DL-THEME-03 — étape 1 : sélecteur, header, menu mobile, cookies", "",
  `Build de prévisualisation local (jamais publié). Durée : ${minutes} min. Résultat : ${failed.length ? `${failed.length} échec(s)` : "tous les contrôles verts"}.`, "",
  "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), "",
  "## Géométrie du header (hauteurs en px ; production = build normal, Dark)", "",
  "| Largeur | Langue | Thème | Initial | Production | Compact | Production | Espacement des liens (compact) | Écart FR/EN–thème (centres) | Décalage de FR/EN vs production |", "|---|---|---|---|---|---|---|---|---|---|",
  ...geo.map((g) => `| ${g.w} | ${g.lang} | ${g.theme} | ${g.top} | ${g.refTop} | ${g.compact ?? "—"} | ${g.refCompact ?? "—"} | ${g.compactGap ?? "—"} | ${g.align ?? "—"} | ${g.langShift ?? "—"} |`), "",
  "## Contrastes mesurés (minimum par état)", "",
  "| État | Mesures | Texte min | Icônes min |", "|---|---|---|---|",
  ...[...new Set(contrastItems.map((x) => x.state))].map((s) => { const a = contrastItems.filter((x) => x.state === s); const m = (k) => (a.some((x) => x.kind === k) ? Math.min(...a.filter((x) => x.kind === k).map((x) => x.ratio)) : "—"); return `| ${s} | ${a.length} | ${m("text")} | ${m("icon")} |`; }), "",
];
await writeFile(join(out, `report${suffix}.md`), md.join("\n"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const groups = [
  ["Header desktop", (f) => /-(1440|1280|1181)-.*header(-compact)?\.png$/.test(f) && !f.startsWith("ref")],
  ["Sélecteur : focus clavier et survol", (f) => /switch/.test(f)],
  ["Header mobile fermé", (f) => /-(390|768)-.*-header\.png$/.test(f)],
  ["Menu mobile ouvert", (f) => /menu\.png$/.test(f) && !f.startsWith("ref")],
  ["Cookies : bandeau", (f) => /cookies-banner/.test(f) && !f.startsWith("ref")],
  ["Cookies : dialogue des préférences", (f) => /cookies-dialog/.test(f)],
  ["Production actuelle (référence Dark, build normal)", (f) => f.startsWith("ref")],
];
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>LOT 3, étape 1 — revue visuelle</title><style>
body{margin:0;padding:32px;font:15px/1.5 system-ui,sans-serif;background:#e9ecf2;color:#121535}h1{font-size:24px;margin:0 0 6px}h2{font-size:18px;margin:36px 0 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:18px}figure{margin:0;background:#fff;border:1px solid #d5dbe7;border-radius:10px;padding:10px}
figure img{display:block;max-width:100%;height:auto;border:1px solid #d5dbe7}figcaption{font-size:13px;margin-top:8px;color:#363a57}.wide{grid-column:1/-1}p.note{max-width:900px}</style></head><body>
<h1>LOT DL-THEME-03, étape 1 : sélecteur, header, menu mobile, cookies</h1>
<p class="note">Build de prévisualisation local, jamais publié. « Dark (prévisualisation) » montre le Dark actuel avec le sélecteur, tel qu'il sera au LOT 7 ; la production actuelle n'a pas de sélecteur (référence en bas). Le Hero, le footer et les pages restent hors de cette étape. Résultats : <a href="../report.md">report.md</a>.</p>
${groups.map(([title, test]) => { const list = captures.filter((c) => test(c.file)); return list.length ? `<h2>${esc(title)}</h2><div class="grid">${list.map((c) => `<figure class="${/1440|1280|1181/.test(c.file) && /header/.test(c.file) ? "wide" : ""}"><img src="../captures/${c.file}" alt=""><figcaption>${esc(c.note)}</figcaption></figure>`).join("")}</div>` : ""; }).join("\n")}
</body></html>`;
await mkdir(join(out, "revue"), { recursive: true });
if (!HEADER_ONLY) await writeFile(join(out, "revue", "planche-etape-1.html"), html);
else {
  // Short board: corrected header (new captures) + mobile menu and cookies (captures of the full step-1 run, unchanged parts).
  const fig = (file, note, wide = false) => `<figure class="${wide ? "wide" : ""}"><img src="../captures/${file}" alt=""><figcaption>${esc(note)}</figcaption></figure>`;
  const fresh = (test) => captures.filter((c) => test(c.file)).map((c) => fig(c.file, c.note, /header/.test(c.file))).join("");
  const reused = (list) => list.map(([f, n, w]) => fig(f, `${n} (capture de l’étape 1, élément inchangé)`, w)).join("");
  const scanRows = Object.entries(scan).map(([k, v]) => [k, [1181, 1196, 1197, 1200, 1208, 1209, 1210, 1244, 1280, 1281, 1320].map((w) => v[w]).join(" / ")]);
  const board = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>LOT 3, étape 1 — header corrigé</title><style>
body{margin:0;padding:32px;font:15px/1.5 system-ui,sans-serif;background:#e9ecf2;color:#121535}h1{font-size:24px;margin:0 0 6px}h2{font-size:18px;margin:36px 0 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:18px}figure{margin:0;background:#fff;border:1px solid #d5dbe7;border-radius:10px;padding:10px}
figure img{display:block;max-width:100%;height:auto;border:1px solid #d5dbe7}figcaption{font-size:13px;margin-top:8px;color:#363a57}.wide{grid-column:1/-1}p.note{max-width:900px}
table{border-collapse:collapse;background:#fff;font-size:13px}td,th{border:1px solid #d5dbe7;padding:4px 8px;text-align:left}</style></head><body>
<h1>LOT DL-THEME-03, étape 1 : header corrigé (option C), menu mobile, cookies</h1>
<p class="note">Build de prévisualisation local, jamais publié. Header compact desktop : une seule icône (l’action), liens espacés de 8 px au lieu de 12 px, uniquement quand le sélecteur existe. Le Dark public (build normal) est inchangé. Contrôles : <a href="../report-header.md">report-header.md</a>.</p>
<h2>Header compact corrigé, Light et Dark, avec la production actuelle</h2><div class="grid">${fresh((f) => /header-compact/.test(f))}</div>
<h2>Hauteur du header compact par largeur (px) : 1181 / 1196 / 1197 / 1200 / 1208 / 1209 / 1210 / 1244 / 1280 / 1281 / 1320</h2>
<table><tr><th>Langue et build</th><th>Hauteurs</th></tr>${scanRows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
<h2>Icône unique : focus clavier et info-bulle</h2><div class="grid">${fresh((f) => /compact-switch-focus/.test(f))}</div>
<h2>Header initial (inchangé)</h2><div class="grid">${reused([["light-1440-fr-header.png", "Header initial, Light, FR, 1440 px", true], ["dark-1440-fr-header.png", "Header initial, Dark (prévisualisation), FR, 1440 px", true]])}</div>
<h2>Menu mobile (inchangé)</h2><div class="grid">${reused([["light-390-fr-menu.png", "Menu mobile, Light, FR, 390 px"], ["dark-390-fr-menu.png", "Menu mobile, Dark (prévisualisation), FR, 390 px"], ["light-390-en-menu.png", "Menu mobile, Light, EN, 390 px"]])}</div>
<h2>Cookies (inchangés)</h2><div class="grid">${reused([["light-1440-fr-cookies-banner.png", "Bandeau cookies, Light, FR, 1440 px"], ["dark-1440-fr-cookies-banner.png", "Bandeau cookies, Dark (prévisualisation), FR, 1440 px"], ["light-1440-fr-cookies-dialog.png", "Dialogue des préférences, Light, FR, 1440 px"], ["dark-1440-fr-cookies-dialog.png", "Dialogue des préférences, Dark (prévisualisation), FR, 1440 px"], ["light-390-fr-cookies-banner.png", "Bandeau cookies, Light, FR, 390 px"]])}</div>
</body></html>`;
  await writeFile(join(out, "revue", "planche-etape-1-header-corrige.html"), board);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${minutes} min — ${captures.length} captures — board: theme-review.local/light-chrome/revue/${HEADER_ONLY ? "planche-etape-1-header-corrige.html" : "planche-etape-1.html"}`);
process.exit(failed.length ? 1 : 0);
