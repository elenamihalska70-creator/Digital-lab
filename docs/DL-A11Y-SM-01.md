# DL-A11Y-SM-01 — lisibilité de la légende du Hero Social Media

18/12/2026. Suivi A11Y-SM-01 ouvert à la clôture du LOT DL-THEME-06 (réserve R4). Variante V10 validée par la propriétaire.

## Constat

La légende « Exemple illustratif — marques fictives. » du Hero de `/services/gestion-reseaux-sociaux/` (13 px, `#b5abd6`) était posée sur les reflets lumineux de la scène raster.

- **Contraste minimal par glyphe, à partir de 1101 px :** 1,84 à 4,0:1 selon la largeur, pour un seuil de 4,5:1. Le défaut est identique en Dark (production) et en Light.
- **Entre 1101 et environ 1180 px**, la légende recouvrait même le bas des téléphones.
- **À 390 px**, le fond est uni : 9,34:1, conforme.
- **Titre et dégradé :** conformes (min 19,93 et 10,27:1). Les signalements de l'inventaire du LOT 6 venaient de la méthode de mesure.

## Correction

Deux règles dans `src/App.css`, dans le bloc `@media(min-width:1101px)` existant du Hero Social :
- la légende est ancrée dans la bande unie `#0b0418` des 34 derniers pixels du Hero, sous l'image : `position: absolute; bottom: -64px` par rapport à `.case-shell`, soit le `padding-bottom` du Hero (72 px) moins 8 px ;
- elle reste centrée sous la figure (`width: 100cqw`, avec `container-type: inline-size` sur la figure) ;
- `padding-bottom: 31px` sur la figure remplace exactement la place qu'elle occupait.

Couleur, taille, graisse et texte d'origine. Image, titre, dégradé, boutons et comportement inchangés. `lightModeReleased` reste `false`.

**Dépendance :** l'ancrage suppose un `padding-bottom` de 72 px sur `.sm-hero` à partir de 1101 px. Toute modification de ce padding impose de revoir `bottom`.

## Exception au gel du CSS Dark

Exception **autorisée par la propriétaire le 18/12/2026**, limitée à ces deux règles.
- `check:theme:freeze` signalera `src/App.css` modifié.
- `check:theme:dark` signalera la section Hero de `/services/gestion-reseaux-sociaux/` à partir de 1101 px (environ 2 000 pixels, ceux de la légende).

Ces deux écarts sont attendus et ne doivent pas être lus comme des régressions.

## Vérifications ciblées (campagnes complètes non relancées)

- **Builds** normal Dark et prévisualisation Light : code 0, 16 routes, sitemap à 16 URL.
  - Par rapport au LOT 6 : 142/142 fichiers non CSS identiques (noms hachés et `lastmod` normalisés).
  - CSS : seule l'insertion des deux règles, rien de retiré.
- **Contraste par glyphe** (couleur calculée contre le fond réel sous le glyphe ; méthode calibrée sur fond uni) : **9,34:1** à 1101, 1140, 1440 et 2560 px en Dark, à 1140 et 1440 px en Light. Inchangé à 390 px.
- **Page Social**, avant/après, styles et boîtes de tous les éléments, pixels de toutes les sections :
  - seuls changent le `padding-bottom` de la figure (boîte inchangée) et la position de la légende ;
  - seule la section Hero diffère (1 915 à 2 014 pixels) ; les 11 autres sont identiques ;
  - aucun changement à 390 px.
- **Reste du site :** le composant n'existe que sur cette route ; HTML et JS identiques.

Preuves locales : `theme-review.local/lot7-a11y-sm-01/`, `a11y-sm-01-v2/`, `a11y-sm-01-v10/`. Copie dans le Design-Lab : `references-a11y-sm-01/`.
