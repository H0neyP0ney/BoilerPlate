import type { SpellId } from './spells';

/** Classes jouables. */
export type ClassId = 'mage' | 'blade';

export interface ClassDef {
  id: ClassId;
  name: string;
  desc: string;
  /** Barre d'action : attaque de base (case 0) puis sorts (cases 1 à 7, touches spell1…spell7). */
  bar: SpellId[];
  /** Multiplicateurs des stats de `playerStats` (PV, mana, puissance). */
  hpMul: number;
  mpMul: number;
  atkMul: number;
  /** Auto-attaque : délai entre deux coups (s). */
  attackCooldown: number;
}

export const CLASSES: Record<ClassId, ClassDef> = {
  mage: {
    id: 'mage',
    name: 'Mage',
    desc: 'Ranged magic: bolts, blink, nova, vortex, mind assault, barrier, bind, laser.',
    bar: ['attack', 'blink', 'nova', 'frost', 'mind', 'barrier', 'root', 'laser'],
    hpMul: 1,
    mpMul: 1,
    atkMul: 1,
    attackCooldown: 0.55,
  },
  blade: {
    id: 'blade',
    name: 'Blade',
    desc: 'Dual-sword melee fighter: fast strikes, shadow step, whirlwind.',
    bar: ['slash', 'dash', 'whirl'],
    hpMul: 1.4,
    mpMul: 0.7,
    atkMul: 1,
    attackCooldown: 0.55,
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
