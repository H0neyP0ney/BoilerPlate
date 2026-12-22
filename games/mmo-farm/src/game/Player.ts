import {
  AlwaysStencilFunc,
  GreaterDepth,
  KeepStencilOp,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  type Scene,
  Light,
  type Object3D,
  Vector3,
} from 'three';
import { PLAYER } from '../config';
import { CLASSES, type ClassId } from '../data/classes';
import { MAX_LEVEL, playerStats, xpToNext } from '../data/progression';
import { DEF_K, type GearSlot, gearTotals } from '../data/gear';
import { DASH, NOVA_CAST } from '../data/spells';
import { buildBlade, buildMage, type MageModel, STAFF_FLAME } from '../render/models';
import { angleDiff } from '../util';
import { STEP } from './World';

/** Durées (s) de l'animation de téléportation : disparition, invisible (l'éclair passe), réapparition. */
export const BLINK = { out: 0.12, gap: 0.12, in: 0.16 } as const;

/** Vitesse de rotation du mage vers sa direction (radians / s). */
const TURN_SPEED = 14;

/** Animation des membres : cadence de marche (rad / s), amplitudes (rad), durée du geste de sort (s). */
const ANIM = { stride: 11, leg: 0.75, knee: 1.1, arm: 0.6, staffArm: 0.2, cast: 0.42 } as const;

/** Blade : durée d'un coup d'épée (s) et vitesse de rotation de la tornade (rad / s). */
const BLADE_ANIM = { swing: 0.4, spin: 17 } as const;

/**
 * Coup de sabre (progression k de 0 à 1) : armé jusqu'à `windup`, frappe rapide jusqu'à `strike`, pose tenue puis
 * retour en garde à partir de `release`. Le moment du coup (arc, dégâts) tombe au milieu de la frappe.
 */
export const SWING = { windup: 0.32, strike: 0.55, release: 0.7 } as const;
/** Instant du coup dans l'animation (s) : milieu de la frappe. */
export const SWING_HIT = BLADE_ANIM.swing * (SWING.windup + SWING.strike) / 2;

const MODELS: Record<ClassId, () => MageModel> = { mage: buildMage, blade: buildBlade };

/** Le mage du joueur : stats, état et modèle 3D. Position au sol : (x, y) du plan = (x, z) en 3D. */
export class Player {
  x: number;
  y: number;
  /** Perso d'un autre joueur du groupe : position reçue (le modèle y glisse) et dernier état reçu (s de jeu). */
  netX = 0;
  netY = 0;
  netZ = 0;
  /** En l'air (perso d'un autre joueur : reçu avec son état). */
  netAir = false;
  lastSeen = 0;
  level = 1;
  xp = 0;
  maxHp = 0;
  maxMp = 0;
  atk = 0;
  /** Or et potions de vie (son propre perso : mémorisés, voir `Game.saveBag`). */
  gold = 0;
  potions = 0;
  /** Objets d'équipement dans le sac (ids de `data/gear.ts`, dans l'ordre des cases) et objets portés. */
  items: string[] = [];
  equip: Partial<Record<GearSlot, string>> = {};
  /** Défense (équipement) : part des dégâts subis retirée = def / (def + DEF_K). */
  def = 0;
  /** Vitesse de déplacement (équipement : bottes) : 1 = normale. */
  speedMul = 1;
  hp = 0;
  mp = 0;
  dead = false;
  deadT = 0;
  /** Dernier coup donné ou reçu (secondes de jeu). */
  lastCombat = -99;
  attackCd = 0;
  /** Élan après un Blink (s restantes) : vitesse bonus et paillettes (voir `BLINK_HASTE`). */
  hasteT = 0;
  moving = false;
  /** Direction du regard (radians, 0 = vers +z / le sud). */
  private facing = 0;
  private wantFacing = 0;
  private walkT = 0;
  /** Animation de téléportation en cours (s écoulées), -1 = aucune. */
  private blinkT = -1;
  /** Point de départ de la téléportation : le modèle y reste le temps de disparaître. */
  private blinkFrom = { x: 0, y: 0 };
  private deathK = 0;
  /** Hauteur des pieds (0 = le sol ; plus haut sur un décor ou en l'air) et vitesse verticale. */
  z = 0;
  private vz = 0;
  /** Dessus sur lequel le perso tient (0 = le sol), mis à jour par le jeu. */
  floor = 0;
  /** Temps restant pour sauter après avoir quitté un bord (PLAYER.coyoteTime). */
  private coyote = 0;
  /** Écrasement à l'atterrissage (1 → 0). */
  private squash = 0;
  /** Temps d'animation, poids de la marche et du saut (fondus 0 → 1), geste de sort restant (s). */
  private animT = 0;
  private walkW = 0;
  private airW = 0;
  private castT = 0;
  /** Arcane Nova : temps écoulé depuis le début de la préparation (-1 = pas en cours). */
  private novaT = -1;
  /** Blade : coup d'épée en cours (s restantes) et main qui frappe (0 = gauche, 1 = droite, en alternance). */
  private swingT = 0;
  private swingSide = 0;
  /** Blade : tornade (s restantes), angle de rotation du corps et poids de la pose bras écartés. */
  private spinT = 0;
  private spinA = 0;
  private spinW = 0;
  /** Blade : ruée en cours (s écoulées, -1 = aucune) et son départ (le modèle glisse jusqu'à la position). */
  private dashT = -1;
  private dashFrom = { x: 0, y: 0 };
  model: MageModel;

  /**
   * `id` : id réseau du joueur (« local » hors ligne), `name` : nom affiché.
   * `remote` : perso d'un autre joueur, piloté par l'état reçu.
   */
  constructor(
    scene: Scene,
    x: number,
    y: number,
    readonly id = 'local',
    public name = 'Mage',
    readonly remote = false,
    public cls: ClassId = 'mage',
  ) {
    this.x = this.netX = x;
    this.y = this.netY = y;
    this.model = MODELS[cls]();
    this.addXray();
    scene.add(this.model.root);
    this.scene = scene;
    this.recompute();
    this.hp = this.maxHp;
    this.mp = this.maxMp;
  }

  private readonly scene: Scene;

  /** Change de classe : nouveau modèle, nouvelles stats (niveau et XP gardés, PV et mana au même pourcentage). */
  setClass(cls: ClassId): void {
    if (cls === this.cls) return;
    const hpK = this.maxHp ? this.hp / this.maxHp : 1;
    const mpK = this.maxMp ? this.mp / this.maxMp : 1;
    this.cls = cls;
    this.model.root.removeFromParent();
    this.model = MODELS[cls]();
    this.addXray();
    this.scene.add(this.model.root);
    this.swingT = this.spinT = this.spinA = this.spinW = 0;
    this.dashT = -1;
    this.recompute();
    this.hp = this.maxHp * hpK;
    this.mp = this.maxMp * mpK;
  }

  /**
   * Silhouette bleue du mage visible à travers le décor (arbres, maisons) : le mage écrit 1 dans le stencil là où il
   * est visible ; une copie bleue est dessinée là où il est caché (profondeur plus grande) et pas déjà visible.
   */
  private addXray(): void {
    const xray = new MeshBasicMaterial({
      color: 0x6ec8ff,
      transparent: true,
      opacity: 0.45,
      depthFunc: GreaterDepth,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: KeepStencilOp,
    });
    for (const m of this.model.materials) {
      Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp });
    }
    const meshes: Mesh[] = [];
    this.model.root.traverse((o) => {
      // la flamme du bâton (MeshBasicMaterial additif) n'a pas de silhouette
      if (o instanceof Mesh && !(o.material instanceof MeshBasicMaterial)) meshes.push(o);
    });
    for (const mesh of meshes) {
      mesh.renderOrder = 5;
      const ghost = new Mesh(mesh.geometry, xray);
      ghost.renderOrder = 6;
      ghost.position.copy(mesh.position);
      ghost.rotation.copy(mesh.rotation);
      ghost.scale.copy(mesh.scale);
      mesh.parent!.add(ghost);
    }
  }

  /**
   * Rémanence : copie du mage dans sa pose actuelle, en silhouette bleue translucide (sans ombre),
   * placée en (x, y). Partage les géométries ; le matériau renvoyé pilote l'opacité.
   */
  afterimage(x: number, y: number, color = 0x5fb8ff, z = this.z): { root: Object3D; mat: MeshBasicMaterial } {
    // translucide mais opaque à lui-même (depthWrite) : une silhouette bleue uniforme, sans pièces qui se cumulent
    const mat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: true });
    const root = this.model.root.clone(true);
    const drop: Object3D[] = [];
    root.traverse((o) => {
      if (o instanceof Light || (o instanceof Mesh && o.renderOrder !== 5)) drop.push(o);
      else if (o instanceof Mesh) {
        o.material = mat;
        o.castShadow = false;
        o.renderOrder = 8;
      }
    });
    for (const o of drop) o.removeFromParent();
    root.position.set(x, z, y);
    root.visible = true;
    return { root, mat };
  }

  /** Cristal du bâton (départ des sorts), en coordonnées 3D du monde. */
  staffTip(): Vector3 {
    this.model.root.updateMatrixWorld(true);
    return this.model.tip.getWorldPosition(new Vector3());
  }

  recompute(): void {
    const s = playerStats(this.level);
    const c = CLASSES[this.cls];
    this.maxHp = Math.round(s.maxHp * c.hpMul);
    this.maxMp = Math.round(s.maxMp * c.mpMul);
    this.atk = Math.round(s.atk * c.atkMul);
    // équipement porté : ajouté aux stats de la classe
    const g = gearTotals(this.equip);
    this.maxHp += g.hp;
    this.maxMp += g.mp;
    this.atk += g.atk;
    this.def = g.def;
    this.speedMul = 1 + g.speed / 100;
    this.hp = Math.min(this.hp, this.maxHp);
    this.mp = Math.min(this.mp, this.maxMp);
  }

  /** Part des dégâts subis retirée par la défense (0 à 1). */
  get guard(): number {
    return this.def / (this.def + DEF_K);
  }

  get xpNeeded(): number {
    return xpToNext(this.level);
  }

  /** Ajoute de l'XP ; renvoie le nombre de niveaux gagnés. */
  gainXp(amount: number): number {
    if (this.level >= MAX_LEVEL) return 0;
    this.xp += amount;
    let ups = 0;
    while (this.level < MAX_LEVEL && this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level++;
      ups++;
    }
    if (ups > 0) {
      this.recompute();
      this.hp = this.maxHp;
      this.mp = this.maxMp;
    }
    return ups;
  }

  get airborne(): boolean {
    if (this.remote) return this.netAir;
    return this.z > this.floor + 0.5 || this.vz > 0;
  }

  /** Vitesse verticale (négative en tombant). */
  get fallSpeed(): number {
    return this.vz;
  }

  /** Remet au sol (réapparition). */
  resetHeight(): void {
    this.z = this.floor = this.vz = 0;
  }

  /** Saute (seulement depuis le sol). */
  jump(): boolean {
    if (this.dead || this.blinkT >= 0) return false;
    // en l'air : seulement juste après avoir quitté un bord en tombant (coyote time), jamais en pleine montée
    if (this.airborne && (this.coyote <= 0 || this.vz > 0)) return false;
    this.coyote = 0;
    this.vz = PLAYER.jumpSpeed;
    this.squash = -0.6;
    return true;
  }

  /**
   * Saut et chute sur le dessus `floor` (sol ou décor) : une petite marche se monte d'un coup, un vide fait tomber.
   * Renvoie la vitesse de chute à l'atterrissage (0 : pas d'atterrissage cette image).
   */
  updateJump(dt: number, floor: number): number {
    this.floor = floor;
    if (this.vz <= 0 && this.z < floor) this.z = floor; // marche montante (au plus STEP, voir World.floorAt)
    // descente d'une pente (collines) : on reste collé au sol au lieu de tomber par petits sauts
    if (this.vz <= 0 && this.coyote >= PLAYER.coyoteTime && this.z > floor && this.z - floor < STEP) this.z = floor;
    if (this.z <= floor && this.vz <= 0) {
      this.vz = 0;
      this.coyote = PLAYER.coyoteTime;
      return 0;
    }
    this.coyote -= dt;
    this.vz -= PLAYER.gravity * dt;
    this.z += this.vz * dt;
    // en montée, on traverse : on ne se pose sur un dessus (branche, feuillage, toit) qu'en retombant
    if (this.z > floor || this.vz > 0) return 0;
    const impact = -this.vz;
    this.z = floor;
    this.vz = 0;
    this.squash = Math.min(1, impact / PLAYER.jumpSpeed);
    return impact;
  }

  /**
   * Geste d'Arcane Nova : le mage se grandit, lève le bâton à deux mains au-dessus de la tête pendant
   * `NOVA_CAST.windup`, puis l'abat au sol en fléchissant (l'explosion part à cet instant).
   */
  novaPose(): void {
    if (this.cls === 'blade') return this.castPose();
    this.castT = 0;
    this.novaT = 0;
  }

  /** Geste de sort : le bâton se lève vers l'avant puis redescend (Blade : un coup d'épée). */
  castPose(): void {
    if (this.cls === 'blade') this.slash();
    else this.castT = ANIM.cast;
  }

  /** Blade : coup d'une épée, en alternant les mains ; renvoie la main (0 = gauche, 1 = droite). */
  slash(): number {
    this.swingSide = 1 - this.swingSide;
    this.swingT = BLADE_ANIM.swing;
    return this.swingSide;
  }

  /** Blade : tourne sur lui-même pendant `time` s (tornade). */
  startSpin(time: number): void {
    this.spinT = time;
  }

  /** Temps de tornade restant (s). */
  get spinLeft(): number {
    return Math.max(0, this.spinT);
  }

  get spinning(): boolean {
    return this.spinT > 0;
  }

  /** Blade : ruée (la position a déjà changé : le modèle glisse depuis le départ en DASH.time). */
  startDash(fromX: number, fromY: number): void {
    this.dashT = 0;
    this.dashFrom = { x: fromX, y: fromY };
  }

  /** Bout de l'épée qui frappe (Blade), en coordonnées 3D du monde. */
  swordTip(side = this.swingSide): Vector3 {
    this.model.root.updateMatrixWorld(true);
    const g = side === 1 ? this.model.rig.staff : (this.model.rig.offhand ?? this.model.rig.staff);
    return g.localToWorld(new Vector3(0, 46, 1.6));
  }

  /** Direction du regard (radians). */
  get facingAngle(): number {
    return this.facing;
  }

  /** Regard voulu (perso d'un autre joueur : regard reçu). */
  setFacing(angle: number): void {
    this.wantFacing = angle;
  }

  /** Retire le modèle de la scène (joueur parti). */
  remove(): void {
    this.model.root.removeFromParent();
  }

  /** Se tourne vers un point du plan. */
  faceToward(x: number, y: number): void {
    if (Math.hypot(x - this.x, y - this.y) > 2) this.wantFacing = Math.atan2(x - this.x, y - this.y);
  }

  /** Régénération : lente en combat, rapide hors combat. */
  regen(dt: number, now: number): void {
    if (this.dead) return;
    const calm = now - this.lastCombat > PLAYER.combatTime;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * (calm ? 0.06 : 0.004) * dt);
    this.mp = Math.min(this.maxMp, this.mp + this.maxMp * (calm ? 0.08 : 0.015) * dt);
  }

  /**
   * Téléportation : la position change tout de suite (jeu, collisions), seul l'affichage est animé :
   * le mage s'efface sur place, reste invisible un instant, puis réapparaît à l'arrivée.
   */
  startBlink(fromX: number, fromY: number): void {
    this.blinkT = 0;
    this.blinkFrom = { x: fromX, y: fromY };
  }

  /** `mx`, `my` : direction de déplacement de l'image (0 si immobile). */
  updateView(dt: number, mx: number, my: number): void {
    if (mx !== 0 || my !== 0) this.wantFacing = Math.atan2(mx, my);
    this.facing += angleDiff(this.facing, this.wantFacing) * Math.min(1, TURN_SPEED * dt);
    const walking = this.moving && !this.airborne && !this.dead;
    if (walking) this.walkT += dt * ANIM.stride;
    this.squash += (0 - this.squash) * Math.min(1, dt * 12);
    // téléportation : 1 = normal, 0 = invisible ; le mage s'amincit et s'étire en disparaissant
    let k = 1;
    let px = this.x;
    let py = this.y;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const t = this.blinkT;
      if (t < BLINK.out) {
        k = 1 - t / BLINK.out;
        px = this.blinkFrom.x;
        py = this.blinkFrom.y;
      } else if (t < BLINK.out + BLINK.gap) k = 0;
      else if (t < BLINK.out + BLINK.gap + BLINK.in) k = (t - BLINK.out - BLINK.gap) / BLINK.in;
      else this.blinkT = -1;
    }
    // ruée du Blade : le modèle file du départ à l'arrivée, penché en avant
    if (this.dashT >= 0) {
      this.dashT += dt;
      const u = Math.min(1, this.dashT / DASH.time);
      const e = 1 - (1 - u) * (1 - u);
      px = this.dashFrom.x + (this.x - this.dashFrom.x) * e;
      py = this.dashFrom.y + (this.y - this.dashFrom.y) * e;
      if (u >= 1) this.dashT = -1;
    }
    // tornade : le corps tourne ; à la fin, il finit son tour avant de s'arrêter face à sa direction
    if (this.spinT > 0 || this.spinA > 0) {
      this.spinT = Math.max(0, this.spinT - dt);
      const next = this.spinA + BLADE_ANIM.spin * dt;
      const full = Math.PI * 2;
      this.spinA = this.spinT <= 0 && Math.floor(next / full) > Math.floor(this.spinA / full) ? 0 : next;
    }
    this.deathK += ((this.dead ? 1 : 0) - this.deathK) * Math.min(1, dt * 8);
    const { root, body } = this.model;
    root.position.set(px, this.z, py);
    root.rotation.y = this.facing + this.spinA;
    root.visible = k > 0.01;
    // saut : étiré au départ (squash < 0), écrasé à l'atterrissage (squash > 0)
    const sq = this.squash * 0.18;
    body.scale.set(Math.max(0.01, k) * (1 + sq), (1 + (1 - k) * 0.6) * (1 - sq), Math.max(0.01, k) * (1 + sq));
    // mort : couché sur le dos
    body.rotation.x = -this.deathK * Math.PI * 0.45;
    if (this.cls === 'blade') this.animateBlade(dt, walking);
    else this.animateLimbs(dt, walking);
  }

  /** Corps et jambes, communs aux classes : rebond, balancier alterné, genoux pliés, jambes repliées en l'air. */
  private animateBody(w: number, a: number, idle: number, t: number): void {
    const r = this.model.rig;
    const sp = Math.sin(this.walkT);
    const cp = Math.cos(this.walkT);
    this.model.body.position.y = Math.abs(sp) * 1.8 * w;
    this.model.body.rotation.z = sp * 0.04 * w;
    r.hips.rotation.y = sp * 0.12 * w;
    r.torso.scale.y = 1 + Math.sin(t * 2.4) * 0.025 * idle;
    r.legs[0].rotation.x = -sp * ANIM.leg * w - 0.45 * a;
    r.legs[1].rotation.x = sp * ANIM.leg * w - 0.25 * a;
    r.knees[0].rotation.x = Math.max(0, -cp) * ANIM.knee * w + 0.15 * w + 1.0 * a;
    r.knees[1].rotation.x = Math.max(0, cp) * ANIM.knee * w + 0.15 * w + 0.7 * a;
  }

  /**
   * Blade : garde (épées pointées vers l'avant), course (bras et lames en arrière, façon ninja), coups d'épée
   * alternés (bras levé puis frappe en travers), tornade (bras à l'horizontale, lames tendues), ruée (penché).
   */
  private animateBlade(dt: number, walking: boolean): void {
    const r = this.model.rig;
    const t = (this.animT += dt);
    const blend = (cur: number, want: number, speed: number): number => cur + (want - cur) * Math.min(1, dt * speed);
    const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
    const w = (this.walkW = blend(this.walkW, walking ? 1 : 0, 10));
    const a = (this.airW = blend(this.airW, this.airborne ? 1 : 0, 14));
    const spin = (this.spinW = blend(this.spinW, this.spinT > 0 ? 1 : 0, 14));
    const dash = this.dashT >= 0 ? 1 : 0;
    const idle = (1 - w) * (1 - a) * (1 - spin);
    const sp = Math.sin(this.walkT);
    this.animateBody(w * (1 - spin), a, idle, t);

    // coup de sabre : a = armé (0 → 1), st = frappe (0 → 1), pw = poids de la pose (retour en garde à la fin)
    let pw = 0;
    let arm = 0;
    let st = 0;
    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt);
      const k = 1 - this.swingT / BLADE_ANIM.swing;
      const ease = (x: number): number => x * x * (3 - 2 * x);
      arm = ease(Math.min(1, k / SWING.windup));
      st = k < SWING.windup ? 0 : ease(Math.min(1, (k - SWING.windup) / (SWING.strike - SWING.windup)));
      pw = k < SWING.release ? 1 : ease(1 - (k - SWING.release) / (1 - SWING.release));
    }
    // côté qui frappe : +1 = gauche du perso (+x), -1 = droite
    const hs = this.swingSide === 0 ? 1 : -1;
    // buste : tourné vers l'arrière du bras armé, puis il pivote d'un coup et passe de l'autre côté ; penché à la frappe
    const twist = (hs * 0.75 * arm * (1 - st) - hs * 0.55 * st) * pw;
    this.model.body.position.z = 5 * st * pw + 3 * dash;

    r.torso.rotation.y = -sp * 0.2 * w * (1 - pw) + twist;
    r.torso.rotation.x = 0.14 * w + (0.08 * arm + 0.22 * st) * pw + 0.45 * dash + 0.1 * spin;
    r.hips.rotation.y += twist * 0.35;
    r.head.rotation.x = -0.1 * w - 0.25 * dash - 0.1 * st * pw + Math.sin(t * 1.2) * 0.03 * idle;
    r.head.rotation.y = -r.torso.rotation.y * 0.7;
    r.head.rotation.z = 0;

    const swords = [r.offhand ?? r.staff, r.staff];
    for (const side of [0, 1]) {
      const s = side === 0 ? 1 : -1;
      // garde au repos, course (bras en arrière, lames vers l'arrière et le bas), en l'air (bras écartés)
      let ax = mix(-0.4 + Math.sin(t * 1.6 + side) * 0.05, 0.85 + sp * 0.15 * s, w) + 0.9 * dash;
      let az = s * (0.32 + 0.18 * w + 0.55 * a);
      let ex = mix(-0.75, -0.25, w);
      const pitch = mix(1.05, -2.3, w) - 1.6 * dash; // inclinaison de la lame dans le monde (0 = vers le haut, π/2 = vers l'avant)
      let rel = pitch - (ax + ex);
      let roll = s * mix(0.3, 0.12, w);
      if (pw > 0) {
        if (side === this.swingSide) {
          // bras tendu, lame dans son prolongement : armé haut et en dehors, puis taille en diagonale jusqu'en bas
          // de l'autre côté (avec ax ≈ -π/2, az fait tourner le bras à l'horizontale)
          const wx = -2.35;
          const wz = s * 0.85;
          const fx = -0.8;
          const fz = -s * 0.75;
          const px = mix(mix(ax, wx, arm), fx, st);
          const pz = mix(mix(az, wz, arm), fz, st);
          ax = mix(ax, px, pw);
          az = mix(az, pz, pw);
          ex = mix(ex, -0.35 * (1 - st) - 0.05, pw);
          rel = mix(rel, Math.PI - 0.15, pw);
          roll = mix(roll, -s * 0.4, pw);
        } else {
          // l'autre bras recule, lame vers l'arrière, pour l'équilibre
          ax = mix(ax, 0.5, pw * 0.8);
          az = mix(az, s * 0.7, pw * 0.8);
          ex = mix(ex, -0.6, pw * 0.8);
          rel = mix(rel, -1.8, pw * 0.8);
        }
      }
      // tornade : bras tendus à l'horizontale, lames dans le prolongement
      ax = mix(ax, 0, spin);
      az = mix(az, s * 1.5, spin);
      ex = mix(ex, 0, spin);
      rel = mix(rel, Math.PI, spin);
      roll = mix(roll, s * 0.15, spin);
      r.arms[side].rotation.set(ax, 0, az);
      r.elbows[side].rotation.x = ex;
      swords[side].rotation.x = rel;
      swords[side].rotation.z = roll;
    }

    // queue de cheval et écharpe : traînent derrière en courant et en tournant, ondulent
    const drag = Math.min(1, w + spin + dash);
    r.tails.forEach((chain, side) => {
      chain.forEach((seg, i) => {
        const wave = Math.sin(t * (2.4 + side) - i * 0.9 + side) * (0.07 + 0.12 * drag) + Math.sin(this.walkT * 2 - i * 0.8) * 0.1 * w;
        seg.rotation.x = (i === 0 ? 0.5 - side * 0.15 : 0.08) + (i === 0 ? 0.55 : 0.12) * drag + 0.1 * a + wave;
        seg.rotation.z = (i === 0 && side ? -0.15 : 0) + sp * 0.06 * w + Math.sin(t * 3 + i) * 0.05 * spin;
      });
    });
  }

  /** Marche (jambes, genoux, bras opposés), repos (respiration), geste de sort, saut (jambes repliées). */
  private animateLimbs(dt: number, walking: boolean): void {
    const r = this.model.rig;
    const t = (this.animT += dt);
    const blend = (cur: number, want: number, speed: number): number => cur + (want - cur) * Math.min(1, dt * speed);
    const w = (this.walkW = blend(this.walkW, walking ? 1 : 0, 10));
    const a = (this.airW = blend(this.airW, this.airborne ? 1 : 0, 14));
    const idle = (1 - w) * (1 - a);
    const sp = Math.sin(this.walkT);
    const cp = Math.cos(this.walkT);
    // geste de sort : montée rapide, puis redescente
    let c = 0;
    if (this.castT > 0) {
      this.castT = Math.max(0, this.castT - dt);
      const k = 1 - this.castT / ANIM.cast;
      c = k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75;
      c = c * c * (3 - 2 * c);
    }

    // Arcane Nova : `up` = bâton levé (monte pendant la préparation, retombe d'un coup), `slam` = coup au sol
    let up = 0;
    let slam = 0;
    if (this.novaT >= 0) {
      this.novaT += dt;
      const smooth = (x: number): number => x * x * (3 - 2 * x);
      if (this.novaT < NOVA_CAST.windup) up = smooth(this.novaT / NOVA_CAST.windup);
      else {
        const q = (this.novaT - NOVA_CAST.windup) / NOVA_CAST.recover;
        if (q >= 1) this.novaT = -1;
        else {
          up = Math.max(0, 1 - q / 0.15);
          slam = q < 0.15 ? q / 0.15 : smooth(1 - (q - 0.15) / 0.85);
        }
      }
    }

    // corps : rebond à chaque pas, se penche en avant en marchant et en lançant
    this.model.body.position.y = Math.abs(sp) * 1.8 * w + 2.5 * up - 3.5 * slam;
    this.model.body.rotation.z = sp * 0.04 * w;
    r.hips.rotation.y = sp * 0.12 * w;
    r.torso.rotation.y = -sp * 0.2 * w;
    r.torso.rotation.x = 0.08 * w + 0.12 * c - 0.24 * up + 0.42 * slam;
    r.torso.scale.y = 1 + Math.sin(t * 2.4) * 0.025 * idle;
    r.head.rotation.x = -0.06 * w - 0.08 * c + Math.sin(t * 1.2) * 0.03 * idle - 0.3 * up + 0.12 * slam;
    r.head.rotation.z = Math.sin(t * 1.3) * 0.05 * idle;
    r.head.rotation.y = r.torso.rotation.y * -0.5;

    // jambes : balancier alterné, genou plié pendant que la jambe revient vers l'avant ; repliées en l'air
    r.legs[0].rotation.x = -sp * ANIM.leg * w - 0.45 * a - 0.5 * slam;
    r.legs[1].rotation.x = sp * ANIM.leg * w - 0.25 * a - 0.35 * slam;
    r.knees[0].rotation.x = Math.max(0, -cp) * ANIM.knee * w + 0.15 * w + 1.0 * a + 0.95 * slam;
    r.knees[1].rotation.x = Math.max(0, cp) * ANIM.knee * w + 0.15 * w + 0.7 * a + 0.7 * slam;

    // bras : le gauche balance à l'opposé de la jambe gauche et se tend pendant un sort, le droit tient le bâton
    const sway = Math.sin(t * 1.6) * 0.05 * idle;
    r.arms[0].rotation.x = sp * ANIM.arm * w + sway - 0.8 * c - 2.6 * up - 1.0 * slam;
    r.arms[0].rotation.z = 0.22 + 0.7 * a + 0.35 * c - 0.3 * up + 0.3 * slam;
    r.elbows[0].rotation.x = -0.3 - 0.25 * w - 0.4 * c - 0.2 * up;
    r.arms[1].rotation.x = -0.25 - sp * ANIM.staffArm * w - sway - 1.25 * c - 2.3 * up - 1.1 * slam;
    r.arms[1].rotation.z = -0.4 - 0.5 * a - 0.15 * c + 0.75 * up;
    r.elbows[1].rotation.x = -1.0 + 0.75 * c + 0.7 * up + 0.7 * slam;
    // le bâton reste vertical dans la main, et pointe vers l'avant pendant le sort
    r.staff.rotation.x = -(r.arms[1].rotation.x + r.elbows[1].rotation.x) + 0.55 * c + 0.5 * slam;
    r.staff.rotation.z = 0.32;

    // longues mèches : traînent derrière en marchant (vague qui descend le long des segments), flottent en l'air
    r.tails.forEach((chain, side) => {
      const s = side === 0 ? 1 : -1;
      chain.forEach((seg, i) => {
        const wave = Math.sin(t * 2.2 - i * 0.9 + side) * (0.06 + 0.1 * w) + Math.sin(this.walkT * 2 - i * 0.8) * 0.12 * w;
        seg.rotation.x = (i === 0 ? 0.18 : 0.03) + (i === 0 ? 0.12 : 0.04) * w + 0.08 * a + wave * 0.7;
        seg.rotation.z = (i === 0 ? s * 0.1 : 0) + sp * 0.05 * w;
      });
    });

    const orb = this.model.body.getObjectByName('crystal');
    const charge = Math.max(c, up * 1.6, slam);
    if (orb) orb.scale.setScalar(1 + Math.sin(t * 4) * 0.06 + 0.25 * charge);
    // flamme bleue : chaque cône vacille à son rythme, grandit pendant un sort ; la lumière suit
    this.model.flame.forEach((f, i) => {
      const k = 1 + Math.sin(t * (11 + i * 4) + i) * 0.14 + Math.sin(t * (23 + i * 7)) * 0.08 + 0.6 * charge;
      f.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      f.rotation.y = t * (2 + i);
      f.rotation.z = Math.sin(t * 5 + i) * 0.12 - r.staff.rotation.z * 0.6;
    });
    this.model.light.intensity = STAFF_FLAME.intensity * (0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29) * 0.07 + 0.8 * charge);
  }
}
