import { type BufferGeometry, CylinderGeometry, Group, Mesh, type Scene, SphereGeometry, TorusGeometry } from 'three';
import { toon } from './toon';

/**
 * Lointains (PROVISOIRE, formes simples) : collines rondes, pitons et grandes arches de roche coiffées d'herbe,
 * posés en couronne autour de la carte. Le brouillard les bleuit avec la distance (perspective atmosphérique).
 * Pas d'ombres portées, pas de collisions : c'est un décor de fond.
 */
export const BACKDROP = {
  /** Distance au centre de la carte : de `near` à `far`. */
  near: 1700,
  far: 4300,
  hills: 26,
  spires: 9,
  arches: 4,
  rock: 0x6f9fb0,
  rockDark: 0x578aa0,
  grass: 0x4fb060,
  grassLight: 0x66c468,
};

export function buildBackdrop(scene: Scene, cx: number, cz: number, halfW: number, halfH: number): void {
  const g = new Group();
  const rock = toon(BACKDROP.rock);
  const rockDark = toon(BACKDROP.rockDark);
  const grass = toon(BACKDROP.grass);
  const grassLight = toon(BACKDROP.grassLight);
  let st = 99;
  const rnd = (): number => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const put = (geo: BufferGeometry, m: typeof rock, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, parent: Group = g): Mesh => {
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
  /** Point de la couronne : l'ellipse de la carte agrandie de `d`. */
  const ring = (a: number, d: number): [number, number] => [cx + Math.cos(a) * (halfW + d), cz + Math.sin(a) * (halfH + d)];

  // collines rondes, deux tons de vert
  for (let i = 0; i < BACKDROP.hills; i++) {
    const a = (i / BACKDROP.hills) * Math.PI * 2 + rnd() * 0.2;
    const [x, z] = ring(a, BACKDROP.near - 900 + rnd() * 1500);
    const r = 420 + rnd() * 520;
    put(sphere, i % 2 ? grass : grassLight, x, -r * 0.12, z, r, r * (0.28 + rnd() * 0.3), r * (0.8 + rnd() * 0.4), rnd() * 3);
  }
  // pitons de roche coiffés d'herbe
  for (let i = 0; i < BACKDROP.spires; i++) {
    const a = (i / BACKDROP.spires) * Math.PI * 2 + 0.4 + rnd() * 0.3;
    const [x, z] = ring(a, BACKDROP.near + rnd() * (BACKDROP.far - BACKDROP.near) * 0.6);
    const r = 150 + rnd() * 170;
    const h = 500 + rnd() * 800;
    put(column, i % 2 ? rock : rockDark, x, h / 2, z, r, h, r * (0.8 + rnd() * 0.4), rnd() * 3);
    put(capGeo, grass, x, h - 4, z, r * 0.86, r * 0.36, r * 0.86);
  }
  // grandes arches : un demi-anneau de roche, une dalle d'herbe dessus
  for (let i = 0; i < BACKDROP.arches; i++) {
    const a = (i / BACKDROP.arches) * Math.PI * 2 + 0.9;
    const [x, z] = ring(a, BACKDROP.near + 500 + rnd() * 900);
    const r = 620 + rnd() * 380;
    const arch = new Group();
    arch.position.set(x, -r * 0.08, z);
    // face tournée vers la carte, un peu de biais
    arch.rotation.y = Math.atan2(cx - x, cz - z) + (rnd() - 0.5) * 0.7;
    put(archGeo, rock, 0, 0, 0, r, r * 0.92, r * 1.5, 0, arch);
    put(sphere, grass, 0, r * 1.06, 0, r * 0.95, r * 0.13, r * 0.36, 0, arch);
    put(sphere, grassLight, r * 0.3, r * 1.1, 0, r * 0.5, r * 0.1, r * 0.3, 0, arch);
    g.add(arch);
  }
  g.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  scene.add(g);
}
