import {
  AdditiveBlending,
  BoxGeometry,
  type Blending,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CurvePath,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineCurve3,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  RepeatWrapping,
  Points,
  Quaternion,
  RingGeometry,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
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
  private readonly streakGeo = new BoxGeometry(1, 1, 1);
  private readonly puffGeo = new SphereGeometry(1, 14, 10);
  private readonly dotTex = new CanvasTexture(dotCanvas());

  constructor(private readonly scene: Scene) {
    this.glow = new Particles(scene, AdditiveBlending);
  }

  /** Hauteur du terrain (collines) : posée par le jeu (`World.heightAt`). */
  ground: (x: number, z: number) => number = () => 0;

  /**
   * Cale un effet « posé au sol » sur le terrain : au rendu, il est remonté de la hauteur du terrain sous lui (la plus
   * haute entre son centre et 4 points à 70 % de son rayon, pour qu'un grand disque ne s'enfonce pas dans une pente).
   * La position voulue par le code reste celle du sol plat (y petit) : rien à changer chez l'appelant.
   */
  private onGround(m: Mesh, spread = true): void {
    let off = 0;
    m.onBeforeRender = () => {
      const e = m.matrixWorld.elements;
      const x = e[12];
      const z = e[14];
      off = this.ground(x, z);
      if (spread) {
        const r = Math.abs(m.scale.x) * 0.7;
        off = Math.max(off, this.ground(x + r, z), this.ground(x - r, z), this.ground(x, z + r), this.ground(x, z - r));
      }
      e[13] += off;
    };
    m.onAfterRender = () => {
      m.matrixWorld.elements[13] -= off;
    };
  }

  update(dt: number): void {
    this.glow.update(dt);
    // une animation lancée par une autre pendant ce tour (fin d'un délai qui lance un effet) va dans la nouvelle
    // liste : avant, elle était perdue (jamais animée ni retirée, l'effet restait figé à l'écran)
    const list = this.anims;
    this.anims = [];
    const kept = list.filter((a) => {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      a.step(k);
      if (k < 1) return true;
      a.end?.();
      return false;
    });
    this.anims = kept.concat(this.anims);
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
    this.onGround(m);
    this.scene.add(m);
    return m;
  }

  private swirlTex: CanvasTexture | null = null;

  /**
   * Disque de vortex posé au sol (rayon 1, à mettre à l'échelle et à faire tourner autour de son axe : `rotation.z`) :
   * bras de spirale lumineux dessinés par le code, teintés par `color`, en mélange additif.
   */
  swirl(color: number, opacity: number, y = 0.9): Mesh {
    if (!this.swirlTex) {
      const S = 256;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const ctx = c.getContext('2d')!;
      ctx.lineCap = 'round';
      const ARMS = 5;
      for (let arm = 0; arm < ARMS; arm++) {
        const a0 = (arm / ARMS) * Math.PI * 2;
        // un bras : épais et net au bord, fin et pâle vers le centre
        for (const [width, alpha] of [[16, 0.22], [7, 0.6], [2.5, 1]] as const) {
          for (let i = 0; i < 60; i++) {
            const u0 = i / 60;
            const u1 = (i + 1) / 60;
            const at = (u: number): [number, number] => {
              const r = 8 + u * 112;
              const a = a0 + u * 3.6;
              return [S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r];
            };
            ctx.strokeStyle = `rgba(255,255,255,${alpha * (0.15 + 0.85 * u0) * Math.min(1, (1 - u0) * 6)})`;
            ctx.lineWidth = width * (0.35 + 0.65 * u0);
            ctx.beginPath();
            ctx.moveTo(...at(u0));
            ctx.lineTo(...at(u1));
            ctx.stroke();
          }
        }
      }
      this.swirlTex = new CanvasTexture(c);
    }
    const m = new Mesh(this.discGeo, new MeshBasicMaterial({ map: this.swirlTex, color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.renderOrder = 3;
    this.onGround(m);
    this.scene.add(m);
    return m;
  }

  /** Retire un objet de la scène et libère son matériau (les géométries partagées restent). */
  dispose(m: Mesh | Sprite): void {
    this.scene.remove(m);
    (m.material as MeshBasicMaterial).dispose();
  }

  /**
   * Repère de destination (clic au sol) : cœur lumineux orangé à centre blanc posé au sol, halo rose, et deux fins
   * arcs blancs qui tournent autour en se resserrant ; le tout s'efface en ~0,7 s.
   */
  moveMarker(x: number, z: number): void {
    // rendu normal (pas additif), dessiné par-dessus tout (relief, herbe, perso) : lisible sans briller
    const halo = this.flat('disc', 0xff8a5a, 0.22, false, 1);
    const outline = this.flat('ring', 0x5a2410, 0.55, false, 1.05);
    outline.geometry = new RingGeometry(0.8, 1, 48);
    const rim = this.flat('ring', 0xffb060, 0.9, false, 1.1);
    rim.geometry = new RingGeometry(0.84, 0.98, 48);
    const dot = this.flat('disc', 0xffe2b0, 0.95, false, 1.2);
    // arcs : deux portions d'anneau fin, opposées, qui se resserrent en tournant
    const arcs = [0, Math.PI].map((start) => {
      const m = this.flat('ring', 0xfff0d8, 0.8, false, 1.3);
      m.geometry = new RingGeometry(0.93, 1, 40, 1, start, Math.PI * 0.62);
      return m;
    });
    const all = [halo, outline, rim, dot, ...arcs];
    all.forEach((m, i) => {
      m.position.x = x;
      m.position.z = z;
      const mat = m.material as MeshBasicMaterial;
      mat.depthTest = false;
      m.renderOrder = 30 + i;
      m.frustumCulled = false;
    });
    const base = all.map((m) => (m.material as MeshBasicMaterial).opacity);
    this.animate(
      0.7,
      (k) => {
        const pop = k < 0.15 ? k / 0.15 : 1;
        const fade = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
        halo.scale.setScalar(22 * pop);
        outline.scale.setScalar(17 * pop);
        rim.scale.setScalar(16 * pop);
        dot.scale.setScalar(4.5 * pop * (1 + Math.sin(k * 22) * 0.08));
        arcs.forEach((m, i) => {
          m.scale.setScalar(40 - 12 * k + i * 4);
          m.rotation.z = (i ? -1 : 1) * (k * 5 + i);
        });
        all.forEach((m, i) => ((m.material as MeshBasicMaterial).opacity = base[i] * fade));
      },
      () => {
        outline.geometry.dispose();
        rim.geometry.dispose();
        for (const m of arcs) m.geometry.dispose();
        for (const m of all) this.dispose(m);
      },
    );
  }

  /**
   * Fumée de dessin animé, sans texture : `count` boules unies blanches et bleu clair qui jaillissent du point
   * (x, hauteur `y`, z), gonflent d'un coup en se chevauchant, s'écartent en montant puis rétrécissent jusqu'à
   * disparaître. Opaques : elles prennent le contour du rendu, comme le décor.
   */
  toonSmoke(x: number, y: number, z: number, count = 10, spread = 30): void {
    const tones = [0xffffff, 0xdcefff, 0xffffff, 0xa9d6ff];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.4, 0.4);
      const m = new Mesh(this.puffGeo, new MeshBasicMaterial({ color: tones[i % tones.length] }));
      const size = rand(7, 12) * (i % 3 === 0 ? 1.3 : 1);
      const out = spread * rand(0.3, 1.05);
      const rise = rand(8, 40);
      const y0 = y + rand(-20, 16);
      const swirl = rand(0.4, 1) * (i % 2 ? 1 : -1);
      const dur = rand(0.55, 0.85);
      m.scale.setScalar(0.01);
      this.scene.add(m);
      this.animate(
        dur,
        (k) => {
          // sortie rapide puis ralentie ; taille : gonfle en 18 % du temps, tient, puis fond
          const e = 1 - (1 - k) * (1 - k) * (1 - k);
          const ang = a + swirl * e;
          m.position.set(x + Math.cos(ang) * out * e, y0 + rise * e, z + Math.sin(ang) * out * e);
          const sc = k < 0.18 ? k / 0.18 : k < 0.4 ? 1 : 1 - ((k - 0.4) / 0.6) ** 1.5;
          m.scale.setScalar(Math.max(0.01, size * sc));
        },
        () => this.dispose(m),
      );
    }
  }

  /**
   * Entrave : pendant `dur` s, deux anneaux violets enserrent la cible (`at` relue à chaque image : position du corps,
   * `r` son rayon) en tournant en sens inverse, un cercle la cloue au sol et des étincelles montent ; `alive` faux = fin.
   */
  bind(at: () => Vector3, r: number, dur: number, alive: () => boolean): void {
    const ground = this.flat('ring', 0xc77dff, 0.9, true, 1);
    ground.geometry = new RingGeometry(0.86, 1, 48);
    const bands = [0xe9c8ff, 0xb46cff].map((color) => {
      const m = new Mesh(new TorusGeometry(1, 0.07, 8, 40), new MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }));
      m.renderOrder = 21;
      this.scene.add(m);
      return m;
    });
    let stopped = false;
    this.animate(
      dur,
      (k) => {
        if (stopped || !alive()) {
          stopped = true;
          ground.visible = false;
          for (const b of bands) b.visible = false;
          return;
        }
        const p = at();
        const t = k * dur;
        // les anneaux se referment d'un coup sur la cible, puis s'effacent sur la fin
        const close = Math.min(1, t / 0.18);
        const fade = Math.min(1, (dur - t) / 0.35);
        const rr = r * (2.4 - 1.25 * close);
        ground.position.set(p.x, 1, p.z);
        ground.scale.set(rr * 1.15, rr * 1.15, 1);
        (ground.material as MeshBasicMaterial).opacity = 0.9 * fade;
        bands.forEach((b, i) => {
          b.position.set(p.x, p.y + (i ? -0.28 : 0.28) * r, p.z);
          b.scale.setScalar(rr);
          b.rotation.set(Math.PI / 2 + (i ? -0.32 : 0.32), 0, t * (i ? -3.2 : 3.2));
          (b.material as MeshBasicMaterial).opacity = (0.75 + 0.2 * Math.sin(t * 9 + i)) * fade;
        });
        if (Math.random() < 0.35) {
          const a = rand(0, Math.PI * 2);
          this.glow.emit({ x: p.x + Math.cos(a) * rr, y: p.y + rand(-0.4, 0.4) * r, z: p.z + Math.sin(a) * rr, vy: rand(20, 60), color: 0xd9a8ff, size: rand(7, 13), sizeEnd: 0, life: rand(0.3, 0.6) });
        }
      },
      () => {
        ground.geometry.dispose();
        this.dispose(ground);
        for (const b of bands) {
          b.geometry.dispose();
          this.dispose(b);
        }
      },
    );
  }

  /** Motif du dôme psychique (fond violet, alvéoles et veines claires), répétable ; créé au premier besoin. */
  private domeTex: CanvasTexture | null = null;

  private domeTexture(): CanvasTexture {
    if (this.domeTex) return this.domeTex;
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.fillStyle = '#4a12b8';
    g.fillRect(0, 0, S, S);
    // veines ondulées (bouclent d'un bord à l'autre de la tuile)
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = i % 2 ? '#a877ff' : '#7436e6';
      g.lineWidth = i % 2 ? 5 : 9;
      g.beginPath();
      for (let x = 0; x <= S; x += 4) {
        const y = (i + 0.5) * (S / 6) + Math.sin((x / S) * Math.PI * 2 * 2 + i * 1.7) * 12;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    // alvéoles claires
    g.strokeStyle = '#dcc0ff';
    g.lineWidth = 3;
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(i * 64 + (j % 2 ? 32 : 0) + 16, j * 64 + 32, 15, 0, Math.PI * 2);
        g.stroke();
      }
    }
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    this.domeTex = t;
    return t;
  }

  /**
   * Dôme d'énergie (demi-sphère de rayon 1, à mettre à l'échelle), posé au sol, avec un motif qui défile : faire
   * avancer `material.map.offset`. À libérer avec `disposeDome`.
   */
  dome(color: number, opacity: number): Mesh {
    const map = this.domeTexture().clone();
    map.repeat.set(3, 1);
    const m = new Mesh(
      new SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, side: DoubleSide }),
    );
    m.renderOrder = 19;
    this.onGround(m, false);
    this.scene.add(m);
    return m;
  }

  /** Coquille lumineuse (additive, sans motif) à poser autour d'un dôme : c'est elle qui accroche le bloom. */
  domeGlow(color: number, opacity: number): Mesh {
    const m = new Mesh(
      new SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    );
    m.renderOrder = 20;
    this.onGround(m, false);
    this.scene.add(m);
    return m;
  }

  disposeDome(m: Mesh): void {
    (m.material as MeshBasicMaterial).map?.dispose();
    m.geometry.dispose();
    this.dispose(m);
  }

  /** Petite explosion violette (choc contre la barrière psychique) : éclair, onde au sol, éclats et étincelles. */
  psyPop(x: number, y: number, z: number): void {
    const flash = this.glowSprite(0xe9c8ff, 30, 1);
    flash.position.set(x, y, z);
    this.animate(
      0.22,
      (k) => {
        flash.scale.setScalar(30 + 60 * k);
        flash.material.opacity = 1 - k * k;
      },
      () => this.dispose(flash),
    );
    this.ring(x, z, 34, 0xc77dff, 280, 5);
    this.burst(x, y, z, 0xb46cff, 16, 220, 380, 0.9);
    this.burst(x, y, z, 0xffffff, 7, 140, 260, 0.6);
  }

  /**
   * Trait de vitesse : fin bâtonnet lumineux de longueur `len`, orienté selon `dir` (normalisé), qui glisse le long
   * de sa direction à `speed` unités/s en s'allongeant puis s'efface en `dur` s.
   */
  streak(p: Vector3, dir: Vector3, len: number, color: number, dur: number, speed = 0, width = 1.6): void {
    const m = new Mesh(this.streakGeo, new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir);
    m.renderOrder = 20;
    this.scene.add(m);
    const from = p.clone();
    this.animate(
      dur,
      (k) => {
        m.position.copy(from).addScaledVector(dir, speed * dur * k);
        const l = len * (k < 0.25 ? 0.3 + 2.8 * k : 1);
        m.scale.set(width * (1 - k * 0.6), width * (1 - k * 0.6), l);
        m.material.opacity = 0.9 * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8);
      },
      () => this.dispose(m),
    );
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

  /**
   * Éclaboussure d'un pas dans l'eau en (x, z), surface de l'eau à la hauteur `y` : gouttes blanches et bleu clair
   * qui jaillissent et retombent, rond qui s'élargit sur l'eau. `k` : force (1 = un pas, ~2 = retombée d'un saut).
   */
  splash(x: number, z: number, y: number, k = 1): void {
    const n = Math.round(9 * k);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(25, 70) * Math.sqrt(k);
      this.glow.emit({
        x: x + Math.cos(a) * 4,
        y: y + 1,
        z: z + Math.sin(a) * 4,
        vx: Math.cos(a) * s,
        vy: rand(70, 140) * Math.sqrt(k),
        vz: Math.sin(a) * s,
        color: Math.random() < 0.5 ? 0xffffff : 0x9fdcff,
        size: rand(4, 7.5),
        sizeEnd: 2,
        life: rand(0.35, 0.55),
        gravity: 520,
        drag: 0.6,
        alpha: 0.85,
      });
    }
    // rond sur l'eau (pas calé sur le terrain : il reste à la surface)
    const m = new Mesh(this.ringGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.4, z);
    m.renderOrder = 2;
    this.scene.add(m);
    const r = 14 * k;
    this.animate(
      0.55,
      (t) => {
        const rr = r * (0.35 + 0.65 * (1 - (1 - t) * (1 - t)));
        m.scale.set(rr, rr, 1);
        (m.material as MeshBasicMaterial).opacity = 0.8 * (1 - t);
      },
      () => this.dispose(m),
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

  /**
   * Arc d'une lame (coup d'épée, tornade) : croissant lumineux centré en (x, y, z), tourné vers `yaw` (même angle
   * que le regard d'un perso), incliné de `roll` autour de cette direction, qui balaie `sweep` radians en
   * s'élargissant et en s'effaçant. `arc` : ouverture du croissant (radians).
   */
  slash(x: number, y: number, z: number, yaw: number, roll: number, r: number, color: number, ms: number, arc = 2.4, sweep = 0.8): void {
    // croissant manga : épais au milieu, effilé en pointe aux deux bouts ; couleur vive opaque, cœur blanc
    const crescent = (width: number, outer: number): BufferGeometry => {
      const N = 36;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = -Math.PI / 2 - arc / 2 + arc * u;
        const w = width * Math.pow(Math.sin(Math.PI * u), 0.7);
        pos.push(Math.cos(a) * outer, Math.sin(a) * outer, 0, Math.cos(a) * (outer - w), Math.sin(a) * (outer - w), 0);
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      return geo;
    };
    const OP = [0.85, 0.9];
    const mats = [color, 0xffffff].map((c, i) => {
      const m = new MeshBasicMaterial({ color: c, transparent: true, opacity: OP[i], depthWrite: false, side: DoubleSide });
      // plus clair que le blanc : le bloom fait rayonner la lame
      m.color.multiplyScalar(i ? 1.12 : 0.92);
      return m;
    });
    const g = new Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    const tilt = new Group();
    tilt.rotation.z = roll;
    g.add(tilt);
    const meshes = mats.map((m, i) => {
      const mesh = new Mesh(i ? crescent(0.09, 0.93) : crescent(0.3, 1), m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 22 + i;
      tilt.add(mesh);
      return mesh;
    });
    this.scene.add(g);
    this.animate(
      ms / 1000,
      (k) => {
        const s = r * (0.82 + 0.25 * k);
        for (const mesh of meshes) {
          mesh.scale.set(s, s, 1);
          mesh.rotation.z = sweep * (k - 0.5);
        }
        mats.forEach((m, i) => (m.opacity = OP[i] * (1 - k * k * k)));
      },
      () => {
        this.scene.remove(g);
        for (const mesh of meshes) mesh.geometry.dispose();
        for (const m of mats) m.dispose();
      },
    );
  }

  /** Sphère lumineuse (halo) en sprite additif. */
  /** Dégradé vertical de la colonne de level up : opaque en bas, fondu vers le haut, quelques filets plus clairs. */
  private beamTexture(): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    // filets verticaux plus clairs (la colonne tourne : ils défilent autour)
    g.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < 64; x += 8) {
      g.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.35})`;
      g.fillRect(x + 5, 0, 3, 256);
    }
    const t = new CanvasTexture(c);
    t.wrapS = RepeatWrapping;
    return t;
  }

  /**
   * Level up : colonne de lumière dorée qui s'abat du ciel sur le perso (suit `at`, ses pieds), éclat au sol (onde,
   * disque, gerbe), gros halo, étincelles dorées qui montent, puis la colonne s'amincit et s'éteint (~1,7 s).
   */
  levelUpBeam(at: () => Vector3): void {
    const H = 720;
    const tex = this.beamTexture();
    const geo = new CylinderGeometry(1, 1, 1, 28, 1, true);
    geo.translate(0, -0.5, 0); // origine en HAUT : la colonne descend en s'allongeant
    const layers = [
      { color: 0xc96a00, r: 40, o: 0.38 },
      { color: 0xe39a00, r: 24, o: 0.5 },
      { color: 0xffd860, r: 9, o: 0.65 },
    ].map((l) => {
      const m = new Mesh(geo, new MeshBasicMaterial({ color: l.color, map: tex, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      m.renderOrder = 23;
      this.scene.add(m);
      return { m, ...l };
    });
    const halo = this.glowSprite(0xd98a00, 10, 0);
    const disc = this.flat('disc', 0xd98a00, 0, true, 1.5);
    const FALL = 0.16;
    const DUR = 1.7;
    let landed = false;
    this.animate(
      DUR,
      (k) => {
        const t = k * DUR;
        const p = at();
        const fall = Math.min(1, t / FALL);
        const fade = t < DUR - 0.55 ? 1 : (DUR - t) / 0.55;
        const thin = t < DUR - 0.55 ? 1 + Math.sin(t * 22) * 0.06 : fade;
        for (const l of layers) {
          l.m.position.set(p.x, p.y + H, p.z);
          l.m.scale.set(l.r * thin * (t < FALL ? 0.6 : 1), H * fall * fall, l.r * thin * (t < FALL ? 0.6 : 1));
          l.m.rotation.y = t * 3;
          (l.m.material as MeshBasicMaterial).opacity = l.o * Math.min(1, t / 0.05) * fade;
        }
        if (!landed && t >= FALL) {
          landed = true;
          this.ring(p.x, p.z, 140, 0xffb300, 550, 10);
          this.ring(p.x, p.z, 85, 0xffe27a, 380, 6);
          this.burst(p.x, p.y + 10, p.z, 0xffb300, 28, 300, 650, 1.1);
        }
        const hit = landed ? Math.max(0, 1 - (t - FALL) / 0.5) : 0;
        halo.position.set(p.x, p.y + 60, p.z);
        halo.scale.setScalar(110 + 130 * hit);
        halo.material.opacity = (0.28 + 0.32 * hit) * fade * fall;
        disc.position.set(p.x, p.y + 1.5, p.z);
        disc.scale.setScalar(48 + 30 * hit);
        (disc.material as MeshBasicMaterial).opacity = (0.22 + 0.3 * hit) * fade * fall;
        // étincelles dorées qui montent dans la colonne
        if (landed && Math.random() < 0.7) {
          for (let i = 0; i < 2; i++) {
            const a = rand(0, Math.PI * 2);
            const d = rand(4, 40);
            this.glow.emit({ x: p.x + Math.cos(a) * d, y: p.y + rand(0, 30), z: p.z + Math.sin(a) * d, vx: rand(-15, 15), vy: rand(120, 260), vz: rand(-15, 15), color: i ? 0xffc21f : 0xffe27a, size: rand(8, 15), sizeEnd: 0, life: rand(0.6, 1), drag: 0.6 });
          }
        }
      },
      () => {
        for (const l of layers) {
          (l.m.material as MeshBasicMaterial).dispose();
          this.scene.remove(l.m);
        }
        geo.dispose();
        tex.dispose();
        this.dispose(halo);
        this.dispose(disc);
      },
    );
  }

  /** Croix de soin « + » blanche à liseré (teintée par le matériau). */
  private crossTex?: CanvasTexture;
  private healCross(): CanvasTexture {
    if (this.crossTex) return this.crossTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const plus = (w: number, a: number): void => {
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.beginPath();
      g.roundRect(32 - w / 2, 8, w, 48, w / 3);
      g.roundRect(8, 32 - w / 2, 48, w, w / 3);
      g.fill();
    };
    g.filter = 'blur(4px)';
    plus(22, 0.55);
    g.filter = 'none';
    plus(14, 1);
    this.crossTex = new CanvasTexture(c);
    return this.crossTex;
  }

  /**
   * Potion de vie bue : gaine de lumière verte qui monte autour du perso (suit `at`, ses pieds), halo vert sur le corps,
   * disque et anneau au sol, croix de soin « + » vertes qui montent en se balançant, étincelles (~1,2 s).
   */
  potionHeal(at: () => Vector3): void {
    const H = 120;
    const DUR = 1.2;
    const tex = this.beamTexture();
    const geo = new CylinderGeometry(1, 1, 1, 24, 1, true);
    geo.translate(0, 0.5, 0); // origine en BAS : la gaine monte depuis les pieds
    const layers = [
      { color: 0x149a38, r: 30, o: 0.34 },
      { color: 0x5ae878, r: 18, o: 0.4 },
    ].map((l) => {
      const m = new Mesh(geo, new MeshBasicMaterial({ color: l.color, map: tex, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      m.renderOrder = 23;
      this.scene.add(m);
      return { m, ...l };
    });
    const halo = this.glowSprite(0x1f9a3a, 10, 0);
    const disc = this.flat('disc', 0x1a8a34, 0, true, 1.5);
    const crosses = Array.from({ length: 6 }, (_, i) => {
      const s = new Sprite(new SpriteMaterial({ map: this.healCross(), color: i % 2 ? 0x9dff7a : 0x4af070, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
      s.renderOrder = 24;
      this.scene.add(s);
      return { s, a: (i / 6) * Math.PI * 2 + rand(-0.3, 0.3), d: rand(16, 30), delay: i * 0.09 + rand(0, 0.05), size: rand(18, 24), sway: rand(0, 6) };
    });
    const p0 = at();
    this.ring(p0.x, p0.z, 60, 0x5ff07a, 500, 6);
    this.animate(
      DUR,
      (k) => {
        const t = k * DUR;
        const p = at();
        const grow = 1 - (1 - Math.min(1, t / 0.25)) ** 3;
        const fade = t < DUR - 0.45 ? 1 : (DUR - t) / 0.45;
        for (const l of layers) {
          l.m.position.set(p.x, p.y, p.z);
          l.m.scale.set(l.r * (0.7 + 0.3 * grow), H * grow, l.r * (0.7 + 0.3 * grow));
          l.m.rotation.y = -t * 4;
          (l.m.material as MeshBasicMaterial).opacity = l.o * fade;
        }
        halo.position.set(p.x, p.y + 32, p.z);
        halo.scale.setScalar(60 + 10 * Math.sin(t * 10));
        halo.material.opacity = 0.32 * grow * fade;
        disc.position.set(p.x, p.y + 1.5, p.z);
        disc.scale.setScalar(36 + 10 * grow);
        (disc.material as MeshBasicMaterial).opacity = 0.22 * fade;
        for (const c of crosses) {
          const u = (t - c.delay) / 0.85;
          if (u < 0 || u > 1) {
            c.s.material.opacity = 0;
            continue;
          }
          const a = c.a + u * 1.2;
          c.s.position.set(p.x + Math.cos(a) * c.d + Math.sin(u * 9 + c.sway) * 4, p.y + 15 + u * 85, p.z + Math.sin(a) * c.d);
          const pop = u < 0.15 ? u / 0.15 : 1;
          c.s.scale.setScalar(c.size * (0.5 + 0.7 * pop - 0.2 * u));
          c.s.material.opacity = Math.min(1, pop) * (u > 0.65 ? (1 - u) / 0.35 : 1);
        }
        if (t < DUR - 0.3 && Math.random() < 0.8) {
          const a = rand(0, Math.PI * 2);
          const d = rand(6, 28);
          this.glow.emit({ x: p.x + Math.cos(a) * d, y: p.y + rand(0, 20), z: p.z + Math.sin(a) * d, vx: 0, vy: rand(70, 150), vz: 0, color: Math.random() < 0.5 ? 0x3fd860 : 0x9ff0a0, size: rand(5, 9), sizeEnd: 0, life: rand(0.5, 0.8), drag: 0.8 });
        }
      },
      () => {
        for (const l of layers) {
          (l.m.material as MeshBasicMaterial).dispose();
          this.scene.remove(l.m);
        }
        for (const c of crosses) {
          c.s.material.dispose();
          this.scene.remove(c.s);
        }
        geo.dispose();
        tex.dispose();
        this.dispose(halo);
        this.dispose(disc);
      },
    );
  }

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

  /**
   * Éclair (vertical ou non) de `a` à `b` en zigzag dans toutes les directions, cœur `core` et halo `glow`, qui
   * s'efface en `ms` ms ; petite gerbe à l'impact.
   */
  bolt(a: Vector3, b: Vector3, ms: number, core = 0xffffff, glow = 0xa45cff, jag = 7): void {
    const dir = b.clone().sub(a);
    const n = Math.max(4, Math.round(dir.length() / 9));
    const pts: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const end = i === 0 || i === n;
      pts.push(a.clone().addScaledVector(dir, i / n).add(new Vector3(end ? 0 : rand(-jag, jag), 0, end ? 0 : rand(-jag, jag))));
    }
    const c = this.tube(pts, 2, core, 1, false);
    const h = this.tube(pts, 7, glow, 0.75, false);
    this.fadeAndDrop([c, h], ms, [1, 0.7]);
    for (let i = 0; i < 5; i++) this.glow.emit({ x: b.x, y: b.y, z: b.z, vx: rand(-70, 70), vy: rand(20, 90), vz: rand(-70, 70), color: i % 2 ? glow : core, size: rand(8, 14), sizeEnd: 0, life: rand(0.15, 0.3) });
  }

  /** Petit nuage d'orage de dessin animé (boules opaques violet sombre), centré sur l'origine du groupe, rayon ~1. */
  stormCloud(): Group {
    const g = new Group();
    const dark = new MeshBasicMaterial({ color: 0x3b1f6b });
    const mid = new MeshBasicMaterial({ color: 0x5a3496 });
    const puffs: [number, number, number, number, MeshBasicMaterial][] = [
      [0, 0.1, 0, 0.62, mid],
      [-0.6, 0, 0.1, 0.45, mid],
      [0.6, 0, -0.1, 0.48, mid],
      [-0.25, 0.35, -0.15, 0.42, mid],
      [0.3, 0.32, 0.2, 0.4, mid],
      [0, -0.22, 0, 0.55, dark],
      [-0.55, -0.2, -0.1, 0.38, dark],
      [0.55, -0.2, 0.15, 0.4, dark],
    ];
    for (const [x, y, z, r, mat] of puffs) {
      const m = new Mesh(this.puffGeo, mat);
      m.position.set(x, y, z);
      m.scale.set(r, r * 0.85, r);
      g.add(m);
    }
    this.scene.add(g);
    return g;
  }

  disposeCloud(g: Group): void {
    this.scene.remove(g);
    const mats = new Set<MeshBasicMaterial>();
    g.traverse((o) => {
      if (o instanceof Mesh) mats.add(o.material as MeshBasicMaterial);
    });
    for (const m of mats) m.dispose();
  }

  /** Éclair bleu entre deux points (téléportation) : cœur blanc, halo bleu, étincelles. */
  /** `arch` : l'éclair se cambre vers le haut entre ses deux bouts (relie deux corps sans frôler le sol). */
  lightning(a: Vector3, b: Vector3, ms: number, arch = false): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const side = new Vector3(-dir.z, 0, dir.x).normalize();
    const n = Math.max(6, Math.round(len / 28));
    const pts: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = i === 0 || i === n ? 0 : rand(-1, 1) * Math.min(26, len * 0.09);
      const lift = arch ? Math.sin(t * Math.PI) * Math.min(70, len * 0.18) : 0;
      const jitter = i === 0 || i === n ? 0 : arch ? rand(-6, 6) : rand(-12, 12);
      pts.push(a.clone().addScaledVector(dir, t).addScaledVector(side, off).add(new Vector3(0, lift + jitter, 0)));
    }
    const core = this.tube(pts, 1.8, 0xffffff, 1, false);
    const halo = this.tube(pts, 6, 0x4ab8ff, 0.55, false);
    this.fadeAndDrop([core, halo], ms, [1, 0.55]);
    for (const p of pts) this.glow.emit({ x: p.x, y: p.y, z: p.z, vy: 20, color: 0x8fd4ff, size: 22, life: 0.35 });
  }

  /**
   * Lien psychique vivant : comme `psyLink`, mais ses deux bouts (`a`, `b`, relus à chaque image) suivent le lanceur
   * et la cible pendant `dur` s ; le fil ondule et s'efface sur la fin. `alive` faux = le lien se coupe.
   */
  psyTether(a: () => Vector3, b: () => Vector3, dur: number, alive: () => boolean): void {
    let meshes: Mesh[] = [];
    const drop = (): void => {
      for (const m of meshes) {
        m.geometry.dispose();
        this.dispose(m);
      }
      meshes = [];
    };
    let cut = false;
    this.animate(
      dur,
      (k) => {
        drop();
        if (cut || !alive()) {
          cut = true;
          return;
        }
        const from = a();
        const dir = b().sub(from);
        const side = new Vector3(-dir.z, 0, dir.x).normalize();
        const t0 = k * dur;
        const pts: Vector3[] = [];
        const n = 14;
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const env = Math.sin(t * Math.PI);
          const ph = t * Math.PI * 3 - t0 * 9;
          pts.push(from.clone().addScaledVector(dir, t).addScaledVector(side, Math.sin(ph) * 9 * env).add(new Vector3(0, Math.cos(ph) * 6 * env, 0)));
        }
        const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        meshes = [this.tube(pts, 2, 0xf0dcff, fade, true), this.tube(pts, 6.5, 0x9b4dff, 0.6 * fade, true)];
        if (Math.random() < 0.4) {
          const p = pts[Math.floor(Math.random() * pts.length)];
          this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-30, 30), vy: rand(10, 50), vz: rand(-30, 30), color: 0xc98cff, size: 14, life: 0.4 });
        }
      },
      drop,
    );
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

  /**
   * Destruction d'un trait magique à l'impact : la boule éclate (éclair blanc, coquille bleue qui gonfle et s'efface),
   * des éclats filent dans le sens du tir (`dir`, normalisé) et rebondissent en gerbe, quelques braises retombent.
   * `scale` < 1 : petit « pschitt » (trait qui s'éteint sans toucher).
   */
  boltPop(p: Vector3, dir: Vector3, scale = 1): void {
    // éclair blanc, large
    const flash = this.glowSprite(0xffffff, 50 * scale);
    flash.position.copy(p);
    this.animate(
      0.26,
      (k) => {
        flash.scale.setScalar((50 + 110 * k) * scale);
        flash.material.opacity = 1 - k * k;
      },
      () => this.dispose(flash),
    );
    // étoile : quatre traits de lumière qui s'allongent puis s'affinent (lisible même sur un fond clair)
    const rays = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((rot, i) => {
      const r = this.glowSprite(i < 2 ? 0xffffff : 0x7fe6ff, 1);
      r.position.copy(p);
      r.material.rotation = rot;
      return r;
    });
    this.animate(
      0.32,
      (k) => {
        rays.forEach((r, i) => {
          const len = (i < 2 ? 150 : 95) * scale * (0.3 + 0.7 * Math.min(1, k * 4));
          r.scale.set(len, (i < 2 ? 16 : 11) * scale * (1 - k), 1);
          r.material.opacity = 1 - k;
        });
      },
      () => rays.forEach((r) => this.dispose(r)),
    );
    // coquilles : une bleue opaque (mélange normal : elle se détache du décor) et une blanche additive plus petite
    const shells = ([[0x49c8ff, 0.8, NormalBlending, 46], [0xffffff, 0.9, AdditiveBlending, 28]] as const).map(([color, opacity, blending, size]) => {
      const m = new Mesh(new SphereGeometry(1, 20, 14), new MeshBasicMaterial({ color, transparent: true, opacity, blending, depthWrite: false }));
      m.position.copy(p);
      m.renderOrder = 22;
      this.scene.add(m);
      return { m, opacity, size };
    });
    this.animate(
      0.36,
      (k) => {
        for (const sh of shells) {
          sh.m.scale.setScalar((7 + sh.size * (1 - (1 - k) * (1 - k))) * scale);
          (sh.m.material as MeshBasicMaterial).opacity = sh.opacity * (1 - k) * (1 - k);
        }
      },
      () => {
        for (const sh of shells) {
          sh.m.geometry.dispose();
          this.dispose(sh.m);
        }
      },
    );
    // onde au sol sous l'impact
    this.ring(p.x, p.z, 58 * scale, 0x7fe6ff, 380, 7);
    // éclats : cône dans le sens du tir, plus une couronne qui rebondit vers l'arrière
    const n = Math.round(40 * scale);
    for (let i = 0; i < n; i++) {
      const back = i % 3 === 0;
      const sp = rand(180, 480) * scale * (back ? 0.6 : 1);
      const spread = back ? 1.3 : 0.75;
      const vx = (back ? -dir.x : dir.x) + rand(-spread, spread);
      const vy = (back ? -dir.y : dir.y) + rand(-spread, spread) + 0.25;
      const vz = (back ? -dir.z : dir.z) + rand(-spread, spread);
      const l = Math.hypot(vx, vy, vz) || 1;
      this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: (vx / l) * sp, vy: (vy / l) * sp, vz: (vz / l) * sp, color: i % 4 === 0 ? 0xffffff : i % 2 ? 0x5fe3ff : 0x2f9cff, size: rand(12, 26) * scale, sizeEnd: 0, life: rand(0.35, 0.65), drag: 3, gravity: 120, alpha: 1.6 });
    }
    // braises bleues qui retombent doucement
    for (let i = Math.round(14 * scale); i > 0; i--) {
      this.glow.emit({ x: p.x + rand(-6, 6), y: p.y + rand(-4, 8), z: p.z + rand(-6, 6), vx: rand(-25, 25), vy: rand(20, 70), vz: rand(-25, 25), color: 0x9fefff, size: rand(7, 13), sizeEnd: 0, life: rand(0.7, 1.2), drag: 1.2, gravity: 160, alpha: 1.4 });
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

  /**
   * Préparation d'Arcane Nova (dure `dur` s) : un cercle au sol se resserre vers le lanceur, des étincelles sont
   * aspirées vers la pointe du bâton (`tip`, relue à chaque image : elle monte avec le geste) où une boule grossit.
   */
  novaCharge(x: number, z: number, r: number, dur: number, tip: () => Vector3): void {
    const circle = this.flat('ring', 0xffb050, 0, true, 1);
    circle.geometry = new RingGeometry(0.9, 1, 64);
    circle.position.x = x;
    circle.position.z = z;
    const ball = this.glowSprite(0xffc060, 1, 0.95);
    const core = this.glowSprite(0xffffff, 1, 0.9);
    this.animate(
      dur,
      (k) => {
        const rr = r * (1 - 0.82 * k * k);
        circle.scale.set(rr, rr, 1);
        (circle.material as MeshBasicMaterial).opacity = 0.25 + 0.65 * k;
        const p = tip();
        ball.position.copy(p);
        core.position.copy(p);
        ball.scale.setScalar(14 + 70 * k * k + Math.sin(k * 40) * 4);
        core.scale.setScalar(6 + 26 * k * k);
        // étincelles aspirées : parties du sol autour, elles arrivent à la pointe du bâton
        for (let i = 0; i < 2; i++) {
          const a = rand(0, Math.PI * 2);
          const d = rr * rand(0.55, 1);
          const sx = x + Math.cos(a) * d;
          const sz = z + Math.sin(a) * d;
          const sy = rand(2, 30);
          const life = rand(0.16, 0.28);
          this.glow.emit({ x: sx, y: sy, z: sz, vx: (p.x - sx) / life, vy: (p.y - sy) / life, vz: (p.z - sz) / life, color: i ? 0xffe08a : 0xffa040, size: rand(10, 18), sizeEnd: 3, life, alpha: 1.3 });
        }
      },
      () => {
        circle.geometry.dispose();
        this.dispose(circle);
        this.dispose(ball);
        this.dispose(core);
      },
    );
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

  /**
   * Charge du Laser arcanique (PROVISOIRE), tenue tant que le joueur garde la touche : boule bleu-blanc qui grossit au
   * cristal du bâton (`tip`), particules qui affluent de plus en plus loin et de plus en plus nombreuses, et (`aim` :
   * son propre perso) bande de visée au sol le long du futur rayon, qui s'allonge avec la portée `len(k)`.
   * `update(k, dt, …)` à chaque image (k : charge de 0 à 1), `end()` pour tout retirer.
   */
  laserCharge(width: number, len: (k: number) => number, aim: boolean, tip: () => Vector3): { update(k: number, dt: number, x: number, z: number, dx: number, dz: number): void; end(): void } {
    // bande de visée dessinée par-dessus tout (pas de test de profondeur) : jamais cachée par le relief ni l'herbe
    const band = aim ? new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: AdditiveBlending })) : null;
    if (band) {
      band.rotation.x = -Math.PI / 2;
      band.renderOrder = 30;
      band.frustumCulled = false;
      this.onGround(band, false);
      this.scene.add(band);
    }
    const ball = this.glowSprite(0x4fc8ff, 1, 0.95);
    const core = this.glowSprite(0xffffff, 1, 0.95);
    let t = 0;
    let acc = 0;
    return {
      update: (k, dt, x, z, dx, dz) => {
        t += dt;
        if (band) {
          const l = len(k);
          band.rotation.z = Math.atan2(-dz, dx);
          band.position.set(x + (dx * l) / 2, 1, z + (dz * l) / 2);
          band.scale.set(l, width * 2 * (0.25 + 0.75 * k), 1);
          (band.material as MeshBasicMaterial).opacity = 0.2 + 0.3 * k * k + Math.sin(t * 30) * 0.03;
        }
        const p = tip();
        ball.position.copy(p);
        core.position.copy(p);
        const full = k >= 0.999 ? 1 + Math.sin(t * 40) * 0.15 : 1;
        ball.scale.setScalar((14 + 70 * k * k + Math.sin(t * 25) * 4) * full);
        core.scale.setScalar((6 + 26 * k * k) * full);
        // particules aspirées vers le bâton : de 40 à 140 par seconde, parties de plus en plus loin
        acc += dt * (40 + 100 * k);
        for (; acc >= 1; acc--) {
          const a = rand(0, Math.PI * 2);
          const h = rand(-0.8, 1);
          const d = rand(50, 110 + 60 * k);
          const sx = p.x + Math.cos(a) * d;
          const sy = Math.max(4, p.y + h * d * 0.6);
          const sz = p.z + Math.sin(a) * d;
          const life = rand(0.18, 0.32);
          const c = Math.random();
          this.glow.emit({ x: sx, y: sy, z: sz, vx: (p.x - sx) / life, vy: (p.y - sy) / life, vz: (p.z - sz) / life, color: c < 0.4 ? 0xffffff : c < 0.75 ? 0x7fe8ff : 0x3f7cff, size: rand(8, 15), sizeEnd: 2, life, alpha: 1.3 });
        }
      },
      end: () => {
        if (band) {
          band.geometry.dispose();
          this.dispose(band);
        }
        this.dispose(ball);
        this.dispose(core);
      },
    };
  }

  /**
   * Rayon du Laser arcanique (PROVISOIRE) de `a` à `b` : trois cylindres additifs (cœur blanc, rayon cyan, halo bleu)
   * qui jaillissent gros puis s'amincissent en `dur` s, étincelles le long du rayon, éclat au départ et à l'arrivée.
   */
  laserBeam(a: Vector3, b: Vector3, width: number, dur: number): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const layers = [
      { color: 0xffffff, w: 0.2, op: 0.75 },
      { color: 0x4fd2ff, w: 0.42, op: 0.45 },
      { color: 0x2f5cff, w: 0.75, op: 0.18 },
    ].map((l) => {
      const m = new Mesh(new CylinderGeometry(1, 1, 1, 18, 1, true), new MeshBasicMaterial({ color: l.color, transparent: true, opacity: l.op, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
      m.position.copy(mid);
      m.quaternion.copy(q);
      m.renderOrder = 22;
      this.scene.add(m);
      return { m, ...l };
    });
    const flareA = this.glowSprite(0xbff6ff, width * 2.5, 0.8);
    flareA.position.copy(a);
    const flareB = this.glowSprite(0x6fe4ff, width * 2, 0.6);
    flareB.position.copy(b);
    this.animate(
      dur,
      (k) => {
        // jaillit en 8 % du temps, tient, puis s'amincit
        const grow = Math.min(1, k / 0.08);
        const fade = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
        const wob = 1 + Math.sin(k * 90) * 0.08;
        for (const l of layers) {
          const w = width * l.w * grow * (0.25 + 0.75 * fade) * wob;
          l.m.scale.set(w, len, w);
          (l.m.material as MeshBasicMaterial).opacity = l.op * fade;
        }
        flareA.scale.setScalar(width * 2.5 * fade * wob);
        flareB.scale.setScalar(width * 2 * fade * wob);
        (flareA.material as SpriteMaterial).opacity = 0.8 * fade;
        (flareB.material as SpriteMaterial).opacity = 0.6 * fade;
        if (fade > 0.3) {
          for (let i = 0; i < 2; i++) {
            const t = Math.random();
            const p = a.clone().lerp(b, t);
            this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-60, 60), vy: rand(-20, 80), vz: rand(-60, 60), color: i % 2 ? 0xffffff : 0x6fe4ff, size: rand(8, 15), sizeEnd: 0, life: rand(0.2, 0.4) });
          }
        }
      },
      () => {
        for (const l of layers) {
          l.m.geometry.dispose();
          this.dispose(l.m);
        }
        this.dispose(flareA);
        this.dispose(flareB);
      },
    );
    for (let i = 0; i < 26; i++) {
      const s = rand(120, 320);
      const ang = rand(0, Math.PI * 2);
      this.glow.emit({ x: b.x, y: b.y, z: b.z, vx: Math.cos(ang) * s, vy: rand(20, 160), vz: Math.sin(ang) * s, color: i % 2 ? 0xffffff : 0x4fc8ff, size: rand(12, 20), sizeEnd: 2, life: rand(0.3, 0.5), drag: 3 });
    }
    this.ring(a.x, a.z, width * 2.2, 0x6fe4ff, 300, 6);
  }
}
