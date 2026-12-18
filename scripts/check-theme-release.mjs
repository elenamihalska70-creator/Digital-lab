// LOT DL-THEME-07 — launch checks L1 to L11 of the released Light Mode (cahier § 5.1), on a NORMAL build made with
// lightModeReleased = true (THEME_RELEASE_DIST, default ./dist). Visitor paths only, through the real selector: no test
// hook is used. The disabled mode stays proven by check:theme:core (unchanged), which is also the rollback proof.
//   --dry-run-preview : accepts a VITE_LIGHT_PREVIEW=true build, to rehearse the checks before the flag is turned on.
//                       Reported as a dry run: it never proves the release.
// Every request outside 127.0.0.1 is aborted and counted. Exit 0 = pass, 1 = failure, 3 = environment error.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer, listRoutes } from "./theme-harness.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dryRun = process.argv.includes("--dry-run-preview");
const dist = process.env.THEME_RELEASE_DIST || join(root, "dist");
const out = process.env.THEME_RELEASE_OUT || join(root, "theme-review.local", dryRun ? "release-dry-run" : "release");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!existsSync(join(dist, "index.html"))) envError(`build missing: ${dist}`);
await mkdir(out, { recursive: true });

const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok, detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };

// L0 — the build under test: switch enabled in the inline script, and (release only) no preview hook in the bundle.
const indexHtml = readFileSync(join(dist, "index.html"), "utf8");
const enabled = /on = true === true/.test(indexHtml);
const jsFiles = readdirSync(join(dist, "assets")).filter((f) => /^index-.*\.js$/.test(f));
const hook = jsFiles.some((f) => readFileSync(join(dist, "assets", f), "utf8").includes("__DL_THEME__"));
check("L0", dryRun ? "dry run on a preview build (not a release proof)" : "released normal build: switch enabled, no preview hook", enabled && (dryRun ? hook : !hook), `enabled=${enabled} previewHook=${hook}`);
if (!enabled) { console.error("Light Mode is not enabled in this build: nothing to check."); process.exit(1); }

const t0 = Date.now();
const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const S = await startServer(dist, 4431).catch((e) => envError(`server: ${e.message}`));
const O = S.origin;
const routes = await listRoutes(dist);
const net = { blocked: 0, writes: 0, hosts: new Set() };
const errors = [];

const initScript = ({ seed, storage }) => {
  window.__dlLog = []; window.__dlChanges = [];
  new MutationObserver((l) => l.forEach((m) => { const v = m.target.getAttribute("data-theme"); if (m.oldValue !== v) window.__dlChanges.push({ from: m.oldValue, to: v, phase: document.readyState }); }))
    .observe(document, { attributes: true, subtree: true, attributeFilter: ["data-theme"], attributeOldValue: true });
  const proto = Storage.prototype; const get = proto.getItem; const set = proto.setItem;
  const log = (op, k) => window.__dlLog.push(`${op}:${k}`);
  if (storage === "throws") {
    proto.getItem = function (k) { log("get", k); throw new DOMException("blocked", "SecurityError"); };
    proto.setItem = function (k) { log("set", k); throw new DOMException("blocked", "SecurityError"); };
  } else if (storage === "denied") {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } });
  } else {
    if (seed !== undefined && get.call(localStorage, "__dl_seeded") !== "1") { if (seed) set.call(localStorage, "dl-theme", seed); set.call(localStorage, "__dl_seeded", "1"); }
    window.__dlRaw = (k) => get.call(localStorage, k);
    proto.getItem = function (k) { log("get", k); return get.call(this, k); };
    proto.setItem = function (k, v) { log("set", k); return set.call(this, k, v); };
  }
};
async function newContext({ seed, storage, colorScheme, reduced = true, js = true, width = 1280, height = 800 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: reduced ? "reduce" : "no-preference", javaScriptEnabled: js, ...(colorScheme && { colorScheme }) });
  await ctx.route("**/*", (route) => {
    const req = route.request(); const host = new URL(req.url()).hostname;
    if (!["GET", "HEAD"].includes(req.method())) net.writes += 1;
    if (host === "127.0.0.1") return route.continue();
    net.blocked += 1; net.hosts.add(host); return route.abort();
  });
  if (js) await ctx.addInitScript(initScript, { seed, storage });
  return ctx;
}
async function open(ctx, path, { holdBundle = 0 } = {}) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${path}: ${m.text()}`); });
  page.bundle = { served: false };
  if (holdBundle) await page.route(/\/assets\/index-[^/]+\.js$/, async (r) => { await new Promise((x) => setTimeout(x, holdBundle)); page.bundle.served = true; await r.continue(); });
  await page.goto(O + path, { waitUntil: holdBundle ? "commit" : "load" });
  return page;
}
const mounted = async (page) => {
  if (page.bundle && !page.bundle.served) { const t = Date.now(); while (!page.bundle.served && Date.now() - t < 15000) await page.waitForTimeout(100); }
  await page.waitForLoadState("load");
  await page.waitForFunction(() => (document.getElementById("root")?.children.length ?? 0) > 0);
  await page.waitForTimeout(500);
};
const state = (page) => page.evaluate(() => ({
  theme: document.documentElement.getAttribute("data-theme"),
  stored: window.__dlRaw ? window.__dlRaw("dl-theme") : "(unavailable)",
  writes: (window.__dlLog || []).filter((e) => e === "set:dl-theme").length,
  metas: [...document.head.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute("content")),
  toggle: !!document.querySelector(".theme-toggle"),
}));
const NAMES = { dark: /^(Passer au thème sombre|Thème sombre|Switch to the dark theme|Dark theme)$/, light: /^(Passer au thème clair|Thème clair|Switch to the light theme|Light theme)$/ };
async function choose(page, theme) {
  const btn = page.getByRole("button", { name: NAMES[theme] }).first();
  await btn.click();
  await page.waitForTimeout(300);
}
const bgLum = (page) => page.evaluate(() => {
  const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g).map(Number);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return Math.round((0.2126 * lin(m[0]) + 0.7152 * lin(m[1]) + 0.0722 * lin(m[2])) * 1000) / 1000;
});

try {
  // L1 — first visit, empty profile, every prerendered route (FR and EN): Light set by the inline script while the
  // bundle is held back (no Dark paint), no attribute change after parsing, nothing written.
  {
    const bad = []; let n = 0;
    for (const route of routes) {
      const ctx = await newContext({ seed: null }); const page = await open(ctx, route, { holdBundle: 2500 });
      await page.waitForTimeout(300);
      const early = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
      const held = !page.bundle.served; const lum = await bgLum(page);
      await mounted(page);
      const s = await state(page); const late = await page.evaluate(() => window.__dlChanges.filter((c) => c.phase !== "loading").length);
      n += 1;
      if (!(held && early === "light" && lum > 0.6 && s.theme === "light" && late === 0 && s.writes === 0 && s.stored === null)) bad.push(`${route}: early=${early} held=${held} bgLum=${lum} after=${s.theme} lateChanges=${late} writes=${s.writes}`);
      await ctx.close();
    }
    check("L1", `first visit, ${n} routes FR/EN: Light before any style (bundle held), Light background at first paint, no change after parsing, nothing stored`, !bad.length && n >= 16, bad.slice(0, 4).join(" | ") || `${n} routes`);
  }

  // L2 / L3 — choice through the selector, kept after reload, on another page (direct load) and in a new tab.
  for (const [id, theme, start] of [["L2", "dark", undefined], ["L3", "light", "dark"]]) {
    const ctx = await newContext({ seed: start }); const page = await open(ctx, "/"); await mounted(page);
    await choose(page, theme); const s0 = await state(page);
    await page.reload(); await mounted(page); const s1 = await state(page);
    const p2 = await open(ctx, "/services/creation-site-web/"); await mounted(p2); const s2 = await state(p2);
    const p3 = await open(ctx, "/en/"); await mounted(p3); const s3 = await state(p3);
    const ok = [s0, s1, s2, s3].every((s) => s.theme === theme) && s0.stored === theme && s0.writes === 1;
    check(id, `${theme} chosen with the selector: kept after reload, on another page and in a new tab (EN); dl-theme=${theme}, one write`, ok, `click=${s0.theme}/${s0.stored} writes=${s0.writes} reload=${s1.theme} page=${s2.theme} tab=${s3.theme}`);
    await ctx.close();
  }

  // L4 — no stored choice: Light whatever prefers-color-scheme says.
  {
    const seen = [];
    for (const colorScheme of ["dark", "light"]) { const ctx = await newContext({ seed: null, colorScheme }); const p = await open(ctx, "/"); await mounted(p); seen.push(`${colorScheme}→${(await state(p)).theme}`); await ctx.close(); }
    check("L4", "no stored choice: Light with prefers-color-scheme dark and light", seen.every((x) => x.endsWith("light")), seen.join(" "));
  }

  // L5 — locked routes: Dark before and after the app, selector absent, nothing written (stored Light kept untouched).
  {
    const bad = []; const locked = ["/design-system", "/login", "/dashboard", "/espace-client", "/admin", "/sign-up"];
    for (const path of locked) {
      const ctx = await newContext({ seed: "light" }); const p = await open(ctx, path, { holdBundle: 1500 });
      await p.waitForTimeout(300); const early = await p.evaluate(() => document.documentElement.getAttribute("data-theme"));
      await mounted(p); const s = await state(p);
      if (!(early === "dark" && s.theme === "dark" && !s.toggle && s.writes === 0 && s.stored === "light")) bad.push(`${path}: early=${early} after=${s.theme} toggle=${s.toggle} writes=${s.writes} stored=${s.stored}`);
      await ctx.close();
    }
    check("L5", `locked routes (${locked.length}): Dark before and after the app, no selector, no write`, !bad.length, bad.join(" | ") || locked.join(" "));
  }

  // L6 — theme-color: one #F0F3F9 in Light; none in Dark (as on a4159df); never duplicated across switches.
  {
    const ctx = await newContext({ seed: null }); const p = await open(ctx, "/"); await mounted(p);
    const a = (await state(p)).metas; await choose(p, "dark"); const b = (await state(p)).metas; await choose(p, "light"); const c = (await state(p)).metas;
    check("L6", "theme-color: #F0F3F9 once in Light, none in Dark, never duplicated", a.length === 1 && /^#f0f3f9$/i.test(a[0]) && b.length === 0 && c.length === 1, `light=${a.join(",")} dark=${b.length} light again=${c.join(",")}`);
    await ctx.close();
  }

  // L7 — storage unavailable: Light by default, no error, a choice still applies to the page.
  {
    const seen = []; const before = errors.length;
    for (const storage of ["throws", "denied"]) {
      const ctx = await newContext({ storage }); const p = await open(ctx, "/"); await mounted(p);
      const a = (await state(p)).theme; await choose(p, "dark"); const b = (await state(p)).theme;
      seen.push(`${storage}: ${a}→${b}`); await ctx.close();
    }
    check("L7", "storage blocked or denied: Light, choice applied, no error", seen.every((x) => x.endsWith("light→dark")) && errors.length === before, `${seen.join("; ")}; errors=${errors.length - before}`);
  }

  // L8 — JavaScript disabled: the prerendered page is readable; the theme it is served in is recorded.
  {
    const ctx = await newContext({ js: false }); const rows = [];
    for (const path of ["/", "/en/", "/services/gestion-reseaux-sociaux/", "/politique-de-confidentialite/"]) {
      const p = await ctx.newPage(); await p.goto(O + path, { waitUntil: "load" });
      const r = await p.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), h1: !!document.querySelector("h1"), text: (document.querySelector("main")?.innerText ?? "").length }));
      rows.push({ path, ...r, lum: await bgLum(p) }); await p.close();
    }
    await ctx.close();
    const themes = [...new Set(rows.map((r) => r.theme))];
    const coherent = rows.every((r) => (r.theme === "light" ? r.lum > 0.6 : r.lum < 0.1));
    check("L8", `without JavaScript: prerendered content readable, served theme = ${themes.join("/")}, background consistent with it`, rows.every((r) => r.h1 && r.text > 200) && themes.length === 1 && coherent, rows.map((r) => `${r.path} ${r.theme} text=${r.text} bg=${r.lum}`).join("; "));
  }

  // L9 — reduced motion: the switch starts no transition (checked at the click), and once settled the computed animations
  // of every element and pseudo-element are those of a page loaded directly in the target theme. (document.getAnimations()
  // is not used for that comparison: Chromium lists pseudo-element animations only transiently, after a style change.)
  {
    const transitionsNow = (p) => p.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState === "running").map((a) => a.transitionProperty));
    const computed = (p) => p.evaluate(() => { const m = {}; for (const el of document.querySelectorAll("body *")) for (const ps of [null, "::before", "::after"]) { const c = getComputedStyle(el, ps); if (c.animationName !== "none" && c.animationPlayState.includes("running") && (ps === null || c.content !== "none")) m[c.animationName] = (m[c.animationName] ?? 0) + 1; } return m; });
    const ref = await newContext({ seed: "dark", reduced: true }); const r = await open(ref, "/"); await mounted(r); const steady = await computed(r); await ref.close();
    const ctx = await newContext({ seed: null, reduced: true }); const p = await open(ctx, "/"); await mounted(p);
    await p.getByRole("button", { name: NAMES.dark }).first().click();
    const transitions = await transitionsNow(p);
    await p.waitForTimeout(400); const got = await computed(p);
    const keys = [...new Set([...Object.keys(steady), ...Object.keys(got)])];
    const diff = keys.filter((k) => (steady[k] ?? 0) !== (got[k] ?? 0)).map((k) => `${k} ${got[k] ?? 0}/${steady[k] ?? 0}`);
    await p.reload(); await mounted(p); const s = await state(p);
    check("L9", "reduced motion: no transition at the switch; afterwards the same computed animations as a page loaded in Dark; choice kept after reload", !transitions.length && !diff.length && s.theme === "dark",
      `transitions at the click=${transitions.length}${transitions.length ? ` (${[...new Set(transitions)].slice(0, 4).join(", ")})` : ""}; differences with a direct Dark load: ${diff.join(", ") || "none"}; after reload=${s.theme}; animations still running under reduced motion in Dark (site decoration, pre-existing): ${Object.entries(steady).map(([k, v]) => `${k} ×${v}`).join(", ") || "none"}`);
    await ctx.close();
  }

  // L10 — keyboard and screen readers: selector reached with Tab, name and state exposed, visible focus, Enter switches.
  {
    const rows = [];
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const ctx = await newContext({ seed: null, width, height }); const p = await open(ctx, "/"); await mounted(p);
      await p.evaluate(() => document.activeElement?.blur());
      let found = null;
      for (let i = 0; i < 80 && !found; i += 1) {
        await p.keyboard.press("Tab");
        found = await p.evaluate(() => { const a = document.activeElement; if (!a?.closest(".theme-toggle")) return null; const cs = getComputedStyle(a); return { name: a.getAttribute("aria-label") || a.textContent.trim(), pressed: a.getAttribute("aria-pressed"), outline: `${cs.outlineStyle} ${cs.outlineWidth}`, shadow: cs.boxShadow, group: a.closest("[role=group]")?.getAttribute("aria-label") ?? null, tabs: 0 }; });
        if (found) found.tabs = i + 1;
      }
      // Mobile: the selector may sit in the menu; open it with the keyboard if it was not reached.
      if (!found && width < 800) {
        await p.evaluate(() => document.activeElement?.blur());
        const menu = p.getByRole("button", { name: /menu/i }).first();
        if (await menu.count()) { await menu.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
          for (let i = 0; i < 60 && !found; i += 1) { await p.keyboard.press("Tab"); found = await p.evaluate(() => { const a = document.activeElement; if (!a?.closest(".theme-toggle")) return null; const cs = getComputedStyle(a); return { name: a.getAttribute("aria-label") || a.textContent.trim(), pressed: a.getAttribute("aria-pressed"), outline: `${cs.outlineStyle} ${cs.outlineWidth}`, shadow: cs.boxShadow, group: a.closest("[role=group]")?.getAttribute("aria-label") ?? null, viaMenu: true }; }); if (found) found.tabs = i + 1; }
        }
      }
      let switched = null, live = null;
      if (found) {
        const before = (await state(p)).theme;
        if (found.pressed === "true") { await p.keyboard.press("Tab"); } // the current-theme button does nothing: move to the other one
        await p.keyboard.press("Enter"); await p.waitForTimeout(300);
        const after = await state(p); switched = `${before}→${after.theme}`;
        live = await p.evaluate(() => document.querySelector(".theme-toggle-status")?.textContent ?? null);
      }
      const visibleFocus = found && (!/^none/.test(found.outline) || (found.shadow && found.shadow !== "none"));
      rows.push({ width, ok: !!found && !!found.name && found.group && visibleFocus && /light→dark|dark→light/.test(switched ?? "") && !!live, detail: found ? `${width}px: "${found.name}" in group "${found.group}" after ${found.tabs} Tab${found.viaMenu ? " (menu)" : ""}, aria-pressed=${found.pressed}, focus ${found.outline}${found.shadow !== "none" ? ` + ${found.shadow}` : ""}, Enter ${switched}, announced "${live}"` : `${width}px: selector not reached` });
      await ctx.close();
    }
    check("L10", "keyboard: selector reached, name, group and state exposed, visible focus, Enter switches and the change is announced (1440 and 390)", rows.every((r) => r.ok), rows.map((r) => r.detail).join(" | "));
  }

  // L11 — network: nothing outside the local server, no write request; same local requests in Light and in Dark.
  {
    const urls = {};
    for (const seed of ["light", "dark"]) {
      const ctx = await newContext({ seed }); const p = await ctx.newPage(); const list = new Set();
      p.on("request", (r) => { const u = new URL(r.url()); if (u.hostname === "127.0.0.1") list.add(u.pathname.replace(/-[A-Za-z0-9_-]{8}\./, "-[hash].")); });
      await p.goto(O + "/", { waitUntil: "load" }); await mounted(p);
      urls[seed] = [...list].sort(); await ctx.close();
    }
    const onlyLight = urls.light.filter((u) => !urls.dark.includes(u)), onlyDark = urls.dark.filter((u) => !urls.light.includes(u));
    check("L11", "network: 0 request outside 127.0.0.1, 0 write request, same local requests in Light and Dark (no consent given: no analytics)", net.blocked === 0 && net.writes === 0 && !onlyLight.length && !onlyDark.length,
      `blocked=${net.blocked}${net.hosts.size ? ` (${[...net.hosts].join(", ")})` : ""} writes=${net.writes} light-only=${onlyLight.join(",") || "none"} dark-only=${onlyDark.join(",") || "none"} (${urls.light.length} requests)`);
  }
  check("ERR", "no page or console error on the pages opened", !errors.length, errors.slice(0, 5).join(" | "));
} finally {
  await S.close(); await browser.close();
}

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const md = [
  `# ${dryRun ? "Essai à blanc (build de prévisualisation, ne vaut pas preuve de publication)" : "Vérifications de lancement du Light Mode publié"} — L1 à L11`, "",
  `Build : \`${dist}\`. Durée : ${minutes} min.`, "",
  "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${String(r.detail).replace(/\|/g, "/")} |`), "",
];
await writeFile(join(out, "report.md"), md.join("\n"));
await writeFile(join(out, "report.json"), JSON.stringify({ dryRun, dist, minutes, results }, null, 2));
console.log(`${results.filter((r) => r.ok).length}/${results.length} — ${minutes} min — ${join(out, "report.md")}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
