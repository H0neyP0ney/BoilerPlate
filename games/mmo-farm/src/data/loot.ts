/** Butin lâché par les mobs (personnel : seul le joueur qui gagne l'XP du mob voit et ramasse son butin). */
export const LOOT = {
  /** Or d'un mob : (base + perLevel × niveau) ± 25 %, en 1 à `maxCoins` pièces. */
  goldBase: 3,
  goldPerLevel: 2,
  maxCoins: 3,
  /** Chance qu'un mob lâche une potion de vie. */
  potionChance: 0.15,
  /** Distance de chute autour du mob (px). */
  spread: [18, 52] as [number, number],
  /** Durée de vie au sol (s), clignote les 5 dernières. */
  life: 60,
  /** Chance qu'un mob lâche un objet d'équipement (rareté : `RARITY.weight` de `data/gear.ts`). */
  gearChance: 0.12,
};

/** Renard familier : va chercher le butin du joueur dans `reach` px autour de lui. */
export const PET = {
  reach: 380,
  /** Vitesse en gambadant autour du perso, en allant au butin, en rattrapant le perso (px/s). */
  wander: 95,
  fetch: 380,
  catchUp: 300,
  /** Au-delà, il rejoint le perso d'un coup (téléportation, réapparition). */
  teleport: 650,
  /** Distance tenue autour du perso en gambadant. */
  orbit: [38, 82] as [number, number],
  /** Bloqué plus de tant de secondes en courant vers un butin : il le prend quand même (il saute dans sa gueule). */
  giveUp: 3,
  /** Distance (px) à laquelle il happe un objet, et pause (s) entre deux objets (tas de butin vidé vite). */
  grab: 22,
  chew: 0.07,
  /** Rayon d'aspiration (px) : tout butin posé à cette distance du renard file seul dans sa gueule. */
  suck: 60,
};

/** Potions de vie au départ (le compteur est mémorisé avec l'or). */
export const START_POTIONS = 5;
