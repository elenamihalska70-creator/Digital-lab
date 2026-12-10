// DL-HOMEPAGE-LOT-01 — regression check for the homepage Services section grouped into three poles.
// FR (/) and EN (/en), at 1440, 1280, 768, 390 and 320 px: structure, preserved links, keyboard
// accordions, icon/title alignment and no overflow with every service opened.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";

const artifacts = new URL("../services-review.local/", import.meta.url);
await mkdir(artifacts, { recursive: true });

const PAGES = [
  {
    lang: "fr", path: "/", section: "#services",
    poles: ["Sites web & SEO", "Marketing & réseaux sociaux", "IA & automatisation"],
    members: [
      ["Création de sites web", "Réparation & restauration de site", "SEO & visibilité"],
      ["Réseaux sociaux & Reels"],
      ["Automatisation & outils connectés", "Chatbots & assistants IA", "MVP & prototypes web"],
    ],
  },
  { lang: "en", path: "/en", section: "#en-services", poles: ["Websites & SEO", "Marketing & social media", "AI & automation"] },
];
const LINKS = ["/services/creation-site-web", "/services/gestion-reseaux-sociaux", "/services/automatisation-pme", "/services/chatbot-ia"];
const VIEWPORTS = [[1440, 900], [1280, 800], [768, 1024], [390, 844], [320, 640]];

const server = await createServer({ server: { host: "127.0.0.1", port: 4331, strictPort: true }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch();
const rows = [];

try {
  for (const page of PAGES) {
    for (const [width, height] of VIEWPORTS) {
      const mobile = width < 600;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
      const tab = await context.newPage();
      await tab.goto(`http://127.0.0.1:4331${page.path}`, { waitUntil: "load" });
      const section = tab.locator(page.section);
      await section.waitFor();
      const label = `${page.lang} ${width}px`;

      const structure = await section.evaluate((s) => ({
        h2: s.querySelectorAll("h2").length,
        poles: [...s.querySelectorAll(".service-pole")].map((pole) => ({
          title: pole.querySelector(".service-pole-head h3").textContent.trim(),
          description: pole.querySelector(".service-pole-head p").textContent.trim(),
          labelledBy: document.getElementById(pole.getAttribute("aria-labelledby"))?.textContent.trim(),
          services: [...pole.querySelectorAll("details.service-accordion-card summary strong")].map((e) => e.textContent.trim()),
        })),
        details: s.querySelectorAll("details.service-accordion-card").length,
        leftovers: s.querySelectorAll(".services-accordion").length,
        links: [...s.querySelectorAll("a.service-learn-more")].map((a) => a.getAttribute("href")),
      }));
      assert.equal(structure.h2, 1, `${label}: one section h2`);
      assert.deepEqual(structure.poles.map((p) => p.title), page.poles, `${label}: pole titles and order`);
      for (const pole of structure.poles) {
        assert.ok(pole.description.length > 20, `${label}: ${pole.title} has its description`);
        assert.equal(pole.labelledBy, pole.title, `${label}: ${pole.title} group is labelled by its heading`);
      }
      if (page.members) assert.deepEqual(structure.poles.map((p) => p.services), page.members, `${label}: services per pole`);
      assert.deepEqual(structure.poles.map((p) => p.services.length), [3, 1, 3], `${label}: 3 + 1 + 3 services`);
      assert.equal(structure.details, 7, `${label}: the 7 services are present`);
      assert.equal(structure.leftovers, 0, `${label}: no service left outside a pole`);
      for (const href of LINKS) assert.ok(structure.links.includes(href), `${label}: link ${href} preserved`);

      // Pole descriptions and the services' short descriptions are visible without any click.
      const hidden = await section.evaluate((s) =>
        [...s.querySelectorAll(".service-pole-head p, .solution-summary-copy > span")]
          .filter((e) => { const r = e.getBoundingClientRect(); return !r.width || !r.height || getComputedStyle(e).visibility === "hidden"; }).length);
      assert.equal(hidden, 0, `${label}: descriptions visible while closed`);

      // Icon (and toggle) vertically centred on the service title.
      const offsets = await section.evaluate((s) => [...s.querySelectorAll("summary")].map((sm) => {
        const center = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
        const title = center(sm.querySelector("strong"));
        return Math.max(Math.abs(center(sm.querySelector(".solution-icon")) - title), Math.abs(center(sm.querySelector(".solution-toggle")) - title));
      }));
      assert.ok(Math.max(...offsets) <= 2, `${label}: icon/toggle centred on title (max offset ${Math.max(...offsets).toFixed(1)}px)`);

      // Keyboard: Enter opens, Space closes, focus stays on the summary.
      const firstSummary = section.locator("summary").first();
      await firstSummary.focus();
      await tab.keyboard.press("Enter");
      assert.equal(await section.locator("details").first().evaluate((d) => d.open), true, `${label}: Enter opens`);
      await tab.keyboard.press("Space");
      assert.equal(await section.locator("details").first().evaluate((d) => d.open), false, `${label}: Space closes`);
      assert.equal(await firstSummary.evaluate((e) => e === document.activeElement), true, `${label}: focus kept`);

      // Tab order, all closed: summary → summary in pole order, never into hidden gallery/link controls.
      const tabStops = [];
      for (let i = 1; i < structure.details; i++) {
        await tab.keyboard.press("Tab");
        tabStops.push(await tab.evaluate(() => {
          const e = document.activeElement;
          return e?.tagName === "SUMMARY" ? e.querySelector("strong").textContent.trim() : `${e?.tagName}.${e?.className}`;
        }));
      }
      assert.deepEqual(tabStops, structure.poles.flatMap((p) => p.services).slice(1), `${label}: Tab goes summary to summary`);

      const closedHeight = Math.round((await section.boundingBox()).height);

      // Open everything: nothing may cross a card edge and the page must not scroll sideways.
      await section.evaluate((s) => s.querySelectorAll("details").forEach((d) => { d.open = true; }));
      await tab.waitForTimeout(450);
      const overflow = await section.evaluate((s) => {
        const issues = [];
        for (const d of s.querySelectorAll("details")) {
          const c = d.getBoundingClientRect();
          for (const e of d.querySelectorAll(".solution-details *")) {
            const r = e.getBoundingClientRect();
            if (r.width && (r.right > c.right + 0.5 || r.left < c.left - 0.5)) issues.push(`${d.querySelector("strong").textContent.trim()}: ${e.className?.baseVal ?? e.className ?? e.tagName}`);
          }
        }
        return { issues: [...new Set(issues)], page: document.documentElement.scrollWidth - window.innerWidth };
      });
      assert.deepEqual(overflow.issues, [], `${label}: opened content stays inside its card`);
      assert.ok(overflow.page <= 0, `${label}: no horizontal page overflow (${overflow.page}px)`);
      if (width === 1440 || width === 390) {
        await section.evaluate((s) => s.querySelectorAll("details").forEach((d, i) => { d.open = i === 3; }));
        await tab.waitForTimeout(450);
        await section.screenshot({ path: fileURLToPath(new URL(`services-${page.lang}-${width}-open.png`, artifacts)) });
        await section.evaluate((s) => s.querySelectorAll("details").forEach((d) => { d.open = false; }));
        await tab.waitForTimeout(300);
        await section.screenshot({ path: fileURLToPath(new URL(`services-${page.lang}-${width}.png`, artifacts)) });
      }
      rows.push({ page: page.lang, width, closedHeight });
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}

console.table(rows);
const height = (lang, width) => rows.find((r) => r.page === lang && r.width === width).closedHeight;
assert.ok(height("fr", 1440) <= 1500, `FR 1440 section height ${height("fr", 1440)} > 1500`);
assert.ok(height("fr", 390) <= 1650, `FR 390 section height ${height("fr", 390)} > 1650`);
console.log("check-services-ui: OK");
