/**
 * Buffs et debuffs affichés sous le portrait du joueur (`Hud`, liste fournie par `Game.activeBuffs`).
 * Pour en ajouter un : une entrée ici, puis le pousser dans `Game.activeBuffs` avec son temps restant.
 */

export type BuffId = 'haste' | 'whirl';

export interface BuffDef {
  name: string;
  desc: string;
  /** Icône (clé de `ICONS`). */
  icon: string;
  /** Effet négatif : cadre rouge au lieu de doré. */
  debuff?: boolean;
}

export const BUFFS: Record<BuffId, BuffDef> = {
  haste: { name: 'Blink Rush', desc: '+30% move speed.', icon: 'icon_blink' },
  whirl: { name: 'Whirlwind', desc: 'Spinning: hits every monster around you. Move speed -25%.', icon: 'icon_whirl' },
};

/** Un effet actif : temps restant et durée totale (s). */
export interface ActiveBuff {
  id: BuffId;
  left: number;
  total: number;
}
