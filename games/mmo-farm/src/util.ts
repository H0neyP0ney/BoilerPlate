/** Petites aides mathématiques (remplacent Phaser.Math). */

export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (min: number, max: number): number => min + Math.random() * (max - min);
export const randInt = (min: number, max: number): number => Math.floor(min + Math.random() * (max - min + 1));

/** Plus court écart entre deux angles (radians), dans ]-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Générateur pseudo-aléatoire déterministe avec quelques raccourcis. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  frac(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  between(min: number, max: number): number {
    return Math.floor(min + this.frac() * (max - min + 1));
  }
  real(min: number, max: number): number {
    return min + this.frac() * (max - min);
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.frac() * list.length)];
  }
}
