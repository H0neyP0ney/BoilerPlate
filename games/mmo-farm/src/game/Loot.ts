import type { Group, Scene } from 'three';
import { RARITY, GEAR, rollGear } from '../data/gear';
import { LOOT } from '../data/loot';
import { buildCoin, buildGearDrop, buildPotionDrop, type LootGlow } from '../render/models';
import { rand } from '../util';
import type { World } from './World';

export type LootKind = 'gold' | 'potion' | 'gear';

export interface Drop {
  kind: LootKind;
  /** Or de la pièce (1 pour une potion). */
  amount: number;
  /** Objet d'équipement (id de `data/gear.ts`). */
  item?: string;
  x: number;
  y: number;
  /** Hauteur (px au-dessus du sol plat). */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  floor: number;
  /** Sol du mob au moment du drop : l'objet ne se pose jamais plus haut (cimes d'arbres, toits, plateformes). */
  base: number;
  /** Posé au sol (fini de rebondir) : le renard peut le prendre. */
  rest: boolean;
  age: number;
  /** Pris par le renard : saute vers sa gueule puis disparaît. */
  taken: number;
  /** Réservé par le renard (il court vers lui). */
  claimed: boolean;
  spin: number;
  mesh: Group;
  /** Ramassé par le perso (clic) au lieu du renard : point vers lequel l'objet saute. */
  to?: () => { x: number; y: number; z: number };
}

const GRAVITY = 1100;
/** Marge autour d'un objet au sol : assez pour que le renard (rayon 6) l'atteigne sans toucher un volume. */
const DROP_CLEAR = 12;

/**
 * Butin au sol : pièces d'or et potions jaillissent du mob en cloche, rebondissent un peu puis restent posées (`LOOT.life`).
 * Affichage et ramassage locaux (butin personnel, rien sur le réseau).
 */
export class Loot {
  readonly drops: Drop[] = [];
  /** Le renard peut-il prendre cet objet ? (sac plein : l'équipement reste au sol) */
  accept: (d: Drop) => boolean = () => true;

  constructor(private readonly scene: Scene, private readonly world: World) {}

  /** Lâche le butin d'un mob mort en (x, y), depuis la hauteur `z` (son corps) ; renvoie l'objet d'équipement lâché. */
  dropFrom(x: number, y: number, z: number, level: number): string | null {
    const gold = Math.max(1, Math.round((LOOT.goldBase + LOOT.goldPerLevel * level) * rand(0.75, 1.25)));
    const coins = Math.min(LOOT.maxCoins, gold, 1 + Math.floor(Math.random() * LOOT.maxCoins));
    let left = gold;
    for (let i = 0; i < coins; i++) {
      const a = i === coins - 1 ? left : Math.max(1, Math.round(gold / coins));
      left -= a;
      this.spawn('gold', a, x, y, z);
    }
    if (Math.random() < LOOT.potionChance) this.spawn('potion', 1, x, y, z);
    if (Math.random() >= LOOT.gearChance) return null;
    const item = rollGear().id;
    this.spawn('gear', 1, x, y, z, item);
    return item;
  }

  /**
   * Point de chute dégagé : ni dans un volume (arbre, rocher, bâtiment), ni sur un toit ou une plateforme, avec un
   * chemin libre depuis le mob (le renard doit pouvoir y courir). Quelques tirages, sinon juste sous le mob.
   */
  private landing(x: number, y: number, g0: number): { a: number; d: number } {
    // rien en travers (volume), même sol, et rien au-dessus (cime d'arbre, avant-toit) pour qu'il reste bien visible
    const clear = (px: number, py: number): boolean =>
      !this.world.blockedAt(px, py, DROP_CLEAR, g0) && !this.world.inWater(px, py) && Math.abs(this.world.floorAt(px, py, g0, 2) - g0) < 6 && this.world.floorAt(px, py, 400, 2) - g0 < 6;
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2);
      // les derniers essais tombent plus près
      const d = rand(...LOOT.spread) * (i < 8 ? 1 : 0.5);
      // rebond compris : on vérifie un peu plus loin que le point de chute
      const reach = d * 1.3 + 6;
      let ok = true;
      for (let k = 1; k <= 6 && ok; k++) ok = clear(x + Math.cos(a) * reach * (k / 6), y + Math.sin(a) * reach * (k / 6));
      if (ok) return { a, d };
    }
    return { a: 0, d: 0 };
  }

  /** Sol sous un objet : le décor, ou la surface de l'eau sur l'étang. */
  private floorOf(x: number, y: number, z: number): number {
    const f = this.world.floorAt(x, y, z, 2);
    return this.world.inWater(x, y) ? Math.max(f, this.world.surfaceAt(x, y)) : f;
  }

  /** (Public pour les tests en console.) */
  spawn(kind: LootKind, amount: number, x: number, y: number, z: number, item?: string): void {
    // un objet qui tombe dans l'étang flotte à la surface
    const base = this.floorOf(x, y, 0);
    const { a, d } = this.landing(x, y, base);
    // vol en cloche d'environ 0,5 s jusqu'au point de chute
    const T = rand(0.45, 0.6);
    const vz = rand(330, 420);
    const rarity = item ? GEAR[item].rarity : 'normal';
    const mesh = kind === 'gold' ? buildCoin() : kind === 'gear' ? buildGearDrop(RARITY[rarity].hex, rarity !== 'normal') : buildPotionDrop();
    mesh.scale.setScalar(kind === 'gold' ? 1.15 : 1);
    this.scene.add(mesh);
    this.drops.push({ kind, amount, item, x, y, z, vx: (Math.cos(a) * d) / T, vy: (Math.sin(a) * d) / T, vz, floor: base, base, rest: false, age: 0, taken: 0, claimed: false, spin: rand(0, Math.PI * 2), mesh });
  }

  /** Le renard prend un objet : il saute vers sa gueule en rapetissant (ou vers `to` : le perso qui l'a cliqué). */
  take(d: Drop, to?: () => { x: number; y: number; z: number }): void {
    d.taken = 0.0001;
    d.to = to;
  }

  update(dt: number, mouth: () => { x: number; y: number; z: number }): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.taken > 0) {
        d.taken += dt;
        const k = Math.min(1, d.taken / 0.16);
        const m = d.to ? d.to() : mouth();
        d.x += (m.x - d.x) * k;
        d.y += (m.y - d.y) * k;
        d.z += (m.z - d.z) * k + Math.sin(k * Math.PI) * 6;
        d.mesh.scale.setScalar((d.kind === 'gold' ? 1.15 : 1) * (1 - k * 0.8));
        if (k >= 1) {
          this.remove(i);
          continue;
        }
      } else if (!d.rest) {
        // sécurité : un objet ne rentre jamais dans un volume (il s'arrête contre et retombe)
        const nx = d.x + d.vx * dt;
        const ny = d.y + d.vy * dt;
        if (this.world.blockedAt(nx, ny, 8, d.base)) d.vx = d.vy = 0;
        else {
          d.x = nx;
          d.y = ny;
        }
        d.vz -= GRAVITY * dt;
        d.z += d.vz * dt;
        d.floor = this.floorOf(d.x, d.y, d.base);
        if (d.z <= d.floor && d.vz < 0) {
          d.z = d.floor;
          // petit rebond : la moitié de la hauteur moins, puis posé
          if (d.vz < -160) {
            d.vz = -d.vz * 0.32;
            d.vx *= 0.45;
            d.vy *= 0.45;
          } else {
            d.rest = true;
            d.vx = d.vy = d.vz = 0;
          }
        }
      } else if (d.age > LOOT.life) {
        this.remove(i);
        continue;
      }
      // pièce : tourne sur elle-même (plus vite en vol) ; potion : penche pendant le vol, se redresse posée
      d.spin += dt * (d.rest ? 2.2 : 14);
      if (d.kind === 'gold') {
        d.mesh.rotation.set(0, d.spin, 0);
        d.mesh.position.set(d.x, d.z + 7 + (d.rest ? Math.sin(d.age * 3 + d.spin) * 1.5 : 0), d.y);
      } else {
        d.mesh.rotation.set(d.rest ? 0 : Math.sin(d.spin) * 0.5, 0, d.rest ? 0 : Math.cos(d.spin) * 0.5);
        d.mesh.position.set(d.x, d.z, d.y);
        // colonne de lumière d'un objet rare ou mieux : pulse, n'apparaît qu'une fois l'objet posé
        const glow = d.mesh.userData.glow as LootGlow | undefined;
        if (glow) {
          glow.group.visible = d.rest;
          const k = 0.8 + Math.sin(d.age * 4) * 0.2;
          for (const m of glow.mats) m.mat.opacity = m.base * k;
        }
      }
      // clignote les 5 dernières secondes
      d.mesh.visible = d.taken > 0 || d.age < LOOT.life - 5 || Math.floor(d.age * 6) % 2 === 0;
    }
  }

  private remove(i: number): void {
    const d = this.drops[i];
    d.mesh.removeFromParent();
    this.drops.splice(i, 1);
  }
}
