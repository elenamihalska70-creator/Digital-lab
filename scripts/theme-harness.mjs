// DL-THEME-00-HARNESS — shared helpers for the Dark Mode non-regression checks.
// Deterministic page opening, computed-style fingerprints, <head> fingerprint, section screenshots,
// pixel comparison, keyboard walk and interactive states. Test-only: nothing here is imported by the site.
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { preview } from "vite";
import { chromium } from "playwright";

export const PROD_HOST = "www.digitallab.studio";
export const FIXED_TIME = new Date("2026-12-12T10:00:00Z");

// G2 isolation list (scripts/check-home-glow-isolation.mjs), extended with the properties a theme layer can touch.
export const PROPS = [
  "color", "-webkit-text-fill-color", "background-color", "background-image", "background-blend-mode",
  ...["top", "right", "bottom", "left"].flatMap((s) => [`border-${s}-color`, `border-${s}-width`, `border-${s}-style`]),
  "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
  "box-shadow", "text-shadow", "outline-color", "outline-style", "outline-width", "outline-offset",
  "opacity", "filter", "backdrop-filter", "mix-blend-mode",
  "fill", "stroke", "accent-color", "caret-color", "text-decoration-color", "color-scheme",
  "visibility", "display", "transform",
  ...["top", "right", "bottom", "left"].flatMap((s) => [`padding-${s}`, `margin-${s}`]),
];

export const FREEZE = "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } html { scroll-behavior: auto !important; }";
export const MASK = "video, iframe, canvas, .hero-smoke, .hero-glass-visual";

// Prerendered routes, read from a build (same rule as the G2 isolation check).
export async function listRoutes(root, base = "/") {
  const out = [];
  for (const name of await readdir(root)) {
    const full = join(root, name);
    if (name === "index.html") out.push(base);
    else if ((await stat(full)).isDirectory() && !["assets", "media", "videos"].includes(name)) out.push(...(await listRoutes(full, `${base}${name}/`)));
  }
  return out.sort();
}

export async function startServer(outDir, port) {
  const server = await preview({ configFile: false, build: { outDir }, preview: { host: "127.0.0.1", port, strictPort: true, allowedHosts: true }, logLevel: "error" });
  return { server, origin: `http://127.0.0.1:${port}`, prodOrigin: `http://${PROD_HOST}:${port}`, close: () => new Promise((r) => server.httpServer.close(r)) };
}

// The production hostname is mapped to the local server (as in check-consent-ui.mjs) so the consent UI can be shown.
export const launch = () => chromium.launch({ args: ["--no-proxy-server", `--host-resolver-rules=MAP ${PROD_HOST} 127.0.0.1`] });

export async function openPage(browser, url, { width, height, seed = "dark", reduced = true, scroll = true, refuseConsent = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: reduced ? "reduce" : "no-preference" });
  const net = { blocked: 0, writes: 0 };
  await context.route("**/*", (route) => {
    const req = route.request(); const host = new URL(req.url()).hostname;
    if (!["GET", "HEAD"].includes(req.method())) net.writes += 1;
    if (host === "127.0.0.1" || host === PROD_HOST) return route.continue();
    net.blocked += 1; return route.abort();
  });
  await context.routeWebSocket("**/*", (ws) => ws.close());
  await context.addInitScript((s) => {
    let x = 42; Math.random = () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
    if (s !== "none") { try { localStorage.setItem("dl-theme", s); } catch { /* storage unavailable */ } }
  }, seed);
  const tab = await context.newPage();
  await tab.clock.setFixedTime(FIXED_TIME);
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(url, { waitUntil: "load" });
  await tab.addStyleTag({ content: FREEZE });
  if (refuseConsent) { const refuse = tab.getByRole("button", { name: /Tout refuser|Reject all/ }); if (await refuse.count()) await refuse.first().click(); }
  await tab.evaluate(() => document.fonts.ready);
  if (scroll) {
    await tab.evaluate(() => document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; }));
    const h = await tab.evaluate(() => document.documentElement.scrollHeight);
    for (let pass = 0; pass < 2; pass += 1) for (let y = 0; y < h; y += 600) { await tab.evaluate((v) => scrollTo(0, v), y); await tab.waitForTimeout(90); }
    await tab.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 6000); })))));
    await tab.evaluate(() => scrollTo(0, 0));
  }
  await tab.evaluate(() => document.querySelectorAll("video").forEach((v) => { v.pause(); v.removeAttribute("autoplay"); try { v.currentTime = 0; } catch { /* not loaded */ } }));
  const signature = () => tab.evaluate(() => [...document.querySelectorAll("header *")].map((e) => e.className).join("|"));
  let previous = "";
  for (let i = 0; i < 10; i += 1) { await tab.waitForTimeout(250); const now = await signature(); if (now === previous) break; previous = now; }
  await tab.mouse.move(0, 0);
  await tab.waitForTimeout(150);
  return { context, tab, errors, net };
}

// Computed-style fingerprint of every element under the given roots (default: header, main, footer).
export const fingerprint = (tab, roots = "header, main, footer", { boxes = false } = {}) => tab.evaluate(({ PROPS, roots, boxes }) => {
  const out = {};
  const pathOf = (e) => { const parts = []; for (let x = e; x && x !== document.body; x = x.parentElement) { const i = [...x.parentElement.children].filter((c) => c.tagName === x.tagName).indexOf(x); parts.unshift(`${x.tagName.toLowerCase()}${i}`); } return parts.join(">"); };
  const clean = (list) => [...list].filter((c) => !c.startsWith("reveal") && c !== "is-visible");
  const ctxOf = (e) => { const s = e.closest("section"); return `${s ? clean(s.classList).join(".") : "-"}|${clean(e.classList).join(".")}`; };
  const all = [...document.querySelectorAll(roots)];
  const tops = all.filter((r) => !all.some((o) => o !== r && o.contains(r)));
  for (const root of tops) {
    for (const e of [root, ...root.querySelectorAll("*")]) {
      if (e.closest("video, canvas, iframe") && !e.matches("video, canvas, iframe")) continue;
      const reveal = [...e.classList].some((c) => c.startsWith("reveal"));
      const p = pathOf(e); const ctx = ctxOf(e);
      for (const pseudo of ["", "::before", "::after", "::placeholder", "::marker"]) {
        if (pseudo === "::placeholder" && !e.matches("input, textarea")) continue;
        if (pseudo === "::marker" && getComputedStyle(e).display !== "list-item") continue;
        const cs = getComputedStyle(e, pseudo || null);
        if ((pseudo === "::before" || pseudo === "::after") && (cs.content === "none" || cs.content === "normal")) continue;
        const props = {};
        for (const k of PROPS) { if (reveal && (k === "opacity" || k === "transform")) continue; props[k] = cs.getPropertyValue(k).split(location.origin).join(""); }
        if (pseudo) props.content = cs.content;
        if (boxes && !pseudo) { const r = e.getBoundingClientRect(); props.box = [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(","); }
        out[`${p}${pseudo}`] = { ctx, props };
      }
    }
  }
  return out;
}, { PROPS, roots, boxes });

export async function stableFingerprint(tab, roots, opts) {
  let previous = await fingerprint(tab, roots, opts);
  for (let i = 0; i < 5; i += 1) {
    await tab.waitForTimeout(300);
    const now = await fingerprint(tab, roots, opts);
    if (JSON.stringify(now) === JSON.stringify(previous)) return now;
    previous = now;
  }
  return previous;
}

// <html>, :root and <head> state: proves e.g. that no theme-color / color-scheme appears in Dark.
export const documentFingerprint = (tab) => tab.evaluate(() => {
  const html = document.documentElement; const css = (e, p) => getComputedStyle(e, p || null);
  return {
    htmlAttributes: Object.fromEntries([...html.attributes].map((a) => [a.name, a.value])),
    rootColorScheme: css(html).colorScheme,
    htmlBackground: `${css(html).backgroundColor} ${css(html).backgroundImage}`,
    bodyBackground: `${css(document.body).backgroundColor} ${css(document.body).backgroundImage}`,
    bodyColor: css(document.body).color,
    bodyBefore: `${css(document.body, "::before").backgroundImage.split(location.origin).join("")} ${css(document.body, "::before").opacity} ${css(document.body, "::before").mixBlendMode}`,
    meta: [...document.head.querySelectorAll("meta[name], meta[property]")].map((m) => `${m.getAttribute("name") || m.getAttribute("property")}=${m.getAttribute("content")}`),
    themeColor: [...document.head.querySelectorAll('meta[name="theme-color"]')].map((m) => `${m.getAttribute("content")}|${m.getAttribute("media") || ""}`),
    stylesheets: [...document.querySelectorAll('link[rel="stylesheet"], style')].map((s) => (s.tagName === "LINK" ? `link:${new URL(s.href).pathname}` : `style:${s.textContent.length}`)),
    // v1.1: type, length and FNV-1a hash of the text (line endings normalized) so the content is pinned, not only its size.
    inlineHeadScripts: [...document.head.querySelectorAll("script:not([src])")].map((s) => {
      const text = s.textContent.replace(/\r\n?/g, "\n"); let h = 0x811c9dc5;
      for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return `${s.type || "classic"}:${text.length}:${h.toString(16)}`;
    }),
  };
});

// v1.1: closed list of document changes validated for a LOT (theme-dark-allowlist.json "expectedDocument").
// Each expected change must be present EXACTLY on the branch (otherwise it is reported); only then is it removed
// before the comparison. Nothing else is excused: any other attribute, script, meta or stylesheet difference stays
// a regression. Stylesheet names are compared after replacing the Vite content hash (CSS content is checked by
// check:theme:core and its visual effect by the computed styles and screenshots of this harness).
export function applyExpectedDocument(expected, ref, branch) {
  if (!expected || !ref || !branch) return { ref, branch, problems: [] };
  const problems = []; const r = structuredClone(ref); const b = structuredClone(branch);
  for (const [name, value] of Object.entries(expected.htmlAttributes ?? {})) {
    if (b.htmlAttributes[name] !== value) problems.push(`<html ${name}> expected "${value}", found "${b.htmlAttributes[name] ?? "(absent)"}"`);
    else if (r.htmlAttributes[name] === undefined) delete b.htmlAttributes[name];
  }
  const prepend = expected.prependInlineHeadScripts ?? [];
  const first = b.inlineHeadScripts.slice(0, prepend.length);
  if (JSON.stringify(first) !== JSON.stringify(prepend)) problems.push(`first inline head script(s) ${JSON.stringify(first)} instead of ${JSON.stringify(prepend)}`);
  else b.inlineHeadScripts = b.inlineHeadScripts.slice(prepend.length);
  if (expected.stylesheetHash) {
    const re = new RegExp(expected.stylesheetHash.pattern);
    const norm = (list) => list.map((s) => s.replace(re, expected.stylesheetHash.replacement));
    r.stylesheets = norm(r.stylesheets); b.stylesheets = norm(b.stylesheets);
  }
  return { ref: r, branch: b, problems };
}

export const pageInfo = (tab) => tab.evaluate(() => ({
  sections: [...document.querySelectorAll("main > section")].map((s) => ({ cls: [...s.classList].filter((c) => !c.startsWith("reveal") && c !== "is-visible").join("."), h: Math.round(s.getBoundingClientRect().height * 10) / 10 })),
  text: (document.querySelector("main")?.innerText || "").replace(/\s+/g, " ").trim(),
  links: [...document.querySelectorAll("header a, main a, footer a")].map((a) => a.getAttribute("href")),
  media: [...document.querySelectorAll("main img, main video, main source")].map((m) => `${m.tagName}:${m.getAttribute("src") || ""}:${m.getAttribute("poster") || ""}`),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));

// One screenshot per header / main > section / footer, each well under the 16 384 px capture limit.
export async function sectionShots(tab) {
  const shots = [];
  const targets = await tab.evaluate(() => {
    const list = [];
    const header = document.querySelector(".navbar-frame") || document.querySelector("header");
    if (header) list.push({ name: "header", sel: header === document.querySelector(".navbar-frame") ? ".navbar-frame" : "header" });
    document.querySelectorAll("main > section").forEach((s, i) => list.push({ name: `s${String(i).padStart(2, "0")}-${[...s.classList].find((c) => c.endsWith("-section")) || "section"}`, sel: `main > section:nth-of-type(${[...s.parentElement.children].filter((c) => c.tagName === "SECTION").indexOf(s) + 1})` }));
    if (!document.querySelector("main > section") && document.querySelector("main")) list.push({ name: "main", sel: "main" });
    if (document.querySelector("footer")) list.push({ name: "footer", sel: "footer" });
    return list;
  });
  // The sticky header and the scroll-progress bar paint over a section while it is captured, at a width that depends
  // on the scroll position: hide them (visibility only, layout unchanged) for every capture except the header itself.
  const OVERLAYS = "theme-harness-overlays";
  for (const t of targets) {
    await tab.evaluate(([id, on]) => { document.getElementById(id)?.remove(); if (on) { const s = document.createElement("style"); s.id = id; s.textContent = ".navbar-frame, .navbar, .scroll-progress { visibility: hidden !important; }"; document.head.append(s); } }, [OVERLAYS, t.name !== "header"]);
    const loc = tab.locator(t.sel).first();
    const box = await loc.boundingBox();
    if (!box || box.height < 1) continue;
    if (box.height > 16000) { shots.push({ name: t.name, error: `height ${box.height}` }); continue; }
    shots.push({ name: t.name, height: Math.round(box.height), png: await loc.screenshot({ animations: "disabled", mask: [tab.locator(MASK)], maskColor: "#808080" }) });
  }
  await tab.evaluate((id) => { document.getElementById(id)?.remove(); scrollTo(0, 0); }, OVERLAYS);
  return shots;
}

// Count of pixels whose largest channel delta exceeds 24 (same rule as the G2 check). Runs in a blank page.
export async function pixelDiff(helper, a, b) {
  return helper.evaluate(async ([x, y]) => {
    const load = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: g.getImageData(0, 0, i.width, i.height).data }; };
    const [p, q] = [await load(x), await load(y)];
    if (p.w !== q.w || p.h !== q.h) return { size: `${p.w}x${p.h} vs ${q.w}x${q.h}`, pixels: -1 };
    let n = 0; for (let i = 0; i < p.d.length; i += 4) if (Math.max(Math.abs(p.d[i] - q.d[i]), Math.abs(p.d[i + 1] - q.d[i + 1]), Math.abs(p.d[i + 2] - q.d[i + 2])) > 24) n += 1;
    return { size: `${p.w}x${p.h}`, pixels: n };
  }, [a.toString("base64"), b.toString("base64")]);
}

// Tab walk from the top: role / name / path and whether a focus indicator is painted.
export async function keyboardWalk(tab, stops = 80) {
  await tab.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur?.(); });
  await tab.locator("body").focus().catch(() => {});
  const out = [];
  for (let i = 0; i < stops; i += 1) {
    await tab.keyboard.press("Tab");
    out.push(await tab.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return "body";
      const cs = getComputedStyle(e);
      const visible = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none";
      const path = []; for (let x = e; x && x !== document.body; x = x.parentElement) path.unshift(x.tagName.toLowerCase() + (x.id ? `#${x.id}` : ""));
      const name = (e.getAttribute("aria-label") || e.textContent || e.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 50);
      return `${e.tagName.toLowerCase()}|${e.getAttribute("role") || ""}|${name}|${path.slice(-4).join(">")}|${visible ? "focus-visible" : "NO-FOCUS-INDICATOR"}`;
    }));
  }
  return out;
}

// Interactive states: each sample is put in the state, then its card (or itself) is fingerprinted.
export const STATE_SAMPLES = [
  { id: "btn-primary", sel: "main .btn-primary", states: ["hover", "focus"] },
  { id: "btn-secondary", sel: "main .btn-secondary", states: ["hover", "focus"] },
  { id: "navbar-link", sel: ".navbar-menu > a", states: ["hover", "focus"], desktop: true },
  { id: "navbar-cta", sel: ".navbar-cta", states: ["hover", "focus"], desktop: true },
  { id: "lang-switch", sel: ".lang-switcher-link", states: ["hover", "focus"], desktop: true },
  { id: "footer-link", sel: "footer a", states: ["hover", "focus"] },
  { id: "project-card", sel: ".project-card", states: ["hover"] },
  { id: "project-card-focus", sel: ".project-card a, .project-card button", states: ["focus"] },
  { id: "article-card", sel: ".article-card", states: ["hover"] },
  { id: "article-card-focus", sel: ".article-card a, .article-card button", states: ["focus"] },
  { id: "service-accordion", sel: ".service-accordion-card summary", states: ["hover", "focus", "open"] },
  { id: "faq", sel: ".faq-item summary", states: ["hover", "focus", "open"] },
  { id: "sm-faq", sel: ".sm-faq-item summary", states: ["hover", "focus", "open"] },
  { id: "contact-field", sel: ".contact-form input:not([type=hidden]), .contact-form textarea", states: ["focus"] },
  { id: "estimator-option", sel: ".estimator-options button:not(.is-selected)", states: ["hover", "focus", "select"] },
  { id: "estimator-checkbox", sel: ".estimator-panel input[type=checkbox], .unified-estimator input[type=checkbox]", states: ["focus", "select"] },
  { id: "ai-lab-carousel-arrow", sel: ".ai-lab-carousel-arrow", states: ["hover", "focus"] },
  { id: "ai-lab-carousel-dot", sel: ".ai-lab-carousel-dots button", states: ["hover", "focus"] },
];
const CARD = ".project-card, .article-card, .service-accordion-card, .faq-item, .sm-faq-item, .contact-form, .estimator-options, .estimator-panel, .ai-lab-carousel, .navbar, footer";

export async function stateFingerprints(tab, { desktop }) {
  const out = {};
  for (const s of STATE_SAMPLES) {
    if (s.desktop && !desktop) continue;
    const loc = tab.locator(s.sel).filter({ visible: true }).first();
    if (!(await loc.count())) continue;
    for (const state of s.states) {
      await tab.mouse.move(0, 0); await tab.evaluate(() => document.activeElement?.blur?.());
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      if (state === "hover") await loc.hover({ force: true }).catch(() => {});
      if (state === "focus") { await tab.keyboard.press("Shift"); await loc.focus().catch(() => {}); }
      if (state === "open" || state === "select") await loc.click({ force: true }).catch(() => {});
      await tab.waitForTimeout(60);
      const root = await loc.evaluate((e, CARD) => { const c = e.closest(CARD) || e; c.setAttribute("data-theme-harness", "1"); return true; }, CARD);
      if (root) out[`${s.id}:${state}`] = await fingerprint(tab, "[data-theme-harness]");
      await tab.evaluate(() => document.querySelectorAll("[data-theme-harness]").forEach((e) => e.removeAttribute("data-theme-harness")));
      if (state === "open" || state === "select") await loc.click({ force: true }).catch(() => {}); // restore
    }
  }
  return out;
}

export function diffFingerprints(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]); const out = [];
  for (const k of keys) {
    if (!a[k] || !b[k]) { out.push({ k, prop: "(element)", ctx: (a[k] || b[k]).ctx, a: !!a[k], b: !!b[k] }); continue; }
    for (const p of Object.keys({ ...a[k].props, ...b[k].props })) if (a[k].props[p] !== b[k].props[p]) out.push({ k, prop: p, ctx: b[k].ctx, a: a[k].props[p], b: b[k].props[p] });
  }
  return out;
}

export function diffValues(a, b, prefix = "") {
  const out = [];
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const k of keys) { const x = JSON.stringify(a?.[k]); const y = JSON.stringify(b?.[k]); if (x !== y) out.push({ k: prefix + k, a: a?.[k], b: b?.[k] }); }
  return out;
}

// Known reference instability (theme-dark-allowlist.json "knownUnstable"): strict match on route, width, part,
// section class, element class and property, and every value involved must be one of the observed values.
export function knownUnstableMatch(entries, cell, part, d) {
  const [section = "", element = ""] = String(d.ctx ?? "").split("|");
  return entries.find((e) => e.route === cell.route && e.width === cell.width && e.part === part
    && section.split(".").includes(e.sectionClass) && element.split(".").includes(e.elementClass)
    && e.properties.includes(d.prop) && [d.a, d.b].every((v) => e.observedValues.includes(v))) ?? null;
}
