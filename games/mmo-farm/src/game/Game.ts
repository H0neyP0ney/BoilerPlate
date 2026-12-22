import { Box3, type Group, Mesh, MeshBasicMaterial, type Object3D, RingGeometry, type Sprite, Vector3 } from 'three';
import { CAMP, CHEATS, COLORS, PLAYER } from '../config';
import { CLASS_IDS, CLASSES, type ClassId } from '../data/classes';
import { AGGRESSIVE_SHARE, MOBS } from '../data/mobs';
import { BAG_SLOTS, GEAR, GEAR_SLOTS, type GearSlot, KIND_SLOTS, RARITY } from '../data/gear';
import { START_POTIONS } from '../data/loot';
import { xpForKill } from '../data/progression';
import { SPAWNS } from '../data/spawns';
import type { ActiveBuff } from '../data/buffs';
import { BARRIER, BLINK_HASTE, DASH, ITEM_BAR, LASER, laserRange, NOVA_CAST, SPELLS, type SpellDef, type SpellId, WHIRL } from '../data/spells';
import { Net } from '../net/Net';
import { type CastMsg, type MobRow, type NetMsg, PARTY_XP_RANGE, type PlayerState, PROTOCOL, SEND_RATE } from '../net/protocol';
import { Fx } from '../render/Fx';
import { Stage } from '../render/Stage';
import { Hud } from '../ui/Hud';
import { rand } from '../util';
import { actionOf, ITEM_ACTIONS, SLOT_ACTIONS } from './bindings';
import { Keys } from './Keys';
import { type Drop, Loot } from './Loot';
import { Pet } from './Pet';
import { Mob, type MobHost } from './Mob';
import { BLINK, Player, SWING_HIT } from './Player';
import { WATER, World, type Zone } from './World';

interface Bolt {
  core: Sprite;
  halo: Sprite;
  pos: Vector3;
  target: Mob;
  damage: number;
  /** Trait de son propre perso (il inflige les dégâts) ; sinon simple effet. */
  local: boolean;
}

/** Barrière psychique posée au sol : dôme qui repousse et blesse les mobs qui le touchent. */
interface Barrier {
  x: number;
  y: number;
  r: number;
  left: number;
  /** Barrière de son propre perso : elle seule inflige les dégâts (le recul est appliqué par qui fait vivre les mobs). */
  owner: boolean;
  dome: Mesh;
  edge: Mesh;
  /** Coquille lumineuse autour du dôme et halo au centre (bloom). */
  shell: Mesh;
  halo: Sprite;
  /** Temps restant avant qu'un mob puisse être retouché, et éclat du dôme après un choc (1 → 0). */
  hit: Map<Mob, number>;
  flash: number;
  age: number;
}

interface FrostZone {
  x: number;
  y: number;
  r: number;
  left: number;
  tick: number;
  damage: number;
  /** Zone de son propre perso : elle seule inflige les dégâts (le ralentissement vaut pour toutes). */
  owner: boolean;
  disc: Mesh;
  edge: Mesh;
  /** Disques à spirale qui tournent (vortex) et lueur du centre. */
  swirls: Mesh[];
  core: Sprite;
  spin: number;
}

/** Multiplicateur de la zone de sélection d'un mob au clic / survol (par rapport à sa hitbox). */
const PICK_MUL = 2;
/** Smartcast : un sort ciblé lancé au clavier prend le mob le plus proche du curseur, à cette distance au plus (au sol, unités du monde). */
const SMARTCAST_RADIUS = 75;
/** Après une téléportation : suivi ralenti pendant `time` s, la caméra glisse au lieu de sauter. */
/**
 * Vortex arcanique (sort `frost`) : couleurs, disques à spirale (taille relative, vitesse de rotation en rad/s, négatif =
 * sens inverse) et particules émises par seconde (aspirées en tournant / qui montent du centre).
 */
const VORTEX = {
  base: 0x2a0a52,
  edge: 0xc77dff,
  core: 0xb46bff,
  layers: [
    { color: 0x8a3cff, size: 1, speed: 1.6, opacity: 0.75 },
    { color: 0xd47bff, size: 0.78, speed: 2.6, opacity: 0.85 },
    { color: 0xffffff, size: 0.5, speed: -3.4, opacity: 0.5 },
  ],
  swirlParticles: 70,
  riseParticles: 22,
} as const;
/** Distance à laquelle le perso ramasse un objet qu'il a cliqué. */
const PICKUP_REACH = 22;
const BLINK_CAMERA = { follow: 0.2, time: 1.2 } as const;

/** Gerbe de projectiles du R : nombre, étalement des départs (s), durée du vol (s), écart des arcs. */
const MIND_VOLLEY = { count: 14, spread: 0.14, fly: 0.22, bend: 45 };

/** Nom du joueur, mémorisé dans le navigateur. */
const NAME_KEY = 'mmo-farm:name';
/** Or et potions de son perso, mémorisés d'une session à l'autre. */
const BAG_KEY = 'mmo-farm:bag';

interface Bag {
  gold: number;
  potions: number;
  items: string[];
  equip: Partial<Record<GearSlot, string>>;
}

function storedBag(): Bag {
  const bag: Bag = { gold: 0, potions: START_POTIONS, items: [], equip: {} };
  try {
    const b = JSON.parse(localStorage.getItem(BAG_KEY) ?? 'null') as Partial<Record<keyof Bag, unknown>> | null;
    if (!b) return bag;
    if (typeof b.gold === 'number') bag.gold = Math.max(0, Math.floor(b.gold));
    if (typeof b.potions === 'number') bag.potions = Math.max(0, Math.floor(b.potions));
    // objets inconnus (version plus récente, sauvegarde abîmée) ignorés
    if (Array.isArray(b.items)) bag.items = b.items.filter((id): id is string => typeof id === 'string' && !!GEAR[id]).slice(0, BAG_SLOTS);
    if (b.equip && typeof b.equip === 'object') {
      const eq = b.equip as Record<string, unknown>;
      for (const slot of GEAR_SLOTS) {
        const id = eq[slot];
        if (typeof id === 'string' && GEAR[id] && KIND_SLOTS[GEAR[id].kind].includes(slot)) bag.equip[slot] = id;
      }
    }
  } catch {
    // stockage indisponible : sac de départ
  }
  return bag;
}
/** Classe choisie dans le menu, mémorisée dans le navigateur (absente : mage). */
const CLASS_KEY = 'mmo-farm:class';
/** Ordre de la barre de sorts choisi par le joueur, par classe (`<préfixe><classe>`). */
const BAR_KEY = 'mmo-farm:bar:';

function storedClass(): ClassId | null {
  try {
    const c = localStorage.getItem(CLASS_KEY) as ClassId | null;
    return c && CLASS_IDS.includes(c) ? c : null;
  } catch {
    return null;
  }
}

/** Un autre joueur sans nouvelles depuis ce délai (s) disparaît (son départ n'a pas été signalé). */
const REMOTE_TIMEOUT = 8;

/** Assaut mental : délai (s) entre le lancement et le moment où l'onde touche les mobs (dégâts, réaction). */
const MIND_HIT_DELAY = 0.1;
/**
 * Assaut mental : les mobs touchés sont attirés vers le centre de l'onde, de cette part de leur distance au centre
 * (recul de `Mob.knock`, qui freine en exp(−7 t) : vitesse de départ = 7 × distance × part).
 */
const MIND_PULL = 0.45;

function storedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // stockage indisponible (navigation privée) : nom au hasard
  }
  return `Mage${Math.floor(1000 + Math.random() * 9000)}`;
}

const ZONE_NAMES: Record<Zone, string> = { camp: "Travelers' Camp", prairie: 'Moonvale Meadow', forest: 'Shadeleaf Forest' };

/** Le jeu : état, entrées (clavier, souris, caméra), sorts, combat, boucle. */
export class Game implements MobHost {
  readonly stage: Stage;
  readonly world = new World();
  readonly player: Player;
  readonly mobs: Mob[] = [];
  /** Butin au sol (personnel) et renard familier qui le ramasse ; renards des autres joueurs (ils ne font que suivre). */
  private readonly loot: Loot;
  /** Objet au sol cliqué : le perso marche jusqu'à lui pour le ramasser. */
  private lootTarget: Drop | null = null;
  private readonly pet: Pet;
  private readonly remotePets = new Map<string, Pet>();
  readonly hud: Hud;
  readonly net = new Net();
  /** Persos des autres joueurs du groupe, par id réseau. */
  readonly remotes = new Map<string, Player>();
  /** Tous les persos (le sien en premier), refait à chaque image. */
  players: Player[] = [];
  private readonly mobById = new Map<number, Mob>();
  private sendT = 0;
  private mobSendT = 0;
  private versionWarned = false;
  target: Mob | null = null;
  hover: Mob | null = null;
  /** Auto-attaque de la cible en cours. */
  attacking = false;
  /** Élan du Blink : dernière position de chaque perso, pour orienter les traits de vitesse. */
  private readonly hasteLast = new WeakMap<Player, { x: number; y: number }>();
  /** Sort lancé depuis la barre (clic) en attente d'un point visé. */
  aiming: SpellId | null = null;
  /** Destination d'un clic gauche au sol. */
  moveTarget: { x: number; y: number } | null = null;
  /** Sort sur cible demandé hors de portée : le mage s'approche puis le lance. */
  pendingCast: SpellId | null = null;
  readonly cooldowns = Object.fromEntries(Object.keys(SPELLS).map((id) => [id, 0])) as Record<SpellId, number>;
  /** Tornade de son perso : temps avant le prochain coup. */
  private whirlTick = 0;
  now = 0;
  zone: Zone = 'camp';

  private readonly fx: Fx;
  private readonly keys: Keys;
  private bolts: Bolt[] = [];
  private zones: FrostZone[] = [];
  private barriers: Barrier[] = [];
  /** Étourdissement : anneau violet au sol sous chaque mob étourdi (créé au début, retiré à la fin). */
  private readonly stunRings = new Map<Mob, { ring: Mesh; disc: Mesh; halo: Sprite; crown: Mesh }>();
  /** Arcane Bind : nuage d'orage au-dessus de chaque mob entravé (jusqu'à `until`), qui le martèle d'éclairs. */
  private readonly bindClouds = new Map<Mob, { cloud: Group; next: number; born: number; until: number }>();
  /** Clic gauche maintenu au sol : la destination suit le curseur. */
  private moveHeld = false;
  /** Clic droit maintenu : la caméra tourne. */
  private rotating = false;
  /** Temps passé bloqué contre un obstacle en allant vers `moveTarget`. */
  private stuckT = 0;
  /** Temps restant de la pause de lancement de sort (PLAYER.castPause). */
  private castLockT = 0;
  /** Touche qui vient de lancer le sort en cours de `castSpell` (null : clic sur la barre). */
  private castKey: string | null = null;
  /**
   * Charge du Laser arcanique en cours (son propre perso) : temps écoulé, touche à garder enfoncée (null : lancé d'un
   * clic, la charge va au bout toute seule), direction visée, effet.
   */
  private laserHold: { t: number; key: string | null; dx: number; dy: number; fx: ReturnType<Fx['laserCharge']> } | null = null;
  /** Charges de laser des autres joueurs (effet seul, jusqu'à leur tir ou leur annulation). */
  private readonly remoteCharges = new Map<Player, { t: number; fx: ReturnType<Fx['laserCharge']> }>();
  /** Recul de son propre perso (tir du laser), freiné comme celui d'un mob. */
  private recoilX = 0;
  private recoilY = 0;
  /** Étincelles de la flamme du bâton à émettre (accumulateur). */
  private flameAcc = 0;
  /**
   * Le perso va de lui-même vers la cible de l'auto-attaque : oui après un clic sur un mob (ou la touche d'attaque),
   * non dès que le joueur se déplace lui-même (ZQSD, clic au sol) ; la cible reste prise et l'auto-attaque repart si
   * elle revient à portée.
   */
  private chase = true;
  /** Direction gardée pendant un saut (élan), voir `step`. */
  private readonly airDrift = { x: 0, y: 0 };
  /** Éclaboussures en marchant dans l'eau : compteur par perso, dernière position vue (persos du groupe). */
  private wadeAcc = new Map<Player, { acc: number; x: number; y: number }>();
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
    // collines : effets au sol et slimes posés sur le terrain
    // effets posés au sol : sur la surface de l'eau dans l'étang
    this.fx.ground = (x, z) => this.world.surfaceAt(x, z);
    Mob.ground = (x, y) => this.world.heightAt(x, y);
    const cls = storedClass();
    this.player = new Player(this.stage.scene, CAMP.x + 40, CAMP.y, 'local', storedName(), false, cls ?? 'mage');
    this.players = [this.player];
    Object.assign(this.player, storedBag());
    // équipement porté : stats recalculées, perso plein de vie
    this.player.recompute();
    this.player.hp = this.player.maxHp;
    this.player.mp = this.player.maxMp;
    this.loot = new Loot(this.stage.scene, this.world);
    // sac plein : le renard laisse l'équipement au sol
    this.loot.accept = (d) => this.bagFree() > 0 || d.kind === 'gold' || (d.kind === 'potion' && this.player.potions > 0);
    this.pet = new Pet(this.stage.scene, this.player, this.world, this.loot, (d) => this.pickLoot(d));
    // mobs créés dans le même ordre chez tous les joueurs : mêmes ids partout
    // un mob sur 1 / AGGRESSIVE_SHARE de chaque espèce est agressif (compteur par espèce : même tirage chez tous)
    const seen: Record<string, number> = {};
    for (const group of SPAWNS) {
      const def = MOBS[group.species];
      const every = Math.round(1 / (def.aggressiveShare ?? AGGRESSIVE_SHARE));
      for (let i = 0; i < group.count; i++) {
        const n = (seen[group.species] = (seen[group.species] ?? 0) + 1);
        this.mobs.push(new Mob(this.stage.scene, def, group, n % every === 2 % every));
      }
    }
    for (const m of this.mobs) this.mobById.set(m.id, m);
    // pas d'écran de choix au premier lancement : mage par défaut, le Blade se choisit dans le menu
    this.hud = new Hud(this);
    this.setupNet();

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
      this.stage.zoom(-Math.sign(e.deltaY)); // molette vers le bas = zoom avant (sens inversé à la demande)
    }, { passive: false });
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    this.stage.update(0, this.player.x, this.player.y, true);
    this.zone = this.world.zoneAt(this.player.x, this.player.y);
    setTimeout(() => this.hud.zone(ZONE_NAMES[this.zone]), 300);
  }

  /** Démarre la boucle d'affichage. */
  start(): void {
    // dernier rendu (horloge de performance.now) et temps déjà rattrapé sans rendu
    let framed = 0;
    let caught = 0;
    const frame = (t: number): void => {
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60;
      this.last = t;
      framed = performance.now();
      this.step(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // onglet caché ou en arrière-plan en groupe : le navigateur coupe requestAnimationFrame, mais le jeu doit
    // continuer (le chef fait vivre les mobs de tout le monde) ; les minuteries des onglets cachés sont ralenties
    // (~1 / s) : on rattrape le temps écoulé par pas de 50 ms, sans rendu
    setInterval(() => {
      const t = performance.now();
      if (!this.net.online || t - framed < 300) return;
      const from = Math.max(framed, caught);
      for (let left = Math.min(2, (t - from) / 1000); left > 0; left -= 0.05) this.step(Math.min(0.05, left), false);
      caught = t;
      this.last = 0;
    }, 100);
  }

  project(p: Vector3): { x: number; y: number } | null {
    return this.stage.project(p);
  }

  // ---------------------------------------------------------------- entrées

  private readonly onKey = (key: string): void => {
    if (key === 'escape') {
      if (this.hud.invOpen) this.hud.toggleInventory(false);
      else if (this.aiming) this.aiming = null;
      else if (this.pendingCast) this.pendingCast = null;
      else this.selectTarget(null);
      return;
    }
    const action = actionOf(key);
    if (action === 'help') return this.hud.toggleHelp();
    if (action === 'inventory') return this.hud.toggleInventory();
    if (action === 'keys') {
      this.keys.clear();
      return this.hud.toggleKeys();
    }
    if (action === 'jump') return this.jump();
    if (action === 'target') return this.cycleTarget();
    const item = action ? ITEM_ACTIONS.indexOf(action) : -1;
    if (item >= 0) return this.castSpell(ITEM_BAR[item]);
    const slot = action ? SLOT_ACTIONS.indexOf(action) : -1;
    const id = slot >= 0 ? this.bar[slot] : undefined;
    if (!id) return;
    // smartcast : un sort ciblé part sur le mob proche du curseur ; aucun mob près du curseur = rien ne part
    // (même avec une cible déjà sélectionnée), le cercle rouge montre la zone fouillée
    if (SPELLS[id].aim === 'target') {
      const m = this.mobNearPointer();
      if (m) this.selectTarget(m);
      else return this.showSmartcastMiss();
    }
    this.castKey = key;
    this.castSpell(id);
    this.castKey = null;
  };

  /**
   * Aucun mob trouvé près du curseur : un cercle rouge au sol part du point visé et grossit jusqu'à la zone
   * fouillée (`SMARTCAST_RADIUS`), puis s'efface.
   */
  private showSmartcastMiss(): void {
    if (!this.pointer.over || this.rotating) return;
    const g = this.groundUnderPointer();
    if (!g) return;
    const ring = this.fx.flat('ring', 0xff3b3b, 0.9, false, 1.2);
    ring.geometry = new RingGeometry(1 - 5 / SMARTCAST_RADIUS, 1, 72);
    const fill = this.fx.flat('disc', 0xff3b3b, 0.14, false, 1.1);
    for (const m of [ring, fill]) {
      m.position.x = g.x;
      m.position.z = g.y;
    }
    this.fx.animate(
      0.5,
      (k) => {
        const grow = Math.min(1, k / 0.55);
        const r = SMARTCAST_RADIUS * (0.12 + 0.88 * (1 - (1 - grow) * (1 - grow)));
        ring.scale.set(r, r, 1);
        fill.scale.setScalar(r);
        const o = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
        (ring.material as MeshBasicMaterial).opacity = 0.9 * o;
        (fill.material as MeshBasicMaterial).opacity = 0.14 * o;
      },
      () => {
        ring.geometry.dispose();
        this.fx.dispose(ring);
        this.fx.dispose(fill);
      },
    );
  }

  /** Mob sous le curseur, sinon le plus proche du point du sol visé (à `SMARTCAST_RADIUS` de son bord au plus). */
  private mobNearPointer(): Mob | null {
    if (!this.pointer.over || this.rotating) return null;
    const direct = this.pickMob(this.pointer.x, this.pointer.y);
    if (direct) return direct;
    const g = this.groundUnderPointer();
    if (!g) return null;
    let best: Mob | null = null;
    let bestD = SMARTCAST_RADIUS;
    for (const m of this.mobs) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - g.x, m.y - g.y) - m.def.radius * m.def.scale;
      if (d < bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  /** Ordres de barre réorganisés par le joueur (lus une fois par classe). */
  private readonly barOrder = new Map<ClassId, SpellId[]>();

  /**
   * Barre d'action de sa classe, dans l'ordre choisi par le joueur (glisser une case sur une autre les échange :
   * `swapSlots`) ; par défaut celui de la classe. Les touches suivent les cases, pas les sorts.
   */
  get bar(): SpellId[] {
    const cls = this.player.cls;
    let order = this.barOrder.get(cls);
    if (!order) {
      const def = CLASSES[cls].bar;
      order = def;
      try {
        const saved = JSON.parse(localStorage.getItem(BAR_KEY + cls) ?? 'null') as unknown;
        // gardé seulement si c'est bien un réarrangement des sorts de la classe (une mise à jour peut en changer)
        if (Array.isArray(saved) && saved.length === def.length && def.every((id) => saved.includes(id))) order = saved as SpellId[];
      } catch {
        // stockage indisponible ou abîmé : ordre par défaut
      }
      this.barOrder.set(cls, order);
    }
    return order;
  }

  /** Échange deux cases de la barre de sorts (indices dans `bar`) ; mémorisé par classe. */
  swapSlots(a: number, b: number): void {
    const bar = [...this.bar];
    if (a === b || !bar[a] || !bar[b]) return;
    [bar[a], bar[b]] = [bar[b], bar[a]];
    const cls = this.player.cls;
    this.barOrder.set(cls, bar);
    try {
      localStorage.setItem(BAR_KEY + cls, JSON.stringify(bar));
    } catch {
      // stockage indisponible
    }
    this.hud.rebuildBar();
  }

  /** Attaque de base de sa classe (la première de sa barre par défaut, où qu'elle soit rangée). */
  private get attackSpell(): SpellDef {
    return SPELLS[CLASSES[this.player.cls].bar[0]];
  }

  /** Portée d'un sort sur un mob : jusqu'au bord du mob (compte pour la mêlée). */
  private reach(spell: SpellDef, m: Mob): number {
    return spell.range + m.def.radius * m.def.scale;
  }

  /** Change de classe (niveau et XP gardés) ; mémorisé. */
  setClass(cls: ClassId): void {
    const pl = this.player;
    try {
      localStorage.setItem(CLASS_KEY, cls);
    } catch {
      // stockage indisponible
    }
    if (cls === pl.cls) return;
    pl.setClass(cls);
    this.aiming = null;
    this.pendingCast = null;
    this.hud.rebuildBar();
    this.fx.ring(pl.x, pl.y, 60, 0xffffff, 400);
    this.fx.burst(pl.x, 30 + pl.z, pl.y, 0xffe08a, 24, 140, 450, 0.9);
  }

  /** Point du sol sous le pointeur, en coordonnées du plan. */
  private groundUnderPointer(): { x: number; y: number } | null {
    const p = this.stage.groundAt(this.pointer.x, this.pointer.y);
    return p ? { x: p.x, y: p.z } : null;
  }

  /** Saut du perso (touche de saut, ou clics gauche + droit enfoncés ensemble). */
  private jump(): void {
    if (this.player.jump()) {
      this.fx.burst(this.player.x, 4 + this.player.z, this.player.y, 0xe8d8b0, 8, 70, 300, 0.6);
      this.net.broadcast({ t: 'j' });
    }
  }

  /** Clics gauche et droit enfoncés ensemble (le saut ne part qu'au moment où les deux le deviennent). */
  private bothButtons = false;

  /**
   * Saut aux deux clics : le navigateur n'envoie `pointerdown` que pour le premier bouton d'un même pointeur, le second
   * arrive dans un `pointermove` (champ `buttons`) : on surveille donc `buttons` partout.
   */
  private watchBothButtons(buttons: number): void {
    const both = (buttons & 3) === 3;
    if (both && !this.bothButtons) this.jump();
    this.bothButtons = both;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.watchBothButtons(e.buttons);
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
    const drop = mob ? null : this.pickDrop(e.clientX, e.clientY);
    if (drop && !this.player.dead) {
      // clic sur un objet au sol : le perso va le ramasser lui-même (le renard ne le vise plus)
      this.moveTo(drop.x, drop.y);
      drop.claimed = true;
      this.lootTarget = drop;
      return;
    }
    if (!mob) {
      // clic gauche au sol : marcher jusque-là (maintenu : suit le curseur)
      if (p && !this.player.dead) {
        this.moveTo(p.x, p.y);
        this.moveHeld = true;
      }
      return;
    }
    // un seul clic sur un mob : on le cible ET on lance l'auto-attaque
    if (mob !== this.target) this.selectTarget(mob);
    this.attacking = true;
    this.chase = true;
    this.moveTarget = null;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.watchBothButtons(e.buttons);
    // un bouton relâché hors de la fenêtre : pas de pointerup, on se recale sur `buttons`
    if (this.rotating && !(e.buttons & 2)) this.rotating = false;
    if (this.rotating) this.stage.rotate(dx, dy);
    if (this.moveHeld && e.buttons & 1) {
      const p = this.groundUnderPointer();
      if (p) this.moveTarget = { x: p.x, y: p.y };
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.watchBothButtons(e.buttons);
    if (e.button === 2) this.rotating = false;
    if (e.button === 0) this.moveHeld = false;
  };

  /**
   * Clic au sol : destination + petit repère. Le sort en attente est annulé, mais PAS l'auto-attaque (comme avec
   * ZQSD) : on tire en marchant si la cible est à portée, puis on la reprend en chasse une fois arrivé.
   */
  private moveTo(x: number, y: number): void {
    this.dropLootTarget();
    // le joueur reprend la main sur ses déplacements : plus de poursuite automatique de la cible
    this.chase = false;
    this.moveTarget = { x, y };
    this.stuckT = 0;
    this.pendingCast = null;
    this.fx.moveMarker(x, y);
  }

  /** Objet au sol sous un point de l'écran (posé, que le sac peut prendre) : rayon de la caméra contre l'objet ou son pied. */
  private pickDrop(sx: number, sy: number): Drop | null {
    const ray = this.stage.setRay(sx, sy).ray;
    const ground = this.stage.groundAt(sx, sy);
    const pos = new Vector3();
    let best: Drop | null = null;
    let bestK = Infinity;
    for (const d of this.loot.drops) {
      if (!d.rest || d.taken > 0 || !this.loot.accept(d)) continue;
      const r = (d.kind === 'gear' ? 20 : 15) * PICK_MUL;
      const dBody = ray.distanceToPoint(pos.set(d.x, d.z + 8, d.y));
      const dGround = ground ? Math.hypot(ground.x - d.x, ground.z - d.y) + 4 : Infinity;
      const k = Math.min(dBody, dGround) / r;
      if (k < 1 && k < bestK) {
        best = d;
        bestK = k;
      }
    }
    return best;
  }

  /** Abandonne l'objet qu'on allait ramasser (le renard peut de nouveau le prendre). */
  private dropLootTarget(): void {
    if (this.lootTarget && this.lootTarget.taken === 0) this.lootTarget.claimed = false;
    this.lootTarget = null;
  }

  /** Objet cliqué : ramassé dès que le perso l'atteint ; abandonné si on part ailleurs (ZQSD, bloqué, autre ordre). */
  private updateLootTarget(): void {
    const d = this.lootTarget;
    if (!d) return;
    const pl = this.player;
    if (!this.loot.drops.includes(d) || d.taken > 0 || pl.dead) {
      this.lootTarget = null;
      return;
    }
    if (Math.hypot(d.x - pl.x, d.y - pl.y) < PICKUP_REACH) {
      const hand = (): { x: number; y: number; z: number } => ({ x: pl.x, y: pl.y, z: pl.z + 30 });
      this.loot.take(d, hand);
      this.pickLoot(d, hand());
      this.lootTarget = null;
      this.moveTarget = null;
      return;
    }
    if (!this.moveTarget || this.moveTarget.x !== d.x || this.moveTarget.y !== d.y) this.dropLootTarget();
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
    if (SPELLS[id].aim === 'cursor' && id !== 'laser') this.aiming = this.aiming === id ? null : id;
    else this.castSpell(id);
  }

  // ---------------------------------------------------------------- sorts

  castSpell(id: SpellId, at?: { x: number; y: number }): void {
    const spell = SPELLS[id];
    const pl = this.player;
    if (pl.dead) return;
    if (spell.auto) {
      if (!this.target) this.cycleTarget();
      if (this.target) {
        this.attacking = true;
        this.chase = true;
        this.moveTarget = null;
      } else this.hud.message('No target');
      return;
    }
    if (this.cooldowns[id] > 0) return this.hud.message('Not ready yet');
    if (spell.item) {
      // objet : effet immédiat sur soi, sans pose ni arrêt du déplacement ou de l'auto-attaque
      if (id === 'potion' && pl.potions <= 0) return this.hud.message('No potions left');
      if (spell.heal && pl.hp >= pl.maxHp) return this.hud.message('HP already full');
      this.cooldowns[id] = spell.cooldown;
      if (id === 'potion') {
        pl.potions--;
        this.saveBag();
      }
      this.drinkPotion(pl, true);
      return;
    }
    if (!CHEATS.infiniteMana && pl.mp < spell.mana) return this.hud.message('Not enough mana');
    // sort à charge : mana et recharge au tir, au bout de la charge (voir updateLaserHold)
    if (id === 'laser') return this.startLaserHold();

    let point = { x: pl.x, y: pl.y };
    if (spell.aim === 'cursor') {
      const raw = at ?? this.groundUnderPointer();
      if (!raw) return;
      point = this.clampToRange(raw, spell.range);
    } else if (spell.aim === 'target') {
      const t = this.target;
      if (!t || !t.alive) return this.hud.message('No target');
      if (Math.hypot(t.x - pl.x, t.y - pl.y) > this.reach(spell, t)) {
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
    // la tornade et la ruée ne figent pas le perso (il tourne en marchant, la ruée le déplace)
    if (id === 'nova') this.castLockT = NOVA_CAST.windup + 0.15; // immobile pendant la préparation et le coup au sol
    else if (id !== 'whirl' && id !== 'dash') {
      this.castLockT = PLAYER.castPause;
      pl.castPose();
    }

    if (id === 'dash' && this.target) this.dash(pl, this.target);
    else if (id === 'whirl') this.whirl(pl, true);
    else if (id === 'blink') this.blink(point.x, point.y);
    else if (id === 'nova') this.nova(pl, true);
    else if (id === 'frost') this.frost(point.x, point.y, true);
    else if (id === 'barrier') this.barrier(pl.x, pl.y, true);
    else if (id === 'mind' && this.target) this.mindBlast(pl, this.target, true);
    else if (id === 'root' && this.target) this.bind(pl, this.target, true);
  }

  /**
   * Potion de vie : soigne le lanceur de `SPELLS.potion.heal` PV (son propre perso seulement ; un autre joueur ne voit que
   * l'effet) ; colonne de bulles rouges et étincelles vertes qui montent, anneau vert au sol, chiffre de soin vert.
   */
  private drinkPotion(pl: Player, local: boolean): void {
    const heal = SPELLS.potion.heal ?? 0;
    if (local) {
      const before = pl.hp;
      pl.hp = Math.min(pl.maxHp, pl.hp + heal);
      this.hud.number(pl.model.root.position.clone().setY(pl.z + 90), `+${Math.round(pl.hp - before)}`, 'heal');
      this.net.broadcast({ t: 'c', s: 'potion' });
    }
    this.fx.potionHeal(() => pl.model.root.position.clone().setY(pl.z));
  }

  /** Le renard rapporte un objet : or ou potion ajoutés au sac, chiffre doré au-dessus du renard, étincelles. */
  private pickLoot(d: Drop, at?: { x: number; y: number; z: number }): void {
    const pl = this.player;
    const m = at ?? this.pet.mouth();
    if (d.kind === 'gold') {
      pl.gold += d.amount;
      this.hud.number(new Vector3(m.x, m.z + 24, m.y), `+${d.amount} gold`, 'gold');
      this.fx.burst(m.x, m.z, m.y, 0xffd34f, 8, 90, 300, 0.55);
    } else if (d.kind === 'gear' && d.item) {
      // objet d'équipement : dans le sac, son nom dans la couleur de sa rareté
      const g = GEAR[d.item];
      pl.items.push(d.item);
      this.hud.number(new Vector3(m.x, m.z + 24, m.y), g.name, RARITY[g.rarity].color as `#${string}`);
      this.fx.burst(m.x, m.z, m.y, RARITY[g.rarity].hex, 12, 110, 380, 0.6);
    } else {
      pl.potions++;
      this.hud.number(new Vector3(m.x, m.z + 24, m.y), '+1 Potion', 'heal');
      this.fx.burst(m.x, m.z, m.y, 0xff5a6a, 8, 90, 300, 0.55);
    }
    this.hud.bagChanged(d.kind);
    this.saveBag();
  }

  private saveBag(): void {
    try {
      const pl = this.player;
      localStorage.setItem(BAG_KEY, JSON.stringify({ gold: pl.gold, potions: pl.potions, items: pl.items, equip: pl.equip }));
    } catch {
      // stockage indisponible : le sac vit le temps de la session
    }
  }

  /** Cases libres du sac (la pile de potions occupe une case). */
  bagFree(): number {
    const pl = this.player;
    return BAG_SLOTS - pl.items.length - (pl.potions > 0 ? 1 : 0);
  }

  /** Porte l'objet `i` du sac ; l'objet déjà porté à cet emplacement prend sa place dans le sac. */
  equipFromBag(i: number): void {
    const pl = this.player;
    const id = pl.items[i];
    const g = id ? GEAR[id] : undefined;
    if (!g || pl.dead) return;
    const slots = KIND_SLOTS[g.kind];
    // bagues : d'abord un emplacement libre
    const slot = slots.find((s) => !pl.equip[s]) ?? slots[0];
    const old = pl.equip[slot];
    pl.equip[slot] = id;
    if (old) pl.items[i] = old;
    else pl.items.splice(i, 1);
    this.gearChanged(g.rarity === 'normal' ? 0xdfe8ff : RARITY[g.rarity].hex);
  }

  /** Retire l'objet porté à `slot` (dans le sac, s'il reste une case). */
  unequip(slot: GearSlot): void {
    const pl = this.player;
    const id = pl.equip[slot];
    if (!id) return;
    if (this.bagFree() <= 0) return this.hud.message('Inventory full');
    delete pl.equip[slot];
    pl.items.push(id);
    this.gearChanged(0x9fb2dc);
  }

  private gearChanged(color: number): void {
    const pl = this.player;
    pl.recompute();
    this.saveBag();
    this.fx.burst(pl.x, 40 + pl.z, pl.y, color, 10, 80, 320, 0.6);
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
    for (let i = 0; i < 10 && this.world.blockedAt(tx, ty, PLAYER.radius, pl.z); i++) {
      tx += (pl.x - tx) * 0.15;
      ty += (pl.y - ty) * 0.15;
    }
    const dest = this.world.move(tx, ty, PLAYER.radius, pl.z);
    const from = { x: pl.x, y: pl.y };
    this.net.broadcast({ t: 'c', s: 'blink', fx: Math.round(from.x), fy: Math.round(from.y), x: Math.round(dest.x), y: Math.round(dest.y) });
    // tout déplacement en cours s'arrête : il faut recliquer (ou tenir ZQSD) pour repartir
    this.moveTarget = null;
    this.moveHeld = false;
    this.pendingCast = null;
    this.attacking = false;
    this.blinkFx(pl, from, dest);
    // la caméra ne recentre pas d'un coup : elle rejoint le mage en douceur
    this.stage.followMul = BLINK_CAMERA.follow;
    this.cameraT = BLINK_CAMERA.time;
  }

  /**
   * Téléportation d'un perso (le sien ou celui d'un autre joueur) : la position change tout de suite,
   * l'affichage enchaîne disparition → éclair → réapparition (Player.updateView), avec deux rémanences bleues.
   */
  private blinkFx(pl: Player, from: { x: number; y: number }, dest: { x: number; y: number }): void {
    // rémanences bleues : une reste au départ puis explose, une apparaît à l'arrivée avant le mage
    pl.model.root.updateMatrixWorld(true);
    // hauteur des deux silhouettes (sol sous chacune, relief compris) et milieu du corps, mesuré sur le modèle :
    // l'éclair part du centre de la silhouette de départ et arrive au centre de celle d'arrivée
    const fromZ = pl.z;
    const destZ = this.world.floorAt(dest.x, dest.y, pl.z + 40, 4);
    const ghost = this.afterimage(pl, from.x, from.y, fromZ, 0, 0.42);
    ghost.updateMatrixWorld(true);
    const box = new Box3().setFromObject(ghost);
    const mid = Number.isFinite(box.min.y) ? (box.min.y + box.max.y) / 2 - fromZ : 34;
    pl.x = pl.netX = dest.x;
    pl.y = pl.netY = dest.y;
    pl.startBlink(from.x, from.y);
    pl.hasteT = BLINK_HASTE.time;
    this.afterimage(pl, dest.x, dest.y, destZ, BLINK.out, BLINK.gap + 0.04);
    this.fx.burst(from.x, 34, from.y, 0x6ec8ff, 18, 120, 350, 0.8);
    // fumée de dessin animé là où le perso disparaît (boules unies blanches et bleu clair, sans texture)
    this.fx.toonSmoke(from.x, 34 + pl.z, from.y);
    // à l'apparition de la silhouette d'arrivée : les deux sont alors à l'écran, l'éclair les relie
    setTimeout(() => {
      this.fx.lightning(new Vector3(from.x, fromZ + mid, from.y), new Vector3(dest.x, destZ + mid, dest.y), 300, true);
      this.fx.ring(from.x, from.y, 34, 0x6ec8ff, 250, 4);
    }, BLINK.out * 1000);
    setTimeout(() => {
      this.fx.burst(dest.x, 34, dest.y, 0x9fdcff, 22, 160, 400, 0.9);
      this.fx.ring(dest.x, dest.y, 44, 0x6ec8ff, 300, 4);
    }, (BLINK.out + BLINK.gap) * 1000);
  }

  /** Buffs / debuffs actifs de son perso (barre sous le portrait). */
  activeBuffs(): ActiveBuff[] {
    const pl = this.player;
    const list: ActiveBuff[] = [];
    if (pl.dead) return list;
    if (pl.hasteT > 0) list.push({ id: 'haste', left: pl.hasteT, total: BLINK_HASTE.time });
    if (pl.spinning) list.push({ id: 'whirl', left: pl.spinLeft, total: SPELLS.whirl.duration });
    return list;
  }

  /** Élan après un Blink (tous les joueurs) : paillettes dorées et bleutées qui scintillent autour du perso et traînent derrière lui. */
  private updateHaste(dt: number): void {
    for (const p of this.players) {
      if (p.hasteT <= 0) continue;
      p.hasteT = p.dead ? 0 : p.hasteT - dt;
      // sens du déplacement (d'après la position précédente) : les traits filent vers l'arrière ; à l'arrêt ils montent
      const last = this.hasteLast.get(p) ?? { x: p.x, y: p.y };
      const mx = p.x - last.x;
      const my = p.y - last.y;
      const ml = Math.hypot(mx, my);
      this.hasteLast.set(p, { x: p.x, y: p.y });
      const moving = ml > 0.5 * dt * 60 * 0.2;
      const dir = moving ? new Vector3(-mx / ml, 0, -my / ml) : new Vector3(0, 1, 0);
      // moins de traits sur la dernière demi-seconde : l'effet s'éteint au lieu de couper net
      const n = BLINK_HASTE.sparkles * dt * Math.min(1, p.hasteT / 0.5);
      for (let k = n; k > 0; k--) {
        if (k < 1 && Math.random() > k) break;
        const a = Math.random() * Math.PI * 2;
        const r = rand(8, 24);
        const roll = Math.random();
        const color = roll < 0.5 ? 0x1f6bff : roll < 0.9 ? 0x2f9cff : 0x7fd0ff;
        const at = new Vector3(p.x + Math.cos(a) * r, p.z + rand(4, 62), p.y + Math.sin(a) * r);
        if (moving) this.fx.streak(at, dir, rand(26, 60), color, rand(0.22, 0.4), rand(40, 110), 2.4);
        else this.fx.streak(at, dir, rand(10, 22), color, rand(0.3, 0.5), rand(30, 70), 1.8);
      }
    }
  }

  // ---------------------------------------------------------------- Blade

  /**
   * Coup d'épée d'un perso sur un mob (auto-attaque du Blade) : une main puis l'autre ; l'arc de la lame et les
   * étincelles partent au moment de la frappe. `local` : son propre coup (dégâts).
   */
  private bladeSlash(pl: Player, mob: Mob, local: boolean): void {
    pl.faceToward(mob.x, mob.y);
    const side = pl.slash();
    const dmg = local ? this.spellDamage(SPELLS.slash.dmgMul) : 0;
    this.later(SWING_HIT, () => {
      if (!mob.alive && !local) return;
      const yaw = pl.facingAngle;
      const y = Math.max(18, mob.bodyY);
      // arc en diagonale, du haut du côté qui frappe vers le bas de l'autre côté
      this.fx.slash(pl.x + Math.sin(yaw) * 10, y + pl.z * 0.6, pl.y + Math.cos(yaw) * 10, yaw, side ? 0.6 : -0.6, 58, 0xd060ff, 220, 2.6, side ? -1.2 : 1.2);
      this.fx.burst(mob.x, mob.bodyY, mob.y, 0xffffff, 8, 150, 260, 0.6);
      this.fx.burst(mob.x, mob.bodyY, mob.y, 0x9fdcff, 6, 110, 300, 0.7);
      if (local && mob.alive) this.damageMob(mob, dmg);
    });
  }

  /** Lance `fn` dans `s` secondes de jeu (suit la simulation, même sans rendu). */
  private later(s: number, fn: () => void): void {
    this.fx.animate(s, () => {}, fn);
  }

  /**
   * Pas de l'ombre : son perso file dans le dos de la cible (de l'autre côté par rapport à lui ; si c'est dans un
   * mur, un peu plus sur le côté) et la frappe des deux épées.
   */
  private dash(pl: Player, target: Mob): void {
    const behind = target.def.radius * target.def.scale + PLAYER.radius + DASH.behind;
    const base = Math.atan2(target.y - pl.y, target.x - pl.x);
    let dest: { x: number; y: number } | null = null;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, Math.PI]) {
      const x = target.x + Math.cos(base + off) * behind;
      const y = target.y + Math.sin(base + off) * behind;
      if (!this.world.blockedAt(x, y, PLAYER.radius, pl.z)) {
        dest = { x, y };
        break;
      }
    }
    dest ??= this.world.move(target.x, target.y, PLAYER.radius, pl.z);
    const from = { x: pl.x, y: pl.y };
    this.net.broadcast({ t: 'c', s: 'dash', fx: Math.round(from.x), fy: Math.round(from.y), x: Math.round(dest.x), y: Math.round(dest.y), m: target.id });
    this.moveTarget = null;
    this.pendingCast = null;
    this.attacking = true;
    this.chase = true;
    this.dashFx(pl, from, dest, target, this.spellDamage(SPELLS.dash.dmgMul));
    this.stage.followMul = BLINK_CAMERA.follow;
    this.cameraT = 0.6;
  }

  /**
   * Ruée d'un perso (le sien ou celui d'un autre joueur) : la position change tout de suite, le modèle file
   * (Player.startDash) en laissant des silhouettes ; à l'arrivée, double coup croisé. `damage` > 0 : le sien.
   */
  private dashFx(pl: Player, from: { x: number; y: number }, dest: { x: number; y: number }, target: Mob | undefined, damage: number): void {
    pl.model.root.updateMatrixWorld(true);
    pl.x = pl.netX = dest.x;
    pl.y = pl.netY = dest.y;
    pl.startDash(from.x, from.y);
    if (target) pl.faceToward(target.x, target.y);
    // silhouettes violettes le long du trajet, traînée de particules
    for (let i = 0; i < 3; i++) {
      const u = (i + 0.5) / 3;
      const { root, mat } = pl.afterimage(from.x + (dest.x - from.x) * u, from.y + (dest.y - from.y) * u, 0x8a7cff);
      root.rotation.y = Math.atan2(dest.x - from.x, dest.y - from.y);
      root.visible = false;
      this.stage.scene.add(root);
      const delay = DASH.time * u;
      this.fx.animate(
        delay + 0.3,
        (k) => {
          const t = k * (delay + 0.3);
          root.visible = t >= delay;
          mat.opacity = 0.5 * (1 - Math.max(0, t - delay) / 0.3);
        },
        () => {
          root.removeFromParent();
          mat.dispose();
        },
      );
    }
    for (let i = 0; i < 24; i++) {
      const u = Math.random();
      this.fx.glow.emit({ x: from.x + (dest.x - from.x) * u + rand(-6, 6), y: rand(10, 50) + pl.z, z: from.y + (dest.y - from.y) * u + rand(-6, 6), color: i % 3 ? 0x8a7cff : 0xffffff, size: rand(8, 14), life: rand(0.25, 0.45), drag: 3 });
    }
    this.later(DASH.time, () => {
      if (!target) return;
      pl.faceToward(target.x, target.y);
      const yaw = Math.atan2(target.x - pl.x, target.y - pl.y);
      const side = pl.slash();
      this.later(0.09, () => pl.slash());
      const y = Math.max(18, target.bodyY);
      for (const roll of [0.8, -0.8]) this.fx.slash(target.x, y, target.y, yaw, roll, 56, side ? 0xff5ad8 : 0xb060ff, 300, 2.8, roll > 0 ? 1 : -1);
      this.fx.burst(target.x, target.bodyY, target.y, 0xffffff, 14, 200, 320, 0.8);
      this.fx.burst(target.x, target.bodyY, target.y, 0xb48cff, 12, 160, 380, 0.9);
      if (damage > 0) {
        this.stage.shake(110, 0.004);
        if (target.alive) this.damageMob(target, damage);
      }
    });
  }

  /** Tornade d'un perso : il tourne `duration` s ; `local` : la sienne (coups à intervalles, voir step). */
  private whirl(pl: Player, local: boolean): void {
    pl.startSpin(SPELLS.whirl.duration);
    this.fx.ring(pl.x, pl.y, SPELLS.whirl.radius, 0x9ff0dc, 350, 6);
    if (!local) return;
    this.whirlTick = 0;
    this.net.broadcast({ t: 'c', s: 'whirl' });
  }

  /** Effets des tornades en cours (tous les persos) et coups de la sienne. */
  private updateWhirls(dt: number): void {
    const r = SPELLS.whirl.radius;
    for (const p of this.players) {
      if (!p.spinning) continue;
      // vent qui tourne autour du perso, arcs de lame réguliers
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = rand(0.4, 1) * r;
        this.fx.glow.emit({ x: p.x + Math.cos(a) * d, y: rand(8, 46) + p.z, z: p.y + Math.sin(a) * d, vx: -Math.sin(a) * 260, vz: Math.cos(a) * 260, vy: rand(10, 40), color: i ? 0xbff8ec : 0xffffff, size: rand(7, 12), life: 0.3, drag: 2 });
      }
      if (Math.random() < dt * 9) this.fx.slash(p.x, 26 + p.z, p.y, Math.random() * Math.PI * 2, rand(-0.15, 0.15), r * 0.8, Math.random() < 0.5 ? 0xd060ff : 0xff70e0, 240, 3, 1.6);
    }
    const pl = this.player;
    if (!pl.spinning) return;
    this.whirlTick -= dt;
    if (this.whirlTick > 0) return;
    this.whirlTick = WHIRL.tick;
    for (const m of this.mobsInRadius(pl.x, pl.y, r)) {
      this.damageMob(m, this.spellDamage(SPELLS.whirl.dmgMul), 0, false);
      this.fx.burst(m.x, m.bodyY, m.y, 0xffffff, 5, 130, 240, 0.5);
    }
  }

  /** Nova autour d'un perso ; `local` : son propre perso (secousse, dégâts). */
  private nova(pl: Player, local: boolean): void {
    const spell = SPELLS.nova;
    // préparation : le perso lève son bâton, l'énergie converge ; l'explosion (et les dégâts) part au coup au sol
    pl.novaPose();
    this.fx.novaCharge(pl.x, pl.y, spell.radius, NOVA_CAST.windup, () => pl.staffTip());
    if (local) this.net.broadcast({ t: 'c', s: 'nova' });
    this.later(NOVA_CAST.windup, () => {
      if (pl.dead) return;
      this.fx.nova(pl.x, pl.y, spell.radius);
      if (!local) return;
      this.stage.shake(140, 0.005);
      for (const m of this.mobsInRadius(pl.x, pl.y, spell.radius)) {
        this.damageMob(m, this.spellDamage(spell.dmgMul), Math.random() < spell.stunChance ? spell.stunTime : 0, false);
      }
    });
  }

  /**
   * Vortex arcanique (sort `frost`) : zone de magie violette qui tourne au sol, ralentit les mobs et les blesse un peu.
   * Fond sombre, trois disques à spirale qui tournent à des vitesses différentes, lueur au centre, particules aspirées.
   */
  private frost(x: number, y: number, owner: boolean): void {
    const spell = SPELLS.frost;
    const disc = this.fx.flat('disc', VORTEX.base, 0.3, false, 0.7);
    const edge = this.fx.flat('ring', VORTEX.edge, 0.8, true, 0.75);
    edge.geometry = new RingGeometry(0.955, 1, 72);
    const swirls = VORTEX.layers.map((l, i) => this.fx.swirl(l.color, 0, 0.85 + i * 0.12));
    swirls.forEach((m, i) => (m.rotation.z = i * 1.3));
    for (const m of [disc, edge, ...swirls]) {
      m.position.x = x;
      m.position.z = y;
    }
    const core = this.fx.glowSprite(VORTEX.core, spell.radius * 0.9, 0);
    core.position.set(x, 14, y);
    this.zones.push({ x, y, r: spell.radius, left: spell.duration, tick: 0, damage: this.player.atk * spell.dmgMul, owner, disc, edge, swirls, core, spin: 0 });
    if (owner) this.net.broadcast({ t: 'c', s: 'frost', x: Math.round(x), y: Math.round(y) });
    // ouverture : anneau violet et gerbe qui jaillit du centre
    this.fx.ring(x, y, spell.radius, VORTEX.edge, 350, 10);
    this.fx.burst(x, 18, y, 0xd9a8ff, 30, 260, 550, 1.1);
    this.fx.burst(x, 18, y, 0xffffff, 10, 160, 400, 0.7);
  }

  /** Assaut mental : instantané, sans projectile ; une onde psychique violette frappe autour de la cible. */
  /**
   * Rémanence du mage en (x, y) : apparaît après `delay` s (fondu d'entrée), reste `life` s en enflant un peu,
   * puis éclate en particules bleues sur toute sa hauteur.
   */
  private afterimage(pl: Player, x: number, y: number, z: number, delay: number, life: number): Object3D {
    const { root, mat } = pl.afterimage(x, y, undefined, z);
    root.visible = false;
    this.stage.scene.add(root);
    const fadeIn = delay > 0 ? 0.08 : 0;
    this.fx.animate(
      delay + life,
      (k) => {
        const t = k * (delay + life);
        if (t < delay) return;
        root.visible = true;
        const u = (t - delay) / life;
        mat.opacity = 0.55 * Math.min(1, fadeIn ? (t - delay) / fadeIn : 1) * (1 - u * 0.6);
        const s = 1 + u * 0.12;
        root.scale.set(s, s, s);
      },
      () => {
        root.removeFromParent();
        mat.dispose();
        for (const h of [8, 22, 38, 54]) this.fx.burst(x, z + h, y, h > 40 ? 0xbfe8ff : 0x5fb8ff, 14, 150, 520, 0.85);
        this.fx.ring(x, y, 30, 0x6ec8ff, 280, 3);
      },
    );
    return root;
  }

  /**
   * Entrave : la cible ne peut plus se déplacer pendant `SPELLS.root.duration` s. L'entrave est posée par celui qui
   * fait vivre les mobs (le chef la pose quand il reçoit le sort d'un autre joueur) ; l'effet se joue chez tous.
   */
  private bind(pl: Player, target: Mob, local: boolean): void {
    const spell = SPELLS.root;
    if (this.net.isLeader) target.root(spell.duration);
    // lien vivant : ses bouts suivent le bâton du lanceur et le corps de la cible
    this.fx.psyTether(() => pl.staffTip(), () => target.bodyPos(), 0.9, () => target.alive && !pl.dead);
    // nuage d'orage qui martèle la cible pendant toute l'entrave (chez tous les joueurs)
    const prev = this.bindClouds.get(target);
    if (prev) prev.until = this.now + spell.duration;
    else this.bindClouds.set(target, { cloud: this.fx.stormCloud(), next: 0, born: this.now, until: this.now + spell.duration });
    this.fx.burst(target.x, target.bodyY, target.y, 0xd9a8ff, 14, 160, 380, 0.8);
    target.psyHit();
    if (!local) return;
    this.net.broadcast({ t: 'c', s: 'root', m: target.id });
    this.damageMob(target, this.spellDamage(spell.dmgMul), 0, false);
  }

  /** Direction (normée) du perso vers le curseur ; curseur absent ou sur le perso : droit devant lui. */
  private aimDir(pl: Player): { dx: number; dy: number } {
    const g = this.pointer.over ? this.groundUnderPointer() : null;
    const d = g ? Math.hypot(g.x - pl.x, g.y - pl.y) : 0;
    if (!g || d < 2) return { dx: Math.sin(pl.facingAngle), dy: Math.cos(pl.facingAngle) };
    return { dx: (g.x - pl.x) / d, dy: (g.y - pl.y) / d };
  }

  /** Début de la charge du Laser arcanique (son propre perso) ; déjà en charge : rien. */
  private startLaserHold(): void {
    if (this.laserHold) return;
    const pl = this.player;
    const { dx, dy } = this.aimDir(pl);
    this.moveTarget = null;
    this.attacking = false;
    this.pendingCast = null;
    this.laserHold = { t: 0, key: this.castKey, dx, dy, fx: this.fx.laserCharge(SPELLS.laser.radius, laserRange, true, () => pl.staffTip()) };
    pl.castPose();
    this.net.broadcast({ t: 'c', s: 'laser' });
  }

  /**
   * Charge du laser, à chaque image : le perso reste sur place et tourne vers le curseur ; touche lâchée avant la fin
   * (ou mort) : charge perdue ; au bout de `LASER.charge` s : tir (mana, recharge, recul vers l'arrière).
   */
  private updateLaserHold(dt: number): void {
    const h = this.laserHold;
    if (!h) return;
    const pl = this.player;
    if (pl.dead) {
      h.fx.end();
      this.laserHold = null;
      this.net.broadcast({ t: 'c', s: 'laser', m: -1 });
      return;
    }
    // touche lâchée : tir tout de suite, à la portée de la charge atteinte
    const released = !!h.key && !this.keys.isDown(h.key);
    if (!released) h.t += dt;
    this.castLockT = Math.max(this.castLockT, 0.05);
    const aim = this.aimDir(pl);
    h.dx = aim.dx;
    h.dy = aim.dy;
    pl.faceToward(pl.x + h.dx * 50, pl.y + h.dy * 50);
    const k = Math.min(1, h.t / LASER.charge);
    h.fx.update(k, dt, pl.x, pl.y, h.dx, h.dy);
    if (!released && k < 1) return;
    h.fx.end();
    this.laserHold = null;
    const spell = SPELLS.laser;
    if (!CHEATS.infiniteMana) pl.mp = Math.max(0, pl.mp - spell.mana);
    this.cooldowns.laser = spell.cooldown;
    this.castLockT = 0.3;
    // recul du lanceur : vers l'arrière du tir
    const range = laserRange(k);
    const push = LASER.minRange + (1 - LASER.minRange) * k;
    this.recoilX = -h.dx * LASER.recoil * push;
    this.recoilY = -h.dy * LASER.recoil * push;
    // le point visé porte la portée : les autres joueurs tirent le même rayon
    this.net.broadcast({ t: 'c', s: 'laser', x: Math.round(pl.x + h.dx * range), y: Math.round(pl.y + h.dy * range) });
    this.fireLaser(pl, h.dx, h.dy, true, range);
  }

  /**
   * Tir du Laser arcanique d'un perso dans le sens (`dx`, `dy`) : un gros rayon part du bâton sur `range` unités (selon la charge) et
   * touche tous les mobs sur sa ligne (demi-largeur `radius`), qu'il repousse un peu dans le sens du tir. `local` : son
   * propre perso (secousse, dégâts).
   */
  private fireLaser(pl: Player, dx: number, dy: number, local: boolean, range: number): void {
    const spell = SPELLS.laser;
    pl.faceToward(pl.x + dx * 50, pl.y + dy * 50);
    pl.castPose();
    const from = pl.staffTip();
    const ex = pl.x + dx * range;
    const ey = pl.y + dy * range;
    const to = new Vector3(ex, this.world.heightAt(ex, ey) + Math.max(20, from.y - this.world.heightAt(pl.x, pl.y)) * 0.6, ey);
    this.fx.laserBeam(from, to, spell.radius, LASER.beam);
    if (local) this.stage.shake(220 * (range / spell.range), 0.008);
    for (const m of this.mobs) {
      if (!m.alive) continue;
      // distance du mob au segment du rayon
      const u = (m.x - pl.x) * dx + (m.y - pl.y) * dy;
      if (u < -m.def.radius || u > range + m.def.radius) continue;
      const off = Math.abs((m.x - pl.x) * dy - (m.y - pl.y) * dx);
      if (off > spell.radius + m.def.radius * 0.5) continue;
      this.fx.burst(m.x, m.bodyY, m.y, 0x7fe8ff, 10, 160, 380, 0.8);
      if (this.net.isLeader) m.knock(dx * LASER.knock, dy * LASER.knock);
      if (local) this.damageMob(m, this.spellDamage(spell.dmgMul), 0, false);
    }
  }

  /** Charges de laser des autres joueurs : l'effet suit leur bâton et leur orientation ; abandonnée au-delà de la charge. */
  private updateRemoteCharges(dt: number): void {
    for (const [r, c] of this.remoteCharges) {
      c.t += dt;
      if (r.dead || c.t > LASER.charge + 1 || !this.remotes.has(r.id)) {
        c.fx.end();
        this.remoteCharges.delete(r);
        continue;
      }
      c.fx.update(Math.min(1, c.t / LASER.charge), dt, r.x, r.y, Math.sin(r.facingAngle), Math.cos(r.facingAngle));
    }
  }

  /** Assaut mental d'un perso sur une cible ; `local` : son propre perso (secousse, dégâts). */
  private mindBlast(pl: Player, target: Mob, local: boolean): void {
    const spell = SPELLS.mind;
    const { x, y } = target;
    const from = pl.staffTip();
    this.fx.psyLink(from, target.bodyPos());
    this.psyVolley(from, x, y, target.bodyY, spell.radius);
    this.fx.psyBlast(x, y, target.bodyY, spell.radius);
    if (local) {
      this.net.broadcast({ t: 'c', s: 'mind', m: target.id });
      this.stage.shake(90, 0.003);
    }
    // l'onde touche les mobs `MIND_HIT_DELAY` s après le lancement (zone prise où était la cible au lancement) ;
    // les mobs touchés passent en poursuite (Mob.hurt) : c'est le sort d'aggro
    this.later(MIND_HIT_DELAY, () => {
      for (const m of this.mobsInRadius(x, y, spell.radius)) {
        m.psyHit();
        this.fx.burst(m.x, m.bodyY, m.y, 0xb46cff, 8, 120, 380, 0.7);
        // attiré vers le centre de l'onde (posé par celui qui fait vivre les mobs, comme le choc de la barrière)
        if (this.net.isLeader) m.knock((x - m.x) * 7 * MIND_PULL, (y - m.y) * 7 * MIND_PULL);
        if (local) this.damageMob(m, this.spellDamage(spell.dmgMul), 0, false);
      }
    });
  }

  /**
   * Gerbe de l'Assaut mental : `MIND_VOLLEY.count` petits projectiles violets partent du bâton à côté du lien,
   * en arcs décalés et échelonnés, et éclatent dans la zone de l'onde (visuel seul : les dégâts sont instantanés).
   */
  private psyVolley(from: Vector3, x: number, z: number, bodyY: number, radius: number): void {
    const dx = x - from.x;
    const dz = z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const side = new Vector3(-dz / len, 0, dx / len);
    for (let i = 0; i < MIND_VOLLEY.count; i++) {
      const delay = Math.random() * MIND_VOLLEY.spread;
      const fly = MIND_VOLLEY.fly * rand(0.8, 1.2);
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * radius * 0.85;
      const end = new Vector3(x + Math.cos(a) * rr, rand(4, bodyY + 10), z + Math.sin(a) * rr);
      const bend = rand(-1, 1) * MIND_VOLLEY.bend;
      const lift = rand(10, 40);
      const core = this.fx.glowSprite(0xd9a6ff, 7);
      const halo = this.fx.glowSprite(0x8a2cff, 30, 1);
      core.visible = halo.visible = false;
      const p = new Vector3();
      this.fx.animate(
        delay + fly,
        (k) => {
          const t = k * (delay + fly);
          if (t < delay) return;
          const u = (t - delay) / fly;
          p.lerpVectors(from, end, u);
          const arc = Math.sin(u * Math.PI);
          p.addScaledVector(side, bend * arc).y += lift * arc;
          core.position.copy(p);
          halo.position.copy(p);
          core.visible = halo.visible = true;
          if (Math.random() < 0.6) this.fx.glow.emit({ x: p.x, y: p.y, z: p.z, color: 0xb46cff, size: 10, sizeEnd: 0, life: 0.22, alpha: 0.8 });
        },
        () => {
          this.fx.dispose(core);
          this.fx.dispose(halo);
          this.fx.burst(end.x, end.y, end.z, 0xc58aff, 6, 110, 300, 0.6);
        },
      );
    }
  }

  private mobsInRadius(x: number, y: number, r: number): Mob[] {
    return this.mobs.filter((m) => m.alive && Math.hypot(m.x - x, m.y - y) <= r + m.def.radius * 0.5);
  }

  // ---------------------------------------------------------------- dégâts

  /**
   * Dégâts de son propre perso sur un mob (`stun` : étourdissement en s, 0 = aucun ; `canCrit` : critique possible). Le chef du groupe (ou le solo)
   * les applique ; sinon ils partent au chef, le chiffre et le flash s'affichent tout de suite.
   */
  private damageMob(mob: Mob, base: number, stun = 0, canCrit = true): void {
    // les sorts de zone (nova, vortex, assaut mental, tornade) ne font jamais de critique : seuls les coups sur une cible
    const crit = canCrit && Math.random() < PLAYER.critChance;
    const dmg = Math.max(1, Math.round(base * (crit ? PLAYER.critMul : 1)));
    this.player.lastCombat = this.now;
    this.hud.number(mob.headPos(), String(dmg), crit ? 'crit' : 'mob');
    if (this.net.isLeader) this.applyDamage(mob, dmg, stun, this.player);
    else {
      mob.flash();
      const leader = this.net.leaderId;
      if (leader) this.net.send(leader, { t: 'd', m: mob.id, d: dmg, ...(stun ? { st: stun } : {}) });
    }
  }

  /** Chef du groupe (ou solo) : applique des dégâts au mob, de la part d'un perso. */
  private applyDamage(mob: Mob, dmg: number, stun: number, by: Player): void {
    if (!mob.alive) return;
    if (mob.hurt(dmg, by)) {
      this.net.broadcast({ t: 'k', m: mob.id });
      this.onKill(mob);
    } else if (stun > 0) mob.stun(stun);
  }

  /** Mob tué (chez le chef, ou annoncé par lui) : effet, XP si son perso est assez près (toute l'XP, pour chaque joueur proche). */
  private onKill(mob: Mob): void {
    const pl = this.player;
    mob.die();
    this.fx.burst(mob.x, mob.bodyY, mob.y, 0xc9a7ff, 22, 160, 550, 1);
    if (this.target === mob) this.selectTarget(null);
    if (pl.dead || (this.net.online && Math.hypot(mob.x - pl.x, mob.y - pl.y) > PARTY_XP_RANGE)) return;
    const xp = xpForKill(mob.xp, mob.level, pl.level);
    this.hud.number(mob.headPos(24), `+${xp} XP`, 'xp');
    const ups = pl.gainXp(xp);
    const gear = this.loot.dropFrom(mob.x, mob.y, mob.bodyY, mob.level);
    if (gear && this.bagFree() <= 0) this.hud.message('Inventory full');
    if (ups > 0) {
      // colonne de lumière dorée qui s'abat sur le perso (elle le suit) et LEVEL UP! au-dessus de sa tête
      this.fx.levelUpBeam(() => pl.model.root.position.clone().setY(pl.z));
      this.hud.levelUp();
    }
  }

  /** Les slimes marchent au sol : poussés hors des volumes du décor (`MobHost.solid`). */
  solid(x: number, y: number, r: number): { x: number; y: number } {
    return this.world.move(x, y, r, 0);
  }

  /** Coup d'un mob (chez le chef) : sur son propre perso, appliqué ici ; sur un autre joueur, envoyé à ce joueur. */
  hitPlayer(mob: Mob, player: Player, damage: number): void {
    if (player !== this.player) this.net.send(player.id, { t: 'h', m: mob.id, d: damage });
    else this.takeHit(mob, damage);
  }

  /** Son propre perso est touché (les PV de chaque perso sont gérés par son joueur). */
  private takeHit(mob: Mob, damage: number): void {
    const pl = this.player;
    if (pl.dead) return;
    // défense (équipement) : retire une part des dégâts
    const dmg = Math.max(1, Math.round(damage * (1 - pl.guard) * rand(0.85, 1.15)));
    if (!CHEATS.infiniteHp) pl.hp -= dmg;
    pl.lastCombat = this.now;
    this.hud.number(new Vector3(pl.x, 90 + pl.z, pl.y), `-${dmg}`, 'player');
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
    this.hud.big('You died…\nBack to camp', '#ff8080', 2600);
  }

  private respawnPlayer(): void {
    const pl = this.player;
    pl.dead = false;
    pl.x = CAMP.x + 40;
    pl.y = CAMP.y;
    pl.hp = pl.maxHp;
    pl.mp = pl.maxMp;
    pl.resetHeight();
    this.stage.update(0, pl.x, pl.y, true);
    this.hud.fadeIn();
    this.fx.ring(pl.x, pl.y, 60, 0xffffff, 400);
  }

  // ---------------------------------------------------------------- boucle

  /** Une image ; `render` faux : simulation seule (onglet caché). */
  step(dt: number, render = true): void {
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
      this.chase = false;
    } else if (this.moveTarget) {
      toward(this.moveTarget.x, this.moveTarget.y, 4);
      if (mx === 0 && my === 0) this.moveTarget = null;
    } else if (t && this.pendingCast) toward(t.x, t.y, this.reach(SPELLS[this.pendingCast], t) - 15);
    else if (t && this.attacking && this.chase) toward(t.x, t.y, this.reach(this.attackSpell, t) - Math.min(20, this.attackSpell.range * 0.3));

    this.updateLaserHold(dt);
    this.updateRemoteCharges(dt);
    // recul du tir du laser (freiné en exp(−7 t), comme celui des mobs)
    if (Math.abs(this.recoilX) + Math.abs(this.recoilY) > 5) {
      const p = this.world.move(pl.x + this.recoilX * dt, pl.y + this.recoilY * dt, PLAYER.radius, pl.z);
      pl.x = p.x;
      pl.y = p.y;
      const k = Math.exp(-7 * dt);
      this.recoilX *= k;
      this.recoilY *= k;
      if (pl.dead) this.recoilX = this.recoilY = 0;
    }

    // pause de lancement de sort : le perso reste sur place (ses ordres de déplacement restent en mémoire)
    if (this.castLockT > 0) {
      this.castLockT -= dt;
      mx = 0;
      my = 0;
    }
    // élan du saut : en l'air sans direction, le perso garde celle qu'il avait au sol (ou la dernière donnée en l'air)
    // jusqu'à la réception ; au sol, l'élan suit le déplacement (nul à l'arrêt)
    if (pl.dead) this.airDrift.x = this.airDrift.y = 0;
    else if (pl.airborne && mx === 0 && my === 0) {
      mx = this.airDrift.x;
      my = this.airDrift.y;
    } else {
      this.airDrift.x = mx;
      this.airDrift.y = my;
    }
    pl.moving = mx !== 0 || my !== 0;
    if (pl.moving) {
      const wet = this.world.inWater(pl.x, pl.y) && pl.z < this.world.heightAt(pl.x, pl.y) + 1 ? WATER.slow : 1;
      const want = PLAYER.speed * pl.speedMul * dt * wet * (pl.spinning ? WHIRL.speedMul : 1) * (pl.hasteT > 0 ? BLINK_HASTE.speedMul : 1);
      const p = this.world.move(pl.x + mx * want, pl.y + my * want, PLAYER.radius, pl.z);
      // bloqué contre un arbre en allant vers un clic : on abandonne au bout de 0,4 s
      const moved = Math.hypot(p.x - pl.x, p.y - pl.y);
      this.stuckT = moved < want * 0.2 ? this.stuckT + dt : 0;
      if (this.moveTarget && this.stuckT > 0.4) this.moveTarget = null;
      pl.x = p.x;
      pl.y = p.y;
    }

    // sort en attente : lancé dès que la cible est à portée
    if (t && this.pendingCast && Math.hypot(t.x - pl.x, t.y - pl.y) <= this.reach(SPELLS[this.pendingCast], t)) this.castSpell(this.pendingCast);

    // auto-attaque : trait magique du bâton (mage), coups d'épée alternés (Blade) ; rien pendant la tornade
    const atk = this.attackSpell;
    if (t && this.attacking && !pl.dead && !pl.spinning && pl.attackCd <= 0 && Math.hypot(t.x - pl.x, t.y - pl.y) <= this.reach(atk, t)) {
      pl.attackCd = CLASSES[pl.cls].attackCooldown;
      if (atk.id === 'slash') this.bladeSlash(pl, t, true);
      else this.shootBolt(pl, t, this.spellDamage(atk.dmgMul));
      this.net.broadcast({ t: 'c', s: atk.id, m: t.id });
    }

    // étincelles bleues qui montent de la flamme du bâton (mage)
    if (!pl.dead && pl.cls === 'mage') {
      this.flameAcc += dt * 45;
      if (this.flameAcc >= 1) {
        const tip = pl.staffTip();
        for (; this.flameAcc >= 1; this.flameAcc--) {
          this.fx.glow.emit({ x: tip.x + rand(-2.5, 2.5), y: tip.y + rand(3, 7), z: tip.z + rand(-2.5, 2.5), vx: rand(-8, 8), vy: rand(30, 60), vz: rand(-8, 8), color: Math.random() < 0.3 ? 0xd8f0ff : 0x3f9cff, size: rand(5, 9), sizeEnd: 0, life: rand(0.35, 0.6), drag: 1.5 });
        }
      }
    }
    this.land(pl, dt);
    pl.regen(dt, this.now);
    pl.updateView(dt, mx, my);
    this.updateRemotes(dt);
    for (const p of this.players) this.wade(p, dt);
    this.updateWhirls(dt);
    this.updateHaste(dt);

    this.updateZones(dt);
    this.updateBarriers(dt);
    this.updateStunFx(dt);
    this.updateBindClouds(dt);
    const authority = this.net.isLeader;
    for (const m of this.mobs) m.update(dt, this, authority);
    if (authority) this.separateMobs();
    this.sendState(dt, authority);
    this.updateBolts(dt);
    this.pet.update(dt);
    for (const p of this.remotePets.values()) p.update(dt);
    this.updateLootTarget();
    this.loot.update(dt, () => this.pet.mouth());
    this.fx.update(dt);

    this.hover = this.pointer.over && !this.rotating ? this.pickMob(this.pointer.x, this.pointer.y) : null;
    const overDrop = !this.hover && !this.aiming && this.pointer.over && !this.rotating && this.pickDrop(this.pointer.x, this.pointer.y);
    this.stage.canvas.style.cursor = this.hover || overDrop ? 'pointer' : this.aiming ? 'crosshair' : 'default';
    this.drawMarks(dt);

    const zone = this.world.zoneAt(pl.x, pl.y);
    if (zone !== this.zone) {
      this.zone = zone;
      this.hud.zone(ZONE_NAMES[zone]);
    }

    if (!render) return;
    this.stage.update(dt, pl.x, pl.y, false, pl.z);
    this.stage.render();
    this.hud.update(dt);
  }

  /** Barrière psychique : dôme violet à la position du lanceur, pendant `SPELLS.barrier.duration` s. */
  private barrier(x: number, y: number, owner: boolean): void {
    const spell = SPELLS.barrier;
    const dome = this.fx.dome(0xffffff, 0.74);
    dome.position.set(x, 0.5, y);
    const edge = this.fx.flat('ring', 0xd9a8ff, 0.9, true, 0.9);
    edge.geometry = new RingGeometry(0.94, 1, 72);
    edge.position.x = x;
    edge.position.z = y;
    const shell = this.fx.domeGlow(0xa24dff, 0.4);
    shell.position.set(x, 0.5, y);
    const halo = this.fx.glowSprite(0xb46cff, spell.radius * 3, 0.5);
    halo.position.set(x, spell.radius * 0.7, y);
    this.barriers.push({ x, y, r: spell.radius, left: spell.duration, owner, dome, edge, shell, halo, hit: new Map(), flash: 1, age: 0 });
    if (owner) this.net.broadcast({ t: 'c', s: 'barrier', x: Math.round(x), y: Math.round(y) });
    this.fx.ring(x, y, spell.radius, 0xc77dff, 320, 8);
    this.fx.burst(x, 20, y, 0xd9a8ff, 22, 200, 450, 0.9);
  }

  /**
   * Mob étourdi, pendant tout l'étourdissement : anneau violet foncé hexagonal au sol, disque, halo, couronne qui tourne
   * au-dessus de la tête et volutes violettes qui montent en spirale (en plus des étoiles et de la teinte de `Mob`).
   */
  private updateStunFx(dt: number): void {
    for (const m of this.mobs) {
      const stunned = m.alive && m.stunT > 0;
      let fx = this.stunRings.get(m);
      if (!stunned) {
        if (fx) {
          for (const mesh of [fx.ring, fx.disc, fx.crown]) {
            mesh.geometry.dispose();
            this.fx.dispose(mesh);
          }
          this.fx.dispose(fx.halo);
          this.stunRings.delete(m);
        }
        continue;
      }
      const r = m.def.radius * m.def.scale;
      if (!fx) {
        const ring = this.fx.flat('ring', 0x6a1fd0, 0.95, false, 1.2);
        ring.geometry = new RingGeometry(0.66, 1, 6, 1);
        const disc = this.fx.flat('disc', 0x3a0a8a, 0.45, false, 1.1);
        const halo = this.fx.glowSprite(0x7a2ce0, r * 7, 0.55);
        const crown = this.fx.flat('ring', 0x8a3dff, 0.95, false, 0);
        crown.geometry = new RingGeometry(0.78, 1, 40, 1);
        fx = { ring, disc, halo, crown };
        this.stunRings.set(m, fx);
        this.fx.burst(m.x, m.bodyY, m.y, 0x8a3dff, 26, 220, 480, 1.3);
        this.fx.ring(m.x, m.y, r * 4.2, 0x7a2ce0, 380, 9);
      }
      const t = this.now;
      const pulse = Math.sin(t * 8);
      const rr = r * (2.7 + pulse * 0.15);
      fx.ring.position.set(m.x, 1.2, m.y);
      fx.ring.scale.set(rr, rr, 1);
      fx.ring.rotation.z = t * 2.5;
      (fx.ring.material as MeshBasicMaterial).opacity = 0.85 + 0.1 * pulse;
      fx.disc.position.set(m.x, 1.1, m.y);
      fx.disc.scale.setScalar(rr * 0.95);
      (fx.disc.material as MeshBasicMaterial).opacity = 0.4 + 0.1 * pulse;
      fx.halo.position.set(m.x, m.bodyY, m.y);
      fx.halo.scale.setScalar(r * (7 + 0.8 * pulse));
      fx.halo.material.opacity = 0.45 + 0.12 * pulse;
      const cr = r * 1.9;
      fx.crown.position.set(m.x, m.bodyY + r * 2.2, m.y);
      fx.crown.scale.set(cr, cr, 1);
      fx.crown.rotation.z = -t * 4;
      for (let k = 55 * dt; k > 0; k--) {
        if (k < 1 && Math.random() > k) break;
        const a = rand(0, Math.PI * 2);
        const d = r * rand(1, 1.8);
        this.fx.glow.emit({
          x: m.x + Math.cos(a) * d,
          y: m.bodyY + rand(-0.8, 0.4) * r,
          z: m.y + Math.sin(a) * d,
          vx: -Math.sin(a) * 80,
          vy: rand(35, 75),
          vz: Math.cos(a) * 80,
          color: Math.random() < 0.7 ? 0x6a1fd0 : 0x9a4dff,
          size: rand(16, 30),
          sizeEnd: 0,
          life: rand(0.4, 0.7),
          drag: 1.5,
          alpha: 1.2,
        });
      }
    }
  }

  /**
   * Arcane Bind, pendant toute l'entrave : gros nuage d'orage violet qui « pop » à la verticale du mob et le martèle
   * d'éclairs violets en continu ; il se dissout à la fin (ou à la mort du mob).
   */
  private updateBindClouds(dt: number): void {
    for (const [m, fx] of this.bindClouds) {
      if (!m.alive || this.now >= fx.until) {
        const c = fx.cloud.position;
        this.fx.burst(c.x, c.y, c.z, 0x6a3ab0, 10, 90, 300, 0.8);
        this.fx.disposeCloud(fx.cloud);
        this.bindClouds.delete(m);
        continue;
      }
      const r = m.def.radius * m.def.scale;
      const t = this.now - fx.born;
      // le nuage « pop » à la verticale du mob (grossit avec rebond), puis flotte en se dandinant
      const k = Math.min(1, t / 0.28);
      const pop = k < 1 ? 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2) : 1;
      const size = Math.max(r * 2.6, 26) * pop * (1 + Math.sin(this.now * 6) * 0.04);
      const top = m.bodyY + Math.max(r * 5, 62) + Math.sin(this.now * 3) * 2;
      fx.cloud.position.set(m.x, top, m.y);
      fx.cloud.scale.setScalar(Math.max(0.01, size));
      fx.cloud.rotation.y = Math.sin(this.now * 1.5) * 0.3;
      // éclairs violets qui martèlent le mob en continu : du dessous du nuage jusque sur son corps
      fx.next -= dt;
      if (fx.next <= 0 && t > 0.12) {
        fx.next = rand(0.06, 0.13);
        const from = new Vector3(m.x + rand(-0.5, 0.5) * size, top - size * 0.35, m.y + rand(-0.5, 0.5) * size);
        const to = new Vector3(m.x + rand(-0.5, 0.5) * r, m.bodyY + rand(0, 0.7) * r, m.y + rand(-0.5, 0.5) * r);
        this.fx.bolt(from, to, rand(100, 150), Math.random() < 0.5 ? 0xd2a8ff : 0xb57bff, Math.random() < 0.5 ? 0x7a2ce0 : 0x5a14c0, 10);
      }
    }
  }

  private updateBarriers(dt: number): void {
    const spell = SPELLS.barrier;
    this.barriers = this.barriers.filter((b) => {
      b.left -= dt;
      b.age += dt;
      b.flash = Math.max(0, b.flash - dt * 3.5);
      for (const [m, t] of b.hit) {
        if (t - dt <= 0) b.hit.delete(m);
        else b.hit.set(m, t - dt);
      }
      for (const m of this.mobs) {
        if (!m.alive || b.hit.has(m)) continue;
        const dx = m.x - b.x;
        const dy = m.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d - m.def.radius * m.def.scale > b.r) continue;
        // choc : le mob est repoussé vers l'extérieur (droit devant le lanceur s'il est pile au centre)
        const nx = d > 1 ? dx / d : Math.sin(this.player.facingAngle);
        const ny = d > 1 ? dy / d : Math.cos(this.player.facingAngle);
        b.hit.set(m, BARRIER.rehit);
        b.flash = 1;
        if (this.net.isLeader) m.knock(nx * BARRIER.knock, ny * BARRIER.knock);
        this.fx.psyPop(b.x + nx * Math.min(d, b.r), m.bodyY, b.y + ny * Math.min(d, b.r));
        m.psyHit();
        if (b.owner) this.damageMob(m, this.spellDamage(spell.dmgMul), 0, false);
      }
      // dôme : apparaît en gonflant, respire, s'illumine à chaque choc, s'efface sur la dernière demi-seconde
      const grow = Math.min(1, b.age / 0.2);
      const fade = Math.min(1, b.left / 0.5);
      const r = b.r * (0.4 + 0.6 * grow) * (1 + Math.sin(b.age * 5) * 0.015);
      b.dome.scale.set(r, r * BARRIER.height, r);
      b.shell.scale.set(r * 1.06, r * BARRIER.height * 1.05, r * 1.06);
      (b.shell.material as MeshBasicMaterial).opacity = (0.38 + 0.1 * Math.sin(b.age * 6) + 0.5 * b.flash) * fade;
      b.halo.scale.setScalar(b.r * (3 + 0.25 * Math.sin(b.age * 5) + b.flash));
      b.halo.material.opacity = (0.45 + 0.4 * b.flash) * fade;
      const dm = b.dome.material as MeshBasicMaterial;
      dm.opacity = (0.72 + 0.04 * Math.sin(b.age * 4) + 0.2 * b.flash) * fade;
      // le motif défile : il tourne autour du dôme et monte vers le sommet
      dm.map?.offset.set(b.age * 0.35, -b.age * 0.5);
      b.edge.scale.set(r, r, 1);
      (b.edge.material as MeshBasicMaterial).opacity = (0.75 + 0.25 * b.flash) * fade;
      b.edge.scale.set(r * 1.06, r * 1.06, 1);
      if (b.left > 0) return true;
      b.edge.geometry.dispose();
      this.fx.disposeDome(b.dome);
      b.shell.geometry.dispose();
      this.fx.dispose(b.shell);
      this.fx.dispose(b.halo);
      this.fx.dispose(b.edge);
      return false;
    });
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
        if (z.owner) for (const m of inside) this.damageMob(m, z.damage * 0.5, 0, false);
      }
      const spell = SPELLS.frost;
      // ouverture (le vortex grandit en 0,35 s) et fermeture (il s'efface en 0,6 s)
      const open = Math.min(1, (spell.duration - z.left) / 0.35);
      const grow = 1 - (1 - open) * (1 - open);
      const fade = Math.min(1, z.left / 0.6);
      const pulse = 0.5 + Math.sin(this.now * 5) * 0.5;
      const r = z.r * (0.25 + 0.75 * grow);
      z.spin += dt;
      (z.disc.material as MeshBasicMaterial).opacity = (0.3 + 0.08 * pulse) * fade * grow;
      (z.edge.material as MeshBasicMaterial).opacity = (0.55 + 0.3 * pulse) * fade;
      z.disc.scale.set(r, r, 1);
      z.edge.scale.set(r, r, 1);
      z.swirls.forEach((m, i) => {
        const l = VORTEX.layers[i];
        m.rotation.z = i * 1.3 + z.spin * l.speed;
        const s = r * l.size * (1 + 0.04 * Math.sin(this.now * 3 + i * 2));
        m.scale.set(s, s, 1);
        (m.material as MeshBasicMaterial).opacity = l.opacity * fade * grow;
      });
      const cs = z.r * (0.75 + 0.2 * pulse) * grow;
      z.core.scale.set(cs, cs, 1);
      z.core.material.opacity = 0.55 * fade * grow;
      // particules : aspirées du bord vers le centre en tournant, et étincelles qui montent du cœur
      const emit = (n: number): number => Math.floor(n * dt * fade) + (Math.random() < (n * dt * fade) % 1 ? 1 : 0);
      for (let i = emit(VORTEX.swirlParticles); i > 0; i--) {
        const a = Math.random() * Math.PI * 2;
        const d = r * rand(0.55, 1);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        // vitesse : surtout tangentielle (sens de rotation des spirales), un peu vers le centre
        const vt = rand(110, 190);
        const vr = -rand(50, 90);
        const roll = Math.random();
        this.fx.glow.emit({
          x: z.x + cos * d,
          y: rand(3, 16),
          z: z.y + sin * d,
          vx: -sin * vt + cos * vr,
          vy: rand(8, 40),
          vz: cos * vt + sin * vr,
          color: roll < 0.5 ? 0xb060ff : roll < 0.85 ? 0xe59bff : 0xffffff,
          size: rand(7, 15),
          sizeEnd: 0,
          life: rand(0.45, 0.8),
          drag: 1.6,
          alpha: 1.3,
        });
      }
      for (let i = emit(VORTEX.riseParticles); i > 0; i--) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * r * 0.45;
        this.fx.glow.emit({ x: z.x + Math.cos(a) * d, y: rand(4, 12), z: z.y + Math.sin(a) * d, vx: rand(-10, 10), vy: rand(70, 150), vz: rand(-10, 10), color: Math.random() < 0.6 ? 0xd9a8ff : 0xffffff, size: rand(5, 10), sizeEnd: 0, life: rand(0.6, 1.1), drag: 0.8, alpha: 1.2 });
      }
    }
    this.zones = this.zones.filter((z) => {
      if (z.left > 0) return true;
      z.edge.geometry.dispose();
      this.fx.dispose(z.disc);
      this.fx.dispose(z.edge);
      for (const m of z.swirls) this.fx.dispose(m);
      this.fx.dispose(z.core);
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
      const way = d > 0.001 ? dir.clone().divideScalar(d) : new Vector3(0, 0, 1);
      // cible morte en route : le trait s'éteint sur place en petit éclat
      if (!b.target.alive) {
        this.fx.boltPop(b.pos, way, 0.55);
        return end();
      }
      if (d <= step + 6) {
        this.fx.boltPop(target, way);
        if (b.local) this.damageMob(b.target, b.damage);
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

  /** Trait magique de l'auto-attaque, du cristal du bâton vers la cible (`damage` > 0 : son propre trait). */
  private shootBolt(pl: Player, target: Mob, damage: number): void {
    pl.faceToward(target.x, target.y);
    pl.castPose();
    const core = this.fx.glowSprite(0xffffff, 14);
    const halo = this.fx.glowSprite(0x3fd0ff, 40, 0.9);
    this.bolts.push({ core, halo, pos: pl.staffTip(), target, damage, local: pl === this.player });
  }

  /**
   * Saut et chute de son perso sur le décor (`World.floorAt`) ; à l'atterrissage, petit nuage de poussière
   * (et anneau quand c'est le sol).
   */
  private land(pl: Player, dt: number): void {
    const floor = this.world.floorAt(pl.x, pl.y, pl.z, PLAYER.radius * 0.6);
    const impact = pl.updateJump(dt, floor);
    if (impact < 150) return;
    this.fx.burst(pl.x, 4 + pl.z, pl.y, 0xe8d8b0, 12, 90, 350, 0.7);
    if (pl.z - this.world.heightAt(pl.x, pl.y) < 1) this.fx.ring(pl.x, pl.y, 26, 0xffffff, 250, 3);
  }

  // ---------------------------------------------------------------- réseau

  /** Change son nom (mémorisé, diffusé avec son état). */
  setName(name: string): void {
    const n = name.trim().slice(0, 16);
    if (!n) return;
    this.player.name = n;
    try {
      localStorage.setItem(NAME_KEY, n);
    } catch {
      // stockage indisponible
    }
  }

  /** Crée un groupe ; renvoie son code (null : échec, message affiché). */
  async hostParty(): Promise<string | null> {
    try {
      const code = await this.net.host();
      this.setInviteUrl(code);
      this.hud.message(`Party created: ${code}`);
      return code;
    } catch {
      this.hud.message('Could not create a party');
      return null;
    }
  }

  async joinParty(code: string): Promise<boolean> {
    const c = code.trim();
    if (!c) return false;
    try {
      await this.net.join(c);
      this.setInviteUrl(this.net.code ?? c);
      this.hud.message(`Joined party ${this.net.code ?? c}`);
      return true;
    } catch {
      this.hud.message('Party not found');
      this.setInviteUrl(null);
      return false;
    }
  }

  async leaveParty(): Promise<void> {
    await this.net.leave();
    this.clearRemotes();
    this.setInviteUrl(null);
    this.hud.message('You left the party');
  }

  /** Lien d'invitation : la page avec `?party=CODE`. */
  inviteLink(): string {
    const url = new URL(window.location.href);
    url.search = '';
    if (this.net.code) url.searchParams.set('party', this.net.code);
    return url.toString();
  }

  private setInviteUrl(code: string | null): void {
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('party', code);
    else url.searchParams.delete('party');
    window.history.replaceState(null, '', url.toString());
  }

  private setupNet(): void {
    const net = this.net;
    net.onMessage = (peer, msg) => this.onNetMessage(peer, msg);
    net.onPeerLeft = (peer) => this.removeRemote(peer);
    net.onClosed = () => {
      this.clearRemotes();
      this.hud.message('Disconnected from the party');
    };
    net.onLeader = () => {
      if (net.online && net.isLeader && this.remotes.size > 0) this.hud.message('You now lead the party');
    };
    // lien d'invitation : ?party=CODE rejoint le groupe au chargement
    const code = new URLSearchParams(window.location.search).get('party');
    if (code) void this.joinParty(code);
  }

  private onNetMessage(peer: string, msg: NetMsg): void {
    switch (msg.t) {
      case 'p':
        return this.onPlayerState(peer, msg);
      case 'm':
        // état des mobs : seulement celui du chef actuel (un ancien chef peut encore en envoyer un)
        if (!this.net.isLeader && peer === this.net.leaderId) for (const row of msg.m) this.mobById.get(row[0])?.applyRow(row as MobRow);
        return;
      case 'c': {
        const r = this.remotes.get(peer);
        if (r) this.onRemoteCast(r, msg);
        return;
      }
      case 'j': {
        const r = this.remotes.get(peer);
        if (r) this.fx.burst(r.x, 4 + r.z, r.y, 0xe8d8b0, 8, 70, 300, 0.6);
        return;
      }
      case 'd': {
        const mob = this.mobById.get(msg.m);
        const by = this.remotes.get(peer);
        if (this.net.isLeader && mob && by) this.applyDamage(mob, msg.d, msg.st ?? 0, by);
        return;
      }
      case 'h': {
        const mob = this.mobById.get(msg.m);
        if (mob) this.takeHit(mob, msg.d);
        return;
      }
      case 'k': {
        const mob = this.mobById.get(msg.m);
        if (mob && !this.net.isLeader) this.onKill(mob);
        return;
      }
    }
  }

  private onPlayerState(peer: string, s: PlayerState): void {
    if (s.v !== PROTOCOL) {
      if (!this.versionWarned) this.hud.message('A party member runs another game version: reload the page');
      this.versionWarned = true;
      return;
    }
    let r = this.remotes.get(peer);
    if (!r) {
      r = new Player(this.stage.scene, s.x, s.y, peer, s.name, true, s.cl);
      this.remotes.set(peer, r);
      this.remotePets.set(peer, new Pet(this.stage.scene, r, this.world, null));
      this.hud.message(`${s.name} joined the party`);
    }
    // réapparition au camp ou grand écart : saute directement à la position reçue
    if ((r.dead && !s.dead) || Math.hypot(s.x - r.x, s.y - r.y) > 400) {
      r.x = s.x;
      r.y = s.y;
    }
    if (s.cl !== r.cls && CLASS_IDS.includes(s.cl)) r.setClass(s.cl);
    r.netX = s.x;
    r.netY = s.y;
    r.netZ = s.z;
    r.netAir = s.air === 1;
    r.name = s.name;
    r.setFacing(s.f / 100);
    r.moving = s.mv === 1;
    r.dead = s.dead === 1;
    r.hp = s.hp;
    r.maxHp = s.mhp;
    r.level = s.lv;
    r.lastSeen = this.now;
  }

  /** Sort d'un autre joueur : son effet rejoué sur son perso (les dégâts viennent du chef). */
  private onRemoteCast(r: Player, c: CastMsg): void {
    const mob = c.m !== undefined ? this.mobById.get(c.m) : undefined;
    if (c.s === 'attack') {
      if (mob?.alive) this.shootBolt(r, mob, 0);
      return;
    }
    if (c.s === 'slash') {
      if (mob?.alive) this.bladeSlash(r, mob, false);
      return;
    }
    if (c.s === 'whirl') return this.whirl(r, false);
    if (c.s === 'dash' && c.x !== undefined && c.y !== undefined && c.fx !== undefined && c.fy !== undefined) {
      this.dashFx(r, { x: c.fx, y: c.fy }, { x: c.x, y: c.y }, mob, 0);
      return;
    }
    if (c.s === 'blink' && c.x !== undefined && c.y !== undefined && c.fx !== undefined && c.fy !== undefined) {
      r.faceToward(c.x, c.y);
      r.castPose();
      this.blinkFx(r, { x: c.fx, y: c.fy }, { x: c.x, y: c.y });
      return;
    }
    if (c.s === 'potion') return this.drinkPotion(r, false);
    r.castPose();
    if (c.s === 'nova') this.nova(r, false);
    else if (c.s === 'frost' && c.x !== undefined && c.y !== undefined) {
      r.faceToward(c.x, c.y);
      this.frost(c.x, c.y, false);
    } else if (c.s === 'barrier' && c.x !== undefined && c.y !== undefined) {
      this.barrier(c.x, c.y, false);
    } else if (c.s === 'root' && mob?.alive) {
      r.faceToward(mob.x, mob.y);
      this.bind(r, mob, false);
    } else if (c.s === 'mind' && mob?.alive) {
      r.faceToward(mob.x, mob.y);
      this.mindBlast(r, mob, false);
    } else if (c.s === 'laser') {
      // début de charge (sans point), annulation (m = −1) ou tir (point visé)
      this.remoteCharges.get(r)?.fx.end();
      this.remoteCharges.delete(r);
      if (c.x !== undefined && c.y !== undefined) {
        const d = Math.hypot(c.x - r.x, c.y - r.y) || 1;
        this.fireLaser(r, (c.x - r.x) / d, (c.y - r.y) / d, false, d);
      } else if (c.m === undefined) {
        this.remoteCharges.set(r, { t: 0, fx: this.fx.laserCharge(SPELLS.laser.radius, laserRange, false, () => r.staffTip()) });
      }
    }
  }

  /** Persos des autres joueurs : glissent vers la position reçue ; disparaissent sans nouvelles. */
  /**
   * Perso qui marche dans l'étang (pieds au fond, pas en l'air) : petites gerbes d'eau et ronds à la surface, à
   * chaque pas ; une grosse gerbe quand il retombe d'un saut dans l'eau.
   */
  private wade(p: Player, dt: number): void {
    let w = this.wadeAcc.get(p);
    if (!w) this.wadeAcc.set(p, (w = { acc: 0, x: p.x, y: p.y }));
    const speed = Math.hypot(p.x - w.x, p.y - w.y) / Math.max(dt, 1e-4);
    w.x = p.x;
    w.y = p.y;
    const bottom = this.world.heightAt(p.x, p.y);
    const inWater = !p.dead && this.world.inWater(p.x, p.y);
    const airborne = p.z > bottom + 1;
    if (!inWater || airborne) {
      // encore en l'air au-dessus de l'eau : on retient la chute pour la gerbe d'arrivée
      w.acc = inWater && airborne ? -1 : 0;
      return;
    }
    if (w.acc < 0) {
      this.fx.splash(p.x, p.y, this.world.waterLevel(p.x, p.y), 2.2);
      w.acc = 0;
      return;
    }
    if (speed < 20) return;
    w.acc += dt * (speed / PLAYER.speed) * 5.5;
    if (w.acc >= 1) {
      w.acc = 0;
      this.fx.splash(p.x, p.y, this.world.waterLevel(p.x, p.y), 1);
    }
  }

  private updateRemotes(dt: number): void {
    const k = Math.min(1, dt * 12);
    for (const r of [...this.remotes.values()]) {
      if (this.now - r.lastSeen > REMOTE_TIMEOUT) {
        this.removeRemote(r.id);
        continue;
      }
      r.x += (r.netX - r.x) * k;
      r.y += (r.netY - r.y) * k;
      r.z += (r.netZ - r.z) * k;
      r.updateView(dt, 0, 0);
    }
    this.players = [this.player, ...this.remotes.values()];
  }

  private removeRemote(peer: string): void {
    const r = this.remotes.get(peer);
    if (!r) return;
    r.remove();
    this.remotes.delete(peer);
    this.remotePets.get(peer)?.remove();
    this.remotePets.delete(peer);
    this.hud.message(`${r.name} left the party`);
  }

  private clearRemotes(): void {
    for (const r of this.remotes.values()) r.remove();
    this.remotes.clear();
    for (const p of this.remotePets.values()) p.remove();
    this.remotePets.clear();
    this.players = [this.player];
  }

  /** Diffuse son état (chacun) et celui des mobs (le chef), aux cadences de SEND_RATE. */
  private sendState(dt: number, authority: boolean): void {
    if (!this.net.online) return;
    const pl = this.player;
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / SEND_RATE.player;
      this.net.broadcast(
        {
          t: 'p',
          v: PROTOCOL,
          name: pl.name,
          cl: pl.cls,
          x: Math.round(pl.x),
          y: Math.round(pl.y),
          z: Math.round(pl.z),
          air: pl.airborne ? 1 : 0,
          f: Math.round(pl.facingAngle * 100),
          mv: pl.moving ? 1 : 0,
          dead: pl.dead ? 1 : 0,
          hp: Math.ceil(pl.hp),
          mhp: pl.maxHp,
          lv: pl.level,
        },
        false,
      );
    }
    if (!authority) return;
    this.mobSendT -= dt;
    if (this.mobSendT <= 0) {
      this.mobSendT = 1 / SEND_RATE.mobs;
      this.net.broadcast({ t: 'm', m: this.mobs.map((m) => m.toRow()) }, false);
    }
  }
}
