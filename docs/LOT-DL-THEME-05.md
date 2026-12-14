# LOT DL-THEME-05 — Estimateur et Contact Light (Prisme P1) — rapport de clôture

Statut : **clôturé — validation finale de la propriétaire le 14/12/2026, avec les réserves documentées (§ 7).** Commit local uniquement ; aucun push, merge, PR ni déploiement. LOT 6 non commencé (cahier seul en préparation).
Revue visuelle de l'étape 1 validée le 14/12/2026, avec les trois arbitrages confirmés (§ 6).
Branche locale `feat/dl-theme-05-forms` (worktree `DigitalLab-theme-05`), partie de `aebf556` (LOT 4 et sa correction documentaire).
Le Light reste désactivé sur le site public (`lightModeReleased=false`). Les contrôles Light portent sur un build de prévisualisation local (`VITE_LIGHT_PREVIEW=true`), jamais publié.

## 1. Décisions appliquées (validation du cahier v1.0, 14/12/2026)

| Sujet | Décision du propriétaire | Mise en œuvre |
|---|---|---|
| Contact | Panneau blanc `--surface`, bord discret, filet prismatique en haut ; sans verre ni halo violet | Panneau `--surface`, bord `--edge`, ombre `--sh-h`, filet `--prism-edge` de 3 px en haut ; décors `::before` / `::after` éteints ; points cochés en cartes `--surface-2` avec pastille `--btn` ; badges `--tag-bg` / `--tag-ink` ; bloc marque et fondatrice en carte `--surface-2`, icônes `--accent`, réseaux en boutons ronds bord `--control` |
| Estimateur | Fond `--band`, cartes de questions blanches, résultat blanc à bord prismatique contrôlé ; hiérarchie claire | Zone de travail `--band` ; questions `--surface` + `--sh` ; choix : repos bord `--control`, survol bord `--accent`, choisi `--tag-bg` + bord `--accent` + coche en pastille `--accent` ; aucune lueur ni élévation ; progression `--edge` / `--accent` ; résultat blanc, bord `--prism-edge` de 1 px, ombre `--sh-h`, montants `--ink` |
| États fonctionnels | `--danger` et `--success` dans `tokens.css`, Light uniquement | `--danger` #B4232F (6,52:1 sur `--surface`, 5,50:1 sur `--band`) ; `--success` #11734A (5,87:1 sur `--surface`, 5,68:1 sur `--surface-2`) ; toujours accompagnés d'un message texte |
| Social Media | Bloc estimateur et demande adapté dès le LOT 5 ; proximité des sections Dark acceptée jusqu'au LOT 6 | `.sm-request` sur `--band` ; les autres sections `sm-*` sont inchangées (F11) |

Garanties fonctionnelles : aucun changement de prix, montants, calculs, textes, logique de formulaire ni du parcours `mailto:` ; verrous tarifaires, fiscalité, conditions, consentement, mode veille et attributs d'accessibilité préservés. Aucun fichier JSX modifié ; aucune dimension, position ni comportement collant modifié.

## 2. Fichiers

| Fichier | Nature |
|---|---|
| `src/theme/light/forms.css` | nouveau — couche Light de l'estimateur, du diagnostic de réparation, de la fenêtre « détail et conditions », du panneau de devis, de la carte « Écrivez-moi directement », de la section Contact et du bloc `.sm-request`. Tout est préfixé `:root[data-theme="light"] main`. Jetons uniquement, aucun flou. Deux `!important`, qui répondent aux deux `!important` de couleur du Dark (`.repair-error`, `.estimator-note`). Une seule règle par sélecteur contenant `:has()` |
| `src/theme/light/tokens.css` | + `--danger`, `--success` (Light uniquement) |
| `src/theme/theme.js` | + `import "./light/forms.css"` (1 ligne) |
| `scripts/check-theme-light-forms.mjs` | nouveau — contrôles F1 à F12 et planche Dark / Light |
| `package.json` | + script `check:theme:light:forms` (1 ligne) |
| `docs/LOT-DL-THEME-05.md` | ce rapport |

## 3. Corrections faites pendant le LOT (étape 1 ; aucune correction de style à l'étape 2)

- **Anneau de focus des choix :** les états « survol » et « choisi » des choix, de plus forte spécificité, auraient effacé l'anneau double de la base. Des règles de focus dédiées le rétablissent, y compris sur un choix déjà sélectionné (anneau + bord intérieur `--accent`).
- **Notes de la fenêtre « détail et conditions » :** le Dark impose `.estimator-note { color: #bfb2ef !important }` (1,94:1 sur blanc). Une règle Light `--muted` en `!important` y répond (6,76:1 sur la fenêtre blanche).
- **Script F1–F12, trois corrections de mesure (sans changement de style) :**
  - le parcours au clavier comptait les choix par libellé, et les libellés répétés (« Aucun », « +4 ») étaient confondus : chaque choix est désormais repéré individuellement ;
  - la première case non cochée pouvait être masquée : le parcours prend la première case visible ;
  - le mouvement réduit du site laisse une transition de 0,01 ms : elle est tenue pour nulle.
- **Comparaison au build du LOT 4 :** à 390 px, la section Articles différait de 11 233 pixels alors que ses styles calculés sont strictement identiques (vérification complète de toutes les propriétés : seules les deux nouvelles variables héritées diffèrent). Seul le mode de lissage des lettres avait changé, couleur sous-pixel dans un build, gris dans l'autre. Avec un lissage gris imposé aux deux builds, l'écart tombe à 0 pixel en FR comme en EN. Le contrôle lance donc Chromium avec `--disable-lcd-text`, et la comparaison des pixels reste stricte. Preuves au § 5.

## 4. Contrôles

Tous les contrôles ont été exécutés séquentiellement, en premier plan, avec une vérification de la mémoire libre avant chaque campagne (seuil de 700 Mo). Aucun processus ne restait ouvert entre deux contrôles.

### 4.1 Light — `check:theme:light:forms` (build de prévisualisation local) : 13/13, 7,06 min

Le contrôle a tourné à la fin de l'étape 1 ; ni le CSS ni le script n'ont changé depuis.

| # | Contrôle | Résultat |
|---|---|---|
| F1 | Hero identique Light / Dark (styles et pixels) ; en-tête, sections du LOT 4 et pied identiques au build du LOT 4 (styles et pixels), FR/EN × 1440/390 | PASS — 6 231 éléments et pseudo-éléments comparés |
| F2 | Contraste (mesure améliorée) : repos, survol, focus, choisi, erreur, désactivé, résultat, fenêtre, panneau de devis, copié | PASS — 0 confirmé, 0 indéterminé |
| F3 | Aucun fond Dark résiduel dans le périmètre, à chaque étape | PASS |
| F4 | 0 `backdrop-filter` actif (20 avant) | PASS |
| F5 | Au plus un principal indigo par résultat, panneau de devis, section Contact et bloc de demande ; `.btn` ≥ 44 px à 390 px | PASS — icônes sociales 40 × 40 px, voir § 6 |
| F6 | Clavier : chaque choix atteint avec Tab et anneau visible ; fenêtre : focus à l'ouverture et retour ; « Demander ce devis » focalise le panneau de devis | PASS — FR/EN/Social × 1440/390 |
| F7 | Choisi avec coche ; désactivé lisible ; erreur du diagnostic (`aria-invalid`, `aria-describedby`, `--danger`) ; copies annoncées (`aria-live`, `--success`) ; résultat blanc à bord prismatique | PASS |
| F8 | Texte rendu, montants, `href` (`mailto:`), `aria-*` et valeurs identiques Light / Dark à chacune des neuf étapes | PASS — 3 routes au repos et 8 étapes × 6 cellules |
| F9 | Hauteurs ± 2 px du Dark, indicateur collant identique, aucun débordement à 390 et 320 px | PASS |
| F10 | Mouvement réduit : aucune transformation ni transition au survol ou au choix | PASS |
| F11 | Page Social Media hors périmètre identique au build du LOT 4 (styles et pixels) | PASS |
| F12 | Captures : périmètre au repos et à chaque état, Light et Dark, FR/EN/Social, 1440/390 | 132 captures, planche validée |
| NET | Aucune requête externe ni écriture, aucune erreur de page | PASS |

Les neuf étapes, parcourues au clavier dans les deux thèmes :
1. repos ;
2. survol ;
3. case cochée ;
4. diagnostic de réparation avec une URL invalide (erreur et demande désactivée) ;
5. correction, puis résultat ;
6. fenêtre « détail et conditions » ouverte puis fermée avec Échap ;
7. « Demander ce devis » ;
8. « Copier » le récapitulatif ;
9. « Copier l'adresse ».

Aucun `mailto:` n'est activé par ce contrôle ; le parcours `mailto:` est couvert par les contrôles du § 4.2.

### 4.2 Fonctionnement et non-régression (build normal, drapeau désactivé)

| Contrôle | Résultat |
|---|---|
| `npm test` | **121/121** |
| `check:release` (dont `check:pricing`) | **OK** — source et moteur de prix approuvés, contrats fiscaux et `mailto:` préservés, forfaits V4 conformes ; mention fiscale FRANCHISE |
| `check:pricing:ui` (enchaîne prix, réparation, forfaits, consentement) | **PASS** pour chacun des quatre :<br>– prix : FR/EN bureau et mobile, CTA, récapitulatif, copie et repli, séparation des facturations ;<br>– réparation : FR/EN à 1440, 390 et 320 px, classement, e-mail, accessibilité, confidentialité ;<br>– forfaits : 12 forfaits, 12 e-mails `mailto:` complets et encodés, collant, 0 écriture ;<br>– consentement : 0 GA4 sans choix, Clarity désactivé, jetons jamais envoyés |
| `check-sticky-ui` | **PASS** — 288 combinaisons catégorie / état |
| `check-sticky-real-ui` | **PASS** — 126 mesures de défilement réel |
| `check:audit-funnel:ui` | **PASS** |
| `check:services:ui` | **OK** |
| `check-hero-ui` | **PASS** — FR/EN, contenu, lecture différée, boucle, pause, 5 largeurs, mouvement réduit, économie de données |
| `check:hero:sound` | **PASS au second essai, lancé seul** (règle PE-04 du cahier). 1er essai : « too many mid-loop corrections » (3 corrections en milieu de boucle). Voir § 7 |
| `check:theme:dark`, quatre groupes consolidés (groupes du LOT 4) | **PASS** — 89/89 cellules, 276/276 sections identiques, 0 bruit, 0 régression, 0 instabilité non répertoriée ; ED-01 et listes d'exceptions identiques à la passe du LOT 2 ; KU-01 non manifesté (0 avertissement) ; 6,40 + 5,88 + 5,64 + 4,66 = 22,58 min |
| `check:theme:core` (référence `DigitalLab-theme-00-reference/dist`) | **PASS**, 32/32, en fin d'étape 1 ; aucune source n'a changé depuis. S4 : 219 règles Light écartées, aucune règle non portée |
| `check:theme:freeze` | **OK** (fin d'étape 1 et fin d'étape 2) |
| Sélecteurs `:is(:root[data-theme=light]…)` produits par le minifieur | 0 (builds normal et de prévisualisation) |
| `check:home-glow:ui`, `check-home-glow-isolation`, `check-carousel-ui`, `check-video-ui` | **Non relancés** (arbitrage du 14/12/2026) ; états du registre inchangés |

### 4.3 Inventaire de contraste — `check:theme:contrast` (une passe, 2,53 min) : 2/2

| Propriétaire | Avant (inventaire du LOT 4) | Après | Objectif du cahier |
|---|---|---|---|
| LOT 4 | 0 défaut | 0 défaut | 0 |
| **LOT 5** | 9 confirmés, 47 hors liste | **0 confirmé, 0 indéterminé, 0 hors liste** (18 faux positifs levés) | 0 et 0 |
| LOT 6 | 128 défauts (126 confirmés, 2 hors liste) | **126 défauts (124 confirmés, 2 hors liste) ; 0 nouvel écart** | inchangé, aucun nouvel écart |

Les deux défauts du LOT 6 qui disparaissent sont les liens « Faire l'audit gratuit » et « découvrir la création de site web » du bloc `.sm-request` à 390 px, désormais traités par ce LOT.

### 4.4 Réserve « icônes sociales sans chevauchement » (arbitrage de la revue)

Section Contact, FR et EN, Light et Dark, à 390 et 320 px (8 cellules) :
- quatre icônes de 40 × 40 px, espacées de 12 px ;
- aucune intersection entre icônes ni avec un autre élément de la carte ;
- aucun débordement de la carte ;
- au centre de chaque icône, l'élément touché est bien l'icône.

**OK.** Données : `theme-review.local/suite/icones-sociales.json`.

## 5. Réglage du lissage typographique (`--disable-lcd-text`) — preuves conservées

Détail : `theme-review.local/lissage/PREUVES-LISSAGE.md`, avec le script, les données JSON et les captures.

- **Ce qui est neutralisé :** sur 60 sections hors périmètre, en lissage par défaut, seule la section Articles à 390 px diffère (FR 11 233 px, EN 12 462 px). Ses 13 éléments ont des styles calculés identiques, à l'exception de `--danger` et `--success`, variables héritées et non utilisées. En gris imposé : 0 section sur 60.
- **Ce qui n'est pas masqué :** des changements réels injectés sont détectés de la même façon dans les deux modes.
  - Couleur du titre vers `--accent` : 3 648 px.
  - Filet vers `--control` : 354 px.
  - Lien décalé de 1 px : 431 px.
  - Les changements subtils, sous le seuil de 24 par canal de la règle de pixels du harnais (lissage par défaut ou gris), donnent 0 px. F1 les détecte par la comparaison exacte des styles calculés (8 et 1 écarts).
- **Portée :** le réglage vaut uniquement pour `check-theme-light-forms.mjs`. Le harnais commun et la passe Dark sont inchangés.

## 6. Arbitrages de la revue intermédiaire (confirmés le 14/12/2026)

1. **Jonction Light / Dark sur la page Social Media :** acceptée jusqu'au LOT 6.
2. **Icônes sociales :** conservées à 40 × 40 px. Aucun chevauchement (§ 4.4).
3. **« Demander ce devis » désactivé :** gris sur `--band` (texte `--muted`, 5,70:1), accepté.

## 7. Réserves — arbitrages de clôture (14/12/2026)

| # | Sujet | Constat | Arbitrage et suite |
|---|---|---|---|
| R1 | PE-04, `check:hero:sound` | 1er essai en échec, symptôme différent du registre : « too many mid-loop corrections » ({wrap:10, mid:3, fine:10}) au lieu de « max drift ». 2e essai, lancé seul, vert. Le Hero n'est pas touché par ce LOT : F1 donne des styles et pixels identiques, et `check-hero-ui` est vert | **Variante enregistrée au registre.** Le premier échec (`check-hero-sound.log`) et le second essai PASS (`check-hero-sound-2.log`) sont conservés |
| R2 | PE-07, réécriture de `dist/sitemap.xml` | Reproduit : après les contrôles qui démarrent le serveur Vite avec la configuration du projet, le sitemap passe de 16 à 31 URL. Build normal reconstruit à la fin, gel revérifié | **Accepté comme préexistant.** Build normal final vérifié : **16 URL** (16 `<url>`). Le mécanisme de génération n'est pas modifié |
| R3 | Git Bash, passe Dark | Premiers lancements des groupes 1 et 2 invalides : la conversion de chemins de Git Bash a transformé `THEME_ONLY`.<br>– Groupe 1 : `/` est devenu `C:/Program Files/Git/`, soit 10 cellules en 1,88 min au lieu de 19.<br>– Groupe 2 : `/en/` est devenu `C:/Program Files/Git/en/`, soit 12 cellules en 1,66 min au lieu de 19.<br>Les deux lancements ont été écartés et conservés dans `invalides-conversion-chemin/`.<br>Groupes corrigés (`MSYS_NO_PATHCONV=1`) : 19 cellules en 6,40 min et 19 en 5,88 min, PASS ; routes conformes au plan. Groupes 3 et 4 : valides au premier lancement | **Documenté.** Correction ciblée du lanceur préparée pour les LOT suivants (`run-groupe-v2.sh`), harnais inchangé :<br>– `MSYS_NO_PATHCONV=1` exporté ;<br>– après chaque groupe, les routes enregistrées par le harnais doivent égaler le plan, sinon le groupe est mis de côté comme invalide (code de sortie 2).<br>Testée sans campagne : la conversion est reproduite puis neutralisée, et le garde-fou accepte le groupe 1 valide et rejette le groupe 1 invalide (`test-lanceur-v2.log`) |
| R4 | Contrôles préexistants écartés | `check:home-glow:ui` (PE-02), `check-home-glow-isolation` (variante PE-03), `check-carousel-ui` (variante PE-06), `check-video-ui` (PE-05) | **État conservé, aucune relance** |
| R5 | Lissage typographique | Réglage `--disable-lcd-text` propre au contrôle du LOT 5 | **Méthode acceptée pour le LOT 5**, avec les preuves conservées (§ 5) et la comparaison stricte des styles calculés |

## 8. Critères d'acceptation (cahier § 9)

| # | Critère | État |
|---|---|---|
| E1 | Diff limité au § 4 ; aucun JSX ; couleurs issues des jetons (exceptions commentées) | Oui : les six fichiers du § 2 ; deux `!important` commentés |
| E2 | `check:theme:freeze` vert | Oui |
| E3 | Passe Dark en quatre groupes : 0 régression, ED-01 inchangée, KU-01 en avertissement seulement | Oui : 89/89, 276/276 ; KU-01 non manifesté |
| E4 | `check:theme:core` 32/32 | Oui |
| E5 | F1 vert | Oui |
| E6 | F2 à F5 verts | Oui |
| E7 | F6 et F7 verts | Oui |
| E8 | F8 vert : montants, textes, liens `mailto:` et attributs identiques au Dark | Oui |
| E9 | F9 à F11 verts | Oui |
| E10 | Tarifs, réparation, forfaits, consentement, collant, audit, services ; `npm test` et `check:release` | Oui |
| E11 | Inventaire : LOT 5 à 0 défaut et 0 hors liste ; LOT 6 sans nouvel écart | Oui (§ 4.3) |
| E12 | 0 requête hors local ; aucun envoi réel (`quote-request-smoke` non lancé) ; checkout principal intact ; aucun push, merge, PR ni déploiement ; commit seulement après validation | Oui : HEAD `5b710a1`, 41 changements, empreinte `b31b6ef687c43363` ; verrou inchangé ; aucun commit |
| E13 | Revue intermédiaire puis validation finale ; contrôles séquentiels, une passe chacun, mises au point documentées | Revue validée ; validation finale du 14/12/2026. Les passes supplémentaires sont documentées : 3 passes F1–F12 à l'étape 1 (§ 3), 2e essai PE-04 (R1), groupes Dark 1 et 2 invalides puis relancés (R3) |

## 9. Livrables

**Commit local** sur `feat/dl-theme-05-forms` : les six fichiers du § 2. SHA : voir `references-lot-05/LOT-DL-THEME-05.md` et le registre.

**Références** (copiées dans `DigitalLab-Design-Lab/audits/light-mode-2026-12-12/references-lot-05/`) :
- `light-forms/` : rapport F1–F12, planche Dark / Light, 132 captures ;
- `lissage/` : preuves du réglage typographique ;
- `suite/` : journaux des contrôles fonctionnels et Hero (dont les deux essais de `check:hero:sound`), icônes sociales ;
- `dark-consolide/` : 4 groupes, rapport consolidé, lancements invalides, lanceur v2 et son test ;
- `contraste/` : inventaire du LOT 5 ;
- `rapports/` : core.

**Preuves locales :** `theme-review.local/`, ignoré par git, reste en place dans le worktree.

Aucun push, merge, PR ni déploiement. LOT 6 non commencé.
