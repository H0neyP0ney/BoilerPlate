import { type BufferGeometry, Color, CylinderGeometry, Group, type Material, Mesh, type Scene, SphereGeometry, TorusGeometry } from 'three';
import { SEA } from '../config';
import { SKY } from './sky';
import { toon } from './toon';

/**
 * Îles lointaines (PROVISOIRE, formes simples) : grandes îles posées sur l'océan loin de la carte, chacune faite de
 * collines rondes sur une plage, parfois un piton de roche ou une grande arche ; quelques îlots entre elles. Le
 * brouillard les bleuit et les efface avec la distance (perspective atmosphérique), l'océan reste visible entre le
 * rivage de la carte et elles. Pas d'ombres portées, pas de collisions : c'est un décor de fond.
 */
export const BACKDROP = {
  /** Distance des grandes îles au centre de la carte : de `near` à `far` (le rivage est vers 1700). */
  near: 4700,
  far: 6300,
  /** Îlots, plus proches : de `isletNear` à `isletFar`. */
  isletNear: 3700,
  isletFar: 4300,
  /** Part de la couleur de l'horizon mêlée aux couleurs (brume en plus du brouillard de la scène). */
  haze: 0.55,
  islands: 7,
  islets: 6,
  rock: 0x6f9fb0,
  rockDark: 0x578aa0,
  grass: 0x4fb060,
  grassLight: 0x66c468,
  sand: 0xead39a,
};

export function buildBackdrop(scene: Scene, cx: number, cz: number): void {
  const g = new Group();
  const horizon = new Color(SKY.horizon);
  const hazy = (c: number): Material => toon(new Color(c).lerp(horizon, BACKDROP.haze).getHex());
  const rock = hazy(BACKDROP.rock);
  const rockDark = hazy(BACKDROP.rockDark);
  const grass = hazy(BACKDROP.grass);
  const grassLight = hazy(BACKDROP.grassLight);
  const sand = hazy(BACKDROP.sand);
  let st = 99;
  const rnd = (): number => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const put = (geo: BufferGeometry, m: Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, parent: Group = g): Mesh => {
    const mesh = new Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = ry;
    parent.add(mesh);
    return mesh;
  };
  const sphere = new SphereGeometry(1, 28, 16);
  const column = new CylinderGeometry(0.72, 1, 1, 14);
  const capGeo = new SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const archGeo = new TorusGeometry(1, 0.2, 10, 28, Math.PI);
  const water = SEA.surface;

  /** Une île : plage plate, 3 à 6 collines qui se chevauchent, parfois un piton ou une arche. */
  const island = (x: number, z: number, size: number, extras: boolean): void => {
    const rot = rnd() * Math.PI;
    const long = 1.2 + rnd() * 0.8;
    // plage : disque très aplati, un peu plus large que les collines
    put(sphere, sand, x, water - 6, z, size * 1.25 * long, 14, size * 1.15, rot);
    const hills = 3 + Math.floor(rnd() * 4);
    for (let i = 0; i < hills; i++) {
      const t = (i / Math.max(1, hills - 1) - 0.5) * long * size * 1.2;
      const hx = x + Math.cos(rot) * t + (rnd() - 0.5) * size * 0.4;
      const hz = z - Math.sin(rot) * t + (rnd() - 0.5) * size * 0.4;
      const r = size * (0.45 + rnd() * 0.45);
      put(sphere, i % 2 ? grass : grassLight, hx, water - r * 0.1, hz, r, r * (0.35 + rnd() * 0.45), r * (0.8 + rnd() * 0.4), rnd() * 3);
    }
    if (!extras) return;
    if (rnd() < 0.6) {
      // piton de roche coiffé d'herbe
      const r = size * (0.16 + rnd() * 0.1);
      const h = size * (1.1 + rnd() * 0.9);
      const px = x + (rnd() - 0.5) * size * 0.8;
      const pz = z + (rnd() - 0.5) * size * 0.8;
      put(column, rnd() < 0.5 ? rock : rockDark, px, water + h / 2, pz, r, h, r * (0.8 + rnd() * 0.4), rnd() * 3);
      put(capGeo, grass, px, water + h - 4, pz, r * 0.86, r * 0.36, r * 0.86);
    } else {
      // grande arche : un demi-anneau de roche, une dalle d'herbe dessus, face tournée vers la carte
      const r = size * (0.55 + rnd() * 0.25);
      const arch = new Group();
      arch.position.set(x, water - r * 0.08, z);
      arch.rotation.y = Math.atan2(cx - x, cz - z) + (rnd() - 0.5) * 0.7;
      put(archGeo, rock, 0, 0, 0, r, r * 0.92, r * 1.5, 0, arch);
      put(sphere, grass, 0, r * 1.06, 0, r * 0.95, r * 0.13, r * 0.36, 0, arch);
      put(sphere, grassLight, r * 0.3, r * 1.1, 0, r * 0.5, r * 0.1, r * 0.3, 0, arch);
      g.add(arch);
    }
  };

  for (let i = 0; i < BACKDROP.islands; i++) {
    const a = (i / BACKDROP.islands) * Math.PI * 2 + rnd() * 0.5;
    const d = BACKDROP.near + rnd() * (BACKDROP.far - BACKDROP.near);
    island(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 650 + rnd() * 450, true);
  }
  // îlots plus proches, entre les grandes îles (jamais collés à la carte)
  for (let i = 0; i < BACKDROP.islets; i++) {
    const a = ((i + 0.5) / BACKDROP.islets) * Math.PI * 2 + rnd() * 0.4;
    const d = BACKDROP.isletNear + rnd() * (BACKDROP.isletFar - BACKDROP.isletNear);
    island(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 200 + rnd() * 160, rnd() < 0.4);
  }
  g.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  scene.add(g);
}
