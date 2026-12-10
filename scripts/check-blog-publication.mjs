import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { articlePath, dlSeo001, getBlogArticle, isPublishedArticle, publishedBlogArticles, selectBlogArticles } from "../src/content/blog.js";
import { seoRoutes } from "../seo-routes.config.js";

const now = new Date("2026-12-10T12:00:00Z");
for (const status of ["draft", "approved", "published"]) {
  for (const publishedAt of [null, "invalid", "2099-01-01"]) {
    assert.equal(isPublishedArticle({ ...dlSeo001, status, publishedAt }, now), false);
  }
}
assert.equal(isPublishedArticle({ ...dlSeo001, status: "draft", publishedAt: "2026-01-01" }, now), false);
assert.equal(isPublishedArticle({ ...dlSeo001, status: "approved", publishedAt: "2026-01-01" }, now), false);
assert.equal(isPublishedArticle({ ...dlSeo001, status: "published", publishedAt: "2026-01-01" }, now), true);
assert.equal(isPublishedArticle({ ...dlSeo001, status: "published", publishedAt: "2026-01-01", sections: [] }, now), false);
assert.deepEqual(selectBlogArticles([{ ...dlSeo001, status: "draft" }], now), []);
const preview = { ...dlSeo001, status: "approved", publishedAt: null };
assert.deepEqual(selectBlogArticles([preview], now), [preview], "complete preview remains reviewable");
assert.equal(isPublishedArticle(preview, now), false, "preview must never be indexable");
assert.equal(isPublishedArticle({ ...preview, publishedAt: "2026-01-01" }, now), false);
assert.equal(getBlogArticle("/blog/article-inexistant"), undefined);
assert.equal(dlSeo001.status, "published");
assert.equal(dlSeo001.publishedAt, "2026-12-10");
assert.equal(publishedBlogArticles.includes(dlSeo001), true);
const path = articlePath(dlSeo001);
assert.equal(seoRoutes.includes(path), true);
const sitemap = readFileSync("dist/sitemap.xml", "utf8");
assert.equal(sitemap.includes(`https://www.digitallab.studio${path}`), true);
const html = readFileSync(`dist${path}/index.html`, "utf8");
assert.match(html, /<meta\s+name="robots"\s+content="index, follow"/);
assert.ok(html.includes(`href="https://www.digitallab.studio${path}"`));
assert.ok(html.includes(dlSeo001.title));
assert.ok(html.includes('datetime="2026-12-10"'));
assert.equal(html.includes("Aperçu éditorial"), false);
const jsonLd = html.match(/<script[^>]*id="blog-article-structured-data"[^>]*>([\s\S]*?)<\/script>/);
assert.ok(jsonLd);
const posting = JSON.parse(jsonLd[1])["@graph"].find((item) => item["@type"] === "BlogPosting");
assert.equal(posting.datePublished, dlSeo001.publishedAt);
assert.equal(posting.mainEntityOfPage, `https://www.digitallab.studio${path}`);
console.log("PASS publication: fixed 2026-12-10 date, indexable initial HTML, canonical, BlogPosting.datePublished and sitemap; draft/preview/incomplete/invalid/future protections retained.");
