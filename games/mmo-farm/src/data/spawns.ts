import type { MobSpecies } from './mobs';

/** Groupes de mobs : chacun réapparaît à son point de départ, dans son cercle. */
export interface SpawnGroup {
  species: MobSpecies;
  x: number;
  y: number;
  radius: number;
  count: number;
}

export const SPAWNS: SpawnGroup[] = [
  // Prairie : Petits Ébats (niveaux 1-3, passifs)
  { species: 'meadow', x: 820, y: 1180, radius: 170, count: 6 },
  { species: 'meadow', x: 900, y: 1850, radius: 180, count: 6 },
  { species: 'meadow', x: 1300, y: 860, radius: 190, count: 7 },
  { species: 'meadow', x: 1320, y: 2120, radius: 190, count: 7 },
  { species: 'meadow', x: 1560, y: 1600, radius: 160, count: 6 },
  { species: 'meadow', x: 700, y: 2400, radius: 170, count: 5 },
  { species: 'meadow', x: 650, y: 520, radius: 170, count: 5 },
  // Forêt : Ébats (niveaux 4-7, agressifs)
  { species: 'forest', x: 2150, y: 820, radius: 200, count: 6 },
  { species: 'forest', x: 2300, y: 1700, radius: 190, count: 6 },
  { species: 'forest', x: 2200, y: 2350, radius: 200, count: 6 },
  { species: 'forest', x: 2800, y: 1050, radius: 210, count: 7 },
  { species: 'forest', x: 2850, y: 2100, radius: 210, count: 7 },
  // Un Capitaine Ébat par groupe de la forêt
  { species: 'elder', x: 2150, y: 820, radius: 120, count: 1 },
  { species: 'elder', x: 2300, y: 1700, radius: 120, count: 1 },
  { species: 'elder', x: 2200, y: 2350, radius: 120, count: 1 },
  { species: 'elder', x: 2800, y: 1050, radius: 120, count: 1 },
  { species: 'elder', x: 2850, y: 2100, radius: 120, count: 1 },
  // Cœur de la forêt : repaire des capitaines
  { species: 'elder', x: 3200, y: 1520, radius: 140, count: 3 },
];
