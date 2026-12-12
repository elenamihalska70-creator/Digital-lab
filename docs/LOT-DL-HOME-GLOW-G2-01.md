# LOT DL-HOME-GLOW-G2-01 — Rapport d'implémentation

**Branche :** `feat/dl-home-glow-g2-01`, créée depuis `origin/main` `c42adfa` (merge de la PR #31), dans le worktree isolé `DigitalLab-home-glow-g2-01`.
**Cahier :** `DigitalLab-Design-Lab/audits/homepage-2026-12-09/LOT-DL-HOME-GLOW-G2-01.md` v1.0.
**Statut :** commit local uniquement. Aucun push, aucune PR, aucun merge, aucun déploiement.

## 1. Fichiers modifiés

| Fichier | Changement |
|---|---|
| `src/App.jsx` | `className="home-page"` sur les deux `<main>` de la homepage (EN vers la ligne 4769, FR vers la ligne 8827). Aucun autre changement. |
| `src/App.css` | Un seul bloc ajouté en fin de fichier : `/* Homepage — Cinematic Glow G2 + FAQ claire (LOT DL-HOME-GLOW-G2-01) */`. Aucune ligne existante modifiée ni supprimée. |
| `scripts/check-home-glow-ui.mjs` | Nouveau contrôle (§ 5.5). |
| `scripts/check-home-glow-isolation.mjs` | Nouveau contrôle d'isolation et d'équivalence avec `main` (§ 5.4). |
| `package.json` | Scripts `check:home-glow:ui` et `check:home-glow:isolation`. |
| `docs/LOT-DL-HOME-GLOW-G2-01.md` | Ce rapport. |

`src/index.css`, `src/components/*`, `HeroGlassVisual.css` et `AILabCarousel.css` ne sont pas modifiés.

## 2. Bloc CSS

### Règles d'écriture vérifiées

- Toutes les règles commencent par `.home-page`.
- **Propriétés personnalisées :** trois, toutes déclarées sur `.home-page`, pour un maximum de 8 autorisé.
  - `--glow-light` : les trois calques de lumière du fond G2 ;
  - `--glow-shadow` : l'ombre G2 commune aux trois cartes ;
  - `--glow-rim` : le dégradé du filet lumineux.
- **Exclusions :**
  - aucune variable globale (`:root`, `html` ou `body`) ;
  - aucun `!important` ;
  - aucun `transform`, aucune `animation`, aucun `@keyframes`.
- **`:has()` :** uniquement dans `@supports selector(:has(*)) { … }`, jamais dans une liste mixte.

### Contenu

- **G2, au survol :**
  - Articles : bordure `.66`, fond `.86` ;
  - Projets : bordure `.72`, fond `.88` ;
  - Services : bordure `.68`, fond `.88`, et aussi à l'état `[open]` ;
  - fond `var(--glow-light)` et ombre `var(--glow-shadow)` pour les trois.
- **Filet lumineux `::after` :**
  - Articles et Projets réutilisent le `::after` existant de `gradient-border`, en remplaçant son `background` et en le passant à l'opacité 1 ;
  - Services : le `::after` est créé **uniquement** dans les états G2 (survol, ouvert, focus). Au repos il n'existe pas, comme sur `main`.
- **Focus clavier interne (`:has(:focus-visible)`) :**
  - même lumière qu'au survol, sans aucun déplacement ;
  - le `::before` existant passe à 1 pour Articles et Services ;
  - Projets n'a pas de `::before`, il n'y a donc rien à étendre.
- **Étiquettes des cartes Articles :** `rgba(244,240,255,.92)`, dans les états G2 uniquement.
- **Focus des Services :** `outline: 3px solid #F4EEFF; outline-offset: -4px`.
- **Carrousel Articles,** au-delà de 768 px seulement : marge interne de 30 px en haut et 46 px en bas, compensée par des marges de −26 et −30 px (voir l'écart 2, § 6).
- **FAQ claire :**
  - fond identique au Laboratoire, avec un en-tête en `#5428D6`, `#0D1426` et `#2B3347` ;
  - quatre états : repos, survol, focus (anneau de 3 px `#5428D6`) et ouvert, conformes au § 3.6 du cahier.

## 3. Mesures (après)

### Contraste au pixel dans les états G2

Chaque texte est comparé au pixel de fond le plus défavorable derrière lui.

| | Articles (survol / focus) | Projets | Services | Anneau Services | Anneau « Lire l'article » |
|---|---|---|---|---|---|
| FR 1440 | 6,06 / 6,24 | 5,76 / 5,76 | 10,52 / 10,55 | **3,23:1** | 5,56:1 |
| FR 390 | 5,96 / 6,19 | 6,02 / 6,02 | 11,40 / 11,48 | **3,29:1** | 5,52:1 |
| EN 1440 | 5,99 / 6,24 | 5,76 / 5,76 | 10,52 / 10,55 | **3,23:1** | 5,55:1 |
| EN 390 | 5,95 / 6,19 | 5,89 / 5,89 | 11,33 / 11,56 | **3,29:1** | 5,48:1 |

Ce tableau donne le ratio minimum de tous les textes de la carte, étiquettes comprises.

- **Étiquettes Articles :** au moins 5,95:1, contre 3,8 à 4,1:1 sur `main`.
- **D2** (« Demander mon audit gratuit », exclu du minimum) : 3,22 à 3,56:1. C'est dans la plage mesurée sur `main` (3,2 à 3,6:1) : défaut préexistant, non aggravé.

### FAQ claire

| Élément | Ratio |
|---|---|
| Bordure contre la bande claire | 4,01:1 |
| Bordure contre la carte | 4,27:1 |
| Question | 18,34:1 |
| Question survolée | 8,35:1 |
| Réponse | 12,60:1 |
| Icône | 6,81:1 |
| Icône ouverte | 7,92:1 |
| Anneau de focus | 6,78:1 |

Bande échantillonnée dans la gouttière : de `rgb(235,239,245)` à `rgb(239,243,249)`, dans la tolérance.

### Halo du carrousel

Luminosité moyenne au-dessus et au-dessous de la carte, au repos puis au survol :

| Largeur | Au-dessus | Au-dessous |
|---|---|---|
| 1440 | 59 → 108 | 26 → 72 |
| 390 | 69 → 111 | 56 → 93 |

Le halo n'est pas rogné.

### Mouvement

- **Soulèvement au survol :** identique à `main`, mesuré sur `main` lui-même :
  - Articles −4 px au-delà de 600 px, 0 px en dessous ;
  - Projets −6 px en FR et −4 px en EN ;
  - Services −4 px.
- **Focus clavier :** 0 px.
- **`prefers-reduced-motion` :** 0 px au survol et au focus, aucune animation, durées de transition ≤ 0,01 ms. La lumière G2 reste visible.

## 4. Tests (§ 5.5, exécutés un par un, un seul navigateur à la fois)

| # | Test | Résultat |
|---|---|---|
| 1 | `npx eslint .` | 13 erreurs et 3 avertissements : identique à `main` ; nouveaux scripts sans problème |
| 2 | `npm test` | 121/121 |
| 3 | `npm run build` | 14 routes pré-rendues |
| 4 | `check:release` | OK |
| 5 | `check:pricing:ui` | OK |
| 6 | `check-hero-ui`, `check:hero:sound` | OK |
| 7 | `check-header-ui` | **Délai dépassé**, à l'identique sur `main` (voir § 5) |
| 8 | `check:services:ui` | OK |
| 9 | `check:ai-lab:ui` | 12/12 |
| 10 | `check-sticky-ui`, `check:audit-funnel:ui` | OK |
| 10 | `check-video-ui` | **Délai dépassé**, à l'identique sur `main` |
| 11 | `check-carousel-ui` | **Délai dépassé**, à l'identique sur `main` (échec intermittent déjà connu) |
| 12 | `build:cloudflare -- TEST` et `-- FAILOVER`, puis `check-cloudflare-ui` | OK |
| 13 | `check:home-glow:ui` | **16/16** sur la branche ; échoue sur le build de `main` (`main.home-page missing`) |
| 13 | `check:home-glow:isolation` | Voir § 5 |

## 5. Isolation et classement des différences

**Dernière exécution complète de `check:home-glow:isolation`** :
- **12 routes hors homepage, à 1440 et 390 px :** `/audit-site-web/`, les pages légales, les quatre pages de projets et les cinq pages `/services/*`, Social Media comprise.
  - Toutes sont classées **Identique** : 0 différence de style calculé et 0 pixel différent sur les captures masquées, avec un bruit nul.
  - `.home-page` n'apparaît sur aucune de ces routes.
- **Homepage FR et EN :** 207 à 211 différences de style. Elles sont **toutes** situées dans `.faq-section` ou concernent la marge interne et la marge externe du carrousel.
  - 0 différence inattendue ;
  - textes, liens et médias identiques ;
  - ordre des sections identique ;
  - **hauteurs : 0 px d'écart** à 1440, 1280, 960, 768, 390 et 320 px ;
  - `.home-page` présent aussi sur `/en` sans barre oblique finale.
- **Clavier :** 151, 146, 135 et 129 arrêts selon la page et la largeur, dans un **ordre identique à `main`**. Chaque arrêt a un état de focus qui diffère de son état de repos.
- **Navigation SPA :** `/` → `/audit-site-web` → `/` et `/en/` → `/audit-site-web` → `/en/`. Aucune `.home-page` résiduelle, 0 différence de style avec `main`.
- **Effets existants :** identiques à `main`. L'aperçu vidéo des Projets démarre au survol, l'icône des Services réagit comme avant, le `::before` des Articles passe à 1.

| Constat | Classement |
|---|---|
| Différences de la homepage limitées à la FAQ et à la marge du carrousel | Changement voulu par le LOT |
| `/services/gestion-reseaux-sociaux/` à 1440 px : `margin-left` et `margin-right` du `.case-shell` de la section 3 valent 106 px **ou** 0 px selon le chargement | **Instabilité préexistante démontrée** |
| `check-header-ui`, `check-video-ui`, `check-carousel-ui` : délai de 30 s dépassé | **Instabilité préexistante démontrée** |
| Aucune autre différence | **Aucune régression causée par G2** |

Détail des deux instabilités préexistantes :

- **Marges du `.case-shell` sur Social Media.**
  - La différence est apparue **entre deux exécutions de `main`**. La branche est identique à `main`.
  - Après un défilement de préparation plus lent, deux exécutions ciblées de cette route ont donné 0 propriété instable. La vérification répétée a été arrêtée à la demande de la propriétaire.
  - Il n'y a pas de correction dans ce LOT.
- **Les trois contrôles qui dépassent le délai.**
  - Ils ont été relancés une fois sur la branche, puis exécutés sur le code de `main` dans le même worktree : ils échouent de la même façon.
  - Il s'agit de l'environnement local, pas de G2.

**Point non concluant :**
- **Ce qui n'est pas couvert :** ces trois contrôles ne valident pas, dans cet environnement, l'en-tête, la lecture vidéo des pages de cas, ni la navigation du carrousel du Laboratoire.
- **Ce qui en couvre une partie :**
  - les empreintes de styles des routes de cas et de l'en-tête sont identiques à `main` ;
  - `check:ai-lab:ui` (12/12) valide la navigation du carrousel du Laboratoire ;
  - `check-cloudflare-ui` décode et lit les vidéos.
- **À faire :** relancer ces trois contrôles dans un environnement où ils passent sur `main`.

## 5 bis. Critères d'acceptation (§ 6 du cahier)

Légende :
- **Atteint** : vérifié par mesure ou par contrôle automatique.
- **Atteint (partiel)** : vérifié, avec une limite indiquée.
- **Non concluant** : la preuve n'a pas pu être obtenue dans cet environnement.

| # | Critère | Résultat | Preuve |
|---|---|---|---|
| 1 | Palette sombre et sections sombres inchangées | Atteint | Isolation : les différences de la homepage se limitent à la FAQ et au carrousel |
| 2 | G2 sur Articles, Projets et Services (survol, focus interne, ouvert) | Atteint | `check:home-glow:ui` à 6 largeurs, FR et EN ; planches 30 à 32 et 38 |
| 3 | Cartes au repos identiques à `main` | Atteint | Empreinte de la homepage : aucune différence hors FAQ et carrousel. Le `::after` des Services n'existe pas au repos |
| 4 | Halo non rogné, section ±1 px, flèches et pagination fonctionnelles | Atteint | Halo : luminosité de 59 à 108 au-dessus de la carte à 1440 px ; écart de hauteur de 0 px à 6 largeurs ; clics vérifiés |
| 5 | Étiquettes Articles ≥ 4,5:1 | Atteint | 5,95 à 6,24:1 |
| 6 | Textes des cartes ≥ AA, D2 seul toléré | Atteint | Minimum 5,76:1 ; D2 entre 3,22 et 3,56:1, dans la plage de `main` |
| 7 | Focus des Services visible, ≥ 3:1 | Atteint | 3,23 à 3,29:1 |
| 8 | FAQ claire conforme au § 3.6, en FR et EN | Atteint | Styles calculés, échantillons de la bande, planche 34 |
| 9 | FAQ : bordures, icônes et anneau ≥ 3:1 ; textes ≥ 4,5:1 | Atteint | Minimum 4,01:1 pour les éléments non textuels et 8,35:1 pour les textes |
| 10 | Laboratoire, Méthode et autres sections inchangés | Atteint | Empreinte et hauteurs |
| 11 | Hero, son, tarifs et estimateur inchangés | Atteint | `check-hero-ui`, `check:hero:sound` et `check:pricing:ui` passent ; fichiers non modifiés |
| 12 | Effets existants conservés | Atteint | Isolation : aperçu vidéo, icône des Services et `::before` identiques à `main` ; soulèvements mesurés sur `main` |
| 13 | `prefers-reduced-motion` respecté ; focus sans mouvement | Atteint | 0 px, aucune animation, durées ≤ 0,01 ms ; planche 37 |
| 14 | Commandes du carrousel non modifiées | Atteint | Aucune différence de style sur les commandes |
| 15 | Audit des textes : D1 seul | Atteint | 6 largeurs, FR et EN |
| 16 | Parcours clavier complet, focus visible, ordre inchangé | Atteint | 129 à 151 arrêts, ordre identique à `main` |
| 17 | Aucun débordement, aucune erreur de page, hauteurs ±1 px | Atteint | 0 débordement, 0 erreur, 0 px d'écart |
| 18 | Textes, liens et médias identiques à `main` | Atteint | Comparaison de l'isolation |
| 19 | Autres routes identiques ; `.home-page` sur la homepage seulement ; navigation SPA sans résidu | Atteint (partiel) | 12 routes « Identique » à 1440 et 390 px. Une instabilité préexistante sur `main` (Social Media à 1440 px) n'est pas une différence de la branche |
| 20 | Bloc unique, aucune règle modifiée, `:has()` dans `@supports`, ≤ 8 `--glow-*`, aucun `!important` | Atteint | Revue du diff : 3 `--glow-*`, 0 `!important` |
| 21 | Fichiers modifiés limités au § 2 | Atteint | `git diff --stat c42adfa` |
| 22 | Tous les tests du § 5.5 passent | **Non concluant** pour 3 contrôles | `check-header-ui`, `check-video-ui` et `check-carousel-ui` dépassent leur délai, à l'identique sur `main` |
| 23 | `check:home-glow:ui` échoue sur `main` et passe sur la branche | Atteint | Échec sur `main` (`main.home-page missing`), 16/16 sur la branche |
| 24 | Rendu conforme aux maquettes, écarts listés | Atteint | Planche 38 ; écarts au § 6 |

### Captures de review (§ 7 du cahier)

**Réalisées :**
- **173 captures :**
  - cartes : 3 types, tous les états, avant / après, à 1440, 768 et 390 px, FR et EN ;
  - carrousel : 1440, 960, 390 et 320 px ;
  - FAQ : 1440 et 390 px, FR et EN ;
  - transitions et pages complètes : 1440 et 390 px, FR ;
  - mouvement réduit : 1440 px.
- **Planches 30 à 39.**
- **Routes hors homepage :** captures masquées et miniatures.

**Non réalisées :**
- **Schéma annoté du rythme :** la planche 36 juxtapose les pages complètes, sans schéma des plages.
- **Ratios des cartes « avant » à 768 px :** non mesurés.
- **Ratios des cartes « avant » à 1440 et 390 px :** ils sont repris des mesures de la maquette, faites sur le build de la PR #31.

## 6. Écarts par rapport aux maquettes et au cahier

1. **Anneau de focus des Services de 3 px au lieu de 2 px.** C'était prévu par le cahier, avec la même couleur. Il mesure 3,23 à 3,29:1.
2. **Zone élargie du carrousel limitée aux largeurs au-delà de 768 px.**
   - La règle du § 3.3, appliquée à toutes les largeurs, agrandissait la section Articles de 20 px à 390 px : critère bloquant au-delà de ±1 px.
   - À 768 px et en dessous, `main` empile déjà les cartes, avec un débordement visible et sans marge interne. Le halo n'y est donc pas rogné.
   - La règle est placée dans `@media (min-width: 769px)`, à l'intérieur du bloc. Aucune règle existante n'est touchée.
3. **`::after` des Services :** comme le demande le § 3.2, il n'est créé que dans les états G2. La `transition: opacity 300ms` déclarée reste donc sans effet visible : un pseudo-élément qui vient d'être créé apparaît sans fondu. C'est conforme au cahier, mais cela mérite d'être noté.
4. **Projets :** pas de lueur `::before` à étendre au focus, car la carte n'en a pas sur `main`.

## 7. Limites

- **Navigateurs sans `:has()` :** pas de lumière G2 au focus clavier. L'anneau du contrôle reste visible : 5,5:1 pour « Lire l'article », anneau natif pour Projets, 3 px pour les Services.
- **Survol avec une souris uniquement :** le soulèvement et l'aperçu vidéo suivent les règles existantes.
- **Démonstration de l'échec du contrôle UI sur `main` :** il échoue dès la première assertion, l'absence de `main.home-page`. Les autres assertions ont été vérifiées sur la branche.

## 8. Défauts préexistants D1 à D7 (non traités)

Voir `DEFAUTS-PREEXISTANTS-HOMEPAGE.md` dans le Design Lab.

| # | Défaut |
|---|---|
| D1 | Lien d'audit à 2,19:1 : seul échec de l'audit des textes, inchangé |
| D2 | Bouton sur dégradé, à 3,2 à 3,6:1 |
| D3 | Points de pagination inactifs |
| D4 | Anneau de « Lire l'article » sur mobile |
| D5 | Focus du bouton de lecture vidéo des Projets |
| D6 | Menu mobile |
| D7 | Bordure des flèches, conforme |

## 9. Review

**Dossier :** `DigitalLab-Design-Lab/audits/homepage-2026-12-09/implementation/lot-glow-g2-01/`.
- **Planches 30 à 39 :**
  - cartes Articles, Projets et Services ;
  - carrousel ;
  - FAQ ;
  - transitions ;
  - rythme ;
  - mouvement réduit ;
  - conformité avec les maquettes ;
  - autres routes.
- **Captures :** dossier `captures/`.
- **Mesures :** dossier `mesures/` (résultats du contrôle UI, journal et différences de l'isolation).
- **Diff :** `diff-lot-glow-g2-01.patch`.
