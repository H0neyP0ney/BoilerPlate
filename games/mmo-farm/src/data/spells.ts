/** Barre d'action : attaque de base + 4 sorts. Les touches sont des CARACTÈRES (clavier AZERTY : A, F, X, R). */

export type SpellId = 'attack' | 'blink' | 'nova' | 'frost' | 'mind';

/** `cursor` : lancé sous la souris, `self` : autour du joueur, `target` : sur la cible sélectionnée. */
export type SpellAim = 'cursor' | 'self' | 'target';

export interface SpellDef {
  id: SpellId;
  /** Touche (`event.key` en minuscules). */
  key: string;
  keyLabel: string;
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
    key: ' ',
    keyLabel: 'Espace',
    name: 'Trait magique',
    desc: 'Attaque automatique de la cible à distance.\nClic droit sur un mob : cibler et attaquer.',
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
    key: 'a',
    keyLabel: 'A',
    name: 'Téléportation',
    desc: 'Se téléporte vers le curseur.',
    icon: 'icon_blink',
    aim: 'cursor',
    mana: 12,
    cooldown: 3,
    range: 280,
  },
  nova: {
    ...base,
    id: 'nova',
    key: 'f',
    keyLabel: 'F',
    name: 'Nova arcanique',
    desc: 'Explosion autour de soi : touche tous les mobs proches.\n15 % de chance d\'étourdir chacun 1 s.',
    icon: 'icon_nova',
    aim: 'self',
    mana: 18,
    cooldown: 0,
    radius: 150,
    dmgMul: 1.6,
    stunChance: 0.15,
    stunTime: 1,
  },
  frost: {
    ...base,
    id: 'frost',
    key: 'x',
    keyLabel: 'X',
    name: 'Sol givré',
    desc: 'Zone de givre sous le curseur : ralentit les mobs et les blesse un peu.',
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
  mind: {
    ...base,
    id: 'mind',
    key: 'r',
    keyLabel: 'R',
    name: 'Assaut mental',
    desc: 'Sort à distance, sans projectile : une onde psychique violette frappe la cible et les mobs collés à elle (qui viennent sur toi).',
    icon: 'icon_mind',
    aim: 'target',
    mana: 28,
    cooldown: 0.5,
    range: 380,
    radius: 85,
    dmgMul: 2.4,
  },
};

/** Ordre des cases de la barre d'action. */
export const ACTION_BAR: SpellId[] = ['attack', 'blink', 'nova', 'frost', 'mind'];
