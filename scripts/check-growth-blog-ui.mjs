import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { articlePath, blogArticles, blogMetadata, isPublishedArticle } from "../src/content/blog.js";

const origin = "http://127.0.0.1:4376";
const server = await preview({ preview: { host: "127.0.0.1", port: 4376, strictPort: true } });
const screenshots = "validation.local/growth-blog";
mkdirSync(screenshots, { recursive: true });
let browser;
try {
  browser = await chromium.launch();
  const paths = ["/blog", "/services/chatbot-ia", ...blogArticles.map(articlePath)];
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const external = [];
    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || !["GET", "HEAD"].includes(request.method())) {
        external.push(url.hostname);
        return route.abort();
      }
      return route.continue();
    });
    await context.routeWebSocket("**/*", (socket) => socket.close());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const path of paths) {
      const response = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200);
      await page.locator("main h1").waitFor();
      assert.equal(await page.locator("h1").count(), 1, path);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), `https://www.digitallab.studio${path}`);
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), path.startsWith("/blog/") && !isPublishedArticle(blogArticles.find((article) => articlePath(article) === path)) ? "noindex, nofollow" : "index, follow");
      assert.ok(await page.locator('meta[name="description"]').getAttribute("content"));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `${path} at ${width}px`);
      if (path === "/services/chatbot-ia") {
        const section = page.locator(".chatbot-personalization");
        assert.equal(await section.locator("li").count(), 6);
        assert.ok((await section.textContent()).includes("Vous définissez avec Digital Lab les informations"));
        await section.scrollIntoViewIfNeeded();
      }
      await page.screenshot({ path: `${screenshots}/${path.replaceAll("/", "_")}-${width}.png`, fullPage: true });
      await page.reload({ waitUntil: "domcontentloaded" });
      assert.equal(await page.locator("h1").count(), 1);
    }
    await page.goto(origin + "/blog");
    assert.equal(await page.title(), blogMetadata.title);
    for (const article of blogArticles) {
      const path = articlePath(article);
      await page.locator(`main a[href="${path}"]`).first().click();
      await page.waitForURL(origin + path);
      assert.equal(await page.locator("h1").textContent(), article.title);
      assert.equal(await page.locator(".blog-reading section").count(), article.sections.length);
      assert.equal(await page.title(), article.metaTitle);
      assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), article.description);
      assert.ok(await page.getByRole("link", { name: article.primaryCta.label, exact: true }).count());
      assert.ok(await page.getByRole("link", { name: article.secondaryCta.label, exact: true }).count());
      for (const link of article.relatedLinks) assert.ok(await page.locator(`main a[href="${link.href}"]`).count());
      const structured = JSON.parse(await page.locator("#blog-article-structured-data").textContent());
      const posting = structured["@graph"].find((item) => item["@type"] === "BlogPosting");
      const breadcrumbs = structured["@graph"].find((item) => item["@type"] === "BreadcrumbList");
      assert.equal(posting.headline, article.title);
      assert.equal(posting.inLanguage, article.language);
      assert.equal(posting.author.name, article.author);
      assert.equal(posting.datePublished ?? null, article.publishedAt);
      assert.equal(breadcrumbs.itemListElement.length, 3);
      assert.equal(breadcrumbs.itemListElement[2].item, `https://www.digitallab.studio${path}`);
      for (const section of article.sections) {
        const target = page.locator(`[id="${section.id}"]`);
        for (const paragraph of section.paragraphs ?? []) assert.ok((await target.textContent()).includes(paragraph));
      }
      await page.locator(`.blog-summary a[href="#${article.sections[0].id}"]`).click();
      await page.waitForFunction((id) => Math.abs(document.getElementById(id).getBoundingClientRect().top - 130) < 10, article.sections[0].id);
      await page.getByRole("link", { name: "Tous les articles", exact: true }).click();
      await page.waitForURL(origin + "/blog");
      assert.equal(await page.locator("#blog-article-structured-data").count(), 0);
      for (const link of article.relatedLinks.filter((item) => item.href.startsWith("/services/"))) {
        await page.goto(origin + link.href);
        assert.ok(await page.locator(`main a[href="${path}"]`).count(), "reciprocal commercial link");
      }
      await page.goto(origin + "/blog");
    }
    await page.goto(origin + "/blog/article-inexistant");
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
    assert.equal(await page.locator("h1").textContent(), "Article introuvable");
    await page.goto(origin + "/");
    assert.ok(await page.locator('header a[href="/blog"]').count());
    assert.equal(await page.locator("#blog .blog-entry").count(), Math.min(blogArticles.length, 3));
    assert.equal(await page.locator("#blog button").count(), 0, "no placeholder article modal");
    await page.goto(origin + "/en/");
    assert.equal(await page.locator("#en-blog .blog-entry").count(), Math.min(blogArticles.length, 3));
    assert.deepEqual(errors, []);
    assert.deepEqual(external, [], "no external traffic attempted in these local flows");
    await context.close();
    console.log(`Growth blog: routes, metadata, copy, navigation and layout at ${width}px PASS`);
  }
  const sitemap = readFileSync("dist/sitemap.xml", "utf8");
  for (const path of ["/blog", ...blogArticles.map(articlePath)]) {
    assert.equal(sitemap.includes(`https://www.digitallab.studio${path}`), path === "/blog" || isPublishedArticle(blogArticles.find((article) => articlePath(article) === path)));
    const html = readFileSync(`dist${path}/index.html`, "utf8");
    assert.match(html, /<h1[\s>]/);
    assert.ok(html.includes(`href="https://www.digitallab.studio${path}"`));
  }
  console.log(`Growth blog: static HTML and sitemap PASS; ${blogArticles.length} complete article(s).`);
} finally {
  await browser?.close();
  await server.close();
}
