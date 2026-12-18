# LOT DL-THEME-00-HARNESS — rapport final, 13/12/2026

**Statut : TERMINÉ, avec une exception connue documentée (KU-01, avertissement).** Clôture validée par la propriétaire le 13/12/2026.
- Aucun commit, push, merge ni déploiement.
- Le LOT 1 n'est pas commencé.

**Cahier :** `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/LOT-DL-THEME-00-HARNESS.md` (v1.0).

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | `origin/main` = `a4159df327701123b9b1fcdebbd9a2987aca008a` |
| Worktree | `C:\Users\Lenovo\Projets\DigitalLab-theme-00`, branche `test/dl-theme-00-harness`, sans commit |
| Dépendances | Jonction vers `DigitalLab-visual-refresh-01/node_modules`, **sans installation**. Lock identique octet pour octet. Les 197 paquets installés ont la même version et la même intégrité que le lock ; les 31 absents sont tous `optional` (autres plateformes) |
| Outils | Node 24.14.1 ; Playwright 1.62.1 ; Chromium 151.0.7922.34 |
| Build de référence | `C:\Users\Lenovo\Projets\DigitalLab-theme-00-reference\dist`, hors du worktree |
| Harnais | **v1.0.2** (§ 5) |

## 2. Fichiers

| Fichier | État |
|---|---|
| `scripts/theme-harness.mjs` | créé |
| `scripts/check-theme-dark-freeze.mjs` | créé |
| `scripts/check-theme-dark-isolation.mjs` | créé |
| `scripts/theme-dark-allowlist.json` | créé : `entries` vide ; `knownUnstable` = KU-01 |
| `docs/LOT-DL-THEME-00.md` | créé (ce rapport) |
| `package.json` | modifié : 3 scripts ajoutés (`check:theme:freeze`, `check:theme:dark`, `check:theme:dark:noise`) |

Aucun autre fichier du dépôt n'est touché. Les artefacts restent dans `theme-review.local/`, ignoré par git.

## 3. Critères d'acceptation

| # | Critère | Résultat | Preuve |
|---|---|---|---|
| C1 | Diff limité au périmètre | **PASS** | `M package.json` (4 insertions, 1 suppression : la virgule) et les 5 fichiers créés |
| C2 | Aucun fichier interdit touché | **PASS** | `check:theme:freeze` vert |
| C3 | `dist` identique à la référence | **PASS** | 143 fichiers en SHA-256 : seul `sitemap.xml` diffère, et uniquement par ses dates `lastmod` de build |
| C4 | Le contrôle de gel détecte une modification | **PASS** | Copie jetable : `App.css` modifié et CSS non suivi ajouté, tous deux détectés (code 1) |
| C5 | Déterminisme | **AVERTISSEMENT (KU-01)** | Passe finale complète : 0 bruit de pixels (276 sections sur 276), 0 écart de `<head>`, de texte ou de clavier. Une seule instabilité de styles, KU-01 (§ 4) : signalée en avertissement, **pas comptée comme PASS** |
| C6 | Référence contre branche : 0 différence | **PASS** | Passe finale, 89 cellules : 0 régression ; 276 sections sur 276 identiques au pixel |
| C7 | Les 7 mutations sont détectées | **PASS (7 sur 7)** | § 3.1 |
| C8 | Suite existante inchangée par le LOT | **PASS** | Le LOT ne modifie ni `src/` ni les scripts existants ; build identique (C3) |
| C9 | Aucune requête hors local | **PASS** | 0 requête externe, 0 écriture réseau |
| C10 | Durée ≤ 45 min | **PASS** | Passe complète : 23,0 min |
| C11 | Checkout principal intact | **PASS** | `git status --short` : 41 lignes, SHA-256 `b31b6ef6…` identique avant et après ; `HEAD` `5b710a1` inchangé |
| C12 | Aucun push, merge, PR ni déploiement | **PASS** | `origin/main` toujours `a4159df` |

**Synthèse :** 11 PASS, 1 AVERTISSEMENT (C5, KU-01), 0 FAIL, 0 BLOCKED.

### 3.1 Mutations du critère C7

Copie jetable hors dépôt, jamais commitée.

| # | Mutation | Détectée par |
|---|---|---|
| 1 | Fond Dark de `.premium-card` | `/audit-site-web/` à 1440 et 390 px. Sur `/`, une règle plus spécifique couvre la valeur : aucun rendu modifié, aucun signalement, ce qui est correct |
| 2 | `padding-top` de `.blog-entry` + 1 px | `/blog/` et `/` : empreinte et hauteur de section |
| 3 | `<meta name="theme-color">` ajouté | Empreinte du document, sur toutes les cellules complètes |
| 4 | Couleur de survol de `.btn-primary` | État `btn-primary:hover`, à 1440 et 390 px |
| 5 | `tabIndex` ajouté dans le Hero | Parcours clavier : 67 et 78 arrêts décalés |
| 6 | Fond du footer sous 420 px seulement | Cellules à 390 px uniquement |
| 7 | Couleur des liens du menu mobile ouvert | Menu ouvert à 390, 768 et 1180 px |

## 4. Exception connue KU-01 (avertissement)

| Élément | Valeur |
|---|---|
| Portée exacte | `/services/gestion-reseaux-sociaux/`, **1440 px**, partie `fp` (styles au repos), section `sm-section`, élément `case-shell`, propriétés **`margin-left`** et **`margin-right`**, valeurs **`0px`** ou **`106px`** uniquement |
| Observé | Valeur `0px` au lieu de `106px`, toujours au premier des trois rendus : 2 passes complètes sur 2, 0 sur 2 passes ciblées. Captures identiques au pixel |
| Mécanisme | `.case-shell { width: min(1180px, 100%); margin: 0 auto; }` : la marge vaut 0 quand le parent mesure 1 180 px ou moins à l'instant du relevé, donc quand la mise en page de la section n'est pas terminée |
| Traitement | Déclaré dans `scripts/theme-dark-allowlist.json` → `knownUnstable`. Un relevé correspondant produit un **avertissement**, le statut « AVERTISSEMENT (instable connue uniquement) » et le **code de sortie 4**, jamais 0. **Toute autre différence reste signalée**, y compris sur ce même élément pour une autre largeur, une autre propriété ou une autre valeur |
| Vérification | Test unitaire : 10 cas sur 10. Le cas réel est reconnu ; autre largeur, autre route, autre propriété, autre élément, autre section, valeur non observée et autre état ne sont pas couverts. Passe ciblée de bout en bout sur la page : 1,7 min, statut PASS, KU-01 non survenue |
| Réévaluation | **Au LOT DL-THEME-06**, qui traitera la page Social Media : rechercher la cause et retirer l'exception si elle disparaît |

## 5. Versions du harnais

| Version | Changement |
|---|---|
| 1.0 | Version initiale du cahier |
| 1.0.1 | Captures de sections : le header collant et la barre `.scroll-progress` sont masqués (`visibility: hidden`, mise en page inchangée) pendant la capture. Ils produisaient du bruit sur 8 sections à 390 px, dont 2 faux positifs |
| 1.0.2 | Liste `knownUnstable` (KU-01) en avertissement, avec le code 4 et un statut explicite. Une panne du navigateur ou du réseau local (par ex. `ERR_NO_BUFFER_SPACE`, observée une fois) sort désormais en **erreur d'environnement**, avec le code 3, et non en régression |

**Codes de sortie de `check:theme:dark` :**
- 0 : PASS ;
- 1 : régression ;
- 2 : instabilité non répertoriée ;
- 3 : erreur d'environnement ;
- 4 : avertissement (instable connue uniquement).

## 6. Référence Dark permanente

Dossier : `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/reference-dark-a4159df/` (140 Mo).

- **Captures :** les 276 captures ont été produites par le harnais **v1.0.1**. Elles datent de 01:50 à 02:04 le 13/12, soit **après** la dernière modification de la fonction de capture (01:35) et pendant la passe finale. Les fichiers v1.0 avaient été supprimés auparavant.
- **v1.0.2 :** elle ne change que la classification des résultats, pas les mesures ni les captures. La référence reste valable telle quelle.
- **Contenu :**
  - `parametres.json` : SHA, versions, vues, CSS de gel, horloge, graine, masque, règle de pixels, propriétés ;
  - `mesures/` : 89 cellules ;
  - `captures/` : 276 sections ;
  - `rapport-reference.md` ;
  - `LISEZMOI.md` : signale KU-01 ; la valeur stockée pour cette cellule est `0px`.

## 7. Problèmes préexistants (hors LOT 0)

Ils sont tenus dans un registre séparé, **inchangé** : `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/REGISTRE-ECHECS-PREEXISTANTS.md`, entrées PE-01 à PE-06.
- **Lint du projet :** 13 erreurs dans le code existant.
- **Deux scripts G2 obsolètes :** depuis la PR #30, la section Articles rend `.blog-entry`.
- **Trois contrôles non concluants :** son du Hero, vidéo, carrousel.

La correction des scripts G2 relève d'un **LOT distinct**.

## 8. Avant le LOT 1

- Aucun blocage.
- Le LOT 1 n'est pas commencé et attend son autorisation.
