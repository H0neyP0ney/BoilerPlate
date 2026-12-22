import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  RepeatWrapping,
  AdditiveBlending,
  Color,
  MeshBasicMaterial,
  PointLight,
  CanvasTexture,
  CircleGeometry,
  Sprite,
  SpriteMaterial,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  type Material,
  Matrix4,
  Mesh,
  type MeshToonMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import type { MobSpecies } from '../data/mobs';
import type { PropKind } from '../game/World';
import { FONT } from '../config';
import { toon } from './toon';

/**
 * Modèles 3D low-poly fabriqués par le code à partir de formes simples (PROVISOIRES : liste dans README.md
 * § Assets provisoires). Tout modèle a ses pieds en y = 0 et regarde vers +z.
 */

// ---------------------------------------------------------------- matériaux et pièces

const matCache = new Map<string, MeshToonMaterial>();

/** Matériau toon partagé (cel shading, lisse par défaut). */
export function mat(color: number, opts: { flat?: boolean; emissive?: number; side?: 'double' } = {}): MeshToonMaterial {
  const flat = opts.flat ?? false;
  const key = `${color}|${flat}|${opts.emissive ?? 0}|${opts.side ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = toon(color, { flat, emissive: opts.emissive, side: opts.side });
    matCache.set(key, m);
  }
  return m;
}

/** Une pièce d'un modèle de décor : géométrie, matériau et placement dans le modèle. */
export interface Part {
  geo: BufferGeometry;
  mat: Material;
  m: Matrix4;
  /** Projette une ombre (défaut : oui). */
  cast: boolean;
}

type V3 = [number, number, number];

function matrix(pos: V3, rot: V3 = [0, 0, 0], scale: V3 | number = 1): Matrix4 {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(s[0], s[1], s[2]));
}

function P(geo: BufferGeometry, m: Material | number, pos: V3, rot?: V3, scale?: V3 | number, cast = true): Part {
  return { geo, mat: typeof m === 'number' ? mat(m) : m, m: matrix(pos, rot, scale), cast };
}

/** Prisme triangulaire (toits) : base de demi-largeur `half`, hauteur `h`, faîte le long de z, longueur `len`. */
function prism(half: number, h: number, len: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-half, 0);
  s.lineTo(half, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  return g;
}

const ico = (r: number, d = 1): BufferGeometry => new IcosahedronGeometry(r, d);
const cyl = (rt: number, rb: number, h: number, seg = 8): BufferGeometry => new CylinderGeometry(rt, rb, h, seg);
const box = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);
const cone = (r: number, h: number, seg = 8): BufferGeometry => new ConeGeometry(r, h, seg);
const sph = (r: number, w = 10, h = 8): BufferGeometry => new SphereGeometry(r, w, h);

// ---------------------------------------------------------------- décor

const WOOD = 0x9b6b3f;
const WOOD_DARK = 0x6e4526;
const WOOD_LIGHT = 0xc08a4f;
const STONE = 0x9ea7b0;
const ROOF = 0x3f78d8;
const GOLD = 0xf2c24a;

function tree(trunk: number, crowns: [number, V3, number][], trunkH: number, trunkR: number): Part[] {
  // houppier en boules lisses un peu aplaties (masses de feuillage rondes, façon manga)
  return [P(cyl(trunkR * 0.6, trunkR * 1.15, trunkH, 10), trunk, [0, trunkH / 2, 0]), ...crowns.map(([r, pos, c]) => P(ico(r, 3), c, pos, [0, 0, 0], [1.08, 0.86, 1.08]))];
}

function house(w: number, wallH: number, roof: number): Part[] {
  const d = 102;
  const z = -50;
  const parts: Part[] = [
    P(box(w + 10, 14, d + 10), STONE, [0, 7, z]),
    P(box(w, wallH, d), 0xf4e6c8, [0, 14 + wallH / 2, z]),
    P(prism(d / 2 + 12, 58, w + 24), roof, [0, 14 + wallH, z], [0, Math.PI / 2, 0]),
    P(box(w + 22, 4, 6), 0x2e5fb0, [0, 14 + wallH + 1, z + d / 2 + 10]),
    P(box(16, 40, 16), 0xa0a8b2, [w * 0.28, 14 + wallH + 40, z - 22]),
    // porte
    P(box(30, 46, 4), 0x8a4f2a, [0, 37, 2]),
    P(box(36, 4, 5), WOOD_DARK, [0, 61, 2.5]),
    P(sph(1.8, 6, 4), GOLD, [9, 37, 4.5]),
  ];
  // poutres de façade
  const n = Math.max(2, Math.round(w / 60));
  for (let i = 0; i <= n; i++) parts.push(P(box(7, wallH, 4), 0x7a4b2a, [-w / 2 + (w * i) / n, 14 + wallH / 2, 1.5]));
  parts.push(P(box(w, 6, 4), 0x7a4b2a, [0, 14 + wallH * 0.78, 1.6]));
  // fenêtres avec jardinières
  for (const sx of [-1, 1]) {
    const x = sx * w * 0.3;
    const y = 14 + wallH * 0.5;
    parts.push(P(box(32, 28, 2), 0xffffff, [x, y, 1.5]));
    parts.push(P(box(26, 22, 3), mat(0x6fb8ff, { emissive: 0x16304a }), [x, y, 2]));
    parts.push(P(box(30, 6, 8), WOOD, [x, y - 15, 4]));
    for (let i = 0; i < 5; i++) parts.push(P(sph(3.2, 6, 5), [0xff6f91, 0xffd34f, 0xff4f5a, 0xffffff, 0xff9ad0][i], [x - 12 + i * 6, y - 10, 5]));
  }
  // fenêtre côté (pignon)
  parts.push(P(box(3, 22, 22), mat(0x6fb8ff, { emissive: 0x16304a }), [w / 2 + 1, 14 + wallH * 0.55, z]));
  parts.push(P(box(3, 22, 22), mat(0x6fb8ff, { emissive: 0x16304a }), [-w / 2 - 1, 14 + wallH * 0.55, z]));
  return parts;
}

function signTexture(): Material {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b07a45';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#6e4526';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3a2412';
  ctx.fillText('Forest →', 128, 42);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return toon(0xffffff, { map: t });
}

function wheatParts(): Part[] {
  const parts: Part[] = [P(ico(6, 0), 0x8fb84a, [0, 2, 0], [0, 0, 0], [1, 0.5, 1])];
  const spots: [number, number, number][] = [[0, 0, 0], [5, 3, 0.15], [-5, 2, -0.15], [2, -5, 0.1], [-3, -4, -0.1]];
  for (const [x, z, tilt] of spots) {
    const h = 26 + (x + z) * 0.6;
    parts.push(P(cyl(0.8, 0.9, h, 4), 0xd8b04a, [x, h / 2, z], [tilt, 0, tilt]));
    parts.push(P(cone(2.6, 9, 5), 0xf2c94e, [x + tilt * h, h + 2, z + tilt * h * 0.3], [Math.PI, 0, 0]));
  }
  return parts;
}

/** Touffe de roseaux au bord de l'étang : tiges fines inclinées, feuilles en lames, quelques massettes brunes. */
function reedParts(): Part[] {
  const parts: Part[] = [];
  const stems: [number, number, number, number][] = [[0, 0, 0, 1], [4, 2, 0.12, 0.85], [-4, 1, -0.14, 0.9], [1, -4, 0.08, 0.75], [-2, 4, -0.1, 0.8], [5, -2, 0.2, 0.7]];
  stems.forEach(([x, z, tilt, k], i) => {
    const h = 34 * k;
    parts.push(P(cyl(0.55, 0.9, h, 4), i % 2 ? 0x4f9a36 : 0x3f8a2e, [x + tilt * h * 0.5, h / 2, z], [0, 0, -tilt], 1, false));
    // massette (épi brun) en haut d'une tige sur deux
    if (i % 2 === 0) parts.push(P(cyl(1.5, 1.5, 7, 6), 0x7a4a26, [x + tilt * h, h - 2, z], [0, 0, -tilt], 1, false));
  });
  // feuilles : lames plates qui s'écartent du pied
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const h = 22 + (i % 3) * 5;
    parts.push(P(cone(1.8, h, 3), i % 2 ? 0x5fae3e : 0x468f30, [Math.cos(a) * 3, h / 2, Math.sin(a) * 3], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], [1, 1, 0.25], false));
  }
  return parts;
}

let PROP_PARTS: Record<PropKind, Part[]> | null = null;

/** Pièces de chaque sorte d'objet du décor (affichées en `InstancedMesh`, une par pièce). */
export function propParts(): Record<PropKind, Part[]> {
  if (PROP_PARTS) return PROP_PARTS;
  const berries = [[-6, 18, 12], [8, 15, 11], [2, 22, 9]].map((p) => P(sph(2.2, 6, 4), 0xe0384a, p as V3));
  PROP_PARTS = {
    tree_oak: tree(0x9a6238, [[40, [0, 78, 0], 0x3fa858], [30, [-28, 66, 8], 0x34984f], [28, [26, 68, -8], 0x45b25c], [26, [6, 102, 4], 0x62c868], [20, [-14, 94, -14], 0x52bc60], [18, [22, 90, 14], 0x74d470]], 50, 10),
    tree_dark: tree(0x6e4428, [[42, [0, 88, 0], 0x2a8658], [32, [-28, 72, 6], 0x237a50], [32, [26, 76, -8], 0x2f9060], [26, [0, 116, 0], 0x3fa26a], [20, [-16, 106, 12], 0x359a64]], 56, 11),
    tree_pine: [
      P(cyl(5, 7, 30, 6), 0x6e4526, [0, 15, 0]),
      P(cone(38, 48, 14), 0x238a5e, [0, 52, 0]),
      P(cone(30, 42, 14), 0x2c9a68, [0, 80, 0]),
      P(cone(20, 36, 14), 0x38aa72, [0, 106, 0]),
    ],
    bush: [P(ico(18, 3), 0x3fa858, [0, 13, 0], [0, 0, 0], [1, 0.8, 1]), P(ico(13, 3), 0x52bc60, [-13, 9, 5]), P(ico(12, 3), 0x34984f, [12, 9, -4]), ...berries],
    rock: [P(new DodecahedronGeometry(16, 0), 0x9aa3ad, [0, 7, 0], [0.3, 0.5, 0.1], [1, 0.7, 0.9])],
    rock_big: [
      P(new DodecahedronGeometry(30, 0), 0x8d96a1, [0, 14, 0], [0.2, 0.4, 0.1], [1, 0.65, 0.9]),
      P(new DodecahedronGeometry(16, 0), 0xa7b0ba, [26, 7, 12], [0.5, 1, 0.2], [1, 0.7, 1]),
      P(ico(12, 0), 0x6aa84a, [-8, 30, 2], [0, 0, 0], [1.2, 0.35, 1]),
    ],
    mushroom: [
      P(cyl(3, 4, 10, 6), 0xf4ead8, [0, 5, 0]),
      P(new SphereGeometry(9, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xe0483a, [0, 9, 0]),
      P(sph(1.6, 5, 4), 0xffffff, [4, 15, 3]),
      P(sph(1.6, 5, 4), 0xffffff, [-4, 14, -4]),
      P(sph(1.4, 5, 4), 0xffffff, [-2, 16.5, 4]),
      P(cyl(2, 2.5, 6, 6), 0xf4ead8, [10, 3, 6]),
      P(new SphereGeometry(5.5, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xe0483a, [10, 6, 6]),
    ],
    stump: [P(cyl(13, 15, 14, 8), 0x8a5a33, [0, 7, 0]), P(cyl(11.5, 11.5, 1, 8), 0xd9b27a, [0, 14.5, 0])],
    campfire: [
      ...Array.from({ length: 8 }, (_, i) => P(new DodecahedronGeometry(5, 0), 0x8d96a1, [Math.cos((i * Math.PI) / 4) * 17, 3, Math.sin((i * Math.PI) / 4) * 17], [i, i * 2, 0])),
      P(cyl(3, 3, 30, 6), WOOD_DARK, [0, 5, 0], [Math.PI / 2, 0.4, 0]),
      P(cyl(3, 3, 30, 6), WOOD_DARK, [0, 5, 0], [Math.PI / 2, -0.8, 0]),
      P(cyl(3, 3, 28, 6), WOOD, [0, 6, 0], [Math.PI / 2, 1.6, 0]),
    ],
    sign: [P(cyl(3, 3, 46, 6), WOOD_DARK, [0, 23, 0]), P(box(58, 20, 4), signTexture(), [0, 40, 2.5])],
    house_a: house(176, 74, ROOF),
    house_b: house(140, 96, 0x2f66c4),
    stall: [
      P(box(130, 28, 30), WOOD_LIGHT, [0, 14, -24]),
      P(box(132, 4, 32), WOOD_DARK, [0, 29, -24]),
      ...[-62, 62].flatMap((x) => [P(cyl(3, 3, 72, 6), WOOD_DARK, [x, 36, -6]), P(cyl(3, 3, 84, 6), WOOD_DARK, [x, 42, -46])]),
      ...Array.from({ length: 6 }, (_, i) => P(box(23, 3, 52), i % 2 ? 0xffffff : 0xe2483c, [-57.5 + i * 23, 76, -26], [0.28, 0, 0])),
      ...[[-40, 0xe0384a], [-28, 0xff9a2a], [-14, 0xe0384a], [2, 0x7cc84a], [18, 0xffd34f], [34, 0xff9a2a], [46, 0x7cc84a]].map(([x, c], i) =>
        P(sph(5.5, 8, 6), c, [x, 35, -22 + (i % 2) * 8]),
      ),
    ],
    barrel: [
      P(cyl(11, 11, 26, 10), 0xa8743f, [0, 13, 0]),
      P(cyl(12, 12, 3, 10), 0x4a3424, [0, 5, 0]),
      P(cyl(12, 12, 3, 10), 0x4a3424, [0, 21, 0]),
      P(cyl(9.5, 9.5, 1, 10), 0xc99a62, [0, 26.2, 0]),
    ],
    crate: [
      P(box(24, 24, 24), WOOD_LIGHT, [0, 12, 0]),
      P(box(25, 3, 25), WOOD_DARK, [0, 1.5, 0]),
      // cerclage du haut et montants un peu sous le dessus de la caisse : aucune face au même niveau (sinon z-fighting)
      P(box(25, 3, 25), WOOD_DARK, [0, 22.1, 0]),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => P(box(3, 23.2, 3), WOOD_DARK, [x * 11.5, 11.6, z * 11.5])),
    ],
    lantern: [
      P(cyl(2.5, 3, 58, 6), 0x3a3a48, [0, 29, 0]),
      P(box(16, 2, 2), 0x3a3a48, [7, 57, 0]),
      P(box(9, 12, 9), mat(0xffd36a, { emissive: 0xffa020 }), [13, 49, 0], undefined, undefined, false),
      P(cone(7.5, 6, 4), 0x3a3a48, [13, 58, 0], [0, Math.PI / 4, 0]),
    ],
    banner: [
      P(cyl(2.5, 2.5, 96, 6), WOOD_DARK, [0, 48, 0]),
      P(sph(4, 8, 6), GOLD, [0, 98, 0]),
      P(cyl(1.5, 1.5, 38, 5), WOOD_DARK, [0, 90, 2], [0, 0, Math.PI / 2]),
      P(box(34, 58, 1.5), mat(0x2f62c8, { side: 'double' }), [0, 60, 3]),
      P(box(34, 4, 2), GOLD, [0, 32, 3]),
      P(box(34, 4, 2), GOLD, [0, 88, 3]),
      P(new OctahedronGeometry(7, 0), GOLD, [0, 62, 4], [0, 0, 0], [1, 1.3, 0.3]),
    ],
    fence: [
      P(box(64, 4, 3), 0xb98a55, [0, 14, 0]),
      P(box(64, 4, 3), 0xb98a55, [0, 26, 0]),
      P(box(6, 34, 6), WOOD, [-30, 17, 0]),
      P(box(6, 34, 6), WOOD, [30, 17, 0]),
    ],
    well: [
      P(cyl(24, 26, 20, 12), STONE, [0, 10, 0]),
      P(cyl(19.5, 19.5, 1, 12), mat(0x3a7fd8, { emissive: 0x0a2040 }), [0, 20.2, 0], undefined, undefined, false),
      P(box(4, 52, 4), WOOD_DARK, [-22, 36, 0]),
      P(box(4, 52, 4), WOOD_DARK, [22, 36, 0]),
      P(cyl(1.8, 1.8, 46, 6), WOOD, [0, 52, 0], [0, 0, Math.PI / 2]),
      P(prism(30, 18, 58), ROOF, [0, 60, 0], [0, Math.PI / 2, 0]),
      P(cyl(5, 4, 8, 8), WOOD_LIGHT, [0, 34, 0]),
    ],
    wheat: wheatParts(),
    reed: reedParts(),
    hay: [P(cyl(16, 16, 30, 10), 0xe6c35a, [0, 16, 0], [0, 0, Math.PI / 2]), P(cyl(16.5, 16.5, 3, 10), 0xc9a040, [0, 16, 0], [0, 0, Math.PI / 2])],
  };
  return PROP_PARTS;
}

// ---------------------------------------------------------------- personnages

/** Matériau propre à un personnage (couleurs modifiables sans toucher au reste du monde). */
function own(color: number, emissive = 0, flat = false): MeshToonMaterial {
  return toon(color, { emissive, flat });
}

function add(parent: Object3D, geo: BufferGeometry, m: Material, pos: V3, rot: V3 = [0, 0, 0], scale: V3 | number = 1): Mesh {
  const mesh = new Mesh(geo, m);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  if (typeof scale === 'number') mesh.scale.setScalar(scale);
  else mesh.scale.set(...scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Articulations du mage (index 0 = côté gauche du perso, +x, qui tient le livre ; 1 = côté droit, -x, le bâton). */
export interface MageRig {
  hips: Group;
  torso: Group;
  head: Group;
  legs: [Group, Group];
  knees: [Group, Group];
  arms: [Group, Group];
  elbows: [Group, Group];
  /** Deux longues mèches, chacune en 3 segments qui ondulent. */
  tails: [Group[], Group[]];
  /** Bâton (mage) ou épée de la main droite (Blade). */
  staff: Group;
  /** Blade : épée de la main gauche. */
  offhand?: Group;
}

export interface MageModel {
  root: Group;
  /** Corps animé (balancement, téléportation) ; `root` reste aux pieds. */
  body: Group;
  rig: MageRig;
  /** Orbe du bâton (départ des sorts). */
  tip: Object3D;
  /** Flamme bleue sur l'orbe (cônes additifs) et sa lumière. */
  flame: Mesh[];
  light: PointLight;
  materials: MeshToonMaterial[];
}

/** Flamme de l'orbe : couleurs (plus claires que le blanc pour le bloom) et lumière bleue. */
export const STAFF_FLAME = { colors: [0x1f5cff, 0x3fa0ff, 0xc8ecff], boost: [0.9, 1.05, 1.3], light: 0x4a9cff, intensity: 1600, range: 200 };

const cap = (r: number, len: number): BufferGeometry => new CapsuleGeometry(r, len, 8, 20);
/** Versions plus fines (perso du joueur, vu de près). */
const hsph = (r: number, w = 10, h = 8): BufferGeometry => new SphereGeometry(r, Math.max(w * 2, 20), Math.max(h * 2, 14));
const hcyl = (rt: number, rb: number, h: number, seg = 8): BufferGeometry => new CylinderGeometry(rt, rb, h, Math.max(seg * 2, 16));

/**
 * Tête façon anime, faite de plusieurs formes : un volume principal construit par PROFILS (ci-dessous), un nez en
 * petit coin et deux oreilles (`faceParts`). Les UV de sphère sont gardés : le visage peint (`faceTexture`) suit.
 *
 * `HEAD_PROFILE` : une ligne par hauteur `v` (1 = sommet du crâne, 0 = hauteur des yeux, -1 = dessous de la mâchoire),
 * avec à cette hauteur la distance à l'axe de la tête vers l'avant (visage), sur le côté (joue) et vers l'arrière
 * (crâne). Tête de chibi : presque une boule, joues rebondies un peu SOUS les yeux (plus larges que le front), bas
 * du visage court et menton tout rond qui n'avance pas.
 */
const HEAD_R = 12.5;
const HEAD_PROFILE: [v: number, front: number, side: number, back: number][] = [
  [1, 0, 0, 0],
  [0.92, 5, 5.1, 5.2],
  [0.8, 7.6, 7.7, 7.8],
  [0.5, 11, 11.2, 11.3],
  [0.25, 12, 12.4, 12.8],
  [0, 12.2, 12.8, 13.2],
  [-0.2, 12.1, 13.1, 12.9],
  [-0.4, 11.7, 12.7, 12],
  [-0.58, 10.7, 11.2, 10.4],
  [-0.74, 8.9, 8.8, 8],
  [-0.87, 6.3, 5.9, 5.4],
  [-0.95, 3.6, 3.3, 3],
  [-1, 0, 0, 0],
];
/** Allongement du bas du visage (< 1 = visage court), et forme des coupes horizontales (2 = ellipse, plus = visage plus plat et carré). */
const HEAD_SHAPE = { long: 0.9, frontPower: 2.1, backPower: 2 };

/** Rayons (avant, côté, arrière) à la hauteur `v`, interpolés en douceur entre les lignes du profil. */
function headRadii(v: number): [number, number, number] {
  const P = HEAD_PROFILE;
  let i = 0;
  while (i < P.length - 2 && v < P[i + 1][0]) i++;
  const k = Math.min(1, Math.max(0, (P[i][0] - v) / (P[i][0] - P[i + 1][0])));
  // Catmull-Rom entre les lignes i et i + 1 (voisines en tangentes) : pas de facettes entre deux hauteurs
  const p0 = P[Math.max(0, i - 1)];
  const p3 = P[Math.min(P.length - 1, i + 2)];
  const cr = (c: 1 | 2 | 3): number => {
    const a = p0[c];
    const b = P[i][c];
    const d = P[i + 1][c];
    const e = p3[c];
    return Math.max(0, 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k));
  };
  return [cr(1), cr(2), cr(3)];
}

function headGeometry(): BufferGeometry {
  const g = new SphereGeometry(HEAD_R, 64, 56);
  const p = g.attributes.position;
  const d = new Vector3();
  for (let i = 0; i < p.count; i++) {
    d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    const v = d.y;
    const [front, side, back] = headRadii(v);
    const h = Math.hypot(d.x, d.z) || 1;
    const cx = Math.abs(d.x / h);
    const cz = Math.abs(d.z / h);
    // coupe horizontale : super-ellipse entre le rayon de côté et celui de devant (ou de derrière)
    const fwd = d.z >= 0;
    const n = fwd ? HEAD_SHAPE.frontPower : HEAD_SHAPE.backPower;
    const depth = fwd ? front : back;
    const R = side > 0 && depth > 0 ? ((cx / side) ** n + (cz / depth) ** n) ** (-1 / n) : 0;
    p.setXYZ(i, (d.x / h) * R, v * HEAD_R * (v < 0 ? HEAD_SHAPE.long : 1), (d.z / h) * R);
  }
  g.computeVertexNormals();
  return g;
}

/** Formes ajoutées sur la tête (centre du crâne en (0, 11, 0)) : nez en petit coin retroussé, oreilles. */
function faceParts(head: Object3D, skin: Material, shade: Material): void {
  const y = (v: number): number => 11 + v * HEAD_R * (v < 0 ? HEAD_SHAPE.long : 1);
  // nez : toute petite bille à peine sortie du visage (chibi)
  const noseV = -0.36;
  add(head, hsph(0.9, 10, 8), skin, [0, y(noseV), headRadii(noseV)[0] - 0.35], [0, 0, 0], [1.2, 0.85, 0.9]);
  // oreilles : pavillon aplati, un peu en arrière, creux plus sombre
  for (const s of [-1, 1]) {
    const ear = joint(head, [s * (headRadii(-0.12)[1] - 0.5), y(-0.16), -1.6], [0, s * 0.5, s * 0.16]);
    add(ear, hsph(2.7, 12, 10), skin, [0, 0, 0], [0, 0, 0], [0.5, 1.2, 0.85]);
    add(ear, hsph(1.5, 10, 8), shade, [s * 0.75, -0.2, 0.25], [0, 0, 0], [0.4, 1.15, 0.75]);
  }
}

/**
 * Grosse mèche plate posée sur la tête (centre du crâne en (0, 11, 0)) : part de l'angle `a0` (0 = devant) à la
 * hauteur `e0` (radians au-dessus de l'équateur) et finit en pointe à (`a1`, `e1`). Large de `w`, épaisse de `th`.
 */
function lock(head: Object3D, m: Material, a0: number, e0: number, a1: number, e1: number, w: number, th = 1.5, r = 13): Mesh {
  // ruban bombé qui suit la courbe du crâne (une arête centrale relevée de `th`), large en haut, en pointe en bas
  const N = 8;
  const at = (a: number, e: number, rr: number): Vector3 => new Vector3(Math.sin(a) * Math.cos(e) * rr, 11 + Math.sin(e) * rr, Math.cos(a) * Math.cos(e) * rr);
  const C = new Vector3(0, 11, 0);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = a0 + (a1 - a0) * u;
    const e = e0 + (e1 - e0) * u;
    // la pointe se décolle un peu du visage
    const c = at(a, e, r + u * u * 1.2);
    const next = at(a0 + (a1 - a0) * (u + 0.02), e0 + (e1 - e0) * (u + 0.02), r);
    const n = c.clone().sub(C).normalize();
    const side = next.sub(c).cross(n).normalize();
    const half = (w / 2) * Math.min(1, 0.6 + u * 2) * (1 - u) ** 0.65;
    const l = c.clone().addScaledVector(side, half).addScaledVector(n, -0.4);
    const mid = c.clone().addScaledVector(n, th * (1 - u * 0.6));
    const rgt = c.clone().addScaledVector(side, -half).addScaledVector(n, -0.4);
    pos.push(l.x, l.y, l.z, mid.x, mid.y, mid.z, rgt.x, rgt.y, rgt.z);
    if (i === N) break;
    const k = i * 3;
    idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return add(head, g, m, [0, 0, 0]);
}

function joint(parent: Object3D, pos: V3, rot: V3 = [0, 0, 0]): Group {
  const g = new Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  parent.add(g);
  return g;
}

/**
 * Visage manga peint sur la sphère de la tête (projection équirectangulaire : le devant, +z, est à u = 0,25) :
 * grands yeux dorés (cils épais, iris en dégradé, gros reflets), petite bouche ouverte, joues roses.
 */
/** Couleurs du visage : iris (du clair au sombre), contour de l'iris, sourcils, bouche (fermée : trait). */
interface FacePalette {
  iris: [string, string, string, string];
  irisLine: string;
  brow: string;
  /** Bouche ouverte en sourire (mage) ou petit trait décidé (Blade). */
  smile: boolean;
  blush: number;
  /** Mage : yeux plus grands, étoiles dans l'iris, grand sourire ouvert. */
  sparkle?: boolean;
}

const MAGE_FACE: FacePalette = { iris: ['#d8fbff', '#6cc8ff', '#2f6fe0', '#14287a'], irisLine: '#0e2266', brow: '#b4766a', smile: true, blush: 0.85, sparkle: true };
const BLADE_FACE: FacePalette = { iris: ['#ffe2b0', '#ff8a3a', '#c8301e', '#5a0e14'], irisLine: '#3a0a10', brow: '#1a1830', smile: false, blush: 0.35 };

function faceTexture(pal: FacePalette = MAGE_FACE): CanvasTexture {
  const W = 1024;
  const H = 512;
  const K = W / (Math.PI * 2); // pixels par radian (identique en hauteur : H / π)
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffe2d0';
  ctx.fillRect(0, 0, W, H);
  const cx = W * 0.25;
  const at = (lon: number, lat: number): [number, number] => [cx + lon * K, (lat / 180) * H];

  // joues : rose diffus et petits traits obliques
  for (const s of [-1, 1]) {
    // chibi : grosses pommettes rondes, bien roses, juste sous les yeux
    const [x, y] = at(s * 0.7, 117);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 34);
    g.addColorStop(0, `rgba(255,130,155,${Math.min(1, pal.blush * 1.25)})`);
    g.addColorStop(0.55, `rgba(255,140,160,${pal.blush * 0.6})`);
    g.addColorStop(1, 'rgba(255,140,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // yeux : très grands et ronds (chibi), un peu plus bas et écartés, iris en dégradé, cils épais, gros reflets
  for (const s of [-1, 1]) {
    const [x, y] = at(s * 0.43, 103);
    const rx = pal.sparkle ? 38 : 35;
    const ry = pal.sparkle ? 44 : 39;
    const eye = (): void => {
      ctx.beginPath();
      ctx.moveTo(x - rx, y - ry * 0.35);
      ctx.bezierCurveTo(x - rx, y - ry * 1.05, x + rx, y - ry * 1.05, x + rx, y - ry * 0.35);
      ctx.bezierCurveTo(x + rx * 1.02, y + ry * 0.75, x + rx * 0.45, y + ry, x, y + ry);
      ctx.bezierCurveTo(x - rx * 0.45, y + ry, x - rx * 1.02, y + ry * 0.75, x - rx, y - ry * 0.35);
      ctx.closePath();
    };
    ctx.save();
    eye();
    ctx.clip();
    // blanc de l'œil (un liseré sur les bords)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4);
    // iris
    const ix = x + s * 1.5;
    const iy = y + 2;
    const irx = rx * 0.86;
    const iry = ry * 0.96;
    const g = ctx.createRadialGradient(ix, iy + iry * 0.45, 2, ix, iy, iry * 1.05);
    pal.iris.forEach((col, i) => g.addColorStop([0, 0.35, 0.7, 1][i], col));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
    ctx.fill();
    // ombre de la paupière sur le haut de l'iris
    const sh = ctx.createLinearGradient(0, y - ry, 0, y - ry * 0.1);
    sh.addColorStop(0, 'rgba(10,20,70,0.85)');
    sh.addColorStop(1, 'rgba(10,20,70,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry);
    // contour de l'iris et pupille
    ctx.strokeStyle = pal.irisLine;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0a1848';
    ctx.beginPath();
    ctx.ellipse(ix, iy - 2, irx * 0.36, iry * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    // reflets : gros ovale en haut, petit rond en bas, étincelles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ix - s * 9, iy - 15, 10, 12, -0.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ix + s * 10, iy + 17, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [dx, dy, r] of [[s * 12, -4, 2.2], [-s * 4, 22, 1.6]] as const) {
      ctx.beginPath();
      ctx.arc(ix + dx, iy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.sparkle) {
      // éclat clair en bas de l'iris et petites étoiles à quatre branches
      const lo = ctx.createRadialGradient(ix, iy + iry * 0.6, 1, ix, iy + iry * 0.6, irx * 0.8);
      lo.addColorStop(0, 'rgba(190,245,255,0.55)');
      lo.addColorStop(1, 'rgba(190,245,255,0)');
      ctx.fillStyle = lo;
      ctx.fillRect(ix - irx, iy, irx * 2, iry);
      ctx.fillStyle = '#ffffff';
      for (const [dx, dy, r] of [[s * 13, 8, 5], [-s * 12, 10, 3.2], [s * 2, -24, 2.6]] as const) {
        ctx.beginPath();
        ctx.moveTo(ix + dx, iy + dy - r * 2);
        ctx.quadraticCurveTo(ix + dx, iy + dy, ix + dx + r * 2, iy + dy);
        ctx.quadraticCurveTo(ix + dx, iy + dy, ix + dx, iy + dy + r * 2);
        ctx.quadraticCurveTo(ix + dx, iy + dy, ix + dx - r * 2, iy + dy);
        ctx.quadraticCurveTo(ix + dx, iy + dy, ix + dx, iy + dy - r * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // cils du haut : trait épais qui épouse l'œil, trois pointes vers l'extérieur
    ctx.fillStyle = '#24131c';
    ctx.beginPath();
    ctx.moveTo(x - s * (rx + 4), y - ry * 0.2);
    ctx.bezierCurveTo(x - s * rx * 1.05, y - ry * 1.15, x + s * rx * 1.05, y - ry * 1.15, x + s * (rx + 6), y - ry * 0.45);
    ctx.lineTo(x + s * (rx + 20), y - ry * 0.62);
    ctx.lineTo(x + s * (rx + 9), y - ry * 0.3);
    ctx.lineTo(x + s * (rx + 17), y - ry * 0.12);
    ctx.lineTo(x + s * (rx + 4), y - ry * 0.12);
    ctx.bezierCurveTo(x + s * rx * 0.9, y - ry * 0.98, x - s * rx * 0.9, y - ry * 0.98, x - s * (rx - 3), y - ry * 0.12);
    ctx.closePath();
    ctx.fill();
    // petite pointe vers l'intérieur
    ctx.beginPath();
    ctx.moveTo(x - s * (rx - 2), y - ry * 0.3);
    ctx.lineTo(x - s * (rx + 6), y - ry * 0.05);
    ctx.lineTo(x - s * (rx - 6), y - ry * 0.15);
    ctx.closePath();
    ctx.fill();
    // cil du bas, côté extérieur
    ctx.strokeStyle = '#5a2a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + s * rx * 0.9, y + ry * 0.55);
    ctx.quadraticCurveTo(x + s * rx * 0.55, y + ry * 1.02, x + s * rx * 0.05, y + ry * 1.03);
    ctx.stroke();
    // sourcil fin et haut (souvent sous la frange)
    ctx.strokeStyle = pal.brow;
    ctx.lineWidth = pal.smile ? 6 : 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // Blade : sourcils plus épais, froncés (bas vers le nez)
    if (pal.smile) {
      // court et net, légèrement relevé vers l'extérieur
      ctx.moveTo(x - s * 14, y - ry - 13);
      ctx.quadraticCurveTo(x + s * 2, y - ry - 21, x + s * 18, y - ry - 19);
    } else {
      ctx.moveTo(x - s * 18, y - ry - 7);
      ctx.quadraticCurveTo(x + s * 2, y - ry - 17, x + s * 20, y - ry - 21);
    }
    ctx.stroke();
  }

  // petit nez (un point de lumière) et bouche ouverte, langue rose
  const [nx, ny] = at(0, 112);
  ctx.fillStyle = 'rgba(220,140,130,0.6)';
  ctx.beginPath();
  ctx.arc(nx, ny, 2, 0, Math.PI * 2);
  ctx.fill();
  const [mx, my] = at(0, 120);
  if (!pal.smile) {
    // petit sourire en coin, fermé
    ctx.strokeStyle = '#5a1020';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - 9, my);
    ctx.quadraticCurveTo(mx + 2, my + 4, mx + 10, my - 3);
    ctx.stroke();
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }
  ctx.fillStyle = '#8a1f30';
  ctx.strokeStyle = '#5a1020';
  ctx.lineWidth = 2;
  // sourire ouvert : bord du haut presque droit, fond arrondi (plus grand et joyeux pour le mage)
  const mw = pal.sparkle ? 11 : 8;
  const mh = pal.sparkle ? 11 : 7;
  ctx.beginPath();
  ctx.moveTo(mx - mw, my - 3);
  ctx.quadraticCurveTo(mx, my - 1, mx + mw, my - 3);
  ctx.quadraticCurveTo(mx + mw * 0.8, my + mh, mx, my + mh);
  ctx.quadraticCurveTo(mx - mw * 0.8, my + mh, mx - mw, my - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff8ea0';
  ctx.beginPath();
  ctx.ellipse(mx, my + mh * 0.55, mw * 0.48, mh * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Arbre de mèches : `n` segments emboîtés (chacun pivote au bout du précédent). */
function hairChain(parent: Object3D, pos: V3, rot: V3, lens: number[], r0: number, m: Material, tip: Material): Group[] {
  const segs: Group[] = [];
  let p: Object3D = parent;
  let at: V3 = pos;
  let r = r0;
  lens.forEach((len, i) => {
    const g = joint(p, at, i === 0 ? rot : [0, 0, 0]);
    const r1 = r * 0.78;
    add(g, new CylinderGeometry(r1, r, len, 10), i === lens.length - 1 ? tip : m, [0, -len / 2, 0]);
    add(g, hsph(r, 10, 8), m, [0, 0, 0]);
    segs.push(g);
    p = g;
    at = [0, -len, 0];
    r = r1;
  });
  return segs;
}

/** Taille de la tête par rapport au corps (1 = chibi d'origine). */
const HEAD_SCALE = 1.12;
/** Corps trapu façon chibi manga : plus large, un peu plus court (la tête garde sa forme). */
const CHIBI = { wide: 1.2, tall: 0.9 };

function chibi(rig: MageRig): void {
  rig.hips.scale.set(CHIBI.wide, CHIBI.tall, CHIBI.wide);
  rig.hips.position.y *= CHIBI.tall;
  // tête un peu plus large que haute (joues rondes)
  rig.head.scale.set((HEAD_SCALE * 1.05) / CHIBI.wide, (HEAD_SCALE * 0.97) / CHIBI.tall, HEAD_SCALE / CHIBI.wide);
}

/** Bas rayés (texture répétée le long des jambes). */
function stripeTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#8e84a6' : '#2a2238';
    ctx.fillRect(0, i * 8, 8, 8);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1, 2.6);
  return t;
}

/** Couronne de petites perles (dentelle, volants) de rayon `r` à la hauteur `y`. */
function lace(parent: Object3D, r: number, y: number, n: number, size: number, m: Material): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    add(parent, hsph(size, 8, 6), m, [Math.cos(a) * r, y - (i % 2) * size * 0.4, Math.sin(a) * r]);
  }
}

/**
 * Sorcière chibi façon manga (d'après la référence : cheveux blonds aux épaules, grand chapeau pointu au bout
 * plié avec ornement, yeux bleus, robe corset noir et violet à jupons et dentelle, nœud bleu, épaules nues et
 * manches détachées, bas rayés, bottines ; bâton à orbe et flamme bleue). Membres en groupes pivotants :
 * hanches → cuisses → genoux, torse → épaules → coudes, cou → tête → mèches.
 */
export function buildMage(): MageModel {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const m = {
    dress: own(0x2a2040),
    violet: own(0x6a3ab0),
    lilac: own(0x9a72d8),
    laceW: own(0xf6f2ff),
    ribbon: own(0x3a7ae8),
    gold: own(GOLD, 0x3a2a00),
    silver: own(0xc8d0e0, 0x202530),
    gem: own(0x6ac8ff, 0x2a70d0),
    face: toon(0xffffff, { map: faceTexture(), emissive: 0x24170f }),
    skin: own(0xffe3d2, 0x24170f),
    hair: own(0xf3ab9c),
    hairDark: own(0xdb8884),
    hairTip: own(0xfdc6b8),
    bowMint: own(0x96e2d2, 0x0c2a24),
    bowLilac: own(0xc6aef2, 0x1e1430),
    hat: own(0x2c2046),
    hatBand: own(0x6a3ab0),
    stocking: toon(0xffffff, { map: stripeTexture() }),
    boot: own(0x4a2c1e),
    sole: own(0x24160e),
    wood: own(0x7a4a2a),
    woodDark: own(0x4e3020),
    orb: own(0xcfe6ff, 0x2f6ee0),
  } as Record<string, MeshToonMaterial>;
  m.dress.side = DoubleSide;
  m.violet.side = DoubleSide;
  m.hat.side = DoubleSide;

  // ---- bassin, jambes (bas rayés, dentelle en haut, bottines)
  // silhouette élancée (moins chibi) : jambes de 25, buste long, tête réduite (`HEAD_SCALE`)
  const hips = joint(body, [0, 24.5, 0]);
  const legs: Group[] = [];
  const knees: Group[] = [];
  for (const s of [1, -1]) {
    const leg = joint(hips, [s * 3.1, 0, 0]);
    add(leg, cap(2.3, 8.5), m.stocking, [0, -6.2, 0], [0, 0, 0], [1, 1, 1]);
    add(leg, new TorusGeometry(2.5, 0.65, 8, 20), m.laceW, [0, -3.5, 0], [Math.PI / 2, 0, 0]);
    const knee = joint(leg, [0, -12.5, 0]);
    add(knee, cap(1.95, 7), m.stocking, [0, -4.6, 0]);
    add(knee, hcyl(2.45, 2.6, 5.2, 12), m.boot, [0, -8.3, 0]);
    add(knee, new TorusGeometry(2.6, 0.7, 8, 20), m.boot, [0, -5.8, 0], [Math.PI / 2, 0, 0]);
    add(knee, hsph(2.7, 12, 8), m.boot, [0, -10.6, 1.4], [0, 0, 0], [1, 0.62, 1.6]);
    add(knee, box(4.6, 0.9, 8.4), m.sole, [0, -12, 1.3]);
    add(knee, hsph(0.65, 8, 6), m.gold, [0, -7.6, 2.6]);
    legs.push(leg);
    knees.push(knee);
  }
  // jupons : jupe sombre, jupon violet plus large, dentelle blanche au bord
  add(hips, new CylinderGeometry(6, 13, 9, 36, 1, true), m.violet, [0, 0.2, 0]);
  lace(hips, 12.8, -4.4, 30, 1.15, m.laceW);
  add(hips, new CylinderGeometry(6.1, 11.4, 7.5, 36, 1, true), m.dress, [0, 1.4, 0]);
  lace(hips, 11.3, -2.4, 26, 0.9, m.lilac);
  add(hips, new TorusGeometry(6.2, 0.9, 8, 28), m.dress, [0, 5, 0], [Math.PI / 2, 0, 0]);
  // grand nœud bleu dans le dos
  for (const s of [-1, 1]) add(hips, new ConeGeometry(2.8, 6.5, 12), m.ribbon, [s * 3.2, 4.5, -6.2], [0, 0, (s * Math.PI) / 2]);
  for (const s of [-1, 1]) add(hips, box(1.8, 7, 0.6), m.ribbon, [s * 1.6, 0.5, -6.6], [0.15, 0, s * 0.25]);

  // ---- torse : corset sombre lacé d'or, décolleté et épaules nues, nœud bleu, ras-du-cou
  const torso = joint(hips, [0, 4, 0]);
  add(torso, new CylinderGeometry(4.6, 4.2, 5, 28), m.dress, [0, 1.6, 0], [0, 0, 0], [1, 1, 0.8]);
  add(torso, new CylinderGeometry(5.6, 4.6, 6, 28), m.dress, [0, 7, 0], [0, 0, 0], [1, 1, 0.78]);
  add(torso, hsph(3, 14, 10), m.dress, [2.2, 8.6, 2.2], [0, 0, 0], [1, 0.9, 0.8]);
  add(torso, hsph(3, 14, 10), m.dress, [-2.2, 8.6, 2.2], [0, 0, 0], [1, 0.9, 0.8]);
  add(torso, box(3.4, 9, 0.8), m.violet, [0, 4.4, 3.9]);
  for (const y of [1.2, 3.4, 5.6, 7.8]) for (const s of [-1, 1]) add(torso, box(3, 0.4, 0.4), m.gold, [0, y, 4.4], [0, 0, s * 0.55]);
  add(torso, hsph(5, 20, 12), m.skin, [0, 11.6, 0], [0, 0, 0], [1.3, 0.6, 0.78]);
  add(torso, new TorusGeometry(5.5, 0.8, 8, 28), m.dress, [0, 10, 0], [Math.PI / 2, 0, 0], [1, 0.8, 1]);
  lace(torso, 5.5, 10.4, 22, 0.55, m.laceW);
  for (const s of [-1, 1]) add(torso, new ConeGeometry(1.8, 4.2, 12), m.ribbon, [s * 2, 10.3, 4.7], [0, 0, (s * Math.PI) / 2]);
  add(torso, hsph(1, 10, 8), m.ribbon, [0, 10.3, 4.9]);

  // ---- bras : épaules nues, manches détachées sombres évasées, bordure violette et dentelle
  const arms: Group[] = [];
  const elbows: Group[] = [];
  for (const s of [1, -1]) {
    const arm = joint(torso, [s * 6.6, 12.4, 0], [0, 0, s * 0.14]);
    add(arm, hsph(2.3, 12, 8), m.skin, [0, -0.3, 0]);
    add(arm, cap(1.7, 6), m.skin, [0, -4.8, 0]);
    add(arm, new TorusGeometry(1.95, 0.55, 8, 18), m.laceW, [0, -8, 0], [Math.PI / 2, 0, 0]);
    const elbow = joint(arm, [0, -9.8, 0]);
    add(elbow, new CylinderGeometry(2, 3.8, 9.5, 28, 1, true), m.dress, [0, -4.4, 0]);
    add(elbow, new TorusGeometry(3.7, 0.6, 8, 28), m.violet, [0, -9.1, 0], [Math.PI / 2, 0, 0]);
    add(elbow, hsph(1.8, 10, 8), m.skin, [0, -10.2, 0], [0, 0, 0], [0.9, 1.2, 0.8]);
    arms.push(arm);
    elbows.push(elbow);
  }

  // ---- tête : visage peint, longs cheveux rose pêche ondulés, couettes à nœuds pastel, chapeau de sorcière
  const head = joint(torso, [0, 14.2, 0]);
  head.scale.setScalar(HEAD_SCALE);
  add(head, hcyl(2.1, 2.3, 3, 10), m.skin, [0, 0.5, 0]);
  add(head, new TorusGeometry(2.4, 0.6, 8, 20), m.dress, [0, 0.8, 0], [Math.PI / 2, 0, 0]);
  add(head, headGeometry(), m.face, [0, 11, 0]);
  faceParts(head, m.skin, own(0xf0b9a6, 0x24170f));
  add(head, hsph(13.4, 22, 16), m.hair, [0, 12.2, -2.6]);
  add(head, hsph(12.6, 18, 14), m.hairDark, [0, 8.5, -4], [0, 0, 0], [1.1, 1, 0.9]);
  // arrière : longues mèches ondulées sous les épaules (deux étages de cônes décalés)
  for (let i = 0; i < 11; i++) {
    const a = -1.4 + (i / 10) * 2.8;
    const x = Math.sin(a) * 11.6;
    const z = -Math.cos(a) * 10.4 - 1.2;
    const len = 20 + (i % 3) * 3;
    add(head, new ConeGeometry(3.9, len, 8), i % 2 ? m.hair : m.hairDark, [x, 1 - (i % 3), z], [Math.PI - Math.cos(a) * 0.22, 0, Math.sin(a) * 0.3]);
    // pointe recourbée vers l'extérieur : l'ondulation
    add(head, new ConeGeometry(2, 7, 8), i % 2 ? m.hairTip : m.hair, [x * 1.12, -9 - (i % 3) * 1.5, z * 1.1], [Math.PI - Math.cos(a) * 0.55, 0, Math.sin(a) * 0.6]);
  }
  // frange : grosses mèches plates balayées vers sa gauche, une longue entre les yeux
  const BANG: [number, number, number, number, number][] = [
    [-0.14, 1.25, 0.03, 0.0, 4.6],
    [-0.52, 1.25, -0.4, 0.3, 6.4],
    [0.36, 1.25, 0.5, 0.28, 6.6],
    [-0.98, 1.2, -1.0, 0.1, 6.6],
    [0.92, 1.2, 1.06, 0.06, 6.8],
    [-1.45, 1.1, -1.44, -0.22, 6],
    [1.45, 1.1, 1.48, -0.26, 6],
  ];
  BANG.forEach(([a0, e0, a1, e1, w], i) => lock(head, i % 3 === 1 ? m.hairTip : m.hair, a0, e0, a1, e1, w));
  for (const [a0, a1, e1] of [[-0.3, -0.2, 0.52], [0.15, 0.28, 0.5], [0.68, 0.8, 0.4], [-0.75, -0.8, 0.42]]) lock(head, m.hairTip, a0, 1.25, a1, e1, 4, 1.2, 13.8);
  // longues mèches de côté, devant les épaules
  for (const s of [-1, 1]) {
    add(head, new ConeGeometry(3.6, 21, 10), m.hair, [s * 11.4, 3, 4], [Math.PI + 0.08, 0, -s * 0.16]);
    add(head, new ConeGeometry(2.5, 14, 10), m.hairTip, [s * 9.8, 5.5, 6.6], [Math.PI + 0.12, 0, -s * 0.08]);
  }
  // deux couettes sur les côtés (4 segments qui ondulent), écartées par une base fixe ; nœud menthe à sa droite
  // (-x), lavande à sa gauche (+x)
  const tails = ([1, -1] as const).map((s) => {
    const base = joint(head, [s * 12.6, 13.5, -4.5], [0.1, 0, s * 0.1]);
    add(base, hsph(4.6, 14, 10), m.hair, [0, -0.5, 0], [0, 0, 0], [1, 1.1, 1]);
    const bow = joint(base, [s * 0.6, 3.6, 2.6], [-0.2, s * 0.75, 0]);
    bow.scale.setScalar(1.3);
    const mat = s > 0 ? m.bowLilac : m.bowMint;
    for (const k of [-1, 1]) add(bow, new ConeGeometry(3.4, 6.5, 12), mat, [k * 3.4, 0.4, 0], [0, 0, (k * Math.PI) / 2 + k * 0.18]);
    add(bow, hsph(1.7, 12, 10), mat, [0, 0, 0.4]);
    return hairChain(base, [0, -1.5, 0], [0, 0, 0], [8, 8, 7, 6], 4.4, m.hair, m.hairTip);
  });
  // chapeau : large bord, cône en deux parties au bout plié vers l'arrière, bandeau, ornement et petit nœud
  const hat = joint(head, [0, 21, -1.2], [-0.2, 0, 0.1]);
  hat.scale.setScalar(1.18);
  add(hat, new CylinderGeometry(22, 23, 1.4, 48), m.hat, [0, 0, 0]);
  add(hat, new TorusGeometry(22.4, 0.9, 8, 48), m.hatBand, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(hat, new CylinderGeometry(8.2, 12, 13, 32), m.hat, [0, 6.5, 0]);
  add(hat, new TorusGeometry(11.6, 1.5, 8, 36), m.hatBand, [0, 2.2, 0], [Math.PI / 2, 0, 0]);
  const bend = joint(hat, [0, 13, 0], [-0.55, 0, 0.15]);
  // rotules : une boule du rayon du cône à chaque pli, pour qu'aucun jour n'apparaisse entre les tronçons
  add(hat, new SphereGeometry(8.2, 24, 16), m.hat, [0, 13, 0]);
  add(bend, new CylinderGeometry(5.5, 8.2, 8, 28), m.hat, [0, 4, 0]);
  add(bend, new SphereGeometry(5.5, 20, 14), m.hat, [0, 8, 0]);
  const bend2 = joint(bend, [0, 8, 0], [-0.7, 0, 0]);
  add(bend2, new ConeGeometry(5.5, 11, 28), m.hat, [0, 5.5, 0]);
  add(bend2, hsph(1.3, 10, 8), m.gold, [0, 11.2, 0]);
  // ornement : disque d'argent à pierre bleue sur le bandeau, et nœud violet
  const orn = joint(hat, [6.5, 4.5, 9.6], [0, 0.6, 0]);
  add(orn, hcyl(3.6, 3.6, 1, 16), m.silver, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(orn, new TorusGeometry(3.7, 0.5, 8, 24), m.gold, [0, 0, 0.3]);
  add(orn, hsph(1.6, 12, 10), m.gem, [0, 0, 0.9]);
  for (const sx of [-1, 1]) add(hat, new ConeGeometry(1.8, 4.5, 10), m.lilac, [-6 + sx * 2.6, 3, 9.8], [0, 0, (sx * Math.PI) / 2]);

  // ---- bâton dans la main droite, griffes de bois qui tiennent l'orbe
  const staff = joint(elbows[1], [0, -10.2, 0.4]);
  add(staff, hcyl(1.3, 1.6, 72, 8), m.wood, [0, 11, 0]);
  for (const y of [-10, -2, 8, 16, 22, 30, 36]) add(staff, hsph(1.8, 8, 6), m.woodDark, [Math.sin(y) * 0.7, y, Math.cos(y) * 0.7], [0, 0, 0], [1, 1.5, 1]);
  for (let i = 0; i < 40; i++) {
    const y = 20 + i * 0.6;
    const a = i * 0.55;
    add(staff, hsph(0.55, 6, 4), m.gold, [Math.cos(a) * 1.7, y, Math.sin(a) * 1.7]);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    add(staff, new ConeGeometry(1.2, 9, 8), m.woodDark, [Math.cos(a) * 3, 46, Math.sin(a) * 3], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
  }
  const orb = add(staff, hsph(5.2, 32, 24), m.orb, [0, 50, 0]);
  orb.name = 'crystal';
  const tip = new Object3D();
  tip.position.set(0, 50, 0);
  staff.add(tip);
  // flamme bleue qui danse sur l'orbe (animée par Player), lumière bleue sur le perso et le sol
  const flame: Mesh[] = STAFF_FLAME.colors.map((col, i) => {
    const mat = new MeshBasicMaterial({ color: new Color(col).multiplyScalar(STAFF_FLAME.boost[i]), transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false });
    const f = add(staff, new ConeGeometry(4.6 - i * 1.3, 13 - i * 3, 12, 1, true), mat, [0, 55 - i * 1.2, 0]);
    f.castShadow = false;
    f.renderOrder = 7;
    return f;
  });
  const light = new PointLight(STAFF_FLAME.light, STAFF_FLAME.intensity, STAFF_FLAME.range, 2);
  light.position.set(0, 62, 0);
  staff.add(light);

  const rig: MageRig = {
    hips,
    torso,
    head,
    legs: [legs[0], legs[1]],
    knees: [knees[0], knees[1]],
    arms: [arms[0], arms[1]],
    elbows: [elbows[0], elbows[1]],
    tails: [tails[0], tails[1]],
    staff,
  };
  chibi(rig);
  return { root, body, rig, tip, flame, light, materials: Object.values(m) };
}

/** Couleurs des lames (bord lumineux pour le bloom). */
export const BLADE_STEEL = { blade: 0xdfe8f5, edge: 0x9fe0ff } as const;

/**
 * Une épée (katana court) le long de +y depuis la poignée : poignée tressée, garde dorée, lame fine et légèrement
 * lumineuse. Renvoie le groupe et le bout de la lame.
 */
function sword(parent: Object3D, m: Record<string, MeshToonMaterial>): { g: Group; tip: Object3D } {
  const g = joint(parent, [0, -10.4, 0.6]);
  add(g, hcyl(1.1, 1.2, 10, 8), m.grip, [0, 1, 0]);
  for (let i = 0; i < 4; i++) add(g, new TorusGeometry(1.25, 0.35, 6, 12), m.gripWrap, [0, -2.6 + i * 2.4, 0], [Math.PI / 2, 0, 0.5]);
  add(g, hsph(1.5, 8, 6), m.gold, [0, -4.4, 0]);
  add(g, hcyl(3.4, 3.4, 0.9, 12), m.gold, [0, 6.6, 0], [0, 0, 0], [1, 1, 0.7]);
  add(g, box(1.9, 2, 1.4), m.gold, [0, 7.8, 0]);
  // lame : un peu cambrée (deux segments), fil clair, pointe en biseau
  const b1 = add(g, box(3.2, 22, 0.9), m.blade, [0, 19.6, 0]);
  const b2 = add(g, box(3.0, 16, 0.85), m.blade, [0, 38, 0.9], [0.09, 0, 0]);
  add(b1, box(0.7, 22, 1.0), m.edge, [1.4, 0, 0]);
  add(b2, box(0.7, 16, 0.95), m.edge, [1.3, 0, 0]);
  add(g, new ConeGeometry(1.6, 6, 4), m.blade, [0.15, 48.5, 1.7], [0.09, Math.PI / 4, 0], [1, 1, 0.45]);
  const tip = new Object3D();
  tip.position.set(0, 50, 1.8);
  g.add(tip);
  return { g, tip };
}

/**
 * Blade : jeune épéiste manga (cheveux noir bleuté en épis, longue queue de cheval, yeux rouge ambré, sourcils
 * froncés), veste courte bleu nuit à liserés rouges, écharpe rouge qui flotte, ceinture rouge, épaulière et
 * brassards, pantalon et bottes ; un katana court dans chaque main. Même squelette que le mage (mêmes animations
 * de jambes) ; `rig.staff` = épée droite, `rig.offhand` = épée gauche, `rig.tails` = queue de cheval et écharpe.
 */
export function buildBlade(): MageModel {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const m = {
    coat: own(0x1f2a4a),
    coatDark: own(0x141a30),
    trim: own(0xd8323a),
    red: own(0xc8262e),
    shirt: own(0xf2eee6),
    pants: own(0x2a2a36),
    boot: own(0x3a2418),
    sole: own(0x1c120c),
    metal: own(0x9aa6bc, 0x101418),
    gold: own(0xe0a830, 0x3a2400),
    face: toon(0xffffff, { map: faceTexture(BLADE_FACE), emissive: 0x24170f }),
    skin: own(0xffe0cc, 0x24170f),
    hair: own(0x262a44),
    hairDark: own(0x161828),
    hairTip: own(0x3a4270),
    grip: own(0x2a1a14),
    gripWrap: own(0xc8262e),
    blade: own(BLADE_STEEL.blade, 0x1a2030),
    edge: own(BLADE_STEEL.edge, 0x24486a),
  } as Record<string, MeshToonMaterial>;
  m.coat.side = DoubleSide;
  m.red.side = DoubleSide;

  // ---- bassin, jambes : pantalon ample, bottes hautes à revers
  const hips = joint(body, [0, 24.5, 0]);
  const legs: Group[] = [];
  const knees: Group[] = [];
  for (const s of [1, -1]) {
    const leg = joint(hips, [s * 3.3, 0, 0]);
    add(leg, cap(2.9, 8), m.pants, [0, -6.2, 0]);
    const knee = joint(leg, [0, -12.5, 0]);
    add(knee, cap(2.3, 6.5), m.pants, [0, -3.6, 0]);
    add(knee, hcyl(2.7, 2.6, 6.4, 12), m.boot, [0, -8, 0]);
    add(knee, hcyl(3.2, 2.8, 1.8, 12), m.boot, [0, -4.6, 0]);
    add(knee, hsph(2.8, 12, 8), m.boot, [0, -10.6, 1.4], [0, 0, 0], [1, 0.62, 1.6]);
    add(knee, box(4.8, 0.9, 8.6), m.sole, [0, -12, 1.3]);
    legs.push(leg);
    knees.push(knee);
  }
  // pans de la veste (devant ouvert, derrière plus long) et ceinture rouge nouée
  add(hips, new CylinderGeometry(6.6, 9.6, 10, 28, 1, true, Math.PI * 0.62, Math.PI * 1.76), m.coat, [0, -2.6, 0]);
  add(hips, new TorusGeometry(9.5, 0.55, 6, 28, Math.PI * 1.76), m.trim, [0, -7.5, 0], [Math.PI / 2, 0, Math.PI * 0.62 - Math.PI / 2]);
  add(hips, hcyl(6.2, 6.4, 3, 20), m.red, [0, 3.2, 0]);
  add(hips, hsph(1.8, 10, 8), m.red, [3.4, 3.2, 5.2]);
  for (const [dx, rz] of [[2.6, 0.18], [4.4, 0.42]] as const) add(hips, box(1.6, 8, 0.5), m.red, [dx, -1.2, 5.4], [0.1, 0, rz]);

  // ---- torse : veste courte croisée bleu nuit, col blanc, liserés rouges
  const torso = joint(hips, [0, 4, 0]);
  add(torso, new CylinderGeometry(5.4, 5.2, 6, 24), m.coat, [0, 2, 0], [0, 0, 0], [1, 1, 0.82]);
  add(torso, new CylinderGeometry(6.6, 5.4, 6, 24), m.coat, [0, 7.6, 0], [0, 0, 0], [1, 1, 0.8]);
  add(torso, hsph(5.6, 16, 10), m.coat, [0, 10.4, 0], [0, 0, 0], [1.25, 0.55, 0.85]);
  // revers croisés et col
  for (const s of [-1, 1]) add(torso, box(1.1, 11, 0.6), m.trim, [s * 1.6, 6, 4.4], [0.06, 0, s * 0.42]);
  add(torso, box(3.6, 3.2, 0.5), m.shirt, [0, 10.2, 4.3], [0.15, 0, 0]);
  add(torso, hcyl(2.8, 3.4, 2.6, 16), m.shirt, [0, 12.4, 0]);
  // épaulière à gauche (côté +x)
  add(torso, hsph(3.8, 14, 10), m.metal, [6.6, 11.6, 0], [0, 0, -0.35], [1.1, 0.7, 1]);
  add(torso, new TorusGeometry(3.4, 0.4, 6, 18), m.gold, [6.6, 11.0, 0], [Math.PI / 2, 0.35, 0]);

  // ---- bras : manches de la veste, brassards, mains gantées
  const arms: Group[] = [];
  const elbows: Group[] = [];
  for (const s of [1, -1]) {
    const arm = joint(torso, [s * 6.6, 12.2, 0], [0, 0, s * 0.18]);
    add(arm, hsph(2.5, 12, 8), m.coat, [0, -0.3, 0]);
    add(arm, cap(2.1, 6), m.coat, [0, -4.8, 0]);
    const elbow = joint(arm, [0, -9.8, 0]);
    add(elbow, cap(1.8, 5), m.shirt, [0, -3, 0]);
    add(elbow, hcyl(2.3, 2.1, 5, 14), m.coatDark, [0, -5.6, 0]);
    add(elbow, new TorusGeometry(2.25, 0.4, 6, 16), m.trim, [0, -3.2, 0], [Math.PI / 2, 0, 0]);
    add(elbow, hsph(1.9, 10, 8), m.coatDark, [0, -9.6, 0.3], [0, 0, 0], [1, 1.1, 1]);
    arms.push(arm);
    elbows.push(elbow);
  }

  // ---- tête : cheveux en épis noir bleuté, longue queue de cheval, bandeau rouge
  const head = joint(torso, [0, 14.2, 0]);
  head.scale.setScalar(HEAD_SCALE);
  add(head, hcyl(2.2, 2.4, 3, 10), m.skin, [0, 0.5, 0]);
  add(head, headGeometry(), m.face, [0, 11, 0]);
  faceParts(head, m.skin, own(0xf0b9a6, 0x24170f));
  add(head, hsph(13.4, 22, 16), m.hair, [0, 12.6, -2.6]);
  add(head, hsph(12.4, 18, 14), m.hairDark, [0, 9, -4.2], [0, 0, 0], [1.08, 1, 0.9]);
  // épis : couronne de mèches pointues vers le haut et l'arrière
  for (let i = 0; i < 9; i++) {
    const a = -1.5 + (i / 8) * 3;
    add(head, new ConeGeometry(3.6, 12 + (i % 2) * 4, 8), i % 2 ? m.hair : m.hairTip, [Math.sin(a) * 9, 20 + Math.cos(a) * 1.5, -Math.cos(a) * 6 - 2], [-0.9 - Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.8]);
  }
  // frange : grosses mèches plates balayées vers sa droite, une longue qui tombe entre les yeux
  const BANG: [number, number, number, number, number][] = [
    [0.16, 1.25, -0.05, -0.02, 4.6],
    [0.52, 1.25, 0.38, 0.28, 6.6],
    [-0.36, 1.25, -0.52, 0.26, 6.6],
    [0.98, 1.2, 0.98, 0.08, 6.8],
    [-0.92, 1.2, -1.08, 0.04, 6.8],
    [1.45, 1.1, 1.44, -0.16, 5.8],
    [-1.45, 1.1, -1.46, -0.2, 5.8],
  ];
  BANG.forEach(([a0, e0, a1, e1, w], i) => lock(head, i % 3 === 1 ? m.hairTip : m.hair, a0, e0, a1, e1, w));
  for (const s of [-1, 1]) add(head, new ConeGeometry(3, 12, 8), m.hair, [s * 11.4, 8, 3], [Math.PI + 0.1, 0, -s * 0.2]);
  // bandeau rouge et ses deux pans
  add(head, new TorusGeometry(12.9, 1.1, 8, 40), m.red, [0, 15.4, -0.4], [Math.PI / 2 - 0.18, 0, 0]);
  add(head, box(3.6, 1.6, 0.6), m.metal, [0, 17.6, 12.4], [-0.2, 0, 0]);
  // queue de cheval (3 segments) et écharpe rouge (3 segments) : elles ondulent
  add(head, hsph(3.2, 10, 8), m.red, [0, 14, -12.6]);
  const pony = hairChain(head, [0, 13, -13.4], [0.5, 0, 0], [9, 8, 7], 3.6, m.hair, m.hairTip);
  add(torso, hcyl(4.6, 5, 3, 18), m.red, [0, 12.2, -0.6], [0.2, 0, 0], [1, 1, 0.85]);
  const scarf = hairChain(torso, [-2, 12.6, -4.4], [0.35, 0, -0.15], [6, 5.5, 5], 1.9, m.red, m.trim);
  for (const seg of scarf) seg.children.forEach((c) => c.scale.set(1.5, 1, 0.45));

  // ---- deux épées
  const right = sword(elbows[1], m);
  const left = sword(elbows[0], m);

  const rig: MageRig = {
    hips,
    torso,
    head,
    legs: [legs[0], legs[1]],
    knees: [knees[0], knees[1]],
    arms: [arms[0], arms[1]],
    elbows: [elbows[0], elbows[1]],
    tails: [pony, scarf],
    staff: right.g,
    offhand: left.g,
  };
  // pas de flamme ni de lumière : une lumière éteinte garde la même forme de modèle que le mage
  const light = new PointLight(0xffffff, 0, 1, 2);
  light.visible = false;
  root.add(light);
  chibi(rig);
  return { root, body, rig, tip: right.tip, flame: [], light, materials: Object.values(m) };
}

/** Couleurs des trois Ébats : corps, ventre, ailes. */
const BAT_COLORS: Record<MobSpecies, { body: number; belly: number; wing: number; ear: number }> = {
  meadow: { body: 0xf28bb0, belly: 0xffd6e2, wing: 0xd8608e, ear: 0xffb8cf },
  forest: { body: 0xd83a3a, belly: 0xffb48a, wing: 0xa82a32, ear: 0xff8a7a },
  elder: { body: 0x7d4fc8, belly: 0xc6a8f0, wing: 0x55308f, ear: 0xb48cff },
  wolf: { body: 0x8a8f9c, belly: 0xd8dce4, wing: 0x5a5f6c, ear: 0x6a6f7c },
};

export interface BatModel {
  root: Group;
  /** Corps en vol (position verticale, battement). */
  body: Group;
  wings: [Group, Group];
  /** Matériaux colorés (teinte d'éclair / de sort via `emissive`). */
  tintable: MeshToonMaterial[];
}

function wingShape(): Shape {
  const s = new Shape();
  s.moveTo(0, 5);
  s.quadraticCurveTo(16, 20, 40, 9);
  s.lineTo(37, -5);
  s.quadraticCurveTo(32, 0, 27, -7);
  s.quadraticCurveTo(21, -1, 15, -7);
  s.quadraticCurveTo(9, -1, 2, -5);
  s.closePath();
  return s;
}

/** Ébat : boule de poils ronde, grandes oreilles, gros yeux, crocs, ailes festonnées. Capitaine : cornes dorées et cache-œil. */
export function buildBat(species: MobSpecies): BatModel {
  const c = BAT_COLORS[species];
  const root = new Group();
  const body = new Group();
  root.add(body);
  const bodyMat = own(c.body);
  const bellyMat = own(c.belly);
  const wingMat = own(c.wing);
  wingMat.side = DoubleSide;
  const earMat = own(c.ear);
  const white = own(0xffffff, 0x555555);
  const dark = own(0x1c1430);
  add(body, new SphereGeometry(14, 20, 16), bodyMat, [0, 0, 0]);
  add(body, sph(10, 16, 12), bellyMat, [0, -3, 6.5], [0, 0, 0], [1, 1, 0.6]);
  for (const s of [-1, 1]) {
    add(body, new ConeGeometry(5.5, 13, 8), bodyMat, [s * 7, 13, -1], [0, 0, -s * 0.38]);
    add(body, new ConeGeometry(3.2, 9, 8), earMat, [s * 7.1, 12.5, 1.2], [0, 0, -s * 0.38]);
    add(body, sph(4.4, 14, 10), white, [s * 5.3, 3, 11.4], [0, 0, 0], [1, 1.15, 0.6]);
    add(body, sph(2.5, 10, 8), dark, [s * 5, 2.7, 13.6], [0, 0, 0], [1, 1.2, 0.5]);
    add(body, sph(0.9, 6, 4), white, [s * 5 + 0.9, 4, 14.6]);
    add(body, new ConeGeometry(1.4, 3.8, 5), white, [s * 2.2, -4.8, 12.6], [Math.PI, 0, 0]);
    add(body, sph(2.6, 8, 6), wingMat, [s * 4, -13, 1], [0, 0, 0], [1, 0.7, 1.2]);
  }
  if (species === 'elder') {
    const gold = own(GOLD, 0x3a2a00);
    for (const s of [-1, 1]) add(body, new ConeGeometry(2.6, 10, 8), gold, [s * 4, 14.5, 5], [0.4, 0, -s * 0.25]);
    // cache-œil (œil droit du mob = côté -x) et sa lanière
    add(body, new CylinderGeometry(5, 5, 1.2, 14), dark, [-5.3, 3.2, 13.8], [Math.PI / 2, 0, 0]);
    add(body, new TorusGeometry(14.3, 0.7, 4, 28), dark, [0, 4, 0.5], [0.1, 0, 0.55]);
  }
  const wings: Group[] = [];
  const shape = new ShapeGeometry(wingShape());
  for (const s of [1, -1]) {
    const pivot = new Group();
    pivot.position.set(s * 11, 3, -2);
    pivot.rotation.y = s * -0.25;
    const w = new Mesh(shape, wingMat);
    w.scale.set(s, 1, 1);
    w.castShadow = true;
    pivot.add(w);
    // os de l'aile
    add(pivot, new CylinderGeometry(0.9, 0.9, 38, 5), bodyMat, [s * 19, 11, 0.2], [0, 0, Math.PI / 2 - s * 0.12]);
    body.add(pivot);
    wings.push(pivot);
  }
  return { root, body, wings: [wings[0], wings[1]], tintable: [bodyMat, bellyMat, wingMat, earMat] };
}

// ---------------------------------------------------------------- familier et butin

export interface FoxModel {
  root: Group;
  /** Corps (bond vertical, tangage). */
  body: Group;
  head: Group;
  tail: Group;
  /** Pattes : avant gauche, avant droite, arrière gauche, arrière droite (pivot à l'épaule / la hanche). */
  legs: [Group, Group, Group, Group];
}

/** Renard familier : corps orange, poitrail et bout de queue blancs, chaussettes brun foncé, grandes oreilles. Regarde vers +z. */
export function buildFox(): FoxModel {
  const root = new Group();
  const body = new Group();
  body.position.y = 13;
  root.add(body);
  const fur = own(0xf2862e);
  const cream = own(0xfff2dc);
  const sock = own(0x5a3320);
  const dark = own(0x1c1430);
  const white = own(0xffffff, 0x555555);
  const pink = own(0xff9aa8);
  // tronc allongé (capsule couchée) et poitrail
  add(body, new CapsuleGeometry(7.5, 11, 8, 16), fur, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(body, sph(6.2, 14, 10), cream, [0, -1.6, 6.5], [0, 0, 0], [1, 1.05, 0.9]);
  // tête : crâne rond, museau en pointe crème, truffe, yeux, oreilles
  const head = new Group();
  head.position.set(0, 7, 10);
  body.add(head);
  add(head, sph(7.4, 16, 12), fur, [0, 0, 0], [0, 0, 0], [1.08, 0.95, 1]);
  add(head, sph(4.5, 12, 10), cream, [0, -2.2, 3.2], [0, 0, 0], [1.25, 0.8, 1]);
  add(head, new ConeGeometry(3.4, 8, 10), cream, [0, -1.6, 8], [Math.PI / 2, 0, 0]);
  add(head, sph(1.5, 8, 6), dark, [0, -1.3, 12]);
  for (const s of [-1, 1]) {
    add(head, sph(2.1, 12, 10), dark, [s * 3.2, 1.2, 5.6], [0, 0, 0], [1, 1.25, 0.6]);
    add(head, sph(0.7, 6, 4), white, [s * 3.2 + 0.6, 2.1, 6.6]);
    add(head, sph(1.3, 8, 6), pink, [s * 4.6, -1.4, 5.2], [0, 0, 0], [1, 0.6, 0.5]);
    add(head, new ConeGeometry(3.6, 9, 8), fur, [s * 4.2, 7.5, -0.5], [0, 0, -s * 0.28]);
    add(head, new ConeGeometry(2, 5.5, 8), dark, [s * 4.6, 9.2, 0.6], [0, 0, -s * 0.28]);
  }
  // queue touffue qui remonte, bout blanc
  const tail = new Group();
  tail.position.set(0, 2, -11);
  body.add(tail);
  add(tail, sph(5, 14, 10), fur, [0, 3, -5], [-0.7, 0, 0], [1, 1, 1.7]);
  add(tail, sph(4, 12, 10), cream, [0, 8.5, -11], [-0.9, 0, 0], [1, 1, 1.3]);
  // pattes (pivot en haut)
  const legs = ([[-4, 7], [4, 7], [-4, -7], [4, -7]] as const).map(([x, z]) => {
    const g = new Group();
    g.position.set(x, -3, z);
    body.add(g);
    add(g, new CylinderGeometry(1.9, 1.6, 8, 8), fur, [0, -4, 0]);
    add(g, sph(2, 10, 8), sock, [0, -9, 0.4], [0, 0, 0], [1, 0.8, 1.2]);
    return g;
  });
  return { root, body, head, tail, legs: [legs[0], legs[1], legs[2], legs[3]] };
}

/** Pièce d'or : disque épais doré à liseré, frappé d'une étoile en relief. */
export function buildCoin(): Group {
  const g = new Group();
  const gold = own(0xffc93a, 0x5a3a00);
  const rim = own(0xd8901c, 0x3a2000);
  add(g, new CylinderGeometry(6, 6, 2, 20), rim, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(g, new CylinderGeometry(4.8, 4.8, 2.4, 20), gold, [0, 0, 0], [Math.PI / 2, 0, 0]);
  return g;
}

/** Potion de vie posée au sol : fiole ronde rouge, goulot, bouchon de liège. */
export function buildPotionDrop(): Group {
  const g = new Group();
  const glass = own(0xe8f4ff, 0x30404a);
  const red = own(0xf02040, 0x6a0010);
  const cork = own(0xc98a45);
  add(g, sph(6.5, 16, 12), red, [0, 6.5, 0]);
  add(g, new CylinderGeometry(2.4, 2.8, 4.5, 12), glass, [0, 14, 0]);
  add(g, new CylinderGeometry(2.8, 2.6, 3, 12), cork, [0, 17.5, 0]);
  add(g, sph(1.6, 8, 6), own(0xffffff, 0xaaaaaa), [-2.6, 9, 4.6]);
  return g;
}

let beamTex: CanvasTexture | null = null;
/** Dégradé vertical (opaque en bas, transparent en haut) pour les colonnes de lumière du butin. */
function lootBeamTexture(): CanvasTexture {
  if (beamTex) return beamTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 64, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  beamTex = new CanvasTexture(c);
  return beamTex;
}

let haloTex: CanvasTexture | null = null;
/** Tache ronde douce (blanc au centre → transparent) : halo au sol et autour des objets du butin. */
function lootHaloTexture(): CanvasTexture {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  haloTex = new CanvasTexture(c);
  return haloTex;
}

/** Colonne de lumière du butin rare ou mieux (`LOOT_BEAM`) : hauteur, rayons, opacités, éclat du cœur (> 1 : bloom). */
export const LOOT_BEAM = {
  height: 230,
  /** Colonne de la couleur de la rareté. */
  radius: [5, 8] as const,
  opacity: 0.5,
  /** Cœur blanc teinté, plus brillant que le seuil du bloom. */
  core: { radius: 1.6, opacity: 0.6, boost: 1.35, white: 0.25 },
  /** Gaine large et pâle autour de la colonne. */
  sheath: { radius: [11, 15] as const, height: 0.6, opacity: 0.14 },
  /** Halo posé au sol et halo autour de l'objet. */
  ground: { size: 56, opacity: 0.32 },
  aura: { size: 28, opacity: 0.5, boost: 1 },
};

/** Matériaux d'éclat d'un objet au sol, avec leur opacité de base (pulsation dans `Loot.update`). */
export interface LootGlow {
  group: Object3D;
  mats: { mat: MeshBasicMaterial | SpriteMaterial; base: number }[];
}

/**
 * Objet d'équipement posé au sol (PROVISOIRE) : petite bourse nouée, de la couleur de sa rareté (beige pour un objet
 * normal), et pour un objet rare ou mieux une colonne de lumière de cette couleur (façon loot de Diablo) ;
 * `userData.beam` : matériau de la colonne (pulsation dans `Loot.update`).
 */
export function buildGearDrop(color: number, beam: boolean): Group {
  const g = new Group();
  const cloth = own(beam ? color : 0xd9c29a, beam ? new Color(color).multiplyScalar(0.25).getHex() : 0x2a2010);
  const tie = own(0x8a5a2a, 0x1a0e00);
  add(g, sph(6.5, 16, 12), cloth, [0, 6, 0], [0, 0, 0], [1.1, 0.95, 1.1]);
  add(g, new CylinderGeometry(2.2, 3.2, 3.5, 12), cloth, [0, 12.5, 0]);
  add(g, new TorusGeometry(2.6, 0.9, 6, 14), tie, [0, 11.8, 0], [Math.PI / 2, 0, 0]);
  add(g, new ConeGeometry(3.6, 3, 10), cloth, [0, 15.5, 0], [Math.PI, 0, 0]);
  add(g, sph(1.4, 8, 6), own(0xffffff, 0xaaaaaa), [-2.6, 8.5, 4.6]);
  if (beam) {
    const B = LOOT_BEAM;
    const fx = new Group();
    const glow: LootGlow = { group: fx, mats: [] };
    const basic = (c: Color, opacity: number, map: CanvasTexture): MeshBasicMaterial => {
      const m = new MeshBasicMaterial({ color: c, map, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
      glow.mats.push({ mat: m, base: opacity });
      return m;
    };
    const tint = new Color(color);
    const column = (r0: number, r1: number, h: number, mat: MeshBasicMaterial): void => {
      const m = new Mesh(new CylinderGeometry(r0, r1, h, 16, 1, true), mat);
      m.position.y = h / 2;
      m.renderOrder = 6;
      fx.add(m);
    };
    // cœur : blanc teinté de la rareté, au-dessus du seuil du bloom (il « brûle » et diffuse sa couleur)
    const core = tint.clone().lerp(new Color(0xffffff), B.core.white).multiplyScalar(B.core.boost);
    column(B.core.radius, B.core.radius * 1.3, B.height, basic(core, B.core.opacity, lootBeamTexture()));
    column(B.radius[0], B.radius[1], B.height, basic(tint, B.opacity, lootBeamTexture()));
    column(B.sheath.radius[0], B.sheath.radius[1], B.height * B.sheath.height, basic(tint, B.sheath.opacity, lootBeamTexture()));
    // halo au sol
    const disc = new Mesh(new CircleGeometry(B.ground.size / 2, 32), basic(tint, B.ground.opacity, lootHaloTexture()));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.6;
    disc.renderOrder = 6;
    fx.add(disc);
    // halo lumineux autour de l'objet (sprite toujours face à la caméra)
    const aura = new SpriteMaterial({ color: tint.clone().multiplyScalar(B.aura.boost), map: lootHaloTexture(), transparent: true, opacity: B.aura.opacity, blending: AdditiveBlending, depthWrite: false });
    glow.mats.push({ mat: aura, base: B.aura.opacity });
    const sp = new Sprite(aura);
    sp.scale.setScalar(B.aura.size);
    sp.position.y = 9;
    sp.renderOrder = 7;
    fx.add(sp);
    g.add(fx);
    g.userData.glow = glow;
  }
  return g;
}

/** Couleurs des trois slimes bleus : gelée, ventre plus clair, reflet. */
const SLIME_COLORS: Record<MobSpecies, { jelly: number; belly: number; deep: number }> = {
  meadow: { jelly: 0x6cc8ff, belly: 0xbfe9ff, deep: 0x2f8fd8 },
  forest: { jelly: 0x3a8cf0, belly: 0x8cc4ff, deep: 0x1a5cc0 },
  elder: { jelly: 0x2456c8, belly: 0x6a96ff, deep: 0x10308a },
  wolf: { jelly: 0x8a8f9c, belly: 0xd8dce4, deep: 0x5a5f6c },
};

export interface SlimeModel {
  root: Group;
  /** Corps (sauts, écrasement à l'atterrissage). */
  body: Group;
  /** Matériaux colorés (teinte d'éclair / de sort via `emissive`). */
  tintable: MeshToonMaterial[];
}

export interface WolfModel extends SlimeModel {
  head: Group;
  tail: Group;
  /** Pattes : avant gauche, avant droite, arrière gauche, arrière droite (pivot à l'épaule / la hanche). */
  legs: [Group, Group, Group, Group];
}

/** Hauteur du centre du tronc du loup au-dessus du sol (pattes tendues). */
export const WOLF_HOVER = 17;

/**
 * Loup gris (PROVISOIRE) : tronc allongé, poitrail et collerette crème, dos plus sombre, tête au long museau, oreilles
 * pointues, yeux jaunes sous des sourcils froncés, crocs, queue touffue basse. Regarde vers +z, centre du tronc à
 * l'origine de `body`, pattes jusqu'à y = -WOLF_HOVER.
 */
export function buildWolf(): WolfModel {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const fur = own(0x8a8f9c);
  const back = own(0x5a5f6c);
  const cream = own(0xe4e6ec);
  const dark = own(0x1a1c24);
  const eye = own(0xffd23a, 0x5a4000);
  const white = own(0xffffff, 0x555555);
  const nose = own(0x2a2a30);
  // tronc, dos plus sombre, collerette de poils (cônes) autour du cou
  add(body, new CapsuleGeometry(8.5, 15, 8, 16), fur, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(body, new CapsuleGeometry(6.5, 13, 6, 12), back, [0, 3.6, -1], [Math.PI / 2, 0, 0], [1.05, 1, 0.75]);
  add(body, sph(8, 14, 10), cream, [0, -1.5, 8.5], [0, 0, 0], [1, 1.1, 0.9]);
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4;
    add(body, new ConeGeometry(2.6, 7, 6), i % 2 ? cream : fur, [Math.sin(a) * 7.5, -3 + Math.cos(a) * 1.5, 10 + Math.cos(a) * 2], [Math.PI * 0.85, 0, -Math.sin(a) * 0.5]);
  }
  // tête : crâne, museau long, truffe, mâchoire, crocs, yeux jaunes et sourcils froncés, oreilles pointues
  const head = new Group();
  head.position.set(0, 8, 15);
  body.add(head);
  add(head, sph(7.2, 16, 12), fur, [0, 0, 0], [0, 0, 0], [1.05, 0.95, 1.05]);
  add(head, sph(4.6, 12, 10), back, [0, 3, -1.5], [0, 0, 0], [1.1, 0.7, 1.1]);
  add(head, new CylinderGeometry(2.6, 4.2, 9, 10), fur, [0, -1.6, 7], [Math.PI / 2, 0, 0], [1, 1, 0.8]);
  add(head, sph(3.4, 10, 8), cream, [0, -3.4, 7.5], [0, 0, 0], [1, 0.55, 1.4]);
  add(head, sph(1.7, 8, 6), nose, [0, -0.8, 11.6], [0, 0, 0], [1.2, 0.9, 1]);
  for (const s of [-1, 1]) {
    add(head, new ConeGeometry(0.6, 2.2, 5), white, [s * 1.5, -4.6, 9.8], [Math.PI, 0, 0]);
    add(head, sph(1.6, 10, 8), eye, [s * 3.3, 1.4, 5.2], [0, 0, 0], [1, 0.8, 0.6]);
    add(head, sph(0.8, 6, 4), dark, [s * 3.3, 1.3, 6]);
    add(head, box(3.6, 0.9, 1), dark, [s * 3.2, 3, 5.4], [0, 0, s * 0.4]);
    add(head, new ConeGeometry(2.6, 7, 6), fur, [s * 3.8, 7.2, -1], [-0.15, 0, -s * 0.2]);
    add(head, new ConeGeometry(1.4, 4.4, 6), cream, [s * 3.8, 6.4, -0.2], [-0.15, 0, -s * 0.2]);
  }
  // queue touffue, portée basse
  const tail = new Group();
  tail.position.set(0, 3, -15);
  body.add(tail);
  add(tail, sph(4.2, 12, 10), fur, [0, -2, -6], [0.9, 0, 0], [1, 1, 2.1]);
  add(tail, sph(3, 10, 8), cream, [0, -6.5, -10.5], [1.1, 0, 0], [1, 1, 1.4]);
  // pattes (pivot en haut), pieds crème
  const legs = ([[-4.5, 9], [4.5, 9], [-4.5, -9], [4.5, -9]] as const).map(([x, z]) => {
    const g = new Group();
    g.position.set(x, -3, z);
    body.add(g);
    add(g, new CylinderGeometry(2.4, 1.8, 12, 8), z > 0 ? fur : back, [0, -6, 0]);
    add(g, sph(2.3, 10, 8), cream, [0, -12.6, 0.6], [0, 0, 0], [1, 0.75, 1.3]);
    return g;
  });
  return { root, body, head, tail, legs: [legs[0], legs[1], legs[2], legs[3]], tintable: [fur, back, cream] };
}

/**
 * Slime bleu (PROVISOIRE) : boule de gelée ronde et basse, ventre plus clair, gros yeux brillants, petite bouche
 * souriante, joues roses, reflet blanc. Le centre du corps est à l'origine de `body`, le dessous à y = -SLIME_HALF.
 * Capitaine : petite couronne dorée et cache-œil.
 */
export const SLIME_HALF = 11;
export function buildSlime(species: MobSpecies): SlimeModel {
  const c = SLIME_COLORS[species];
  const root = new Group();
  const body = new Group();
  root.add(body);
  const jelly = own(c.jelly, new Color(c.deep).multiplyScalar(0.18).getHex());
  const belly = own(c.belly);
  const deep = own(c.deep);
  const white = own(0xffffff, 0x666666);
  const dark = own(0x10183a);
  const pink = own(0xff8fb4, 0x3a1020);
  // gelée : sphère écrasée, base un peu plus large, petit bourrelet en bas
  add(body, new SphereGeometry(15, 28, 20), jelly, [0, 0, 0], [0, 0, 0], [1.12, SLIME_HALF / 15, 1.12]);
  add(body, new TorusGeometry(13.5, 3.2, 10, 28), deep, [0, -SLIME_HALF + 3, 0], [Math.PI / 2, 0, 0]);
  add(body, sph(9, 16, 12), belly, [0, -3, 9], [0, 0, 0], [1.15, 0.75, 0.55]);
  // reflets : grosse tache ovale en haut à gauche, petit point
  add(body, sph(3.6, 12, 8), white, [-6.5, 7, 8], [0, 0, -0.5], [1.4, 0.75, 0.5]);
  add(body, sph(1.4, 8, 6), white, [-2, 9, 7.6]);
  for (const s of [-1, 1]) {
    // yeux : grands ovales sombres, deux reflets
    add(body, sph(3.2, 14, 10), dark, [s * 5.2, 1.5, 14.2], [0, 0, 0], [0.9, 1.25, 0.45]);
    add(body, sph(1.2, 8, 6), white, [s * 5.2 - 0.9, 3, 15.4]);
    add(body, sph(0.6, 6, 4), white, [s * 5.2 + 0.9, 0.4, 15.5]);
    add(body, sph(2.2, 10, 6), pink, [s * 9.6, -2.6, 12.4], [0, s * 0.5, 0], [1, 0.55, 0.35]);
  }
  // bouche : petit sourire
  add(body, new TorusGeometry(1.7, 0.5, 6, 12, Math.PI), dark, [0, -1.6, 15.3], [0, 0, Math.PI]);
  if (species === 'elder') {
    const gold = own(GOLD, 0x3a2a00);
    const crown = new Group();
    crown.position.set(0, SLIME_HALF - 0.5, -1);
    body.add(crown);
    add(crown, new CylinderGeometry(6, 6.5, 3.5, 16, 1, true), gold, [0, 1.6, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(crown, new ConeGeometry(1.4, 4, 6), gold, [Math.sin(a) * 6, 5, Math.cos(a) * 6]);
    }
    add(crown, sph(1.3, 8, 6), own(0xff3a5a, 0x3a0010), [0, 1.8, 6.4]);
    // cache-œil (œil droit du mob = côté -x) et sa lanière
    add(body, new CylinderGeometry(3.6, 3.6, 1, 14), dark, [-5.2, 1.6, 14.9], [Math.PI / 2, 0, 0]);
    add(body, new TorusGeometry(15.6, 0.6, 4, 30), dark, [0, 3, 0.5], [0.15, 0, 0.4]);
  }
  return { root, body, tintable: [jelly, belly, deep] };
}
