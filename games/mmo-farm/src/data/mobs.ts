/**
 * Les mobs (dessinés par le code pour l'instant) : slimes bleus (petit slime de la prairie, slime de la forêt, Capitaine
 * slime un peu plus gros) et loups gris de la forêt (en meute).
 */

export type MobSpecies = 'meadow' | 'forest' | 'elder' | 'wolf';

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
  /** Distance à laquelle un mob AGRESSIF (voir `AGGRESSIVE_SHARE`) repère un joueur. */
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  /** Secondes avant de réapparaître. */
  respawn: number;
  /** Rayon de clic / de corps. */
  /** Hitbox (px, avant `scale`) : clic, zones des sorts, écartement entre mobs. */
  radius: number;
  /** Modèle et animation : slime qui sautille (défaut) ou loup qui trotte. */
  body?: 'slime' | 'wolf';
  /** Part d'agressifs propre à l'espèce (défaut : `AGGRESSIVE_SHARE`). */
  aggressiveShare?: number;
}

export const MOBS: Record<MobSpecies, MobDef> = {
  meadow: {
    id: 'meadow',
    name: 'Small Slime',
    texture: 'bat_meadow',
    scale: 0.8,
    levels: [1, 3],
    hp: 100,
    hpPerLevel: 0,
    dmg: 5,
    dmgPerLevel: 2,
    xp: 10,
    xpPerLevel: 5,
    speed: 45,
    chaseSpeed: 150,
    aggroRange: 215,
    attackRange: 46,
    attackCooldown: 1.5,
    respawn: 10,
    radius: 9.5,
  },
  forest: {
    id: 'forest',
    name: 'Blue Slime',
    texture: 'bat_forest',
    scale: 0.95,
    levels: [4, 7],
    hp: 100,
    hpPerLevel: 0,
    dmg: 4,
    dmgPerLevel: 1.5,
    xp: 12,
    xpPerLevel: 5,
    speed: 48,
    chaseSpeed: 155,
    aggroRange: 215,
    attackRange: 47,
    attackCooldown: 1.45,
    respawn: 10,
    radius: 10,
  },
  elder: {
    id: 'elder',
    name: 'Captain Slime',
    texture: 'bat_elder',
    scale: 1.15,
    levels: [9, 10],
    hp: 130,
    hpPerLevel: 0,
    dmg: 3,
    dmgPerLevel: 1.5,
    xp: 20,
    xpPerLevel: 6,
    speed: 45,
    chaseSpeed: 155,
    aggroRange: 230,
    attackRange: 49,
    attackCooldown: 1.5,
    respawn: 15,
    radius: 10.5,
  },
  wolf: {
    id: 'wolf',
    name: 'Gray Wolf',
    texture: 'wolf',
    body: 'wolf',
    scale: 1,
    levels: [5, 8],
    hp: 140,
    hpPerLevel: 0,
    dmg: 5,
    dmgPerLevel: 1.5,
    xp: 16,
    xpPerLevel: 5,
    speed: 60,
    chaseSpeed: 190,
    aggroRange: 260,
    attackRange: 50,
    attackCooldown: 1.2,
    respawn: 14,
    radius: 13,
    // une meute sur deux attaque d'elle-même
    aggressiveShare: 0.5,
  },
};

/**
 * Part de mobs agressifs dans chaque espèce (nom rouge : ils attaquent d'eux-mêmes un joueur à `aggroRange`) ; les
 * autres sont passifs (nom blanc). Fixé à la création, dans l'ordre des groupes : identique chez tous les joueurs.
 */
export const AGGRESSIVE_SHARE = 0.2;

export function mobMaxHp(def: MobDef, level: number): number {
  return Math.round(def.hp + def.hpPerLevel * (level - 1));
}

export function mobDamage(def: MobDef, level: number): number {
  return Math.round(def.dmg + def.dmgPerLevel * (level - 1));
}

export function mobXp(def: MobDef, level: number): number {
  return Math.round(def.xp + def.xpPerLevel * (level - 1));
}
