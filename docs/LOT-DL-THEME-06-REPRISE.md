# DL-THEME-06-PAGES — reprise du 14 décembre 2026

> Mise à jour après poursuite autorisée : diagnostic et corrections ciblées terminés, captures prêtes pour revue visuelle. Voir `docs/LOT-DL-THEME-06.md` pour les résultats actuels. Le texte ci-dessous conserve l'état du premier arrêt.

Statut lors du premier arrêt : reprise partielle ; partie 2 non validée. Arrêt avant les contrôles finaux.

## État initial vérifié

Worktree attendu, branche feat/dl-theme-06-pages, HEAD 9d1bb266753de1bb3f6796f0a5728685df03c28e.
Fichiers suivis modifiés avant reprise : package.json (commande de contrôle), src/theme/theme.js (quatre imports).
Fichiers non suivis déjà présents : scripts/check-theme-light-pages.mjs ; src/theme/light/pages-case.css ; pages-editorial.css ; pages-audit.css ; pages-social.css.
Les fichiers case/editorial appartiennent à la partie 1 et sont conservés sans modification.
Les preuves locales ignorées par Git sont présentes dans theme-review.local : builds preview et référence, rapports pages/isolation/part2, journaux et captures. Aucune preuve de Claude supprimée ou remplacée.
Cahier lu : DigitalLab-Design-Lab/audits/light-mode-2026-12-12/LOT-DL-THEME-06-PAGES.md.

## Écarts du rapport de Claude et analyse

1. FAQ Social : contraste 2,96 mesuré 120 ms après ouverture. Mesure transitoire suspectée, non confirmée par une nouvelle mesure ; aucune recoloration appliquée.
2. Coches Audit : blanc --btn-fg sur disque --accent (#3D45C9), prévu par pages-audit.css. Le scanner P3 signale tout texte clair hors bouton sans tenir compte de son fond accentué. Faux positif probable ; conserver les coches, vérifier le contraste réel.
3. Vidéo Audit : P5 établit un héritage blanc vers #363A57. Correction ajoutée uniquement dans pages-audit.css : couleur blanche et color-scheme normal sur .audit-video-media. Exception Dark littérale commentée. Rendu corrigé non encore vérifié.
4. Décalage Audit : +4 px desktop ; mobile +4 px dans audit-details-section, +6 px sur main. Hypothèse à vérifier : bord de 1 px ajouté par la base Light aux premium-card qui ne déclarent que border-color en Dark, avec cumul par rangée. Aucune compensation de hauteur ou de marge appliquée sans mesure.

P5 contient également des différences Hero Social et Reels : elles ne sont pas déclarées résolues. Le contrôle capture la vidéo sans masque dans exceptionShots, contrairement aux captures ordinaires ; la légende Reels utilise --sm-text-3 redéfini en Light. Distinguer visuel média, légende et instabilité de capture avant toute correction. Hero Social et image originale conservés.

## Ressources et tentative de vérification

Mémoire libre : 590, puis 684, puis 907 Mo ; après tentative de build : 626 Mo. Seuil du cahier : 700 Mo avant campagne. Aucune campagne navigateur lancée sous ce seuil.
Build local vers un nouveau dossier theme-review.local/dist-preview-resume : premier lancement bloqué spawn EPERM ; relance autorisée hors sandbox, compilation Vite effectuée, mais commande échouée ENOENT car le plugin sitemap écrit dans dist/sitemap.xml indépendamment de --outDir. Le dossier produit est partiel, pas une preuve de build réussi. Aucun fichier de configuration modifié pour contourner ce défaut.

## Captures et suite

Les 72 captures et la planche-partie-2.html de Claude restent disponibles, antérieures à la correction vidéo ; elles montrent les écarts du premier rapport. Aucune nouvelle capture validée produite.
Les routes Audit et Social sont françaises uniquement, confirmé par le cahier et App.jsx. Des captures EN de ces pages exigeraient de créer du contenu et des routes hors périmètre ; EN est non applicable ici. La homepage /en/ relève du contrôle d'isolation distinct.
Reprendre avec mémoire libre >= 700 Mo : diagnostic ciblé des dimensions, des états FAQ et des exceptions média ; correction minimale confirmée ; build preview dans un nouvel emplacement avec configuration de sortie cohérente ; captures comparatives 1440/390. Conserver les preuves initiales.
Arrêt obligatoire pour validation visuelle avant les contrôles finaux du LOT 6. Aucun contrôle final lancé, aucun commit/push/merge/PR/déploiement, aucune dépendance, secret, contenu ou fonctionnalité modifiés ; LOT 7 non commencé.
