# LOT DL-THEME-07-RELEASE — activation du Light Mode (étapes locales 0 à 6)

18/12/2026. Branche `feat/dl-theme-07-release`, partie de `f7f94c6` (A11Y-SM-01, au-dessus des LOT 0 à 6). Cahier : Design-Lab `audits/light-mode-2026-12-12/LOT-DL-THEME-07-RELEASE.md`.

**Statut : étapes locales terminées, tous les critères bloquants PASS. Non publié : aucun push, PR, merge, déploiement ni synchronisation Cloudflare. Prochaine étape soumise à autorisation : Preview Vercel.**

## Changements

| Fichier | Changement |
|---|---|
| `src/config/themeRelease.js` | `lightModeReleased = true` : Light par défaut, sélecteur publié. |
| `src/App.jsx` | Politique de confidentialité, section 3 : paragraphe `dl-theme`, texte validé par la propriétaire, affiché seulement quand le Light Mode est actif. Il disparaît donc avec un retour arrière. La date de la politique **n'est pas modifiée** : elle sera fixée au jour réel de publication. |
| `scripts/theme-contrast.mjs` | Mesure M3g lettre par lettre, pour les textes en dégradé ou posés sur une image. Le rendu du site n'est pas modifié. |
| `scripts/check-theme-contrast-inventory.mjs` | Fixtures M6 ; colonne M3g ; critère M5b accepté au pixel ou lettre par lettre ; `THEME_CONTRAST_OUT`. |
| `scripts/check-theme-release.mjs`, `package.json` | `check:theme:release` : contrôles L0 à L11 du mode publié, effectués par le vrai sélecteur. |

`check:theme:core` n'est pas modifié. Il prouve le mode désactivé, et sert donc de preuve du retour arrière.

## Résultats

| Contrôle | Résultat |
|---|---|
| Build normal publié | Code 0, 16 routes, sitemap à 16 URL, `data-theme="light"`, aucun crochet de prévisualisation. |
| Médias et fichiers statiques | 117/117 identiques au build public de `f7f94c6`. |
| Identité avec la prévisualisation validée (LOT 3 à 6) | CSS identique ; 16/16 pages prérendues identiques. Les validations Light des LOT 3 à 6 et l'état d'EX-06-01 sont reconduits. |
| `check:theme:release` (L0 à L11) | **13/13 PASS** : première visite Light sur 16 routes, sans flash ; choix conservé ; préférence système ignorée ; routes verrouillées en Dark ; `theme-color` ; stockage bloqué ; sans JavaScript ; mouvement réduit ; clavier et annonce ; réseau. |
| Dark choisi, comparé au build public de `f7f94c6` (16 routes, 1440 et 390 px) | Dark partout. Hors en-tête, toutes les sections identiques au pixel. L'en-tête diffère par le sélecteur ; la politique de confidentialité, par le paragraphe `dl-theme` (pied de page identique en style, décalé de 232 px). |
| EX-DARK-01 (A11Y-SM-01) | Déjà dans `f7f94c6`, inchangé (légende à 9,34:1 au M3g). |
| Contraste : calibrage M5 et M6 (build du LOT 2) | 5/5. Seuls 3 classements changent sur 2 911, les défauts de mesure connus du Hero Social. |
| Contraste : inventaire H13 + M6 | 3/3. 0 défaut, 70/70 levés. |
| Fonctions essentielles (étapes CI, sur les builds en Light) | `check:pricing:ui` (consentement compris), `check:audit-funnel:ui`, `check-portal-ui`, `check-cloudflare-ui`, `check-video-ui`, carrousel 18/18 : PASS. |
| `npm test`, `check:release`, `check:privacy-date` | 121/121, PASS, PASS. |

Le carrousel a d'abord échoué, faute des builds de secours locaux, comme l'occurrence connue de PE-06. Il passe une fois `cloudflare-TEST.local` et `cloudflare-FAILOVER.local` construits, comme le fait la CI.

**Non relancés :** campagnes historiques des LOT 0 à 6 (rendu Light identique à la prévisualisation validée) ; `check:theme:freeze` et `check:theme:dark`, qui signaleront par construction `App.css` (EX-DARK-01) et le sélecteur ; `check:theme:core`, à rejouer sur un build où le drapeau est à `false` lors du test du retour arrière.

## Réserves

- **R1.** La date de la politique (27/11/2026) doit passer au jour réel de publication, dans le même commit que la mise en production. `check-consent-ui` vérifie aussi cette date mot pour mot.
- **R2.** Le standby Cloudflare passera en Light à sa prochaine synchronisation : la faire seulement après stabilisation de la production.
- **R3.** Les animations décoratives continuent de tourner malgré la réduction du mouvement (Hero : fumée et rubans ; `ambientSurfaceBreath` sur les sections). C'est préexistant, déjà présent en production Dark, et inscrit au registre (PE-10). Non corrigé dans ce LOT.
- **R4.** Le texte du paragraphe `dl-theme` est présent dans le bundle JavaScript même quand le Light Mode est désactivé (environ 0,5 Ko), sans être affiché.

## Prochaines étapes (autorisation requise)

1. Push et PR unique vers `main` : Preview Vercel, CI.
2. Validation visuelle de la preview ; tests Safari iOS et Chrome Android (accès des testeurs à la preview protégée).
3. Test du retour arrière : preview avec `lightModeReleased = false`, et `check:theme:core`.
4. Date de la politique, merge (mise en production), contrôles P1 à P13, suivi pendant 24 h, puis synchronisation du standby.
