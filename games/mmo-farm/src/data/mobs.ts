/** Les Ébats (chauves-souris, dessinées par le code pour l'instant) : Petit Ébat (prairie), Ébat (forêt), Capitaine Ébat (un peu plus gros). */

export type MobSpecies = 'meadow' | 'forest' | 'elder';

export interface MobDef {
  id: MobSpecies;
  name: string;
  /** Préfixe des textures (`<texture>_0`, `<texture>_1` : ailes hautes / basses). */
  texture: string;
  scale: number;
  levels: [number, number];
  hp: number;
  hpPerLevel: number;
  dmg: number;
  dmgPerLevel: number;
  xp: number;
  xpPerLevel: number;
  /** Vitesse de flânerie autour du point d'apparition. */
  speed: number;
  chaseSpeed: number;
  /** Attaque le joueur à vue (sinon seulement quand on le frappe). */
  aggressive: boolean;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  /** Secondes avant de réapparaître. */
  respawn: number;
  /** Rayon de clic / de corps. */
  /** Hitbox (px, avant `scale`) : clic, zones des sorts, écartement entre mobs. */
  radius: number;
}

export const MOBS: Record<MobSpecies, MobDef> = {
  meadow: {
    id: 'meadow',
    name: 'Petit Ébat',
    texture: 'bat_meadow',
    scale: 1.1,
    levels: [1, 3],
    hp: 800,
    hpPerLevel: 280,
    dmg: 5,
    dmgPerLevel: 2,
    xp: 10,
    xpPerLevel: 5,
    speed: 45,
    chaseSpeed: 150,
    aggressive: false,
    aggroRange: 0,
    attackRange: 46,
    attackCooldown: 1.5,
    respawn: 10,
    radius: 9.5,
  },
  forest: {
    id: 'forest',
    name: 'Ébat',
    texture: 'bat_forest',
    scale: 1.35,
    levels: [4, 7],
    hp: 1900,
    hpPerLevel: 440,
    dmg: 12,
    dmgPerLevel: 3,
    xp: 30,
    xpPerLevel: 8,
    speed: 55,
    chaseSpeed: 175,
    aggressive: true,
    aggroRange: 170,
    attackRange: 50,
    attackCooldown: 1.4,
    respawn: 12,
    radius: 12,
  },
  elder: {
    id: 'elder',
    name: 'Capitaine Ébat',
    texture: 'bat_elder',
    scale: 1.75,
    levels: [9, 10],
    hp: 12000,
    hpPerLevel: 1200,
    dmg: 28,
    dmgPerLevel: 4,
    xp: 220,
    xpPerLevel: 30,
    speed: 40,
    chaseSpeed: 160,
    aggressive: true,
    aggroRange: 220,
    attackRange: 58,
    attackCooldown: 1.8,
    respawn: 40,
    radius: 14,
  },
};

export function mobMaxHp(def: MobDef, level: number): number {
  return Math.round(def.hp + def.hpPerLevel * (level - 1));
}

export function mobDamage(def: MobDef, level: number): number {
  return Math.round(def.dmg + def.dmgPerLevel * (level - 1));
}

export function mobXp(def: MobDef, level: number): number {
  return Math.round(def.xp + def.xpPerLevel * (level - 1));
}
