# MMO Farm

Jeu de farm façon MMO coréen **en 3D**, **jouable seul ou en groupe avec des amis** (jusqu'à 8, voir « Multijoueur »), (Three.js + TypeScript, sans Phaser), caméra en orbite façon Flyff, rendu **cel shading façon dessin animé** (aplats de lumière, contours sombres, ciel bleu avec soleil et nuages, eau stylisée, bloom). **Textes du jeu en anglais** (noms des mobs, sorts, zones, aide, messages). Jeu web libre : pas de SDK Poki / CrazyGames. La première version, en 2D Phaser, a été remplacée (elle n'a jamais été commitée).

- `npm run dev:farm` (racine) → http://localhost:5185 ; config `farm` de `.claude/launch.json`.
- Typecheck : `npm run typecheck` (racine, inclut ce jeu).
- Dev : `window.__game` (instance de `Game`, `__game.step(1/60)` fait avancer d'une image à la main).

## Commandes du joueur

| Touche | Action |
| --- | --- |
| ZQSD / flèches | Se déplacer **par rapport à la caméra** (touches lues par caractère : ZQSD sur AZERTY) |
| Clic gauche au sol | Marcher jusque-là (maintenu : la destination suit le curseur) |
| Clic gauche sur un mob | Le cibler ; re-clic sur la cible = attaquer |
| Clic droit maintenu | Tourner la caméra autour du mage (gauche / droite et hauteur), avec un mouvement lissé (`CAMERA.rotateSmooth`, zoom : `zoomSmooth`) ; ne cible plus |
| Molette | Rapprocher / éloigner la caméra (caméra basse : le regard se lève vers le ciel) |
| Espace | Sauter (~120 de haut, ~0,9 s ; on peut se déplacer et lancer des sorts en l'air) |
| E | Attaquer la cible (ou la plus proche) ; sorts A / F / X / R ci-dessous pour le **mage** (Blade : voir § Classes) |
| Tab | Cible suivante (la plus proche) |
| A | Téléportation vers le curseur (280 max, ne finit jamais dans un obstacle) : une rémanence bleue du mage reste au départ puis éclate en particules, un éclair bleu, une rémanence apparaît à l'arrivée et éclate quand le mage réapparaît ; tout déplacement s'arrête ; ensuite +30 % de vitesse de déplacement pendant 3 s, avec des paillettes lumineuses (`BLINK_HASTE` de `data/spells.ts`) |
| F | Nova arcanique autour de soi (15 % de chance d'étourdir chaque mob 2 s ; recharge 1 s) |
| X | Vortex arcanique (« Arcane Vortex », id `frost`) sous le curseur : tourbillon de magie violette, −60 % de vitesse + petits dégâts, 6 s |
| R | Assaut mental : dégâts instantanés ; lien violet depuis le bâton et gerbe de petits projectiles violets (`MIND_VOLLEY` de `Game.ts`) qui éclatent dans l'onde psychique autour de la cible (rayon 85), mobs teintés de violet et aggro |
| B | Barrière psychique (« Psychic Barrier », id `barrier`) : dôme violet rond posé à la position du mage pendant 6 s (rayon 47, recharge 10 s ; dôme violet haut et peu transparent à motif qui défile, coquille lumineuse et halo : `Fx.dome`, `Fx.domeGlow`) ; un mob qui le touche est repoussé (`BARRIER.knock`, `Mob.knock`) et blessé (×0,9, sans critique, au plus une fois toutes les 0,6 s), avec une petite explosion violette (`Fx.psyPop`) |
| C | Entrave (« Arcane Bind », id `root`) sur la cible (portée 330, recharge 8 s) : elle ne peut plus se déplacer pendant 3 s (`Mob.rootT` ; elle frappe encore si on reste à sa portée), petits dégâts ×0,4 ; nuage d'orage violet qui surgit au-dessus d'elle et la martèle d'éclairs violets pendant toute l'entrave|
| Échap | Annuler la visée / la cible |
| H | Afficher / masquer l'aide |
| K | Écran « Key bindings » (réglage des touches) |

**Touches réglables** (`src/game/bindings.ts`) : écran « Key bindings » (touche K ou bouton en bas de l'aide) : clic sur une action puis appui sur sa nouvelle touche (Échap annule) ; une touche déjà prise est **échangée** avec l'autre action ; « Reset to defaults » ; mémorisées dans le navigateur (`mmo-farm:keys`). Réglables : déplacement, saut, attaque, les 4 cases de sort (le sort dépend de la classe), cible suivante, aide, écran des touches ; les touches restent lues par caractère. Toujours actives et non assignables : les flèches (déplacement) et Échap. La barre d'action, les bulles des sorts et l'aide affichent les touches choisies. Le tableau ci-dessus donne les touches par défaut.

Un clic sur une case de la barre d'action lance le sort ; pour A et X, il passe en visée (clic gauche dans le monde = lancer, clic droit = annuler). Un sort sur cible hors de portée fait marcher le mage jusqu'à la portée. Chaque sort impose une courte pause (0,25 s).

Unités : 1 unité 3D = 1 px de l'ancienne version 2D (carte 3520 × 2880) ; le plan (x, y) du jeu est le plan (x, z) en 3D.

## Classes

**Buffs / debuffs** : icônes sous le portrait du joueur (temps restant, voile qui se remplit, clignote la dernière seconde ; cadre rouge pour un debuff) : `data/buffs.ts`, `Game.activeBuffs` (élan du Blink, tornade pour l'instant).

Deux classes (`data/classes.ts`) : barre d'action (attaque de base puis sorts), multiplicateurs de PV / mana / puissance de `playerStats`, cadence de l'auto-attaque. **Choix** : écran « Choose your class » au premier lancement (classe mémorisée, `mmo-farm:class`), puis bouton **« Menu »** en haut à droite (« Switch to … » : bascule directe vers l'autre classe ; « Choose class… », « Key bindings », « Help ») ou clic sur le portrait (écran de choix) pour changer (niveau et XP gardés, PV et mana au même pourcentage). Les touches sont par **case** de la barre (E = attaque, A / F / X / R = sorts 1 à 4, réglables) : le sort d'une case dépend de la classe. En groupe, chacun voit la classe des autres (protocole v3).

| | Mage | Blade |
| --- | --- | --- |
| Style | Magie à distance | Mêlée à deux épées (PV ×1,4, mana ×0,7) |
| E | Trait magique (portée 330, toutes les 0,55 s) | **Twin Blades** : coups d'épée alternés main gauche / main droite (portée 62 + rayon du mob, toutes les 0,55 s, ×0,62) |
| A | Téléportation | **Shadow Step** : ruée dans le dos de la cible (portée 420, 15 mana, 6 s) puis double coup croisé (×1,6) ; si derrière est un mur, un peu plus sur le côté |
| F | Nova arcanique | **Whirlwind** : tourne sur lui-même 3 s, bras et lames tendus, frappe tous les mobs à 115 autour de lui toutes les 0,3 s (×0,5) ; il peut marcher (vitesse ×0,75) (30 mana, 10 s) |
| X / R | Vortex arcanique, Assaut mental | — (cases libres pour de futurs sorts) |

Réglages : `SPELLS.slash` / `dash` / `whirl`, `DASH` et `WHIRL` de `data/spells.ts`. Les coups du Blade sont joués en temps de jeu (`Game.later`), les autres joueurs voient ses coups, sa ruée et sa tornade (messages `c`).

## Plateforme (grimper sur le décor)

Le décor a des **collisions en 3D** (`src/game/solids.ts`, volumes `SHAPES` calés sur les modèles de `render/models.ts`) : on peut sauter et marcher **sur** les objets, façon « Only Up ». Chaque objet a des volumes simples : cylindres ou boîtes orientées, de `bottom` à `top`, au dessus plat, incliné (`slope` : toit de l'étal) ou à deux pans (`ridge` : toits des maisons et du puits). Le perso :

- peut encore **sauter 0,12 s après avoir quitté un bord** en marchant (« coyote time », `PLAYER.coyoteTime`), pas pendant une montée ni deux fois de suite ;
- est **bloqué** par un volume dont le dessus est à plus de `STEP` (8) au-dessus de ses pieds et dont le bas est sous sa tête (`BODY_HEIGHT` 64) ; une marche plus petite se monte toute seule (on gravit les toits en marchant) ;
- **tient debout** sur le dessus le plus haut sous ses pieds (`World.floorAt`, il suffit qu'un bout du pied touche) et **tombe** quand il n'y a plus rien dessous (gravité du saut) ;
- traverse par les côtés et par en dessous les **plateformes `oneWay`**, sur lesquelles il atterrit par au-dessus : **feuillages des arbres** (une plateforme par boule, étages des sapins), débord des toits, toit de l'étal, panneau.

Hauteurs utiles (saut ~120) : caisse 24, tonneau 27, foin 32, clôture 30, puits 21 (toit 60-78), comptoir de l'étal 31 (toit 72-84), lanterne 59, bannière 102 (perche), murs des maisons 88 / 110 et faîte 146 / 168, couronnes des chênes ~84-120. L'étang reste un mur infranchissable. La caméra suit la hauteur des pieds en douceur (`Stage.update`). Les Ebats volent et ignorent tout ça. En groupe, la hauteur de chaque perso fait partie de son état (protocole v2).

## Multijoueur

Groupes en **pair-à-pair** (WebRTC) avec **Netlib**, la lib réseau de Poki (`@poki/netlib`, comme Xiao Swarm) : signalisation et relais TURN hébergés gratuitement par Poki, **aucun serveur à nous** (le jeu reste un simple site statique sur le FTP). Id de jeu Netlib propre à MMO Farm (`NETLIB_GAME_ID` de `src/net/Net.ts`).

- **Rejoindre** : panneau « Play with friends » en bas à gauche : nom du joueur (mémorisé, `mmo-farm:name`), « Create a party » (code court, ex. `VYMR`) ou code + « Join ». En groupe : code, « Copy invite link » (la page avec `?party=CODE`, qui rejoint le groupe à l'ouverture), « Leave ». Jusqu'à 8 joueurs (`MAX_PARTY`).
- **Qui fait quoi** : chaque joueur fait vivre **son propre perso** (déplacement, PV, mana, XP, mort) et diffuse son état 15 fois par seconde. Le **chef du groupe** (leader Netlib : le créateur, puis **remplacé automatiquement** s'il part) fait vivre **les mobs** (IA, PV, réapparition) et diffuse leur état 10 fois par seconde ; chez les autres, les mobs sont des copies qui glissent vers la position reçue.
- **Combat** : les dégâts d'un joueur partent au chef, qui les applique (le chiffre et le flash s'affichent tout de suite chez celui qui frappe). Un mob poursuit le dernier joueur qui l'a frappé, sinon le plus proche ; ses coups sont envoyés au joueur touché. Chaque sort est rejoué en effet visuel chez les autres (trait, téléportation et rémanences, nova, givre, assaut mental, saut). Le givre ralentit les mobs quel que soit son lanceur ; seul le lanceur inflige ses dégâts.
- **XP** : un mob tué donne **toute son XP à chaque joueur du groupe à moins de 900** (`PARTY_XP_RANGE`), calculée avec le niveau de chacun.
- **Affichage** : nom, niveau et barre de vie verte au-dessus des autres joueurs, un cadre par joueur sous le sien (♛ = chef), messages d'arrivée / de départ.
- **Onglet en arrière-plan** : le navigateur y coupe l'affichage ; en groupe, le jeu continue sans rendu (rattrapage par pas de 50 ms, `Game.start`) pour que les mobs du chef ne se figent pas chez les autres. Un joueur sans nouvelles depuis 8 s disparaît.
- **Protocole** : `src/net/protocol.ts` (messages JSON, `PROTOCOL` : à incrémenter si le format change ; deux versions différentes ne se voient pas, avec un message). Pas de prédiction ni d'anti-triche : jeu entre amis.
- **Tester** : deux fenêtres (ou deux onglets) sur http://localhost:5185, « Create a party » dans l'une, le lien d'invitation dans l'autre.

## Structure

- `src/config.ts` : monde (taille, frontière prairie / forêt, camp, chemin), joueur, caméra (`CAMERA`), triches (`CHEATS`), couleurs.
- `src/data/` : sorts (`spells.ts`), mobs (`mobs.ts`), groupes d'apparition (`spawns.ts`), XP et stats par niveau (`progression.ts`).
- `src/game/World.ts` : logique du monde sans affichage : objets posés (`props`), village, étang, champ de blé, arbres ; volumes 3D du perso (`floorAt`, `move`, `blockedAt`) et cercles 2D (`obstacles`, placement du décor et des fleurs).
- `src/game/solids.ts` : volumes 3D de chaque sorte d'objet (plateforme).
- `src/game/Game.ts` : boucle, entrées (clavier, souris, caméra), ciblage (rayon de la caméra contre une sphère autour du mob, zone ×2), auto-attaque, sorts, dégâts, mort (retour au camp, −5 % de l'XP du niveau).
- `src/game/Mob.ts` : IA des Ebats (flâne, poursuit, rentre au-delà de 1950 en se soignant), réapparition, modèle 3D animé (battement d'ailes, étoiles d'étourdissement, teintes).
- `src/data/classes.ts` : classes (Mage, Blade) et leur barre d'action ; `src/data/spells.ts` : sorts de toutes les classes.
- `src/game/bindings.ts` : touches réglables par case de la barre (défauts, mémorisation, échange ; les anciennes touches par sort du mage sont reprises) ; `src/game/Keys.ts` : clavier.
- `src/game/Player.ts` : stats, XP, régénération, modèle 3D articulé et animé par le code (`animateLimbs` : marche avec jambes / genoux / bras, repos qui respire, geste de sort, jambes repliées au saut, mèches qui ondulent, flamme du bâton ; réglages `ANIM`), téléportation, mort et **silhouette bleue visible à travers le décor** (stencil).
- `src/render/Stage.ts` : rendu Three.js, lumières, ombres douces, caméra en orbite, sol peint, décor en `InstancedMesh`, feu de camp, **bâtiments qui deviennent transparents** quand ils cachent le mage.
- `src/render/models.ts` : modèles low-poly fabriqués par le code (décor, mage, Ebats).
- `src/render/toon.ts` : matériaux cel shading (`MeshToonMaterial`, paliers de lumière `TOON_STEPS`).
- `src/render/backdrop.ts` : lointains (`BACKDROP`).
- Direction artistique (cartoon manga) : ombrage en deux tons doux aux ombres claires (`TOON_STEPS`), contours fins teintés (`OUTLINE`), verts émeraude (`GRASS` de `art/ground.ts`), ciel pastel (`SKY`), arbres en boules lisses, coups de lame en croissants violets à cœur blanc (`Fx.slash`).
- `src/render/Outline.ts` : contours (scène rendue dans une texture, trait sombre là où la profondeur saute ; réglages `OUTLINE` : épaisseur, seuils, fondu au loin).
- `src/render/Post.ts` : chaîne de rendu final (contours → bloom `UnrealBloomPass` → sortie sRGB) ; réglages `BLOOM` (seuil > 1 : seules les vraies sources de lumière brillent).
- `src/render/sky.ts` : dôme du ciel (dégradé, soleil `SUN` avec halo et rayons, nuages en aplats) et shader de l'eau (arabesques blanches, écume au bord).
- `src/render/Fx.ts` : particules, anneaux au sol, éclair, lien et onde psychiques, nova.
- `src/net/Net.ts` : groupe Netlib (créer, rejoindre, quitter, chef, envois fiables / non fiables) ; `src/net/protocol.ts` : messages et cadences.
- `src/ui/Hud.ts` : interface HTML (panneau « Play with friends », cadres et noms des autres joueurs, cadres joueur / cible, barre d'action, XP, noms et barres de vie au-dessus des mobs, chiffres de dégâts, messages, aide).

## Zones et mobs

Les ennemis sont les **Ebats** (chauves-souris), en trois tailles. Leur niveau n'est pas affiché (il existe toujours en interne : stats, XP, couleur du nom).

- **Moonvale Meadow** (ouest, camp de départ) : Small Ebats (×0,8), niveaux 1-3, passifs.
- **Shadeleaf Forest** (est) : Ebats (×0,95, à peine plus gros et plus forts que le Small Ebat), niveaux 4-7, passifs (nom blanc) sauf 20 % par espèce (`AGGRESSIVE_SHARE` de `data/mobs.ts`, valable aussi pour la prairie et le Capitaine) : ceux-là, au nom rouge, attaquent à 215 px (270 pour le Capitaine) avec une icône d'énervement au-dessus du nom, et un Capitaine Ébat par groupe.
- **Cœur de la forêt** (dans Shadeleaf Forest) (extrémité est du chemin) : 3 Captain Ebats (×1,15, 130 PV), niveaux 9-10.

## Assets provisoires

Tout est fabriqué par le code (rien à télécharger) : modèles 3D low-poly colorés (formes simples), sol peint en canvas. À remplacer par de vrais modèles / textures :

| Élément | Fichier | Ce que c'est |
| --- | --- | --- |
| Sol (`paintGround`) | `art/ground.ts` | Sol peint en morceaux de 2048 plaqués sur le sol 3D : herbe, forêt plus sombre, chemin et place pavée, étang, champ labouré, touffes, fleurs, cailloux |
| Eau de l'étang | `render/sky.ts` (`waterMaterial`) | Shader : bleu profond, arabesques blanches animées, écume au bord |
| Ciel | `render/sky.ts` (`skyDome`) | Dégradé bleu et nuages de dessin animé générés par shader |
| Herbe hors carte | `render/Stage.ts` | Grand plan vert |
| `tree_oak`, `tree_dark`, `tree_pine`, `bush`, `rock`, `rock_big`, `mushroom`, `stump` | `render/models.ts` | Arbres (icosaèdres, cônes), buissons, rochers, champignons, souche |
| `house_a`, `house_b`, `stall`, `well`, `lantern`, `banner`, `barrel`, `crate`, `hay`, `wheat`, `fence`, `sign`, `campfire` | `render/models.ts` | Village : maisons à toit bleu, étal, puits, lanternes, bannières, tonneaux, caisses, foin, blé, clôtures, panneau « Forêt → » (texture canvas), feu de camp (flammes et lumière dans `Stage.ts`) |
| Mage (`buildMage`, `faceTexture`) | `render/models.ts` | Sorcière façon manga, proportions chibi (grosse tête `HEAD_SCALE`, corps trapu `CHIBI`), tête façon anime en plusieurs formes (volume construit par profils `HEAD_PROFILE` : front, joues, menton pointu, dessous de mâchoire ; nez en coin et oreilles ajoutés par `faceParts`), frange en grosses mèches plates (`lock`), articulée (hanches, genoux, épaules, coudes, tête, mèches) : visage peint (grands yeux bleus, sourire), cheveux blonds aux épaules, grand chapeau pointu plié à ornement, robe corset noire et violette à jupons et dentelle, nœuds bleus, manches détachées, bas rayés (texture dessinée), bottines, bâton à orbe et flamme bleue |
| Flamme du bâton (`STAFF_FLAME`) | `render/models.ts`, `game/Game.ts` | Cônes bleus additifs qui vacillent sur l'orbe (assez clairs pour le bloom), lumière bleue, étincelles qui montent |
| Ebats (`buildBat`) | `render/models.ts` | Petit Ébat rose, Ébat rouge, Capitaine Ébat pourpre (cornes dorées, cache-œil) |
| Blade (`buildBlade`, `BLADE_FACE`, `sword`) | `render/models.ts` | Épéiste manga, même squelette que le mage : cheveux noir bleuté en épis, longue queue de cheval, bandeau rouge, yeux rouge ambré et sourcils froncés, veste courte bleu nuit à liserés rouges, écharpe rouge, épaulière, pantalon et bottes ; deux katanas courts (garde dorée, fil bleuté) |
| Arcs de lame (`Fx.slash`) | `render/Fx.ts` | Croissants lumineux des coups d'épée, de la ruée et de la tornade |
| Portraits | `render/portrait.ts` | Gros plan du modèle 3D de chaque classe, rendu une fois au lancement (cadre du joueur, écran de choix) |
| Icônes `icon_*`, point lumineux | `art/textures.ts` | Icônes de la barre d'action (mage ; Blade : `icon_slash`, `icon_dash`, `icon_whirl`), texture des particules |
| Plantes | `render/groundDetail.ts` | ~330 plantes à grandes feuilles (plus sombres en forêt) et ~190 grandes fleurs sur tige, instanciées (`GROUND_DETAIL.plants`, `tallFlowers`) ; l'herbe 3D a été retirée (trop coûteuse) |
| Lointains | `render/backdrop.ts` | Collines rondes, pitons et grandes arches de roche coiffées d'herbe autour de la carte, bleuis par le brouillard (`BACKDROP`) |
| Détail du sol | `render/groundDetail.ts` | Textures de détail répétées (brins d'herbe, grain et cailloux de terre) multipliées sur le sol peint, ~1 700 fleurs en 3D instanciées (touffes d'herbe 3D retirées : `tufts` à 0) (`GROUND_DETAIL`) |
| Effets | `render/Fx.ts`, `game/Game.ts` | Particules, anneaux, éclair et rémanences bleues de téléportation (`Player.afterimage`), fumée de dessin animé à la disparition du Blink (`Fx.toonSmoke` : boules unies blanches et bleu clair, sans texture), traits de vitesse bleus de l'élan après un Blink (`Game.updateHaste`, `Fx.streak`), lien / onde / gerbe psychiques, nova, vortex arcanique violet (`VORTEX` de `Game.ts`, disques à spirale `Fx.swirl`, particules aspirées), dôme et explosion violette de la barrière psychique (`Fx.dome`, `Fx.psyPop`), anneaux de l'entrave (`Fx.bind`), anneau, halo, couronne et volutes violet foncé sur un mob étourdi (`Game.updateStunFx`), colonne de lumière dorée du level up qui s'abat sur le perso (`Fx.levelUpBeam`, texture de dégradé dessinée par le code) avec le texte LEVEL UP! (`Hud.levelUp`), nuage d'orage et éclairs violets sur un mob entravé par Arcane Bind (`Game.updateBindClouds`, `Fx.stormCloud`, `Fx.bolt`), repère de destination du clic au sol (`Fx.moveMarker` : cœur orangé, halo, arcs blancs qui tournent), préparation d'Arcane Nova (`Fx.novaCharge` : cercle qui se resserre, étincelles aspirées vers le bâton, boule qui grossit), trait magique et son éclatement à l'impact (`Fx.boltPop`) |
