// LOT DL-THEME-03 — readability inventory with the improved measure (scripts/theme-contrast.mjs), cahier § 6.
//   --calibrate : M5, run on the LOT 2 preview build (commit 032dbc8, THEME_PREVIEW_DIST). Known real defects must stay
//                 confirmed, known false positives must be lifted. Nothing in the LOT 2 check is changed.
//   (default)   : H13, run on this LOT's preview build. LOT 3 chrome must have no remaining defect.
// Same pages as L3 of LOT 2: 16 routes, Light, 1440 x 900 and 390 x 844, after the scroll pass.
// Every request outside 127.0.0.1 is aborted. Exit 0 = pass, 1 = failure, 3 = environment error.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, startServer, openPage, listRoutes } from "./theme-harness.mjs";
import { measureInPage, pixelArbitrate, LOT3_CHROME } from "./theme-contrast.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const calibrate = process.argv.includes("--calibrate");
const dist = process.env.THEME_PREVIEW_DIST || join(root, "theme-review.local", "dist-preview");
const out = join(root, "theme-review.local", calibrate ? "contrast-calibration" : "contrast-inventory");
const envError = (m) => { console.error(`ENVIRONMENT ERROR — ${m}`); process.exit(3); };
if (!existsSync(join(dist, "index.html"))) envError(`preview build missing: ${dist}`);
await mkdir(out, { recursive: true });
const t0 = Date.now();
const browser = await launch().catch((e) => envError(`Chromium: ${e.message}`));
const S = await startServer(dist, 4397).catch((e) => envError(`server: ${e.message}`));
const helper = await browser.newPage();
const routes = await listRoutes(dist);
const all = []; const net = { blocked: 0, writes: 0 }; const errors = []; let shots = 0;
for (const route of routes) for (const [width, height] of [[1440, 900], [390, 844]]) {
  const o = await openPage(browser, `${S.origin}${route}`, { width, height, seed: "light" });
  net.blocked += o.net.blocked; net.writes += o.net.writes; errors.push(...o.errors);
  const items = await o.tab.evaluate(measureInPage, { route, chrome: LOT3_CHROME });
  const r = await pixelArbitrate(o.tab, helper, items);
  shots += r.shots;
  all.push(...items.map((i) => ({ ...i, width })));
  await o.context.close();
  process.stdout.write(".");
}
await S.close(); await browser.close();
console.log("");

// Classification against the historical measure (M0 = LOT 2 L3).
for (const i of all) {
  const oldFails = i.old !== null && i.old + 1e-6 < i.min;
  const fails = i.verdict === "confirmed" || i.verdict === "undetermined";
  i.cls = oldFails ? (i.verdict === "confirmed" ? "confirmé" : i.verdict === "undetermined" ? "indéterminé" : "faux positif levé") : fails ? "hors liste" : "image vérifiée";
}
const old = all.filter((i) => i.cls !== "hors liste" && i.cls !== "image vérifiée");
const count = (arr, k) => arr.filter((i) => i.cls === k).length;
const lots = ["LOT 3", "LOT 4", "LOT 5", "LOT 6"];
const results = []; const check = (id, label, ok, detail) => { results.push({ id, label, ok, detail }); console.log(`${ok ? "✓" : "✗"} ${id} ${label} — ${detail}`); };

// Groups: component (where) per route, as in the LOT 2 grouped inventory.
const groupKey = (i) => `${i.owner}|${i.where}|${i.color}`;
const groups = new Map();
for (const i of all.filter((x) => x.cls !== "image vérifiée")) { const k = groupKey(i); const g = groups.get(k) ?? { owner: i.owner, where: i.where, color: i.color, n: 0, routes: new Set(), cls: {}, min: Infinity, px: null }; g.n += 1; g.routes.add(i.route); g.cls[i.cls] = (g.cls[i.cls] ?? 0) + 1; g.min = Math.min(g.min, i.ratio); if (i.px !== undefined) g.px = g.px === null ? i.px : Math.min(g.px, i.px); groups.set(k, g); }

if (calibrate) {
  const sel = (f) => old.filter(f);
  const homeCards = sel((i) => (i.route === "/" || i.route === "/en/") && /(trust|method|improvements|included|projects|proof)-section/.test(i.where));
  const auditHero = sel((i) => i.route === "/audit-site-web/" && /audit-landing-hero/.test(i.where));
  const footer = sel((i) => /^footer|footer/.test(i.where) && i.owner === "LOT 3");
  const sm = sel((i) => /sm-section/.test(i.where));
  const cases = sel((i) => /case-section/.test(i.where));
  const article = sel((i) => /^\/blog\/[^/]+\/$/.test(i.route));
  const pct = (arr, k) => (arr.length ? `${count(arr, k)}/${arr.length}` : "0/0");
  check("M5a", "known real defects stay confirmed: white text on the home cards (LOT 4), audit page hero (LOT 6)", homeCards.length > 0 && auditHero.length > 0 && count(homeCards, "confirmé") === homeCards.length && count(auditHero, "confirmé") === auditHero.length,
    `home cards ${pct(homeCards, "confirmé")} confirmed, audit hero ${pct(auditHero, "confirmé")} confirmed`);
  // A case still confirmed in these areas must be confirmed on screen (M3 pixel ratio under the threshold), never by
  // the colour arithmetic alone: those are real defects (e.g. links left in the browser default blue on a dark panel).
  const pixelOnly = [sm, cases, article].flat().filter((i) => i.cls === "confirmé");
  const notPixel = pixelOnly.filter((i) => !(i.method === "M3" && i.px + 1e-6 < i.min));
  check("M5b", "known false positives lifted: footer entirely; in sm-section, case-section and the blog article every remaining case is confirmed on screen (M3)", footer.length > 0 && count(footer, "faux positif levé") === footer.length && !notPixel.length,
    `footer ${pct(footer, "faux positif levé")} lifted; sm-section ${pct(sm, "faux positif levé")} lifted (${count(sm, "confirmé")} confirmed, ${count(sm, "indéterminé")} undetermined); case-section ${pct(cases, "faux positif levé")} lifted (${count(cases, "confirmé")} confirmed, ${count(cases, "indéterminé")} undetermined); article ${pct(article, "faux positif levé")} lifted (${count(article, "confirmé")} confirmed, ${count(article, "indéterminé")} undetermined); remaining confirmed: ${pixelOnly.length}, all on screen: ${notPixel.length ? `no (${notPixel.length})` : `yes (M3 ${Math.min(...pixelOnly.map((i) => i.px))}–${Math.max(...pixelOnly.map((i) => i.px))}:1)`}`);
  check("M5c", "historical measure reproduced (same failures as L3 of LOT 2: 2 648)", old.length === 2648, `${old.length} historical failures re-measured`);
} else {
  const lot3 = all.filter((i) => i.owner === "LOT 3" && (i.cls === "confirmé" || i.cls === "indéterminé" || i.cls === "hors liste"));
  check("H13", "inventory with the improved measure: no remaining LOT 3 defect (chrome), other gaps attributed to LOTs 4 to 6", !lot3.length,
    `${lot3.length} LOT 3 item(s)${lot3.length ? `: ${[...new Set(lot3.map((i) => `${i.route} @${i.width} ${i.where} "${i.text}" ${i.ratio}${i.px !== undefined ? `/${i.px}px` : ""}`))].slice(0, 8).join("; ")}` : ""}`);
}
check("NET", "no request outside the local server, no write request, no page error", net.blocked === 0 && net.writes === 0 && !errors.length, `${net.blocked} blocked, ${net.writes} writes, ${errors.length} page errors`);

const minutes = Math.round((Date.now() - t0) / 600) / 100;
const table = (rows) => rows.join("\n");
const summary = lots.map((l) => { const a = old.filter((i) => i.owner === l); const h = all.filter((i) => i.owner === l && i.cls === "hors liste"); return `| ${l} | ${a.length} | ${count(a, "confirmé")} | ${count(a, "faux positif levé")} | ${count(a, "indéterminé")} | ${h.length} |`; });
const gRows = [...groups.values()].sort((a, b) => a.owner.localeCompare(b.owner) || b.n - a.n).map((g) => `| ${g.owner} | \`${g.where}\` | ${g.color} | ${g.routes.size === 1 ? `\`${[...g.routes][0]}\`` : `${g.routes.size} routes`} | ${g.n} | ${Object.entries(g.cls).map(([k, v]) => `${k} ${v}`).join(", ")} | ${Math.round(g.min * 100) / 100} | ${g.px ?? "—"} |`);
const md = [
  `# ${calibrate ? "M5 — étalonnage de la mesure fiabilisée sur le build du LOT 2 (032dbc8)" : "H13 — inventaire de lisibilité, mesure fiabilisée, build du LOT 3"}`, "",
  `Build : \`${dist}\`. 16 routes, Light, 1440 et 390 px. Durée : ${minutes} min. ${shots} captures d'arbitrage (M3).`, "",
  "| # | Contrôle | Résultat | Détail |", "|---|---|---|---|", ...results.map((r) => `| ${r.id} | ${r.label} | ${r.ok ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "/")} |`), "",
  "## Synthèse par LOT (occurrences)", "",
  "| LOT | Échecs de la mesure historique (L3) | Confirmés | Faux positifs levés | Indéterminés | Hors liste (signalés, non ajoutés) |", "|---|---|---|---|---|---|", ...summary, "",
  `Total : ${old.length} échecs historiques → ${count(old, "confirmé")} confirmés, ${count(old, "faux positif levé")} faux positifs levés, ${count(old, "indéterminé")} indéterminés (comptés comme défauts).`, "",
  "## Par composant (occurrences, classement, contraste minimal M1+M2, arbitrage au pixel M3)", "",
  "| LOT | Composant | Couleur | Routes | Occurrences | Classement | Min M1+M2 | Min M3 |", "|---|---|---|---|---|---|---|---|", ...gRows, "",
];
await writeFile(join(out, "report.md"), table(md));
await writeFile(join(out, "report.json"), JSON.stringify({ results, minutes, shots, items: all.map(({ fg, box, ...rest }) => rest) }, null, 2));
console.log(`${results.filter((r) => r.ok).length}/${results.length} — ${minutes} min — ${shots} M3 shots — ${join(out, "report.md")}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
