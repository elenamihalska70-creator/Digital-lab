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
assert.equal(getBlogArticle("/blog/article-inexistant"), undefined);
assert.equal(dlSeo001.publishedAt, null);
assert.equal(publishedBlogArticles.includes(dlSeo001), false);
const path = articlePath(dlSeo001);
assert.equal(seoRoutes.includes(path), false);
const sitemap = readFileSync("dist/sitemap.xml", "utf8");
assert.equal(sitemap.includes(`https://www.digitallab.studio${path}`), false);
const html = readFileSync(`dist${path}/index.html`, "utf8");
assert.match(html, /<meta\s+name="robots"\s+content="noindex, nofollow"/);
assert.ok(html.includes(dlSeo001.title));
assert.equal(html.includes('"datePublished"'), false);
console.log("PASS publication gate: drafts, undated/invalid/future dates excluded; approved preview absent from sitemap; initial HTML noindex; date remains unset.");
