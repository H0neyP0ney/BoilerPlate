import { CatmullRomCurve3, Vector3 } from 'three';
import { CAMP, FOREST_X, PATH, WORLD_H, WORLD_W } from '../config';
import { SPAWNS } from '../data/spawns';
import { PATH_RADIUS, type GroundPlan } from '../art/ground';
import { clamp, Rng } from '../util';
import { propSolids, pushOut, type Solid, surfaceUnder, wall } from './solids';

/** Hauteur de marche franchie sans sauter (bord de toit, pente, petit caillou). */
export const STEP = 8;
/** Hauteur du perso pour les collisions (un volume au-dessus de sa tête ne le gêne pas). */
export const BODY_HEIGHT = 64;

export type Zone = 'camp' | 'prairie' | 'forest';

/** Obstacle circulaire (tronc, rocher, mur) : bloque le joueur, pas les Ébats qui volent. */
export interface Obstacle {
  x: number;
  y: number;
  r: number;
}

/** Sortes d'objets du décor (un modèle 3D par sorte, voir `render/models.ts`). */
export type PropKind =
  | 'tree_oak'
  | 'tree_dark'
  | 'tree_pine'
  | 'bush'
  | 'rock'
  | 'rock_big'
  | 'mushroom'
  | 'stump'
  | 'campfire'
  | 'sign'
  | 'house_a'
  | 'house_b'
  | 'stall'
  | 'barrel'
  | 'crate'
  | 'lantern'
  | 'banner'
  | 'fence'
  | 'well'
  | 'wheat'
  | 'hay';

/**
 * Un objet posé : position au sol (x, y du plan = x, z en 3D), rotation autour de la verticale (radians), échelle,
 * étirement le long de l'axe X du modèle (clôtures).
 */
export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  rot: number;
  scale: number;
  sx: number;
}

/** Rayon de collision par sorte (0 = traversable). */
const PROP_RADIUS: Partial<Record<PropKind, number>> = {
  tree_oak: 18,
  tree_dark: 20,
  tree_pine: 15,
  bush: 16,
  rock: 16,
  rock_big: 30,
  stump: 14,
  campfire: 20,
  sign: 8,
  barrel: 12,
  crate: 13,
  lantern: 7,
  banner: 7,
  well: 26,
  hay: 16,
};

const CELL = 128;

/** Place du village, étang et champ de blé (près du camp). */
export const PLAZA = { x: CAMP.x, y: CAMP.y + 10, rx: 170, ry: 120 };
export const LAKE = { x: 330, y: 960, rx: 210, ry: 125 };
export const FIELD = { x: 150, y: 1830, w: 300, h: 170 };

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bruit de valeur 2D lissé, déterministe. */
function noise(x: number, y: number, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Le monde (logique seulement, sans affichage) : une prairie à l'ouest avec le village de départ, une forêt à l'est,
 * un chemin de terre qui les traverse. Liste des objets posés (`props`) et collisions en cercles.
 * Coordonnées du plan : x vers l'est, y vers le sud (en 3D : x et z ; 1 unité = 1 px de l'ancienne version 2D).
 */
export class World implements GroundPlan {
  readonly width = WORLD_W;
  readonly height = WORLD_H;
  readonly plaza = PLAZA;
  readonly lake = LAKE;
  readonly field = FIELD;
  readonly obstacles: Obstacle[] = [];
  readonly props: Prop[] = [];
  /** Points du chemin, espacés de 8 unités. */
  readonly path: { x: number; y: number }[];
  private readonly grid = new Map<number, Obstacle[]>();
  /** Volumes 3D du décor (plateforme), rangés par case. */
  readonly solids: Solid[] = [];
  private readonly solidGrid = new Map<number, Solid[]>();
  private readonly rnd = new Rng(1234);

  constructor() {
    const curve = new CatmullRomCurve3(PATH.map(([x, y]) => new Vector3(x, 0, y)));
    this.path = curve.getSpacedPoints(Math.ceil(curve.getLength() / 8)).map((p) => ({ x: p.x, y: p.z }));
    this.buildLake();
    this.buildVillage();
    this.buildDecor();
  }

  /** > 0 en forêt, < 0 en prairie ; frontière irrégulière. */
  forestness(x: number, y: number): number {
    return x - FOREST_X + (noise(x / 380, y / 380, 3) - 0.5) * 520 + (noise(x / 120, y / 120, 7) - 0.5) * 90;
  }

  pathDistance(x: number, y: number): number {
    let best = Infinity;
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ax, ay] = PATH[i];
      const [bx, by] = PATH[i + 1];
      best = Math.min(best, distToSegment(x, y, ax, ay, bx, by));
    }
    return best;
  }

  zoneAt(x: number, y: number): Zone {
    if (Math.hypot(x - CAMP.x, y - CAMP.y) < 260) return 'camp';
    return this.forestness(x, y) > 0 ? 'forest' : 'prairie';
  }

  /** L'étang bloque le passage : une grille de cercles qui le remplit. */
  private buildLake(): void {
    for (let y = LAKE.y - LAKE.ry; y <= LAKE.y + LAKE.ry; y += 40) {
      for (let x = LAKE.x - LAKE.rx; x <= LAKE.x + LAKE.rx; x += 40) {
        const k = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
        if (k <= 0.85) {
          this.addObstacle(x, y, 30);
          this.addSolid(wall(x, y, 30));
        }
      }
    }
    this.place('rock_big', LAKE.x + LAKE.rx + 20, LAKE.y + 30);
    this.place('rock', LAKE.x - LAKE.rx + 10, LAKE.y + LAKE.ry + 6);
  }

  /** Village de départ : maisons, étal, puits, lanternes, bannières, tonneaux, champ de blé clôturé. */
  private buildVillage(): void {
    const c = CAMP;
    this.place('campfire', c.x, c.y + 40, 0);
    this.house('house_a', c.x - 150, c.y - 150, 84);
    this.house('house_b', c.x + 140, c.y - 170, 66);
    this.house('house_a', c.x - 170, c.y + 250, 84);
    // étal : de face, comptoir sur toute la largeur
    this.place('stall', c.x + 170, c.y + 200, 0);
    for (let dx = -55; dx <= 55; dx += 22) for (const dy of [-12, -36]) this.addObstacle(c.x + 170 + dx, c.y + 200 + dy, 14);
    this.place('well', c.x - 10, c.y - 105, 0);
    for (const [dx, dy] of [[-260, -90], [-40, -150], [270, -95], [-60, 190], [230, 140]] as const) this.place('lantern', c.x + dx, c.y + dy, 0);
    for (const [dx, dy] of [[-215, -110], [-195, -100], [-205, -88]] as const) this.place('barrel', c.x + dx, c.y + dy);
    for (const [dx, dy] of [[75, -120], [104, -98]] as const) this.place('crate', c.x + dx, c.y + dy, this.rnd.real(-0.3, 0.3));
    this.place('barrel', c.x + 110, c.y + 225);
    this.place('crate', c.x + 245, c.y + 210, 0.2);
    this.place('hay', c.x - 250, c.y + 330, 0.4);
    // entrée côté forêt : bannières et panneau
    const ex = c.x + 310;
    this.place('banner', ex, c.y - 20, -Math.PI / 2);
    this.place('banner', ex + 10, c.y + 120, -Math.PI / 2);
    this.place('sign', ex + 60, c.y + 125, -0.4);
    // clôtures autour du village (ouvertes sur le chemin)
    this.fenceLine(c.x + 280, c.y - 260, c.x + 290, c.y - 45);
    this.fenceLine(c.x + 300, c.y + 150, c.x + 280, c.y + 330);
    // champ de blé clôturé
    const f = FIELD;
    for (let y = f.y + 18; y <= f.y + f.h - 6; y += 22) {
      for (let x = f.x + 22; x <= f.x + f.w - 18; x += 34) this.props.push({ kind: 'wheat', x: x + this.rnd.real(-5, 5), y: y + this.rnd.real(-4, 4), rot: this.rnd.real(0, 6), scale: this.rnd.real(0.9, 1.15), sx: 1 });
    }
    this.fenceLine(f.x - 12, f.y - 10, f.x + f.w + 12, f.y - 10);
    this.fenceLine(f.x - 12, f.y + f.h + 12, f.x + f.w + 12, f.y + f.h + 12);
    this.fenceLine(f.x - 12, f.y - 10, f.x - 12, f.y + f.h + 12);
    this.fenceLine(f.x + f.w + 12, f.y - 10, f.x + f.w + 12, f.y + 60);
  }

  /** Maison : façade au sud (y = base), profondeur ~100 vers le nord, obstacles sur toute l'emprise. */
  private house(kind: 'house_a' | 'house_b', x: number, y: number, half: number): void {
    this.props.push({ kind, x, y, rot: 0, scale: 1, sx: 1 });
    for (const so of propSolids(kind, x, y, 0, 1, 1)) this.addSolid(so);
    for (let dx = -half; dx <= half; dx += 24) for (const dy of [-12, -45, -78]) this.addObstacle(x + dx, y + dy, 18);
  }

  /** Clôture droite entre deux points : segments de 64 unités au plus, obstacle tous les 16. */
  private fenceLine(x0: number, y0: number, x1: number, y1: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / 64));
    const rot = -Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const p = { kind: 'fence' as const, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, rot, scale: 1, sx: len / n / 64 };
      this.props.push(p);
      for (const so of propSolids('fence', p.x, p.y, rot, 1, p.sx)) this.addSolid(so);
    }
    for (let d = 0; d <= len; d += 16) this.addObstacle(x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len, 9);
  }

  /** Pose un objet ; obstacle à sa base si sa sorte en a un. */
  private place(kind: PropKind, x: number, y: number, rot = this.rnd.real(0, Math.PI * 2), scale = 1): void {
    this.props.push({ kind, x, y, rot, scale, sx: 1 });
    for (const so of propSolids(kind, x, y, rot, scale, 1)) this.addSolid(so);
    const r = PROP_RADIUS[kind];
    if (r) this.addObstacle(x, y, r * scale);
  }

  private nearSpawnCenter(x: number, y: number, mul: number): boolean {
    return SPAWNS.some((g) => Math.hypot(x - g.x, y - g.y) < g.radius * mul);
  }

  /** Lieu libre pour un objet du décor (hors chemin, village, étang, champ). */
  private isClear(x: number, y: number, path: number): boolean {
    return (
      this.pathDistance(x, y) > path &&
      Math.hypot(x - CAMP.x, y - CAMP.y) > 380 &&
      ((x - LAKE.x) / (LAKE.rx + 70)) ** 2 + ((y - LAKE.y) / (LAKE.ry + 70)) ** 2 > 1 &&
      !(x > FIELD.x - 60 && x < FIELD.x + FIELD.w + 60 && y > FIELD.y - 60 && y < FIELD.y + FIELD.h + 90)
    );
  }

  private buildDecor(): void {
    const rnd = this.rnd;
    const clear = (x: number, y: number, path: number): boolean => this.isClear(x, y, path);
    const tree = (x: number, y: number, kind: 'tree_oak' | 'tree_dark' | 'tree_pine'): void =>
      this.place(kind, x, y, rnd.real(0, Math.PI * 2), rnd.real(0.85, 1.15));

    // Bordure : rideau d'arbres tout autour de la carte
    const border = (x: number, y: number): void => {
      if (!clear(x, y, 70)) return;
      tree(x, y, this.forestness(x, y) > 0 ? rnd.pick(['tree_dark', 'tree_pine'] as const) : 'tree_oak');
    };
    for (let x = 30; x < WORLD_W; x += 62) {
      border(x + rnd.between(-10, 10), rnd.between(20, 70));
      border(x + rnd.between(-10, 10), WORLD_H - rnd.between(10, 40));
    }
    for (let y = 60; y < WORLD_H; y += 62) {
      border(rnd.between(20, 70), y + rnd.between(-10, 10));
      border(WORLD_W - rnd.between(10, 50), y + rnd.between(-10, 10));
    }

    // Forêt : grille irrégulière d'arbres, clairières autour des groupes de mobs
    for (let gy = 140; gy < WORLD_H - 100; gy += 92) {
      for (let gx = 140; gx < WORLD_W - 100; gx += 92) {
        const x = gx + rnd.between(-34, 34);
        const y = gy + rnd.between(-34, 34);
        const f = this.forestness(x, y);
        if (this.pathDistance(x, y) < PATH_RADIUS + 50) continue;
        if (f < 60 || !clear(x, y, 75) || this.nearSpawnCenter(x, y, 0.55)) continue;
        const density = Math.min(0.7, 0.35 + f / 1500);
        if (rnd.frac() < density) tree(x, y, rnd.frac() < 0.6 ? 'tree_dark' : 'tree_pine');
        else if (rnd.frac() < 0.25) this.place('mushroom', x, y);
        else if (rnd.frac() < 0.2) this.place('bush', x, y);
        else if (rnd.frac() < 0.12) this.place('stump', x, y);
      }
    }

    // Prairie : bouts de clôture abandonnés et gros rochers
    let fences = 0;
    for (let tries = 0; tries < 200 && fences < 10; tries++) {
      const x = rnd.between(250, FOREST_X - 250);
      const y = rnd.between(250, WORLD_H - 250);
      if (this.forestness(x, y) > -120 || !clear(x, y, 110) || this.nearSpawnCenter(x, y, 1.05)) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < 150)) continue;
      if (rnd.frac() < 0.5) {
        const a = rnd.real(0, Math.PI);
        this.fenceLine(x - Math.cos(a) * 64, y - Math.sin(a) * 64, x + Math.cos(a) * 64, y + Math.sin(a) * 64);
      } else this.place('rock_big', x, y);
      fences++;
    }

    // Prairie : quelques chênes, buissons, rochers et champignons
    for (let gy = 140; gy < WORLD_H - 100; gy += 150) {
      for (let gx = 140; gx < WORLD_W - 100; gx += 150) {
        const x = gx + rnd.between(-55, 55);
        const y = gy + rnd.between(-55, 55);
        if (this.forestness(x, y) > -30 || !clear(x, y, 70) || this.nearSpawnCenter(x, y, 0.5)) continue;
        const roll = rnd.frac();
        if (roll < 0.16) tree(x, y, 'tree_oak');
        else if (roll < 0.28) this.place('bush', x, y);
        else if (roll < 0.36) this.place('rock', x, y);
        else if (roll < 0.46) this.place('mushroom', x, y);
      }
    }
  }

  private addObstacle(x: number, y: number, r: number): void {
    const o = { x, y, r };
    this.obstacles.push(o);
    const key = this.cellKey(Math.floor(x / CELL), Math.floor(y / CELL));
    const list = this.grid.get(key);
    if (list) list.push(o);
    else this.grid.set(key, [o]);
  }

  private addSolid(s: Solid): void {
    this.solids.push(s);
    const r = s.reach;
    for (let j = Math.floor((s.y - r) / CELL); j <= Math.floor((s.y + r) / CELL); j++) {
      for (let i = Math.floor((s.x - r) / CELL); i <= Math.floor((s.x + r) / CELL); i++) {
        const key = this.cellKey(i, j);
        const list = this.solidGrid.get(key);
        if (list) list.push(s);
        else this.solidGrid.set(key, [s]);
      }
    }
  }

  /** Volumes dont la case contient le point (chaque volume est rangé dans toutes les cases qu'il touche). */
  private solidsNear(x: number, y: number): Solid[] {
    return this.solidGrid.get(this.cellKey(Math.floor(x / CELL), Math.floor(y / CELL))) ?? [];
  }

  /**
   * Sol sous un perso dont les pieds sont à la hauteur `z` : le dessus le plus haut sous lui qui n'est pas plus de
   * STEP au-dessus de ses pieds (0 = le sol). `margin` : rayon du pied (on tient tant qu'un bout touche).
   */
  floorAt(x: number, y: number, z: number, margin: number): number {
    let floor = 0;
    for (const s of this.solidsNear(x, y)) {
      const h = surfaceUnder(s, x, y, margin);
      if (h > floor && h <= z + STEP) floor = h;
    }
    return floor;
  }

  /**
   * Déplacement d'un perso (cercle de rayon `r`, pieds à la hauteur `z`) : repoussé par les volumes qui sont des murs
   * à sa hauteur (dessus à plus de STEP au-dessus de ses pieds, bas sous sa tête) ; les plateformes `oneWay` ne
   * bloquent jamais. Bords de la carte compris.
   */
  move(x: number, y: number, r: number, z: number): { x: number; y: number } {
    for (let pass = 0; pass < 2; pass++) {
      for (const s of this.solidsNear(x, y)) {
        if (s.oneWay || s.bottom >= z + BODY_HEIGHT) continue;
        const c = pushOut(s, x, y, r);
        if (!c || c.h <= z + STEP) continue;
        x = c.x;
        y = c.y;
      }
    }
    const pad = 60;
    return { x: clamp(x, pad + r, WORLD_W - pad - r), y: clamp(y, pad + r, WORLD_H - pad - r) };
  }

  /** Le perso serait-il dans un mur à cette position (et cette hauteur) ? */
  blockedAt(x: number, y: number, r: number, z: number): boolean {
    const p = this.move(x, y, r, z);
    return Math.abs(p.x - x) > 0.5 || Math.abs(p.y - y) > 0.5;
  }

  private cellKey(cx: number, cy: number): number {
    return cy * 1000 + cx;
  }

  /** Repousse un cercle hors des obstacles et des bords. */
  resolve(x: number, y: number, r: number): { x: number; y: number } {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const list = this.grid.get(this.cellKey(i, j));
        if (!list) continue;
        for (const o of list) {
          const dx = x - o.x;
          const dy = y - o.y;
          const min = r + o.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.001;
          x = o.x + (dx / d) * min;
          y = o.y + (dy / d) * min;
        }
      }
    }
    const pad = 60;
    return { x: clamp(x, pad + r, WORLD_W - pad - r), y: clamp(y, pad + r, WORLD_H - pad - r) };
  }

  blocked(x: number, y: number, r: number): boolean {
    const p = this.resolve(x, y, r);
    return Math.abs(p.x - x) > 0.5 || Math.abs(p.y - y) > 0.5;
  }
}
