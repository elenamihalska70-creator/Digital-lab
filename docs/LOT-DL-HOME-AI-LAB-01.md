# LOT DL-HOME-AI-LAB-01 — rapport d'implémentation locale

Date : 11/12/2026. Branche `feat/dl-home-ai-lab-01`, worktree `DigitalLab-ai-lab-editorial-01`, base `origin/main` `cf0b967`.
Cahier d'exécution : `DigitalLab-Design-Lab/audits/homepage-2026-12-09/LOT-DL-HOME-AI-LAB-01.md`.
Aucun push, aucune PR, aucun merge, aucun déploiement. Aucune action sur Cloudflare TEST ou FAILOVER en ligne (builds locaux `*.local` uniquement).

## Fichiers modifiés

| Fichier | Changement |
| --- | --- |
| `src/App.jsx` | Retrait de `/projects/lab/local-business-discovery-2.webp` (« Commercial Roofing Intelligence ») du carrousel Local Business Discovery ; retrait des classes de carte `premium-card premium-card-subtle gradient-border soft-hover` sur le `<li>` des expériences. Textes, ordre DOM, identifiants inchangés. |
| `src/App.css` | Bloc du laboratoire réécrit : bande Ice Silver limitée à `.section.ai-lab-section`, lignes alternées (1,55 fr / 1 fr, gap 48 px), une colonne ≤ 900 px (visuel au-dessus), réglages mobile ≤ 600 px, gouttière par variable `--ai-lab-gutter`. `.ai-lab-intro`, `.ai-lab-kicker`, `.ai-lab-technologies`, `.ai-roadmap*` et `.showcase-media` inchangés. |
| `src/components/AILabCarousel.css` | Scène 16:9 entière (`contain`), cadre sombre, barre de commandes sous l'image : 44 px (> 600 px), 52 px sur une ligne (361–600 px), 76 px avec la mention sur une seconde ligne (≤ 360 px). États hover/active/focus et mouvements réduits conservés. |
| `scripts/check-ai-lab-ui.mjs` | Nouveau contrôle (12 scénarios). |
| `package.json` | Script `check:ai-lab:ui`. |

Non modifiés : `AILabCarousel.jsx`, `check-carousel-ui.mjs`, Hero et son, fichiers verrouillés de tarification. Le fichier image retiré reste présent dans `public/`.

## Mesures (Chromium, densité 1, mouvements réduits)

| Largeur | Hauteur section FR avant → après | EN avant → après | Image avant → après | Barre |
| --- | --- | --- | --- | --- |
| 1440 | 1 040 → **1 774** | 961 → 1 774 | 378×212 → **686×386** | 44 |
| 1280 | 1 033 → 1 766 | 954 → 1 766 | 378×212 → 686×386 | 44 |
| 960 | 984 → 1 477 | 906 → 1 477 | 289×161 → 523×294 | 44 |
| 768 | 2 475 → 2 510 | 2 374 → 2 398 | 730×410 → 730×411 | 44 |
| 390 | 2 078 → **2 097** | 1 930 → 1 945 | 352×197 → **390×219** | 52 |
| 320 | 2 027 → 2 094 | 1 909 → 1 972 | 290×162 → 320×180 | 76 |

Cibles du LOT : ≤ 1 850 px à 1440 ✔, ≤ 2 250 px à 390 ✔, image ≥ 670 px à 1440/1280 ✔, ≥ 500 px à 960 ✔, largeur utile à 768 ✔, bord à bord à 390/320 ✔. Image recouverte : 0 % (avant : 15–17 %). Contraste minimal des textes : 7,45:1, 0 échec AA. Aucun débordement horizontal, aucune erreur de page.

## Tests

| Contrôle | Résultat |
| --- | --- |
| `npx eslint .` | 13 erreurs, 3 avertissements — **identique à `origin/main`** (préexistants, hors périmètre) |
| `npm test` | 121/121 |
| `npm run build` (pré-rendu 14 routes) | OK |
| `npm run check:release` | OK |
| `npm run check:pricing:ui` | OK |
| `npm run build:cloudflare -- TEST` / `FAILOVER` (local) | OK |
| `node scripts/check-cloudflare-ui.mjs` | OK |
| `node scripts/check-header-ui.mjs` | OK |
| `npm run check:services:ui` | OK |
| `npm run check:hero:sound` | OK |
| `npm run check:ai-lab:ui` (nouveau) | **12/12** ; échoue volontairement sur `origin/main` (galeries 3/3/3) |
| `node scripts/check-carousel-ui.mjs` | **Échec intermittent préexistant**, non lié au LOT (voir « Diagnostic check-carousel-ui »). Script non modifié. |

Contrôles complémentaires (non versionnés, `review.local/`) :
- Clavier : 17 arrêts de tabulation dans la section (FR 1440, EN 390), contour de focus visible sur chacun ; Fin / Début / Entrée fonctionnels.
- Portée CSS : les 61 règles mentionnant le laboratoire ne ciblent **aucun** élément hors de la section (FR/EN, 1440/390).
- Textes : contenu de la section et de la section Projets identique avant/après aux 12 combinaisons langue × largeur.
- Projets (captures) : identiques au pixel à 1440 EN, 1280, 960, 768 EN ; les autres écarts se limitent aux affiches vidéo à chargement différé (variables d'une capture à l'autre, y compris entre deux captures « après ») et à la dernière ligne de pixels (limite avec la nouvelle bande claire).

## Écarts avec la maquette B optimisée
- Local Business Discovery : 2 points au lieu de 3 (décision de retrait).
- 390 px : 2 097 px au lieu de 2 164 px (section plus courte que la maquette, cible ≤ 2 250 px respectée).
- ≤ 360 px (non maquetté) : mention sur une seconde ligne, barre de 76 px.
- 960 px (non maquetté) : deux colonnes, image 523 px.
- Points du carrousel : fond transparent dans la barre (la maquette conservait le fond sombre du bouton).

## Limites
- Chromium uniquement ; pas de test sur iPhone/Android réels ni lecteur d'écran réel (à faire sur la preview).
- `check-carousel-ui` : échec intermittent préexistant à 1440 px, documenté ci-dessous, hors périmètre.


## Diagnostic check-carousel-ui (11/12/2026)

- Symptôme : « No 3750 ms carousel interval », uniquement à 1440 px, à des endroits différents d'une exécution à l'autre (`dist` ou `cloudflare-TEST.local`, FR ou EN).
- La durée attendue est cohérente avec le code : `AILabCarousel.jsx` utilise toujours `setInterval(…, 3750)` (fichier non modifié).
- Reproduction ciblée (`review.local/diag-carousel.mjs` : mêmes étapes que le test jusqu'à la recherche de l'intervalle, un seul navigateur, exécutions séquentielles, `dist` uniquement, FR/EN × 1440/390 × 6) :
  - build `origin/main` : **2 échecs / 24** (fr 1440, en 1440) ;
  - build du LOT : **2 échecs / 24** (fr 1440) ;
  - 390 px : 0 échec dans les deux cas.
- Signature identique dans les deux builds : au moment de l'échec, **aucun** carrousel de la page n'a d'intervalle actif (y compris ceux qui sont visibles et jamais touchés), l'espion `setInterval` du test est bien installé, les notifications de visibilité (IntersectionObserver) sont les mêmes que dans les exécutions réussies, la souris n'est pas sur le carrousel et le focus est sorti ; le carrousel n'avance pas non plus après 3 750 ms d'horloge simulée.
- Conclusion : défaut **préexistant** du dispositif de test (interaction entre l'horloge simulée de Playwright, `page.clock`, et le démarrage de l'autoplay React lorsque plusieurs carrousels sont visibles à 1440 px) ; il concerne les carrousels du Laboratoire IA mais ne dépend pas de la nouvelle mise en page. Cause racine exacte non isolée (diagnostic volontairement léger). Ni le test, ni les durées, ni les animations n'ont été modifiés.
- Recommandation hors périmètre : LOT séparé pour fiabiliser `check-carousel-ui` (piste : installer l'horloge simulée après le premier rendu, ou attendre explicitement le démarrage de l'autoplay ; une simple attente réelle de 300 ms ne suffit pas).

## Ajustement de hiérarchie (validé le 11/12/2026 après revue de la Preview)

Les visuels à 686 px prenaient le pas sur les réalisations de la section Projets. Ajustement limité aux styles du laboratoire (`src/App.css`) :
- desktop (> 900 px) : colonnes `0,92fr / 1fr`, écart 64 px (40 px de 901 à 1180 px), alternance conservée ;
- espacement entre projets 48 → 36 px (mobile 40 → 32 px), marge sous le titre de section 40 → 32 px ;
- titres des projets 28 → 24 px ;
- palette, images entières, barre du carrousel et largeur des visuels sur mobile inchangées.

| Largeur | Section FR (PR initiale → ajustée) | Visuel | Colonne texte |
| --- | --- | --- | --- |
| 1440 | 1 774 → **1 483** | 686 → **533 × 300** | 444 → 581 |
| 1280 | 1 766 → 1 476 | 686 → 533 | 444 → 581 |
| 960 | 1 477 → 1 264 | 523 → 416 | 339 → 454 |
| 768 | 2 510 → 2 467 | 730 (inchangé) | — |
| 390 | 2 097 → 2 084 | 390 (inchangé) | — |
| 320 | 2 094 → 2 081 | 320 (inchangé) | — |

`check-ai-lab-ui` : image 520–545 px à 1440/1280, ≥ 400 px à 960, colonne texte ≥ visuel au-dessus de 900 px, section ≤ 1 550 px à 1440 ; autres vérifications inchangées. Résultat 12/12. Portée CSS : 62 règles, 0 élément ciblé hors de la section ; textes Projets et laboratoire identiques à `main` (12/12).
