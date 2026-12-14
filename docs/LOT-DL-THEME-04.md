# LOT DL-THEME-04 — Homepage Light (Prisme P1) — rapport de clôture

Statut : **clôturé — validation finale du propriétaire le 14/12/2026, avec les réserves D10 documentées (§ 5).** Commit local uniquement ; aucun push, merge, PR ni déploiement. LOT 5 non commencé.
Branche locale `feat/dl-theme-04-home` (worktree `DigitalLab-theme-04`), partie de `1c14540` (LOT 3).
Le Light reste désactivé sur le site public (`lightModeReleased=false`). Les contrôles Light portent sur un build de prévisualisation local (`VITE_LIGHT_PREVIEW=true`), jamais publié.

## 1. Décisions appliquées

| Sujet | Décision du propriétaire | Mise en œuvre |
|---|---|---|
| Hero Glass Cubes | Strictement identique au Dark (14/12) | Aucune règle sur l'îlot ; K1 et L6 : styles et pixels identiques |
| Laboratoire IA | Maquettes produit gardées sombres (14/12) | Seuls textes, badges et surfaces environnants passent en Light |
| Fonds | Composition harmonieuse, pas d'alternance mécanique (14/12) ; validée à la revue intermédiaire | `--bg` partout ; trois respirations `--band` avec fondus de 96 px (Projets, Méthode, FAQ) ; cartes blanches, bord `--edge`, ombre `--sh` ; bord prismatique réservé au survol, à l'ouverture et au focus |
| Icônes des catégories de services | Correction de la revue intermédiaire (14/12) | Badge `--btn` #4B4FE8 au repos, au survol et à l'ouverture ; pictogramme blanc (5,86:1) ; sans halo ni verre ; dimensions inchangées (40 px en desktop, 36 px en mobile) ; les autres pastilles d'icônes gardent `--tag-bg` |
| Estimateur, contact | LOT 5 | Non traités, restent sombres |

## 2. Fichiers (critère D1)

| Fichier | Nature |
|---|---|
| `src/theme/light/home.css` | nouveau — couche Light de la homepage. Tout est préfixé `:root[data-theme="light"] main.home-page`. Jetons uniquement, aucun `!important`, aucun flou. G2 est remplacé par spécificité |
| `src/theme/theme.js` | + `import "./light/home.css"` (1 ligne) |
| `scripts/check-theme-light-home.mjs` | nouveau — contrôles K1 à K12 |
| `package.json` | + script `check:theme:light:home` (1 ligne) |
| `docs/LOT-DL-THEME-04.md` | ce rapport |

Aucun JSX, texte, média ni comportement n'est modifié. Aucune source Dark n'est modifiée (freeze vert).

## 3. Corrections faites pendant le LOT

1. **Textes et liens :** textes blancs ou lavande sur cartes blanches → `--ink`, `--text`, `--muted` ; kickers → `--accent` ; liens → `--link`.
2. **Verre et pastilles :** verre 120 → 0 ; pastilles, icônes et marqueurs en `--tag-bg` / `--accent`.
3. **G2 :** la lueur sombre au survol et au focus des cartes projet, ainsi que sur l'accordéon ouvert, est remplacée par l'état Prisme.
4. **Boutons des cartes projet :** « Voir le projet » et « Voir la vidéo » sont secondaires ; le CTA audit est le seul bouton principal.
5. **Réponse de la FAQ :** le fondu de 360 ms ignorait `prefers-reduced-motion`. En mouvement réduit, la réponse s'affiche désormais immédiatement.
6. **Focus de la FAQ et de l'accordéon :** l'anneau du résumé était rogné par `overflow: hidden`. Il est maintenant porté par la carte.
7. **Article :** il redevient une entrée de liste avec filet `--edge`, comme en Dark ; la première transposition en carte était une erreur.
8. **Vidéo AI Transformation :** l'ombre noire de 110 px est remplacée par `--sh-h`.
9. **Puces « À propos » :** passent en `--accent`, sans halo.
10. **Icônes des catégories de services :** passent en `--btn` (revue intermédiaire).
11. **Minification et S4 :** une liste de sélecteurs avec `:has()` était réécrite en `:is(...)` par le minifieur, ce qui faisait échouer S4. Elle est scindée en règles distinctes.

## 4. Contrôles de l'étape 2

Tous lancés séquentiellement, au premier plan, une passe chacun, avec la mémoire libre vérifiée avant chaque campagne (de 976 à 2 374 Mo). Aucun processus de test n'est resté actif après les contrôles.

### 4.1 Light (build de prévisualisation)

| Contrôle | Résultat |
|---|---|
| `check:theme:light:home` K1 à K12 + NET | **13/13** (3,18 min, 162 captures) — D5 à D8 |
| `check:theme:contrast` (inventaire, une fois) | LOT 4 : **832 confirmés et 72 hors liste → 0 et 0** (8 indéterminés → 0). LOTs 5 et 6 : 1 011 éléments identiques, 0 nouveau, 0 disparu — D9 |
| `check:theme:light:base` | **12/12**, dont L6 (Hero) — D10 |
| `check:theme:light:chrome --step2` | **7/7** — D10 |

### 4.2 Non-régression Dark (build normal, drapeau désactivé)

| Contrôle | Résultat |
|---|---|
| `check:theme:freeze` | **OK** — D2 |
| `check:theme:core` | **32/32**, dont S4 — D4 |
| `check:theme:dark`, 4 groupes consolidés | **89/89 cellules, 276/276 sections identiques, 0 régression**, ED-01 inchangée, aucune nouvelle exception. **KU-01** apparaît en avertissement sur `/services/gestion-reseaux-sociaux/` @1440 (marge de 106 px, instable connue, à réévaluer au LOT 6), ce que le critère autorise — D3 |
| `check-hero-ui` | Vert (1er essai) — D5 |
| `check:hero:sound` | Vert (1er essai) — D5 |
| `check:ai-lab:ui` | Vert (12 scénarios) |
| `check:home-glow:ui` | Rouge, **identique au registre PE-02** (« articles card missing ») |
| `check-home-glow-isolation` | **Non terminé** (variante PE-03, § 5) — jamais marqué PASS |
| `check-carousel-ui` | Rouge depuis le worktree (variante PE-06, § 5) |
| `check-video-ui` | Rouge, **identique au registre PE-05** (délai dépassé sur la vidéo Transformation IA) ; les passes desktop et mobile du `dist` sont vertes |
| `npm test` | **121/121** |
| `check:release` | Vert |

Passe Dark : groupes rééquilibrés par rapport au LOT 3. `/politique-de-confidentialite/` passe du groupe 1 (9,79 min au LOT 3, trop près de la limite de 10 min d'une commande au premier plan) au groupe 3. La couverture est vérifiée par le script de consolidation, dont la logique est inchangée. Durées : 6,27 / 5,77 / 5,47 / 4,36 min, soit 21,87 min au total.

## 5. Réserves D10 — variantes enregistrées au registre (arbitrage du 14/12/2026)

1. **`check-home-glow-isolation` (PE-03).** Le registre décrit un échec stable à l'étape « effets ». Ici, aucun essai n'atteint cette étape :
   - **1er essai :** 16 routes vertes à 1440, puis le navigateur plante (« Page crashed ») pendant une nouvelle tentative sur `/services/gestion-reseaux-sociaux/`, la route de KU-01.
   - **2e essai, seul :** la route passe (0 différence), la passe à 390 px commence, puis la limite de 9 min est atteinte.
   - **Différences relevées :** aucune sur l'ensemble des cellules comparées.
   - **Conclusion :** le contrôle complet dépasse la fenêtre d'une commande au premier plan. Ce qu'il vérifie au rendu est couvert par la passe Dark consolidée (89/89).
   - **Arbitrage :** variante de PE-03 acceptée. Statut **non terminé**, jamais PASS ; résultats partiels conservés (`suite/check-home-glow-isolation.log`, `-2.log`). Campagne non relancée.
2. **`check-carousel-ui` (PE-06).** Le message « No 3750 ms carousel interval » figure déjà au registre : il était survenu une fois au LOT 1 (marge de 30 ms fragile). La nouvelle observation est sa **reproductibilité selon le répertoire d'exécution** (le registre fait foi).
   - Lancé depuis le worktree, l'échec est reproductible (2 fois sur 2).
   - Le même script, avec le **même `dist`** servi depuis un dossier neutre, passe ses 6 cellules `dist` (2 fois sur 2), tout comme le build de référence Dark et celui du LOT 3. Ses cellules Cloudflare échouent faute de dossiers `cloudflare-*.local`.
   - **Conclusion :** l'échec dépend du répertoire d'exécution, pas du build ; le LOT 4 ne change aucun JavaScript du carrousel.
   - **Arbitrage :** variante de PE-06 acceptée. Preuves comparatives conservées (`suite/check-carousel-ui*.log`, `suite/PE-06-preuves.md`). **Correction à prévoir dans le LOT des scripts** (le script sert `outDir` relatif au répertoire courant). Campagne non relancée.

## 6. Critères d'acceptation

| # | Résultat |
|---|---|
| D1 | Conforme — diff limité aux fichiers du § 4 du cahier ; aucun JSX ; couleurs issues des jetons (les seules valeurs littérales sont dans les commentaires) |
| D2 | Conforme — freeze vert |
| D3 | Conforme — 0 régression, ED-01 inchangée, KU-01 en avertissement seulement |
| D4 | Conforme — 32/32 |
| D5 | Conforme — K1, L6, `check-hero-ui`, `check:hero:sound` verts |
| D6 à D8 | Conformes — K2 à K11 verts |
| D9 | Conforme — 0 défaut et 0 hors liste pour le LOT 4 ; LOTs 5 et 6 sans nouvel écart |
| D10 | **Conforme avec réserves.** `light:base` et `light:chrome --step2` verts. Suite § 7.1 : PE-02 et PE-05 identiques au registre ; PE-03 (non terminé) et PE-06 (dépendant du répertoire) enregistrés comme variantes acceptées (§ 5) |
| D11 | Conforme — 0 requête hors local ; checkout principal intact (HEAD `5b710a1`, 41 changements, empreinte `b31b6ef687c43363`) ; lock inchangé (`4791b248afa85dff`) ; aucun commit |
| D12 | Conforme — revue intermédiaire validée le 14/12/2026 ; planche finale remise et clôture validée avant le commit |

## 7. Livrables

Tous dans `theme-review.local/` :
- **Planche finale :** `light-home/revue/fr.html` et `en.html`. Chaque section y figure en Light et en Dark, à 1440 et 390 px, avec les états.
- **Comparatif des icônes :** `light-home/revue/icones-services.html`, avec les mesures dans `light-home/icones-services/mesures.json`.
- **Rapports :**
  - `light-home/report.md` (K1 à K12) ;
  - `contrast-inventory/report.md` ;
  - `light-base/report.md` ;
  - `light-chrome/` ;
  - `core/report.md` ;
  - `dark-consolide/report-consolide.md`, avec les rapports des 4 groupes ;
  - journaux dans `suite/`.

**Après la validation finale :**
- commit local sur `feat/dl-theme-04-home` ;
- copie des références dans `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/references-lot-04/`.

## 8. Registre des problèmes préexistants — état après le LOT 4

| # | Contrôle | État au LOT 4 |
|---|---|---|
| PE-02 | `check-home-glow-ui` | Inchangé : « articles card missing », rouge stable |
| PE-03 | `check-home-glow-isolation` | **Variante ajoutée** : crash du navigateur sur `/services/gestion-reseaux-sociaux/` (1er essai), puis limite de 9 min atteinte (2e essai) ; aucune différence sur les cellules comparées ; **non terminé** |
| PE-04 | `check:hero:sound` | Non manifesté (vert au 1er essai) |
| PE-05 | `check-video-ui` | Inchangé : délai dépassé sur la vidéo Transformation IA |
| PE-06 | `check-carousel-ui` | **Variante ajoutée** : « No 3750 ms carousel interval » depuis le worktree ; même `dist` vert depuis un dossier neutre ; correction prévue dans le LOT des scripts |
| PE-07 | `check-header-ui` | Non lancé au LOT 4 (hors § 7.1) |
| PE-08 | Lien audit en Dark | Inchangé |
