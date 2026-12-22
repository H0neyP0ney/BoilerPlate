import { CatmullRomCurve3, Vector3 } from 'three';
import { CAMP, CENTER, coastR, FOREST_R, PATH, SEA, WORLD_H, WORLD_W } from '../config';
import { SPAWNS } from '../data/spawns';
import { PATH_RADIUS, type GroundPlan } from '../art/ground';
import { clamp, Rng } from '../util';
import { propSolids, pushOut, type Solid, surfaceUnder } from './solids';

/** Hauteur de marche franchie sans sauter (bord de toit, pente, petit caillou). */
export const STEP = 8;
/** Hauteur du perso pour les collisions (un volume au-dessus de sa tête ne le gêne pas). */
export const BODY_HEIGHT = 64;

export type Zone = 'camp' | 'prairie' | 'forest';

/** Obstacle circulaire (tronc, rocher, mur) : bloque le joueur et les slimes (`Game.solid`). */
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
  | 'hay'
  | 'reed';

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
  /** Hauteur du terrain sous l'objet (posée par `World.buildHeights`). */
  z?: number;
}

/**
 * Relief du terrain : collines douces (bruit lissé) dans la prairie et la forêt ; plat sur le chemin, le village, la
 * place, l'étang, le champ, au pied des bâtiments et aux bords de la carte (raccord avec le sol plat au-delà).
 */
export const HILLS = {
  /** Hauteur maximale d'une colline (le saut monte à ~120). */
  height: 95,
  /** Taille des collines (unités : longueur d'onde du bruit principal). */
  scale: 420,
  /** Pas de la grille de hauteurs (et des sommets du sol 3D). */
  step: 16,
  /** Plat jusqu'à `flat` unités du bord de ces zones, puis la pente monte jusqu'à `ramp` unités plus loin. */
  path: { flat: 30, ramp: 150 },
  village: { flat: 420, ramp: 260 },
  around: { flat: 40, ramp: 140 },
  edge: { flat: 70, ramp: 260 },
};

/** Objets posés sur du plat (le relief s'aplatit autour d'eux). */
const FLAT_KINDS: PropKind[] = ['house_a', 'house_b', 'stall', 'well', 'campfire', 'hay', 'fence'];

const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Rayon de collision par sorte (0 = traversable). */
const PROP_RADIUS: Partial<Record<PropKind, number>> = {
  tree_oak: 18,
  tree_dark: 20,
  tree_pine: 15,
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

/** Place du village, étang (dans la prairie, au nord-ouest) et champ de blé (au sud-ouest du village). */
export const PLAZA = { x: CAMP.x, y: CAMP.y + 10, rx: 170, ry: 120 };
export const LAKE = { x: CAMP.x - 560, y: CAMP.y - 430, rx: 210, ry: 125 };
export const FIELD = { x: CAMP.x - 270, y: CAMP.y + 390, w: 300, h: 170 };

/**
 * Étang peu profond : on le traverse à pied, de l'eau jusqu'aux chevilles. Le fond descend en cuvette jusqu'à
 * `depth` sous le sol (la surface de l'eau est à `surface`) ; on y marche `slow` fois moins vite.
 */
export const WATER = { surface: 1.2, depth: 9, slow: 0.78 } as const;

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
  /** Hauteurs du terrain sur une grille de pas `HILLS.step` (lues en bilinéaire par `heightAt`). */
  private heights = new Float32Array(0);
  readonly hCols = Math.floor(WORLD_W / HILLS.step) + 1;
  readonly hRows = Math.floor(WORLD_H / HILLS.step) + 1;

  constructor() {
    const curve = new CatmullRomCurve3(PATH.map(([x, y]) => new Vector3(x, 0, y)));
    this.path = curve.getSpacedPoints(Math.ceil(curve.getLength() / 8)).map((p) => ({ x: p.x, y: p.z }));
    this.buildLake();
    this.buildVillage();
    this.buildDecor();
    this.buildHeights();
  }

  /** Hauteur du terrain en (x, y) (0 hors de la carte et sur les zones plates). */
  heightAt(x: number, y: number): number {
    const fx = x / HILLS.step;
    const fy = y / HILLS.step;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    if (i < 0 || j < 0 || i >= this.hCols - 1 || j >= this.hRows - 1) return SEA.floor;
    const tx = fx - i;
    const ty = fy - j;
    const h = this.heights;
    const k = j * this.hCols + i;
    const a = h[k] + (h[k + 1] - h[k]) * tx;
    const b = h[k + this.hCols] + (h[k + this.hCols + 1] - h[k + this.hCols]) * tx;
    return a + (b - a) * ty;
  }

  /** Hauteur d'un sommet de la grille (sol 3D). */
  heightCell(i: number, j: number): number {
    return this.heights[j * this.hCols + i] ?? 0;
  }

  /**
   * Calcule la grille de hauteurs, puis pose les objets et leurs volumes dessus (un arbre sur une colline monte avec
   * elle). Bruit à deux échelles ; « aplatissement » = 0 sur les zones plates, 1 en pleine nature.
   */
  private buildHeights(): void {
    const H = HILLS;
    const flatProps = this.props.filter((p) => FLAT_KINDS.includes(p.kind));
    this.heights = new Float32Array(this.hCols * this.hRows);
    for (let j = 0; j < this.hRows; j++) {
      for (let i = 0; i < this.hCols; i++) {
        const x = i * H.step;
        const y = j * H.step;
        // fond de l'étang : cuvette sous la surface de l'eau
        const lk = Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);
        if (lk < 1) {
          this.heights[j * this.hCols + i] = -WATER.depth * smooth((1 - lk) / 0.3);
          continue;
        }
        // rivage : plage qui plonge doucement sous la mer, puis le fond
        const sh = this.shore(x, y);
        if (sh < SEA.beach) {
          this.heights[j * this.hCols + i] = Math.max(SEA.floor, (sh - SEA.beach) * SEA.slope);
          continue;
        }
        let m = smooth((sh - SEA.beach - H.edge.flat) / H.edge.ramp);
        if (m <= 0) continue;
        m *= smooth((Math.hypot(x - CAMP.x, y - CAMP.y) - H.village.flat) / H.village.ramp);
        if (m <= 0) continue;
        m *= smooth((this.pathDistance(x, y) - PATH_RADIUS - H.path.flat) / H.path.ramp);
        if (m <= 0) continue;
        // étang et champ : distance approchée au bord de l'ellipse / du rectangle
        const le = Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);
        m *= smooth(((le - 1) * Math.min(LAKE.rx, LAKE.ry) - H.around.flat) / H.around.ramp);
        const fdx = Math.max(FIELD.x - x, 0, x - FIELD.x - FIELD.w);
        const fdy = Math.max(FIELD.y - y, 0, y - FIELD.y - FIELD.h);
        m *= smooth((Math.hypot(fdx, fdy) - H.around.flat) / H.around.ramp);
        for (const p of flatProps) {
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < 400) m *= smooth((d - 60 - H.around.flat) / H.around.ramp);
        }
        if (m <= 0) continue;
        // collines : bruit principal + petit bruit de détail, centrés pour avoir des creux et des bosses douces
        const n = noise(x / H.scale, y / H.scale, 11) * 0.75 + noise(x / (H.scale * 0.4), y / (H.scale * 0.4), 12) * 0.25;
        this.heights[j * this.hCols + i] = Math.max(0, n - 0.22) / 0.78 * H.height * m;
      }
    }
    // objets et volumes posés sur le terrain
    for (const p of this.props) p.z = this.heightAt(p.x, p.y);
    for (const so of this.solids) {
      if (so.top >= 1e6) continue;
      const z = this.heightAt(so.x, so.y);
      so.top += z;
      so.bottom += z;
    }
  }

  /** > 0 en forêt, < 0 en prairie ; frontière irrégulière, en couronne autour du village. */
  forestness(x: number, y: number): number {
    return Math.hypot(x - CENTER.x, y - CENTER.y) - FOREST_R + (noise(x / 380, y / 380, 3) - 0.5) * 380 + (noise(x / 120, y / 120, 7) - 0.5) * 90;
  }

  /** Distance au rivage de l'île (> 0 sur l'île, < 0 en mer), le long du rayon depuis le centre. */
  shore(x: number, y: number): number {
    return coastR(Math.atan2(y - CENTER.y, x - CENTER.x)) - Math.hypot(x - CENTER.x, y - CENTER.y);
  }

  /** Dans l'étang ? */
  private inLake(x: number, y: number): boolean {
    return ((x - LAKE.x) / (LAKE.rx * 0.9)) ** 2 + ((y - LAKE.y) / (LAKE.ry * 0.88)) ** 2 < 1;
  }

  /** Dans l'eau (étang, ou mer au bord de l'île) ? */
  inWater(x: number, y: number): boolean {
    return this.inLake(x, y) || (this.shore(x, y) < SEA.beach && this.heightAt(x, y) < SEA.surface);
  }

  /** Niveau de l'eau en (x, y) : étang ou mer. */
  waterLevel(x: number, y: number): number {
    return this.inLake(x, y) ? WATER.surface : SEA.surface;
  }

  /** Hauteur de ce qui est visible au sol : la surface de l'eau sur l'étang et la mer, sinon le terrain. */
  surfaceAt(x: number, y: number): number {
    const h = this.heightAt(x, y);
    return this.inWater(x, y) ? Math.max(h, this.waterLevel(x, y)) : h;
  }

  /** Garde un cercle de rayon `r` sur l'île (on peut entrer un peu dans la mer : `SEA.reach`). */
  private keepIn(x: number, y: number, r: number): { x: number; y: number } {
    const dx = x - CENTER.x;
    const dy = y - CENTER.y;
    const d = Math.hypot(dx, dy);
    const max = coastR(Math.atan2(dy, dx)) + SEA.reach - r;
    if (d <= max) return { x, y };
    return { x: CENTER.x + (dx / d) * max, y: CENTER.y + (dy / d) * max };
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

  /** Étang peu profond (traversable, voir `WATER`) : rochers et touffes de roseaux 3D sur la rive. */
  private buildLake(): void {
    const rnd = this.rnd;
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + rnd.real(-0.08, 0.08);
      // les pieds dans l'eau ou juste au bord
      const k = rnd.real(0.84, 1.02);
      const x = LAKE.x + Math.cos(a) * LAKE.rx * k;
      const y = LAKE.y + Math.sin(a) * LAKE.ry * k;
      if (Math.hypot(x - (LAKE.x + LAKE.rx + 20), y - (LAKE.y + 30)) < 50) continue;
      this.props.push({ kind: 'reed', x, y, rot: rnd.real(0, Math.PI * 2), scale: rnd.real(0.8, 1.25), sx: 1 });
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
      // rien sur la plage ni dans la mer
      this.shore(x, y) > 170 &&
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
      const x = rnd.between(CENTER.x - FOREST_R, CENTER.x + FOREST_R);
      const y = rnd.between(CENTER.y - FOREST_R, CENTER.y + FOREST_R);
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
    // le terrain (collines) se monte toujours en marchant
    let floor = this.heightAt(x, y);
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
    return this.keepIn(x, y, r);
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
    return this.keepIn(x, y, r);
  }

  blocked(x: number, y: number, r: number): boolean {
    const p = this.resolve(x, y, r);
    return Math.abs(p.x - x) > 0.5 || Math.abs(p.y - y) > 0.5;
  }
}
