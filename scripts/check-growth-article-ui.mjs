import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { articlePath, dlSeo001, isPublishedArticle, selectBlogArticles } from "../src/content/blog.js";

const article = dlSeo001;
const path = articlePath(article);
const directory = "validation.local/growth-article";
mkdirSync(directory, { recursive: true });
const source = readFileSync("src/content/articles/DL-SEO-001-pour-Codex.md", "utf8");
const normalize = (text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^#{1,3} |^- |\*\*/gm, "").replace(/^\|[-|]+\|\s*$/gm, "").replaceAll("|", " ").replace(/\s+/g, " ").trim();
const expected = normalize(source.slice(source.search(/^# /m)));
const draft = { ...article, status: "draft", publishedAt: null };
const published = (publishedAt) => ({ ...article, status: "published", publishedAt });
assert.deepEqual(selectBlogArticles([draft, { ...article, sections: [] }]), []);
assert.deepEqual(selectBlogArticles([published("2026-01-01"), published("2026-03-01"), published("2099-01-01")], new Date("2026-12-10")).map((item) => item.publishedAt), ["2026-03-01", "2026-01-01"]);

const origin = "http://127.0.0.1:4378";
const server = await preview({ preview: { host: "127.0.0.1", port: 4378, strictPort: true } });
let browser;
const results = [];
try {
  browser = await chromium.launch();
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin && route.request().method() === "GET" ? route.continue() : route.abort());
    await context.routeWebSocket("**/*", (socket) => socket.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + path);
    await page.locator(".blog-article-body section").last().waitFor();
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.locator("h1").textContent(), article.title);
    assert.equal(await page.title(), article.metaTitle);
    assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), article.description);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://www.digitallab.studio" + path);
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), isPublishedArticle(article) ? "index, follow" : "noindex, nofollow");
    const rendered = await page.locator(".blog-article-body").allTextContents();
    // innerText separates block elements and cells as they appear to readers.
    const visibleBody = await page.locator(".blog-article-body").evaluateAll((nodes) => nodes.map((node) => node.innerText).join("\n"));
    assert.ok(rendered.length);
    assert.equal(normalize(article.title + "\n" + visibleBody), expected, "entire approved article, in original order");
    assert.equal(await page.locator(".blog-article-body h2").count(), 12);
    assert.equal(await page.locator(".blog-article-body h3").count(), 16);
    assert.equal(await page.locator("table th[scope=col]").count(), 2);
    assert.equal(await page.locator("table tbody tr").count(), 4);
    assert.equal(await page.locator(".blog-article-body li").count(), 16);
    assert.equal(await page.locator(".blog-table-scroll").getAttribute("tabindex"), "0");
    assert.equal(await page.locator("main time").count(), article.publishedAt ? 1 : 0);
    if (article.publishedAt) {
      assert.equal(await page.locator("main time").getAttribute("datetime"), article.publishedAt);
      assert.equal(await page.locator("main time").innerText(), "10 décembre 2026");
      assert.equal(await page.locator("main .blog-publication-status").count(), 0);
    }
    const structured = JSON.parse(await page.locator("#blog-article-structured-data").textContent())["@graph"];
    const posting = structured.find((item) => item["@type"] === "BlogPosting");
    assert.equal(posting.headline, article.title);
    assert.equal(posting.inLanguage, "fr");
    assert.equal(posting.author.name, article.author);
    assert.equal(posting.articleSection, article.tags[0]);
    assert.equal(posting.datePublished ?? null, article.publishedAt);
    assert.equal(structured.find((item) => item["@type"] === "BreadcrumbList").itemListElement[2].item, "https://www.digitallab.studio" + path);
    for (const cta of [article.primaryCta, article.secondaryCta]) assert.equal(await page.getByRole("link", { name: cta.label, exact: true }).getAttribute("href"), cta.href);
    const hrefs = await page.locator("main a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
    for (const href of hrefs) {
      if (href.startsWith("#")) assert.equal(await page.evaluate((id) => Boolean(document.getElementById(id)), href.slice(1)), true);
      else if (href.startsWith("/")) assert.equal((await context.request.get(origin + href)).status(), 200);
    }
    await page.locator(".blog-summary a").first().focus();
    assert.equal(await page.locator(".blog-summary a").first().evaluate((node) => getComputedStyle(node).outlineStyle), "solid");
    await page.keyboard.press("Enter");
    await page.waitForFunction((id) => Math.abs(document.getElementById(id).getBoundingClientRect().top - 130) < 10, article.sections[0].id);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.screenshot({ path: `${directory}/article-${width}.png`, fullPage: true });
    for (const route of ["/", "/blog", "/services/chatbot-ia", "/services/automatisation-pme"]) {
      await page.goto(origin + route);
      assert.equal(await page.locator(`main a[href="${path}"]`).count() > 0, true, route + " reciprocal link");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, route);
      if (route === "/") {
        assert.equal(await page.locator("#blog .blog-entry").count(), 1);
        assert.equal(await page.locator("#blog h2").textContent(), "Articles & conseils");
        assert.equal(await page.getByRole("link", { name: "Voir tous les articles", exact: true }).getAttribute("href"), "/blog");
      }
      if (["/", "/blog"].includes(route)) await page.screenshot({ path: `${directory}/${route === "/" ? "home" : "blog"}-${width}.png`, fullPage: true });
    }
    assert.deepEqual(errors, []);
    results.push(`PASS ${width}px: full copy, headings, table, FAQ, metadata, JSON-LD, keyboard, layout and internal links`);
    await context.close();
  }
  const html = readFileSync(`dist${path}/index.html`, "utf8");
  for (const value of [article.title, article.metaTitle, "BlogPosting", "BreadcrumbList", "Chatbot classique"]) assert.ok(html.includes(value));
  assert.equal(readFileSync("dist/sitemap.xml", "utf8").includes("https://www.digitallab.studio" + path), isPublishedArticle(article));
  results.push("PASS prerendered article HTML and publication-aware sitemap; fixed editorial publication date retained");
  writeFileSync(`${directory}/results.txt`, results.join("\n") + "\n");
  console.log(results.join("\n"));
} finally {
  await browser?.close();
  await server.close();
}
