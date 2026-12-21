/**
 * Sorts de toutes les classes. La barre d'action d'une classe (`data/classes.ts`) : attaque de base puis ses sorts ;
 * touches réglables par case (`game/bindings.ts` : attack, spell1…spell6).
 */

export type SpellId = 'attack' | 'blink' | 'nova' | 'frost' | 'mind' | 'barrier' | 'root' | 'slash' | 'dash' | 'whirl';

/** `cursor` : lancé sous la souris, `self` : autour du joueur, `target` : sur la cible sélectionnée. */
export type SpellAim = 'cursor' | 'self' | 'target';

export interface SpellDef {
  id: SpellId;
  /** Attaque de base (auto-attaque de la cible, sans mana ni recharge). */
  auto?: boolean;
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

export const SPELLS: Record<SpellId, SpellDef> = {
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
    dmgMul: 1,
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
    dmgMul: 1.6,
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
    cooldown: 10,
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
export const NOVA_CAST = { windup: 0.32, recover: 0.4 } as const;
/**
 * Barrière psychique : un mob qui touche le dôme est repoussé (`knock` : vitesse de recul, unités/s) et blessé ; un
 * même mob ne peut être touché qu'une fois toutes les `rehit` s ; `height` : hauteur du dôme en part de son rayon.
 */
export const BARRIER = { knock: 520, rehit: 0.6, height: 1.35 } as const;
export const BLINK_HASTE = { time: 3, speedMul: 1.3, sparkles: 32 } as const;
export const DASH = { time: 0.16, behind: 26 } as const;
