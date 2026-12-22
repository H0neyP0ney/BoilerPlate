/** Réglages globaux du jeu (monde, joueur, couleurs). */

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Arial, sans-serif';

/** Carte : 1 unité 3D = 1 px de l'ancienne version 2D (tuiles de 32). */
export const TILE = 32;
export const MAP_COLS = 112;
export const MAP_ROWS = 112;
export const WORLD_W = TILE * MAP_COLS; // 3584
export const WORLD_H = TILE * MAP_ROWS; // 3584

/**
 * Carte en île : le village au centre, une prairie autour, puis une couronne de forêt jusqu'à la plage ; océan tout
 * autour. Le rivage est un cercle déformé (`coastR`) ; le joueur peut entrer un peu dans l'eau, pas plus loin.
 */
export const CENTER = { x: WORLD_W / 2, y: WORLD_H / 2 };
/** Rayon moyen de l'île (avant les vagues et les caps de `COAST`). */
export const MAP_R = 1700;
/**
 * Forme du rivage : `waves` = [nombre de bosses sur le tour, amplitude, phase] (le cercle ondule), `capes` =
 * [angle, avancée, largeur angulaire] (bouts de terre qui avancent dans la mer, angle mesuré de +x vers +y).
 * Somme de sinus et de gaussiennes : recopiée telle quelle dans le shader de l'océan (`render/sky.ts`).
 */
export const COAST = {
  waves: [
    [3, 60, 0.7],
    [5, 40, 2.1],
    [8, 25, 4.0],
  ] as [number, number, number][],
  capes: [
    [2.35, 330, 0.22],
    [5.6, 260, 0.2],
    [3.95, 190, 0.18],
  ] as [number, number, number][],
};

/** Distance du centre au rivage dans la direction `a` (radians, de +x vers +y). */
export function coastR(a: number): number {
  let r = MAP_R;
  for (const [n, amp, ph] of COAST.waves) r += amp * Math.sin(n * a + ph);
  for (const [ca, amp, w] of COAST.capes) {
    // écart d'angle ramené à [-π, π]
    const d = Math.atan2(Math.sin(a - ca), Math.cos(a - ca));
    r += amp * Math.exp(-((d / w) ** 2));
  }
  return r;
}

/**
 * Mer autour de l'île : surface de l'eau (sous le niveau 0 de l'île), fond, plage. `beach` : distance au rivage où
 * le sol commence à descendre (pente `slope`) : l'eau arrive vers `beach - (0 - surface) / slope` ≈ 57 unités du
 * rivage ; `reach` : le centre du perso s'arrête à `reach` unités au-delà du rivage (eau jusqu'aux mollets).
 */
export const SEA = { surface: -4, floor: -60, beach: 90, slope: 0.12, reach: 10 } as const;
/** Rayon moyen de la frontière prairie → forêt (rendue irrégulière par du bruit). */
export const FOREST_R = 1080;

/** Camp de départ (point de réapparition) : au centre du village. */
export const CAMP = { x: CENTER.x, y: CENTER.y };

/** Chemin de terre qui traverse la carte d'ouest en est en passant par le village, jusqu'au cœur de la forêt. */
export const PATH: [number, number][] = [
  [CENTER.x - 1560, CENTER.y + 30],
  [CENTER.x - 1100, CENTER.y - 70],
  [CENTER.x - 560, CENTER.y + 60],
  [CENTER.x, CENTER.y],
  [CENTER.x + 520, CENTER.y + 70],
  [CENTER.x + 1000, CENTER.y - 60],
  [CENTER.x + 1520, CENTER.y + 20],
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
