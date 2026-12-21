import {
  CanvasTexture,
  Color,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  type MeshToonMaterial,
  NoColorSpace,
  Quaternion,
  RepeatWrapping,
  type Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { PATH_RADIUS } from '../art/ground';
import type { World } from '../game/World';
import { toon } from './toon';

/**
 * Détail du sol (PROVISOIRE) : le sol peint est grossier de près (1 pixel par unité). On le multiplie par deux
 * textures de détail qui se répètent (brins d'herbe dessinés, grain et cailloux de la terre), choisies selon la
 * couleur du sol (vert = herbe), et on pose des touffes d'herbe et des fleurs en 3D (instances).
 */
export const GROUND_DETAIL = {
  /** Taille d'une répétition de la texture de détail (unités du monde). */
  tile: 64,
  /** Force du détail : la couleur est multipliée entre 1 - force et 1 + force. */
  strength: 0.34,
  /** Touffes d'herbe en 3D (0 = aucune, retirées à la demande). */
  tufts: 0,
  flowers: 1700,
  /** Plantes à grandes feuilles (touffes basses) et grandes fleurs sur tige, semées dans la prairie et la forêt. */
  plants: 330,
  tallFlowers: 190,
};

function detailCanvas(draw: (ctx: CanvasRenderingContext2D, S: number, rnd: () => number) => void, seed: number): CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, S, S);
  let st = seed;
  const rnd = (): number => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
  draw(ctx, S, rnd);
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

/** Dessine `f` aussi de l'autre côté des bords (la texture se raccorde). */
function wrapped(S: number, x: number, y: number, f: (x: number, y: number) => void): void {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (Math.abs(x + dx - S / 2) < S && Math.abs(y + dy - S / 2) < S) f(x + dx, y + dy);
}

/** Herbe : grandes nappes douces, puis touffes de brins pointus clairs (bout éclairé) et sombres (pied). */
function grassDetail(): CanvasTexture {
  return detailCanvas((ctx, S, rnd) => {
    for (let i = 0; i < 40; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 30 + rnd() * 60;
      const v = rnd() < 0.5 ? 110 : 148;
      wrapped(S, x, y, (px, py) => {
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
        g.addColorStop(1, `rgba(${v},${v},${v},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 900; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const n = 3 + Math.floor(rnd() * 4);
      wrapped(S, x, y, (px, py) => {
        // ombre au pied de la touffe
        ctx.fillStyle = 'rgba(60,60,60,0.35)';
        ctx.beginPath();
        ctx.ellipse(px, py + 1, 6, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < n; k++) {
          const ox = (k - n / 2) * 2.4 + (rnd() - 0.5) * 2;
          const h = 7 + rnd() * 9;
          const lean = (rnd() - 0.5) * 7;
          const light = 175 + rnd() * 60;
          const g = ctx.createLinearGradient(0, py, 0, py - h);
          g.addColorStop(0, 'rgb(85,85,85)');
          g.addColorStop(1, `rgb(${light},${light},${light})`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(px + ox - 1.4, py);
          ctx.quadraticCurveTo(px + ox + lean * 0.3, py - h * 0.6, px + ox + lean, py - h);
          ctx.quadraticCurveTo(px + ox + lean * 0.3 + 0.6, py - h * 0.5, px + ox + 1.4, py);
          ctx.fill();
        }
      });
    }
  }, 7);
}

/** Terre et pavés : grain, petits cailloux ourlés de sombre, fissures. */
function dirtDetail(): CanvasTexture {
  return detailCanvas((ctx, S, rnd) => {
    for (let i = 0; i < 2600; i++) {
      const v = 95 + rnd() * 70;
      ctx.fillStyle = `rgba(${v},${v},${v},0.6)`;
      ctx.fillRect(rnd() * S, rnd() * S, 1.5 + rnd() * 2, 1.5 + rnd() * 2);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const a = rnd() * Math.PI * 2;
      const len = 14 + rnd() * 24;
      wrapped(S, x, y, (px, py) => {
        ctx.strokeStyle = 'rgba(70,70,70,0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * len * 0.5, py + Math.sin(a) * len * 0.5 + 3);
        ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
      });
    }
    for (let i = 0; i < 150; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 2 + rnd() * 4;
      const light = 160 + rnd() * 60;
      wrapped(S, x, y, (px, py) => {
        ctx.fillStyle = 'rgb(80,80,80)';
        ctx.beginPath();
        ctx.ellipse(px, py + 1, r + 1, r * 0.75 + 1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgb(${light},${light},${light})`;
        ctx.beginPath();
        ctx.ellipse(px - 0.4, py - 0.4, r, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, 13);
}

/** Ajoute le détail au matériau du sol peint (shader modifié : couleur × détail, herbe ou terre selon le vert). */
let detailTextures: { grass: CanvasTexture; dirt: CanvasTexture } | null = null;

export function applyGroundDetail(mat: MeshToonMaterial): void {
  detailTextures ??= { grass: grassDetail(), dirt: dirtDetail() };
  const { grass, dirt } = detailTextures;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.detailGrass = { value: grass };
    shader.uniforms.detailDirt = { value: dirt };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;\nuniform sampler2D detailGrass;\nuniform sampler2D detailDirt;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 duv = vGroundXZ / ${GROUND_DETAIL.tile.toFixed(1)};
          float gd = texture2D(detailGrass, duv).r;
          float dd = texture2D(detailDirt, duv * 1.4).r;
          float green = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
          float d = mix(dd, gd, smoothstep(0.0, 0.07, green));
          diffuseColor.rgb *= 1.0 + (d - 0.5) * ${(GROUND_DETAIL.strength * 2).toFixed(3)};
        }`,
      );
  };
  mat.needsUpdate = true;
}

/** Touffe : 5 brins (triangles) en éventail, base au sol. */
function tuftGeometry(): BufferGeometry {
  const pos: number[] = [];
  const blades = 7;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI + (i % 2) * 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const h = 6 + (i % 3) * 2.2;
    const lean = (i - 3) * 1.5;
    const w = 2.1;
    pos.push(-ca * w, 0, -sa * w, ca * w, 0, sa * w, lean * ca * 0.6 + sa * 1.2, h, lean * sa * 0.6 - ca * 1.2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // normales vers le haut : les brins prennent la lumière comme le sol (pas de faces noires)
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** Plante à grandes feuilles : `leaves` feuilles en losange qui partent du pied et retombent vers l'extérieur. */
function leafPlantGeometry(leaves = 7): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + (i % 2) * 0.3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const len = 13 + (i % 3) * 4;
    const rise = 11 + (i % 2) * 5;
    const w = 4.2;
    // pied, milieu gauche / droit (le plus haut), pointe qui retombe
    const base = [0, 0, 0];
    const mid = [ca * len * 0.55, rise, sa * len * 0.55];
    const l = [mid[0] - sa * w, mid[1] - 1.5, mid[2] + ca * w];
    const r = [mid[0] + sa * w, mid[1] - 1.5, mid[2] - ca * w];
    const tip = [ca * len, rise * 0.45, sa * len];
    pos.push(...base, ...l, ...mid, ...base, ...mid, ...r, ...l, ...tip, ...mid, ...mid, ...tip, ...r);
    // normales vers le haut, un peu vers l'extérieur : chaque feuille prend la lumière à sa façon
    for (let k = 0; k < 12; k++) nor.push(ca * 0.45, 0.9, sa * 0.45);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return g;
}

/** Tige d'une grande fleur : fine, deux petites feuilles à mi-hauteur. Sommet à y = 1 (mise à l'échelle par instance). */
function stemGeometry(): BufferGeometry {
  const w = 0.035;
  const pos = [-w, 0, 0, w, 0, 0, 0, 1, 0, 0, 0, -w, 0, 0, w, 0, 1, 0];
  for (const s of [-1, 1]) pos.push(0, 0.3, 0, s * 0.3, 0.52, 0.06, s * 0.12, 0.34, -0.06);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  return g;
}

/** Herbe libre : ni chemin, ni place, ni étang, ni champ, ni obstacle. */
function freeGrass(world: World, x: number, y: number): boolean {
  const { plaza, lake, field } = world;
  if (world.pathDistance(x, y) < PATH_RADIUS + 14) return false;
  if (((x - plaza.x) / (plaza.rx + 20)) ** 2 + ((y - plaza.y) / (plaza.ry + 20)) ** 2 < 1) return false;
  if (((x - lake.x) / (lake.rx + 15)) ** 2 + ((y - lake.y) / (lake.ry + 15)) ** 2 < 1) return false;
  if (x > field.x - 10 && x < field.x + field.w + 10 && y > field.y - 10 && y < field.y + field.h + 10) return false;
  return !world.blocked(x, y, 4);
}

/** Fleurs, plantes à grandes feuilles et grandes fleurs sur tige en 3D sur l'herbe libre (instances). */
export function scatterGrass(scene: Scene, world: World): void {
  let st = 99;
  const rnd = (): number => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const col = new Color();

  let n = 0;
  if (GROUND_DETAIL.tufts > 0) {
  const tuftMat = toon(0xffffff, { side: 'double' });
  const tufts = new InstancedMesh(tuftGeometry(), tuftMat, GROUND_DETAIL.tufts);
  for (let tries = 0; n < GROUND_DETAIL.tufts && tries < GROUND_DETAIL.tufts * 4; tries++) {
    const x = rnd() * world.width;
    const y = rnd() * world.height;
    if (!freeGrass(world, x, y)) continue;
    const forest = world.forestness(x, y) > 0;
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    const s = 0.8 + rnd() * 0.7;
    m.compose(new Vector3(x, 0, y), q, new Vector3(s, s * (0.8 + rnd() * 0.5), s));
    tufts.setMatrixAt(n, m);
    col.setHSL(forest ? 0.28 + rnd() * 0.04 : 0.24 + rnd() * 0.05, forest ? 0.5 : 0.6, forest ? 0.26 + rnd() * 0.07 : 0.34 + rnd() * 0.1);
    tufts.setColorAt(n, col);
    n++;
  }
  tufts.count = n;
  tufts.receiveShadow = true;
  tufts.computeBoundingSphere();
  scene.add(tufts);
  }

  const flowerMat = toon(0xffffff, { emissive: 0x202020 });
  const flowers = new InstancedMesh(new SphereGeometry(1.6, 8, 6), flowerMat, GROUND_DETAIL.flowers);
  const petals = [0xffffff, 0xfff27a, 0xff9ec4, 0xb9a6ff, 0xffffff];
  n = 0;
  for (let tries = 0; n < GROUND_DETAIL.flowers && tries < GROUND_DETAIL.flowers * 4; tries++) {
    const x = rnd() * world.width;
    const y = rnd() * world.height;
    if (world.forestness(x, y) > 0.3 || !freeGrass(world, x, y)) continue;
    // fleurs en petits bouquets
    const k = 1 + Math.floor(rnd() * 4);
    const c = petals[Math.floor(rnd() * petals.length)];
    for (let j = 0; j < k && n < GROUND_DETAIL.flowers; j++) {
      const fx = x + (rnd() - 0.5) * 16;
      const fy = y + (rnd() - 0.5) * 16;
      m.compose(new Vector3(fx, 3 + rnd() * 3, fy), q.identity(), new Vector3(1, 0.55, 1).multiplyScalar(0.8 + rnd() * 0.5));
      flowers.setMatrixAt(n, m);
      flowers.setColorAt(n, col.setHex(c));
      n++;
    }
  }
  flowers.count = n;
  flowers.computeBoundingSphere();
  scene.add(flowers);

  // plantes à grandes feuilles : par petits groupes, plus sombres en forêt
  const plantMat = toon(0xffffff, { side: 'double' });
  const plants = new InstancedMesh(leafPlantGeometry(), plantMat, GROUND_DETAIL.plants);
  const pos = new Vector3();
  const scl = new Vector3();
  n = 0;
  for (let tries = 0; n < GROUND_DETAIL.plants && tries < GROUND_DETAIL.plants * 6; tries++) {
    const x = rnd() * world.width;
    const y = rnd() * world.height;
    const k = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < k && n < GROUND_DETAIL.plants; j++) {
      const px = x + (rnd() - 0.5) * 60;
      const py = y + (rnd() - 0.5) * 60;
      if (!freeGrass(world, px, py)) continue;
      const forest = world.forestness(px, py) > 0;
      const sc = 0.7 + rnd() * 0.9;
      q.setFromAxisAngle(up, rnd() * Math.PI * 2);
      plants.setMatrixAt(n, m.compose(pos.set(px, 0, py), q, scl.set(sc, sc * (0.8 + rnd() * 0.5), sc)));
      col.setHSL(forest ? 0.4 + rnd() * 0.03 : 0.35 + rnd() * 0.04, 0.62, forest ? 0.22 + rnd() * 0.05 : 0.29 + rnd() * 0.07);
      plants.setColorAt(n, col);
      n++;
    }
  }
  plants.count = n;
  plants.castShadow = true;
  plants.receiveShadow = true;
  plants.computeBoundingSphere();
  scene.add(plants);

  // grandes fleurs sur tige (prairie) : la tige et la corolle partagent la même place
  const stems = new InstancedMesh(stemGeometry(), toon(0x4fae5a, { side: 'double' }), GROUND_DETAIL.tallFlowers);
  const blooms = new InstancedMesh(new SphereGeometry(1, 10, 6), flowerMat, GROUND_DETAIL.tallFlowers);
  const hearts = new InstancedMesh(new SphereGeometry(1, 8, 6), toon(0xffc83a, { emissive: 0x302000 }), GROUND_DETAIL.tallFlowers);
  const corollas = [0xffffff, 0xff8ab8, 0xc49cff, 0xffe05a, 0x8ad4ff];
  n = 0;
  for (let tries = 0; n < GROUND_DETAIL.tallFlowers && tries < GROUND_DETAIL.tallFlowers * 6; tries++) {
    const x = rnd() * world.width;
    const y = rnd() * world.height;
    if (world.forestness(x, y) > 0.3) continue;
    const k = 1 + Math.floor(rnd() * 3);
    const c = corollas[Math.floor(rnd() * corollas.length)];
    for (let j = 0; j < k && n < GROUND_DETAIL.tallFlowers; j++) {
      const fx = x + (rnd() - 0.5) * 34;
      const fy = y + (rnd() - 0.5) * 34;
      if (!freeGrass(world, fx, fy)) continue;
      const h = 13 + rnd() * 11;
      q.setFromAxisAngle(up, rnd() * Math.PI * 2);
      stems.setMatrixAt(n, m.compose(pos.set(fx, 0, fy), q, scl.set(h, h, h)));
      blooms.setMatrixAt(n, m.compose(pos.set(fx, h, fy), q, scl.set(4.6, 1.5, 4.6)));
      blooms.setColorAt(n, col.setHex(c));
      hearts.setMatrixAt(n, m.compose(pos.set(fx, h + 0.9, fy), q, scl.set(1.9, 1.5, 1.9)));
      n++;
    }
  }
  for (const inst of [stems, blooms, hearts]) {
    inst.count = n;
    inst.castShadow = inst !== stems;
    inst.computeBoundingSphere();
    scene.add(inst);
  }
}

