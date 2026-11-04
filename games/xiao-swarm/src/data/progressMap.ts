/**
 * Carte de progression (`ProgressMapScene`, composant `ProgressMap` de l'engine) : 10 niveaux. Remplacer les assets : `docs/CARTE_PROGRESSION.md`.
 *
 * Deux calques : le fond `ui/map/bg.webp` (sans chemin ni nœuds, recadré pour couvrir l'écran, portrait compris) et le calque des nœuds,
 * mis à l'échelle et centré dans la zone libre de l'écran. Coordonnées du calque = px de la maquette paysage
 * `art-src/progress_map_landscape.png` (1672 × 941) : seules les positions relatives comptent.
 * Visuels : `ui/map/node_<n>_<done|current|locked>.png` (n = 1 à 10, 10 = boss), clés `ui_map_node_<n>_<état>`.
 * Pour l'instant un niveau ne change rien à la run : son numéro est seulement mémorisé (`settings.mapLevel`).
 */
export const MAP_LEVELS = 10;
export const MAP_NODE_STATES = ['done', 'current', 'locked'] as const;
export type MapNodeState = (typeof MAP_NODE_STATES)[number];

export interface MapNodeDef {
  /** Centre du socle sur le calque : accroche de l'image, du chemin en pointillés et du halo. */
  x: number;
  y: number;
  /** Où se trouve le centre du socle DANS l'image du nœud (fractions de sa largeur et de sa hauteur). À régler quand l'image change (`?mapdebug=1` aide). */
  anchor: { x: number; y: number };
  /** Échelle de l'image du nœud sur le calque (1 = taille du fichier). À régler si la nouvelle image n'a pas la même résolution. */
  scale: number;
  /** Rayon de la zone de clic et décalage vertical de son centre (négatif : remonte pour couvrir l'icône posée sur le socle). */
  r: number;
  clickDy: number;
  /** Demi-axes du socle (halo du niveau en cours, halo de survol). */
  halo: { rx: number; ry: number };
  /** Bas de la flèche du niveau en cours. */
  markerY: number;
}

/** Échelle commune à tous les nœuds (multiplie `scale`) : pratique si toute la planche finale est à une autre résolution. */
export const MAP_NODE_SCALE = 0.68; // planche des pastilles (socle ~150 px) ramenée à la taille des nœuds de la maquette (~100 px)

export const MAP_NODES: MapNodeDef[] = [
  // nchor des nœuds 1 à 9 : sortie de python tools/slice-map-nodes.py (planche art-src/progress_map_nodes.png)
  { x: 838, y: 840, anchor: { x: 0.501, y: 0.46 }, scale: 1, r: 58, clickDy: 0, halo: { rx: 56, ry: 36 }, markerY: 798 }, // 1
  { x: 770, y: 675, anchor: { x: 0.501, y: 0.457 }, scale: 1, r: 55, clickDy: 0, halo: { rx: 54, ry: 34 }, markerY: 633 }, // 2
  { x: 965, y: 650, anchor: { x: 0.509, y: 0.734 }, scale: 1, r: 72, clickDy: -34, halo: { rx: 58, ry: 32 }, markerY: 548 }, // 3 (œuf)
  { x: 755, y: 575, anchor: { x: 0.515, y: 0.717 }, scale: 1, r: 72, clickDy: -32, halo: { rx: 58, ry: 32 }, markerY: 474 }, // 4 (canon)
  { x: 962, y: 500, anchor: { x: 0.501, y: 0.457 }, scale: 1, r: 55, clickDy: 0, halo: { rx: 54, ry: 34 }, markerY: 458 }, // 5
  { x: 792, y: 455, anchor: { x: 0.495, y: 0.717 }, scale: 1, r: 68, clickDy: -29, halo: { rx: 56, ry: 30 }, markerY: 364 }, // 6 (alien)
  { x: 937, y: 382, anchor: { x: 0.488, y: 0.709 }, scale: 1, r: 66, clickDy: -27, halo: { rx: 48, ry: 28 }, markerY: 294 }, // 7 (capsule)
  { x: 743, y: 296, anchor: { x: 0.501, y: 0.457 }, scale: 1, r: 55, clickDy: 0, halo: { rx: 54, ry: 34 }, markerY: 254 }, // 8
  { x: 877, y: 228, anchor: { x: 0.496, y: 0.676 }, scale: 1, r: 64, clickDy: -24, halo: { rx: 56, ry: 30 }, markerY: 140 }, // 9 (portail)  // boss : pas sur la planche, visuel PROVISOIRE découpé de la maquette (python tools/slice-progress-map.py), à l'échelle de la maquette
  { x: 838, y: 95, anchor: { x: 0.503, y: 0.604 }, scale: 1.47, r: 95, clickDy: -15, halo: { rx: 90, ry: 50 }, markerY: 14 }, // 10 : BOSS
];
/** Clé de texture du visuel du nœud `i` (0 à 9) dans l'état donné. */
export const mapNodeKey = (i: number, state: MapNodeState): string => `ui_map_node_${i + 1}_${state}`;

/** Point du fond gardé au centre de l'écran quand il est recadré (portrait : le centre de la planète). */
export const MAP_BG_FOCUS = { x: 0.5, y: 0.55 };

/** Survol d'un nœud débloqué (souris) : lueur qui épouse le contour de la pastille (couleur, opacité, étalement en px de l'image, densité) et grossissement. */
export const MAP_HOVER = { color: 0xfff1a8, alpha: 1, blur: 20, strength: 3, scale: 1.06 };

/** Chemin : pointillés bleus entre les niveaux à venir, trait bleu plein pour le chemin conquis (tronçons qui partent d'un niveau terminé). */
export const MAP_PATH = { color: 0x8fe3ff, glow: 0x2fa8ff, doneColor: 0x8fe3ff, doneGlow: 0x2fa8ff, doneSolid: true };
