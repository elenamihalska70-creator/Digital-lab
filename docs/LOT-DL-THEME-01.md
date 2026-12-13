# LOT DL-THEME-01-CORE — rapport d'exécution, 13/12/2026

**Statut : exécuté, soumis à review.**
- Aucun commit, push, merge ni déploiement.
- Le LOT 2 n'est pas commencé.

**Cahier :** `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/LOT-DL-THEME-01-CORE.md` (v1.0, validé le 13/12/2026 avec précisions).

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | Commit local du LOT 0 `29fa0c1`. `origin/main` vaut `a4159df`, dont `29fa0c1` descend directement (0 commit d'écart) : vérifié avant toute intervention |
| Worktree | `C:\Users\Lenovo\Projets\DigitalLab-theme-01`, branche `feat/dl-theme-01-core` |
| Dépendances | Jonction vers `DigitalLab-visual-refresh-01/node_modules` ; lock identique (SHA-256 `4791b248…`) ; aucune installation |
| Référence Dark | `DigitalLab-theme-00-reference/dist` (`a4159df`) |
| Outils | Node 24.14.1 ; Playwright 1.62.1 ; Chromium 151.0.7922.34 |

## 2. Fichiers

### 2.1 Créés

| Fichier | Rôle |
|---|---|
| `src/config/themeRelease.js` | `lightModeReleased = false`. Constante pure, lisible par `vite.config.js` |
| `src/config/theme.js` | `lightModePreview`, `lightModeEnabled`, clé `dl-theme`, `#F0F3F9`, routes verrouillées (`THEME_LOCKED_PATH`) |
| `src/theme/theme.js` | `getTheme`, `getPreferredTheme`, `setTheme`, `subscribe`, `applyRouteLock`, écoute de `storage`. **Désactivé : Dark, aucune lecture ni écriture, aucun écouteur.** Point d'accès de test `window.__DL_THEME__` **seulement** dans les builds de prévisualisation ; absent du build normal (contrôle S6) |
| `src/theme/theme.css` | Règle `:root.theme-switching …{transition:none!important}` |
| `src/theme/light/tokens.css` | `:root[data-theme="light"]{color-scheme:light}` |
| `scripts/check-theme-core.mjs` | Contrôles S1 à S8 et T1 à T18 |
| `docs/LOT-DL-THEME-01.md` | Ce rapport |

### 2.2 Modifiés (liste fermée du cahier)

| Fichier | Modification |
|---|---|
| `index.html` | Script anti-flash inline, premier élément après `<meta charset>` |
| `vite.config.js` | Plugin `themeBootstrap(mode, standby)` : injection du drapeau et **protection de production** (§ 4) |
| `src/App.jsx` | 1 import, plus 1 appel `applyRouteLock(pathname)` dans l'effet de `applyPageMetadata` |
| `scripts/theme-harness.mjs` | Harnais v1.1 : empreinte du contenu des scripts de tête ; `applyExpectedDocument` |
| `scripts/check-theme-dark-isolation.mjs` | Application de l'exception ED-01 ; ligne de rapport ; version 1.1.0 |
| `scripts/theme-dark-allowlist.json` | Exception de document `expectedDocument` ED-01 |
| `package.json` | Script `check:theme:core` |

**Non modifiés :**
- CSS Dark (`App.css`, `index.css`, `components/*.css`) ;
- Hero Glass Cubes (`HeroGlassVisual.jsx`, `heroGlassSound.js`), vidéos et médias ;
- `main.jsx`, `prerender.mjs`, les scripts de contrôle existants ;
- `vercel.json`, Cloudflare, la politique de confidentialité.

`check:theme:freeze` est vert.

## 3. Comportement

| Situation | Résultat |
|---|---|
| **Désactivé** (build normal, production) | `data-theme="dark"` sur toutes les routes. Le script se limite à poser l'attribut ; `dl-theme` n'est **jamais lu ni écrit** ; aucun écouteur ; aucune `theme-color` ; `setTheme` sans effet |
| Activé, sans préférence | Light ; `prefers-color-scheme` ignoré |
| Activé, choix explicite | Écrit dans `dl-theme`, conservé au rechargement, à la navigation et dans un nouvel onglet ; synchronisé entre onglets |
| Activé, routes verrouillées | `/design-system`, `/login`, `/dashboard`, `/espace-client`, `/admin` (et variantes d'inscription) restent en Dark. La préférence est restaurée en sortant |
| Stockage inaccessible | Light, aucune erreur ; le choix s'applique à la page |
| `theme-color` | `#F0F3F9` en Light seulement ; jamais en Dark ; jamais en double |
| Changement de thème | Classe `theme-switching` retirée après 2 images, ou après 100 ms si l'onglet est masqué |

**Protections :**
- **Prérendu :** en mode activé, le prérendu sérialise le Light (attribut et `theme-color`) dans le HTML.
  - Le script corrige l'attribut avant le chargement de l'application.
  - Il retire, avant tout rendu, la balise `theme-color` héritée du prérendu.
  - Le module ne garde jamais plus d'une balise.
- **Script de tête :** si le marqueur de build n'est pas remplacé, le script ne lève aucune erreur et applique le Dark.

## 4. Protection contre une activation accidentelle (`VITE_LIGHT_PREVIEW`)

`vite.config.js` **refuse le build**, avec un message explicite, quand `VITE_LIGHT_PREVIEW=true` apparaît dans un build de production :
- Vercel production (`VERCEL_ENV=production`) ;
- Vercel sans `VERCEL_ENV` (prudence) ;
- les artefacts du standby Cloudflare (TEST et FAILOVER).

**Restent autorisés :**
- les builds locaux ;
- les déploiements Vercel Preview et développement, prévus pour les validations des LOTs 3 à 6 sur autorisation.

Seul `lightModeReleased` (LOT 7) peut activer le Light en production.

**Vérification (S8) :** les 4 configurations sont refusées et aucun fichier n'est produit. Le build normal reste identique octet pour octet avant et après l'ajout de la protection (141 fichiers hors `sitemap.xml` et `_release.json`).

## 5. Exceptions techniques au contrôle Dark (ED-01, fermée)

| Changement | Traitement |
|---|---|
| `data-theme="dark"` sur `<html>` | Exigé avec cette valeur exacte sur les 89 cellules ; toute autre valeur, ou son absence, est une régression |
| Script anti-flash en tête de `<head>` | Exigé **à l'identique** (type, longueur, empreinte FNV-1a `classic:1731:99fdd6ee`) ; tout autre script ou toute modification est une régression |
| Nom du fichier CSS de Vite | Comparé après remplacement du hachage. **Contenu contrôlé** par S4 : CSS identique octet pour octet à la référence, plus exactement les 2 règles du LOT. **Effet visuel contrôlé** par le harnais : styles calculés et captures |

**Ce qui n'est pas autorisé :**
- aucune autorisation générale ;
- aucune différence de style calculé ;
- aucune `theme-color` ;
- aucun autre changement de `<head>`.

**Test unitaire :** 9 cas sur 9. Seuls les trois changements exacts sont acceptés ; les cas suivants sont tous signalés :
- attribut absent ou de valeur différente ;
- attribut supplémentaire ;
- script modifié ou ajouté ;
- feuille de style supplémentaire ;
- `theme-color` ajoutée ;
- meta modifiée.

## 6. Critères d'acceptation

| # | Critère | Résultat | Preuve |
|---|---|---|---|
| A1 | Diff limité à la liste fermée | **PASS** | 7 fichiers modifiés et 7 créés, tous listés au § 2 ; `App.jsx` : 2 lignes |
| A2 | CSS Dark et Hero Glass Cubes intacts | **PASS** | `check:theme:freeze` vert ; `check-hero-ui` et `check-hero-sound` verts |
| A3 | `check:theme:dark` : 0 régression, document = ED-01, KU-01 en avertissement seulement | **PASS, avec avertissement KU-01** | Passe complète unique, 89 cellules, 23,3 min : **0 régression** ; 276 sections sur 276 identiques au pixel ; 0 différence de styles ; KU-01 survenue (2 propriétés), signalée en avertissement (code 4) |
| A4 | `dist` limité aux différences prévues | **PASS** | S1 à S5 : même liste de fichiers (143) ; les 16 HTML = référence + script + attribut ; CSS = référence + 2 règles ; seul le bundle JS principal change ; `sitemap.xml` : dates seulement |
| A5 | Prérendu : `data-theme="dark"`, aucune `theme-color` | **PASS** | S3 sur les 16 HTML |
| A6 | `check:theme:core` vert | **PASS** | 32 contrôles sur 32 (S1-S8, T1-T18), 3,1 min |
| A7 | Suite existante : aucune nouvelle rouge | **PASS** | Suite ciblée (§ 7). Après analyse, les 4 rouges sont préexistantes ou viennent d'un défaut du plugin corrigé |
| A8 | 0 requête hors local | **PASS** | Harnais : 0 requête externe, 0 écriture ; `check:theme:core` : 0 |
| A9 | Checkout principal intact | **PASS** | `git status` : 41 lignes, empreinte `b31b6ef6…` ; `HEAD` `5b710a1` |
| A10 | Aucun push, merge, PR ni déploiement | **PASS** | `origin/main` = `a4159df` ; branche absente du distant ; aucun commit |
| A11 | Temps de contrôle ≤ 90 min, une passe chacun | **PASS** | Environ 55 min : passe Dark 23,3, vérification courte 5,7, core 4 passes de mise au point (≈ 8), suite ciblée 6,5, header 3, carrousel 1, builds ≈ 6 |

**Synthèse :** 10 PASS et 1 PASS avec avertissement (A3, KU-01). 0 FAIL, 0 BLOCKED.

### 6.1 Contrôles anti-flash sur les pages prérendues FR et EN (T1, T14, T18)

- **Chargement direct et rechargement :** `/`, `/en/`, `/services/creation-site-web/`, `/blog/`, avec le bundle JS retenu 3 s. 32 chargements, tous conformes :
  - prévisualisation avec `dark` enregistré, avec `light`, et sans préférence ;
  - build normal avec `light` enregistré.
- **Thème correct à 300 ms**, avant l'application, et toujours correct une fois l'application montée.
- **`data-theme` ne change jamais** une fois la lecture du HTML terminée : la seule correction éventuelle a lieu pendant la lecture, donc avant le premier affichage.
- **Balise `theme-color` :** une seule en Light, aucune en Dark.

## 7. Suite existante (ciblée, une passe)

| Contrôle | Résultat | Analyse |
|---|---|---|
| `npm test` | vert (121 tests) | — |
| `lint` (projet) | 13 erreurs, 3 avertissements | **Identique à la base** (PE-01) une fois exclus les artefacts git-ignorés de `theme-review.local/` : le build de prévisualisation y était analysé à tort. Fichiers du LOT : lint vert |
| `check:release` | vert | — |
| `check-consent-ui` | vert | — |
| `check-header-ui` | rouge, puis **vert** (178 s) | **Défaut du LOT corrigé :** le plugin exigeait le marqueur dans toute page HTML, y compris la page de test de ce contrôle. Il ne l'exige plus que pour `index.html`. Vérifié dans le serveur de développement : `index.html` sans marqueur refusé, page de test intacte |
| `check-hero-ui` | vert | Hero Glass Cubes |
| `check-hero-sound` | **vert** (198 s) | Rouge au LOT 0 sous charge parallèle ; vert seul → PE-04 résolu |
| `check-video-ui` | rouge | **Préexistant, cause établie (PE-05) :** `dist` bureau et mobile verts ; échec sur l'artefact standby `cloudflare-TEST.local`, absent |
| `check-carousel-ui` | rouge | **Préexistant, cause établie (PE-06) :** 6 PASS sur `dist`, comme sur la base, puis artefact standby absent. Un premier passage avait échoué en 2 s, faute de marge (30 ms) ; le rejeu unique a donné le comportement de la base |

**Non relancés :**
- le reste de la suite ;
- `check-home-glow-isolation`, dont l'échec est connu (PE-03) et dont les vérifications de rendu sont couvertes par le harnais.

**Effet de bord préexistant découvert (PE-07) :**
- `check-header-ui` réécrit `dist/sitemap.xml` (16 → 31 URL) à la fermeture de son serveur de développement. C'est prouvé sur la base.
- `dist` a donc été reconstruit avant la comparaison finale.

## 8. Réserves

1. **KU-01 :** elle est survenue pendant la passe complète (avertissement, code 4). Réévaluation prévue au LOT 6.
2. **PE-05, PE-06, PE-07 :** à corriger dans le LOT distinct des scripts. Ils sont mis à jour dans `REGISTRE-ECHECS-PREEXISTANTS.md`.
3. **Le point d'accès de test `window.__DL_THEME__`** n'existe que dans les builds de prévisualisation. Les LOTs 2 et 3 pourront s'en servir pour leurs contrôles Light, puis il sera retiré ou conservé selon décision au LOT 7.
4. **Sous Windows, le script de tête est extrait avec des fins de ligne CRLF.** L'empreinte ED-01 est calculée après normalisation, elle reste donc valable sur Vercel (LF).
