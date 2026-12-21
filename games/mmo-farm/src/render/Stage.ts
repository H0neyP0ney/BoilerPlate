import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  type ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CAMERA, WORLD_H, WORLD_W } from '../config';
import { paintGround } from '../art/ground';
import { buildBackdrop } from './backdrop';
import { applyGroundDetail, scatterGrass } from './groundDetail';
import type { Prop, PropKind, World } from '../game/World';
import { clamp, lerp } from '../util';
import { propParts, type Part } from './models';
import { Post } from './Post';
import { SKY, SUN, skyDome, waterMaterial } from './sky';
import { toon } from './toon';

/** Bâtiments qui s'effacent devant la caméra : rayon et hauteur de l'emprise, décalage du centre (vers le nord). */
const FADE_SIZE: Partial<Record<PropKind, { r: number; h: number; dz: number }>> = {
  house_a: { r: 105, h: 180, dz: -50 },
  house_b: { r: 90, h: 200, dz: -50 },
  stall: { r: 75, h: 95, dz: -24 },
  well: { r: 35, h: 85, dz: 0 },
};

interface Fadeable {
  x: number;
  z: number;
  r: number;
  h: number;
  mats: Material[];
  alpha: number;
}

/** Position du soleil (lumière) par rapport au point suivi. */
const SUN_OFFSET = { x: -500, y: 900, z: 350 };

/** Suivi de la caméra : part de l'écart rattrapée par seconde (lissage exponentiel). */
const FOLLOW = 10;

/**
 * Scène 3D : rendu, lumières et ombres douces, caméra en orbite autour du mage (clic droit maintenu, molette),
 * sol peint, décor en `InstancedMesh` (une par pièce de modèle).
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  /** Point suivi par la caméra (pieds du mage), au sol (x, z). */
  readonly focus = new Vector3();
  yaw = 0;
  pitch: number = CAMERA.pitch;
  distance: number = CAMERA.distance;
  /** Angles et distance visés : la caméra les rejoint en douceur (`CAMERA.rotateSmooth`, `zoomSmooth`). */
  yawTo = 0;
  pitchTo: number = CAMERA.pitch;
  distanceTo: number = CAMERA.distance;
  /** Vitesse de suivi (1 = normal, plus petit = la caméra glisse, après une téléportation). */
  followMul = 1;
  private readonly sun: DirectionalLight;
  private readonly raycaster = new Raycaster();
  private readonly groundPlane = new Plane(new Vector3(0, 1, 0), 0);
  private shakeT = 0;
  private shakeDur = 0;
  private shakeAmp = 0;
  private flames: Mesh[] = [];
  private fireLight: PointLight | null = null;
  private time = 0;
  /** Bâtiments qui s'effacent quand ils cachent le mage (ou contiennent la caméra). */
  private fadeables: Fadeable[] = [];
  /** Rendu final : contours façon dessin animé, bloom. */
  private readonly post: Post;
  private readonly sky: Mesh;
  /** Shaders animés (ciel, eau) : `time` avancé à chaque image. */
  private readonly animated: ShaderMaterial[] = [];

  constructor(parent: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    // ombres nettes (cel shading)
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    parent.appendChild(this.canvas);

    const horizon = new Color(SKY.horizon);
    this.scene.background = horizon;
    this.scene.fog = new Fog(horizon, 2200, 5600);
    // soleil du ciel dans la direction d'où vient la lumière (plus bas, pour être visible)
    const az = Math.atan2(SUN_OFFSET.x, SUN_OFFSET.z);
    const sunDir = new Vector3(Math.sin(az) * Math.cos(SUN.elevation), Math.sin(SUN.elevation), Math.cos(az) * Math.cos(SUN.elevation));
    const dome = skyDome(sunDir);
    this.sky = dome.mesh;
    this.animated.push(dome.mat);
    this.scene.add(this.sky);

    this.camera = new PerspectiveCamera(CAMERA.fov, 1, 10, 12000);

    // lumière d'ambiance douce + soleil franc : les paliers toon tranchent entre les deux
    this.scene.add(new HemisphereLight(0xdff2ff, 0x6fb890, 1.45));
    const sun = new DirectionalLight(0xfff2d8, 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const S = 750;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 3000 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 1.5;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this.post = new Post(this.renderer, this.scene, this.camera);

    window.addEventListener('resize', this.resize);
    this.resize();
  }

  private readonly resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.post?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  /** Sol peint, eau de l'étang, décor instancié, feu de camp animé. */
  buildWorld(world: World): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    for (const chunk of paintGround(world)) {
      const tex = new CanvasTexture(chunk.canvas);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = maxAniso;
      const groundMat = toon(0xffffff, { map: tex });
      applyGroundDetail(groundMat);
      const mesh = new Mesh(new PlaneGeometry(chunk.w, chunk.h), groundMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(chunk.x + chunk.w / 2, 0, chunk.y + chunk.h / 2);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
    // herbe au-delà de la carte (l'horizon n'est jamais vide)
    const outsideMat = toon(0x3f9e55);
    applyGroundDetail(outsideMat);
    const outside = new Mesh(new PlaneGeometry(20000, 20000), outsideMat);
    outside.rotation.x = -Math.PI / 2;
    outside.position.set(WORLD_W / 2, -2, WORLD_H / 2);
    outside.receiveShadow = true;
    this.scene.add(outside);
    buildBackdrop(this.scene, WORLD_W / 2, WORLD_H / 2, WORLD_W / 2, WORLD_H / 2);
    // plantes et fleurs en 3D
    scatterGrass(this.scene, world);

    // eau de l'étang façon Wind Waker : bleu profond, arabesques blanches, écume au bord
    const lake = world.lake;
    const wmat = waterMaterial();
    this.animated.push(wmat);
    const water = new Mesh(new CircleGeometry(1, 64), wmat);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(lake.rx * 0.9, lake.ry * 0.88, 1);
    water.position.set(lake.x, 1.2, lake.y);
    this.scene.add(water);

    this.buildProps(world);
  }

  private buildProps(world: World): void {
    const parts = propParts();
    const byKind = new Map<string, Matrix4[]>();
    const base = new Matrix4();
    const scale = new Matrix4();
    for (const p of world.props) {
      if (p.kind === 'campfire') this.addFire(p.x, p.y);
      if (FADE_SIZE[p.kind]) {
        this.addFadeable(p, parts[p.kind]);
        continue;
      }
      base.makeRotationY(p.rot).setPosition(p.x, 0, p.y);
      scale.makeScale(p.scale * p.sx, p.scale, p.scale);
      const list = byKind.get(p.kind) ?? [];
      list.push(base.clone().multiply(scale));
      byKind.set(p.kind, list);
    }
    const tmp = new Matrix4();
    for (const [kind, mats] of byKind) {
      for (const part of parts[kind as keyof typeof parts]) {
        const inst = new InstancedMesh(part.geo, part.mat, mats.length);
        mats.forEach((m, i) => inst.setMatrixAt(i, tmp.multiplyMatrices(m, part.m)));
        inst.castShadow = part.cast;
        inst.receiveShadow = true;
        inst.computeBoundingSphere();
        this.scene.add(inst);
      }
    }
  }

  /** Bâtiment en objets séparés, avec ses propres matériaux (transparence quand il cache le mage). */
  private addFadeable(p: Prop, parts: Part[]): void {
    const g = new Group();
    g.position.set(p.x, 0, p.y);
    g.rotation.y = p.rot;
    const mats: Material[] = [];
    const own = new Map<Material, Material>();
    for (const part of parts) {
      let m = own.get(part.mat);
      if (!m) {
        m = part.mat.clone();
        own.set(part.mat, m);
        mats.push(m);
      }
      const mesh = new Mesh(part.geo, m);
      part.m.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.castShadow = part.cast;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    this.scene.add(g);
    const size = FADE_SIZE[p.kind]!;
    // centre de l'emprise : les maisons s'étendent vers le nord depuis leur façade
    this.fadeables.push({ x: p.x, z: p.y + size.dz, r: size.r, h: size.h, mats, alpha: 1 });
  }

  /** Efface (en partie) les bâtiments traversés par la ligne caméra → mage, ou qui contiennent la caméra. */
  private updateFades(dt: number, tx: number, tz: number): void {
    const c = this.camera.position;
    const k = 1 - Math.exp(-10 * dt);
    for (const f of this.fadeables) {
      let hide = false;
      // lignes de vue vers les pieds et la tête du mage
      for (const ty of [8, 70]) {
        const ax = tx - c.x;
        const ay = ty - c.y;
        const az = tz - c.z;
        // point de la ligne le plus proche du centre du bâtiment (au sol)
        const t = Math.max(0, Math.min(1, ((f.x - c.x) * ax + (f.z - c.z) * az) / (ax * ax + az * az || 1)));
        const px = c.x + ax * t;
        const pz = c.z + az * t;
        const py = c.y + ay * t;
        if (t < 0.97 && Math.hypot(px - f.x, pz - f.z) < f.r && py < f.h) hide = true;
      }
      const want = hide ? 0.22 : 1;
      if (f.alpha === want) continue;
      f.alpha += (want - f.alpha) * k;
      if (Math.abs(f.alpha - want) < 0.01) f.alpha = want;
      for (const m of f.mats) {
        const was = m.transparent;
        m.transparent = f.alpha < 1;
        m.opacity = f.alpha;
        m.depthWrite = f.alpha >= 1;
        if (was !== m.transparent) m.needsUpdate = true;
      }
    }
  }

  /** Flammes du feu de camp (cônes lumineux qui vacillent) et sa lumière chaude. */
  private addFire(x: number, z: number): void {
    const g = new Group();
    g.position.set(x, 0, z);
    const colors = [0xff5a1a, 0xff9a2a, 0xffe07a];
    colors.forEach((c, i) => {
      const m = new Mesh(new ConeGeometry(10 - i * 2.6, 34 - i * 8, 7), new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
      m.position.y = 15 - i * 3;
      g.add(m);
      this.flames.push(m);
    });
    this.scene.add(g);
    const light = new PointLight(0xff9a40, 22000, 380, 2);
    light.position.set(x, 40, z);
    this.scene.add(light);
    this.fireLight = light;
  }

  /** Point du sol sous un point de l'écran (pixels du canvas). */
  groundAt(sx: number, sy: number): Vector3 | null {
    this.setRay(sx, sy);
    const out = new Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out);
  }

  /** Rayon de la caméra sous un point de l'écran. */
  setRay(sx: number, sy: number): Raycaster {
    const ndc = new Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster;
  }

  /** Position à l'écran (pixels) d'un point du monde ; `null` s'il est derrière la caméra. */
  project(p: Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  /** Direction « devant » au sol (vers où regarde la caméra) et « à droite », en (x, z). */
  basis(): { fx: number; fz: number; rx: number; rz: number } {
    return { fx: -Math.sin(this.yaw), fz: -Math.cos(this.yaw), rx: Math.cos(this.yaw), rz: -Math.sin(this.yaw) };
  }

  rotate(dx: number, dy: number): void {
    this.yawTo -= dx * CAMERA.rotateSpeed;
    this.pitchTo = clamp(this.pitchTo + dy * CAMERA.rotateSpeed, CAMERA.minPitch, CAMERA.maxPitch);
  }

  zoom(dir: number): void {
    this.distanceTo = clamp(this.distanceTo * Math.pow(CAMERA.zoomStep, dir), CAMERA.minDistance, CAMERA.maxDistance);
  }

  shake(ms: number, amp: number): void {
    this.shakeDur = this.shakeT = ms / 1000;
    this.shakeAmp = amp;
  }

  /** Place la caméra derrière le point suivi (`target` = pieds du mage, `height` : hauteur des pieds, sur un décor). */
  update(dt: number, tx: number, tz: number, snap = false, height = 0): void {
    this.time += dt;
    const k = snap ? 1 : 1 - Math.exp(-FOLLOW * this.followMul * dt);
    const kr = snap ? 1 : 1 - Math.exp(-CAMERA.rotateSmooth * dt);
    const kz = snap ? 1 : 1 - Math.exp(-CAMERA.zoomSmooth * dt);
    this.yaw = lerp(this.yaw, this.yawTo, kr);
    this.pitch = lerp(this.pitch, this.pitchTo, kr);
    this.distance = lerp(this.distance, this.distanceTo, kz);
    this.focus.x = lerp(this.focus.x, tx, k);
    this.focus.z = lerp(this.focus.z, tz, k);
    // la hauteur suit plus mollement (un saut ne secoue pas la caméra, une montée sur un toit oui)
    this.focus.y = lerp(this.focus.y, height, snap ? 1 : 1 - Math.exp(-4 * dt));
    const f = this.focus;
    const cp = Math.cos(this.pitch);
    const dir = new Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    this.camera.position.set(f.x, f.y + CAMERA.lookHeight, f.z).addScaledVector(dir, this.distance);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * 900 * (this.shakeT / this.shakeDur);
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
    }
    // caméra basse : le regard se lève vers le ciel (façon Flyff)
    const up = Math.max(0, CAMERA.skyLookBelow - this.pitch) * CAMERA.skyLook * this.distance;
    this.camera.position.y = Math.max(this.camera.position.y, 30);
    this.camera.lookAt(f.x, f.y + CAMERA.lookHeight + up, f.z);
    this.sky.position.copy(this.camera.position);
    for (const m of this.animated) m.uniforms.time.value = this.time;
    this.updateFades(dt, tx, tz);
    // l'ombre suit la zone affichée
    this.sun.position.set(f.x + SUN_OFFSET.x, SUN_OFFSET.y, f.z + SUN_OFFSET.z);
    this.sun.target.position.set(f.x, 0, f.z);

    this.flames.forEach((m, i) => {
      const s = 1 + Math.sin(this.time * (9 + i * 3) + i) * 0.12 + Math.sin(this.time * 23 + i * 2) * 0.06;
      m.scale.set(1 / s, s, 1 / s);
      m.rotation.y = this.time * (1 + i);
    });
    if (this.fireLight) this.fireLight.intensity = 22000 * (0.85 + Math.sin(this.time * 13) * 0.08 + Math.sin(this.time * 31) * 0.07);
  }

  render(): void {
    this.post.render();
  }
}
