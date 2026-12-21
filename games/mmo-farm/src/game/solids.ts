import type { PropKind } from './World';

/**
 * Collisions en 3D du décor (plateforme façon « Only Up ») : chaque objet a des volumes simples, calés sur son modèle
 * (`render/models.ts`), sur lesquels le perso peut monter. Coordonnées du plan : (x, y) ; hauteur : z (0 = sol).
 *
 * Un volume est un cylindre (`r`) ou une boîte orientée (`hw` × `hd`), de `bottom` à `top`. Le dessus d'une boîte peut
 * être incliné (`slope` : pente le long de son axe z local) ou en toit à deux pans (`ridge` : le dessus descend de
 * `ridge` par unité d'écart au faîte). `oneWay` : plateforme qu'on traverse par les côtés et par en dessous mais sur
 * laquelle on atterrit par au-dessus (feuillages, toits qui débordent, panneau).
 */
export interface Solid {
  x: number;
  y: number;
  /** Rotation (radians, comme `Prop.rot`) : cos et sin. */
  cos: number;
  sin: number;
  r: number;
  hw: number;
  hd: number;
  /** Centre du volume en repère local (z local de la pente / du faîte). */
  lx: number;
  lz: number;
  bottom: number;
  top: number;
  slope: number;
  ridge: number;
  oneWay: boolean;
  /** Rayon englobant (recherche rapide). */
  reach: number;
}

/** Volume d'une sorte d'objet, en repère local du modèle (avant rotation et échelle). */
interface Shape {
  /** Centre local (x, z du modèle). */
  at?: [number, number];
  r?: number;
  hw?: number;
  hd?: number;
  top: number;
  bottom?: number;
  slope?: number;
  ridge?: number;
  oneWay?: boolean;
}

/** Couronne d'arbre : boule de rayon `r` centrée en (x, y, z) du modèle → plateforme sur le dessus du feuillage. */
const crown = (r: number, x: number, y: number, z: number): Shape => ({ at: [x, z], r: r * 0.78, top: y + r * 0.72, bottom: y - r * 0.4, oneWay: true });

/** Maison : soubassement, murs, toit à deux pans (débord en plateforme), cheminée. Voir `house()` de models.ts. */
function house(w: number, wallH: number): Shape[] {
  const d = 102;
  const z = -50;
  const base = 14 + wallH;
  return [
    { at: [0, z], hw: w / 2 + 5, hd: d / 2 + 5, top: 14 },
    { at: [0, z], hw: w / 2, hd: d / 2, top: base },
    { at: [0, z], hw: w / 2 + 12, hd: d / 2 + 12, top: base + 58, ridge: 58 / (d / 2 + 12), bottom: base - 4, oneWay: true },
    { at: [w * 0.28, z - 22], hw: 8, hd: 8, top: base + 60, bottom: base + 10 },
  ];
}

const SHAPES: Partial<Record<PropKind, Shape[]>> = {
  tree_oak: [{ r: 11, top: 52 }, crown(38, 0, 80, 0), crown(28, -26, 64, 8), crown(26, 24, 66, -6), crown(22, 4, 104, 4)],
  tree_dark: [{ r: 12, top: 58 }, crown(40, 0, 88, 0), crown(30, -26, 70, 6), crown(30, 24, 74, -8), crown(24, 0, 116, 0)],
  // sapin : trois étages de branches (bas des cônes) et la pointe
  tree_pine: [
    { r: 8, top: 30 },
    { r: 30, top: 36, bottom: 26, oneWay: true },
    { r: 22, top: 66, bottom: 56, oneWay: true },
    { r: 14, top: 94, bottom: 86, oneWay: true },
    { r: 5, top: 124, bottom: 110, oneWay: true },
  ],
  bush: [{ r: 18, top: 26 }],
  rock: [{ r: 16, top: 18 }],
  rock_big: [{ r: 30, top: 34 }, { at: [26, 12], r: 14, top: 15 }],
  mushroom: [{ r: 9, top: 15 }, { at: [10, 6], r: 5.5, top: 9 }],
  stump: [{ r: 14, top: 15 }],
  campfire: [{ r: 20, top: 9 }],
  sign: [{ r: 4, top: 30 }, { at: [0, 2.5], hw: 29, hd: 3, top: 50, bottom: 29, oneWay: true }],
  house_a: house(176, 74),
  house_b: house(140, 96),
  stall: [
    { at: [0, -24], hw: 66, hd: 16, top: 31 },
    // toit rayé, incliné : plus haut au fond (z = -46) qu'à l'avant (z = -6)
    { at: [0, -26], hw: 69, hd: 26, top: 79, slope: -0.29, bottom: 70, oneWay: true },
    ...[-62, 62].flatMap((x): Shape[] => [{ at: [x, -6], r: 3.5, top: 72 }, { at: [x, -46], r: 3.5, top: 84 }]),
  ],
  barrel: [{ r: 12, top: 27 }],
  crate: [{ hw: 12.5, hd: 12.5, top: 24 }],
  lantern: [{ r: 5, top: 59 }],
  banner: [{ r: 5, top: 102 }],
  fence: [{ hw: 32, hd: 4, top: 30 }],
  well: [
    { r: 26, top: 21 },
    // petit toit à deux pans (faîte le long de x)
    { hw: 29, hd: 30, top: 78, ridge: 0.6, bottom: 58, oneWay: true },
  ],
  hay: [{ hw: 15, hd: 16, top: 32, ridge: 0.5 }],
};

/** Volumes d'un objet posé (position, rotation, échelle, étirement `sx` le long de son axe x). */
export function propSolids(kind: PropKind, x: number, y: number, rot: number, scale: number, sx: number): Solid[] {
  const shapes = SHAPES[kind];
  if (!shapes) return [];
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  return shapes.map((s) => {
    const lx = (s.at?.[0] ?? 0) * scale * sx;
    const lz = (s.at?.[1] ?? 0) * scale;
    const r = (s.r ?? 0) * scale;
    const hw = (s.hw ?? 0) * scale * sx;
    const hd = (s.hd ?? 0) * scale;
    return {
      x,
      y,
      cos,
      sin,
      r,
      hw,
      hd,
      lx,
      lz,
      bottom: (s.bottom ?? 0) * scale,
      top: s.top * scale,
      slope: s.slope ?? 0,
      ridge: s.ridge ?? 0,
      oneWay: s.oneWay ?? false,
      reach: Math.hypot(lx, lz) + (r || Math.hypot(hw, hd)),
    };
  });
}

/** Mur invisible (étang) : cylindre infranchissable. */
export function wall(x: number, y: number, r: number): Solid {
  return { x, y, cos: 1, sin: 0, r, hw: 0, hd: 0, lx: 0, lz: 0, bottom: 0, top: 1e6, slope: 0, ridge: 0, oneWay: false, reach: r };
}

/** Point du plan en repère local du volume (rotation inverse de `Prop.rot`, comme `makeRotationY`). */
function toLocal(s: Solid, x: number, y: number): [number, number] {
  const dx = x - s.x;
  const dy = y - s.y;
  return [dx * s.cos - dy * s.sin, dx * s.sin + dy * s.cos];
}

function toWorld(s: Solid, lx: number, lz: number): [number, number] {
  return [s.x + lx * s.cos + lz * s.sin, s.y - lx * s.sin + lz * s.cos];
}

/** Hauteur du dessus du volume au point local (lx, lz) (pente, toit). */
function topAt(s: Solid, lz: number): number {
  const dz = lz - s.lz;
  return s.top + s.slope * dz - s.ridge * Math.abs(dz);
}

/**
 * Hauteur du dessus sous un point (cercle de rayon `margin` autour), ou -Infinity s'il n'est pas au-dessus du volume.
 * Le point le plus haut sous le cercle compte (on tient debout tant qu'un bout du pied touche).
 */
export function surfaceUnder(s: Solid, x: number, y: number, margin: number): number {
  const [lx, lz] = toLocal(s, x, y);
  if (s.hw === 0) {
    return Math.hypot(lx - s.lx, lz - s.lz) <= s.r + margin ? s.top : -Infinity;
  }
  if (Math.abs(lx - s.lx) > s.hw + margin || Math.abs(lz - s.lz) > s.hd + margin) return -Infinity;
  // point du dessus le plus haut sous le pied : le plus proche du faîte (ou du haut de la pente)
  const cz = Math.max(s.lz - s.hd, Math.min(s.lz + s.hd, lz));
  let best = topAt(s, cz);
  for (const off of [-margin, margin]) {
    const z = Math.max(s.lz - s.hd, Math.min(s.lz + s.hd, lz + off));
    best = Math.max(best, topAt(s, z));
  }
  return best;
}

/**
 * Repousse un cercle (x, y, rayon r) hors du volume par les côtés ; null s'il ne le touche pas.
 * `h` : hauteur du dessus au point de contact (pour décider si c'est un mur ou une marche).
 */
export function pushOut(s: Solid, x: number, y: number, r: number): { x: number; y: number; h: number } | null {
  const [lx, lz] = toLocal(s, x, y);
  if (s.hw === 0) {
    const dx = lx - s.lx;
    const dz = lz - s.lz;
    const min = r + s.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return null;
    const d = Math.sqrt(d2) || 0.001;
    const [wx, wy] = toWorld(s, s.lx + (dx / d) * min, s.lz + (dz / d) * min);
    return { x: wx, y: wy, h: s.top };
  }
  const dx = lx - s.lx;
  const dz = lz - s.lz;
  // point de la boîte le plus proche du centre du cercle
  const cx = Math.max(-s.hw, Math.min(s.hw, dx));
  const cz = Math.max(-s.hd, Math.min(s.hd, dz));
  const ex = dx - cx;
  const ez = dz - cz;
  const d2 = ex * ex + ez * ez;
  const h = topAt(s, s.lz + cz);
  if (d2 > 0) {
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2);
    const [wx, wy] = toWorld(s, s.lx + cx + (ex / d) * r, s.lz + cz + (ez / d) * r);
    return { x: wx, y: wy, h };
  }
  // centre dans la boîte : sortie par le côté le plus proche
  const px = s.hw - Math.abs(dx);
  const pz = s.hd - Math.abs(dz);
  let nx = dx;
  let nz = dz;
  if (px < pz) nx = Math.sign(dx || 1) * (s.hw + r);
  else nz = Math.sign(dz || 1) * (s.hd + r);
  const [wx, wy] = toWorld(s, s.lx + nx, s.lz + nz);
  return { x: wx, y: wy, h };
}
