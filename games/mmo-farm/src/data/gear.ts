/**
 * Équipement : 9 emplacements, 8 catégories d'objets, 4 objets par catégorie (un par rareté).
 * Les objets tombent des mobs (`LOOT.gearChance`, rareté tirée par `RARITY.weight`) et se portent dans la fenêtre
 * « Equipment » (touche I, au-dessus de l'inventaire). Stats : base de la catégorie × multiplicateur de la rareté.
 */

export type GearSlot = 'helmet' | 'armor' | 'gloves' | 'belt' | 'boots' | 'ring1' | 'ring2' | 'weapon' | 'offhand';
export type GearKind = 'helmet' | 'armor' | 'gloves' | 'belt' | 'boots' | 'ring' | 'weapon' | 'offhand';
export type Rarity = 'normal' | 'rare' | 'epic' | 'legendary';

/** Cases du sac (inventaire) : une pile de potions = une case, un objet d'équipement = une case. */
export const BAG_SLOTS = 20;

/** Ordre des emplacements (sauvegarde, calcul des stats). */
export const GEAR_SLOTS: GearSlot[] = ['helmet', 'armor', 'gloves', 'belt', 'boots', 'ring1', 'ring2', 'weapon', 'offhand'];

export const SLOT_NAMES: Record<GearSlot, string> = {
  helmet: 'Helmet',
  armor: 'Armor',
  gloves: 'Gloves',
  belt: 'Belt',
  boots: 'Boots',
  ring1: 'Ring',
  ring2: 'Ring',
  weapon: 'Weapon (right hand)',
  offhand: 'Spellbook (left hand)',
};

export const KIND_NAMES: Record<GearKind, string> = {
  helmet: 'Helmet',
  armor: 'Armor',
  gloves: 'Gloves',
  belt: 'Belt',
  boots: 'Boots',
  ring: 'Ring',
  weapon: 'Weapon',
  offhand: 'Spellbook',
};

/** Emplacements où une catégorie peut aller (bagues : deux emplacements). */
export const KIND_SLOTS: Record<GearKind, GearSlot[]> = {
  helmet: ['helmet'],
  armor: ['armor'],
  gloves: ['gloves'],
  belt: ['belt'],
  boots: ['boots'],
  ring: ['ring1', 'ring2'],
  weapon: ['weapon'],
  offhand: ['offhand'],
};

/** Rareté : nom, couleur (nom, contour de la case, colonne de lumière au sol), chance relative de drop, × stats. */
export const RARITY: Record<Rarity, { name: string; color: string; hex: number; weight: number; mul: number }> = {
  normal: { name: 'Normal', color: '#e6ebf5', hex: 0xe6ebf5, weight: 70, mul: 1 },
  rare: { name: 'Rare', color: '#ffe14a', hex: 0xffe14a, weight: 22, mul: 1.7 },
  epic: { name: 'Epic', color: '#c47bff', hex: 0xb45cff, weight: 6.5, mul: 2.6 },
  legendary: { name: 'Legendary', color: '#ffa928', hex: 0xffa928, weight: 1.5, mul: 3.8 },
};
export const RARITIES: Rarity[] = ['normal', 'rare', 'epic', 'legendary'];

/**
 * Stats : PV max, mana max, puissance (`atk`, base des dégâts), défense (réduit les dégâts subis :
 * def / (def + `DEF_K`)), vitesse de déplacement (%).
 */
export interface GearStats {
  hp?: number;
  mp?: number;
  atk?: number;
  def?: number;
  speed?: number;
}
export const STAT_NAMES: Record<keyof GearStats, string> = { hp: 'HP', mp: 'Mana', atk: 'Power', def: 'Defense', speed: 'Move speed' };
/** Défense : réduction des dégâts = def / (def + DEF_K) (50 de défense = −50 %). */
export const DEF_K = 50;

/** Stats d'un objet normal de chaque catégorie (× `RARITY.mul`, arrondi). */
const BASE: Record<GearKind, GearStats> = {
  helmet: { hp: 10, mp: 6, def: 2 },
  armor: { hp: 24, def: 5 },
  gloves: { atk: 2, def: 1 },
  belt: { hp: 12, mp: 8 },
  boots: { def: 1, speed: 4 },
  ring: { atk: 2, mp: 10 },
  weapon: { atk: 6 },
  offhand: { atk: 3, mp: 15 },
};

/** Dessin de l'icône (`art/gearIcons.ts`) : forme, couleur principale et couleur d'accent (gemme, garnitures). */
export type GearLook = GearKind | 'wand' | 'staff';

export interface GearDef {
  id: string;
  name: string;
  kind: GearKind;
  rarity: Rarity;
  look: GearLook;
  colors: [main: string, accent: string];
  stats: GearStats;
  /** Petite phrase d'ambiance (bulle d'info). */
  flavor: string;
}

const RAW: [id: string, name: string, kind: GearKind, rarity: Rarity, look: GearLook, main: string, accent: string, flavor: string][] = [
  ['cap_leather', 'Leather Cap', 'helmet', 'normal', 'helmet', '#a8733f', '#d9b27a', 'Smells of rain and old leather.'],
  ['hood_owl', 'Owl Hood', 'helmet', 'rare', 'helmet', '#5d6fb8', '#ffe14a', 'Sees a little further in the dark.'],
  ['circlet_star', 'Starweaver Circlet', 'helmet', 'epic', 'helmet', '#7a3fc8', '#e6c2ff', 'Threads of starlight hum around your brow.'],
  ['crown_archmage', 'Crown of the Archmage', 'helmet', 'legendary', 'helmet', '#f2b632', '#ff5a7a', 'Worn by the first master of the Tower.'],
  ['robe_apprentice', 'Apprentice Robe', 'armor', 'normal', 'armor', '#6f8fbf', '#e6ebf5', 'Patched twice, still comfy.'],
  ['robe_silkwind', 'Silkwind Robe', 'armor', 'rare', 'armor', '#3fa7a0', '#ffe14a', 'It flutters even without wind.'],
  ['vest_astral', 'Astral Vestment', 'armor', 'epic', 'armor', '#4a2a8f', '#c47bff', 'Embroidered with a map of the night sky.'],
  ['mantle_eternity', 'Mantle of Eternity', 'armor', 'legendary', 'armor', '#b8202f', '#ffc94a', 'Time slows for whoever wears it.'],
  ['gloves_cloth', 'Cloth Gloves', 'gloves', 'normal', 'gloves', '#c9b28f', '#8a6a4a', 'Keeps the chalk off your fingers.'],
  ['gloves_runed', 'Runed Gloves', 'gloves', 'rare', 'gloves', '#3f6fc8', '#ffe14a', 'The runes glow when you cast.'],
  ['gauntlets_ember', 'Embergrip Gauntlets', 'gloves', 'epic', 'gloves', '#8f2a8f', '#ff8a3a', 'Warm to the touch, always.'],
  ['hands_tempest', 'Hands of the Tempest', 'gloves', 'legendary', 'gloves', '#2a4a9f', '#ffd34f', 'Lightning dances between the fingers.'],
  ['belt_rope', 'Rope Belt', 'belt', 'normal', 'belt', '#b89a62', '#7a5a2a', 'Holds up your robe. Mostly.'],
  ['sash_studded', 'Studded Sash', 'belt', 'rare', 'belt', '#7a3f2a', '#ffe14a', 'Little brass studs, very fashionable.'],
  ['girdle_moon', 'Moonstone Girdle', 'belt', 'epic', 'belt', '#3a3f7a', '#bfe6ff', 'A pale stone that drinks the moonlight.'],
  ['belt_ancients', 'Belt of the Ancients', 'belt', 'legendary', 'belt', '#5a2a1a', '#ffc94a', 'Forged before the first kingdom.'],
  ['sandals_worn', 'Worn Sandals', 'boots', 'normal', 'boots', '#a8733f', '#d9b27a', 'They have walked a long way.'],
  ['boots_traveler', "Traveler's Boots", 'boots', 'rare', 'boots', '#6a4a2a', '#ffe14a', 'Made for the road between towns.'],
  ['boots_windstep', 'Windstep Boots', 'boots', 'epic', 'boots', '#2f8fa8', '#c47bff', 'Your feet barely touch the ground.'],
  ['boots_comet', 'Boots of the Comet', 'boots', 'legendary', 'boots', '#1f2a6a', '#ffa928', 'Leave a trail of sparks behind you.'],
  ['ring_copper', 'Copper Band', 'ring', 'normal', 'ring', '#d08a4a', '#9fd8c8', 'Turns your finger a little green.'],
  ['ring_sapphire', 'Sapphire Ring', 'ring', 'rare', 'ring', '#e6ebf5', '#3a7fff', 'A deep blue stone, cold as a lake.'],
  ['ring_arcana', 'Ring of Arcana', 'ring', 'epic', 'ring', '#c8c8e0', '#b45cff', 'Whispers forgotten formulas.'],
  ['ring_void', 'Eye of the Void', 'ring', 'legendary', 'ring', '#f2b632', '#2a0a3a', 'Something inside looks back at you.'],
  ['wand_oak', 'Oak Wand', 'weapon', 'normal', 'wand', '#a8733f', '#9fd8ff', 'A first wand, carved by hand.'],
  ['staff_crystal', 'Crystal Staff', 'weapon', 'rare', 'staff', '#7a5a3a', '#7fe8ff', 'The crystal sings when mana flows.'],
  ['wand_starfall', 'Starfall Wand', 'weapon', 'epic', 'wand', '#3a2a6a', '#ffe14a', 'Each spark is a tiny falling star.'],
  ['staff_phoenix', 'Staff of the Phoenix', 'weapon', 'legendary', 'staff', '#b8202f', '#ffa928', 'Reborn from its own ashes, again and again.'],
  ['primer_worn', 'Worn Primer', 'offhand', 'normal', 'offhand', '#8a5a3a', '#e6d2a8', 'Half the pages are doodles.'],
  ['tome_sparks', 'Tome of Sparks', 'offhand', 'rare', 'offhand', '#2a5aa8', '#ffe14a', 'Crackles faintly when opened.'],
  ['grimoire_stars', 'Grimoire of Stars', 'offhand', 'epic', 'offhand', '#3a1a6a', '#c47bff', 'Its pages are darker than night.'],
  ['codex_infinitum', 'Codex Infinitum', 'offhand', 'legendary', 'offhand', '#6a1a1a', '#ffc94a', 'It never ends. Nobody has reached the last page.'],
];

function scaled(kind: GearKind, rarity: Rarity, look: GearLook): GearStats {
  const m = RARITY[rarity].mul;
  const out: GearStats = {};
  const base = { ...BASE[kind] };
  // bâton : plus de puissance ; baguette : un peu de mana en plus
  if (look === 'staff') base.atk = (base.atk ?? 0) + 2;
  if (look === 'wand') base.mp = (base.mp ?? 0) + 8;
  for (const k of Object.keys(base) as (keyof GearStats)[]) out[k] = Math.round(base[k]! * m);
  return out;
}

export const GEAR: Record<string, GearDef> = Object.fromEntries(
  RAW.map(([id, name, kind, rarity, look, main, accent, flavor]) => [id, { id, name, kind, rarity, look, colors: [main, accent], stats: scaled(kind, rarity, look), flavor }]),
);
export const GEAR_IDS = RAW.map((r) => r[0]);

/** Un objet au hasard, rareté tirée selon `RARITY.weight`. */
export function rollGear(): GearDef {
  const total = RARITIES.reduce((s, r) => s + RARITY[r].weight, 0);
  let x = Math.random() * total;
  let rarity: Rarity = 'normal';
  for (const r of RARITIES) {
    x -= RARITY[r].weight;
    if (x <= 0) {
      rarity = r;
      break;
    }
  }
  const pool = GEAR_IDS.map((id) => GEAR[id]).filter((g) => g.rarity === rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Somme des stats des objets portés. */
export function gearTotals(equip: Partial<Record<GearSlot, string>>): Required<GearStats> {
  const t = { hp: 0, mp: 0, atk: 0, def: 0, speed: 0 };
  for (const s of GEAR_SLOTS) {
    const g = equip[s] ? GEAR[equip[s]!] : undefined;
    if (!g) continue;
    for (const k of Object.keys(g.stats) as (keyof GearStats)[]) t[k] += g.stats[k]!;
  }
  return t;
}

/** Lignes de stats d'un objet (« +12 HP »…). */
export function statLines(stats: GearStats): string[] {
  return (Object.keys(STAT_NAMES) as (keyof GearStats)[]).filter((k) => stats[k]).map((k) => `+${stats[k]}${k === 'speed' ? '%' : ''} ${STAT_NAMES[k]}`);
}
