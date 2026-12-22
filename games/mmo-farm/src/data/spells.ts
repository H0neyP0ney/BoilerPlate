/**
 * Sorts de toutes les classes. La barre d'action d'une classe (`data/classes.ts`) : attaque de base puis ses sorts ;
 * touches réglables par case (`game/bindings.ts` : attack, spell1…spell6).
 */

export type SpellId = 'attack' | 'blink' | 'nova' | 'frost' | 'mind' | 'barrier' | 'root' | 'slash' | 'dash' | 'whirl' | 'potion' | 'laser';

/** `cursor` : lancé sous la souris, `self` : autour du joueur, `target` : sur la cible sélectionnée. */
export type SpellAim = 'cursor' | 'self' | 'target';

export interface SpellDef {
  id: SpellId;
  /** Attaque de base (auto-attaque de la cible, sans mana ni recharge). */
  auto?: boolean;
  /** Objet activable (case d'objet de la barre, après les sorts) : se lance comme un sort, sans pose ni arrêt. */
  item?: boolean;
  /** Soin rendu au lanceur (PV). */
  heal?: number;
  name: string;
  desc: string;
  icon: string;
  aim: SpellAim;
  mana: number;
  cooldown: number;
  /** Distance max de lancement depuis le joueur. */
  range: number;
  /** Rayon de la zone d'effet. */
  radius: number;
  /** Dégâts = puissance magique × dmgMul. */
  dmgMul: number;
  /** Zone persistante : durée (s) et ralentissement (0,6 = −60 % de vitesse). */
  duration: number;
  slow: number;
  /** Chance (0-1) d'étourdir chaque mob touché, et durée de l'étourdissement (s). */
  stunChance: number;
  stunTime: number;
}

const base = { range: 0, radius: 0, dmgMul: 0, duration: 0, slow: 0, stunChance: 0, stunTime: 0 };

/** Cases d'objets de la barre d'action (communes à toutes les classes), touches `item1`… de `game/bindings.ts`. */
export const ITEM_BAR: SpellId[] = ['potion'];

export const SPELLS: Record<SpellId, SpellDef> = {
  potion: {
    ...base,
    id: 'potion',
    item: true,
    name: 'Health Potion',
    desc: 'Drink to restore 30 HP.\nMonsters sometimes drop potions: your fox brings them back.',
    icon: 'icon_potion',
    aim: 'self',
    mana: 0,
    cooldown: 1.5,
    heal: 30,
  },
  attack: {
    ...base,
    id: 'attack',
    auto: true,
    name: 'Magic Bolt',
    desc: 'Ranged auto-attack on your target.\nClick your target again to attack.',
    icon: 'icon_attack',
    aim: 'target',
    mana: 0,
    cooldown: 0,
    range: 330,
    // 3× les sorts de zone (Arcane Nova ×1)
    dmgMul: 3,
  },
  blink: {
    ...base,
    id: 'blink',
    name: 'Blink',
    desc: 'Teleport toward the cursor.\n+30% move speed for 3 s afterwards.',
    icon: 'icon_blink',
    aim: 'cursor',
    mana: 12,
    cooldown: 3,
    range: 280,
  },
  nova: {
    ...base,
    id: 'nova',
    name: 'Arcane Nova',
    desc: 'Gathers energy for a moment, then blasts every nearby monster.\n15% chance to stun each one for 2 s.',
    icon: 'icon_nova',
    aim: 'self',
    mana: 18,
    cooldown: 1,
    radius: 150,
    // sort de zone de référence : le Magic Bolt fait 3× plus ; plus fort que Mind Assault
    dmgMul: 1,
    stunChance: 0.15,
    stunTime: 2,
  },
  frost: {
    ...base,
    id: 'frost',
    name: 'Arcane Vortex',
    desc: 'Vortex of violet magic under the cursor: slows monsters and deals light damage.',
    icon: 'icon_frost',
    aim: 'cursor',
    mana: 25,
    cooldown: 5,
    range: 420,
    radius: 120,
    dmgMul: 0.3,
    duration: 6,
    slow: 0.6,
  },
  barrier: {
    ...base,
    id: 'barrier',
    name: 'Psychic Barrier',
    desc: 'Raises a round psychic barrier where you stand for 6 s.\nMonsters that touch it are knocked back and take damage.',
    icon: 'icon_barrier',
    aim: 'self',
    mana: 22,
    cooldown: 3,
    radius: 47,
    dmgMul: 0.9,
    duration: 6,
  },
  root: {
    ...base,
    id: 'root',
    name: 'Arcane Bind',
    desc: 'Binds your target in violet chains: it cannot move for 3 s (it can still hit you if you stay in reach).',
    icon: 'icon_root',
    aim: 'target',
    mana: 16,
    cooldown: 8,
    range: 330,
    dmgMul: 0.4,
    duration: 3,
  },
  mind: {
    ...base,
    id: 'mind',
    name: 'Mind Assault',
    desc: 'Instant ranged spell, no projectile: a violet psychic wave hits your target and the monsters around it (they come after you).',
    icon: 'icon_mind',
    aim: 'target',
    mana: 28,
    cooldown: 0.5,
    range: 380,
    radius: 85,
    dmgMul: 0.8,
  },
  laser: {
    ...base,
    id: 'laser',
    name: 'Arcane Laser',
    desc: 'Hold the key to charge, release to fire a huge beam toward the cursor that pushes you back.\nThe longer the charge (up to 1 s), the farther it reaches. Pierces every monster in its path.',
    icon: 'icon_laser',
    aim: 'cursor',
    mana: 35,
    cooldown: 3,
    // portée = longueur du rayon ; rayon = demi-largeur du rayon (zone touchée)
    range: 720,
    radius: 30,
    dmgMul: 2.4,
  },
  // ---- Blade
  slash: {
    ...base,
    id: 'slash',
    auto: true,
    name: 'Twin Blades',
    desc: 'Melee auto-attack on your target, one sword after the other.\nClick your target again to attack.',
    icon: 'icon_slash',
    aim: 'target',
    mana: 0,
    cooldown: 0,
    range: 62,
    dmgMul: 0.62,
  },
  dash: {
    ...base,
    id: 'dash',
    name: 'Shadow Step',
    desc: 'Dash behind your target and strike it from the back.',
    icon: 'icon_dash',
    aim: 'target',
    mana: 15,
    cooldown: 6,
    range: 420,
    dmgMul: 1.6,
  },
  whirl: {
    ...base,
    id: 'whirl',
    name: 'Whirlwind',
    desc: 'Spin on yourself for 3 s, hitting every monster around you. You can still move (slower).',
    icon: 'icon_whirl',
    aim: 'self',
    mana: 30,
    cooldown: 10,
    radius: 115,
    duration: 3,
    dmgMul: 0.5,
  },
};

/** Tornade : intervalle entre deux coups (s) et vitesse de déplacement pendant la rotation. */
export const WHIRL = { tick: 0.3, speedMul: 0.75 } as const;
/** Pas de l'ombre : durée de la ruée (s) et distance derrière la cible (en plus de son rayon). */
/** Élan après un Blink : durée (s), vitesse de déplacement × `speedMul`, traits de vitesse émis par seconde. */
/** Arcane Nova : temps de préparation avant l'explosion (s), puis temps de retour à la pose normale (s). */
/**
 * Laser arcanique, sort à charge : garder la touche (perso immobile, il tourne vers le curseur) ; il part tout seul à
 * pleine charge au bout de `charge` s, ou dès qu'on lâche la touche. La portée grandit avec la charge : `minRange` (part
 * de la portée du sort) au tout début, la portée entière à pleine charge ; le recul du lanceur suit la même part.
 * Durée d'affichage du rayon (s), recul donné aux mobs touchés dans le sens du tir et au lanceur vers l'arrière
 * (`recoil`, unités/s à pleine charge, freiné comme un recul de mob : ~recoil / 7 unités).
 */
export const LASER = { charge: 1, minRange: 0.2, beam: 0.5, knock: 260, recoil: 600 } as const;

/** Portée du laser pour une charge `k` (0 à 1). */
export function laserRange(k: number): number {
  const f = LASER.minRange + (1 - LASER.minRange) * Math.min(1, Math.max(0, k));
  return SPELLS.laser.range * f;
}
export const NOVA_CAST = { windup: 0.32, recover: 0.4 } as const;
/**
 * Barrière psychique : un mob qui touche le dôme est repoussé (`knock` : vitesse de recul, unités/s) et blessé ; un
 * même mob ne peut être touché qu'une fois toutes les `rehit` s ; `height` : hauteur du dôme en part de son rayon.
 */
export const BARRIER = { knock: 520, rehit: 0.6, height: 1.35 } as const;
export const BLINK_HASTE = { time: 3, speedMul: 1.3, sparkles: 32 } as const;
export const DASH = { time: 0.16, behind: 26 } as const;
