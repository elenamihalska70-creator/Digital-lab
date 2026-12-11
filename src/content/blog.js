import approvedContent from "./articles/dlSeo001.js";

// Only complete editorial content belongs in this list. The homepage, blog,
// article metadata and existing prerender/sitemap share these same entries.
export const dlSeo001 = {
  id: "DL-SEO-001",
  title: "5 tâches qu'une PME peut automatiser avec un chatbot IA",
  slug: "5-taches-automatiser-chatbot-ia-pme",
  metaTitle: "Chatbot IA pour PME : 5 tâches à automatiser | Digital Lab",
  description: "Découvrez 5 tâches qu'un chatbot IA peut automatiser dans votre PME pour gagner du temps et mieux organiser vos échanges clients.",
  tags: ["Intelligence artificielle & Automatisation"],
  author: "Digital Lab",
  language: "fr",
  // Fixed publication day in Europe/Paris, approved for this production release.
  // Preserve this date on later builds; never derive it from the build clock.
  publishedAt: "2026-12-11",
  status: "published",
  introduction: approvedContent.introduction,
  sections: approvedContent.sections,
  primaryCta: { href: "/services/chatbot-ia", label: "Découvrir nos assistants IA" },
  secondaryCta: { href: "/audit-site-web", label: "Auditer gratuitement mon site" },
  relatedLinks: [
    { href: "/services/chatbot-ia", label: "Les assistants IA pour PME" },
    { href: "/services/automatisation-pme", label: "L’automatisation pour les PME" },
    { href: "/audit-site-web", label: "L’audit gratuit de votre site" },
  ],
};

// Approved complete content is available for local review before publication.
// Drafts, incomplete entries and future publications never enter the index.
export function selectBlogArticles(articles, now = new Date()) {
  return articles.filter((article) => article.sections.length > 0 && (
    (article.status === "approved" && !article.publishedAt) ||
    (article.status === "published" && article.publishedAt && new Date(article.publishedAt) <= now)
  )).sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
}
export const blogArticles = selectBlogArticles([dlSeo001]);

// Reviewable is not published: only dated publications may be indexed.
export const isPublishedArticle = (article, now = new Date()) => Boolean(
  article?.status === "published" && article.sections.length > 0 &&
  article.publishedAt && Number.isFinite(Date.parse(article.publishedAt)) &&
  new Date(article.publishedAt) <= now
);
export const publishedBlogArticles = blogArticles.filter((article) => isPublishedArticle(article));
export const editorialPreviewArticles = blogArticles.filter((article) => !isPublishedArticle(article));

export const articlePath = (article) => `/blog/${article.slug}`;
export const getBlogArticle = (pathname) => blogArticles.find((article) => articlePath(article) === pathname);
export const blogMetadata = {
  title: "Conseils web, IA et automatisation pour les PME | Digital Lab",
  description: "Des conseils pratiques pour choisir un site web, un assistant IA ou une automatisation adaptés à votre petite entreprise.",
};
