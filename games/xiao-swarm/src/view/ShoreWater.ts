import Phaser from 'phaser';
import { DEPTH } from '../config';
import { FOAM_H, WATER_TILE } from '../art/water';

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
  /** Haut-fond clair autour de l'île : largeur (px) et opacité au contact de la côte. */
  shallow: 90,
  shallowAlpha: 0.55,
  /** Bord de sable sous le sol (px au-delà de la zone jouable). */
  sand: 16,
  /** Écume collée à la côte : épaisseur (px), période du souffle (s). */
  foam: 34,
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

/**
 * Eau animée autour de l'île (bord infranchissable de la carte) : rien dans la simulation ni le réseau.
 * Coût : deux TileSprite à la taille de l'écran (fond + reflets, cachés quand aucune eau n'est visible),
 * 8 bandes d'écume (4 côtés × écume collée + vague qui arrive), quelques éclats et deux Graphics fixes.
 * Textures provisoires : `art/water.ts`.
 */
export class ShoreWater {
  private readonly water: Phaser.GameObjects.TileSprite;
  private readonly caustic: Phaser.GameObjects.TileSprite;
  private readonly foam: Phaser.GameObjects.TileSprite[] = [];
  private readonly waves: Phaser.GameObjects.TileSprite[] = [];
  private readonly glints: Glint[] = [];
  private lastMs = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly island: Rect,
  ) {
    const b = island;
    scene.cameras.main.setBackgroundColor(0x2b86ad); // même bleu que le fond d'eau : rien de noir si la texture manque
    this.water = scene.add.tileSprite(0, 0, 16, 16, 'water_tile').setOrigin(0).setDepth(DEPTH.ground - 3).setTileScale(WATER.scale);
    this.caustic = scene.add
      .tileSprite(0, 0, 16, 16, 'water_caustic')
      .setOrigin(0)
      .setDepth(DEPTH.ground - 2.9)
      .setTileScale(WATER.causticScale)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Haut-fond : anneaux clairs de plus en plus transparents vers le large (dessinés une fois).
    const shallow = scene.add.graphics().setDepth(DEPTH.ground - 2.8);
    const rings = 9;
    const step = WATER.shallow / rings;
    for (let i = 0; i < rings; i++) {
      const d = i * step + step / 2;
      shallow.lineStyle(step + 1, 0x7fd8e0, WATER.shallowAlpha * (1 - i / rings) ** 1.6);
      shallow.strokeRoundedRect(b.x - d, b.y - d, b.w + 2 * d, b.h + 2 * d, Math.min(d + 8, 60));
    }

    // Écume collée à la côte et vague qui arrive : une bande par côté, son bord blanc (bas de la texture) tourné vers l'île.
    for (let side = 0; side < 4; side++) {
      const len = (side % 2 === 0 ? b.w : b.h) + 2 * WATER.foam;
      this.foam.push(this.strip(len, side, DEPTH.ground - 2.5));
      this.waves.push(this.strip(len, side, DEPTH.ground - 2.6));
    }

    // Bord de sable sous le sol : la côte, entre l'écume et la terre.
    scene.add
      .graphics()
      .setDepth(DEPTH.ground - 0.5)
      .fillStyle(0xc9a877, 1)
      .fillRoundedRect(b.x - WATER.sand, b.y - WATER.sand, b.w + 2 * WATER.sand, b.h + 2 * WATER.sand, WATER.sand + 6)
      .fillStyle(0x9c7f58, 1)
      .fillRoundedRect(b.x - WATER.sand / 2, b.y - WATER.sand / 2, b.w + WATER.sand, b.h + WATER.sand, WATER.sand);

    for (let i = 0; i < WATER.glints; i++) {
      const img = scene.add.image(0, 0, 'fx_dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.ground - 2.4).setVisible(false);
      this.glints.push({ img, t: Math.random(), life: 0 }); // vue seulement : Math.random autorisé (pas dans sim/)
    }
  }

  /** Bande d'écume du côté `side` (0 haut, 1 droite, 2 bas, 3 gauche). */
  private strip(len: number, side: number, depth: number): Phaser.GameObjects.TileSprite {
    return this.scene.add
      .tileSprite(0, 0, len, FOAM_H, 'water_foam')
      .setOrigin(0.5, 1)
      .setRotation((side * Math.PI) / 2)
      .setDepth(depth);
  }

  /** Pose une bande du côté `side` à `d` px de la côte, vers le large. */
  private place(s: Phaser.GameObjects.TileSprite, side: number, d: number): void {
    const b = this.island;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    if (side === 0) s.setPosition(cx, b.y - d);
    else if (side === 1) s.setPosition(b.x + b.w + d, cy);
    else if (side === 2) s.setPosition(cx, b.y + b.h + d);
    else s.setPosition(b.x - d, cy);
  }

  update(view: Phaser.Geom.Rectangle, timeMs: number): void {
    const dt = this.lastMs < 0 ? 0 : Math.min(0.1, (timeMs - this.lastMs) / 1000);
    this.lastMs = timeMs;
    const t = timeMs / 1000;
    const b = this.island;
    // Aucune eau à l'écran (caméra au milieu de l'île) : on ne dessine rien.
    const margin = WATER.shallow + WATER.waveFrom + FOAM_H;
    const seen = view.x < b.x + margin || view.y < b.y + margin || view.right > b.x + b.w - margin || view.bottom > b.y + b.h - margin;
    this.water.setVisible(seen);
    this.caustic.setVisible(seen);
    for (const s of this.foam) s.setVisible(seen);
    for (const s of this.waves) s.setVisible(seen);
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

    // Écume collée : elle respire (épaisseur et opacité) ; vague : arrive du large en s'effaçant au contact.
    const breath = 0.5 + 0.5 * Math.sin((t / WATER.foamPeriod) * Math.PI * 2);
    const p = (t / WATER.wavePeriod) % 1;
    for (let side = 0; side < 4; side++) {
      const foam = this.foam[side];
      this.place(foam, side, -4);
      foam.setScale(1, (WATER.foam / FOAM_H) * (0.8 + 0.35 * breath)).setAlpha(0.65 + 0.3 * breath);
      foam.setTilePosition(t * (side % 2 ? 4 : -4), 0);
      const wave = this.waves[side];
      this.place(wave, side, WATER.waveFrom * (1 - p));
      wave.setScale(1, (WATER.foam / FOAM_H) * 0.7).setAlpha(Math.sin(p * Math.PI) * 0.55);
      wave.setTilePosition(t * (side % 2 ? -7 : 7) + 90, 0);
    }

    this.updateGlints(view, dt);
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

  /** Éclats : petits reflets allongés qui apparaissent et s'éteignent, toujours sur l'eau visible. */
  private updateGlints(view: Phaser.Geom.Rectangle, dt: number): void {
    const b = this.island;
    const pad = WATER.sand + 6;
    for (const g of this.glints) {
      g.t += dt / Math.max(g.life, 0.01);
      if (g.t >= 1) {
        g.t = 0;
        g.life = WATER.glintLife[0] + Math.random() * (WATER.glintLife[1] - WATER.glintLife[0]);
        let placed = false;
        for (let k = 0; k < 4 && !placed; k++) {
          const x = view.x + Math.random() * view.width;
          const y = view.y + Math.random() * view.height;
          if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) continue; // sur l'île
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
