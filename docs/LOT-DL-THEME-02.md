# LOT DL-THEME-02-BASE — rapport d'exécution, 13/12/2026

**Statut : exécuté, soumis à review visuelle.**
- Aucun commit, push, merge ni déploiement.
- Le Light reste désactivé sur le site public (`lightModeReleased = false`).
- Le LOT 3 n'est pas commencé.

**Cahier :** `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/LOT-DL-THEME-02-BASE.md` (v1.0), validé le 13/12/2026 avec les quatre décisions proposées et une précision sur le périmètre des neutralisations (§ 3.3).

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | Commit local du LOT 1 `c84a2ef`. Il descend de `origin/main` = `a4159df` (0 commit d'écart) |
| Worktree | `C:\Users\Lenovo\Projets\DigitalLab-theme-02`, branche `feat/dl-theme-02-base` |
| Dépendances | Jonction vers `DigitalLab-visual-refresh-01/node_modules`, lock identique (SHA-256 `4791b248…`), aucune installation |
| Référence Dark | `DigitalLab-theme-00-reference/dist` (`a4159df`) |
| Outils | Node 24.14.1, Playwright 1.62.1, Chromium 151.0.7922.34 |

## 2. Fichiers (liste fermée du cahier)

| Fichier | État | Contenu |
|---|---|---|
| `src/theme/light/tokens.css` | modifié | 33 tokens Prisme P1 adouci sous `:root[data-theme="light"]`, `color-scheme: light` conservé. Les tokens Hero sont définis ici mais ne seront utilisés qu'au LOT 4 |
| `src/theme/light/base.css` | créé | Éléments de base (§ 3) |
| `src/theme/theme.js` | modifié | 1 ligne : `import "./light/base.css";` |
| `scripts/check-theme-core.mjs` | modifié | S4 généralisé (§ 4) |
| `scripts/check-theme-light-base.mjs` | créé | Contrôles L1 à L11, captures et planche |
| `package.json` | modifié | Script `check:theme:light:base` |
| `docs/LOT-DL-THEME-02.md` | créé | Ce rapport |

Aucun autre fichier n'est modifié :
- CSS Dark, Hero, `App.jsx`, `main.jsx`, `index.html`, `vite.config.js`, `prerender.mjs` ;
- liste d'exceptions `theme-dark-allowlist.json` (ED-01 et KU-01 inchangées) ;
- textes, tarifs, API ;
- dépendances.

## 3. `base.css`

### 3.1 Portée

Toutes les règles commencent par `:root[data-theme="light"]` et ne s'appliquent donc jamais en Dark. S4 le vérifie sur le CSS construit : 29 règles portées par le Light, rien d'autre.

| Élément | Rendu Light |
|---|---|
| `body` | `--bg` / `--text`. Le grain `body::before` (`mix-blend-mode: screen`, invisible sur fond clair) est **retiré** (`display:none`), pas neutralisé |
| `.section` | Fond `--bg`. Ses lueurs `::before` / `::after` sont retirées |
| `.section-heading` | h2 `--ink` sans dégradé de texte, sur-titre `--accent`, paragraphe `--text` |
| Liens de texte courant (`main .section p > a`, `li > a`) | `--link`, soulignés 1 px, décalage 4 px, 2 px au survol |
| `.btn-primary` | `--btn`, `--btn-hi` et `--btn-glow` ; survol `--btn-h`, `--btn-glow-h`, −1 px ; actif `--btn-a`. Le reflet `.btn::before` du Dark est conservé |
| `.btn-secondary` | `--surface`, `--ink`, contour intérieur 1,5 px `--control` ; survol contour `--ink` et `--sh-h` |
| Boutons désactivés | `--band` / `--muted` / `--edge` |
| `.badge` | `--tag-bg` / `--tag-ink`, pastille `--accent` |
| `.premium-card`, `.glass-card` | `--card-fill` et filet 1 px `--edge`, dessinés en couches de fond (aucun pseudo-élément) ; survol filet prismatique, `--sh-h`, `--lift` |
| Focus `:focus-visible` | Double anneau `0 0 0 3px var(--bg), 0 0 0 6px var(--focus)`, sans transition |
| Mouvement réduit | Ni élévation ni transition ; les états de survol et de focus restent visibles |

### 3.2 Îlots Dark exclus

Le Hero Glass Cubes (`.hero--glass`) et tout son contenu (animations, effets, médias, pseudo-éléments) sont exclus de chaque règle de composant par `:not(.hero--glass *)`.

Une seule règle le concerne directement : `.hero.hero--glass { color:#ffffff; color-scheme:normal }`. Elle rend à l'îlot la couleur qu'il héritait du `body` Dark. C'est la seule couleur écrite en dur hors tokens, et elle est commentée.

L6 vérifie que l'îlot est identique en Light et en Dark : styles calculés de 132 éléments et pseudo-éléments, et pixels, en FR et EN, à 1440 et 390 px.

### 3.3 Neutralisations limitées au LOT 2 (précision de la validation)

Le LOT n'applique aucune neutralisation globale aux descendants de `:root[data-theme="light"]`.

`backdrop-filter: none` n'est posé que sur les composants du LOT : `.btn-secondary`, `.badge`, `.premium-card` et `.glass-card`, toujours hors Hero.

`mix-blend-mode` n'est neutralisé nulle part. Le seul cas qui concerne le LOT 2 est le grain du `body`, et il est retiré.

| `!important` | Justification |
|---|---|
| `backdrop-filter: none !important` sur `.premium-card` / `.glass-card` | Des règles de page plus spécifiques redéclarent le flou (G2 `.home-page`, `sm-*`). Sans `!important`, il resterait un verre dépoli sur une carte devenue opaque |

C'est le seul `!important` du LOT.

Le préfixe `-webkit-backdrop-filter` n'est pas écrit à la main : Lightning CSS l'ajoute lui-même. Quand les deux étaient écrits, le build ne gardait que la version préfixée, et Chromium conservait le flou. L4 l'a détecté (148 cas), et c'est corrigé.

### 3.4 Pseudo-éléments des cartes et halo

Le halo prismatique (`::after`, opacité `--halo` au survol) n'est posé que sur les `.premium-card` sans pseudo-élément en Dark. Les six classes qui en portent un sont exclues : `project-card`, `trust-card`, `method-step-card`, `improvement-card`, `included-card` et `gradient-border`.

L11 compare, carte par carte et sur les 16 routes, `::before` et `::after` en Light et en Dark :
- **0 collision** ;
- 6 halos ajoutés, tous sur des cartes sans pseudo-élément en Dark.

## 4. S4 généralisé (`check-theme-core.mjs`)

Le contrôle retire du CSS construit :
- la règle `theme-switching` ;
- toute règle dont **tous** les sélecteurs commencent par `:root[data-theme=light]`, au premier niveau ou dans `@media`, `@supports`, `@layer` ou `@container`.

Le reste doit être identique octet pour octet à la référence. Sont donc refusés :
- une règle Dark modifiée ;
- une règle Light mal préfixée ;
- une liste de sélecteurs mixte.

En cas d'écart, le contrôle indique l'endroit.

## 5. Résultats des contrôles L1 à L11

Commande :

```
THEME_PROTOTYPE_CONTRAST=…/light-mode-prisme-02/contrastes.json npm run check:theme:light:base
```

Build de prévisualisation local (`VITE_LIGHT_PREVIEW=true`), une passe, environ 5 min.

| # | Contrôle | Résultat | Détail |
|---|---|---|---|
| L1 | Couples de tokens | **PASS** | 30 couples. Texte : minimum 4,85:1 ; non-texte : minimum 3,03:1 (`--control` / `--band`). Les 20 couples de la maquette sont retrouvés à l'identique (0 écart de ratio). Les seules couleurs hors `tokens.css` sont celles de l'îlot Hero (LOT 4). Aucun nom de token n'existe déjà dans le CSS Dark |
| L2 | Contraste rendu des éléments du LOT, 16 routes × 1440/390, à chaque point des dégradés | **PASS** | 5 157 éléments de texte mesurés, **0 échec**. 9 textes posés sur image ne sont pas mesurables |
| L3 | Inventaire de lisibilité (non bloquant) | **Publié** | 2 648 occurrences sous le seuil, en comptant les deux largeurs. Toutes sont rattachées : LOT 3 974, LOT 4 832, LOT 5 22, LOT 6 820. Détail : § 6 et `report.md` |
| L4 | Verre et fusion sur les éléments du LOT, hors Hero | **PASS** | 0. Inventaire hors LOT 2 : 380 (§ 6.2) |
| L5 | Focus, 20 premiers arrêts de 5 routes | **PASS** | 100 arrêts. Double anneau `#3D45C9` sur `#F0F3F9` (6,53:1), sans transition. 4 arrêts dans le Hero gardent le focus Dark |
| L6 | Hero identique en Light et en Dark | **PASS** | FR/EN × 1440/390 : 0 écart de style, 0 pixel |
| L7 | Routes exclues (`/design-system`, `/login`) avec `dl-theme=light` | **PASS** | `data-theme="dark"`, styles identiques au build normal |
| L8 | Mouvement réduit | **PASS** | 8 composants survolés, sans transformation ni transition |
| L9 | Cibles tactiles à 390 px | **PASS** | Tous les `.btn-primary` / `.btn-secondary` mesurent au moins 44 px |
| L10 | Captures section par section | **Remises** | 276 captures, 16 routes × 1440/390. Planche : `theme-review.local/light-base/index.html` |
| L11 | Pseudo-éléments des cartes | **PASS** | 0 collision, 6 halos |
| NET | Réseau | **PASS** | 0 requête hors 127.0.0.1, 0 écriture, 0 erreur de page |

**Correction pendant l'exécution.** La première passe a échoué sur deux points :
- **L4 :** le préfixe `-webkit-` (§ 3.3).
- **L2 :** 44 liens de pied de page de bandeaux propres aux pages (`legal-hero`, `case-section-tight`). La règle des liens s'appliquait alors à tout `main`, et ces liens restaient sur fond sombre. Elle est désormais limitée aux `.section`, dont le LOT pose le fond. Ces bandeaux relèvent du LOT 6.

La seconde passe est verte.

## 6. Inventaire hors périmètre (L3, L4), regroupé

Les 2 648 et 380 relevés de L3 et L4 sont des **occurrences de mesure**. Un même défaut est compté :
- à chaque largeur (1440 et 390 px) ;
- sur chaque route où le composant apparaît, par exemple l'en-tête et le pied de page sur les 16 routes ;
- pour chaque nœud de texte qu'il contient.

Ils sont regroupés à trois niveaux :
- **occurrences** : relevés bruts ;
- **défauts par route** : un composant, une route et une couleur ; les largeurs et les éléments répétés sont fusionnés ;
- **composants uniques** : un sélecteur et une couleur, toutes routes confondues. C'est le nombre de corrections à prévoir.

La table complète, avec une ligne par composant, est dans `theme-review.local/light-base/inventaire-regroupe.md`.

### 6.1 Lisibilité (L3)

| LOT responsable | Occurrences | Défauts par route | Composants uniques | Principaux composants |
|---|---|---|---|---|
| LOT 3 : en-tête, menu, pied de page | 974 | 140 | 20 | Liens de `nav` (16 routes, 352 occurrences, 1,2:1), `footer` (`span`, `h3`, `p`, `.footer-siret`), liens de fil d'Ariane des bandeaux |
| LOT 4 : homepage (`/`, `/en/`) | 832 | 100 | 58 | `projects-section` (`span`, `h3`, `p`), `proof-section`, `method-section`, `improvements-section` (`.improvement-icon`), `included`, `trust`, `services` (titres de groupes), `brand-story` |
| LOT 5 : formulaires, estimateur | 22 | 11 | 10 | Paragraphes de `estimator-section` (4,23:1), `sm-request` (`.contact-email-label`) |
| LOT 6 : pages | 820 | 127 | 76 | Corps d'article du blog (`p`, `li`, `h3`), `sm-section` et `sm-reels`, `case-section` et `case-hero`, sections de `/audit-site-web/`, `legal-hero` |
| **Total** | **2 648** | **378** | **164** | |

Sur les 2 648 occurrences, 60 concernent des éléments de base du LOT 2 dont la couleur est écrasée par une règle de page plus spécifique. Ce sont des liens dans `nav`, `case-section-tight` et `sm-request`. Ils sont rattachés au LOT du composant, comme prévu par la décision 1.

### 6.2 Verre et fusion (L4), hors éléments du LOT 2

| LOT responsable | Occurrences | Défauts par route | Composants uniques | Composants |
|---|---|---|---|---|
| LOT 3 | 80 | 48 | 3 | `header.navbar` (flou 20 px), `footer.footer` (18 px), `nav.navbar-menu` (22 px) |
| LOT 4 | 120 | 4 | 2 | Pastilles de la homepage (`span`, 10 px), `details.service-accordion-card` (18 px) |
| LOT 5 | 20 | 10 | 4 | `estimator-panel`, `estimator-help`, `contact-panel`, `contact-details` |
| LOT 6 | 160 | 28 | 6 | `case-panel` et ses variantes, `case-cta-panel`, `sm-post-tag`, `legal-panel` |
| **Total** | **380** | **90** | **15** | Aucun `mix-blend-mode` actif hors Hero : tous les effets relevés sont des `backdrop-filter` |

### 6.3 État intermédiaire visible sur les captures, attendu

Les cartes `.premium-card` / `.glass-card` deviennent blanches. Certains composants de la homepage et des pages ont pourtant des couleurs de texte claires écrites en dur dans le CSS Dark. Leur texte devient alors peu lisible : groupes de services, `brand-story`, éléments de preuve.

À l'inverse, les sections propres aux pages (`case-section`, `sm-section`) gardent leur fond sombre sur un `body` clair.

Conformément à la consigne, **aucun de ces composants n'est corrigé au LOT 2**. Le Light n'est pas publiable dans cet état. Chaque écart est rattaché à un LOT, et devient bloquant sur toutes les routes au LOT 7.

## 7. Lien « Ouvrir l'application Digital Lab Audit (bêta) »

Vérifié sur `/audit-site-web/` à 1440 et 390 px, dans quatre configurations :
- la référence de production (`a4159df`), en Dark ;
- le build normal, avec `dl-theme=light` stocké ;
- le build de prévisualisation, en Dark ;
- le build de prévisualisation, en Light.

Aucune modification n'a été faite.

| Configuration | `data-theme` | Couleur du lien | Fond | Contraste |
|---|---|---|---|---|
| Référence de production, Dark | — | `rgb(0, 0, 238)`, défaut du navigateur | `#07010F` (`body`) | **2,19:1** |
| Build normal, `dl-theme=light` stocké | `dark` | `rgb(0, 0, 238)` | `#07010F` | 2,19:1, identique à la référence |
| Prévisualisation, Dark | `dark` | `rgb(0, 0, 238)` | `#07010F` | 2,19:1, identique à la référence |
| Prévisualisation, Light | `light` | `rgb(0, 0, 238)` | `#F0F3F9` | 8,45:1 |

**Constat.** `p.audit-secondary-link` est défini dans `App.jsx` (l. 3292 et 3363), mais aucune règle CSS ne le stylise. Le lien prend donc le bleu par défaut du navigateur.

- **En Dark, sur le site public actuel, il est sous le seuil AA (2,19:1 au lieu de 4,5:1).** C'est un défaut préexistant du Dark, présent dans la référence `a4159df`, et non introduit par ce LOT. Le CSS Dark étant gelé, il n'est pas corrigé ici. **Inscrit au registre sous PE-08**, validé le 13/12/2026 (correction Dark à décider séparément).
- **En Light**, il reste lisible (8,45:1), mais hors palette : bleu navigateur au lieu de `--link`. Il ne reçoit pas le style de lien du LOT 2, parce qu'il est hors d'une `.section`. **Rattaché au LOT 6** (page Audit).
- Il se comporte à l'identique en Dark dans les trois builds : le LOT 2 ne le modifie pas.

## 8. Hero Glass Cubes et Dark Mode inchangés

| Preuve | Résultat |
|---|---|
| `check:theme:freeze` | Aucune source Dark ni Hero modifiée par rapport à `a4159df` : `App.css`, `index.css`, `components/*.css`, `HeroGlassVisual.jsx`, `heroGlassSound.js`, médias |
| `check:theme:dark`, passe complète | **PASS** : 89 cellules, 0 régression, 0 instabilité non répertoriée. **276 sections sur 276 identiques au pixel** près. 0 requête hors local |
| ED-01 | Appliquée telle quelle : même empreinte de script `classic:1731:99fdd6ee`. La liste d'exceptions n'est pas modifiée |
| KU-01 | Non déclenchée lors de cette passe (0 avertissement). Elle reste inscrite pour le LOT 6 |
| S4 | Le CSS construit est identique octet pour octet à la référence, une fois retirées les règles limitées au Light |
| L6 | Hero identique en Light et en Dark : styles calculés de 132 éléments et pseudo-éléments, et pixels, en FR et EN, à 1440 et 390 px |
| `check-hero-ui` | Vert : prérendu FR et EN, lecture différée, boucle, pause, mise en page à 5 largeurs, mouvement réduit, économie de données |
| `check-hero-sound` | Vert : son coupé par défaut, déclenché au clic seulement, fondus, synchronisation sur 10 boucles, raccord silencieux |

**Incident d'environnement (une relance).** La première exécution de la passe Dark s'est arrêtée au bout de 18 cellules sur 89, toutes vertes. Cause : `ERR_NO_BUFFER_SPACE` au chargement de `/blog/` à 390 px, c'est-à-dire une saturation des sockets Windows. C'est une erreur d'environnement (code 3), pas une régression. La passe a été relancée **une seule fois**, en entier, sans modification du code. Journal de la passe interrompue : `theme-review.local/dark-run-1-interrupted.log`.

## 9. Suite ciblée (une passe, environ 4,5 min)

| Contrôle | Résultat | Registre |
|---|---|---|
| `npm test` | Vert : 121 / 121 | Identique au LOT 1 |
| `check:release` (avec `check:pricing`) | Vert | Identique |
| `check-hero-ui` | Vert | Identique |
| `check-hero-sound` | Vert | Identique (PE-04 reste résolu quand il est lancé seul) |
| Lint des fichiers du LOT (`eslint` sur `check-theme-light-base.mjs`, `check-theme-core.mjs`, `theme.js`) | 0 erreur | PE-01 inchangé pour le reste du dépôt |

`dist/sitemap.xml` contient toujours 16 URL : PE-07 ne s'est pas déclenché, puisque `check-header-ui` n'a pas été lancé.

## 10. Critères d'acceptation B1 à B12

| # | Critère | Résultat |
|---|---|---|
| B1 | Diff limité au § 4 du cahier | **PASS** : 4 fichiers modifiés et 3 créés, tous dans la liste fermée (§ 2). +76 / −12 lignes sur les fichiers modifiés |
| B2 | `check:theme:freeze` | **PASS** |
| B3 | `check:theme:dark` : 0 régression, ED-01 inchangée, KU-01 en avertissement seulement | **PASS** : 0 régression, 276/276 sections identiques, ED-01 inchangée, KU-01 non déclenchée. Une relance après une erreur d'environnement (§ 8) |
| B4 | `check:theme:core` 32/32 avec S4 généralisé | **PASS** : 32/32, 29 règles Light écartées |
| B5 | Tokens identiques à la maquette ; L1 vert | **PASS** |
| B6 | L2, L4, L5, L8, L9 et L11 verts | **PASS** |
| B7 | L6 : Hero identique | **PASS** |
| B8 | L7 : routes exclues en Dark | **PASS** |
| B9 | L3 publié, chaque écart rattaché | **PASS** : 164 composants uniques, tous rattachés aux LOTs 3 à 6 (§ 6) |
| B10 | Suite ciblée identique au registre ; aucune nouvelle rouge | **PASS** (§ 9). Défaut préexistant du Dark relevé et inscrit en PE-08 (§ 7), sans rapport avec le LOT |
| B11 | 0 requête hors local ; checkout principal intact ; aucun push, merge, PR ni déploiement | **PASS**. Contrôles : 0 requête hors 127.0.0.1. Checkout principal : 41 changements, empreinte `b31b6ef687c43363`, HEAD `5b710a1`, inchangés. `origin/main` = `a4159df`. Branche `feat/dl-theme-02-base` absente du dépôt distant. Aucun commit |
| B12 | Contrôles ≤ 90 min, une passe chacun ; captures remises avant tout commit | **PASS avec réserve**. Environ 60 min au total : Dark 23,2 min plus la partie interrompue, light-base 2 × environ 5 min, core 3 × environ 4 min, suite 4,5 min, builds environ 6 min. Les passes en plus sont des passes de mise au point, chacune après une correction documentée : le bug de troncature de S4, le préfixe `-webkit-` et la portée des liens. Les 276 captures sont remises pour revue (`theme-review.local/light-base/index.html`) |

## 11. Réserves et points pour la review

- **Validation visuelle requise** avant tout commit. Planches de synthèse, faites à partir des captures existantes, sans nouveau test ni navigateur :
  - `theme-review.local/light-base/revue/planche-1-homepage.html` : homepage FR et EN, à 1440 et 390 px ;
  - `theme-review.local/light-base/revue/planche-2-composants.html` : boutons, cartes, liens, badges ;
  - `theme-review.local/light-base/revue/planche-3-pages-interieures.html` : pages intérieures et défauts restants des LOTs 3 à 6.
- **Les badges n'ont pas de cible visible.** Le style `.badge` du LOT 2 est en place, mais les deux seuls `.badge` du site sont dans le Hero, qui est exclu. Les pastilles visibles sont des composants propres aux pages (LOTs 4 et 6).
- **Lecture de l'inventaire L3.** Une partie des composants inventoriés est lisible à l'écran : le pied de page, `sm-section`, `case-section` et l'article de blog restent entièrement Dark. La mesure compose ces textes sur le fond clair du `body`, parce qu'elle ne voit pas le fond sombre peint par un dégradé semi-transparent ou un pseudo-élément. Ces entrées restent à traiter, puisque ces blocs sont toujours Dark, mais le nombre de défauts de lisibilité réels est inférieur à 164. La mesure sera à affiner au LOT 3.
- **PE-08 est inscrit au registre** (validé le 13/12/2026). Le lien Digital Lab Audit est à 2,19:1 sur le Dark public actuel (§ 7). Il n'est pas corrigé au LOT 2 ; la correction du Dark est à décider séparément.
- **KU-01** (LOT 6) et **PE-01 à PE-07** sont reportés tels quels.
- Les effets de survol G2 de `.home-page` restent actifs en Light jusqu'au LOT 4.
- Les fins de ligne seront normalisées en CRLF par git au moment du commit, comme pour les autres fichiers du dépôt.
