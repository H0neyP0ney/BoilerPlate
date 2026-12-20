import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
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

/**
 * Modèles 3D low-poly fabriqués par le code à partir de formes simples (PROVISOIRES : liste dans README.md
 * § Assets provisoires). Tout modèle a ses pieds en y = 0 et regarde vers +z.
 */

// ---------------------------------------------------------------- matériaux et pièces

const matCache = new Map<string, MeshLambertMaterial>();

/** Matériau mat partagé (facettes visibles par défaut : rendu low-poly). */
export function mat(color: number, opts: { flat?: boolean; emissive?: number; side?: 'double' } = {}): MeshLambertMaterial {
  const flat = opts.flat ?? true;
  const key = `${color}|${flat}|${opts.emissive ?? 0}|${opts.side ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new MeshLambertMaterial({ color, flatShading: flat, emissive: opts.emissive ?? 0, side: opts.side === 'double' ? DoubleSide : undefined });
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
  return [P(cyl(trunkR * 0.7, trunkR, trunkH, 7), trunk, [0, trunkH / 2, 0]), ...crowns.map(([r, pos, c]) => P(ico(r), c, pos))];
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
  ctx.fillText('Forêt →', 128, 42);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return new MeshLambertMaterial({ map: t });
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

let PROP_PARTS: Record<PropKind, Part[]> | null = null;

/** Pièces de chaque sorte d'objet du décor (affichées en `InstancedMesh`, une par pièce). */
export function propParts(): Record<PropKind, Part[]> {
  if (PROP_PARTS) return PROP_PARTS;
  const berries = [[-6, 18, 12], [8, 15, 11], [2, 22, 9]].map((p) => P(sph(2.2, 6, 4), 0xe0384a, p as V3));
  PROP_PARTS = {
    tree_oak: tree(0x8a5a33, [[38, [0, 80, 0], 0x63b33d], [28, [-26, 64, 8], 0x55a336], [26, [24, 66, -6], 0x6fc248], [22, [4, 104, 4], 0x7ccf52]], 50, 10),
    tree_dark: tree(0x5e3d24, [[40, [0, 88, 0], 0x2f7a3a], [30, [-26, 70, 6], 0x286b33], [30, [24, 74, -8], 0x37874a], [24, [0, 116, 0], 0x3f9150]], 56, 11),
    tree_pine: [
      P(cyl(5, 7, 30, 6), 0x6e4526, [0, 15, 0]),
      P(cone(38, 48, 7), 0x2d7a4c, [0, 52, 0]),
      P(cone(30, 42, 7), 0x358a55, [0, 80, 0]),
      P(cone(20, 36, 7), 0x3f9a5e, [0, 106, 0]),
    ],
    bush: [P(ico(18), 0x4f9e35, [0, 13, 0], [0, 0, 0], [1, 0.8, 1]), P(ico(13), 0x5aad3c, [-13, 9, 5]), P(ico(12), 0x47913a, [12, 9, -4]), ...berries],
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
      P(box(25, 3, 25), WOOD_DARK, [0, 22.5, 0]),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => P(box(3, 24, 3), WOOD_DARK, [x * 11.5, 12, z * 11.5])),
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
    hay: [P(cyl(16, 16, 30, 10), 0xe6c35a, [0, 16, 0], [0, 0, Math.PI / 2]), P(cyl(16.5, 16.5, 3, 10), 0xc9a040, [0, 16, 0], [0, 0, Math.PI / 2])],
  };
  return PROP_PARTS;
}

// ---------------------------------------------------------------- personnages

/** Matériau propre à un personnage (couleurs modifiables sans toucher au reste du monde). */
function own(color: number, emissive = 0, flat = false): MeshLambertMaterial {
  return new MeshLambertMaterial({ color, emissive, flatShading: flat });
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

export interface MageModel {
  root: Group;
  /** Corps animé (balancement, téléportation) ; `root` reste aux pieds. */
  body: Group;
  /** Cristal du bâton (départ des sorts). */
  tip: Object3D;
  materials: MeshLambertMaterial[];
}

/** Mage chibi : grosse tête, chapeau pointu violet à étoile, robe violette à ourlet doré, cape rouge, bâton à cristal. */
export function buildMage(): MageModel {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const m = {
    robe: own(0x7a4fd0),
    robeDark: own(0x5a35a8),
    gold: own(GOLD, 0x3a2a00),
    cape: own(0xc8323c),
    skin: own(0xffdcc4),
    hair: own(0x6b3f22),
    eye: own(0x2a3a8a),
    white: own(0xffffff, 0x444444),
    blush: own(0xff9fa8),
    boot: own(0x4a2c1c),
    wood: own(0x8a5a33),
    crystal: own(0x5fd3ff, 0x2a9ad8, true),
  };
  // jambes / bottes
  add(body, sph(4.5, 10, 8), m.boot, [5, 3, 1], [0, 0, 0], [1, 0.7, 1.4]);
  add(body, sph(4.5, 10, 8), m.boot, [-5, 3, 1], [0, 0, 0], [1, 0.7, 1.4]);
  // robe, ourlet, ceinture
  add(body, new CylinderGeometry(9, 15, 24, 16), m.robe, [0, 15, 0]);
  add(body, new TorusGeometry(14.6, 1.8, 6, 20), m.gold, [0, 4, 0], [Math.PI / 2, 0, 0]);
  add(body, new TorusGeometry(9.8, 1.6, 6, 18), m.robeDark, [0, 23, 0], [Math.PI / 2, 0, 0]);
  add(body, box(4, 4, 2), m.gold, [0, 23, 10]);
  // cape (moitié arrière d'un cône ouvert)
  const capeMat = own(0xc8323c);
  capeMat.side = DoubleSide;
  m.cape = capeMat;
  add(body, new CylinderGeometry(11, 18, 28, 16, 1, true, Math.PI / 2, Math.PI), capeMat, [0, 16, -1.5]);
  // épaules, col
  add(body, sph(9.5, 14, 10), m.robe, [0, 28, 0], [0, 0, 0], [1.05, 0.7, 0.9]);
  add(body, new TorusGeometry(6.5, 1.5, 6, 16), m.gold, [0, 31, 0.5], [Math.PI / 2, 0, 0]);
  // bras (manches + mains)
  for (const s of [-1, 1]) {
    add(body, new CylinderGeometry(3.2, 5, 13, 10), m.robe, [s * 11.5, 25, 2], [0.3, 0, s * 0.55]);
    add(body, sph(3.6, 10, 8), m.skin, [s * 14.5, 19.5, 5]);
  }
  // tête
  add(body, new SphereGeometry(13, 22, 18), m.skin, [0, 43, 0]);
  add(body, new SphereGeometry(14, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), m.hair, [0, 44, -0.5], [-0.55, 0, 0]);
  add(body, sph(12.5, 16, 12), m.hair, [0, 41, -4.5], [0, 0, 0], [1.08, 1.12, 0.9]);
  for (const x of [-6, 0, 6]) add(body, sph(4.2, 10, 8), m.hair, [x, 51, 9.5], [0, 0, x * 0.04], [1.2, 0.8, 0.8]);
  // yeux, reflets, joues, bouche
  for (const s of [-1, 1]) {
    add(body, sph(2.7, 12, 10), m.eye, [s * 4.8, 42, 11.6], [0, s * 0.35, 0], [0.85, 1.25, 0.55]);
    add(body, sph(0.95, 8, 6), m.white, [s * 4.8 + 0.9, 43.5, 12.9]);
    add(body, sph(2.2, 10, 8), m.blush, [s * 8.2, 38.5, 10.3], [0, s * 0.6, 0], [1, 0.6, 0.4]);
  }
  add(body, sph(1.2, 8, 6), m.boot, [0, 37.6, 12.6], [0, 0, 0], [1.3, 0.55, 0.5]);
  // chapeau : bord, cône incliné vers l'arrière, bandeau doré, étoile
  const hat = new Group();
  hat.position.set(0, 53, -1);
  hat.rotation.set(-0.28, 0, 0.12);
  body.add(hat);
  add(hat, new CylinderGeometry(20, 20, 2, 24), m.robeDark, [0, 0, 0]);
  add(hat, new ConeGeometry(11.5, 32, 16), m.robe, [0, 17, 0]);
  add(hat, new TorusGeometry(11, 1.8, 6, 18), m.gold, [0, 2.5, 0], [Math.PI / 2, 0, 0]);
  const star = add(hat, new OctahedronGeometry(3.6, 0), m.gold, [0, 33.5, 0]);
  star.name = 'star';
  // bâton dans la main droite (côté -x quand il regarde +z)
  const staff = new Group();
  staff.position.set(-15, 0, 6);
  staff.rotation.set(0.12, 0, 0.08);
  body.add(staff);
  add(staff, new CylinderGeometry(1.6, 1.8, 64, 8), m.wood, [0, 30, 0]);
  add(staff, new TorusGeometry(5.5, 1.3, 6, 14, Math.PI * 1.4), m.gold, [0, 63, 0], [0, Math.PI / 2, -Math.PI * 0.2]);
  const crystal = add(staff, new OctahedronGeometry(4.6, 0), m.crystal, [0, 66, 0], [0, 0, 0], [1, 1.4, 1]);
  crystal.name = 'crystal';
  const tip = new Object3D();
  tip.position.set(0, 66, 0);
  staff.add(tip);
  return { root, body, tip, materials: Object.values(m) };
}

/** Couleurs des trois Ébats : corps, ventre, ailes. */
const BAT_COLORS: Record<MobSpecies, { body: number; belly: number; wing: number; ear: number }> = {
  meadow: { body: 0xf28bb0, belly: 0xffd6e2, wing: 0xd8608e, ear: 0xffb8cf },
  forest: { body: 0xd83a3a, belly: 0xffb48a, wing: 0xa82a32, ear: 0xff8a7a },
  elder: { body: 0x7d4fc8, belly: 0xc6a8f0, wing: 0x55308f, ear: 0xb48cff },
};

export interface BatModel {
  root: Group;
  /** Corps en vol (position verticale, battement). */
  body: Group;
  wings: [Group, Group];
  /** Matériaux colorés (teinte d'éclair / de sort via `emissive`). */
  tintable: MeshLambertMaterial[];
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
