// DL-THEME-00-HARNESS — Dark Mode non-regression: reference build vs branch build, levels 1 to 4.
//
//   THEME_MAIN_DIST=<reference dist> node scripts/check-theme-dark-isolation.mjs            reference x2 + branch (./dist)
//   THEME_MAIN_DIST=<reference dist> node scripts/check-theme-dark-isolation.mjs --noise    reference x3, no branch
//   ... --write-reference <dir>    also export the reference run (fingerprints, captures, parameters)
//   THEME_ONLY=/,/blog/            investigation only: the report is marked invalid for validation
//
// The reference is measured twice: anything differing between those two runs is "unstable" and reported apart
// (exit 2 unless allow-listed). Differences reference -> branch outside unstable and allow-listed entries are
// regressions (exit 1). Known instabilities listed in theme-dark-allowlist.json "knownUnstable" are reported as explicit
// warnings (exit 4, never 0). Environment errors exit 3. Every request outside 127.0.0.1 / the mapped prod host is aborted.
//
// Levels: 1-A full fingerprint (16 routes, 1440 + 390), 1-B header + layout boxes (1181, 1180, 768), 1-C homepage
// at 768, 1-D first visit without stored key, 2 section screenshots, 3 interactive states, menu and consent UI,
// 4 keyboard walk. Run `npm run build` first.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  launch, startServer, openPage, listRoutes, stableFingerprint, fingerprint, documentFingerprint, pageInfo,
  sectionShots, pixelDiff, keyboardWalk, stateFingerprints, diffFingerprints, diffValues, knownUnstableMatch, applyExpectedDocument, PROPS, FREEZE, MASK, FIXED_TIME,
} from "./theme-harness.mjs";

const args = process.argv.slice(2);
const NOISE = args.includes("--noise");
const writeRefIndex = args.indexOf("--write-reference");
const WRITE_REF = writeRefIndex >= 0 ? args[writeRefIndex + 1] : null;
const ONLY = process.env.THEME_ONLY?.split(",").map((r) => r.trim()).filter(Boolean);
const refDist = process.env.THEME_MAIN_DIST;
const branchDist = fileURLToPath(new URL("../dist/", import.meta.url));
const artifacts = fileURLToPath(new URL(`../theme-review.local/dark/${NOISE ? "noise" : "isolation"}/`, import.meta.url));
const t0 = Date.now();

const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!refDist || !existsSync(join(refDist, "index.html"))) envError("set THEME_MAIN_DIST to a prerendered build of the reference (index.html missing).");
if (!NOISE && !existsSync(join(branchDist, "index.html"))) envError("./dist missing: run `npm run build` first.");

const lists = JSON.parse(await readFile(new URL("./theme-dark-allowlist.json", import.meta.url), "utf8"));
const allowlist = lists.entries;
const knownUnstable = lists.knownUnstable ?? [];
const expectedDocument = lists.expectedDocument ?? null;
const HARNESS_VERSION = "1.1.0";
const allowed = (cell, d) => allowlist.some((e) => (e.route === "*" || e.route === cell.route) && (e.width === "*" || e.width === cell.width) && d.ctx.includes(e.selector) && (e.property === "*" || e.property === d.prop));

const refRoutes = await listRoutes(refDist);
const branchRoutes = NOISE ? refRoutes : await listRoutes(branchDist);
if (JSON.stringify(refRoutes) !== JSON.stringify(branchRoutes)) envError(`route lists differ:\nref    ${refRoutes}\nbranch ${branchRoutes}`);
const routes = refRoutes.filter((r) => !ONLY || ONLY.includes(r));
const HOME = ["/", "/en/"];
const KEYBOARD_ROUTES = ["/", "/en/", "/services/gestion-reseaux-sociaux/", "/blog/5-taches-automatiser-chatbot-ia-pme/"];
const NO_SEED_ROUTES = ["/", "/en/", "/blog/", "/services/chatbot-ia/", "/projects/microassist/"];
const STATE_390 = ["/", "/en/", "/services/gestion-reseaux-sociaux/"];

const servers = { ref: await startServer(refDist, 4371) };
if (!NOISE) servers.branch = await startServer(branchDist, 4372);
const TARGETS = NOISE ? [["ref", "ref"], ["ref2", "ref"], ["ref3", "ref"]] : [["ref", "ref"], ["ref2", "ref"], ["branch", "branch"]];
const LAST = TARGETS[2][0];

const browser = await launch();
const helper = await (await browser.newContext()).newPage();
const failures = []; const unstableReport = []; const warnings = []; const cells = []; const network = { blocked: 0, writes: 0 };
const fail = (cell, kind, detail) => failures.push({ cell: cell.label, kind, detail });
await mkdir(artifacts, { recursive: true });
const sha = (() => { try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "?"; } })();

// One measurement of one cell on one target.
async function measure(cell, server) {
  const origin = cell.prod ? server.prodOrigin : server.origin;
  const opened = await openPage(browser, origin + cell.route, { width: cell.width, height: cell.height, seed: cell.seed ?? "dark", scroll: cell.scroll !== false, refuseConsent: !cell.consent });
  const { context, tab, errors, net } = opened;
  try {
    const r = { errors };
    if (cell.consent) {
      r.fp = await stableFingerprint(tab, ".consent-banner, footer .footer-consent-button");
      r.bannerShown = await tab.locator(".consent-banner").count();
      const customize = tab.locator(".consent-banner .consent-button").nth(1);
      if (await customize.count()) { await customize.click(); await tab.waitForTimeout(150); r.dialog = await fingerprint(tab, ".consent-dialog"); }
    } else if (cell.headerOnly) {
      r.fp = await stableFingerprint(tab, ".navbar-frame, header", { boxes: true });
      if (cell.width <= 1180) { await tab.locator(".navbar-burger").click(); await tab.waitForTimeout(200); r.menu = await fingerprint(tab, ".navbar-frame, header", { boxes: true }); await tab.keyboard.press("Escape"); }
    } else {
      r.fp = await stableFingerprint(tab, "header, main, footer");
      r.info = await pageInfo(tab);
      r.doc = await documentFingerprint(tab);
      if (cell.shots) r.shots = await sectionShots(tab);
      if (cell.keyboard) r.keyboard = await keyboardWalk(tab, 80);
      if (cell.states) { await tab.reload({ waitUntil: "load" }); await tab.addStyleTag({ content: FREEZE }); await tab.evaluate(() => document.fonts.ready); r.states = await stateFingerprints(tab, { desktop: cell.width > 1180 }); }
      if (cell.menu) { await tab.evaluate(() => scrollTo(0, 0)); await tab.locator(".navbar-burger").click(); await tab.waitForTimeout(200); r.menu = await fingerprint(tab, ".navbar-frame, header", { boxes: true }); }
    }
    network.blocked += net.blocked; network.writes += net.writes;
    return r;
  } finally { await context.close(); }
}

const fpCompare = (cell, a, b) => diffFingerprints(a ?? {}, b ?? {});
function compare(cell, runs) {
  const [A, B, C] = TARGETS.map(([n]) => runs[n]);
  const result = { label: cell.label, level: cell.level, unstable: 0, regressions: 0, notes: [] };
  const pairs = [["fp", A.fp, B.fp, C.fp], ["menu", A.menu, B.menu, C.menu], ["dialog", A.dialog, B.dialog, C.dialog]];
  for (const [state, s] of Object.entries(A.states ?? {})) pairs.push([`state ${state}`, s, B.states?.[state], C.states?.[state]]);
  for (const [name, a, b, c] of pairs) {
    if (!a && !c) continue;
    const unstableAll = fpCompare(cell, a, b);
    const keys = new Set(unstableAll.map((u) => `${u.k}|${u.prop}`));
    const realAll = fpCompare(cell, a, c).filter((d) => !keys.has(`${d.k}|${d.prop}`) && !allowed(cell, d));
    // Known instabilities become explicit warnings (exit 4), never silent passes; anything else is unchanged.
    const known = [...unstableAll.map((d) => ({ d, src: "reference" })), ...realAll.map((d) => ({ d, src: "branch" }))]
      .map(({ d, src }) => ({ d, src, entry: knownUnstableMatch(knownUnstable, cell, name, d) })).filter((x) => x.entry);
    for (const { d, src, entry } of known) warnings.push({ id: entry.id, cell: cell.label, part: name, source: src, element: d.k, property: d.prop, values: [d.a, d.b], reviewAt: entry.reviewAt });
    const isKnown = (d) => known.some((x) => x.d === d);
    const unstable = unstableAll.filter((d) => !isKnown(d));
    const real = realAll.filter((d) => !isKnown(d));
    result.warnings = (result.warnings ?? 0) + known.length;
    if (unstable.length) { result.unstable += unstable.length; unstableReport.push({ cell: cell.label, part: name, count: unstable.length, sample: unstable.slice(0, 5) }); }
    if (real.length) { result.regressions += real.length; fail(cell, `${name}: ${real.length} computed-style difference(s)`, real.slice(0, 5)); }
  }
  if (cell.consent && A.bannerShown !== C.bannerShown) fail(cell, "consent banner presence differs", [A.bannerShown, C.bannerShown]);
  if (A.info) {
    for (const k of ["text", "links", "media"]) if (JSON.stringify(A.info[k]) !== JSON.stringify(C.info[k])) fail(cell, `${k} differ`, diffValues({ v: A.info[k] }, { v: C.info[k] }).length);
    if (A.info.sections.map((s) => s.cls).join() !== C.info.sections.map((s) => s.cls).join()) fail(cell, "section order differs", null);
    C.info.sections.forEach((s, i) => { const d = Math.abs(s.h - (A.info.sections[i]?.h ?? 0)); if (d > 1) fail(cell, `section ${s.cls} height ${A.info.sections[i]?.h} -> ${s.h}`, null); });
    if (C.info.overflow !== A.info.overflow) fail(cell, `horizontal overflow ${A.info.overflow} -> ${C.info.overflow}`, null);
    const docNoise = diffValues(A.doc, B.doc).map((d) => d.k);
    const expected = applyExpectedDocument(expectedDocument, A.doc, C.doc);
    if (expected.problems.length) { result.regressions += expected.problems.length; fail(cell, "expected document change missing or different", expected.problems); }
    const docDiff = diffValues(expected.ref, expected.branch).filter((d) => !docNoise.includes(d.k));
    if (docNoise.length) unstableReport.push({ cell: cell.label, part: "document", count: docNoise.length, sample: docNoise });
    if (docDiff.length) { result.regressions += docDiff.length; fail(cell, "document / <head> differs", docDiff); }
  }
  if (C.errors.length && !A.errors.length) fail(cell, "new page errors", C.errors);
  if (A.errors.length) result.notes.push(`page errors already on the reference: ${A.errors.join(" | ")}`);
  if (A.keyboard) {
    const kbNoise = A.keyboard.some((s, i) => s !== B.keyboard[i]);
    if (kbNoise) unstableReport.push({ cell: cell.label, part: "keyboard", count: A.keyboard.filter((s, i) => s !== B.keyboard[i]).length });
    const diff = A.keyboard.map((s, i) => (s !== C.keyboard[i] ? { i, ref: s, branch: C.keyboard[i] } : null)).filter(Boolean);
    if (diff.length && !kbNoise) fail(cell, `keyboard walk: ${diff.length} stop(s) differ`, diff.slice(0, 5));
    result.focusMissing = A.keyboard.filter((s) => s.endsWith("NO-FOCUS-INDICATOR")).length;
  }
  return result;
}

async function compareShots(cell, runs, result) {
  const [A, B, C] = TARGETS.map(([n]) => runs[n]);
  if (!A.shots) return;
  result.sections = [];
  for (const s of A.shots) {
    const b = B.shots.find((x) => x.name === s.name); const c = C.shots.find((x) => x.name === s.name);
    if (s.error || !c || c.error) { fail(cell, `section ${s.name}: ${s.error || c?.error || "missing on the branch"}`, null); continue; }
    const noise = await pixelDiff(helper, s.png, b.png);
    const real = await pixelDiff(helper, s.png, c.png);
    const verdict = real.pixels === 0 ? "identique" : real.pixels > 0 && noise.pixels >= 0 && real.pixels <= noise.pixels ? "bruit" : "REGRESSION";
    result.sections.push({ name: s.name, height: s.height, noise: noise.pixels, real: real.pixels, verdict });
    if (noise.pixels !== 0) unstableReport.push({ cell: cell.label, part: `pixels ${s.name}`, count: noise.pixels });
    if (verdict === "REGRESSION") {
      fail(cell, real.pixels < 0 ? `section ${s.name}: size changed` : `section ${s.name}: ${real.pixels} pixel(s) beyond noise (${noise.pixels})`, real.size);
      const dir = join(artifacts, "shots", cell.label.replace(/[^a-z0-9]+/gi, "_"));
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${s.name}-ref.png`), s.png); await writeFile(join(dir, `${s.name}-${LAST}.png`), c.png);
    }
  }
  if (WRITE_REF) { const ref = join(WRITE_REF, "captures", cell.label.replace(/[^a-z0-9]+/gi, "_")); await mkdir(ref, { recursive: true }); for (const s of A.shots) if (s.png) await writeFile(join(ref, `${s.name}.png`), s.png); }
}

// ---------------- matrix ----------------
const matrix = [];
for (const [width, height] of [[1440, 900], [390, 844]]) for (const route of routes) matrix.push({ level: "1-A/2/3/4", route, width, height, shots: true, keyboard: KEYBOARD_ROUTES.includes(route), states: width === 1440 || STATE_390.includes(route), menu: width === 390 && HOME.includes(route) });
for (const width of [1181, 1180, 768]) for (const route of routes) matrix.push({ level: "1-B", route, width, height: width === 768 ? 1024 : 900, headerOnly: true, scroll: false });
for (const route of HOME.filter((r) => routes.includes(r))) matrix.push({ level: "1-C", route, width: 768, height: 1024 });
for (const route of NO_SEED_ROUTES.filter((r) => routes.includes(r))) matrix.push({ level: "1-D", route, width: 1440, height: 900, seed: "none" });
if (routes.includes("/")) for (const [width, height] of [[1440, 900], [390, 844]]) matrix.push({ level: "3-consent", route: "/", width, height, consent: true, prod: true, scroll: false });
matrix.forEach((c) => { c.label = `${c.level} ${c.route} @${c.width}${c.seed === "none" ? " (sans clé)" : ""}`; });

try {
  for (const cell of matrix) {
    const runs = {};
    for (const [name, server] of TARGETS) runs[name] = await measure(cell, servers[server]);
    const result = compare(cell, runs);
    await compareShots(cell, runs, result);
    cells.push(result);
    if (WRITE_REF) {
      const ref = runs.ref; const file = join(WRITE_REF, "mesures", `${cell.label.replace(/[^a-z0-9]+/gi, "_")}.json`);
      await mkdir(join(WRITE_REF, "mesures"), { recursive: true });
      await writeFile(file, JSON.stringify({ cell: { ...cell }, fingerprint: ref.fp, menu: ref.menu, dialog: ref.dialog, states: ref.states, info: ref.info, document: ref.doc, keyboard: ref.keyboard, sections: ref.shots?.map((s) => ({ name: s.name, height: s.height })) }));
    }
    process.stdout.write(`${result.regressions ? "✗" : result.unstable ? "~" : "✓"} ${cell.label}  regressions=${result.regressions} unstable=${result.unstable}${result.sections ? ` sections=${result.sections.length}` : ""}\n`);
  }
} catch (error) {
  // A browser / network failure is an environment error (exit 3), never reported as a regression (exit 1).
  await browser.close().catch(() => {});
  for (const s of Object.values(servers)) await s.close().catch(() => {});
  envError(`run interrupted: ${error.message.split("\n")[0]}`);
} finally {
  await browser.close().catch(() => {});
  for (const s of Object.values(servers)) await s.close();
}

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const playwrightVersion = JSON.parse(await readFile(new URL("../node_modules/playwright/package.json", import.meta.url), "utf8")).version;
const params = {
  harnessVersion: HARNESS_VERSION,
  expectedDocument,
  mode: NOISE ? "noise (reference x3)" : "isolation (reference x2 + branch)", valid: !ONLY, only: ONLY ?? null, commit: sha,
  referenceDist: refDist, branchDist: NOISE ? null : branchDist, routes, cells: matrix.length, node: process.version, playwright: playwrightVersion,
  chromium: (await launch().then(async (b) => { const v = b.version(); await b.close(); return v; })),
  viewports: "1440x900, 390x844 (full); 1181x900, 1180x900, 768x1024 (header); 768x1024 (home)", reducedMotion: "reduce", freezeCss: FREEZE,
  fixedTime: FIXED_TIME.toISOString(), randomSeed: 42, storageSeed: "dl-theme=dark (except level 1-D: none)", mask: MASK, pixelRule: "channel delta > 24", props: PROPS,
  network, minutes,
};
const status = failures.length ? "FAIL (régression)" : unstableReport.length ? "INSTABLE (instabilité non répertoriée)" : warnings.length ? "AVERTISSEMENT (instable connue uniquement)" : "PASS";
const report = { params, status, failures, unstable: unstableReport, warnings, cells, allowlist, knownUnstable };
await writeFile(join(artifacts, "report.json"), JSON.stringify(report, null, 1));
const md = [
  `# check-theme-dark-isolation — ${params.mode}`, "", `- Commit : \`${sha}\`${ONLY ? " — **filtre THEME_ONLY : rapport non valable pour la validation**" : ""}`,
  `- Cellules : ${matrix.length} — durée ${minutes} min — Playwright ${playwrightVersion}, Chromium ${params.chromium}, Node ${process.version}`,
  `- Requêtes hors local annulées : ${network.blocked} — écritures réseau : ${network.writes}`,
  `- **Statut : ${status}** — harnais v${HARNESS_VERSION}`,
  `- Exceptions de document appliquées : ${expectedDocument ? `${expectedDocument.id} (${expectedDocument.lot}) — <html> ${JSON.stringify(expectedDocument.htmlAttributes)}, script(s) en tête ${JSON.stringify(expectedDocument.prependInlineHeadScripts)}, hachage Vite des feuilles de style normalisé` : "aucune"}`,
  `- **Régressions : ${failures.length}** — instabilités non répertoriées : ${unstableReport.length} — avertissements (instables connues) : ${warnings.length}`, "",
  "| Cellule | Régressions | Instables | Sections (identique / bruit / régression) | Arrêts clavier sans focus visible |", "|---|---|---|---|---|",
  ...cells.map((c) => `| ${c.label} | ${c.regressions} | ${c.unstable} | ${c.sections ? ["identique", "bruit", "REGRESSION"].map((v) => c.sections.filter((s) => s.verdict === v).length).join(" / ") : "—"} | ${c.focusMissing ?? "—"} |`),
  "", "## Échecs", ...(failures.length ? failures.map((f) => `- ${f.cell} — ${f.kind}${f.detail ? ` — \`${JSON.stringify(f.detail).slice(0, 400)}\`` : ""}`) : ["Aucun."]),
  "", "## Avertissements — instables connues (non comptées comme PASS)", ...(warnings.length ? warnings.map((w) => `- ${w.id} — ${w.cell} — ${w.part} — ${w.property} ${w.values.join(" → ")} (${w.source}) — à réévaluer : ${w.reviewAt}`) : ["Aucun."]),
  "", "## Instabilités non répertoriées de la référence", ...(unstableReport.length ? unstableReport.map((u) => `- ${u.cell} — ${u.part} — ${u.count}${u.sample ? ` — \`${JSON.stringify(u.sample).slice(0, 300)}\`` : ""}`) : ["Aucune."]),
].join("\n");
await writeFile(join(artifacts, "report.md"), md);
if (WRITE_REF) { await writeFile(join(WRITE_REF, "parametres.json"), JSON.stringify(params, null, 1)); await writeFile(join(WRITE_REF, "rapport-reference.md"), md); }
console.log(`\n${md.split("\n").slice(0, 6).join("\n")}\nReport: ${join(artifacts, "report.md")}`);
process.exit(failures.length ? 1 : unstableReport.length ? 2 : warnings.length ? 4 : 0);
