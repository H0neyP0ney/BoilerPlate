import type { Scene } from 'three';
import { PET } from '../data/loot';
import { buildFox, type FoxModel } from '../render/models';
import { angleDiff, rand } from '../util';
import type { Drop, Loot } from './Loot';
import type { Player } from './Player';
import type { World } from './World';

/**
 * Renard familier (façon Flyff) : gambade autour de son perso, court chercher le butin posé à moins de `PET.reach` px
 * du perso et le ramasse (`onPick`). Sans `loot` (perso d'un autre joueur), il ne fait que suivre.
 */
export class Pet {
  readonly model: FoxModel;
  x: number;
  y: number;
  z = 0;
  private facing = 0;
  private goal: { x: number; y: number } | null = null;
  private goalT = 0;
  private prey: Drop | null = null;
  /** Temps passé à courir vers le même butin (bloqué trop longtemps : il le « rapporte » quand même). */
  private preyT = 0;
  /** Phase du galop et vitesse lissée (animation). */
  private phase = 0;
  private speed = 0;
  /** Petite pause après une prise (secoue la tête). */
  private chew = 0;

  constructor(scene: Scene, private readonly owner: Player, private readonly world: World, private readonly loot: Loot | null, private readonly onPick?: (d: Drop) => void) {
    this.model = buildFox();
    this.x = owner.x - 40;
    this.y = owner.y - 20;
    scene.add(this.model.root);
  }

  /** Gueule du renard (où saute le butin pris). */
  mouth(): { x: number; y: number; z: number } {
    return { x: this.x + Math.sin(this.facing) * 16, y: this.y + Math.cos(this.facing) * 16, z: this.z + 14 };
  }

  update(dt: number): void {
    const o = this.owner;
    const far = Math.hypot(o.x - this.x, o.y - this.y);
    if (far > PET.teleport) {
      this.x = o.x - 30;
      this.y = o.y - 30;
      this.prey = null;
    }
    this.chew = Math.max(0, this.chew - dt);

    // aspiration : le butin posé tout près du renard file dans sa gueule (un tas est vidé d'un coup)
    if (this.loot) {
      for (const d of [...this.loot.drops]) {
        if (!d.rest || d.taken > 0 || (d.claimed && d !== this.prey) || !this.loot.accept(d)) continue;
        if (Math.hypot(d.x - this.x, d.y - this.y) > PET.suck) continue;
        if (d === this.prey) this.prey = null;
        d.claimed = true;
        this.loot.take(d);
        this.onPick?.(d);
      }
    }

    // butin : le plus proche du renard parmi ceux posés près du perso
    if (this.loot && !this.prey && this.chew <= 0) {
      let best: Drop | null = null;
      let bestD = Infinity;
      for (const d of this.loot.drops) {
        if (!d.rest || d.claimed || d.taken > 0 || !this.loot.accept(d)) continue;
        if (Math.hypot(d.x - o.x, d.y - o.y) > PET.reach) continue;
        const dd = Math.hypot(d.x - this.x, d.y - this.y);
        if (dd < bestD) {
          bestD = dd;
          best = d;
        }
      }
      if (best) {
        best.claimed = true;
        this.prey = best;
        this.preyT = 0;
      }
    }
    // objet parti, ramassé par le perso (clic) ou trop loin du perso : le renard le lâche
    if (this.prey && (!this.loot?.drops.includes(this.prey) || this.prey.taken > 0 || Math.hypot(this.prey.x - o.x, this.prey.y - o.y) > PET.reach * 1.4)) {
      this.prey.claimed = false;
      this.prey = null;
    }

    let tx: number;
    let ty: number;
    let want: number;
    if (this.prey) {
      tx = this.prey.x;
      ty = this.prey.y;
      want = PET.fetch;
      this.preyT += dt;
      if (Math.hypot(tx - this.x, ty - this.y) < PET.grab || this.preyT > PET.giveUp) {
        this.loot!.take(this.prey);
        this.onPick?.(this.prey);
        this.prey = null;
        this.chew = PET.chew;
        // garde son élan : dans un tas, il enchaîne l'objet suivant sans s'arrêter
        want = this.speed;
      }
    } else if (far > PET.orbit[1] + 40) {
      // le perso s'éloigne : le rattrape, un peu derrière lui
      tx = o.x;
      ty = o.y;
      want = far > 160 ? PET.catchUp : PET.wander * 1.6;
      this.goal = null;
    } else {
      // gambade : un nouveau point autour du perso de temps en temps
      this.goalT -= dt;
      if (!this.goal || this.goalT <= 0 || Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 6) {
        const a = rand(0, Math.PI * 2);
        const r = rand(...PET.orbit);
        this.goal = { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r };
        this.goalT = rand(1.2, 2.6);
      }
      tx = this.goal.x;
      ty = this.goal.y;
      const left = Math.hypot(tx - this.x, ty - this.y);
      want = left < 6 ? 0 : PET.wander;
    }
    if (this.chew > 0) want = 0;

    // déplacement (contourne les volumes comme un perso)
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    this.speed += (want - this.speed) * Math.min(1, dt * 8);
    if (dist > 0.5 && this.speed > 1) {
      const step = Math.min(dist, this.speed * dt);
      const p = this.world.move(this.x + (dx / dist) * step, this.y + (dy / dist) * step, 6, this.z);
      this.x = p.x;
      this.y = p.y;
      this.facing += angleDiff(this.facing, Math.atan2(dx, dy)) * Math.min(1, dt * 12);
    } else if (this.chew <= 0 && !this.prey) {
      // à l'arrêt : regarde son perso
      this.facing += angleDiff(this.facing, Math.atan2(o.x - this.x, o.y - this.y)) * Math.min(1, dt * 4);
    }
    const floor = this.world.floorAt(this.x, this.y, this.z, 4);
    this.z += (floor - this.z) * Math.min(1, dt * 14);
    this.animate(dt);
  }

  /** Galop bondissant (pattes avant / arrière en opposition), queue qui fouette, tête qui hoche. */
  private animate(dt: number): void {
    const m = this.model;
    const run = Math.min(1, this.speed / 140);
    this.phase += dt * (6 + this.speed * 0.07);
    const s = Math.sin(this.phase);
    m.root.position.set(this.x, this.z, this.y);
    m.root.rotation.y = this.facing;
    m.body.position.y = 13 + Math.abs(s) * (2 + 9 * run);
    m.body.rotation.x = -Math.cos(this.phase) * 0.22 * run;
    m.legs[0].rotation.x = m.legs[1].rotation.x = s * 0.9 * run;
    m.legs[2].rotation.x = m.legs[3].rotation.x = -s * 0.9 * run;
    m.tail.rotation.x = 0.25 * run + Math.cos(this.phase) * 0.15 * run;
    m.tail.rotation.y = Math.sin(this.phase * (run > 0.2 ? 1 : 0.5) + 1) * (0.25 + 0.3 * (1 - run));
    m.head.rotation.x = this.chew > 0 ? Math.sin(this.chew * 50) * 0.2 : Math.cos(this.phase) * 0.1 * run;
    m.head.rotation.z = this.chew > 0 ? Math.sin(this.chew * 40) * 0.25 : 0;
  }

  remove(): void {
    if (this.prey) this.prey.claimed = false;
    this.model.root.removeFromParent();
  }
}
