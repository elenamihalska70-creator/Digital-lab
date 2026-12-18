# DL-THEME-06-PAGES — partie 2, prête pour revue visuelle

> Mise à jour du 15 décembre 2026 : revue visuelle acceptée. Résultats des contrôles finaux, réserves et arbitrages de clôture du 18/12/2026 dans [LOT-DL-THEME-06-FINAL.md](LOT-DL-THEME-06-FINAL.md). Le présent document conserve l'état de la revue intermédiaire.

14 décembre 2026. **Arrêt pour validation visuelle. Ce document ne clôture pas le LOT 6.**

## Périmètre et état Git

Worktree : `DigitalLab-theme-06`. Branche : `feat/dl-theme-06-pages`. HEAD inchangé : `9d1bb266753de1bb3f6796f0a5728685df03c28e`.

À la reprise, `package.json` et `src/theme/theme.js` étaient modifiés (commande de contrôle et quatre imports). Les fichiers non suivis déjà présents étaient `scripts/check-theme-light-pages.mjs` et les quatre feuilles `src/theme/light/pages-{case,editorial,audit,social}.css`. Les builds, captures, journaux et rapports de Claude dans `theme-review.local` ont été conservés.

Corrections de cette reprise : `pages-audit.css` (héritage du média et bordures), `pages-social.css` (focus FAQ), script de contrôle du LOT 6 (mesure/captures). Aucun changement des fichiers de la partie 1 `pages-case.css` et `pages-editorial.css`.

## Build, sitemap et PE-07

Le plugin sitemap a sa propre option `outDir`, par défaut `dist`. Sa fonction `getResolvedPath()` utilise cette option ; il ne récupère pas `build.outDir` depuis la configuration Vite résolue. `vite.config.js` ne lui transmet un autre `outDir` qu'en mode Standby. Ainsi `vite build --outDir theme-review.local/dist-preview-resume` a compilé les ressources ailleurs mais tenté d'écrire le sitemap dans `dist/sitemap.xml`, absent lors de la première tentative. La commande avait échoué et n'a jamais été considérée comme réussie.

Solution : réutilisation de **`VITE_LIGHT_PREVIEW=true npm run build`**, sortie normale `dist`, Vite puis prérendu, sans changement du plugin, de la configuration de production ni des dépendances. Les processus complets des journaux `build-preview-reprise-2.log`, `-3.log` et `-4.log` se sont terminés avec **code 0**, chacun avec 16 routes prérendues. Le dernier intègre les deux corrections CSS.

Les anciens builds de preuve n'ont pas été remplacés. Les serveurs des contrôles ciblés utilisent `configFile: false` via le harnais existant. Après les derniers diagnostics, `dist/sitemap.xml` contient toujours **16 éléments `<url>`**. Cela ne vaut pas exécution du build normal final du LOT, réservé à l'étape suivante. PE-07 reste documenté comme préexistant ; son mécanisme n'a pas été modifié.

## Écarts et résultats vérifiés

| Écart | Cause établie | Correction | Résultat ciblé |
|---|---|---|---|
| FAQ ouverte | L'échec persiste à 120 ms puis après 500 ms supplémentaires : la transition seule ne l'explique pas. Le focus générique est dessiné autour du `summary`, à l'intérieur de la carte, et forme une ligne dans la réponse. La règle du LOT 4 qui place le focus autour de la carte manquait ici. Le modèle de contraste conserve en outre le pire arrêt du dégradé prismatique de bordure. | Reprise de la règle Light du LOT 4 : aucun anneau sur le résumé ; anneau double autour de `.sm-faq-item:has(> summary:focus-visible)`. Mesure après 500 ms. | Focus et ouverture clavier conformes ; arbitrage sur les pixels **10,69:1**, à 1440 et 390 px, seuil 4,5:1. Le modèle conservateur reste à 2,96, correctement arbitré. Aucune recoloration du texte. |
| Coches Audit | Le scanner P3 traitait le blanc comme résiduel, même sur son disque accent opaque. Valeurs navigateur : blanc `rgb(255,255,255)` sur indigo `rgb(61,69,201)`, trois coches aux deux largeurs. | Aucun CSS des coches changé. Le scanner ne les accepte que sur leur fond accent réellement mesuré et avec contraste ≥ 4,5:1. | **7,259:1** pour chaque coche aux deux largeurs. P3 passe. |
| Couleur vidéo Audit | Le média héritait du texte Light `#363A57` au lieu du blanc Dark. | `color: #fff` et `color-scheme: normal` sur la seule `.audit-video-media`, exception Dark commentée. | **0 différence de style calculé** sur le média. Affiche et bouton : **0 pixel différent**, sans masque vidéo, en comparant la surface réellement ajustée par `object-fit: contain`. |
| Décalage Audit | La base Light ajoute une bordure de 1 px à des cartes sans bordure en Dark. Desktop : +2 px sur la rangée de détails et +2 px sur le positionnement. Mobile : deux cartes empilées (+4 px) puis positionnement (+2 px). Le retrait des bordures dans une sonde navigateur rétablit exactement les hauteurs Dark. | Épaisseur de bordure nulle sur ces cartes ; filet intérieur de 1 px par ombre interne. Aucun ajustement de marge, padding ou hauteur. | Toutes les sections retrouvent les mêmes hauteurs. `main` : **3684 px dans les deux thèmes à 1440**, **4938 px dans les deux thèmes à 390** (arrondis du contrôle). P9 passe ; aucun débordement à 390/320 px. |

### Vidéo : distinguer média et cadre

Les bandes latérales extérieures à l'affiche sont transparentes : elles montrent donc le cadre clair en Light. Elles expliquent les 8122/996 pixels de différence lorsque toute la boîte du média est comparée. Le contrôle final ciblé calcule le rectangle de l'image réellement ajustée à partir de `naturalWidth/naturalHeight` et conserve le bouton de lecture dans ce rectangle. Il compare parallèlement les styles de toute la boîte. Aucun fond ajouté ni assombrissement artificiel, aucun changement de l'affiche, du fichier vidéo ou du lecteur. Les captures générales masquent les vidéos en gris ; les vues « exception » de l'Audit montrent l'affiche réelle, sans ce masque.

### Social Media : Hero et Reels

- **Hero** : styles identiques hors boutons du LOT 2, déjà exceptés dans le cahier. En masquant leur visibilité, y compris les ombres, la comparaison des pixels est nulle. Un retrait de 1 px au périmètre évite de capturer la rangée fractionnaire de la section suivante sur mobile. Les vues générales montrent les boutons normalement. Image originale et règles du Hero conservées.
- **Reels** : les différences de la boîte `.sm-reels-visual` provenaient de sa légende, passée au jeton Light `--muted`, et du fond autour des téléphones. Les téléphones et leurs médias ne diffèrent pas. P5 compare maintenant les trois `.sm-reel-phone` individuellement, sans traiter la légende de section comme un média Dark.
- Les découpes d'exception utilisaient les coordonnées du viewport comme coordonnées de page. Le contrôle emploie maintenant les coordonnées du document ; les coins transparents restent hors comparaison.
- L'arbitrage M3 du contrôle de partie 2 reçoit également la conversion des coordonnées viewport vers document. `scripts/theme-contrast.mjs` et `scripts/theme-harness.mjs` restent inchangés. Aucun assouplissement du seuil de contraste ou de différence de pixels.

## Contrôles et dernière anomalie du footer

Deux passes ciblées de partie 2 sont conservées dans `theme-review.local/reprise-part2/controle-1` et `controle-2`. La seconde dure **1,42 min**, produit **118 captures / 59 paires**, et réussit **P2 à P10, P12 et NET**. Elle compare 19 blocs d'exception, atteint 50 arrêts clavier à 1440 px, confirme l'identité des textes/liens/médias/attributs et n'observe aucune requête externe, aucune écriture réseau ni erreur de page.

**Le rapport brut de cette passe reste à 11/12 et code 1**, car P1 conserve un écart de **1 pixel** du logo du footer Audit à 1440 px ; les 556 enregistrements de styles du chrome sont identiques. Ce rapport historique n'a pas été réécrit en vert.

Le diagnostic complémentaire est réussi, **code 0** :

- footer de référence à `y=4033,015625`, courant à `y=4029,015625` ; cette différence de 4 px vient de la bordure Audit corrigée ;
- mêmes dimensions du footer (`1440 × 426,09375`) et du logo (`41 × 41`), **0 différence de style** ;
- les captures répétées sont identiques dans chaque build ;
- pixel résiduel sur le bord arrondi droit du logo, coordonnées du crop `(160,37)`, valeurs `[27,31,40]` contre `[54,58,67]` ;
- en plaçant temporairement les deux footers à **la même origine dans le document**, **0 pixel différent**, aussi bien sur la capture de l'élément que sur le découpage employé par P1.

Il s'agit donc d'un effet de rasterisation à deux origines différentes, et non d'une modification du footer. Le harnais P1 de partie 2 aligne désormais temporairement cette origine pour sa seule capture, puis retire le style de sonde. Les empreintes de style et les faits de mise en page sont mesurés auparavant. Aucune tolérance pixel ajoutée, aucun CSS du site modifié. **Seul ce point en échec a été revérifié ; aucune troisième passe complète des contrôles déjà réussis n'a été lancée.** Le résultat complémentaire est dans `footer-diagnostic-aligned-clip.json`.

## Préservation et ressources

Les empreintes avant/après et les diffs contre `9d1bb26` confirment l'absence de changement sur le CSS Dark, les composants du Hero Glass Cubes, les sources JSX, les médias et images, les deux feuilles de partie 1, le verrou des dépendances et la configuration Vite. La feuille Social n'a reçu que la correction de focus FAQ ; la feuille Audit, les corrections décrites plus haut. Cela prouve la préservation des sources ; la passe Dark complète n'a pas été relancée avant la revue visuelle.

Exécution séquentielle. Gardes mémoire à 700 Mo avant campagne ; les campagnes ont démarré à 745/825 Mo pour les diagnostics, 735/704 Mo pour les passes ciblées et 708/776 Mo pour les diagnostics footer. Des tentatives ont été arrêtées par la garde avant tout lancement de navigateur. Aucun processus utilisateur fermé. Aucun test final du LOT 6, inventaire global, nouvelle passe de partie 1 ou LOT 7 lancé.

## Livrables de revue

- Planche : `theme-review.local/reprise-part2/controle-2/planche-partie-2.html`.
- Captures : `theme-review.local/reprise-part2/controle-2/captures/` : FR seulement, Audit et Social, Dark/Light, 1440/390 px, tous les blocs, focus, survol, FAQ ouverte aux deux largeurs, médias préservés.
- Résultats bruts : `controle-2/report-part2.md` et `.json`, avec preuves détaillées de contraste et de hauteurs.
- Preuves complémentaires : `checkmark-contrast.json`, `footer-diagnostic.json`, `footer-diagnostic-aligned-clip.json`, captures footer avant/après alignement.
- Historique : `docs/LOT-DL-THEME-06-REPRISE.md`, premiers rapports de Claude et journaux précédents conservés.

**À valider maintenant : rendu visuel Light/Dark des deux pages.** Ensuite seulement : éventuelles corrections de revue et contrôles finaux du LOT 6, avec autorisation applicable. Aucun commit, push, merge, PR ni déploiement. Aucun contenu, fonctionnalité, dépendance ou secret modifié.
