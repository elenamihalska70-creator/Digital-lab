// LOT DL-THEME-01 — theme mechanism checks. Read-only: builds are made beforehand.
//
// Part S (static, no browser): the normal build (./dist, Light disabled) against the Dark reference build
// (THEME_MAIN_DIST): same files modulo Vite hashes; every HTML identical once the anti-flash script and
// data-theme="dark" are removed; CSS identical once the two LOT rules are removed; disabled script; no theme-color;
// no preview hook; lock regex identical in index.html and src/config/theme.js.
// Part T (browser): T1-T12 and T14 on the local preview build (THEME_PREVIEW_DIST, VITE_LIGHT_PREVIEW=true, never
// published); T13 on the normal build; T15 on the raw script with its build marker left unreplaced; T18 on prerendered
// FR/EN pages (direct load and reload, both builds). S8: VITE_LIGHT_PREVIEW refused in production builds.
// Every request outside 127.0.0.1 is aborted. Exit 0 = all green, 1 = failure, 3 = environment error.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer } from "./theme-harness.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const refDist = process.env.THEME_MAIN_DIST;
const normalDist = join(root, "dist");
const previewDist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const out = join(root, "theme-review.local", "core");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
for (const [name, dir] of [["THEME_MAIN_DIST", refDist], ["./dist", normalDist], ["THEME_PREVIEW_DIST", previewDist]]) {
  if (!dir || !existsSync(join(dir, "index.html"))) envError(`${name} missing (index.html not found).`);
}

const results = [];
const check = (id, label, ok, detail = "") => { results.push({ id, label, ok: Boolean(ok), detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label}${detail ? ` — ${detail}` : ""}`); };
const t0 = Date.now();

// ---------- Part S: static comparison ----------
const HASH = /-[A-Za-z0-9_-]{8}(\.(?:js|css))/g;
const unhash = (s) => s.replace(HASH, "-[hash]$1");
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = (dir) => new Map(walk(dir).map((p) => [unhash(relative(dir, p).replace(/\\/g, "/")), p]));
const ref = files(refDist); const branch = files(normalDist);
const missing = [...ref.keys()].filter((k) => !branch.has(k)); const extra = [...branch.keys()].filter((k) => !ref.has(k));
check("S1", "same file list modulo Vite hashes", !missing.length && !extra.length, `${branch.size} files${missing.length ? `; missing ${missing.join(", ")}` : ""}${extra.length ? `; extra ${extra.join(", ")}` : ""}`);

const SCRIPT = /<script>\s*\/\/ DL-THEME-01 anti-flash[\s\S]*?<\/script>\s*/;
const htmlKeys = [...branch.keys()].filter((k) => k.endsWith(".html") && ref.has(k));
const htmlBad = []; const disabledBad = [];
for (const k of htmlKeys) {
  const b = readFileSync(branch.get(k), "utf8"); const r = readFileSync(ref.get(k), "utf8");
  const head = b.slice(b.indexOf("<head>"), b.indexOf("</head>"));
  const first = head.replace(/^<head>\s*<meta charset="UTF-8">\s*/i, "");
  const htmlTag = b.match(/<html[^>]*>/)?.[0] ?? "";
  if (!first.startsWith("<script>") || !SCRIPT.test(first)) disabledBad.push(`${k}: anti-flash script not first after <meta charset>`);
  if (!/data-theme="dark"/.test(htmlTag)) disabledBad.push(`${k}: ${htmlTag}`);
  if (!b.includes("on = false === true;")) disabledBad.push(`${k}: switch not false`);
  if (b.includes("__DL_LIGHT_ENABLED__")) disabledBad.push(`${k}: marker left`);
  if (/<meta[^>]+name="theme-color"/.test(b)) disabledBad.push(`${k}: theme-color meta present`);
  const cleaned = unhash(b.replace(SCRIPT, "").replace(/(<html[^>]*?) data-theme="dark"/, "$1"));
  if (cleaned !== unhash(r)) htmlBad.push(k);
}
check("S2", "prerendered HTML = reference + anti-flash script + data-theme=\"dark\" only", !htmlBad.length && htmlKeys.length >= 16, `${htmlKeys.length} HTML files${htmlBad.length ? `; other differences in ${htmlBad.join(", ")}` : ""}`);
check("S3", "disabled switch on every HTML: script first, data-theme=\"dark\", false, no marker, no theme-color", !disabledBad.length, disabledBad.slice(0, 5).join(" | "));

// S4 (LOT 2: generalised). The CSS must equal the reference once removed (a) the theme-switching rule and (b) every
// rule whose selectors ALL start with :root[data-theme=light] — at top level or inside @media / @supports / @layer.
// Anything else (a Dark rule changed, a rule not scoped to Light, a mixed selector list) is a difference.
const THEME_SWITCHING = ":root.theme-switching *,:root.theme-switching :before,:root.theme-switching :after";
const splitTop = (text, sep) => { const out = []; let depth = 0, quote = null, start = 0; for (let i = 0; i < text.length; i += 1) { const c = text[i]; if (quote) { if (c === "\\") i += 1; else if (c === quote) quote = null; continue; } if (c === '"' || c === "'") quote = c; else if (c === "(" || c === "[") depth += 1; else if (c === ")" || c === "]") depth -= 1; else if (c === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1; } } out.push(text.slice(start)); return out; };
function stripLightRules(css, removed) {
  let out = "", i = 0;
  while (i < css.length) {
    const open = (() => { let quote = null; for (let j = i; j < css.length; j += 1) { const c = css[j]; if (quote) { if (c === "\\") j += 1; else if (c === quote) quote = null; continue; } if (c === '"' || c === "'") quote = c; else if (c === "{") return j; else if (c === "}") return -1; } return -1; })();
    if (open < 0) { out += css.slice(i); break; }
    let depth = 1, j = open + 1, quote = null;
    for (; j < css.length && depth; j += 1) { const c = css[j]; if (quote) { if (c === "\\") j += 1; else if (c === quote) quote = null; continue; } if (c === '"' || c === "'") quote = c; else if (c === "{") depth += 1; else if (c === "}") depth -= 1; }
    const prelude = css.slice(i, open); const body = css.slice(open + 1, j - 1); const trimmed = prelude.trim();
    if (/^@(media|supports|layer|container)\b/.test(trimmed)) {
      const inner = stripLightRules(body, removed);
      if (inner.trim()) out += `${prelude}{${inner}}`;
    } else if (trimmed === THEME_SWITCHING || (!trimmed.startsWith("@") && splitTop(trimmed, ",").every((s) => s.trim().startsWith(":root[data-theme=light]")))) {
      removed.push(trimmed);
    } else out += css.slice(i, j);
    i = j;
  }
  return out;
}
const cssKeys = [...branch.keys()].filter((k) => k.endsWith(".css"));
const cssBad = []; let cssRemoved = 0;
for (const k of cssKeys) {
  const removed = [];
  const b = stripLightRules(readFileSync(branch.get(k), "utf8"), removed); const r = readFileSync(ref.get(k), "utf8");
  cssRemoved += removed.length;
  if (!removed.some((s) => s === THEME_SWITCHING)) cssBad.push(`${k}: theme-switching rule missing`);
  if (b !== r) { let p = 0; while (p < b.length && b[p] === r[p]) p += 1; cssBad.push(`${k}: other CSS differences near "${b.slice(Math.max(0, p - 60), p + 60)}"`); }
}
check("S4", "CSS = reference + rules scoped to :root[data-theme=light] (and theme-switching) only", !cssBad.length && cssKeys.length > 0, cssBad.join(" | ") || `${cssKeys.length} CSS file(s), ${cssRemoved} Light-scoped rule(s) set aside`);

const jsKeys = [...branch.keys()].filter((k) => k.endsWith(".js"));
const jsChanged = jsKeys.filter((k) => unhash(readFileSync(branch.get(k), "utf8")) !== unhash(readFileSync(ref.get(k), "utf8")));
const others = [...branch.keys()].filter((k) => !/\.(html|css|js)$/.test(k) && ref.has(k));
const otherChanged = others.filter((k) => !readFileSync(branch.get(k)).equals(readFileSync(ref.get(k))));
const sitemapOk = !otherChanged.includes("sitemap.xml") || (() => {
  const strip = (p) => readFileSync(p, "utf8").replace(/<lastmod>[^<]*<\/lastmod>/g, "");
  return strip(branch.get("sitemap.xml")) === strip(ref.get("sitemap.xml"));
})();
const otherUnexpected = otherChanged.filter((k) => !["sitemap.xml", "_release.json"].includes(k));
check("S5", "other files: only the main JS bundle, sitemap dates and _release.json differ", jsChanged.length <= 1 && jsChanged.every((k) => /^assets\/index-\[hash\]\.js$/.test(k)) && sitemapOk && !otherUnexpected.length,
  `JS changed: ${jsChanged.join(", ") || "none"}; other: ${otherChanged.join(", ") || "none"}${sitemapOk ? "" : "; sitemap differs beyond lastmod"}`);

const mainJs = jsKeys.map((k) => readFileSync(branch.get(k), "utf8")).join("\n");
check("S6", "normal build: no preview hook and no VITE_LIGHT_PREVIEW leftovers", !mainJs.includes("__DL_THEME__"));
const htmlRegex = readFileSync(join(root, "index.html"), "utf8").match(/!(\/\^[^\n]*?\/i)\.test\(location\.pathname\)/)?.[1];
const configRegex = readFileSync(join(root, "src", "config", "theme.js"), "utf8").match(/THEME_LOCKED_PATH = (\/\^[^\n]*?\/i);/)?.[1];
check("S7", "locked routes identical in index.html and src/config/theme.js", htmlRegex && htmlRegex === configRegex, htmlRegex ? "" : "regex not found");

// S8 — guard: VITE_LIGHT_PREVIEW=true must fail every production build. The config throws before anything is
// built; the output directory is a throwaway folder anyway.
{
  const vite = join(root, "node_modules", "vite", "bin", "vite.js");
  const scratch = join(root, "theme-review.local", "guard-out");
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VERCEL|VERCEL_ENV|DL_CLOUDFLARE_ARTIFACT|VITE_LIGHT_PREVIEW)$/.test(k)));
  const cases = [
    ["Vercel production", { VERCEL: "1", VERCEL_ENV: "production" }, []],
    ["Vercel without VERCEL_ENV", { VERCEL: "1" }, []],
    ["Cloudflare standby TEST", { DL_CLOUDFLARE_ARTIFACT: "TEST" }, ["--mode", "cloudflare-test"]],
    ["Cloudflare standby FAILOVER", { DL_CLOUDFLARE_ARTIFACT: "FAILOVER" }, ["--mode", "cloudflare-failover"]],
  ];
  const outcome = cases.map(([name, env, extra]) => {
    const r = spawnSync(process.execPath, [vite, "build", "--outDir", scratch, "--emptyOutDir", ...extra], { cwd: root, env: { ...base, ...env, VITE_LIGHT_PREVIEW: "true" }, encoding: "utf8", timeout: 120000 });
    const refused = r.status !== 0 && /VITE_LIGHT_PREVIEW=true is refused in a production build/.test(`${r.stdout}${r.stderr}`);
    return { name, refused, built: existsSync(join(scratch, "index.html")) };
  });
  check("S8", "VITE_LIGHT_PREVIEW=true refused (build error, nothing built) in every production build", outcome.every((o) => o.refused && !o.built), outcome.map((o) => `${o.name}: ${o.refused ? "refused" : "NOT refused"}${o.built ? ", built!" : ""}`).join("; "));
}

// ---------- Part T: browser ----------
const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const previewServer = await startServer(previewDist, 4381).catch((e) => envError(`preview server: ${e.message}`));
const normalServer = await startServer(normalDist, 4382).catch((e) => envError(`normal server: ${e.message}`));
const net = { blocked: 0 };
const consoleErrors = [];

// Storage log + optional seed / failure mode, installed before any page script (so before the inline script).
const initScript = ({ seed, storage }) => {
  window.__dlStorageLog = [];
  // Every real change of data-theme, with the parsing phase it happened in ("loading" = before the end of parsing).
  window.__dlThemeChanges = [];
  new MutationObserver((list) => list.forEach((m) => {
    const value = m.target.getAttribute("data-theme");
    if (m.target === document.documentElement && m.oldValue !== value) window.__dlThemeChanges.push({ from: m.oldValue, to: value, phase: document.readyState });
  })).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-theme"], attributeOldValue: true });
  const log = (op, key) => window.__dlStorageLog.push(`${op}:${key}`);
  const proto = Storage.prototype; const get = proto.getItem; const set = proto.setItem; const rem = proto.removeItem;
  if (storage === "throws") {
    proto.getItem = function (k) { log("get", k); throw new DOMException("blocked", "SecurityError"); };
    proto.setItem = function (k) { log("set", k); throw new DOMException("blocked", "SecurityError"); };
  } else if (storage === "denied") {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } });
  } else {
    if (seed !== undefined && get.call(localStorage, "__dl_seeded") !== "1") {
      if (seed === null) rem.call(localStorage, "dl-theme"); else set.call(localStorage, "dl-theme", seed);
      set.call(localStorage, "__dl_seeded", "1");
    }
    window.__dlRawGet = (k) => get.call(localStorage, k);
    proto.getItem = function (k) { log("get", k); return get.call(this, k); };
    proto.setItem = function (k, v) { log("set", k); return set.call(this, k, v); };
  }
};

async function newContext(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", ...(options.colorScheme && { colorScheme: options.colorScheme }) });
  await context.route("**/*", (route) => { const host = new URL(route.request().url()).hostname; if (host === "127.0.0.1") return route.continue(); net.blocked += 1; return route.abort(); });
  await context.addInitScript(initScript, { seed: options.seed, storage: options.storage });
  return context;
}
async function open(context, url, { delayBundle = 0 } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const bundle = { served: false };
  if (delayBundle) {
    await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => { await new Promise((r) => setTimeout(r, delayBundle)); bundle.served = true; await route.continue(); });
  }
  await page.goto(url, { waitUntil: delayBundle ? "commit" : "load" });
  page.errors = errors; page.bundle = bundle; page.delayed = delayBundle > 0;
  consoleErrors.push(errors);
  return page;
}
// Prerendered pages already have content in #root: when the bundle is held back, wait until it is served and
// the page has loaded, then let the app mount and run its route effect.
const mounted = async (page) => {
  if (page.delayed) { const t = Date.now(); while (!page.bundle.served && Date.now() - t < 15000) await page.waitForTimeout(100); }
  await page.waitForLoadState("load");
  await page.waitForFunction(() => (document.getElementById("root")?.children.length ?? 0) > 0 && typeof window.__dlStorageLog !== "undefined");
  await page.waitForTimeout(600);
};
const state = (page) => page.evaluate(() => ({
  theme: document.documentElement.getAttribute("data-theme"),
  switching: document.documentElement.classList.contains("theme-switching"),
  metas: [...document.head.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute("content")),
  log: window.__dlStorageLog.filter((e) => e.endsWith(":dl-theme")),
  stored: window.__dlRawGet ? window.__dlRawGet("dl-theme") : "(unavailable)",
  hook: typeof window.__DL_THEME__,
}));
// The route effect (applyPageMetadata + applyRouteLock) also sets the title: wait for it (3 s max), then 100 ms.
const spa = (page, path) => page.evaluate(async (p) => { const before = document.title; history.pushState({}, "", p); dispatchEvent(new PopStateEvent("popstate")); const t = Date.now(); while (document.title === before && Date.now() - t < 3000) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 100)); return { path: location.pathname, theme: document.documentElement.getAttribute("data-theme") }; }, path);
const P = previewServer.origin; const N = normalServer.origin;

try {
  // T1 — anti-flash: attribute set by the inline script while the JS bundle is still held back (3 s).
  for (const [seed, expected] of [[null, "light"], ["dark", "dark"], ["light", "light"]]) {
    const ctx = await newContext({ seed }); const page = await open(ctx, `${P}/`, { delayBundle: 3000 });
    await page.waitForTimeout(300);
    const early = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    const before = !page.bundle.served;
    await mounted(page); const after = await state(page);
    check("T1", `anti-flash, stored ${seed ?? "(none)"} → ${expected} at 300 ms, bundle held`, before && early === expected && after.theme === expected, `early=${early} bundleHeld=${before} afterMount=${after.theme}`);
    await ctx.close();
  }

  // T2, T3, T4 — preference kept across reload, SPA navigation (5 routes) and a new tab.
  {
    const ctx = await newContext({ seed: "dark" }); const page = await open(ctx, `${P}/`); await mounted(page);
    await page.reload(); await mounted(page); const s = await state(page);
    check("T2", "reload keeps the stored preference (dark)", s.theme === "dark");
    await page.evaluate(() => { window.__dlMut = 0; new MutationObserver((l) => { window.__dlMut += l.length; }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); });
    const routes = ["/blog/", "/services/chatbot-ia/", "/audit-site-web/", "/en/", "/mentions-legales/"];
    const seen = []; for (const r of routes) seen.push(await spa(page, r));
    const mut = await page.evaluate(() => window.__dlMut);
    check("T3", "SPA navigation on 5 routes: attribute stays dark, no attribute change", seen.every((x) => x.theme === "dark") && mut === 0, `${seen.map((x) => `${x.path}=${x.theme}`).join(" ")}; changes=${mut}`);
    const tab = await open(ctx, `${P}/services/creation-site-web/`); await mounted(tab);
    check("T4", "new tab keeps the stored preference (dark)", (await state(tab)).theme === "dark");
    await ctx.close();
  }

  // T5 — two tabs: a choice in one tab is applied in the other (storage event).
  {
    const ctx = await newContext({ seed: null }); const a = await open(ctx, `${P}/`); await mounted(a); const b = await open(ctx, `${P}/blog/`); await mounted(b);
    const before = (await state(b)).theme;
    await a.evaluate(() => window.__DL_THEME__.setTheme("dark")); await b.waitForTimeout(400);
    const afterDark = (await state(b)).theme;
    await a.evaluate(() => window.__DL_THEME__.setTheme("light")); await b.waitForTimeout(400);
    check("T5", "two tabs synchronised (light → dark → light)", before === "light" && afterDark === "dark" && (await state(b)).theme === "light", `b: ${before} → ${afterDark} → ${(await state(b)).theme}`);
    await ctx.close();
  }

  // T6 — storage failures: Light, no error, choice still applied to the page.
  for (const mode of ["throws", "denied"]) {
    const ctx = await newContext({ storage: mode }); const page = await open(ctx, `${P}/`); await mounted(page);
    const s1 = await state(page);
    const ok = await page.evaluate(() => { try { return window.__DL_THEME__.setTheme("dark"); } catch { return "threw"; } });
    const s2 = await state(page);
    check("T6", `localStorage ${mode === "throws" ? "methods throw" : "access denied"}: light, 0 error, choice applied without throwing`, s1.theme === "light" && ok === true && s2.theme === "dark" && page.errors.length === 0, `start=${s1.theme} setTheme=${ok} after=${s2.theme} errors=${page.errors.length}`);
    await ctx.close();
  }

  // T7 — first visit: no write of dl-theme (load + SPA navigation + locked route).
  {
    const ctx = await newContext({ seed: null }); const page = await open(ctx, `${P}/`); await mounted(page);
    await spa(page, "/blog/"); await spa(page, "/design-system"); await spa(page, "/");
    const s = await state(page);
    check("T7", "first visit: 0 write of dl-theme, key absent", !s.log.some((e) => e.startsWith("set:")) && s.stored === null, `log=${s.log.join(",")} stored=${s.stored}`);
    await ctx.close();
  }

  // T8, T9 — locked routes, direct load (the served HTML is the prerendered home, baked in Light) and SPA.
  {
    const ctx = await newContext({ seed: "light" }); const page = await open(ctx, `${P}/design-system`, { delayBundle: 3000 });
    await page.waitForTimeout(300);
    const early = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), metas: document.head.querySelectorAll('meta[name="theme-color"]').length }));
    await mounted(page); const s = await state(page); const path = await page.evaluate(() => location.pathname);
    const back = await spa(page, "/"); const s2 = await state(page);
    check("T8", "/design-system with dl-theme=light: dark (before and after the app), back to / restores light, no write",
      early.theme === "dark" && early.metas === 0 && s.theme === "dark" && path === "/design-system" && back.theme === "light" && s2.metas.length === 1 && !s2.log.some((e) => e.startsWith("set:")),
      `early=${early.theme}/${early.metas} meta, app=${s.theme} on ${path}, back=${back.theme}, metas=${s2.metas.length}`);
    await ctx.close();
  }
  for (const route of ["/login", "/dashboard", "/espace-client", "/admin"]) {
    const ctx = await newContext({ seed: "light" }); const page = await open(ctx, `${P}${route}`, { delayBundle: 3000 });
    await page.waitForTimeout(300); const early = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await mounted(page); const path = await page.evaluate(() => location.pathname); const s = await state(page);
    const expected = /^\/(?:design-system|login|dashboard|espace-client|admin|sign-up|signup|register)(?:\/|$)/i.test(path) ? "dark" : "light";
    check("T9", `${route} with dl-theme=light: dark before the app; after the app, consistent with the current path`, early === "dark" && s.theme === expected, `early=${early}, app on ${path} → ${s.theme}`);
    await ctx.close();
  }

  // T10, T11 — theme-color only in Light; theme-switching for two frames only.
  {
    const ctx = await newContext({ seed: null }); const page = await open(ctx, `${P}/`); await mounted(page);
    const light = await state(page);
    const sw = await page.evaluate(() => { window.__DL_THEME__.setTheme("dark"); return document.documentElement.classList.contains("theme-switching"); });
    await page.waitForTimeout(200); const dark = await state(page);
    await page.evaluate(() => window.__DL_THEME__.setTheme("light")); await page.waitForTimeout(200); const light2 = await state(page);
    check("T10", "theme-color #F0F3F9 in Light only (added, removed, added back; never duplicated)", JSON.stringify(light.metas) === '["#F0F3F9"]' && dark.metas.length === 0 && JSON.stringify(light2.metas) === '["#F0F3F9"]', `light=${light.metas} dark=${dark.metas.length} light=${light2.metas}`);
    check("T11", "theme-switching set during the change, removed afterwards", sw === true && !dark.switching && !light2.switching, `during=${sw} after dark=${dark.switching} after light=${light2.switching}`);
    await ctx.close();
  }

  // T12 — prefers-color-scheme ignored.
  {
    const ctx = await newContext({ seed: null, colorScheme: "dark" }); const page = await open(ctx, `${P}/`); await mounted(page);
    check("T12", "prefers-color-scheme: dark without stored choice → light", (await state(page)).theme === "light");
    await ctx.close();
  }

  // T13 — normal build (switch disabled): Dark forced, storage never read nor written, no listener, no hook.
  {
    const ctx = await newContext({ seed: "light" }); const page = await open(ctx, `${N}/`, { delayBundle: 3000 });
    await page.waitForTimeout(300); const early = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await mounted(page); const nav = [await spa(page, "/blog/"), await spa(page, "/design-system"), await spa(page, "/")];
    const other = await open(ctx, `${N}/blog/`); await mounted(other);
    await other.evaluate(() => localStorage.setItem("dl-theme", "light")); await page.waitForTimeout(400);
    const s = await state(page);
    const reads = s.log.filter((e) => e.startsWith("get:")).length; const writes = s.log.filter((e) => e.startsWith("set:")).length;
    check("T13", "disabled build: dark everywhere, dl-theme never read nor written, other tab ignored, no hook, no theme-color",
      early === "dark" && nav.every((x) => x.theme === "dark") && s.theme === "dark" && reads === 0 && writes === 0 && s.hook === "undefined" && s.metas.length === 0 && !s.switching,
      `early=${early} nav=${nav.map((x) => x.theme).join("/")} reads=${reads} writes=${writes} hook=${s.hook} metas=${s.metas.length}`);
    await ctx.close();
  }

  // T14 — prerender protection: the preview HTML was serialized in Light (attribute + meta); at runtime the script
  // must correct it before the app and never duplicate the meta.
  {
    const baked = readFileSync(join(previewDist, "index.html"), "utf8");
    const bakedTheme = baked.match(/<html[^>]*data-theme="([^"]+)"/)?.[1]; const bakedMetas = (baked.match(/<meta[^>]+name="theme-color"/g) || []).length;
    const ctx = await newContext({ seed: "dark" }); const page = await open(ctx, `${P}/`, { delayBundle: 3000 });
    await page.waitForTimeout(300); const early = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), metas: document.head.querySelectorAll('meta[name="theme-color"]').length }));
    await ctx.close();
    const ctx2 = await newContext({ seed: "light" }); const page2 = await open(ctx2, `${P}/`); await mounted(page2); const s2 = await state(page2);
    await ctx2.close();
    check("T14", "prerendered Light HTML corrected before the app (dark: 0 meta) and meta never duplicated (light: 1)", early.theme === "dark" && early.metas === 0 && s2.metas.length === 1,
      `baked: theme=${bakedTheme}, ${bakedMetas} meta; stored dark → ${early.theme}/${early.metas} meta; stored light → ${s2.metas.length} meta`);
  }

  // T15 — the raw script with its build marker left unreplaced must not throw and must fall back to Dark.
  {
    const raw = readFileSync(join(root, "index.html"), "utf8").match(/<script>\s*\/\/ DL-THEME-01 anti-flash[\s\S]*?<\/script>/)[0];
    const ctx = await newContext({ seed: "light" }); const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.setContent(`<!doctype html><html><head><meta charset="UTF-8">${raw}</head><body></body></html>`);
    const theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    check("T15", "unreplaced build marker: no exception, dark", theme === "dark" && errors.length === 0, `theme=${theme} errors=${errors.length}`);
    await ctx.close();
  }

  // T18 — prerendered FR / EN pages, direct load then reload, JS bundle held 3 s: the right theme is on <html>
  // at 300 ms (before the app), still after the app, and data-theme never changes once parsing is over.
  {
    const routes = ["/", "/en/", "/services/creation-site-web/", "/blog/"];
    const plans = [[P, "dark", "dark"], [P, null, "light"], [P, "light", "light"], [N, "light", "dark"]];
    const bad = []; let runs = 0;
    for (const [origin, seed, expected] of plans) {
      const ctx = await newContext({ seed });
      for (const route of routes) {
        const page = await open(ctx, `${origin}${route}`, { delayBundle: 3000 });
        for (const pass of ["direct", "reload"]) {
          if (pass === "reload") { page.bundle.served = false; await page.reload({ waitUntil: "commit" }); }
          await page.waitForTimeout(300);
          const early = await page.evaluate(() => document.documentElement.getAttribute("data-theme")); const held = !page.bundle.served;
          await mounted(page);
          const s = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), late: window.__dlThemeChanges.filter((c) => c.phase !== "loading"), metas: document.head.querySelectorAll('meta[name="theme-color"]').length }));
          runs += 1;
          const label = `${origin === P ? "preview" : "normal"} ${route} ${pass} stored=${seed ?? "none"}`;
          if (!held || early !== expected || s.theme !== expected || s.late.length || s.metas !== (expected === "light" ? 1 : 0)) bad.push(`${label}: held=${held} early=${early} app=${s.theme} late=${JSON.stringify(s.late)} metas=${s.metas}`);
        }
        await page.close();
      }
      await ctx.close();
    }
    check("T18", "prerendered FR/EN pages, direct load and reload: correct theme before the app, no change after parsing", !bad.length, bad.length ? bad.slice(0, 3).join(" | ") : `${runs} loads (4 routes × direct/reload × 4 cases)`);
  }

  const errs = consoleErrors.flat();
  check("T16", "0 page or console error on all pages opened", errs.length === 0, errs.slice(0, 3).join(" | "));
  check("T17", "0 request outside 127.0.0.1", net.blocked === 0, `blocked=${net.blocked}`);
} catch (error) {
  await browser.close().catch(() => {}); await previewServer.close().catch(() => {}); await normalServer.close().catch(() => {});
  envError(`run interrupted: ${error.message.split("\n")[0]}`);
}
await browser.close(); await previewServer.close(); await normalServer.close();

const failed = results.filter((r) => !r.ok);
await mkdir(out, { recursive: true });
const md = [
  "# check-theme-core — LOT DL-THEME-01", "",
  `- Durée : ${((Date.now() - t0) / 60000).toFixed(2)} min — référence : ${refDist}`,
  `- **Résultat : ${failed.length ? `ÉCHEC (${failed.length})` : "PASS"}** — ${results.length} contrôles`, "",
  "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "**FAIL**"} | ${r.detail.replace(/\|/g, "/")} |`),
].join("\n");
await writeFile(join(out, "report.md"), md + "\n"); await writeFile(join(out, "report.json"), JSON.stringify({ results, net }, null, 2));
console.log(`\n${failed.length ? `FAIL — ${failed.length} check(s)` : "PASS"} — report: ${join(out, "report.md")}`);
process.exit(failed.length ? 1 : 0);
