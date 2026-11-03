import Phaser from 'phaser';
import { FX } from '../fxParams';

/**
 * Effet d'un soldat empoisonné (mêlée de l'araignée, flaque de poison) : un petit glow vert additif sur le corps et 4 petites têtes de mort
 * (`fx_skull`, vert / vert clair) qui montent en oscillant, grossissent puis s'effacent, décalées dans le temps (chacune a son propre petit halo vert),
 * plus un flot de petites particules vertes lumineuses (fx_dot + halo fx_glow additif) qui montent et rapetissent, comme le sang du stimpack.
 * Réglages : `FX.venom`. Partagé par `SoldierView`.
 */
export class VenomFx {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly skulls: Phaser.GameObjects.Image[];
  private readonly halos: Phaser.GameObjects.Image[];
  /** Petites particules vertes qui montent du soldat (fx_dot) et leur halo doux (fx_glow additif), comme les gouttes du stimpack. */
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparkGlow: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene) {
    const k = FX.venom;
    const base = {
      x: { min: -k.partSpread, max: k.partSpread },
      y: { min: k.partY - 6, max: k.partY + 6 },
      speedY: { min: -k.partRiseMax, max: -k.partRiseMin },
      speedX: { min: -k.partDrift, max: k.partDrift },
      accelerationY: k.partAccel,
      lifespan: { min: k.partLifeMin, max: k.partLifeMax },
      frequency: k.partEvery,
    };
    this.sparkGlow = scene.add.particles(0, 0, 'fx_glow', {
      ...base,
      scale: { start: k.partScale * k.partGlowScale, end: 0 },
      alpha: { start: k.partGlowAlpha, end: 0 },
      tint: k.color,
      blendMode: Phaser.BlendModes.ADD,
    });
    this.sparks = scene.add.particles(0, 0, 'fx_dot', {
      ...base,
      scale: { start: k.partScale, end: 0 },
      alpha: { start: 1, end: 0.2 },
      tint: [k.color, k.colorLight, k.partDark],
    });
    this.glow = scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.halos = [0, 1, 2, 3].map(() => scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    this.skulls = [0, 1, 2, 3].map(() => scene.add.image(0, 0, 'fx_skull').setVisible(false));
  }

  /** `x`, `y` : pied de l'unité (bob et décalage compris) ; `time` en s ; `phase` : déphasage propre à l'unité ; `depth` : profondeur de l'unité. */
  update(x: number, y: number, time: number, phase: number, depth: number): void {
    const k = FX.venom;
    for (const [e, d] of [[this.sparkGlow, 4.7], [this.sparks, 4.8]] as const) {
      e.setVisible(true).setPosition(x, y).setDepth(depth + d);
      if (!e.emitting) e.start();
    }
    this.glow.setVisible(true).setPosition(x, y + k.glowY).setScale(k.glowScale).setAlpha(k.glowAlpha * (0.8 + 0.2 * Math.sin(time * 6 + phase))).setTint(k.color).setDepth(depth + 3);
    this.skulls.forEach((sk, i) => {
      const u = (time * k.speed + i / this.skulls.length + phase * 0.1) % 1; // chaque tête de mort monte, grossit et s'efface en boucle
      const a = k.alpha * Math.sin(u * Math.PI);
      const px = x + (i - 1.5) * k.spacing + Math.sin(time * 4 + i * 2 + phase) * 3;
      const py = y + k.baseY - u * k.rise;
      const sc = k.skullScale + u * k.skullGrow;
      sk.setVisible(true)
        .setPosition(px, py)
        .setScale(sc)
        .setRotation(Math.sin(time * 5 + i * 1.7 + phase) * 0.25)
        .setAlpha(a)
        .setTint(i % 2 ? k.colorLight : k.color)
        .setDepth(depth + 5);
      this.halos[i].setVisible(true).setPosition(px, py).setScale(sc * k.haloScale).setAlpha(a * k.haloAlpha).setTint(k.color).setDepth(depth + 4.9);
    });
  }

  hide(): void {
    if (this.sparks.emitting) {
      this.sparks.stop(); // les particules en l'air finissent leur vie
      this.sparkGlow.stop();
    }
    this.glow.setVisible(false);
    this.skulls.forEach((b) => b.setVisible(false));
    this.halos.forEach((b) => b.setVisible(false));
  }

  destroy(): void {
    this.sparks.destroy();
    this.sparkGlow.destroy();
    this.glow.destroy();
    this.skulls.forEach((b) => b.destroy());
    this.halos.forEach((b) => b.destroy());
  }
}
