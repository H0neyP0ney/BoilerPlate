import {
  AlwaysStencilFunc,
  GreaterDepth,
  KeepStencilOp,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  type Scene,
  Vector3,
} from 'three';
import { PLAYER } from '../config';
import { MAX_LEVEL, playerStats, xpToNext } from '../data/progression';
import { buildMage, type MageModel } from '../render/models';
import { angleDiff } from '../util';

/** Durées (s) de l'animation de téléportation : disparition, invisible (l'éclair passe), réapparition. */
export const BLINK = { out: 0.12, gap: 0.12, in: 0.16 } as const;

/** Vitesse de rotation du mage vers sa direction (radians / s). */
const TURN_SPEED = 14;

/** Le mage du joueur : stats, état et modèle 3D. Position au sol : (x, y) du plan = (x, z) en 3D. */
export class Player {
  x: number;
  y: number;
  level = 1;
  xp = 0;
  maxHp = 0;
  maxMp = 0;
  atk = 0;
  hp = 0;
  mp = 0;
  dead = false;
  deadT = 0;
  /** Dernier coup donné ou reçu (secondes de jeu). */
  lastCombat = -99;
  attackCd = 0;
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
  readonly model: MageModel;

  constructor(scene: Scene, x: number, y: number) {
    this.x = x;
    this.y = y;
    this.model = buildMage();
    this.addXray();
    scene.add(this.model.root);
    this.recompute();
    this.hp = this.maxHp;
    this.mp = this.maxMp;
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
      if (o instanceof Mesh) meshes.push(o);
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

  /** Cristal du bâton (départ des sorts), en coordonnées 3D du monde. */
  staffTip(): Vector3 {
    this.model.root.updateMatrixWorld(true);
    return this.model.tip.getWorldPosition(new Vector3());
  }

  recompute(): void {
    const s = playerStats(this.level);
    this.maxHp = s.maxHp;
    this.maxMp = s.maxMp;
    this.atk = s.atk;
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
    this.walkT = this.moving ? this.walkT + dt * 12 : 0;
    const bob = this.moving ? Math.abs(Math.sin(this.walkT)) * 3 : 0;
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
    this.deathK += ((this.dead ? 1 : 0) - this.deathK) * Math.min(1, dt * 8);
    const { root, body } = this.model;
    root.position.set(px, 0, py);
    root.rotation.y = this.facing;
    root.visible = k > 0.01;
    body.position.y = bob;
    body.scale.set(Math.max(0.01, k), 1 + (1 - k) * 0.6, Math.max(0.01, k));
    // marche : léger roulis ; mort : couché sur le dos
    body.rotation.z = this.moving ? Math.sin(this.walkT) * 0.07 : 0;
    body.rotation.x = -this.deathK * Math.PI * 0.45;
    const star = body.getObjectByName('star');
    if (star) star.rotation.y += dt * 2;
    const crystal = body.getObjectByName('crystal');
    if (crystal) crystal.rotation.y += dt * 3;
  }
}
