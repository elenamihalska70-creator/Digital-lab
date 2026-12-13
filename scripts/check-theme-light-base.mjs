// LOT DL-THEME-02 — Light base checks (L1-L11) on the LOCAL preview build (VITE_LIGHT_PREVIEW=true, never
// published). L7 also uses the normal build (./dist). Read-only: builds are made beforehand.
// Blocking: L1, L2, L4, L5, L6, L7, L8, L9, L11. Inventory (not blocking in LOT 2, blocking in LOT 7): L3 and the
// glass / blend effects outside this LOT's components. L10: captures for the owner's visual review.
// Every request outside 127.0.0.1 is aborted. Exit 0 = blocking checks green, 1 = failure, 3 = environment error.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer, openPage, listRoutes, fingerprint, sectionShots, pixelDiff, diffFingerprints } from "./theme-harness.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const normalDist = join(root, "dist");
const out = join(root, "theme-review.local", "light-base");
const prototypeContrast = process.env.THEME_PROTOTYPE_CONTRAST;
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
for (const [n, d] of [["preview build", previewDist], ["./dist", normalDist]]) if (!existsSync(join(d, "index.html"))) envError(`${n} missing`);
const t0 = Date.now();
const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };

// ---------- L1: token pairs (static) ----------
const css = readFileSync(join(root, "src", "theme", "light", "tokens.css"), "utf8");
const token = (name) => css.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1];
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pairs = [];
for (const fg of ["--ink", "--text", "--muted", "--link", "--accent"]) for (const bg of ["--bg", "--band", "--surface", "--surface-2"]) pairs.push([fg, bg, 4.5]);
pairs.push(["--tag-ink", "--tag-bg", 4.5], ["--btn-fg", "--btn", 4.5], ["--btn-fg", "--btn-h", 4.5], ["--btn-fg", "--btn-a", 4.5]);
for (const bg of ["--bg", "--band", "--surface"]) pairs.push(["--control", bg, 3], ["--focus", bg, 3]);
const pairResults = pairs.map(([f, b, min]) => ({ f, b, min, r: Math.round(ratio(token(f), token(b)) * 100) / 100 }));
const darkCss = ["App.css", "index.css"].map((f) => readFileSync(join(root, "src", f), "utf8")).join("\n");
const clash = ["--bg", "--band", "--surface", "--ink", "--text", "--muted", "--accent", "--link", "--focus", "--edge", "--control", "--btn", "--sh", "--halo", "--lift", "--prism-edge"].filter((n) => new RegExp(`${n}\\s*:`).test(darkCss));
let agree = "prototype contrast file not given";
if (prototypeContrast && existsSync(prototypeContrast)) {
  const p1 = JSON.parse(readFileSync(prototypeContrast, "utf8")).p1;
  const mismatch = p1.filter((e) => { const r = Math.round(ratio(e.fg, e.bg) * 100) / 100; return Math.abs(r - e.ratio) > 0.02; });
  const tokensUsed = new Set(p1.flatMap((e) => [e.fg.toUpperCase(), e.bg.toUpperCase()]));
  const known = new Set([...css.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase()));
  const absent = p1.filter((e) => !known.has(e.fg.toUpperCase()) || !known.has(e.bg.toUpperCase())).map((e) => e.label);
  agree = `${p1.length} prototype pairs, ${mismatch.length} ratio mismatch; pairs using colours outside tokens.css: ${absent.length ? absent.join(", ") : "none"}${absent.every((l) => /^Hero/.test(l)) ? " (Hero island, LOT 4)" : ""}`;
}
const weak = pairResults.filter((p) => p.r < p.min);
check("L1", "token pairs: text ≥ 4.5:1, non-text ≥ 3:1; token names unused by the Dark CSS", !weak.length && !clash.length && !/[1-9]\d* ratio mismatch/.test(agree),
  `${pairResults.length} pairs, min ${Math.min(...pairResults.filter((p) => p.min === 4.5).map((p) => p.r))}:1 text / ${Math.min(...pairResults.filter((p) => p.min === 3).map((p) => p.r))}:1 non-text${weak.length ? `; weak: ${weak.map((p) => `${p.f}/${p.b}=${p.r}`).join(", ")}` : ""}${clash.length ? `; clash: ${clash}` : ""}; ${agree}`);

// ---------- browser ----------
const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const P = await startServer(previewDist, 4391).catch((e) => envError(`preview server: ${e.message}`));
const N = await startServer(normalDist, 4392).catch((e) => envError(`normal server: ${e.message}`));
const routes = await listRoutes(previewDist);
const net = { blocked: 0, writes: 0 };
const pageErrors = [];
const track = (o) => { net.blocked += o.net.blocked; net.writes += o.net.writes; pageErrors.push(...o.errors); };
const helper = await browser.newPage();

// In-page analysis of one Light page: text contrast, LOT 2 effects, touch targets, card pseudo-elements.
const LOT2_TEXT = ".section-heading h2, .section-heading span, .section-heading p, main p > a:not(.btn), main li > a:not(.btn)";
const LOT2_BOX = ".btn-primary, .btn-secondary, .badge";
const LOT2_ELEMENTS = ".btn-primary, .btn-secondary, .badge, .premium-card, .glass-card, .section, .section-heading, .section-heading *";
const TOKENS = { ink: "rgb(18, 21, 53)", text: "rgb(54, 58, 87)", muted: "rgb(85, 90, 117)", accent: "rgb(61, 69, 201)", link: "rgb(52, 60, 184)", tagInk: "rgb(50, 58, 174)", btnFg: "rgb(255, 255, 255)" };
const analyse = (tab, route) => tab.evaluate(({ LOT2_TEXT, LOT2_BOX, LOT2_ELEMENTS, TOKENS, route }) => {
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const over = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const inHero = (e) => !!e.closest(".hero--glass");
  const backgrounds = (e) => {
    const layers = [];
    for (let x = e; x; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (/url\(/.test(cs.backgroundImage)) return { image: true };
      const stops = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));
      if (stops.length && stops.every((c) => c.a === 1)) return { bases: stops, layers };
      const c = parse(cs.backgroundColor);
      if (c && c.a === 1) return { bases: [c], layers };
      if (c && c.a > 0) layers.push(c);
    }
    return { bases: [{ r: 255, g: 255, b: 255, a: 1 }], layers };
  };
  const owner = (e) => {
    if (e.closest("header, .navbar-frame, nav, footer, .consent-banner, .consent-dialog, [class*='consent'], .mobile-sticky-cta, [class*='modal']")) return "LOT 3";
    if (e.closest("[class*='estimator'], [class*='unified-'], [class*='contact'], [class*='quote'], [class*='repair'], [class*='diagnostic'], form")) return "LOT 5";
    return route === "/" || route === "/en/" ? "LOT 4" : "LOT 6";
  };
  const ctx = (e) => { const s = e.closest("section"); const cls = (x) => [...(x?.classList ?? [])].filter((c) => !c.startsWith("reveal") && c !== "is-visible").slice(0, 3).join("."); return `${s ? cls(s) : e.closest("header,footer,nav")?.tagName.toLowerCase() ?? "-"} › ${e.tagName.toLowerCase()}.${cls(e)}`; };
  const strict = []; const inventory = []; let measured = 0; let images = 0;
  for (const e of document.querySelectorAll("body *")) {
    if (inHero(e) || e.closest("video, canvas, svg, script, style, noscript")) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 2 || r.height < 2 || cs.visibility !== "visible" || cs.display === "none") continue;
    let hidden = false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (parseFloat(s.opacity) < 0.05 || s.display === "none") { hidden = true; break; } } if (hidden) continue;
    const fg = parse(cs.color); if (!fg) continue;
    const bg = backgrounds(e); if (bg.image) { images += 1; continue; }
    const finals = bg.bases.map((b) => bg.layers.slice().reverse().reduce((acc, l) => over(l, acc), b));
    const ratioMin = Math.min(...finals.map((b) => cr(fg.a < 1 ? over(fg, b) : fg, b)));
    const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const min = large ? 3 : 4.5; measured += 1;
    const lot2 = e.matches(LOT2_TEXT) || !!e.closest(LOT2_BOX);
    const tokenColour = Object.values(TOKENS).includes(cs.color.replace(/rgba\((\d+), (\d+), (\d+), 1\)/, "rgb($1, $2, $3)"));
    const item = { route, where: ctx(e), text: e.textContent.trim().replace(/\s+/g, " ").slice(0, 40), color: cs.color, ratio: Math.round(ratioMin * 100) / 100, min };
    if (ratioMin + 1e-6 >= min) continue;
    if (lot2 && tokenColour) strict.push(item); else inventory.push({ ...item, owner: owner(e), override: lot2 });
  }
  // L4: glass / blend effects still active.
  const effects = { lot2: [], other: [] };
  for (const e of document.querySelectorAll("body, body *")) {
    if (inHero(e)) continue;
    for (const pseudo of [null, "::before", "::after"]) {
      const cs = getComputedStyle(e, pseudo);
      if (pseudo && (cs.content === "none" || cs.display === "none")) continue;
      const active = (cs.backdropFilter && cs.backdropFilter !== "none") || cs.mixBlendMode !== "normal";
      if (!active) continue;
      const item = `${ctx(e)}${pseudo ?? ""} ${cs.backdropFilter !== "none" ? `backdrop-filter:${cs.backdropFilter}` : ""} ${cs.mixBlendMode !== "normal" ? `mix-blend-mode:${cs.mixBlendMode}` : ""}`.trim();
      if (e.matches(LOT2_ELEMENTS) || e === document.body) effects.lot2.push(item); else effects.other.push({ item, owner: owner(e) });
    }
  }
  // L9: touch targets of this LOT's buttons.
  const small = [...document.querySelectorAll(".btn-primary, .btn-secondary")].filter((b) => !inHero(b)).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).map((b) => `${ctx(b)} ${Math.round(b.getBoundingClientRect().height)}px`);
  return { strict, inventory, measured, images, effects, small };
}, { LOT2_TEXT, LOT2_BOX, LOT2_ELEMENTS, TOKENS, route });

// Card pseudo-elements (L11): content / background / filter / position of ::before and ::after for every card.
const cardPseudos = (tab) => tab.evaluate(() => {
  const outMap = {};
  const pathOf = (e) => { const parts = []; for (let x = e; x && x !== document.body; x = x.parentElement) parts.unshift(`${x.tagName.toLowerCase()}${[...x.parentElement.children].indexOf(x)}`); return parts.join(">"); };
  for (const e of document.querySelectorAll(".premium-card, .glass-card, .gradient-border, .project-card, .trust-card, .method-step-card, .improvement-card, .included-card")) {
    const rec = { cls: [...e.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").join(".") };
    for (const p of ["::before", "::after"]) { const cs = getComputedStyle(e, p); rec[p] = cs.content === "none" || cs.content === "normal" ? null : [cs.content, cs.backgroundImage.split(location.origin).join(""), cs.filter, cs.position, cs.zIndex].join(" | "); }
    outMap[pathOf(e)] = rec;
  }
  return outMap;
});

const strict = []; const inventory = []; const effectsLot2 = []; const effectsOther = []; const small = []; let measured = 0; let images = 0;
const darkPseudo = {}; const lightPseudo = {};
const board = [];
try {
  // Pass 1 — every route in Light, 1440 and 390: analysis, pseudo-elements (1440), captures.
  for (const route of routes) {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const o = await openPage(browser, `${P.origin}${route}`, { width, height, seed: "light" }); track(o);
      const theme = await o.tab.evaluate(() => document.documentElement.getAttribute("data-theme"));
      if (theme !== "light") { strict.push({ route, where: "<html>", text: `data-theme=${theme}`, ratio: 0, min: 0 }); await o.context.close(); continue; }
      const a = await analyse(o.tab, route);
      strict.push(...a.strict.map((x) => ({ ...x, width }))); inventory.push(...a.inventory.map((x) => ({ ...x, width })));
      effectsLot2.push(...a.effects.lot2.map((x) => `${route} @${width} ${x}`)); effectsOther.push(...a.effects.other.map((x) => ({ ...x, route, width })));
      if (width === 390) small.push(...a.small.map((x) => `${route} ${x}`));
      measured += a.measured; images += a.images;
      if (width === 1440) lightPseudo[route] = await cardPseudos(o.tab);
      const shots = await sectionShots(o.tab);
      const dir = join(out, "captures", route === "/" ? "home" : route.replace(/^\/|\/$/g, "").replace(/\//g, "_"), String(width));
      await mkdir(dir, { recursive: true });
      for (const s of shots) if (s.png) { await writeFile(join(dir, `${s.name}.png`), s.png); board.push({ route, width, name: s.name, file: `captures/${route === "/" ? "home" : route.replace(/^\/|\/$/g, "").replace(/\//g, "_")}/${width}/${s.name}.png` }); }
      await o.context.close();
    }
    const d = await openPage(browser, `${P.origin}${route}`, { width: 1440, height: 900, seed: "dark", scroll: false }); track(d);
    darkPseudo[route] = await cardPseudos(d.tab); await d.context.close();
  }
  check("L2", "contrast of this LOT's elements (headings, running-text links, buttons, badges) on 16 routes × 1440/390", !strict.length, `${measured} text elements measured, ${images} on images not measured; ${strict.length} failure(s)${strict.length ? `: ${strict.slice(0, 4).map((s) => `${s.route}@${s.width} ${s.where} "${s.text}" ${s.ratio}:1`).join(" | ")}` : ""}`);
  const byOwner = inventory.reduce((acc, x) => { acc[x.owner] = (acc[x.owner] ?? 0) + 1; return acc; }, {});
  check("L3", "readability inventory (non-blocking in LOT 2), each gap attributed to LOT 3-6", true, `${inventory.length} text element(s) below threshold — ${Object.entries(byOwner).sort().map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}; ${inventory.filter((x) => x.override).length} of them are base elements overridden by a page rule`);
  check("L4", "no backdrop-filter / mix-blend-mode on this LOT's elements (Hero island excluded)", !effectsLot2.length, `${effectsLot2.length} on LOT 2 elements${effectsLot2.length ? `: ${effectsLot2.slice(0, 3).join(" | ")}` : ""}; inventory outside LOT 2: ${effectsOther.length} (${Object.entries(effectsOther.reduce((acc, x) => { acc[x.owner] = (acc[x.owner] ?? 0) + 1; return acc; }, {})).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"})`);
  check("L9", "touch targets ≥ 44 px at 390 px (.btn-primary, .btn-secondary)", !small.length, small.slice(0, 4).join(" | "));
  const collisions = []; let halos = 0;
  for (const route of routes) for (const [path, l] of Object.entries(lightPseudo[route] ?? {})) {
    const d = darkPseudo[route]?.[path]; if (!d) continue;
    for (const p of ["::before", "::after"]) {
      if (d[p] && l[p] !== d[p]) collisions.push(`${route} ${l.cls}${p}: dark "${d[p].slice(0, 60)}" light "${(l[p] ?? "none").slice(0, 60)}"`);
      if (!d[p] && l[p]) halos += 1;
    }
  }
  check("L11", "card pseudo-elements: every Dark ::before/::after kept unchanged in Light; halo only where Dark had none", !collisions.length, `${halos} halo(s) added on pseudo-free cards; ${collisions.length} collision(s)${collisions.length ? `: ${collisions.slice(0, 3).join(" | ")}` : ""}`);

  // L5 — focus: 20 first stops on 5 routes, without the harness FREEZE (transitions must be off by themselves).
  {
    const bad = []; let stops = 0; let hero = 0;
    for (const route of ["/", "/en/", "/services/creation-site-web/", "/blog/", "/mentions-legales/"]) {
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctxB.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : (net.blocked += 1, r.abort())));
      await ctxB.addInitScript(() => localStorage.setItem("dl-theme", "light"));
      const tab = await ctxB.newPage(); await tab.goto(`${P.origin}${route}`, { waitUntil: "load" }); await tab.waitForTimeout(500);
      const refuse = tab.getByRole("button", { name: /Tout refuser|Reject all/ }); if (await refuse.count()) await refuse.first().click();
      await tab.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur?.(); });
      for (let i = 0; i < 20; i += 1) {
        await tab.keyboard.press("Tab");
        const s = await tab.evaluate(() => {
          const e = document.activeElement; if (!e || e === document.body) return null;
          const cs = getComputedStyle(e);
          return { hero: !!e.closest(".hero--glass"), name: `${e.tagName.toLowerCase()} ${(e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30)}`, ring: cs.boxShadow.includes("rgb(61, 69, 201) 0px 0px 0px 6px"), outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2 ? cs.outlineColor : null, transition: cs.transitionDuration };
        });
        if (!s) continue; stops += 1;
        if (s.hero) { hero += 1; continue; }
        if (!s.ring && !s.outline) bad.push(`${route} ${s.name}: no ring`);
        else if (s.ring && !/^0s(, 0s)*$/.test(s.transition)) bad.push(`${route} ${s.name}: transition ${s.transition}`);
      }
      await ctxB.close();
    }
    check("L5", "focus ring on the first 20 stops of 5 routes (double ring #3D45C9 on #F0F3F9 = 6.1:1 or more, no transition)", !bad.length, `${stops} stops, ${hero} in the Hero island (Dark focus kept)${bad.length ? `; ${bad.slice(0, 4).join(" | ")}` : ""}`);
  }

  // L6 — Hero Glass Cubes island: identical in Light and Dark (styles and pixels).
  {
    const bad = []; let compared = 0;
    for (const route of ["/", "/en/"]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const shots = {}; const fps = {};
      for (const seed of ["dark", "light"]) {
        const o = await openPage(browser, `${P.origin}${route}`, { width, height, seed, scroll: false }); track(o);
        fps[seed] = await fingerprint(o.tab, ".hero.hero--glass");
        shots[seed] = await o.tab.locator(".hero.hero--glass").first().screenshot({ animations: "disabled", mask: [o.tab.locator("video, iframe, canvas, .hero-smoke, .hero-glass-visual")], maskColor: "#808080" });
        await o.context.close();
      }
      const d = diffFingerprints(fps.dark, fps.light); const px = await pixelDiff(helper, shots.dark, shots.light); compared += Object.keys(fps.dark).length;
      if (d.length || px.pixels !== 0) bad.push(`${route}@${width}: ${d.length} style diff(s) ${d.slice(0, 2).map((x) => `${x.ctx} ${x.prop} ${x.a}→${x.b}`).join("; ")}, ${px.pixels} px`);
    }
    check("L6", "Hero Glass Cubes identical in Light and Dark (computed styles of the island and descendants + pixels), FR/EN × 1440/390", !bad.length, `${compared} element/pseudo records compared${bad.length ? `; ${bad.join(" | ")}` : ""}`);
  }

  // L7 — excluded routes stay Dark with dl-theme=light; styles identical to the normal build.
  {
    const bad = [];
    for (const route of ["/design-system", "/login"]) {
      const a = await openPage(browser, `${P.origin}${route}`, { width: 1440, height: 900, seed: "light", scroll: false }); track(a);
      const b = await openPage(browser, `${N.origin}${route}`, { width: 1440, height: 900, seed: "light", scroll: false }); track(b);
      const theme = await a.tab.evaluate(() => document.documentElement.getAttribute("data-theme"));
      const d = diffFingerprints(await fingerprint(b.tab, "body"), await fingerprint(a.tab, "body"));
      if (theme !== "dark" || d.length) bad.push(`${route}: data-theme=${theme}, ${d.length} style diff(s) ${d.slice(0, 2).map((x) => `${x.ctx} ${x.prop}`).join("; ")}`);
      await a.context.close(); await b.context.close();
    }
    check("L7", "excluded routes (/design-system, /login) with dl-theme=light: Dark, styles identical to the normal build", !bad.length, bad.join(" | "));
  }

  // L8 — reduced motion: hovered cards / buttons neither move nor animate.
  {
    const bad = []; let hovered = 0;
    for (const route of ["/", "/services/creation-site-web/", "/audit-site-web/"]) {
      const ctxR = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
      await ctxR.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : (net.blocked += 1, r.abort())));
      await ctxR.addInitScript(() => localStorage.setItem("dl-theme", "light"));
      const tab = await ctxR.newPage(); await tab.goto(`${P.origin}${route}`, { waitUntil: "load" }); await tab.waitForTimeout(400);
      const refuse = tab.getByRole("button", { name: /Tout refuser|Reject all/ }); if (await refuse.count()) await refuse.first().click();
      for (const sel of [".premium-card", ".glass-card", ".btn-primary", ".btn-secondary", ".badge"]) {
        const loc = tab.locator(`${sel}:not(.hero--glass *)`).first();
        if (!(await loc.count()) || !(await loc.isVisible())) continue;
        await loc.scrollIntoViewIfNeeded(); await loc.hover(); await tab.waitForTimeout(80); hovered += 1;
        const s = await loc.evaluate((e) => { const cs = getComputedStyle(e); return { transform: cs.transform, durations: cs.transitionDuration }; });
        const slow = s.durations.split(",").map((v) => parseFloat(v)).some((v) => v > 0.0001);
        if (s.transform !== "none" || slow) bad.push(`${route} ${sel}: transform ${s.transform}, transition ${s.durations}`);
      }
      await ctxR.close();
    }
    check("L8", "prefers-reduced-motion: hovered cards / buttons / badges without transform or transition", !bad.length && hovered > 0, `${hovered} hovered${bad.length ? `; ${bad.slice(0, 4).join(" | ")}` : ""}`);
  }
  check("L10", "section captures for the owner's visual review (16 routes × 1440/390)", board.length > 0, `${board.length} captures in theme-review.local/light-base/captures (board: index.html)`);
  check("NET", "0 request outside 127.0.0.1, 0 write; 0 page error", net.blocked === 0 && net.writes === 0 && pageErrors.length === 0, `blocked=${net.blocked} writes=${net.writes} errors=${pageErrors.length}${pageErrors.length ? ` (${pageErrors.slice(0, 2).join(" | ")})` : ""}`);
} catch (error) {
  await browser.close().catch(() => {}); await P.close().catch(() => {}); await N.close().catch(() => {});
  envError(`run interrupted: ${error.message.split("\n")[0]}`);
}
await browser.close(); await P.close(); await N.close();

// ---------- reports ----------
await mkdir(out, { recursive: true });
const failed = results.filter((r) => !r.ok);
const group = inventory.reduce((acc, x) => { const k = `${x.owner} — ${x.route} — ${x.where}`; (acc[k] ??= { ...x, widths: new Set(), count: 0 }).count += 1; acc[k].widths.add(x.width); return acc; }, {});
const inv = Object.entries(group).sort(([a], [b]) => a.localeCompare(b));
const md = [
  "# check-theme-light-base — LOT DL-THEME-02", "",
  `- Durée : ${((Date.now() - t0) / 60000).toFixed(2)} min — build de prévisualisation local : ${previewDist}`,
  `- **Résultat : ${failed.length ? `ÉCHEC (${failed.map((f) => f.id).join(", ")})` : "PASS"}** — contrôles bloquants : L1, L2, L4, L5, L6, L7, L8, L9, L11`, "",
  "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "**FAIL**"} | ${r.detail.replace(/\|/g, "/")} |`), "",
  "## L1 — couples de tokens", "", "| Avant-plan | Fond | Ratio | Minimum |", "|---|---|---|---|",
  ...pairResults.map((p) => `| \`${p.f}\` | \`${p.b}\` | ${p.r}:1 | ${p.min}:1 |`), "",
  `## L3 — inventaire de lisibilité (${inventory.length} éléments, ${inv.length} groupes), à traiter par le LOT indiqué`, "",
  "| LOT | Route | Composant › élément | Exemple | Couleur | Ratio | Min | Largeurs | Nb |", "|---|---|---|---|---|---|---|---|---|",
  ...inv.map(([, x]) => `| ${x.owner} | \`${x.route}\` | \`${x.where}\`${x.override ? " (base surchargée)" : ""} | ${x.text.replace(/\|/g, "/")} | ${x.color} | ${x.ratio}:1 | ${x.min}:1 | ${[...x.widths].join("/")} | ${x.count} |`), "",
  `## L4 — effets de verre / fusion hors LOT 2 (${effectsOther.length}), inventaire`, "",
  ...[...new Set(effectsOther.map((x) => `- ${x.owner} — \`${x.route}\` — ${x.item}`))].slice(0, 200),
].join("\n");
await writeFile(join(out, "report.md"), md + "\n");
await writeFile(join(out, "report.json"), JSON.stringify({ results, pairResults, strict, inventory, effectsLot2, effectsOther, small, net }, null, 2));
const routesSeen = [...new Set(board.map((b) => b.route))];
const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>LOT DL-THEME-02 — captures Light</title>
<style>body{font:14px/1.4 system-ui;margin:24px;background:#f6f7fb;color:#121535}h2{margin:40px 0 8px}.row{display:flex;gap:24px;align-items:flex-start}.col{flex:0 0 auto}.col h3{font-size:13px;margin:0 0 6px}figure{margin:0 0 10px}figcaption{font-size:12px;color:#555A75}img{display:block;border:1px solid #DCE2EE}.d img{width:720px}.m img{width:195px}</style>
<h1>LOT DL-THEME-02 — Light base, captures section par section (build de prévisualisation local)</h1>
<p>Le Light n'est pas publié. Header, homepage, formulaires et pages restent à thématiser aux LOTs 3 à 6 ; leurs écarts sont listés dans <a href="report.md">report.md</a> (L3).</p>
${routesSeen.map((r) => `<h2>${r}</h2><div class="row">${[1440, 390].map((w) => `<div class="col ${w === 1440 ? "d" : "m"}"><h3>${w}px</h3>${board.filter((b) => b.route === r && b.width === w).map((b) => `<figure><img loading="lazy" src="${b.file}" alt="${r} ${w}px ${b.name}"><figcaption>${b.name}</figcaption></figure>`).join("")}</div>`).join("")}</div>`).join("\n")}
</html>`;
await writeFile(join(out, "index.html"), html);
console.log(`\n${failed.length ? `FAIL — ${failed.map((f) => f.id).join(", ")}` : "PASS"} — report: ${join(out, "report.md")}`);
process.exit(failed.length ? 1 : 0);
