# MMO Farm

Jeu solo de farm façon MMO coréen **en 3D** (Three.js + TypeScript, sans Phaser), caméra en orbite façon Flyff. Jeu web libre : pas de SDK Poki / CrazyGames. La première version, en 2D Phaser, a été remplacée (elle n'a jamais été commitée).

- `npm run dev:farm` (racine) → http://localhost:5185 ; config `farm` de `.claude/launch.json`.
- Typecheck : `npm run typecheck` (racine, inclut ce jeu).
- Dev : `window.__game` (instance de `Game`, `__game.step(1/60)` fait avancer d'une image à la main).

## Commandes du joueur

| Touche | Action |
| --- | --- |
| ZQSD / flèches | Se déplacer **par rapport à la caméra** (touches lues par caractère : ZQSD sur AZERTY) |
| Clic gauche au sol | Marcher jusque-là (maintenu : la destination suit le curseur) |
| Clic gauche sur un mob | Le cibler ; re-clic sur la cible = attaquer |
| Clic droit maintenu | Tourner la caméra autour du mage (gauche / droite et hauteur) ; ne cible plus |
| Molette | Rapprocher / éloigner la caméra |
| Espace | Attaquer la cible (ou la plus proche) |
| Tab | Cible suivante (la plus proche) |
| A | Téléportation vers le curseur (280 max, ne finit jamais dans un obstacle) : le mage disparaît, un éclair bleu, il réapparaît ; tout déplacement s'arrête |
| F | Nova arcanique autour de soi (15 % de chance d'étourdir chaque mob 1 s) |
| X | Sol givré sous le curseur : −60 % de vitesse + petits dégâts, 6 s |
| R | Assaut mental : sans projectile, lien violet depuis le bâton, onde psychique violette autour de la cible (rayon 85), mobs teintés de violet et aggro |
| Échap | Annuler la visée / la cible |
| H | Afficher / masquer l'aide |

Un clic sur une case de la barre d'action lance le sort ; pour A et X, il passe en visée (clic gauche dans le monde = lancer, clic droit = annuler). Un sort sur cible hors de portée fait marcher le mage jusqu'à la portée. Chaque sort impose une courte pause (0,25 s).

Unités : 1 unité 3D = 1 px de l'ancienne version 2D (carte 3520 × 2880) ; le plan (x, y) du jeu est le plan (x, z) en 3D.

## Structure

- `src/config.ts` : monde (taille, frontière prairie / forêt, camp, chemin), joueur, caméra (`CAMERA`), triches (`CHEATS`), couleurs.
- `src/data/` : sorts (`spells.ts`), mobs (`mobs.ts`), groupes d'apparition (`spawns.ts`), XP et stats par niveau (`progression.ts`).
- `src/game/World.ts` : logique du monde sans affichage : objets posés (`props`), village, étang, champ de blé, arbres, collisions en cercles.
- `src/game/Game.ts` : boucle, entrées (clavier, souris, caméra), ciblage (rayon de la caméra contre une sphère autour du mob, zone ×2), auto-attaque, sorts, dégâts, mort (retour au camp, −5 % de l'XP du niveau).
- `src/game/Mob.ts` : IA des Ébats (flâne, poursuit, rentre au-delà de 1950 en se soignant), réapparition, modèle 3D animé (battement d'ailes, étoiles d'étourdissement, teintes).
- `src/game/Player.ts` : stats, XP, régénération, modèle 3D animé (marche, téléportation, mort) et **silhouette bleue visible à travers le décor** (stencil).
- `src/render/Stage.ts` : rendu Three.js, lumières, ombres douces, caméra en orbite, sol peint, décor en `InstancedMesh`, feu de camp, **bâtiments qui deviennent transparents** quand ils cachent le mage.
- `src/render/models.ts` : modèles low-poly fabriqués par le code (décor, mage, Ébats).
- `src/render/Fx.ts` : particules, anneaux au sol, éclair, lien et onde psychiques, nova.
- `src/ui/Hud.ts` : interface HTML (cadres joueur / cible, barre d'action, XP, noms et barres de vie au-dessus des mobs, chiffres de dégâts, messages, aide).

## Zones et mobs

Les ennemis sont les **Ébats** (chauves-souris), en trois tailles. Leur niveau n'est pas affiché (il existe toujours en interne : stats, XP, couleur du nom).

- **Prairie de Verdelune** (ouest, camp de départ) : Petits Ébats (×1,1), niveaux 1-3, passifs.
- **Forêt de Sombrefeuille** (est) : Ébats (×1,35), niveaux 4-7, agressifs à 170 px, et un Capitaine Ébat par groupe.
- **Cœur de la forêt** (extrémité est du chemin) : 3 Capitaines Ébats (×1,75), niveaux 9-10.

## Assets provisoires

Tout est fabriqué par le code (rien à télécharger) : modèles 3D low-poly colorés (formes simples), sol peint en canvas. À remplacer par de vrais modèles / textures :

| Élément | Fichier | Ce que c'est |
| --- | --- | --- |
| Sol (`paintGround`) | `art/ground.ts` | Sol peint en morceaux de 2048 plaqués sur le sol 3D : herbe, forêt plus sombre, chemin et place pavée, étang, champ labouré, touffes, fleurs, cailloux |
| Eau de l'étang, herbe hors carte | `render/Stage.ts` | Nappe bleue brillante semi-transparente, grand plan vert |
| `tree_oak`, `tree_dark`, `tree_pine`, `bush`, `rock`, `rock_big`, `mushroom`, `stump` | `render/models.ts` | Arbres (icosaèdres, cônes), buissons, rochers, champignons, souche |
| `house_a`, `house_b`, `stall`, `well`, `lantern`, `banner`, `barrel`, `crate`, `hay`, `wheat`, `fence`, `sign`, `campfire` | `render/models.ts` | Village : maisons à toit bleu, étal, puits, lanternes, bannières, tonneaux, caisses, foin, blé, clôtures, panneau « Forêt → » (texture canvas), feu de camp (flammes et lumière dans `Stage.ts`) |
| Mage (`buildMage`) | `render/models.ts` | Mage chibi : chapeau violet à étoile, robe, cape rouge, bâton à cristal |
| Ébats (`buildBat`) | `render/models.ts` | Petit Ébat rose, Ébat rouge, Capitaine Ébat pourpre (cornes dorées, cache-œil) |
| Portrait | `art/characters.ts` | Tête du mage 2D (seul reste du dessin 2D) pour le cadre du joueur |
| Icônes `icon_*`, point lumineux | `art/textures.ts` | Icônes de la barre d'action, texture des particules |
| Effets | `render/Fx.ts` | Particules, anneaux, éclair de téléportation, lien / onde psychiques, nova, zone de givre, trait magique |
