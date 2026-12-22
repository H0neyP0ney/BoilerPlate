import { CENTER } from '../config';
import type { MobSpecies } from './mobs';

/** Groupes de mobs : chacun réapparaît à son point de départ, dans son cercle. */
export interface SpawnGroup {
  species: MobSpecies;
  x: number;
  y: number;
  radius: number;
  count: number;
}

/** Point à `r` du centre de la carte, dans la direction `deg` (0 = est, 90 = sud). */
function at(deg: number, r: number): { x: number; y: number } {
  const a = (deg * Math.PI) / 180;
  return { x: Math.round(CENTER.x + Math.cos(a) * r), y: Math.round(CENTER.y + Math.sin(a) * r) };
}

const group = (species: MobSpecies, deg: number, r: number, radius: number, count: number): SpawnGroup => ({ species, ...at(deg, r), radius, count });

/** Directions des clairières de la forêt (slimes + capitaine) et des meutes de loups, en alternance. */
const FOREST_SLIMES = [20, 92, 164, 236, 308];
const WOLF_PACKS = [56, 128, 200, 272, 344];

export const SPAWNS: SpawnGroup[] = [
  // Prairie (couronne autour du village) : petits slimes (niveaux 1-3, passifs) ; ni sur l'étang, ni sur le champ,
  // ni sur le chemin
  group('meadow', 35, 720, 170, 6),
  group('meadow', 75, 800, 170, 6),
  group('meadow', 125, 820, 170, 6),
  group('meadow', 255, 760, 180, 7),
  group('meadow', 290, 780, 180, 7),
  group('meadow', 325, 760, 170, 6),
  group('meadow', 155, 900, 160, 5),
  // Forêt : slimes (niveaux 4-7, agressifs) et un Capitaine slime par clairière
  ...FOREST_SLIMES.map((d) => group('forest', d, 1320, 200, 6)),
  ...FOREST_SLIMES.map((d) => group('elder', d, 1320, 120, 1)),
  // Forêt : meutes de loups gris (niveaux 5-8)
  ...WOLF_PACKS.map((d) => group('wolf', d, 1300, 170, 4)),
  // Cœur de la forêt, au bout du chemin à l'est : repaire des capitaines
  group('elder', 0, 1480, 130, 3),
];
