# LOT DL-THEME-03-CHROME — rapport d'exécution, 13/12/2026 (clôture le 14/12/2026)

**Statut : clôturé.** Revue visuelle finale et critères C1 à C12 validés par le propriétaire le 14/12/2026, avec les réserves documentées (§ 8), dont PE-04.
- Commit local uniquement, sur la branche isolée `feat/dl-theme-03-chrome`. Aucun push, merge, PR ni déploiement.
- Le Light reste désactivé sur le site public (`lightModeReleased = false`) : le sélecteur n'existe que dans le build de prévisualisation local (`VITE_LIGHT_PREVIEW=true`).
- Le LOT 4 n'est pas commencé.

**Cahier :** `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/LOT-DL-THEME-03-CHROME.md` (v1.0), validé le 13/12/2026. Étape 1 validée le 13/12/2026 (header compact, option C et correction minimale) ; étape 2 autorisée le même jour.

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | Commit local du LOT 2 `032dbc8` |
| Worktree | `C:\Users\Lenovo\Projets\DigitalLab-theme-03`, branche `feat/dl-theme-03-chrome` |
| Dépendances | Jonction vers `DigitalLab-visual-refresh-01/node_modules`, lock identique, aucune installation |
| Référence Dark | `DigitalLab-theme-00-reference/dist` (`a4159df`) |
| Étalonnage de la mesure | Build de prévisualisation du LOT 2 : `DigitalLab-theme-02/theme-review.local/dist-preview` (`032dbc8`) |

## 2. Fichiers

| Fichier | État | Contenu |
|---|---|---|
| `src/theme/ThemeToggle.jsx` | créé | Sélecteur : groupe nommé, deux boutons (`aria-pressed`), icône unique dans le header compact, annonce `aria-live`, FR/EN. Rendu seulement si le Light est activé et hors routes verrouillées |
| `src/theme/theme-toggle.css` | créé | Styles du sélecteur, injectés en ligne par le composant (`?inline`) : le CSS du build public ne change pas (S4) |
| `src/theme/light/chrome.css` | créé | Header, menu mobile, cookies (étape 1) ; barre de progression, footer, CTA collant, fenêtre projet (étape 2). Toutes les règles commencent par `:root[data-theme="light"]` |
| `src/theme/light/tokens.css` | modifié | `--header-bg` (opaque), `--scrim`, `--scrim-strong`, `--scrim-modal` |
| `src/theme/theme.js` | modifié | 1 ligne : `import "./light/chrome.css";` |
| `src/App.jsx` | modifié | Import et `<ThemeToggle>` dans `.navbar-actions`, après FR/EN ; retour du focus de la fenêtre projet, conditionné à `lightModeEnabled` (absent du build public) |
| `scripts/theme-contrast.mjs` | créé | Mesure de contraste fiabilisée (M1 à M4), partagée |
| `scripts/check-theme-contrast-inventory.mjs` | créé | Étalonnage M5 (`--calibrate`) et inventaire H13 |
| `scripts/check-theme-light-chrome.mjs` | créé | Contrôles H0 à H11 (étape 1, passe complète sans option ; `--header` pour le header compact seul) et F1 à F5 (étape 2, `--step2`) |
| `package.json` | modifié | Scripts `check:theme:light:chrome` et `check:theme:contrast` |
| `docs/LOT-DL-THEME-03.md` | créé | Ce rapport |

Non modifiés : CSS Dark, Hero Glass Cubes, `base.css` du LOT 2, `check-theme-light-base.mjs` (contrôle historique du LOT 2), liste d'exceptions Dark, textes, tarifs, API, dépendances, pages et composants de l'espace client.

## 3. Étape 1 (validée)

Rappel : sélecteur soleil / lune avec info-bulle et nom d'action en desktop, libellés « Thème clair / Thème sombre » en mobile ; header Light opaque ; header compact desktop avec icône unique (28 × 30 px, accepté provisoirement) et liens à 8 px, géométrie identique à la production de 1181 à 1320 px en FR et EN ; menu mobile (cibles ≥ 44 px) ; bandeau et dialogue cookies à trois boutons identiques. Résultats : `theme-review.local/light-chrome/report.md` et `report-header.md`.

## 4. Étape 2

### 4.1 Footer
Bande `--band`, bordure `--edge`, sans dégradé, ni fumée (`.footer-smoke` masqué en Light), ni flou. Titres `--ink`, textes et liens `--text`, survol `--link` souligné. Colonne contact en carte `--surface`. Icônes sociales en pastilles `--surface`, limitées à `.footer-links` (la même classe est utilisée dans la page Contact, LOT 5). Pastilles d'expertises `--surface` / `--edge`. Bas de page `--muted`.

### 4.2 CTA « Audit gratuit » collant (mobile)
Le balisage est un seul lien `<a>` : il reprend le bouton principal du LOT 2 (`--btn`, survol `--btn-h`, appui `--btn-a`), hauteur ≥ 44 px. **Écart au cahier** : pas de surface distincte autour du bouton, puisqu'il n'y a pas d'élément conteneur. Logique d'apparition inchangée (après le Hero, masquage près du contact) ; seul ajout, en Light : le masquage pendant l'affichage du bandeau cookies (ci-dessous).

**Bandeau cookies ouvert (décision du 13/12/2026)** : en Light, le CTA collant est masqué (`visibility: hidden`, hors tabulation) tant que le bandeau est affiché, et revient dès sa fermeture. Règle CSS seule, limitée à `:root[data-theme="light"]`. **Amélioration propre au Light** : le Dark public garde son comportement, où le bandeau (z 1500) recouvre entièrement le CTA (z 1200). Contrôle F3.

### 4.3 Barre de progression
Fond transparent, barre `--accent`, sans halo.

### 4.4 Fenêtres projet et article
- **Fenêtre projet** : voile `--scrim-modal` sans flou, panneau `--surface` / `--edge` / `--sh-h`, halo décoratif masqué, bouton de fermeture secondaire, sur-titre `--accent`, titres `--ink`, textes `--text`, cartes d'adaptation `--surface-2`. Accessibilité inchangée et identique au Dark : `role="dialog"`, `aria-modal`, titre associé, focus sur « Fermer » à l'ouverture, Échap ferme, défilement de la page bloqué.
- **Retour du focus (décision du 13/12/2026)** : à la fermeture (Échap, bouton « Fermer »), le focus revient sur le bouton « Voir le détail » qui a ouvert la fenêtre. Conditionné à `lightModeEnabled` : actif dans la prévisualisation, dans les deux thèmes ; le code est éliminé du build public, où le focus revient toujours au `body` (vérifié par F2 sur le build normal et par lecture du bundle).
- **Fenêtre article** : il n'existe plus de balisage `.article-modal` dans le JSX (CSS seul, mort). Rien à thématiser ; signalé.

## 5. Mesure de contraste fiabilisée

### 5.1 Méthode (`scripts/theme-contrast.mjs`)
- **M0** : mesure historique du LOT 2, recopiée sans changement, pour comparaison.
- **M1** : toutes les couches de fond sont composées, y compris les dégradés semi-transparents, arrêt par arrêt ; le pire arrêt est retenu. L'opacité des ancêtres est appliquée au texte.
- **M2** : les `::before` / `::after` des ancêtres (contenu défini, visibles, opacité > 0, boîte couvrant le texte) sont insérés comme couches.
- **M3** : arbitrage au pixel, seulement pour les cas que M1 + M2 ne tranchent pas (fond incertain : dégradé, pseudo-élément, image, ou aucune couche opaque). Le texte de l'élément est rendu transparent, sa boîte est capturée, et la couleur du texte est comparée aux centiles 5 et 95 de luminance. Un échec sur un fond fait seulement de couleurs pleines n'est jamais renversé.
- **M4** : rattachement. LOT 3 : `.navbar-frame`, `.navbar`, `#site-navigation`, `.footer`, `[class*="consent-"]`, `.mobile-sticky-cta`, `.scroll-progress`, `.project-modal(-overlay)`. Formulaires et outils : LOT 5. Homepage : LOT 4. Autres pages : LOT 6.
- Règles : la mesure ne fait que reclasser les échecs historiques ; elle n'en ajoute pas (les nouveaux cas sont signalés « hors liste »). Un cas indéterminé compte comme un défaut.
- **Le contrôle historique du LOT 2 (`check-theme-light-base.mjs`, L2 / L3) n'est pas modifié**, conformément à la consigne. La mesure fiabilisée est un contrôle séparé (`npm run check:theme:contrast`).

### 5.2 Étalonnage M5 sur le build du LOT 2
Build `032dbc8`, 16 routes, Light, 1440 et 390 px. Rapport : `theme-review.local/contrast-calibration/report.md`.

| LOT | Échecs historiques (L3) | Confirmés | Faux positifs levés | Indéterminés | Hors liste (signalés, non ajoutés) |
|---|---|---|---|---|---|
| LOT 3 | 912 | 16 | 896 | 0 | 16 |
| LOT 4 | 832 | 832 | 0 | 0 | 72 |
| LOT 5 | 22 | 9 | 13 | 0 | 47 |
| LOT 6 | 882 | 126 | 756 | 0 | 2 |
| **Total** | **2 648** | **983** | **1 665** | **0** | 137 |

- M5a : vrais défauts toujours confirmés : cartes blanches de la homepage, 716 sur 716 ; Hero de la page Audit, 26 sur 26.
- M5b : faux positifs levés : footer, 896 sur 896 ; `sm-section`, 319 sur 322 ; `case-section`, 62 sur 104 ; article de blog, 366 sur 367. Les 46 cas restants sont **confirmés à l'écran** (M3, 1,91 à 2,24:1) : des liens restés au bleu par défaut du navigateur (`#0000EE`) sur panneaux sombres dans `case-section`, le lien de confidentialité de `sm-request` (390 px), et, sur la route de l'article, le séparateur FR/EN du header, encore aux couleurs Dark dans le build du LOT 2 (corrigé au LOT 3 : `--muted`). Ce sont de vrais défauts, gardés.
- M5c : les 2 648 échecs historiques sont reproduits à l'identique.

### 5.3 Inventaire H13 sur le build du LOT 3
Build du LOT 3, mêmes pages. Rapport : `theme-review.local/contrast-inventory/report.md`.

| LOT | Échecs historiques (L3) | Confirmés | Faux positifs levés | Indéterminés | Hors liste |
|---|---|---|---|---|---|
| LOT 3 | 0 | 0 | 0 | 0 | 0 |
| LOT 4 | 832 | 832 | 0 | 0 | 72 |
| LOT 5 | 22 | 9 | 13 | 0 | 47 |
| LOT 6 | 882 | 126 | 756 | 0 | 2 |
| **Total** | **1 736** | **967** | **769** | **0** | 121 |

**Avant / après pour le LOT 3** : 912 échecs historiques (16 confirmés) avant, 0 après. Le contrôle historique (L3 de `check-theme-light-base`) rattache encore 62 éléments au « LOT 3 » : ce sont des `header` / `nav` **à l'intérieur des pages** (fils d'Ariane des Hero de `/audit-site-web/` et `/blog/`, en-tête et sommaire de l'article, titres de `sm-section`). Selon M4, ils relèvent du LOT 6 ; c'est pourquoi le LOT 6 passe de 820 à 882 dans la nouvelle attribution.

## 6. Contrôles

Toutes les passes ont été faites **séquentiellement**, au premier plan.

| Contrôle | Résultat |
|---|---|
| Étape 1, passe complète (`check-theme-light-chrome`) | H0 à H11 verts (H2b corrigé, puis vérifié par `--header` : 5 sur 5) |
| Étape 2 (`--step2`) | **7 sur 7** : H0, F1 footer, F2 fenêtre projet (retour du focus, build public inchangé), F3 CTA collant et cookies, F4 contraste (0 défaut), F5 verre, NET |
| `check:theme:freeze` | Vert |
| `check:theme:core` | **PASS** : S4, 98 règles Light écartées ; S5, seuls le JS principal et le sitemap changent |
| `check:theme:contrast --calibrate` (M5) | 4 sur 4 |
| `check:theme:contrast` (H13) | 2 sur 2 : 0 écart du LOT 3 |
| `check:theme:light:base` (H12), une passe | **PASS** : L1, L2, L4 à L11, dont **L6 : Hero identique au Dark** (132 éléments, FR/EN, 1440 et 390) |
| `npm test` | 121 sur 121 |
| `check:release` (avec `check:pricing`) | Vert |
| `check-header-ui` | Vert. Le sitemap réécrit par le contrôle (PE-07, 31 URL) a été remis à 16 URL |
| `check:consent:ui` | Vert |
| `check-sticky-ui` | Vert |
| `check-hero-ui` | Vert |
| `check-hero-sound` | Rouge au premier essai (« sound stopped during playback », 3 arrêts), mémoire basse ; **vert** au second essai lancé seul. C'est PE-04, sensible à la charge. Journal du premier essai : `theme-review.local/suite-hero-sound-run-1-fail.log` |
| ESLint (fichiers du LOT) | 0 erreur ; `App.jsx` : mêmes 3 types d'erreurs préexistants qu'au LOT 2 |
| `check:theme:dark`, passe complète en 4 groupes | **PASS** : 89/89 cellules, 276/276 sections identiques, 0 régression, 0 instabilité, 0 avertissement (KU-01 non déclenchée), 0 requête hors local (§ 6.1) |

### 6.1 Passe Dark complète : quatre groupes séquentiels (méthode 1, validée le 13/12/2026)
- **Première tentative** (passe entière en tâche de fond) arrêtée par Claude Code, mémoire système critique, après 20 cellules sur 89, toutes vertes. Journal conservé : `theme-review.local/dark-run-1-interrupted-memory.log`.
- **Méthode** : harnais `check-theme-dark-isolation.mjs` v1.1.0 **non modifié** (critères, référence `a4159df`, liste d'exceptions, ED-01, KU-01), lancé quatre fois avec `THEME_ONLY` sur quatre groupes de routes disjoints. Chaque cellule du harnais appartient à une seule route : les quatre groupes couvrent exactement la matrice complète. Exécution au premier plan, un groupe après l'autre ; entre deux groupes, vérification qu'aucun navigateur ni processus de test ne restait, et contrôle de la mémoire (755 Mo, 1 571 Mo, 1 717 Mo, 1 224 Mo libres avant les groupes 1 à 4 ; seuil fixé à 700 Mo).
- **Répartition** : après le groupe 1 (9,8 min, proche de la limite de 10 min d'une commande au premier plan), `/projects/socle-local/` a été déplacée du groupe 2, pas encore lancé, au groupe 4. Le groupe 1 n'a pas été relancé.

| Groupe | Routes | Cellules | Sections | Régressions | Instables | Durée |
|---|---|---|---|---|---|---|
| 1 | `/`, `/mentions-legales/`, `/politique-de-confidentialite/`, `/blog/5-taches-automatiser-chatbot-ia-pme/` | 24 | 56 | 0 | 0 | 9,79 min |
| 2 | `/en/`, `/blog/`, `/projects/microassist/` | 19 | 58 | 0 | 0 | 7,44 min |
| 3 | `/services/gestion-reseaux-sociaux/`, `/services/chatbot-ia/`, `/audit-site-web/`, `/projects/assistant-reservation-ia/` | 21 | 74 | 0 | 0 | 4,65 min |
| 4 | `/services/automatisation-pme/`, `/services/creation-site-web/`, `/services/creation-site-web-besancon/`, `/projects/microassist-expert/`, `/projects/socle-local/` | 25 | 88 | 0 | 0 | 4,77 min |
| **Total** | 16 routes | **89 / 89** | **276 / 276 identiques** | **0** | **0** | 26,65 min |

- **Consolidation** (`theme-review.local/dark/groupes/consolider.mjs`) : contrôle que les 89 libellés sont exactement ceux de la passe complète du LOT 2 (0 doublon, 0 manquant, 0 en plus), que les paramètres du harnais sont identiques dans les quatre groupes, et que la liste d'exceptions, les instables connues et ED-01 sont identiques à celles de la passe du LOT 2. Statut consolidé : **PASS**. 0 avertissement : KU-01 non déclenchée. 0 requête hors local, 0 écriture réseau.
- Rapports : `theme-review.local/dark/groupes/report-consolide.md` ; rapports et journaux de chaque groupe dans `groupe-1` à `groupe-4`.

## 7. Critères d'acceptation C1 à C12

| # | Critère | Résultat |
|---|---|---|
| C1 | Diff limité au § 4 | **PASS avec écarts documentés** : fichier `theme-toggle.css` en ligne (S4), `check-theme-contrast-inventory.mjs` séparé (le contrôle du LOT 2 n'est pas modifié), retour du focus dans `App.jsx` (décision du 13/12) |
| C2 | `check:theme:freeze` | **PASS** |
| C3 | `check:theme:dark` : 0 régression, ED-01 inchangée, aucune nouvelle exception, KU-01 en avertissement seulement | **PASS** : 4 groupes séquentiels consolidés, 89/89 cellules, 276/276 sections identiques, 0 régression, ED-01 et liste d'exceptions inchangées, KU-01 non déclenchée (§ 6.1) |
| C4 | `check:theme:core`, S4 non modifié | **PASS** |
| C5 | H1 à H4, H6 | **PASS** (étape 1, validée) |
| C6 | H5, H10, H11 | **PASS** : chrome Light min 6,76:1 (étape 1), F4 et H13 0 défaut ; 0 `backdrop-filter` ; mouvement réduit |
| C7 | H7 à H9 | **PASS** : trois boutons cookies identiques ; H8 selon la décision (CTA masqué en Light, Dark inchangé) ; H9 retour du focus en prévisualisation |
| C8 | H12 : socle du LOT 2 et Hero identique | **PASS** |
| C9 | M5 étalonné, H13 publié avant / après | **PASS** |
| C10 | Suite ciblée identique au registre | **PASS avec réserve** : `check-hero-sound` vert au second essai (PE-04, charge mémoire) |
| C11 | 0 requête hors local ; checkout principal intact ; aucun push, merge, PR, déploiement | **PASS** : 0 requête bloquée ; checkout principal `b31b6ef687c43363`, HEAD `5b710a1`, inchangés ; commit local seulement après la revue visuelle finale (14/12/2026) |
| C12 | Contrôles ≤ 120 min, une passe chacun ; planches avant commit | **PASS avec réserve** : passes de mise au point documentées (header compact ; étalonnage M5, 2 passes ; étape 2, 2 passes, la seconde après les décisions H8 / H9 ; `check-hero-sound`, 2 essais) ; passe Dark : une tentative interrompue, puis 4 groupes. Planche : `theme-review.local/light-chrome/revue/planche-lot3-synthese.html` |

## 8. Écarts et réserves

- **Passe Dark** : faite en 4 groupes séquentiels consolidés, au lieu d'une passe unique, à cause de la mémoire disponible (méthode validée le 13/12/2026).
- Le sélecteur utilise un fichier CSS injecté en ligne : le CSS public reste identique octet pour octet (S4).
- Header Light opaque (`#FFFFFF`), au lieu de `.86` (validé).
- Header compact desktop : icône unique de 28 × 30 px (acceptée provisoirement) ; cibles du menu mobile ≥ 44 px.
- CTA collant : bouton principal du LOT 2, sans surface autour (balisage d'un seul lien).
- Fenêtre article : absente du JSX, rien à thématiser.
- Séparateur FR/EN du header Dark à 2,8:1 : existant, décoratif (`aria-hidden`), non modifié.
- CTA collant et bandeau cookies : amélioration propre au Light ; Dark public inchangé.
- Retour du focus de la fenêtre projet : actif seulement avec le mécanisme de thème (prévisualisation, deux thèmes) ; Dark public inchangé.
- Défauts réels restants hors LOT 3 (H13) : LOT 4, 832 ; LOT 5, 9 ; LOT 6, 126. Parmi eux, les liens au bleu par défaut de `case-section` et le lien de `sm-request`.
- Fins de ligne : normalisées en CRLF par git au commit.
