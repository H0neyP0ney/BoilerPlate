import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry, type Scene, Vector3 } from 'three';
import { mobDamage, mobMaxHp, mobXp, type MobDef } from '../data/mobs';
import type { SpawnGroup } from '../data/spawns';
import { buildBat, type BatModel } from '../render/models';
import type { MobRow } from '../net/protocol';
import { angleDiff, rand, randInt } from '../util';
import type { Player } from './Player';

export type MobState = 'idle' | 'chase' | 'return' | 'dead';

/** Ce dont un mob a besoin du jeu. */
export interface MobHost {
  /** Tous les persos (le sien et ceux du groupe). */
  readonly players: readonly Player[];
  readonly now: number;
  hitPlayer(mob: Mob, player: Player, damage: number): void;
}

const STATE_CODE: Record<MobState, number> = { idle: 0, chase: 1, return: 2, dead: 3 };
const STATE_OF: MobState[] = ['idle', 'chase', 'return', 'dead'];

/** Au-delà de cette distance de son point d'apparition, un mob abandonne et rentre. */
const LEASH = 1950;
/** Hauteur de vol du corps (× échelle du mob). */
const HOVER = 30;

const STAR_GEO = new OctahedronGeometry(3, 0);
const STAR_MAT = new MeshBasicMaterial({ color: 0xffe066 });

let nextId = 1;

/** Une chauve-souris (Ébat) : IA (flâne, poursuit, rentre), PV, modèle 3D. Position au sol : (x, y) du plan. */
export class Mob {
  readonly id = nextId++;
  readonly def: MobDef;
  level = 1;
  hp = 0;
  maxHp = 0;
  damage = 0;
  xp = 0;
  x: number;
  y: number;
  state: MobState = 'idle';
  /** Perso poursuivi (le dernier qui l'a frappé, sinon le plus proche). */
  aggro: Player | null = null;
  /** Coups portés (compteur diffusé : l'élan se rejoue chez les autres joueurs). */
  attacks = 0;
  /** Ralentissement en cours (multiplicateur de vitesse) ; remis à 1 à chaque image puis appliqué par les zones. */
  speedMul = 1;
  private homeX: number;
  private homeY: number;
  private wanderX: number;
  private wanderY: number;
  private wanderWait = 0;
  private attackCd = 0;
  private respawnT = 0;
  private flapT = Math.random() * 10;
  private flashT = 0;
  /** Teinte violette laissée par l'Assaut mental (s). */
  private psyT = 0;
  private lunge = 0;
  /** Étourdissement restant (s). */
  stunT = 0;
  /** Entrave : temps restant pendant lequel le mob ne peut pas se déplacer (il peut encore frapper à portée). */
  rootT = 0;
  /** Recul en cours (unités/s), qui s'amortit : barrière psychique. */
  private knockX = 0;
  private knockY = 0;
  private hpShown = 1;
  private facing = Math.random() * Math.PI * 2;
  /** Copie d'un mob du chef : position et regard visés (interpolés), regard reçu. */
  private netX = 0;
  private netY = 0;
  private netFacing = 0;
  /** Animation de mort (0 → 1) ou d'apparition (1 → 0). */
  private vanish = 0;
  private readonly model: BatModel;
  private readonly stars = new Group();

  constructor(
    scene: Scene,
    def: MobDef,
    private readonly group: SpawnGroup,
    /** Attaque de lui-même un joueur à portée (nom rouge) ; sinon seulement quand on le frappe (nom blanc). */
    readonly aggressive = false,
  ) {
    this.def = def;
    const p = this.randomHomePoint();
    this.homeX = this.x = this.wanderX = p.x;
    this.homeY = this.y = this.wanderY = p.y;
    this.model = buildBat(def.id);
    this.model.body.scale.setScalar(def.scale);
    for (let i = 0; i < 3; i++) this.stars.add(new Mesh(STAR_GEO, STAR_MAT));
    this.stars.visible = false;
    this.model.root.add(this.stars);
    scene.add(this.model.root);
    this.roll();
  }

  /** Entrave le mob `seconds` s (une durée plus longue remplace la restante). Par celui qui fait vivre les mobs. */
  root(seconds: number): void {
    this.rootT = Math.max(this.rootT, seconds);
  }

  /** Repousse le mob : impulsion (unités/s) qui s'amortit en ~0,4 s. Appliquée par celui qui fait vivre les mobs. */
  knock(vx: number, vy: number): void {
    this.knockX = vx;
    this.knockY = vy;
    this.lunge = 0;
  }

  /** Étourdit le mob (une durée plus longue remplace la restante, jamais cumulée). */
  stun(seconds: number): void {
    this.stunT = Math.max(this.stunT, seconds);
    this.lunge = 0;
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  /** Touché par l'Assaut mental : teinte violette un instant. */
  psyHit(): void {
    this.psyT = 0.6;
  }

  /** Hauteur du centre du corps au-dessus du sol. */
  get bodyY(): number {
    return HOVER * this.def.scale;
  }

  /** Centre du corps (3D). */
  bodyPos(): Vector3 {
    return new Vector3(this.x, this.bodyY, this.y);
  }

  /** Au-dessus de la tête (nom, barre de vie, dégâts). */
  headPos(extra = 0): Vector3 {
    return new Vector3(this.x, this.bodyY + 26 * this.def.scale + extra, this.y);
  }

  get hpRatio(): number {
    return this.hp / this.maxHp;
  }

  /** Part de la barre de vie affichée (descend en douceur). */
  get hpShownRatio(): number {
    return this.hpShown;
  }

  private randomHomePoint(): { x: number; y: number } {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * this.group.radius;
    return { x: this.group.x + Math.cos(a) * r, y: this.group.y + Math.sin(a) * r };
  }

  /** Tire niveau et stats (à l'apparition). */
  private roll(): void {
    const [min, max] = this.def.levels;
    this.level = randInt(min, max);
    this.maxHp = this.hp = mobMaxHp(this.def, this.level);
    this.damage = mobDamage(this.def, this.level);
    this.xp = mobXp(this.def, this.level);
    this.hpShown = 1;
  }

  /** Flash rouge du coup reçu (aussi joué tout de suite chez un joueur qui frappe une copie). */
  flash(): void {
    this.flashT = 0.12;
  }

  /** Inflige des dégâts ; renvoie true si le mob meurt. `by` : le perso qui frappe (il prend l'aggro). */
  hurt(amount: number, by?: Player): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.flashT = 0.12;
    if (by && !by.dead && (this.state === 'idle' || !this.aggro || this.aggro.dead)) this.aggro = by;
    if (this.state === 'idle') this.state = 'chase';
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  /** Mort (chez le chef, ou annoncée par lui). */
  die(): void {
    if (this.state === 'dead') return;
    this.hp = 0;
    this.state = 'dead';
    this.stunT = 0;
    this.rootT = 0;
    this.knockX = this.knockY = 0;
    this.aggro = null;
    this.respawnT = this.def.respawn;
  }

  private respawn(): void {
    const p = this.randomHomePoint();
    this.homeX = this.x = this.wanderX = p.x;
    this.homeY = this.y = this.wanderY = p.y;
    this.state = 'idle';
    this.aggro = null;
    this.roll();
  }

  /** Perso vivant le plus proche à moins de `range` (null : aucun). */
  private nearest(players: readonly Player[], range: number): Player | null {
    let best: Player | null = null;
    let bestD = range;
    for (const p of players) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  /** `authority` : ce joueur fait vivre les mobs (solo, ou chef du groupe) ; sinon le mob suit l'état reçu. */
  update(dt: number, host: MobHost, authority: boolean): void {
    if (!authority) return this.updateCopy(dt);
    if (this.state === 'dead') {
      this.respawnT -= dt;
      if (this.respawnT <= 0) this.respawn();
      this.updateView(dt);
      return;
    }
    this.rootT = Math.max(0, this.rootT - dt);
    if (this.rootT > 0) this.knockX = this.knockY = 0;
    if (this.knockX !== 0 || this.knockY !== 0) {
      this.x += this.knockX * dt;
      this.y += this.knockY * dt;
      const keep = Math.exp(-7 * dt);
      this.knockX *= keep;
      this.knockY *= keep;
      if (Math.hypot(this.knockX, this.knockY) < 8) this.knockX = this.knockY = 0;
    }
    if (this.stunT > 0) {
      // étourdi : ne bouge pas, n'attaque pas (il reste en poursuite)
      this.stunT = Math.max(0, this.stunT - dt);
      this.updateView(dt);
      return;
    }
    const fromHome = Math.hypot(this.x - this.homeX, this.y - this.homeY);
    this.attackCd = Math.max(0, this.attackCd - dt);

    if (this.state === 'idle' && this.aggressive) {
      const seen = this.nearest(host.players, this.def.aggroRange);
      if (seen) {
        this.state = 'chase';
        this.aggro = seen;
      }
    }
    if (this.state === 'chase') {
      // perso poursuivi mort ou parti : un autre perso proche prend le relais, sinon le mob rentre
      if (!this.aggro || this.aggro.dead || !host.players.includes(this.aggro)) this.aggro = this.nearest(host.players, this.def.aggroRange * 1.5);
      if (!this.aggro || fromHome > LEASH) {
        this.state = 'return';
        this.aggro = null;
      }
    }
    const player = this.aggro;
    const toPlayer = player ? Math.hypot(player.x - this.x, player.y - this.y) : Infinity;

    if (this.state === 'idle') {
      this.wanderWait -= dt;
      if (this.wanderWait <= 0 && Math.hypot(this.wanderX - this.x, this.wanderY - this.y) < 6) {
        const p = this.randomHomePoint();
        this.wanderX = p.x;
        this.wanderY = p.y;
        this.wanderWait = rand(1, 3.5);
      }
      this.moveToward(this.wanderX, this.wanderY, this.def.speed * this.speedMul, dt);
    } else if (this.state === 'chase' && player) {
      const reach = this.def.attackRange + 10;
      if (toPlayer > reach) this.moveToward(player.x, player.y, this.def.chaseSpeed * this.speedMul, dt, reach - 4);
      else if (this.attackCd <= 0) {
        this.attackCd = this.def.attackCooldown;
        this.lunge = 1;
        this.attacks++;
        host.hitPlayer(this, player, this.damage);
      }
    } else if (this.state === 'return') {
      // rentre vite, se soigne, ignore le joueur
      this.moveToward(this.homeX, this.homeY, this.def.chaseSpeed * 1.4, dt);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.5 * dt);
      if (Math.hypot(this.x - this.homeX, this.y - this.homeY) < 8) {
        this.state = 'idle';
        this.hp = this.maxHp;
        this.wanderX = this.x;
        this.wanderY = this.y;
      }
    }
    if (this.state === 'chase' && player && this.stunT <= 0) this.turnTo(Math.atan2(player.x - this.x, player.y - this.y), dt);
    this.updateView(dt);
  }

  /** État à diffuser (chef du groupe). */
  toRow(): MobRow {
    return [
      this.id,
      Math.round(this.x),
      Math.round(this.y),
      Math.ceil(this.hp),
      this.maxHp,
      this.level,
      STATE_CODE[this.state],
      Math.ceil(this.stunT * 10),
      Math.round(this.facing * 100),
      this.attacks,
    ];
  }

  /** Applique l'état reçu du chef (copie). */
  applyRow(r: MobRow): void {
    const [, x, y, hp, maxHp, level, code, stun, facing, attacks] = r;
    const state = STATE_OF[code] ?? 'idle';
    if (level !== this.level || maxHp !== this.maxHp) {
      this.level = level;
      this.maxHp = maxHp;
      this.damage = mobDamage(this.def, level);
      this.xp = mobXp(this.def, level);
    }
    // réapparition ou grand écart : saute directement à la position reçue
    const respawned = this.state === 'dead' && state !== 'dead';
    if (respawned || Math.hypot(x - this.x, y - this.y) > 220) {
      this.x = x;
      this.y = y;
      if (respawned) this.hpShown = 1;
    }
    this.netX = x;
    this.netY = y;
    this.netFacing = facing / 100;
    if (hp < this.hp) this.flashT = Math.max(this.flashT, 0.08);
    this.hp = hp;
    if (state === 'dead') this.die();
    else this.state = state;
    this.stunT = stun / 10;
    if (attacks !== this.attacks) {
      if (attacks > this.attacks && state === 'chase') this.lunge = 1;
      this.attacks = attacks;
    }
  }

  /** Copie d'un mob du chef : glisse vers la position reçue, se tourne vers le regard reçu. */
  private updateCopy(dt: number): void {
    if (this.state !== 'dead') {
      const k = Math.min(1, dt * 10);
      this.x += (this.netX - this.x) * k;
      this.y += (this.netY - this.y) * k;
      this.facing += angleDiff(this.facing, this.netFacing) * Math.min(1, dt * 10);
      this.stunT = Math.max(0, this.stunT - dt);
    } else {
      // le chef peut partir pendant que le mob est mort : il réapparaîtra quand même (voir update)
      this.respawnT -= dt;
    }
    this.updateView(dt);
  }

  /** Écarte deux mobs qui se chevauchent (appelé par le jeu). */
  separate(other: Mob): void {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const min = (this.def.radius + other.def.radius) * 0.7;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min || d2 === 0) return;
    const d = Math.sqrt(d2);
    const push = (min - d) * 0.5;
    this.x += (dx / d) * push;
    this.y += (dy / d) * push;
    other.x -= (dx / d) * push;
    other.y -= (dy / d) * push;
  }

  private moveToward(tx: number, ty: number, speed: number, dt: number, stopAt = 0): void {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopAt + 0.5 || this.rootT > 0) return;
    const step = Math.min(d - stopAt, speed * dt);
    this.x += (dx / d) * step;
    this.y += (dy / d) * step;
    if (this.state !== 'chase') this.turnTo(Math.atan2(dx, dy), dt);
  }

  private turnTo(angle: number, dt: number): void {
    this.facing += angleDiff(this.facing, angle) * Math.min(1, dt * 6);
  }

  private updateView(dt: number): void {
    const { root, body, wings, tintable } = this.model;
    // mort : le mob tourne, rétrécit et tombe ; réapparition : il grandit
    this.vanish += ((this.state === 'dead' ? 1 : 0) - this.vanish) * Math.min(1, dt * (this.state === 'dead' ? 6 : 3));
    root.visible = this.vanish < 0.98;
    if (!root.visible) return;
    const stunned = this.stunT > 0;
    this.flapT += dt * (stunned ? 3 : this.state === 'chase' ? 16 : 10);
    this.flashT = Math.max(0, this.flashT - dt);
    this.psyT = Math.max(0, this.psyT - dt);
    this.lunge = Math.max(0, this.lunge - dt * 4);
    this.hpShown = Math.max(this.hpRatio, this.hpShown - dt * 0.8);

    const s = this.def.scale;
    const hover = (HOVER + Math.sin(this.flapT * 0.5) * 4) * s * (1 - this.vanish * 0.8);
    root.position.set(this.x, 0, this.y);
    root.rotation.y = this.facing;
    body.position.set(0, hover, Math.sin(this.lunge * Math.PI) * 12 * s);
    body.scale.setScalar(s * (1 - this.vanish));
    body.rotation.set(this.lunge * 0.3, this.vanish * 6, this.vanish * 1.2);
    const flap = Math.sin(this.flapT) * 0.75;
    wings[0].rotation.z = flap;
    wings[1].rotation.z = -flap;

    const emissive = this.flashT > 0 ? 0x9a2020 : this.psyT > 0 || stunned ? 0x6a20c0 : this.speedMul < 1 ? 0x1f5a8a : 0x000000;
    for (const m of tintable) if (m.emissive.getHex() !== emissive) m.emissive.setHex(emissive);

    // étourdi : trois étoiles jaunes qui tournent au-dessus de la tête
    this.stars.visible = stunned;
    if (stunned) {
      this.stars.rotation.y = -this.facing;
      this.stars.children.forEach((st, i) => {
        const a = this.flapT * 2.5 + (i * Math.PI * 2) / 3;
        st.position.set(Math.cos(a) * 16 * s, hover + 24 * s, Math.sin(a) * 16 * s);
        st.rotation.y = a * 2;
      });
    }
  }
}
