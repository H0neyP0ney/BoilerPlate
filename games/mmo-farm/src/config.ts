/** Réglages globaux du jeu (monde, joueur, couleurs). */

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Arial, sans-serif';

/** Carte : 1 unité 3D = 1 px de l'ancienne version 2D (tuiles de 32). */
export const TILE = 32;
export const MAP_COLS = 110;
export const MAP_ROWS = 90;
export const WORLD_W = TILE * MAP_COLS; // 3520
export const WORLD_H = TILE * MAP_ROWS; // 2880

/** Frontière prairie → forêt (x moyen, rendue irrégulière par du bruit). */
export const FOREST_X = 1850;

/** Camp de départ (point de réapparition). */
export const CAMP = { x: 420, y: 1440 };

/** Chemin de terre qui relie le camp au fond de la forêt. */
export const PATH: [number, number][] = [
  [CAMP.x, CAMP.y],
  [900, 1500],
  [1400, 1350],
  [1900, 1500],
  [2500, 1430],
  [3150, 1500],
];

export const PLAYER = {
  speed: 210,
  radius: 14,
  /** Pause (s) après le lancement d'un sort : le perso s'arrête net, même en tenant ZQSD. */
  castPause: 0.25,
  boltSpeed: 640,
  /** Secondes sans coup donné ni reçu avant la régénération rapide. */
  combatTime: 5,
  respawnDelay: 3,
  /** Part de l'XP du niveau perdue à la mort. */
  deathXpLoss: 0.05,
  /** Saut (Espace) : vitesse verticale au départ et gravité (unités / s, / s²) : ~120 de haut (v² / 2g), ~0,9 s en l'air. */
  jumpSpeed: 537,
  /** « Coyote time » (s) : on peut encore sauter ce temps après avoir quitté un bord en marchant. */
  coyoteTime: 0.12,
  gravity: 1200,
  critChance: 0.1,
  critMul: 1.5,
} as const;

/** Réglages de test : mettre à false pour retrouver le jeu normal. */
export const CHEATS = {
  /** Les sorts ne coûtent pas de mana. */
  infiniteMana: true,
  /** Les coups des mobs s'affichent mais n'enlèvent pas de PV. */
  infiniteHp: false,
} as const;

/**
 * Caméra en orbite façon Flyff : clic droit maintenu = tourner autour du mage, molette = distance.
 * `yaw` 0 = caméra au sud qui regarde le nord ; `pitch` = angle au-dessus de l'horizon (radians).
 */
export const CAMERA = {
  fov: 40,
  distance: 760,
  minDistance: 260,
  maxDistance: 1500,
  /** Facteur de distance par cran de molette. */
  zoomStep: 1.12,
  pitch: 0.82,
  minPitch: 0.06,
  /** Sous cet angle, la caméra lève le regard vers le ciel (part de la distance ajoutée à la hauteur visée). */
  skyLookBelow: 0.5,
  skyLook: 0.42,
  maxPitch: 1.35,
  /** Radians par pixel de glissement (clic droit). */
  rotateSpeed: 0.006,
  /** Lissage de la rotation et du zoom : part de l'écart rattrapée par seconde (plus grand = plus réactif). */
  rotateSmooth: 14,
  zoomSmooth: 10,
  /** Hauteur du point visé au-dessus des pieds du mage. */
  lookHeight: 34,
} as const;

export const COLORS = {
  bg: 0x10160f,
  panel: 0x1f3266,
  panelEdge: 0xf2b632,
  /** Contour bleu nuit de l'interface (cadres, barres, textes). */
  outline: 0x0e1a3a,
  hp: 0xf0434a,
  mp: 0x3aa0ff,
  xp: 0xffcf3a,
  target: 0xff5a5a,
  hover: 0xffe08a,
} as const;
