import { articlePath, blogArticles } from "../content/blog.js";
import "./BlogPages.css";

function InlineText({ text }) {
  return text.split(/(\[[^\]]+\]\(https:\/\/www\.digitallab\.studio\/[^)]+\)|\*\*[^*]+\*\*)/g).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(https:\/\/www\.digitallab\.studio(\/[^)]+)\)$/);
    if (link) return <a key={index} href={link[2]}>{link[1]}</a>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

function ArticleBlocks({ blocks }) {
  return blocks.map((block, index) => {
    if (block.type === "heading") return <h3 key={index}><InlineText text={block.text} /></h3>;
    if (block.type === "list") return <ul key={index}>{block.items.map((item) => <li key={item}><InlineText text={item} /></li>)}</ul>;
    if (block.type === "table") return <div key={index} className="blog-table-scroll" role="region" aria-label="Comparaison des chatbots" tabIndex={0}><table>
      <thead><tr>{block.headers.map((cell) => <th scope="col" key={cell}><InlineText text={cell} /></th>)}</tr></thead>
      <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><InlineText text={cell} /></td>)}</tr>)}</tbody>
    </table></div>;
    return <p key={index}><InlineText text={block.text} /></p>;
  });
}

function ArticleLinks({ articles = blogArticles, isEnglish = false }) {
  return articles.map((article) => (
    <article className="blog-entry" key={article.slug}>
      <p className="blog-topics">{article.tags.join(" · ")}{isEnglish ? " · In French" : ""}</p>
      {!article.publishedAt && <p className="blog-publication-status">{isEnglish ? "Editorial preview — publication pending" : "Aperçu éditorial — publication à venir"}</p>}
      <h3><a href={articlePath(article)}>{article.title}</a></h3>
      <p>{article.description}</p>
      <a className="blog-read-link" href={articlePath(article)}>{isEnglish ? "Read in French" : "Lire l’article"}</a>
    </article>
  ));
}

export function BlogPreview({ isEnglish = false }) {
  return (
    <section className="section articles-section" id={isEnglish ? "en-blog" : "blog"}>
      <div className="section-inner">
        <div className="section-heading">
          <h2>{isEnglish ? "Articles & advice" : "Articles & conseils"}</h2>
          <p>{isEnglish ? "Websites, AI and automation: practical articles to help you choose. Articles are available in French." : "Site web, IA et automatisation : des articles pratiques pour faire les bons choix."}</p>
        </div>
        <div className="blog-entries"><ArticleLinks articles={blogArticles.slice(0, 3)} isEnglish={isEnglish} /></div>
        <a className="btn btn-secondary" href="/blog">{isEnglish ? "Browse the blog (French)" : "Voir tous les articles"}</a>
      </div>
    </section>
  );
}

export function BlogPage() {
  return (
    <main className="case-page blog-page">
      <section className="case-hero">
        <div className="case-shell">
          <nav className="blog-breadcrumbs" aria-label="Fil d’Ariane"><a href="/">Accueil</a><span aria-hidden="true"> / </span><span aria-current="page">Blog</span></nav>
          <div className="case-hero-copy">
            <h1>Des conseils pour faire avancer votre activité</h1>
            <p>Site web, intelligence artificielle et automatisation : comprendre les usages, choisir ce qui vous sera utile et avancer à votre rythme.</p>
          </div>
        </div>
      </section>
      <section className="case-section">
        <div className="case-shell blog-entries">
          <h2>Les articles Digital Lab</h2>
          <ArticleLinks />
          {blogArticles.length === 0 && <p>Les premiers articles seront disponibles prochainement. En attendant, découvrez <a href="/services/chatbot-ia">les assistants IA pour PME</a> et <a href="/services/automatisation-pme">les automatisations adaptées aux petites structures</a>.</p>}
        </div>
      </section>
    </main>
  );
}

export function BlogArticlePage({ article }) {
  if (!article) {
    return (
      <main className="case-page blog-page">
        <section className="case-hero"><div className="case-shell case-hero-copy">
          <h1>Article introuvable</h1><p>Cet article n’est pas disponible.</p><a href="/blog">Revenir aux articles</a>
        </div></section>
      </main>
    );
  }
  return (
    <main className="case-page blog-page">
      <article>
        <header className="case-hero">
          <div className="case-shell">
            <nav className="blog-breadcrumbs" aria-label="Fil d’Ariane"><a href="/">Accueil</a><span aria-hidden="true"> / </span><a href="/blog">Blog</a><span aria-hidden="true"> / </span><span aria-current="page">{article.title}</span></nav>
            <div className="case-hero-copy">
              <p className="blog-topics">{article.tags.join(" · ")}</p>
              <h1>{article.title}</h1>
              <p>{article.description}</p>
              <p>Par {article.author}{article.publishedAt && <> — <time dateTime={article.publishedAt}>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(article.publishedAt))}</time></>}</p>
              {!article.publishedAt && <p className="blog-publication-status">Aperçu éditorial — publication à venir</p>}
            </div>
          </div>
        </header>
        <div className="case-section"><div className="case-shell blog-reading">
          <div className="blog-article-body">
          <ArticleBlocks blocks={article.introduction ?? []} />
          </div>
          <nav className="blog-summary" aria-label="Sommaire de l’article"><h2>Dans cet article</h2><ul>{article.sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ul></nav>
          <div className="blog-article-body">
          {article.sections.map((section) => <section id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            <ArticleBlocks blocks={section.blocks} />
          </section>)}
          </div>
          <aside className="blog-related" aria-label="Pour aller plus loin">
            <h2>Passer à l’action avec Digital Lab</h2>
            <ul>{article.relatedLinks.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}</ul>
            <div className="case-actions">
              <a className="btn btn-primary" href={article.primaryCta.href}>{article.primaryCta.label}</a>
              <a className="btn btn-secondary" href={article.secondaryCta.href}>{article.secondaryCta.label}</a>
            </div>
          </aside>
          <a href="/blog">Tous les articles</a>
        </div></div>
      </article>
    </main>
  );
}

export function RelatedBlogArticles({ serviceSlug }) {
  const related = blogArticles.filter((article) => article.relatedLinks.some((link) => link.href === `/services/${serviceSlug}`));
  if (related.length === 0) return null;
  return <section className="case-section"><div className="case-shell blog-entries"><h2>Pour mieux comprendre</h2><ArticleLinks articles={related} /></div></section>;
}
