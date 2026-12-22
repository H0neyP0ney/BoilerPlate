import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, type Scene, ShaderMaterial } from 'three';

/**
 * Feu de camp en particules (PROVISOIRE, dessiné par le code) : flammes opaques (mélange normal, du jaune pâle
 * au rouge : un mélange additif disparaissait sur le sable clair), petit cœur additif, braises qui montent en
 * zigzag et fumée grise qui s'élève en grossissant. Couleurs sous le seuil du bloom (`BLOOM.threshold` de
 * `Post.ts`) : seul le cœur brille un peu.
 */
export const CAMPFIRE = {
  flames: { count: 60, life: [0.5, 0.9], radius: 9, rise: [45, 70], size: [26, 6], alpha: 1 },
  /** Cœur lumineux (additif, discret) : seul élément qui accroche un peu le bloom. */
  glow: { count: 10, life: [0.3, 0.5], size: [46, 26], alpha: 0.25 },
  embers: { count: 16, life: [0.9, 1.6], rise: [60, 100], size: 4.5, alpha: 1 },
  smoke: { count: 26, life: [2.6, 3.8], from: 42, rise: [20, 30], wind: 7, size: [16, 56], alpha: 0.45 },
};

const VERT = /* glsl */ `
attribute float size;
attribute float alpha;
attribute vec3 tint;
uniform float viewH;
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * projectionMatrix[1][1] * viewH * 0.5 / -mv.z;
  vAlpha = alpha;
  vTint = tint;
}`;

const FRAG = /* glsl */ `
uniform float soft;
varying float vAlpha;
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = vAlpha * pow(1.0 - d, soft);
  gl_FragColor = vec4(vTint, a);
}`;

interface Pool {
  points: Points;
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  tint: Float32Array;
  age: Float32Array;
  life: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  seed: Float32Array;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

function pool(scene: Scene, count: number, additive: boolean, soft: number, order: number): Pool {
  const g = new BufferGeometry();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  // BufferAttribute garde le même tableau (Float32BufferAttribute le copierait : mises à jour perdues)
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('size', new BufferAttribute(size, 1));
  g.setAttribute('alpha', new BufferAttribute(alpha, 1));
  g.setAttribute('tint', new BufferAttribute(tint, 3));
  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { viewH: { value: 800 }, soft: { value: soft } },
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
  });
  const points = new Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = order;
  scene.add(points);
  return {
    points,
    pos,
    size,
    alpha,
    tint,
    age: new Float32Array(count),
    // départs étalés : le feu est déjà allumé à l'affichage
    life: Float32Array.from({ length: count }, () => 1),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
    vz: new Float32Array(count),
    seed: Float32Array.from({ length: count }, () => Math.random() * 100),
  };
}

export class Campfire {
  private readonly flames: Pool;
  private readonly glow: Pool;
  private readonly embers: Pool;
  private readonly smoke: Pool;
  private readonly y0: number;

  constructor(
    scene: Scene,
    private readonly x: number,
    private readonly z: number,
    /** Hauteur du terrain sous le feu. */
    y = 0,
  ) {
    this.y0 = y;
    this.smoke = pool(scene, CAMPFIRE.smoke.count, false, 1.6, 2);
    this.flames = pool(scene, CAMPFIRE.flames.count, false, 0.3, 3);
    this.glow = pool(scene, CAMPFIRE.glow.count, true, 2, 4);
    this.embers = pool(scene, CAMPFIRE.embers.count, false, 0.3, 4);
    for (const p of [this.smoke, this.flames, this.glow, this.embers]) {
      for (let i = 0; i < p.age.length; i++) p.age[i] = Math.random();
      p.points.position.y = this.y0;
    }
  }

  /** `viewH` : hauteur du canvas en pixels (taille des points à l'écran). */
  update(dt: number, viewH: number): void {
    this.updateFlames(dt);
    this.updateEmbers(dt);
    this.updateSmoke(dt);
    this.updateGlow(dt);
    for (const p of [this.smoke, this.flames, this.glow, this.embers]) {
      (p.points.material as ShaderMaterial).uniforms.viewH.value = viewH;
      const g = p.points.geometry;
      for (const k of ['position', 'size', 'alpha', 'tint']) g.getAttribute(k).needsUpdate = true;
    }
  }

  private updateFlames(dt: number): void {
    const P = this.flames;
    const C = CAMPFIRE.flames;
    for (let i = 0; i < P.age.length; i++) {
      P.age[i] += dt / P.life[i];
      if (P.age[i] >= 1) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * C.radius;
        P.pos[i * 3] = this.x + Math.cos(a) * r;
        P.pos[i * 3 + 1] = 3;
        P.pos[i * 3 + 2] = this.z + Math.sin(a) * r;
        // les flammes du bord montent un peu vers le centre (forme en pointe)
        P.vx[i] = -Math.cos(a) * r * 1.4;
        P.vz[i] = -Math.sin(a) * r * 1.4;
        P.vy[i] = rand(C.rise[0], C.rise[1]) * (1 - (r / C.radius) * 0.35);
        P.life[i] = rand(C.life[0], C.life[1]);
        P.age[i] = 0;
      }
      const t = P.age[i];
      const wob = Math.sin(P.seed[i] + t * 14) * 6;
      P.pos[i * 3] += (P.vx[i] + wob) * dt;
      P.pos[i * 3 + 1] += P.vy[i] * dt;
      P.pos[i * 3 + 2] += P.vz[i] * dt;
      P.size[i] = C.size[0] + (C.size[1] - C.size[0]) * t;
      // apparition rapide, extinction progressive
      P.alpha[i] = C.alpha * Math.min(1, t * 10) * Math.min(1, (1 - t) * 2.2);
      // jaune pâle → orange → rouge sombre
      // couleurs linéaires : jaune pâle → orange → rouge sombre
      // jaune-blanc (cœur) → orange vif → rouge sombre (pointes) : contraste avec le sable chaud
      const k = t < 0.25 ? t / 0.25 : 1;
      const e = t < 0.25 ? 0 : (t - 0.25) / 0.75;
      const r = 1.05 - e * 0.65;
      const gg = (0.9 - k * 0.62) * (1 - e) + 0.03 * e;
      const b = 0.55 * (1 - k) + 0.01;
      P.tint.set([r, gg, b], i * 3);
    }
  }

  private updateGlow(dt: number): void {
    const P = this.glow;
    const C = CAMPFIRE.glow;
    for (let i = 0; i < P.age.length; i++) {
      P.age[i] += dt / P.life[i];
      if (P.age[i] >= 1) {
        P.pos.set([this.x + rand(-3, 3), rand(8, 14), this.z + rand(-3, 3)], i * 3);
        P.life[i] = rand(C.life[0], C.life[1]);
        P.age[i] = 0;
      }
      const t = P.age[i];
      P.pos[i * 3 + 1] += 20 * dt;
      P.size[i] = C.size[0] + (C.size[1] - C.size[0]) * t;
      P.alpha[i] = C.alpha * Math.sin(t * Math.PI);
      P.tint.set([1, 0.62, 0.25], i * 3);
    }
  }

  private updateEmbers(dt: number): void {
    const P = this.embers;
    const C = CAMPFIRE.embers;
    for (let i = 0; i < P.age.length; i++) {
      P.age[i] += dt / P.life[i];
      if (P.age[i] >= 1) {
        P.pos.set([this.x + rand(-5, 5), 8, this.z + rand(-5, 5)], i * 3);
        P.vx[i] = rand(-10, 10);
        P.vz[i] = rand(-10, 10);
        P.vy[i] = rand(C.rise[0], C.rise[1]);
        P.life[i] = rand(C.life[0], C.life[1]);
        P.age[i] = 0;
      }
      const t = P.age[i];
      const zig = Math.sin(P.seed[i] + t * 20) * 18;
      P.pos[i * 3] += (P.vx[i] + zig) * dt;
      P.pos[i * 3 + 1] += P.vy[i] * dt;
      P.pos[i * 3 + 2] += (P.vz[i] + Math.cos(P.seed[i] + t * 17) * 12) * dt;
      P.size[i] = C.size * (1 - t * 0.5);
      // scintillement
      P.alpha[i] = C.alpha * (1 - t) * (0.6 + 0.4 * Math.sin(P.seed[i] * 7 + t * 40));
      P.tint.set([1, 0.55 - t * 0.25, 0.15], i * 3);
    }
  }

  private updateSmoke(dt: number): void {
    const P = this.smoke;
    const C = CAMPFIRE.smoke;
    for (let i = 0; i < P.age.length; i++) {
      P.age[i] += dt / P.life[i];
      if (P.age[i] >= 1) {
        P.pos.set([this.x + rand(-4, 4), C.from + rand(0, 6), this.z + rand(-4, 4)], i * 3);
        P.vx[i] = rand(-3, 3) + C.wind;
        P.vz[i] = rand(-3, 3);
        P.vy[i] = rand(C.rise[0], C.rise[1]);
        P.life[i] = rand(C.life[0], C.life[1]);
        P.age[i] = 0;
      }
      const t = P.age[i];
      P.pos[i * 3] += (P.vx[i] + Math.sin(P.seed[i] + t * 3) * 4) * dt;
      P.pos[i * 3 + 1] += P.vy[i] * (1 - t * 0.4) * dt;
      P.pos[i * 3 + 2] += P.vz[i] * dt;
      P.size[i] = C.size[0] + (C.size[1] - C.size[0]) * Math.sqrt(t);
      // naît transparente (au-dessus des flammes), s'épaissit, puis se dissipe
      P.alpha[i] = C.alpha * Math.min(1, t * 4) * (1 - t) * (1 - t);
      const v = 0.42 + t * 0.18;
      P.tint.set([v, v * 0.97, v * 0.95], i * 3);
    }
  }
}
