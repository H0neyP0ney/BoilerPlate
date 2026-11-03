import Phaser from 'phaser';
import { DEPTH } from '../config';
import { WATER_TILE } from '../art/water';

/** Réglages de l'eau autour de l'île (affichage seulement). */
const WATER = {
  /** Échelle d'affichage des textures d'eau et de reflets (une période de texture = 256 × échelle px). */
  scale: 1.5,
  causticScale: 1.9,
  /** Dérive des textures (px de texture par seconde) : fond et reflets dans des sens différents. */
  driftX: 6,
  driftY: 3,
  causticX: -9,
  causticY: 5,
  /** Opacité du voile de reflets (additif) et amplitude de son « souffle ». */
  causticAlpha: 0.13,
  causticPulse: 0.04,
  /**
   * Côte : distance (px) entre le bord de la zone jouable et l'eau, qui varie le long du rivage (`base` ± ondulations, plus quelques
   * avancées de sable `capes`), jamais moins de `min` : la squad, bloquée au bord de la zone jouable, ne marche jamais dans l'eau.
   */
  coast: { base: 34, min: 8, waves: [[900, 16], [350, 10], [140, 5]] as [number, number][], capes: 7, capeSize: 34, capeWidth: 140 },
  /**
   * Plage, mesurée depuis la côte vers l'intérieur (même largeur tout le long du rivage, elle en suit la forme) : sable mouillé (`wetWidth`),
   * sable clair (`white`), fondu du sable clair vers l'ocre (`whiteFade`), ocre plein (`ochre`, teinte `sandBlend`), puis l'ocre se fond dans
   * le sol sur `fadeWidth` px ; `fade` = [part du fondu, opacité] de chaque palier, du sol vers la plage. Là où la côte est proche du bord
   * de la zone jouable, la plage déborde d'autant plus sur le sol.
   */
  sandBlend: 0xc2683a,
  white: 5,
  whiteFade: 10,
  ochre: 40,
  fadeWidth: 60,
  fade: [[1, 0], [0.72, 0.18], [0.45, 0.45], [0.2, 0.75], [0, 1]] as [number, number][],
  /** Pas (px) entre deux points du rivage. */
  step: 16,
  sand: 0xd2b07c,
  wetSand: 0x9b7a52,
  wetWidth: 9,
  /** Haut-fond clair au-delà de la côte : largeur (px) et opacité au contact. */
  shallow: 100,
  shallowColor: 0x7fd8e0,
  shallowAlpha: 0.55,
  /** Écume collée à la côte : épaisseur (px), période du souffle (s). */
  foam: 7,
  foamPeriod: 3.2,
  /** Vague qui arrive : part du large (`waveFrom` px) jusqu'à la côte en `wavePeriod` s, en s'effaçant au contact. */
  waveFrom: 70,
  wavePeriod: 4.2,
  /** Éclats de lumière sur l'eau : nombre, durée de vie (s). */
  glints: 22,
  glintLife: [0.8, 1.8] as [number, number],
};

type Rect = { x: number; y: number; w: number; h: number };
type Glint = { img: Phaser.GameObjects.Image; t: number; life: number };
/** Point du rivage : point du bord de la zone jouable, normale vers le large, distance de la côte `r`, abscisse `s` le long du bord. */
type ShorePoint = { x: number; y: number; nx: number; ny: number; r: number; s: number; side: number };

/** Générateur seedé : la côte est la même à chaque partie et chez tous les joueurs (pas de `Math.random`). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Eau animée autour de l'île (bord infranchissable de la carte) : rien dans la simulation ni le réseau.
 * La zone jouable reste un rectangle ; seule la côte dessinée, juste au-delà, est irrégulière (plage de largeur variable).
 * Coût : deux TileSprite à la taille de l'écran (fond + reflets), 4 Graphics fixes (plage et haut-fond, un par côté, affichés
 * seulement quand ce côté est à l'écran), un Graphics redessiné à chaque image pour l'écume et la vague (seulement la partie
 * visible du rivage) et quelques éclats ; tout est caché quand aucune eau n'est visible. Textures provisoires : `art/water.ts`.
 */
export class ShoreWater {
  private readonly water: Phaser.GameObjects.TileSprite;
  private readonly caustic: Phaser.GameObjects.TileSprite;
  private readonly beaches: Phaser.GameObjects.Graphics[] = [];
  private readonly surf: Phaser.GameObjects.Graphics;
  private readonly glints: Glint[] = [];
  private readonly shore: ShorePoint[] = [];
  private readonly perimeter: number;
  private readonly coastAt: (s: number) => number;
  private readonly run: Phaser.Math.Vector2[] = [];
  private lastMs = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly island: Rect,
  ) {
    const b = island;
    this.perimeter = 2 * (b.w + b.h);
    this.coastAt = this.makeCoast();
    this.buildShore();

    scene.cameras.main.setBackgroundColor(0x2b86ad); // même bleu que le fond d'eau : rien de noir si la texture manque
    this.water = scene.add.tileSprite(0, 0, 16, 16, 'water_tile').setOrigin(0).setDepth(DEPTH.ground - 3).setTileScale(WATER.scale);
    this.caustic = scene.add
      .tileSprite(0, 0, 16, 16, 'water_caustic')
      .setOrigin(0)
      .setDepth(DEPTH.ground - 2.9)
      .setTileScale(WATER.causticScale)
      .setBlendMode(Phaser.BlendModes.ADD);
    for (let side = 0; side < 4; side++) this.beaches.push(this.drawBeach(side));
    this.surf = scene.add.graphics().setDepth(DEPTH.ground + 0.35);

    for (let i = 0; i < WATER.glints; i++) {
      const img = scene.add.image(0, 0, 'fx_dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.ground - 2.4).setVisible(false);
      this.glints.push({ img, t: Math.random(), life: 0 }); // vue seulement : Math.random autorisé (pas dans sim/)
    }
  }

  /** Distance de la côte selon l'abscisse `s` le long du bord : ondulations périodiques sur tout le tour, plus quelques avancées de sable. */
  private makeCoast(): (s: number) => number {
    const P = this.perimeter;
    const C = WATER.coast;
    const rnd = seeded(0x5e0a57);
    const waves = C.waves.map(([len, amp]) => ({ k: Math.max(1, Math.round(P / len)), amp, ph: rnd() * Math.PI * 2 }));
    const capes = Array.from({ length: C.capes }, () => ({ at: rnd() * P, size: C.capeSize * (0.6 + rnd() * 0.8), width: C.capeWidth * (0.6 + rnd() * 0.8) }));
    return (s) => {
      let r = C.base;
      for (const w of waves) r += w.amp * Math.sin((s / P) * Math.PI * 2 * w.k + w.ph);
      for (const c of capes) {
        let d = Math.abs(s - c.at);
        d = Math.min(d, P - d); // le tour se referme
        r += c.size * Math.exp(-((d / c.width) ** 2));
      }
      return Math.max(C.min, r);
    };
  }

  /** Points du rivage, dans l'ordre du tour (haut, droite, bas, gauche), avec un arc de normales à chaque coin. */
  private buildShore(): void {
    const b = this.island;
    const corners = [
      { x: b.x, y: b.y, dx: 1, dy: 0, len: b.w, a0: -Math.PI },
      { x: b.x + b.w, y: b.y, dx: 0, dy: 1, len: b.h, a0: -Math.PI / 2 },
      { x: b.x + b.w, y: b.y + b.h, dx: -1, dy: 0, len: b.w, a0: 0 },
      { x: b.x, y: b.y + b.h, dx: 0, dy: -1, len: b.h, a0: Math.PI / 2 },
    ];
    let s0 = 0;
    for (let side = 0; side < 4; side++) {
      const c = corners[side];
      const r = this.coastAt(s0);
      for (let i = 0; i <= 6; i++) {
        const a = c.a0 + (i / 6) * (Math.PI / 2); // coin arrondi : la normale tourne d'un quart de tour
        this.shore.push({ x: c.x, y: c.y, nx: Math.cos(a), ny: Math.sin(a), r, s: s0, side });
      }
      const n = Math.max(1, Math.round(c.len / WATER.step));
      for (let i = 1; i < n; i++) {
        const s = s0 + (i / n) * c.len;
        // normale du côté = direction du côté tournée d'un quart de tour vers l'extérieur
        this.shore.push({ x: c.x + c.dx * (s - s0), y: c.y + c.dy * (s - s0), nx: c.dy, ny: -c.dx, r: this.coastAt(s), s, side });
      }
      s0 += c.len;
    }
  }

  /** Plage (sable qui se fond dans le sol, sable mouillé au bord de l'eau) et haut-fond d'un côté, tracés une fois en triangles dégradés. */
  private drawBeach(side: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(DEPTH.ground + 0.3);
    const pts = this.shore;
    const at = (p: ShorePoint, d: number): [number, number] => [p.x + p.nx * d, p.y + p.ny * d];
    /** Bande entre les distances d0 et d1 du bord, couleur / opacité c0, a0 côté d0 et c1, a1 côté d1. */
    const band = (p: ShorePoint, n: ShorePoint, d0: (p: ShorePoint) => number, d1: (p: ShorePoint) => number, c0: number, a0: number, c1: number, a1: number): void => {
      const [ax, ay] = at(p, d0(p));
      const [bx, by] = at(n, d0(n));
      const [cx, cy] = at(p, d1(p));
      const [dx, dy] = at(n, d1(n));
      g.fillGradientStyle(c0, c0, c1, c1, a0, a0, a1, a1).fillTriangle(ax, ay, bx, by, cx, cy);
      g.fillGradientStyle(c0, c1, c1, c1, a0, a1, a1, a1).fillTriangle(bx, by, dx, dy, cx, cy);
    };
    const S = WATER.sand;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.side !== side) continue;
      const n = pts[(i + 1) % pts.length];
      const F = WATER.fade;
      const O = WATER.sandBlend;
      // distances depuis le bord de la zone jouable, toutes calées sur la côte (o.r)
      const wet = (o: ShorePoint): number => o.r - WATER.wetWidth;
      const white = (o: ShorePoint): number => wet(o) - WATER.white;
      const whiteFrom = (o: ShorePoint): number => white(o) - WATER.whiteFade;
      const ochreFrom = (o: ShorePoint): number => whiteFrom(o) - WATER.ochre;
      // le fondu (semi-transparent) reste sur le sol : là où la côte s'éloigne du bord, l'ocre plein comble l'écart (sinon l'eau transparaît)
      const fadeFrom = (o: ShorePoint): number => Math.min(ochreFrom(o), 0);
      for (let k = 0; k < F.length - 1; k++) {
        // l'ocre se fond dans le sol : paliers d'opacité
        const [f0, a0] = F[k];
        const [f1, a1] = F[k + 1];
        band(p, n, (o) => fadeFrom(o) - WATER.fadeWidth * f0, (o) => fadeFrom(o) - WATER.fadeWidth * f1, O, a0, O, a1);
      }
      band(p, n, fadeFrom, whiteFrom, O, 1, O, 1);
      band(p, n, whiteFrom, white, O, 1, S, 1);
      band(p, n, white, wet, S, 1, S, 1);
      band(p, n, (o) => o.r - WATER.wetWidth, (o) => o.r, S, 1, WATER.wetSand, 1); // sable mouillé
      band(p, n, (o) => o.r, (o) => o.r + WATER.shallow, WATER.shallowColor, WATER.shallowAlpha, WATER.shallowColor, 0); // haut-fond
    }
    return g;
  }

  update(view: Phaser.Geom.Rectangle, timeMs: number): void {
    const dt = this.lastMs < 0 ? 0 : Math.min(0.1, (timeMs - this.lastMs) / 1000);
    this.lastMs = timeMs;
    const t = timeMs / 1000;
    const b = this.island;
    const reach = WATER.coast.base + WATER.coast.capeSize * 1.4 + WATER.shallow + WATER.waveFrom; // plus loin, aucune trace du rivage
    const inset = WATER.wetWidth + WATER.white + WATER.whiteFade + WATER.ochre + WATER.fadeWidth - WATER.coast.min; // débord maximal de la plage sur le sol
    // Côtés à l'écran (0 haut, 1 droite, 2 bas, 3 gauche) ; aucun : la caméra est au milieu de l'île, on ne dessine rien.
    const vis = [view.y < b.y + inset, view.right > b.x + b.w - inset, view.bottom > b.y + b.h - inset, view.x < b.x + inset];
    const seen = vis.some((v) => v);
    this.water.setVisible(seen);
    this.caustic.setVisible(seen);
    this.surf.clear().setVisible(seen);
    for (let side = 0; side < 4; side++) this.beaches[side].setVisible(vis[side] || vis[(side + 3) % 4]); // un coin est tracé avec le côté qui le suit
    if (!seen) {
      for (const g of this.glints) g.img.setVisible(false);
      return;
    }

    // Fond et reflets : calés sur la grille de la texture (le motif reste fixe dans le monde), seule la dérive bouge.
    this.cover(this.water, view, WATER_TILE * WATER.scale);
    this.cover(this.caustic, view, WATER_TILE * WATER.causticScale);
    this.water.setTilePosition(t * WATER.driftX, t * WATER.driftY);
    this.caustic.setTilePosition(t * WATER.causticX, t * WATER.causticY);
    this.caustic.setAlpha(WATER.causticAlpha + WATER.causticPulse * Math.sin(t * 1.3));

    // Écume collée à la côte (elle respire et ondule) et vague qui arrive du large en s'effaçant au contact.
    const breath = 0.5 + 0.5 * Math.sin((t / WATER.foamPeriod) * Math.PI * 2);
    const p = (t / WATER.wavePeriod) % 1;
    const margin = reach;
    const near = (o: ShorePoint): boolean =>
      o.x > view.x - margin && o.x < view.right + margin && o.y > view.y - margin && o.y < view.bottom + margin;
    this.strokeShore(near, (o) => o.r + 2 + 2 * Math.sin(o.s / 37 + t * 2.1), WATER.foam * (0.7 + 0.6 * breath), 0xffffff, 0.55 + 0.35 * breath);
    this.strokeShore(near, (o) => o.r + WATER.waveFrom * (1 - p) + 3 * Math.sin(o.s / 53 - t * 1.7), 4, 0xeafaff, Math.sin(p * Math.PI) * 0.6);

    this.updateGlints(view, dt);
  }

  /** Trace une ligne qui suit le rivage à la distance `d` du bord, seulement sur les morceaux proches de l'écran. */
  private strokeShore(near: (o: ShorePoint) => boolean, d: (o: ShorePoint) => number, width: number, color: number, alpha: number): void {
    if (alpha <= 0.01) return;
    const g = this.surf.lineStyle(width, color, alpha);
    const pts = this.shore;
    let n = 0;
    const flush = (): void => {
      if (n > 1) g.strokePoints(this.run.slice(0, n));
      n = 0;
    };
    for (let i = 0; i <= pts.length; i++) {
      const o = pts[i % pts.length];
      if (!near(o)) {
        flush();
        continue;
      }
      const v = this.run[n] ?? (this.run[n] = new Phaser.Math.Vector2());
      const k = d(o);
      v.set(o.x + o.nx * k, o.y + o.ny * k);
      n++;
    }
    flush();
  }

  /** Étend `s` sur toute la vue, aligné sur la période `period` de sa texture (pas de glissement quand la caméra bouge). */
  private cover(s: Phaser.GameObjects.TileSprite, view: Phaser.Geom.Rectangle, period: number): void {
    const x = Math.floor(view.x / period) * period;
    const y = Math.floor(view.y / period) * period;
    const w = Math.ceil((view.right - x) / period) * period;
    const h = Math.ceil((view.bottom - y) / period) * period;
    s.setPosition(x, y);
    if (s.width !== w || s.height !== h) s.setSize(w, h);
  }

  /** Vrai si (x, y) est sur l'île ou sa plage : à moins de la distance de la côte (+ marge) du bord de la zone jouable. */
  private onLand(x: number, y: number): boolean {
    const b = this.island;
    const cx = Math.min(Math.max(x, b.x), b.x + b.w);
    const cy = Math.min(Math.max(y, b.y), b.y + b.h);
    const dist = Math.hypot(x - cx, y - cy);
    if (dist === 0) return true;
    // abscisse du point du bord le plus proche, dans l'ordre du tour (haut, droite, bas, gauche)
    let s: number;
    if (cy === b.y && cx < b.x + b.w) s = cx - b.x;
    else if (cx === b.x + b.w && cy < b.y + b.h) s = b.w + (cy - b.y);
    else if (cy === b.y + b.h && cx > b.x) s = b.w + b.h + (b.x + b.w - cx);
    else s = 2 * b.w + b.h + (b.y + b.h - cy);
    return dist < this.coastAt(s) + WATER.foam + 4;
  }

  /** Éclats : petits reflets allongés qui apparaissent et s'éteignent, toujours sur l'eau visible. */
  private updateGlints(view: Phaser.Geom.Rectangle, dt: number): void {
    for (const g of this.glints) {
      g.t += dt / Math.max(g.life, 0.01);
      if (g.t >= 1) {
        g.t = 0;
        g.life = WATER.glintLife[0] + Math.random() * (WATER.glintLife[1] - WATER.glintLife[0]);
        let placed = false;
        for (let k = 0; k < 4 && !placed; k++) {
          const x = view.x + Math.random() * view.width;
          const y = view.y + Math.random() * view.height;
          if (this.onLand(x, y)) continue;
          const s = 0.5 + Math.random() * 0.5;
          g.img.setPosition(x, y).setScale(s * 1.3, s * 0.45);
          placed = true;
        }
        g.img.setVisible(placed);
      }
      g.img.setAlpha(Math.sin(g.t * Math.PI) * 0.8);
    }
  }
}
