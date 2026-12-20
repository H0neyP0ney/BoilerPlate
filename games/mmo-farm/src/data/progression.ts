/** Courbe d'XP et stats du joueur par niveau. */

export const MAX_LEVEL = 30;

export function xpToNext(level: number): number {
  return Math.round(30 * Math.pow(level, 1.6));
}

export interface PlayerStats {
  maxHp: number;
  maxMp: number;
  /** Puissance magique : base des dégâts de l'attaque et des sorts. */
  atk: number;
}

export function playerStats(level: number): PlayerStats {
  const l = level - 1;
  return { maxHp: 90 + 24 * l, maxMp: 60 + 14 * l, atk: 14 + 5 * l };
}

/** XP d'un mob, modulée par l'écart de niveau (farmer trop bas ne rapporte presque rien). */
export function xpForKill(baseXp: number, mobLevel: number, playerLevel: number): number {
  const mul = Math.min(1.5, Math.max(0.1, 1 + 0.12 * (mobLevel - playerLevel)));
  return Math.max(1, Math.round(baseXp * mul));
}

/** Couleur du nom d'un mob selon l'écart de niveau (gris = trop faible, rouge = dangereux). */
export function levelColor(mobLevel: number, playerLevel: number): string {
  const d = mobLevel - playerLevel;
  if (d <= -5) return '#9a9a9a';
  if (d <= -2) return '#7ee07e';
  if (d <= 1) return '#ffffff';
  if (d <= 3) return '#ffd34f';
  return '#ff5a5a';
}
