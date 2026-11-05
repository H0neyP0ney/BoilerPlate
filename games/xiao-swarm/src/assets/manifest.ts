import { range, type AssetEntry } from '@xiao/engine';
import { UPGRADE_IDS } from '../data/progression';
import { PACK_OF, type Pack } from './packTable';

/**
 * Planches de sprites du jeu (fichiers dans public/assets/). Chaque visuel
 * déclaré ici remplace le dessin procédural du même id ; les autres restent
 * procéduraux. Liste des ids et conventions : ASSETS.md (racine du jeu).
 *
 * Exemples (à décommenter / adapter) :
 *
 *   // Planche en grille : 1 soldat, 4 frames idle + 6 frames de marche
 *   {
 *     type: 'sheet', url: 'soldiers/medic.png', frameWidth: 64, frameHeight: 64,
 *     sprites: {
 *       soldier_medic: {
 *         originY: 0.95, scale: 0.8,
 *         anims: { idle: { frames: range(0, 3), fps: 6 }, walk: { frames: range(4, 9), fps: 12 } },
 *       },
 *       gun_medic: { hidden: true },        // arme déjà dessinée dans la planche
 *     },
 *   },
 *
 *   // Export Aseprite (tags "idle", "walk"…)
 *   { type: 'aseprite', url: 'aliens/slime.png', json: 'aliens/slime.json',
 *     sprites: { alien_slime: { originY: 0.9, tags: { idle: 'idle', walk: 'walk' } } } },
 *
 *   // Un PNG isolé
 *   { type: 'image', id: 'rock_big', url: 'decor/rock_big.png', originY: 0.85 },
 */
export const ASSETS: AssetEntry[] = [
  // Œuf d'un boss tué (l'œuf est l'alien `boss_egg`) — art-src/egg.png rogné par `node tools/slice-egg.mjs` (taille d'origine).
  { type: 'image', id: 'alien_boss_egg', url: 'aliens/egg.png', originX: 0.5, originY: 0.82, scale: 0.64, shadow: 37, offsetY: 23, shadowOffsetY: 4 },
  // Obstacles volcaniques — art-src/obstacle_N.png convertis en WebP. Échelle, ancrage et hitbox : data/obstacles.ts.
  // Taches sombres posées sous les obstacles pour les fondre dans le sol — art-src/tache_N.png réduits de moitié (WebP).
  ...[1, 2, 3, 4].map((n): AssetEntry => ({ type: 'image', id: `tache_${n}`, url: `decor/tache_${n}.webp` })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n): AssetEntry => ({ type: 'image', id: `obstacle_${n}`, url: `decor/obstacle_${n}.webp` })),
  // Critique — bulle (art-src/critic_bubble.png) et glyphes « ! » + chiffres (art-src/critic_font.png découpé par python tools/crit-font.py). Affichés par Fx.crit.
  { type: 'image', id: 'crit_bubble', url: 'fx/crit/bubble.png' },
  { type: 'image', id: 'crit_bang', url: 'fx/crit/bang.png' },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n): AssetEntry => ({ type: 'image', id: `crit_${n}`, url: `fx/crit/${n}.png` })),
  // Sol — textures qui se raccordent, répétées sur toute la carte (voir view/ArenaView.ts) ; laquelle s'affiche : `VISUAL.groundVariant` (menu Réglages, section Visuel).
  // ground_tile = art-src/ground.png → 1024 px WebP ; ground_tile_v2 = art-src/groundv2.png → 1024 px WebP, qualité 80.
  { type: 'image', id: 'ground_tile', url: 'ground/ground.webp' },
  { type: 'image', id: 'ground_tile_v2', url: 'ground/ground_v2.webp' },
  // ground_tile_v3 = ground v2 adouci (saturation × 0,8, luminosité × 0,85 en HSV) → art-src/groundv3.png → 1024 px WebP, qualité 80.
  { type: 'image', id: 'ground_tile_v3', url: 'ground/ground_v3.webp' },
  // ground_tile_v4 = ground v2 un peu adouci (saturation × 0,9, luminosité × 0,92 en HSV) → art-src/groundv4.png → 1024 px WebP, qualité 80.
  { type: 'image', id: 'ground_tile_v4', url: 'ground/ground_v4.webp' },
  // Boutons du HUD (pause, son, musique) — art-src/bouton pause sound musique.png découpé par `node tools/slice-hud-buttons.mjs` : cadre vide + une icône chacun ; affichés par view/HudButtons.ts.
  ...(['button', 'pause', 'sound', 'music'] as const).map((n): AssetEntry => ({ type: 'image', id: `ui_hud_${n}`, url: `ui/hud/${n}.png` })),
  // Fond des cartes d'upgrade : une seule carte de base (art-src/card_upgrade.png recadrée par `node tools/slice-upgrade-cards.mjs`) ; les cartes de chaque upgrade et la prismatique en sont fabriquées au lancement (art/cardTextures.ts), affichées par scenes/LevelUpScene.ts.
  { type: 'image', id: 'ui_card_base', url: 'ui/cards/card_base.png' },
  // Touches du clavier du tutoriel — art-src/keyboard.png découpé par `node tools/slice-keyboard.mjs` : la touche et les lettres W A S D Z Q ; affichées par scenes/HudScene.ts (`makeHint`).
  { type: 'image', id: 'ui_key', url: 'ui/keys/key.png' },
  ...(['W', 'A', 'S', 'D', 'Z', 'Q'] as const).map((l): AssetEntry => ({ type: 'image', id: `ui_key_${l}`, url: `ui/keys/key_${l}.png` })),
  // Bouton « Relancer » du choix d'upgrade — art-src/bouton_reroll.png rogné par `node tools/slice-reroll-button.mjs` ; affiché par scenes/LevelUpScene.ts.
  { type: 'image', id: 'ui_reroll', url: 'ui/reroll.png' },
  // Gros boutons des menus (jaune : Solo / Quick Play / Play, bleu : Multiplayer) — art-src/bouton menu.png coupé par `node tools/slice-menu-buttons.mjs` ; `Button` (option `image`).
  { type: 'image', id: 'ui_menu_yellow', url: 'ui/menu_yellow.png' },
  { type: 'image', id: 'ui_menu_blue', url: 'ui/menu_blue.png' },
  { type: 'image', id: 'ui_btn_armory', url: 'ui/btn_armory.png' }, // Armory / Skins de l'écran titre : art-src/armory_outfits.png coupé par `node tools/slice-armory-buttons.mjs` (option `sprite` de Button)
  { type: 'image', id: 'ui_btn_skins', url: 'ui/btn_skins.png' },
  { type: 'image', id: 'ui_btn_armory_glow', url: 'ui/btn_armory_glow.png' }, // halo blanc du survol : `python tools/gen-sprite-glow.py`
  { type: 'image', id: 'ui_btn_skins_glow', url: 'ui/btn_skins_glow.png' },
  // carte de progression (ProgressMapScene) : noms fixes, remplacer un fichier = déposer le vrai sous le même nom (docs/CARTE_PROGRESSION.md) ;
  // provisoires fabriqués par `python tools/slice-progress-map.py` (qui n'écrase jamais un fichier présent)
  { type: 'image', id: 'ui_map_bg', url: 'ui/map/bg.webp' },
  // barre de navigation du bas (NavScene) : cadre d'onglet, cadre de l'onglet actif, icônes (libellés écrits par le code)
  { type: 'image', id: 'ui_nav_frame', url: 'ui/map/nav_frame.png' },
  { type: 'image', id: 'ui_nav_frame_active', url: 'ui/map/nav_frame_active.png' },
  ...['armory', 'upgrades', 'progress', 'multi', 'outfit'].map((n): AssetEntry => ({ type: 'image', id: `ui_nav_icon_${n}`, url: `ui/map/nav_icon_${n}.png` })),
  // nœuds : un fichier par nœud (1-10, 10 = boss) et par état
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((n) => (['done', 'current', 'locked'] as const).map((s): AssetEntry => ({ type: 'image', id: `ui_map_node_${n}_${s}`, url: `ui/map/node_${n}_${s}.png` }))),
  { type: 'image', id: 'ui_map_arrow', url: 'ui/map/arrow.png' },
  { type: 'image', id: 'ui_map_back', url: 'ui/map/btn_back.png' },
  { type: 'image', id: 'ui_map_coins', url: 'ui/map/coin_panel.png' },
  { type: 'image', id: 'ui_map_shop', url: 'ui/map/btn_shop.png' },
  { type: 'image', id: 'ui_map_upgrades', url: 'ui/map/btn_upgrades.png' },
  // Slots de progression des cartes d'upgrade — art-src/slot_upgrade.png détouré par `node tools/slice-upgrade-slots.mjs` (vide / plein) ; affichés par scenes/LevelUpScene.ts.
  { type: 'image', id: 'ui_slot_empty', url: 'ui/slot_empty.png' }, // vide : base des slots à la couleur de chaque carte (art/cardTextures.ts)
  { type: 'image', id: 'ui_slot_full', url: 'ui/slot_full.png' },
  { type: 'image', id: 'ui_slot_prism', url: 'ui/slot_prism.png' }, // carré prismatique d'une prise prismatique (dégradé à quatre coins) : tiré de slot_full par `holoSlot` (art/cardPixels.ts), fichier depuis le 15/10
  // Étoile des cartes prismatiques — art-src/star.png rogné par `node tools/slice-star-particle.mjs` ; particule teintée par l'émetteur de scenes/LevelUpScene.ts.
  { type: 'image', id: 'fx_star', url: 'fx/star.png' },
  // Icône « pub vidéo » des boutons rewarded (Revive, etc.) — art-src/rewarded.png rogné par `node tools/slice-rewarded-icon.mjs` ; lue par le Button du moteur (REWARDED_ICON).
  { type: 'image', id: 'ui_rewarded', url: 'ui/rewarded.png' },
  // Barre de vie du boss — art-src/jauge_boss.png découpé par `node tools/slice-boss-bar.mjs` : cadre vide + jauge rouge (la jauge de la timeline recolorée) ; affichés par scenes/HudScene.ts (drawBoss).
  { type: 'image', id: 'ui_boss_frame', url: 'ui/boss/frame.png' },
  { type: 'image', id: 'ui_boss_fill', url: 'ui/boss/fill.png' },
  // Barre d'expérience — art-src/experience bar.png découpé par `node tools/slice-xp-bar.mjs` : cadre vide + jauge bleue en 3-slice ; affichés par scenes/HudScene.ts (drawXp).
  { type: 'image', id: 'ui_xp_frame', url: 'ui/xp/frame.png' },
  { type: 'image', id: 'ui_xp_fill', url: 'ui/xp/fill.png' },
  // Titre « LEVEL UP! » du choix d'upgrade — art-src/levelup.png rogné par `node tools/slice-levelup-title.mjs` ; affiché par scenes/LevelUpScene.ts.
  { type: 'image', id: 'ui_levelup_title', url: 'ui/levelup_title.png' },
  // Main du tutoriel (« glisse ») : dessinée à l'origine par art/fx.ts, exportée en PNG 64 × 72 le 15/10 .
  { type: 'image', id: 'hand', url: 'ui/hand.png' },
  // Icônes des upgrades — art-src/icon_upgrade.png découpé par `node tools/slice-upgrade-icons.mjs` ; affichées par view/upgradeIcons.ts (cartes, texte flottant, visionneuse).
  ...UPGRADE_IDS.map((id): AssetEntry => ({ type: 'image', id: `upgrade_icon_${id}`, url: `ui/upgrades/${id}.png` })),
  // Rocher des murs du lanceur de cailloux (`wall`) — art-src/wall.png rogné (131 × 117) et réduit à 96 px de large ; affiché par WorldView.syncRocks à la largeur de la hitbox (2 × rayon).
  { type: 'image', id: 'fx_wall_rock', url: 'fx/wall_rock.png' },
  // Projectile du Rocket barrage (pointe vers la droite) — fusée de art-src/powerups.png tournée par `node tools/slice-powerup-icons.mjs` ; plus de fusée procédurale (rien n'est affiché avant l'arrivée de l'image).
  { type: 'image', id: 'fx_rocket', url: 'fx/rocket.png' },
  // Freezebot (drone qui plane au centre du globe de stase) — art-src/freezebot.png réduit par `node tools/slice-freezebot.mjs` ; affiché par view/PickupViews.ts.
  { type: 'image', id: 'fx_freezebot', url: 'fx/freezebot.png' },
  // Icônes des power-ups — art-src/powerups.png découpé par `node tools/slice-powerup-icons.mjs` ; affichées par view/PickupViews.ts (globe au sol, texte flottant).
  ...(['stim', 'magnet', 'heal', 'stasis', 'rockets', 'reroll', 'prism', 'electro'] as const).map((k): AssetEntry => ({ type: 'image', id: `powerup_icon_${k}`, url: `ui/powerups/${k}.png` })),
  // Timeline des vagues + « Next boss » — art-src/timeline_next_boss.png découpé par `node tools/slice-timeline-ui.mjs` ; affichés par view/TimelineHud.ts (mesures dans TIMELINE_ART).
  ...(['frame', 'fill', 'arrow', 'tick_off', 'tick_on', 'ring'] as const).map((n): AssetEntry => ({ type: 'image', id: `ui_tl_${n}`, url: `ui/timeline/${n}.png` })),
  // Globe d'XP — art-src/globe_xp.png converti en WebP (60 px, taille d'origine). Affiché à ~32 px de base (WorldView.syncOrbs) .
  { type: 'image', id: 'xp_orb', url: 'fx/xp.webp' },
  // Recrue « bonus +1 » — art-src/bonus_recrue/*.png réduits en WebP, assemblés en une texture `recruit_trooper` (art/recruits.ts).
  ...['globe', 'gunner', 'plus_one', 'star'].map((n): AssetEntry => ({ type: 'image', id: `recruit_part_${n}`, url: `recruit/${n}.webp` })),
  // Globes au sol (power-ups, globe d'upgrade des œufs) et leurs étoiles : plus d'image par sorte, ce sont les pièces de la recrue ci-dessus, recolorées au lancement (art/upgradeOrbs.ts, teintes dans art/globeTints.ts).
  // Slime de base (`slime`, vert).
  // art-src/slime_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/slime.pack.json — 9 cases de 82×78, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/slime.png',
    frameWidth: 82,
    frameHeight: 78,
    sprites: {
      alien_slime: {
        originX: 0.507,
        originY: 0.881,
        scale: 0.73,
        shadow: 20,
        anchors: { 'walk:right': [0.507, 0.8052], 'walk:left': [0.514, 0.8052] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 5 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Alien doré (`golden`) : planche du slime recolorée en jaune doré (`node tools/hue-shift.mjs aliens/slime.png aliens/golden.png`, deux passes : taches puis corps) ; en attendant son vrai sprite.
  {
    type: 'sheet',
    url: 'aliens/golden.png',
    frameWidth: 82,
    frameHeight: 78,
    sprites: {
      alien_golden: { originX: 0.507, originY: 0.881, scale: 0.73, shadow: 20, anchors: { 'walk:right': [0.507, 0.8052], 'walk:left': [0.514, 0.8052] }, facesLeft: true, anims: { idle: { frames: range(0, 8), fps: 5 }, walk: { frames: range(0, 8), fps: 12 } } }, // alien doré : la planche du slime en attendant son sprite (teinté en or : `AlienDef.tint`)
    },
  },
  // Fireballer : planche du slime de glace recolorée en orange (`node tools/hue-shift.mjs aliens/iceballer.png aliens/fireballer.png -165 1.5 150 250`) ; en attendant son vrai sprite.
  {
    type: 'sheet',
    url: 'aliens/fireballer.png',
    frameWidth: 68,
    frameHeight: 105,
    sprites: {
      alien_fireballer: {
        originX: 0.618,
        originY: 0.952,
        scale: 0.8,
        shadow: 20.4,
        muzzleFlash: true,
        muzzle: [0.32, 0.35],
        anchors: { 'walk:right': [0.519, 0.8451], 'walk:left': [0.4848, 0.8451] },
        muzzles: {
          walk: [[0.3454, 0.3295], [0.2908, 0.4106], [0.3125, 0.3314], [0.3431, 0.3388], [0.3164, 0.4036], [0.307, 0.3533], [0.3277, 0.3322], [0.3086, 0.3821], [0.2965, 0.4033]],
        },
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 11 },
        },
      },
    },
  },
  // Gling Mère (`boss_gling`, mini-boss à 1:00) : gros crustacé rouge à bulbes orangés. art-src/boss_mother_walk.png (grille 3×3, cases de 135×113, regarde vers la GAUCHE)
  // assemblé par node tools/pack-grids.mjs games/xiao-swarm/art-src/boss_mother.pack.json (sans réduction) ; cycle de marche, idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/boss_mother.png',
    frameWidth: 135,
    frameHeight: 113,
    sprites: {
      alien_boss_gling: {
        originX: 0.563,
        originY: 0.956,
        scale: 1.03,
        shadow: 53.2,
        anchors: { 'walk:right': [0.4995, 0.745], 'walk:left': [0.5196, 0.745] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 14 },
        },
      },
    },
  },
  // Slime de glace (`iceballer`) : cyclope-pieuvre bleu qui lance des flocons. art-src/iceballer_walk.png (grille 3×3, cases de 68×105, de face) assemblé par
  // node tools/pack-grids.mjs games/xiao-swarm/art-src/iceballer.pack.json (sans réduction) ; cycle de marche, idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/iceballer.png',
    frameWidth: 68,
    frameHeight: 105,
    sprites: {
      alien_iceballer: {
        originX: 0.618,
        originY: 0.952,
        scale: 0.8,
        shadow: 20.4,
        muzzleFlash: true,
        muzzle: [0.32, 0.35],
        anchors: { 'walk:right': [0.519, 0.8451], 'walk:left': [0.4848, 0.8451] },
        muzzles: {
          walk: [[0.3454, 0.3295], [0.2908, 0.4106], [0.3125, 0.3314], [0.3431, 0.3388], [0.3164, 0.4036], [0.307, 0.3533], [0.3277, 0.3322], [0.3086, 0.3821], [0.2965, 0.4033]],
        },
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 11 },
        },
      },
    },
  },
  // Petite coccinelle violette (`gling`).
  // art-src/gling_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/gling.pack.json — 9 cases de 64×48, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/gling.png',
    frameWidth: 64,
    frameHeight: 48,
    sprites: {
      alien_gling: {
        originX: 0.531,
        originY: 0.916,
        scale: 0.7,
        shadow: 15.95,
        anchors: { 'walk:right': [0.4698, 0.8111], 'walk:left': [0.5302, 0.8111] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 18 },
        },
      },
    },
  },
  // Araignée rouge (`spider`, unité à part entière, uniquement invoquée : Gling Mère, chaman à sa mort, boules du Giant Crab).
  // art-src/old/spider.png (grille 4×4, rangée sous art-src/spider.pack.json) réduit par node tools/pack-grids.mjs — 16 cases de 64×55, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/spider.png',
    frameWidth: 64,
    frameHeight: 55,
    sprites: {
      alien_spider: {
        originX: 0.589,
        originY: 0.833,
        scale: 1.12,
        shadow: 23.1,
        offsetY: 6,
        anchors: { 'walk:right': [0.5069, 0.6302], 'walk:left': [0.5106, 0.6302] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 15), fps: 8 },
          walk: { frames: range(0, 15), fps: 18 },
        },
      },
    },
  },
  // Canon bleu (`shooter`, gros, lance des boules de gelée). Plus gros (rayon 24 contre 16) et plus lent.
  // art-src/shooter_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/shooter.pack.json — 9 cases de 66×59, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/shooter.png',
    frameWidth: 66,
    frameHeight: 59,
    sprites: {
      alien_shooter: {
        originX: 0.558,
        originY: 0.936,
        scale: 1.32,
        shadow: 25.2,
        muzzleFlash: true,
        muzzle: [0.2, 0.41],
        anchors: { 'walk:right': [0.4379, 0.8643], 'walk:left': [0.5621, 0.8643] },
        muzzles: {
          walk: [null, [0.2078, 0.3925], [0.2, 0.4714], [0.2, 0.4188], [0.2, 0.3574], [0.2, 0.4451], [0.2, 0.4538], [0.2, 0.3749]],
        },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 4 },
          walk: { frames: range(0, 8), fps: 9 },
        },
      },
    },
  },
  // Giant Crab (boss final de 10:00) — art-src/boss_crab.png (grille 4×4, vu de face) réduit par
  // node tools/pack-grids.mjs games/xiao-swarm/art-src/crab.pack.json (option flipX : planche retournée en X) — 16 cases de 255×208.
  // Cycle de marche ; idle = même cycle, plus lent (plus d'animation « attack » : le saut écrasant reste en marche).
  {
    type: 'sheet',
    url: 'aliens/crab.png',
    frameWidth: 255,
    frameHeight: 208,
    sprites: {
      alien_boss_crab: {
        originX: 0.425,
        originY: 0.917,
        scale: 1.31,
        shadow: 112.5,
        anchors: { 'walk:right': [0.5156, 0.716], 'walk:left': [0.4903, 0.716] },
        anims: {
          idle: { frames: range(0, 15), fps: 8 },
          walk: { frames: range(0, 15), fps: 12 },
        },
      },
    },
  },
  // Rhinocéros Alpha (mini-boss de 2:00).
  // art-src/boss_rhino_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/boss_rhino.pack.json — 9 cases de 128×83, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/boss_rhino.png',
    frameWidth: 128,
    frameHeight: 83,
    sprites: {
      alien_boss_rhino: {
        originX: 0.505,
        originY: 0.962,
        scale: 1.4,
        shadow: 64.6,
        anchors: { 'walk:right': [0.4657, 0.8322], 'walk:left': [0.5399, 0.8322] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Rhinocéros jumeaux (mini-boss de 7:00) : la planche du Rhinocéros Alpha recolorée par node tools/hue-shift.mjs (corps seulement : teintes 160-270°) —
  // feu : +165° (rouge orangé), glace : -12°, désaturé et éclairci (bleu pâle). Mêmes ancrages, échelle et ombre que l'Alpha.
  {
    type: 'sheet',
    url: 'aliens/boss_rhino_fire.png',
    frameWidth: 128,
    frameHeight: 83,
    sprites: {
      alien_boss_rhino_fire: {
        originX: 0.505,
        originY: 0.962,
        scale: 1.4,
        shadow: 64.6,
        anchors: { 'walk:right': [0.4657, 0.8322], 'walk:left': [0.5399, 0.8322] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  {
    type: 'sheet',
    url: 'aliens/boss_rhino_ice.png',
    frameWidth: 128,
    frameHeight: 83,
    sprites: {
      alien_boss_rhino_ice: {
        originX: 0.505,
        originY: 0.962,
        scale: 1.4,
        shadow: 64.6,
        anchors: { 'walk:right': [0.4657, 0.8322], 'walk:left': [0.5399, 0.8322] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Charognard jaune cornu (`charger`, charge télégraphiée).
  // art-src/charger_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/charger.pack.json — 9 cases de 126×97, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/charger.png',
    frameWidth: 126,
    frameHeight: 97,
    sprites: {
      alien_charger: {
        originX: 0.571,
        originY: 0.957,
        scale: 1.02,
        shadow: 46.8,
        anchors: { 'walk:right': [0.4946, 0.7948], 'walk:left': [0.5194, 0.7948] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Kamikaze : boule orange à pattes (`kamikaze`).
  // art-src/kamikaze_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/kamikaze.pack.json — 9 cases de 65×51, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/kamikaze.png',
    frameWidth: 65,
    frameHeight: 51,
    sprites: {
      alien_kamikaze: {
        originX: 0.481,
        originY: 0.914,
        scale: 1.45,
        shadow: 30,
        anchors: { 'walk:right': [0.4906, 0.7764], 'walk:left': [0.5015, 0.7764], 'idle:right': [0.482, 0.635], 'idle:left': [0.4966, 0.6325] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 16 },
        },
      },
    },
  },
  // Canon rose (`toad`).
  // art-src/toad_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/toad.pack.json — 9 cases de 66×49, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/toad.png',
    frameWidth: 66,
    frameHeight: 49,
    sprites: {
      alien_toad: {
        originX: 0.502,
        originY: 0.931,
        scale: 1.51,
        shadow: 34.4,
        muzzleFlash: true,
        muzzle: [0.26, 0.47],
        anchors: { 'walk:right': [0.4944, 0.8187], 'walk:left': [0.498, 0.8187] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Cracheur : scorpion magenta (`spitter`).
  // art-src/spitter_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/spitter.pack.json — 9 cases de 63×54, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/spitter.png',
    frameWidth: 63,
    frameHeight: 54,
    sprites: {
      alien_spitter: {
        originX: 0.509,
        originY: 0.915,
        scale: 1.78,
        shadow: 35.7,
        muzzleFlash: true,
        muzzle: [0.57, 0.27],
        anchors: { 'walk:right': [0.4707, 0.7601], 'walk:left': [0.4988, 0.7601] },
        muzzles: {
          walk: [[0.404, 0.6703], [0.3985, 0.6961], [0.3985, 0.6574], [0.3929, 0.7155], [0.404, 0.6832], [0.404, 0.7025], [0.3874, 0.6832], [0.3985, 0.709], [0.3929, 0.709]],
        },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Lanceur de cailloux : golem de pierre (`wall`).
  // art-src/wall_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/wall.pack.json — 9 cases de 61×45, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/wall.png',
    frameWidth: 61,
    frameHeight: 45,
    sprites: {
      alien_wall: {
        originX: 0.458,
        originY: 0.917,
        scale: 2.15,
        shadow: 44.2,
        anchors: { 'walk:right': [0.5007, 0.8013], 'walk:left': [0.5136, 0.8013] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Araignée de lave (`burner`, laisse une traînée de feu).
  // art-src/burner_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/burner.pack.json — 9 cases de 65×47, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/burner.png',
    frameWidth: 65,
    frameHeight: 47,
    sprites: {
      alien_burner: {
        originX: 0.616,
        originY: 0.907,
        scale: 1.71,
        shadow: 35.2,
        anchors: { 'walk:right': [0.5026, 0.6536], 'walk:left': [0.4974, 0.6536] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 7 },
          walk: { frames: range(0, 8), fps: 14 },
        },
      },
    },
  },
  // Lurker : crabe à pics d'os (`lurker`, s'enterre et lance des pics).
  // art-src/lurker_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/lurker.pack.json — 9 cases de 61×43, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/lurker.png',
    frameWidth: 61,
    frameHeight: 43,
    sprites: {
      alien_lurker: {
        originX: 0.453,
        originY: 0.885,
        scale: 2.07,
        shadow: 38.7,
        anchors: { 'walk:right': [0.497, 0.7275], 'walk:left': [0.5014, 0.7275] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Bulle : méduse flottante (`bubble`, capture un soldat) ; originY relevé : elle flotte au-dessus de son ombre.
  // art-src/bubble_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/bubble.pack.json — 9 cases de 64×69, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/bubble.png',
    frameWidth: 64,
    frameHeight: 69,
    sprites: {
      alien_bubble: {
        originX: 0.467,
        originY: 1.057,
        scale: 1.59,
        shadow: 38.5,
        anchors: { 'walk:right': [0.4593, 0.7642], 'walk:left': [0.533, 0.7642] },
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 10 },
        },
      },
    },
  },
  // Scarab (mini-boss de 4:30).
  // art-src/boss_scarab_walk.png (grille 3×3) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/boss_scarab.pack.json — 9 cases de 138×114, cycle de marche, regarde vers la GAUCHE ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/boss_scarab.png',
    frameWidth: 138,
    frameHeight: 114,
    sprites: {
      alien_boss_scarab: {
        originX: 0.551,
        originY: 0.933,
        scale: 1.42,
        shadow: 85,
        anchors: { 'walk:right': [0.4897, 0.7276], 'walk:left': [0.5056, 0.7276] },
        facesLeft: true,
        anims: {
          idle: { frames: range(0, 8), fps: 8 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Chaman : crustacé violet (`shaman`, ressuscite les slimes).
  // art-src/shaman_walk.png (grille 3×3, option flipX : planche retournée en X) réduit par node tools/pack-grids.mjs games/xiao-swarm/art-src/shaman.pack.json — 9 cases de 64×49, cycle de marche ; idle = même cycle, plus lent.
  {
    type: 'sheet',
    url: 'aliens/shaman.png',
    frameWidth: 64,
    frameHeight: 49,
    sprites: {
      alien_shaman: {
        originX: 0.525,
        originY: 0.918,
        scale: 1.36,
        shadow: 29.7,
        anchors: { 'walk:right': [0.5045, 0.73], 'walk:left': [0.5033, 0.73] },
        anims: {
          idle: { frames: range(0, 8), fps: 6 },
          walk: { frames: range(0, 8), fps: 12 },
        },
      },
    },
  },
  // Gunner — assemblé depuis art-src/gunner_{idle,walk}_2.png (node tools/pack-grids.mjs games/xiao-swarm/art-src/gunner.pack.json).
  // 32 cases de 67×52, pieds alignés : idle 0-15, walk 16-31. Pas d'animation de mort pour l'instant (gunner_death.png
  // de l'ancienne version reste dans art-src). Personnage tourné vers la droite (retourné par le jeu pour la gauche) ;
  // l'arme fait partie du dessin.
  {
    type: 'sheet',
    url: 'soldiers/gunner.png',
    frameWidth: 134, // 67 × 52 avant le 17/10 : planche assemblée au double de résolution (`art-src/gunner.pack.json`, scale 0,44), échelle d'affichage divisée par 2 pour garder la même taille à l'écran
    frameHeight: 103,
    sprites: {
      soldier_trooper: {
        originX: 0.3671,
        originY: 0.8946,
        scale: 0.625,
        muzzleFlash: true,
        muzzle: [0.8561, 0.6376],
        anchors: { 'idle:right': [0.3515, 0.8854], 'idle:left': [0.6463, 0.8854], 'walk:left': [0.6514, 0.9127], 'walk:right': [0.339, 0.9127] },
        muzzles: {
          idle: [[0.8968, 0.4058], [0.9055, 0.3908], [0.9026, 0.3983], [0.9055, 0.4134], [0.9143, 0.4171], [0.9143, 0.4397], [0.9202, 0.4397], [0.9289, 0.4435], [0.9231, 0.4397], [0.926, 0.4284], [0.926, 0.4134], [0.9231, 0.4021], [0.9062, 0.3983], [0.9143, 0.3908], [0.9085, 0.3832], [0.9114, 0.3908]],
          walk: [[0.9026, 0.4209], [0.9026, 0.4284], [0.9026, 0.4548], [0.9026, 0.436], [0.9026, 0.4171], [0.9114, 0.4247], [0.9085, 0.4322], [0.9114, 0.4171], [0.9055, 0.4134], [0.9026, 0.4322], [0.9055, 0.4548], [0.9114, 0.4209], [0.9085, 0.3945], [0.9114, 0.3983], [0.9085, 0.4171], [0.9143, 0.4209]],
        },
        anims: {
          idle: { frames: range(0, 15), fps: 8 },
          walk: { frames: range(16, 31), fps: 16 },
        },
      },
      gun_trooper: { hidden: true }, // l'arme est dessinée dans la planche
    },
  },
];

/**
 * Trois paquets de visuels, répartis par la table `PACK_OF` (`assets/packTable.ts`, écrite par la vue Paquets : `?packs`, bouton « Paquets » du HUD).
 * Paquet 1 (`CORE_ASSETS`) : chargé au démarrage. Paquet 2a (`LATE_ASSETS`) : tâche de fond dès la scène de jeu (`assets/latePack.ts`), puis, enchaîné, paquet 2b
 * (`LATE_B_ASSETS`). En ligne, tout est chargé d'emblée (on peut rejoindre en cours de partie). Un visuel absent de la table est au paquet 1. Tant qu'un visuel du
 * paquet 2 n'est pas arrivé, son repli sert (planches d'unités : dessin procédural ; images isolées : aucun, rien ne s'affiche). Une seule liste `ASSETS` reste la source
 * (la sauvegarde des visionneuses la réécrit).
 */
/** Paquet d'un visuel d'après la table (l'adresse de son fichier est la clé) ; absent : paquet 1. */
export const assetPack = (e: AssetEntry): Pack => PACK_OF[e.url] ?? 'core';
export const CORE_ASSETS: AssetEntry[] = ASSETS.filter((e) => assetPack(e) === 'core');
export const LATE_ASSETS: AssetEntry[] = ASSETS.filter((e) => assetPack(e) === '2a');
export const LATE_B_ASSETS: AssetEntry[] = ASSETS.filter((e) => assetPack(e) === '2b');
