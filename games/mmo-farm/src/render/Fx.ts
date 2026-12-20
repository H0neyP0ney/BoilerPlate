import {
  AdditiveBlending,
  type Blending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CurvePath,
  LineCurve3,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  RingGeometry,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  Vector3,
} from 'three';
import { dotCanvas } from '../art/textures';
import { rand } from '../util';

/** Une animation en cours : `step(k)` avec k de 0 à 1, `end()` à la fin. */
interface Anim {
  t: number;
  dur: number;
  step(k: number): void;
  end?(): void;
}

const MAX_PARTICLES = 4000;

export interface ParticleOpts {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  color: number;
  /** Taille (unités du monde) au départ et à la fin. */
  size: number;
  sizeEnd?: number;
  /** Durée de vie (s). */
  life: number;
  gravity?: number;
  /** Freinage (part de la vitesse perdue par seconde). */
  drag?: number;
  alpha?: number;
}

/**
 * Système de particules additives (un seul `Points`, taille et transparence par particule). Couleur × transparence :
 * en mélange additif, une particule qui s'efface s'assombrit.
 */
class Particles {
  readonly points: Points;
  private readonly pos = new Float32Array(MAX_PARTICLES * 3);
  private readonly col = new Float32Array(MAX_PARTICLES * 3);
  private readonly size = new Float32Array(MAX_PARTICLES);
  private readonly alpha = new Float32Array(MAX_PARTICLES);
  private readonly vel = new Float32Array(MAX_PARTICLES * 3);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly maxLife = new Float32Array(MAX_PARTICLES);
  private readonly s0 = new Float32Array(MAX_PARTICLES);
  private readonly s1 = new Float32Array(MAX_PARTICLES);
  private readonly a0 = new Float32Array(MAX_PARTICLES);
  private readonly grav = new Float32Array(MAX_PARTICLES);
  private readonly drag = new Float32Array(MAX_PARTICLES);
  private next = 0;
  private readonly geo = new BufferGeometry();
  private readonly tmp = new Color();

  constructor(scene: Scene, blending: Blending) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new BufferAttribute(this.size, 1));
    this.geo.setAttribute('alpha', new BufferAttribute(this.alpha, 1));
    const tex = new CanvasTexture(dotCanvas());
    const material = new ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: window.innerHeight } },
      vertexShader: `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float scale;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale * 0.9 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vColor * vAlpha, t.a * vAlpha) * t.a;
        }`,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new Points(this.geo, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
    window.addEventListener('resize', () => (material.uniforms.scale.value = window.innerHeight));
  }

  emit(o: ParticleOpts): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_PARTICLES;
    this.pos.set([o.x, o.y, o.z], i * 3);
    this.vel.set([o.vx ?? 0, o.vy ?? 0, o.vz ?? 0], i * 3);
    this.tmp.setHex(o.color);
    this.col.set([this.tmp.r, this.tmp.g, this.tmp.b], i * 3);
    this.life[i] = this.maxLife[i] = o.life;
    this.s0[i] = o.size;
    this.s1[i] = o.sizeEnd ?? 0;
    this.a0[i] = o.alpha ?? 1;
    this.grav[i] = o.gravity ?? 0;
    this.drag[i] = o.drag ?? 0;
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = Math.max(0, 1 - this.drag[i] * dt);
      const j = i * 3;
      this.vel[j] *= d;
      this.vel[j + 1] = this.vel[j + 1] * d - this.grav[i] * dt;
      this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = this.s1[i] + (this.s0[i] - this.s1[i]) * k;
      this.alpha[i] = this.a0[i] * Math.min(1, k * 2.5);
    }
    for (const name of ['position', 'color', 'size', 'alpha']) this.geo.getAttribute(name).needsUpdate = true;
  }
}

/** Effets visuels 3D : particules, anneaux au sol, éclair, lien et onde psychiques, éclats. */
export class Fx {
  private anims: Anim[] = [];
  readonly glow: Particles;
  private readonly ringGeo = new RingGeometry(0.86, 1, 64);
  private readonly discGeo = new CircleGeometry(1, 64);
  private readonly dotTex = new CanvasTexture(dotCanvas());

  constructor(private readonly scene: Scene) {
    this.glow = new Particles(scene, AdditiveBlending);
  }

  update(dt: number): void {
    this.glow.update(dt);
    this.anims = this.anims.filter((a) => {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      a.step(k);
      if (k < 1) return true;
      a.end?.();
      return false;
    });
  }

  /** Lance une animation de `dur` secondes. */
  animate(dur: number, step: (k: number) => void, end?: () => void): void {
    this.anims.push({ t: 0, dur, step, end });
    step(0);
  }

  /** Disque ou anneau plat posé au sol (rayon 1, à mettre à l'échelle). */
  flat(kind: 'ring' | 'disc', color: number, opacity: number, additive = false, y = 0.8): Mesh {
    const m = new Mesh(
      kind === 'ring' ? this.ringGeo : this.discGeo,
      new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.renderOrder = 2;
    this.scene.add(m);
    return m;
  }

  /** Retire un objet de la scène et libère son matériau (les géométries partagées restent). */
  dispose(m: Mesh | Sprite): void {
    this.scene.remove(m);
    (m.material as MeshBasicMaterial).dispose();
  }

  /** Anneau qui s'élargit au sol en s'effaçant. */
  ring(x: number, z: number, r: number, color: number, ms: number, width = 4): void {
    const m = this.flat('ring', color, 0.9, true, 1);
    // épaisseur en unités du monde, à la taille finale
    m.geometry = new RingGeometry(Math.max(0.05, 1 - width / r), 1, 64);
    m.position.x = x;
    m.position.z = z;
    this.animate(
      ms / 1000,
      (k) => {
        const rr = r * (0.35 + 0.65 * (1 - (1 - k) * (1 - k)));
        m.scale.set(rr, rr, 1);
        (m.material as MeshBasicMaterial).opacity = 0.9 * (1 - k);
      },
      () => {
        m.geometry.dispose();
        this.dispose(m);
      },
    );
  }

  /** Gerbe de particules autour d'un point. */
  burst(x: number, y: number, z: number, color: number, count: number, speed: number, ms: number, size = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = rand(-0.4, 1);
      const s = speed * rand(0.35, 1);
      this.glow.emit({
        x,
        y,
        z,
        vx: Math.cos(a) * Math.cos(e) * s,
        vy: Math.sin(e) * s,
        vz: Math.sin(a) * Math.cos(e) * s,
        color,
        size: 16 * size * rand(0.6, 1.2),
        life: (ms / 1000) * rand(0.6, 1),
        drag: 2.2,
        gravity: 60,
      });
    }
  }

  /** Sphère lumineuse (halo) en sprite additif. */
  glowSprite(color: number, size: number, opacity = 1): Sprite {
    const s = new Sprite(new SpriteMaterial({ map: this.dotTex, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    s.scale.set(size, size, 1);
    s.renderOrder = 21;
    this.scene.add(s);
    return s;
  }

  /** Tube le long d'une suite de points (éclair, lien). */
  private tube(points: Vector3[], radius: number, color: number, opacity: number, smooth: boolean): Mesh {
    let geo: TubeGeometry;
    if (smooth) geo = new TubeGeometry(new CatmullRomCurve3(points), points.length * 6, radius, 6, false);
    else {
      const path = new CurvePath<Vector3>();
      for (let i = 0; i < points.length - 1; i++) path.add(new LineCurve3(points[i], points[i + 1]));
      geo = new TubeGeometry(path, points.length * 2, radius, 5, false);
    }
    const m = new Mesh(geo, new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    m.renderOrder = 22;
    this.scene.add(m);
    return m;
  }

  private fadeAndDrop(meshes: Mesh[], ms: number, from: number[]): void {
    this.animate(
      ms / 1000,
      (k) => meshes.forEach((m, i) => ((m.material as MeshBasicMaterial).opacity = from[i] * (1 - k))),
      () =>
        meshes.forEach((m) => {
          m.geometry.dispose();
          this.dispose(m);
        }),
    );
  }

  /** Éclair bleu entre deux points (téléportation) : cœur blanc, halo bleu, étincelles. */
  lightning(a: Vector3, b: Vector3, ms: number): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const side = new Vector3(-dir.z, 0, dir.x).normalize();
    const n = Math.max(6, Math.round(len / 28));
    const pts: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = i === 0 || i === n ? 0 : rand(-1, 1) * Math.min(26, len * 0.09);
      pts.push(a.clone().addScaledVector(dir, t).addScaledVector(side, off).add(new Vector3(0, i === 0 || i === n ? 0 : rand(-12, 12), 0)));
    }
    const core = this.tube(pts, 1.8, 0xffffff, 1, false);
    const halo = this.tube(pts, 6, 0x4ab8ff, 0.55, false);
    this.fadeAndDrop([core, halo], ms, [1, 0.55]);
    for (const p of pts) this.glow.emit({ x: p.x, y: p.y, z: p.z, vy: 20, color: 0x8fd4ff, size: 22, life: 0.35 });
  }

  /** Lien psychique violet ondulé entre le bâton et la cible (Assaut mental). */
  psyLink(a: Vector3, b: Vector3): void {
    const dir = b.clone().sub(a);
    const side = new Vector3(-dir.z, 0, dir.x).normalize();
    const pts: Vector3[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.sin(t * Math.PI * 3) * 9 * Math.sin(t * Math.PI);
      pts.push(a.clone().addScaledVector(dir, t).addScaledVector(side, w).add(new Vector3(0, Math.cos(t * Math.PI * 3) * 6 * Math.sin(t * Math.PI), 0)));
    }
    const core = this.tube(pts, 2, 0xf0dcff, 1, true);
    const halo = this.tube(pts, 6.5, 0x9b4dff, 0.6, true);
    this.fadeAndDrop([core, halo], 350, [1, 0.6]);
    for (let i = 0; i < 12; i++) {
      const p = pts[Math.floor(Math.random() * pts.length)];
      this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-30, 30), vy: rand(10, 50), vz: rand(-30, 30), color: 0xc98cff, size: 14, life: 0.4 });
    }
  }

  /** Onde psychique violette (Assaut mental) : zone au sol, ondes, bulle autour de la cible, étincelles. */
  psyBlast(x: number, z: number, bodyY: number, r: number): void {
    const disc = this.flat('disc', 0x6a1fd6, 0.42);
    const edge = this.flat('ring', 0xe6c4ff, 0.9, false, 0.9);
    disc.position.set(x, 0.8, z);
    edge.position.set(x, 0.9, z);
    this.animate(
      0.55,
      (k) => {
        const s = r * (0.5 + 0.5 * Math.min(1, k * 3));
        disc.scale.set(s, s, 1);
        edge.scale.set(s, s, 1);
        const a = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
        (disc.material as MeshBasicMaterial).opacity = 0.42 * a;
        (edge.material as MeshBasicMaterial).opacity = 0.9 * a;
      },
      () => {
        this.dispose(disc);
        this.dispose(edge);
      },
    );
    for (let i = 0; i < 3; i++) setTimeout(() => this.ring(x, z, r * 1.1, 0xb46cff, 420, 6), i * 90);
    // bulle autour de la cible
    const bubble = new Mesh(
      new SphereGeometry(1, 20, 14),
      new MeshBasicMaterial({ color: 0xb46cff, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false }),
    );
    bubble.position.set(x, bodyY, z);
    bubble.renderOrder = 22;
    this.scene.add(bubble);
    this.animate(
      0.4,
      (k) => {
        bubble.scale.setScalar(10 + r * 0.7 * k);
        (bubble.material as MeshBasicMaterial).opacity = 0.45 * (1 - k);
      },
      () => {
        bubble.geometry.dispose();
        this.dispose(bubble);
      },
    );
    const flash = this.glowSprite(0xe6c4ff, 90);
    flash.position.set(x, bodyY, z);
    this.animate(
      0.3,
      (k) => {
        flash.scale.setScalar(90 + 60 * k);
        flash.material.opacity = 1 - k;
      },
      () => this.dispose(flash),
    );
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      this.glow.emit({ x: x + Math.cos(a) * d, y: rand(2, 12), z: z + Math.sin(a) * d, vy: rand(40, 120), color: i % 3 ? 0xb46cff : 0xf0dcff, size: rand(10, 18), life: rand(0.4, 0.8), drag: 1 });
    }
  }

  /** Nova (F) : onde de choc orange au sol qui part du mage. */
  nova(x: number, z: number, r: number): void {
    this.ring(x, z, r, 0xffa040, 350, 10);
    this.ring(x, z, r * 0.7, 0xffe08a, 280, 6);
    const disc = this.flat('disc', 0xffb050, 0.35, true);
    disc.position.set(x, 0.7, z);
    this.animate(
      0.35,
      (k) => {
        disc.scale.setScalar(r * k);
        (disc.material as MeshBasicMaterial).opacity = 0.35 * (1 - k);
      },
      () => this.dispose(disc),
    );
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const s = rand(280, 380);
      this.glow.emit({ x, y: rand(6, 20), z, vx: Math.cos(a) * s, vy: rand(0, 40), vz: Math.sin(a) * s, color: i % 2 ? 0xffa040 : 0xffe08a, size: 20, sizeEnd: 4, life: 0.45, drag: 3 });
    }
  }
}
