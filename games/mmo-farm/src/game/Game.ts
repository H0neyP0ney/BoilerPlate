import { Mesh, MeshBasicMaterial, RingGeometry, type Sprite, Vector3 } from 'three';
import { CAMP, CHEATS, COLORS, PLAYER } from '../config';
import { MOBS } from '../data/mobs';
import { xpForKill } from '../data/progression';
import { SPAWNS } from '../data/spawns';
import { SPELLS, type SpellId } from '../data/spells';
import { Fx } from '../render/Fx';
import { Stage } from '../render/Stage';
import { Hud } from '../ui/Hud';
import { rand } from '../util';
import { Keys } from './Keys';
import { Mob, type MobHost } from './Mob';
import { BLINK, Player } from './Player';
import { World, type Zone } from './World';

interface Bolt {
  core: Sprite;
  halo: Sprite;
  pos: Vector3;
  target: Mob;
  damage: number;
}

interface FrostZone {
  x: number;
  y: number;
  r: number;
  left: number;
  tick: number;
  damage: number;
  disc: Mesh;
  edge: Mesh;
}

/** Multiplicateur de la zone de sélection d'un mob au clic / survol (par rapport à sa hitbox). */
const PICK_MUL = 2;
/** Après une téléportation : suivi ralenti pendant `time` s, la caméra glisse au lieu de sauter. */
const BLINK_CAMERA = { follow: 0.2, time: 1.2 } as const;

const ZONE_NAMES: Record<Zone, string> = { camp: 'Camp des voyageurs', prairie: 'Prairie de Verdelune', forest: 'Forêt de Sombrefeuille' };

/** Le jeu : état, entrées (clavier, souris, caméra), sorts, combat, boucle. */
export class Game implements MobHost {
  readonly stage: Stage;
  readonly world = new World();
  readonly player: Player;
  readonly mobs: Mob[] = [];
  readonly hud: Hud;
  target: Mob | null = null;
  hover: Mob | null = null;
  /** Auto-attaque de la cible en cours. */
  attacking = false;
  /** Sort lancé depuis la barre (clic) en attente d'un point visé. */
  aiming: SpellId | null = null;
  /** Destination d'un clic gauche au sol. */
  moveTarget: { x: number; y: number } | null = null;
  /** Sort sur cible demandé hors de portée : le mage s'approche puis le lance. */
  pendingCast: SpellId | null = null;
  readonly cooldowns: Record<SpellId, number> = { attack: 0, blink: 0, nova: 0, frost: 0, mind: 0 };
  now = 0;
  zone: Zone = 'camp';

  private readonly fx: Fx;
  private readonly keys: Keys;
  private bolts: Bolt[] = [];
  private zones: FrostZone[] = [];
  /** Clic gauche maintenu au sol : la destination suit le curseur. */
  private moveHeld = false;
  /** Clic droit maintenu : la caméra tourne. */
  private rotating = false;
  /** Temps passé bloqué contre un obstacle en allant vers `moveTarget`. */
  private stuckT = 0;
  /** Temps restant de la pause de lancement de sort (PLAYER.castPause). */
  private castLockT = 0;
  private cameraT = 0;
  private markT = 0;
  private pointer = { x: 0, y: 0, over: false };
  private last = 0;
  private readonly targetRing: Mesh;
  private readonly hoverRing: Mesh;
  private readonly rangeRing: Mesh;
  private readonly aimDisc: Mesh;
  private readonly aimEdge: Mesh;

  constructor(parent: HTMLElement) {
    this.stage = new Stage(parent);
    this.stage.buildWorld(this.world);
    this.fx = new Fx(this.stage.scene);
    this.player = new Player(this.stage.scene, CAMP.x + 40, CAMP.y);
    for (const group of SPAWNS) for (let i = 0; i < group.count; i++) this.mobs.push(new Mob(this.stage.scene, MOBS[group.species], group));
    this.hud = new Hud(this);

    const ring = (inner: number, color: number, opacity: number): Mesh => {
      const m = this.fx.flat('ring', color, opacity, false, 1.2);
      m.geometry = new RingGeometry(inner, 1, 72);
      m.visible = false;
      return m;
    };
    this.targetRing = ring(0.82, 0xffffff, 0.95);
    this.hoverRing = ring(0.86, COLORS.hover, 0.8);
    this.rangeRing = ring(0.985, 0xffffff, 0.35);
    this.aimEdge = ring(0.94, 0xe7d9ff, 0.85);
    this.aimDisc = this.fx.flat('disc', 0xb48cff, 0.22, false, 1.1);
    this.aimDisc.visible = false;

    this.keys = new Keys(this.onKey);
    const c = this.stage.canvas;
    c.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    c.addEventListener('pointerenter', () => (this.pointer.over = true));
    c.addEventListener('pointerleave', () => (this.pointer.over = false));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.stage.zoom(Math.sign(e.deltaY));
    }, { passive: false });
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    this.stage.update(0, this.player.x, this.player.y, true);
    this.zone = this.world.zoneAt(this.player.x, this.player.y);
    setTimeout(() => this.hud.zone(ZONE_NAMES[this.zone]), 300);
  }

  /** Démarre la boucle d'affichage. */
  start(): void {
    const frame = (t: number): void => {
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60;
      this.last = t;
      this.step(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  project(p: Vector3): { x: number; y: number } | null {
    return this.stage.project(p);
  }

  // ---------------------------------------------------------------- entrées

  private readonly onKey = (key: string): void => {
    if (key === 'escape') {
      if (this.aiming) this.aiming = null;
      else if (this.pendingCast) this.pendingCast = null;
      else this.selectTarget(null);
      return;
    }
    if (key === 'h') return this.hud.toggleHelp();
    if (key === 'tab') return this.cycleTarget();
    for (const spell of Object.values(SPELLS)) {
      if (spell.key === key) {
        this.castSpell(spell.id);
        return;
      }
    }
  };

  /** Point du sol sous le pointeur, en coordonnées du plan. */
  private groundUnderPointer(): { x: number; y: number } | null {
    const p = this.stage.groundAt(this.pointer.x, this.pointer.y);
    return p ? { x: p.x, y: p.z } : null;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (e.button === 2) {
      // clic droit : annule la visée, sinon tourne la caméra tant qu'il est maintenu
      if (this.aiming) this.aiming = null;
      else this.rotating = true;
      return;
    }
    if (e.button !== 0) return;
    const p = this.groundUnderPointer();
    if (this.aiming) {
      const id = this.aiming;
      this.aiming = null;
      if (p) this.castSpell(id, p);
      return;
    }
    const mob = this.pickMob(e.clientX, e.clientY);
    if (!mob) {
      // clic gauche au sol : marcher jusque-là (maintenu : suit le curseur)
      if (p && !this.player.dead) {
        this.moveTo(p.x, p.y);
        this.moveHeld = true;
      }
      return;
    }
    if (mob === this.target) {
      this.attacking = true;
      this.moveTarget = null;
    } else this.selectTarget(mob);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (this.rotating) this.stage.rotate(dx, dy);
    if (this.moveHeld && e.buttons & 1) {
      const p = this.groundUnderPointer();
      if (p) this.moveTarget = { x: p.x, y: p.y };
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2) this.rotating = false;
    if (e.button === 0) this.moveHeld = false;
  };

  /** Clic au sol : destination + petit repère. L'auto-attaque et le sort en attente sont annulés. */
  private moveTo(x: number, y: number): void {
    this.moveTarget = { x, y };
    this.stuckT = 0;
    this.attacking = false;
    this.pendingCast = null;
    this.fx.ring(x, y, 16, 0xffffff, 350, 3);
  }

  /** Mob sous un point de l'écran : rayon de la caméra contre une sphère autour du corps (ou l'ombre au sol). */
  private pickMob(sx: number, sy: number): Mob | null {
    const ray = this.stage.setRay(sx, sy).ray;
    const ground = this.stage.groundAt(sx, sy);
    let best: Mob | null = null;
    let bestK = Infinity;
    for (const m of this.mobs) {
      if (!m.alive) continue;
      const r = (m.def.radius * m.def.scale + 8) * PICK_MUL;
      const dBody = ray.distanceToPoint(m.bodyPos());
      const dGround = ground ? Math.hypot(ground.x - m.x, ground.z - m.y) + 6 : Infinity;
      const k = Math.min(dBody, dGround) / r;
      if (k < 1 && k < bestK) {
        best = m;
        bestK = k;
      }
    }
    return best;
  }

  selectTarget(mob: Mob | null): void {
    if (mob !== this.target) {
      this.attacking = false;
      this.pendingCast = null;
    }
    this.target = mob;
  }

  /** Tab : mob vivant le plus proche suivant (par distance). */
  private cycleTarget(): void {
    const pl = this.player;
    const dist = (m: Mob): number => Math.hypot(m.x - pl.x, m.y - pl.y);
    const near = this.mobs.filter((m) => m.alive && dist(m) < 600).sort((a, b) => dist(a) - dist(b));
    if (near.length === 0) return;
    const i = this.target ? near.indexOf(this.target) : -1;
    this.selectTarget(near[(i + 1) % near.length]);
  }

  /** Clic sur une case de la barre d'action. */
  useSlot(id: SpellId): void {
    if (SPELLS[id].aim === 'cursor') this.aiming = this.aiming === id ? null : id;
    else this.castSpell(id);
  }

  // ---------------------------------------------------------------- sorts

  castSpell(id: SpellId, at?: { x: number; y: number }): void {
    const spell = SPELLS[id];
    const pl = this.player;
    if (pl.dead) return;
    if (id === 'attack') {
      if (!this.target) this.cycleTarget();
      if (this.target) {
        this.attacking = true;
        this.moveTarget = null;
      } else this.hud.message('Aucune cible');
      return;
    }
    if (this.cooldowns[id] > 0) return this.hud.message('Pas encore prêt');
    if (!CHEATS.infiniteMana && pl.mp < spell.mana) return this.hud.message('Pas assez de mana');

    let point = { x: pl.x, y: pl.y };
    if (spell.aim === 'cursor') {
      const raw = at ?? this.groundUnderPointer();
      if (!raw) return;
      point = this.clampToRange(raw, spell.range);
    } else if (spell.aim === 'target') {
      const t = this.target;
      if (!t || !t.alive) return this.hud.message('Aucune cible');
      if (Math.hypot(t.x - pl.x, t.y - pl.y) > spell.range) {
        // trop loin : on marche vers la cible, le sort partira à portée (voir step)
        this.pendingCast = id;
        this.moveTarget = null;
        return;
      }
      point = { x: t.x, y: t.y };
    }
    if (this.pendingCast === id) this.pendingCast = null;

    if (!CHEATS.infiniteMana) pl.mp -= spell.mana;
    this.cooldowns[id] = spell.cooldown;
    pl.faceToward(point.x, point.y);
    this.castLockT = PLAYER.castPause;

    if (id === 'blink') this.blink(point.x, point.y);
    else if (id === 'nova') this.nova();
    else if (id === 'frost') this.frost(point.x, point.y);
    else if (id === 'mind' && this.target) this.mindBlast(this.target);
  }

  private clampToRange(p: { x: number; y: number }, range: number): { x: number; y: number } {
    const pl = this.player;
    const dx = p.x - pl.x;
    const dy = p.y - pl.y;
    const d = Math.hypot(dx, dy);
    const k = d > range ? range / d : 1;
    return { x: pl.x + dx * k, y: pl.y + dy * k };
  }

  private spellDamage(mul: number): number {
    return this.player.atk * mul * rand(0.9, 1.1);
  }

  private blink(x: number, y: number): void {
    const pl = this.player;
    // recule le long du trajet tant que l'arrivée est dans un obstacle
    let tx = x;
    let ty = y;
    for (let i = 0; i < 10 && this.world.blocked(tx, ty, PLAYER.radius); i++) {
      tx += (pl.x - tx) * 0.15;
      ty += (pl.y - ty) * 0.15;
    }
    const dest = this.world.resolve(tx, ty, PLAYER.radius);
    const from = { x: pl.x, y: pl.y };
    // tout déplacement en cours s'arrête : il faut recliquer (ou tenir ZQSD) pour repartir
    this.moveTarget = null;
    this.moveHeld = false;
    this.pendingCast = null;
    this.attacking = false;
    // la position change tout de suite (jeu) ; l'affichage : disparition → éclair → réapparition (Player.updateView)
    pl.x = dest.x;
    pl.y = dest.y;
    pl.startBlink(from.x, from.y);
    this.fx.burst(from.x, 34, from.y, 0x6ec8ff, 18, 120, 350, 0.8);
    setTimeout(() => {
      this.fx.lightning(new Vector3(from.x, 36, from.y), new Vector3(dest.x, 36, dest.y), 320);
      this.fx.ring(from.x, from.y, 34, 0x6ec8ff, 250, 4);
    }, BLINK.out * 600);
    setTimeout(() => {
      this.fx.burst(dest.x, 34, dest.y, 0x9fdcff, 22, 160, 400, 0.9);
      this.fx.ring(dest.x, dest.y, 44, 0x6ec8ff, 300, 4);
    }, (BLINK.out + BLINK.gap) * 1000);
    // la caméra ne recentre pas d'un coup : elle rejoint le mage en douceur
    this.stage.followMul = BLINK_CAMERA.follow;
    this.cameraT = BLINK_CAMERA.time;
  }

  private nova(): void {
    const pl = this.player;
    const spell = SPELLS.nova;
    this.fx.nova(pl.x, pl.y, spell.radius);
    this.stage.shake(120, 0.004);
    for (const m of this.mobsInRadius(pl.x, pl.y, spell.radius)) {
      this.damageMob(m, this.spellDamage(spell.dmgMul));
      if (m.alive && Math.random() < spell.stunChance) m.stun(spell.stunTime);
    }
  }

  private frost(x: number, y: number): void {
    const spell = SPELLS.frost;
    const disc = this.fx.flat('disc', 0x9fdcff, 0.25, false, 0.7);
    const edge = this.fx.flat('ring', 0xe6f7ff, 0.7, false, 0.75);
    edge.geometry = new RingGeometry(0.96, 1, 72);
    for (const m of [disc, edge]) {
      m.position.x = x;
      m.position.z = y;
      m.scale.set(spell.radius, spell.radius, 1);
    }
    this.zones.push({ x, y, r: spell.radius, left: spell.duration, tick: 0, damage: this.player.atk * spell.dmgMul, disc, edge });
    this.fx.ring(x, y, spell.radius, 0x9fdcff, 300, 8);
  }

  /** Assaut mental : instantané, sans projectile ; une onde psychique violette frappe autour de la cible. */
  private mindBlast(target: Mob): void {
    const spell = SPELLS.mind;
    const { x, y } = target;
    this.fx.psyLink(this.player.staffTip(), target.bodyPos());
    this.fx.psyBlast(x, y, target.bodyY, spell.radius);
    this.stage.shake(90, 0.003);
    // les mobs touchés passent en poursuite (Mob.hurt) : c'est le sort d'aggro
    for (const m of this.mobsInRadius(x, y, spell.radius)) {
      m.psyHit();
      this.fx.burst(m.x, m.bodyY, m.y, 0xb46cff, 8, 120, 380, 0.7);
      this.damageMob(m, this.spellDamage(spell.dmgMul));
    }
  }

  private mobsInRadius(x: number, y: number, r: number): Mob[] {
    return this.mobs.filter((m) => m.alive && Math.hypot(m.x - x, m.y - y) <= r + m.def.radius * 0.5);
  }

  // ---------------------------------------------------------------- dégâts

  private damageMob(mob: Mob, base: number): void {
    const crit = Math.random() < PLAYER.critChance;
    const dmg = Math.max(1, Math.round(base * (crit ? PLAYER.critMul : 1)));
    this.player.lastCombat = this.now;
    this.hud.number(mob.headPos(), String(dmg), crit ? 'crit' : 'mob');
    if (mob.hurt(dmg)) this.onKill(mob);
  }

  private onKill(mob: Mob): void {
    const pl = this.player;
    this.fx.burst(mob.x, mob.bodyY, mob.y, 0xc9a7ff, 22, 160, 550, 1);
    const xp = xpForKill(mob.xp, mob.level, pl.level);
    this.hud.number(mob.headPos(24), `+${xp} XP`, 'xp');
    const ups = pl.gainXp(xp);
    if (ups > 0) {
      this.fx.ring(pl.x, pl.y, 120, 0xffd34f, 600, 10);
      for (let i = 0; i < 50; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = rand(5, 40);
        this.fx.glow.emit({ x: pl.x + Math.cos(a) * d, y: rand(0, 20), z: pl.y + Math.sin(a) * d, vy: rand(80, 200), color: i % 2 ? 0xffd34f : 0xffffff, size: 18, life: rand(0.7, 1.1), drag: 1 });
      }
      this.hud.big(`NIVEAU ${pl.level} !`, '#ffd34f');
    }
    if (this.target === mob) this.selectTarget(null);
  }

  hitPlayer(mob: Mob, damage: number): void {
    const pl = this.player;
    if (pl.dead) return;
    const dmg = Math.max(1, Math.round(damage * rand(0.85, 1.15)));
    if (!CHEATS.infiniteHp) pl.hp -= dmg;
    pl.lastCombat = this.now;
    this.hud.number(new Vector3(pl.x, 90, pl.y), `-${dmg}`, 'player');
    // riposte automatique si on n'a rien ciblé (confort de farm)
    if (!this.target) this.selectTarget(mob);
    if (pl.hp <= 0) this.killPlayer();
  }

  private killPlayer(): void {
    const pl = this.player;
    pl.hp = 0;
    pl.dead = true;
    pl.deadT = PLAYER.respawnDelay;
    pl.xp = Math.max(0, Math.round(pl.xp - pl.xpNeeded * PLAYER.deathXpLoss));
    this.selectTarget(null);
    this.aiming = null;
    this.stage.shake(250, 0.008);
    this.hud.big('Vous êtes mort…\nRetour au camp', '#ff8080', 2600);
  }

  private respawnPlayer(): void {
    const pl = this.player;
    pl.dead = false;
    pl.x = CAMP.x + 40;
    pl.y = CAMP.y;
    pl.hp = pl.maxHp;
    pl.mp = pl.maxMp;
    this.stage.update(0, pl.x, pl.y, true);
    this.hud.fadeIn();
    this.fx.ring(pl.x, pl.y, 60, 0xffffff, 400);
  }

  // ---------------------------------------------------------------- boucle

  step(dt: number): void {
    this.now += dt;
    const pl = this.player;

    for (const id of Object.keys(this.cooldowns) as SpellId[]) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    pl.attackCd = Math.max(0, pl.attackCd - dt);
    if (this.cameraT > 0) {
      this.cameraT -= dt;
      if (this.cameraT <= 0) this.stage.followMul = 1;
    }

    if (pl.dead) {
      pl.deadT -= dt;
      if (pl.deadT <= 0) this.respawnPlayer();
    }

    // déplacement, par priorité : ZQSD (par rapport à la caméra) > clic au sol > approche pour un sort > approche de la cible
    const key = pl.dead ? { x: 0, y: 0 } : this.keys.moveDir();
    const b = this.stage.basis();
    let mx = b.rx * key.x - b.fx * key.y;
    let my = b.rz * key.x - b.fz * key.y;
    const t = this.target && this.target.alive ? this.target : null;
    if (this.target && !t) this.selectTarget(null);
    if (pl.dead) {
      this.moveTarget = null;
      this.pendingCast = null;
    }
    const toward = (x: number, y: number, stop: number): void => {
      const d = Math.hypot(x - pl.x, y - pl.y);
      if (d <= stop) return;
      mx = (x - pl.x) / d;
      my = (y - pl.y) / d;
    };
    if (mx !== 0 || my !== 0) {
      this.moveTarget = null;
      this.pendingCast = null;
    } else if (this.moveTarget) {
      toward(this.moveTarget.x, this.moveTarget.y, 4);
      if (mx === 0 && my === 0) this.moveTarget = null;
    } else if (t && this.pendingCast) toward(t.x, t.y, SPELLS[this.pendingCast].range - 15);
    else if (t && this.attacking) toward(t.x, t.y, PLAYER.attackRange - 20);

    // pause de lancement de sort : le perso reste sur place (ses ordres de déplacement restent en mémoire)
    if (this.castLockT > 0) {
      this.castLockT -= dt;
      mx = 0;
      my = 0;
    }
    pl.moving = mx !== 0 || my !== 0;
    if (pl.moving) {
      const want = PLAYER.speed * dt;
      const p = this.world.resolve(pl.x + mx * want, pl.y + my * want, PLAYER.radius);
      // bloqué contre un arbre en allant vers un clic : on abandonne au bout de 0,4 s
      const moved = Math.hypot(p.x - pl.x, p.y - pl.y);
      this.stuckT = moved < want * 0.2 ? this.stuckT + dt : 0;
      if (this.moveTarget && this.stuckT > 0.4) this.moveTarget = null;
      pl.x = p.x;
      pl.y = p.y;
    }

    // sort en attente : lancé dès que la cible est à portée
    if (t && this.pendingCast && Math.hypot(t.x - pl.x, t.y - pl.y) <= SPELLS[this.pendingCast].range) this.castSpell(this.pendingCast);

    // auto-attaque : un trait magique part du cristal du bâton
    if (t && this.attacking && !pl.dead && pl.attackCd <= 0 && Math.hypot(t.x - pl.x, t.y - pl.y) <= PLAYER.attackRange) {
      pl.attackCd = PLAYER.attackCooldown;
      pl.faceToward(t.x, t.y);
      const core = this.fx.glowSprite(0xffffff, 14);
      const halo = this.fx.glowSprite(0x3fd0ff, 40, 0.9);
      this.bolts.push({ core, halo, pos: pl.staffTip(), target: t, damage: this.spellDamage(1) });
    }

    pl.regen(dt, this.now);
    pl.updateView(dt, mx, my);

    this.updateZones(dt);
    for (const m of this.mobs) m.update(dt, this);
    this.separateMobs();
    this.updateBolts(dt);
    this.fx.update(dt);

    this.hover = this.pointer.over && !this.rotating ? this.pickMob(this.pointer.x, this.pointer.y) : null;
    this.stage.canvas.style.cursor = this.hover ? 'pointer' : this.aiming ? 'crosshair' : 'default';
    this.drawMarks(dt);

    const zone = this.world.zoneAt(pl.x, pl.y);
    if (zone !== this.zone) {
      this.zone = zone;
      this.hud.zone(ZONE_NAMES[zone]);
    }

    this.stage.update(dt, pl.x, pl.y);
    this.stage.render();
    this.hud.update(dt);
  }

  private updateZones(dt: number): void {
    for (const m of this.mobs) m.speedMul = 1;
    for (const z of this.zones) {
      z.left -= dt;
      z.tick -= dt;
      const inside = this.mobsInRadius(z.x, z.y, z.r);
      for (const m of inside) m.speedMul = Math.min(m.speedMul, 1 - SPELLS.frost.slow);
      if (z.tick <= 0) {
        z.tick = 0.5;
        for (const m of inside) this.damageMob(m, z.damage * 0.5);
      }
      const fade = Math.min(1, z.left / 0.6);
      const pulse = 0.5 + Math.sin(this.now * 4) * 0.5;
      (z.disc.material as MeshBasicMaterial).opacity = (0.22 + 0.08 * pulse) * fade;
      (z.edge.material as MeshBasicMaterial).opacity = 0.75 * fade;
      // flocons qui tombent dans la zone
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * z.r;
        this.fx.glow.emit({ x: z.x + Math.cos(a) * d, y: rand(50, 90), z: z.y + Math.sin(a) * d, vx: rand(-8, 8), vy: rand(-45, -25), color: 0xdff4ff, size: rand(6, 10), life: 1.4, alpha: 0.9 * fade });
      }
    }
    this.zones = this.zones.filter((z) => {
      if (z.left > 0) return true;
      z.edge.geometry.dispose();
      this.fx.dispose(z.disc);
      this.fx.dispose(z.edge);
      return false;
    });
  }

  private separateMobs(): void {
    const ms = this.mobs.filter((m) => m.state === 'chase');
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) ms[i].separate(ms[j]);
  }

  private updateBolts(dt: number): void {
    this.bolts = this.bolts.filter((b) => {
      const target = b.target.bodyPos();
      const dir = target.clone().sub(b.pos);
      const d = dir.length();
      const step = PLAYER.boltSpeed * dt;
      const end = (): false => {
        this.fx.dispose(b.core);
        this.fx.dispose(b.halo);
        return false;
      };
      if (!b.target.alive) return end();
      if (d <= step + 6) {
        this.fx.burst(target.x, target.y, target.z, 0x9fefff, 12, 150, 300, 0.7);
        this.fx.burst(target.x, target.y, target.z, 0xffffff, 6, 90, 220, 0.5);
        this.damageMob(b.target, b.damage);
        return end();
      }
      b.pos.addScaledVector(dir, step / d);
      b.core.position.copy(b.pos);
      b.halo.position.copy(b.pos);
      for (let i = 0; i < 2; i++) {
        this.fx.glow.emit({ x: b.pos.x + rand(-2, 2), y: b.pos.y + rand(-2, 2), z: b.pos.z + rand(-2, 2), color: i ? 0xffffff : 0x5fe3ff, size: 16, life: 0.26 });
      }
      return true;
    });
  }

  /** Repères au sol : cible, survol, portée et zone du sort en cours de visée. */
  private drawMarks(dt: number): void {
    this.markT += dt;
    const place = (ring: Mesh, m: Mob | null, pulse: boolean): void => {
      ring.visible = !!m;
      if (!m) return;
      const r = m.def.radius * 2 * m.def.scale * 1.3 * (pulse ? 1 + Math.sin(this.markT * 6) * 0.08 : 1);
      ring.position.x = m.x;
      ring.position.z = m.y;
      ring.scale.set(r, r, 1);
    };
    place(this.hoverRing, this.hover && this.hover !== this.target ? this.hover : null, false);
    place(this.targetRing, this.target, true);
    (this.targetRing.material as MeshBasicMaterial).color.setHex(this.attacking ? COLORS.target : 0xffffff);

    const aiming = this.aiming && !this.player.dead ? SPELLS[this.aiming] : null;
    const g = aiming ? this.groundUnderPointer() : null;
    for (const m of [this.rangeRing, this.aimDisc, this.aimEdge]) m.visible = !!g;
    if (aiming && g) {
      const pl = this.player;
      this.rangeRing.position.set(pl.x, 1.2, pl.y);
      this.rangeRing.scale.set(aiming.range, aiming.range, 1);
      const a = this.clampToRange(g, aiming.range);
      const r = aiming.radius || 22;
      for (const m of [this.aimDisc, this.aimEdge]) {
        m.position.x = a.x;
        m.position.z = a.y;
        m.scale.set(r, r, 1);
      }
    }
  }
}
