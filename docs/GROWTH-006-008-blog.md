# Blog Digital Lab — ajout d’articles

Le blog utilise les routes, les composants React et le prérendu existants. Aucun CMS, service ou abonnement supplémentaire n’est nécessaire.

## État de DL-SEO-001

Le document validé est conservé dans `src/content/articles/DL-SEO-001-pour-Codex.md`. Son contenu structuré est dans `src/content/articles/dlSeo001.js`. Le rendu conserve les paragraphes, les titres H2/H3, les listes, le tableau et les liens dans leur ordre d’origine. Les liens vers digitallab.studio utilisent leur chemin local pour permettre la navigation dans l’aperçu.

La propriétaire a autorisé la publication de DL-SEO-001 le 11 décembre 2026 (Europe/Paris). Cette release prépare `status: "published"`, `publishedAt: "2026-12-11"` : date affichée dans l’article et BlogPosting, URL indexable et présente dans le sitemap. La preuve effective de publication est le contrôle du domaine public et du SHA de production après déploiement. Si cette première publication est reportée à un autre jour, corriger la date fixe et rejouer les contrôles concernés avant la fusion.

Pour chaque prochaine publication explicitement autorisée, renseigner dans `src/content/blog.js` la date réelle fixe au format ISO et passer le statut à `published`, puis reconstruire. Vérifier la date affichée, `BlogPosting.datePublished`, `index, follow` et l’entrée du sitemap. Ne pas utiliser la date de compilation et ne pas promouvoir un ancien build Preview contenant un état non publié. Les brouillons restent exclus des pages d’article ; les aperçus approuvés sans date restent en `noindex, nofollow` et hors sitemap.

## Ajouter le prochain article

1. Conserver le texte validé dans `src/content/articles/` et créer son module de contenu sur le modèle de `dlSeo001.js` : `introduction` puis `sections` contenant chacune un `id` unique, un `title` et une liste de `blocks` ordonnés. Les types acceptés sont `paragraph` (`text`), `heading` (H3, `text`), `list` (`items`) et `table` (`headers`, `rows`). Les liens internes Markdown et le gras sont pris en charge.
2. Ajouter son objet à `src/content/blog.js` : identifiant, titre H1, slug sans `/blog/`, meta title, description, catégorie dans `tags`, auteur, langue, contenu, CTA et liens associés. L’ajouter au tableau transmis à `selectBlogArticles`.
3. Utiliser `status: "draft"` pour un brouillon ; il est exclu des cartes, des routes d’article, du sitemap et du prérendu. Ne pas attribuer `approved` à un contenu incomplet. Le statut `approved` sans date sert uniquement à la revue locale d’un contenu complet validé, explicitement signalé comme aperçu.
4. Au moment de la publication autorisée, utiliser `status: "published"` avec la date réelle dans `publishedAt`. Les publications futures restent exclues jusqu’à cette date. Les articles publiés sont triés du plus récent au plus ancien ; l’accueil affiche au maximum les trois premiers, sans carte de remplissage.
5. Construire avec `npm run build`, puis vérifier la nouvelle route, ses liens, ses métadonnées et son affichage. Le sitemap utilise exclusivement `publishedBlogArticles` ; les aperçus complets ont un prérendu séparé en `noindex`. Les liens réciproques des pages de services sont alimentés par la même source ; aucune route à ajouter manuellement ailleurs.

Les validations complémentaires de DL-SEO-001 se lancent avec `node scripts/check-growth-article-ui.mjs` après le build. Le script compare le texte visible complet au document approuvé, contrôle les H2/H3, les listes, le tableau, les métadonnées, les données structurées, la navigation clavier, les liens, le sitemap et le débordement horizontal à 1440, 390 et 320 px. Les captures et résultats sont écrits dans `validation.local/growth-article/`, sans écraser les captures antérieures dans `growth-blog/`. Ces contrôles ciblés ne constituent pas un audit complet WCAG.
