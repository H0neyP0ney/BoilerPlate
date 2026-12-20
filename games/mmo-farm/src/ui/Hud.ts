import type { Vector3 } from 'three';
import { FONT } from '../config';
import { levelColor } from '../data/progression';
import { ACTION_BAR, SPELLS, type SpellId } from '../data/spells';
import { ICONS, PORTRAIT } from '../art/textures';
import type { Mob } from '../game/Mob';
import type { Player } from '../game/Player';

const HELP = [
  'ZQSD / flèches : se déplacer (par rapport à la caméra)',
  'Clic gauche au sol : marcher jusque-là (maintenu : suivre le curseur)',
  'Clic gauche sur un mob : le cibler (re-clic : attaquer)',
  'Clic droit maintenu : tourner la caméra · Molette : zoom',
  'Espace : attaquer la cible · Tab : cible suivante',
  'A : téléportation vers le curseur',
  "F : nova autour de soi (15 % d'étourdir)",
  'X : sol givré sous le curseur (ralentit)',
  'R : assaut mental sur la cible',
  'Échap : annuler · H : aide',
];

const CSS = `
#hud { position: fixed; inset: 0; pointer-events: none; font-family: ${FONT}; color: #fff; user-select: none; overflow: hidden; }
#hud .stroke { text-shadow: -2px -2px 0 #0e1a3a, 2px -2px 0 #0e1a3a, -2px 2px 0 #0e1a3a, 2px 2px 0 #0e1a3a, 0 2px 0 #0e1a3a, 0 -2px 0 #0e1a3a, 2px 0 0 #0e1a3a, -2px 0 0 #0e1a3a; }
#hud .panel { background: linear-gradient(#2c4a8f, #1f3266); border: 3px solid #f2b632; box-shadow: 0 0 0 3px #0e1a3a, 0 6px 14px rgba(0,0,0,.35); border-radius: 14px; }
#hud .bar { position: relative; height: 16px; background: #0e1a3a; border-radius: 9px; overflow: hidden; box-shadow: inset 0 0 0 2px #0e1a3a; }
#hud .bar > i { position: absolute; left: 2px; top: 2px; bottom: 2px; border-radius: 7px; transition: width .12s; }
#hud .bar > i.ghost { background: #fff; opacity: .75; transition: none; }
#hud .bar > b { position: absolute; inset: 0; font-size: 11px; line-height: 16px; text-align: center; font-weight: bold; }
#hud .hp > i:not(.ghost) { background: linear-gradient(#ff7a80, #f0434a 55%, #c22a32); }
#hud .mp > i { background: linear-gradient(#7cc6ff, #3aa0ff 55%, #1f6fd0); }
#hud #player { position: absolute; left: 12px; top: 12px; width: 280px; height: 78px; }
#hud #portrait { position: absolute; left: -2px; top: -2px; width: 82px; height: 82px; border-radius: 50%; border: 3px solid #f2b632; box-shadow: 0 0 0 3px #0e1a3a; background: #3a7fd8 center/cover; }
#hud #plvl { position: absolute; left: 22px; top: 64px; min-width: 34px; padding: 0 5px; height: 22px; line-height: 22px; text-align: center; font-weight: bold; font-size: 14px; color: #ffd34f; background: #1f3266; border: 2px solid #f2b632; border-radius: 11px; box-shadow: 0 0 0 2px #0e1a3a; }
#hud #pname { position: absolute; left: 92px; top: 6px; font-weight: bold; font-size: 15px; }
#hud #player .hp { position: absolute; left: 90px; right: 12px; top: 28px; }
#hud #player .mp { position: absolute; left: 90px; right: 12px; top: 50px; }
#hud #target { position: absolute; left: 50%; top: 12px; width: 300px; margin-left: -150px; height: 60px; display: none; }
#hud #tname { position: absolute; left: 0; right: 0; top: 7px; text-align: center; font-weight: bold; font-size: 16px; }
#hud #target .hp { position: absolute; left: 14px; right: 14px; top: 32px; }
#hud #bar { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; gap: 8px; padding: 10px; pointer-events: auto; }
#hud .slot { position: relative; width: 58px; height: 58px; border-radius: 12px; background: #0e1a3a; cursor: pointer; box-shadow: inset 0 0 0 2px #f2b632; }
#hud .slot:hover { box-shadow: inset 0 0 0 2px #fff2b8, 0 0 10px #ffd34f; }
#hud .slot.aiming { box-shadow: inset 0 0 0 3px #b48cff, 0 0 12px #b48cff; }
#hud .slot img { position: absolute; left: 4px; top: 4px; width: 50px; height: 50px; border-radius: 9px; }
#hud .slot .cd { position: absolute; left: 4px; top: 4px; width: 50px; height: 50px; border-radius: 9px; }
#hud .slot .cdt { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: bold; }
#hud .slot .key { position: absolute; left: 5px; top: 2px; font-size: 14px; font-weight: bold; }
#hud .slot .key.small { font-size: 10px; }
#hud .slot .cost { position: absolute; right: 5px; bottom: 2px; font-size: 10px; font-weight: bold; color: #9fc4ff; }
#hud #xp { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: #0e1a3a; }
#hud #xp > i { position: absolute; left: 0; top: 2px; bottom: 2px; background: linear-gradient(#ffe27a, #ffcf3a 55%, #e0a51a); }
#hud #xp > b { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font-size: 12px; font-weight: bold; }
#hud #msg { position: absolute; left: 0; right: 0; bottom: 120px; text-align: center; font-size: 18px; font-weight: bold; color: #ffd34f; opacity: 0; transition: opacity .4s; }
#hud #zone { position: absolute; left: 0; right: 0; top: 110px; text-align: center; font-size: 32px; font-weight: bold; opacity: 0; transition: opacity .6s, transform .6s; }
#hud #big { position: absolute; left: 0; right: 0; top: 34%; text-align: center; font-size: 40px; font-weight: bold; white-space: pre; opacity: 0; transition: opacity .5s; }
#hud #big.pop { animation: pop .35s cubic-bezier(.3,1.6,.6,1); }
@keyframes pop { from { transform: scale(.5); } to { transform: scale(1); } }
#hud #help { position: absolute; right: 12px; top: 12px; padding: 10px 14px; font-size: 13px; line-height: 1.55; background: rgba(31,50,102,.9); border-radius: 10px; white-space: pre; pointer-events: auto; }
#hud #tip { position: absolute; display: none; padding: 8px 10px; font-size: 13px; line-height: 1.45; background: rgba(31,50,102,.95); border-radius: 8px; transform: translate(-50%, -100%); white-space: pre-wrap; max-width: 260px; }
#hud #fade { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity .4s; }
#hud .label { position: absolute; transform: translate(-50%, -100%); text-align: center; white-space: nowrap; font-size: 12px; font-weight: bold; }
#hud .label .lbar { width: 44px; height: 5px; margin: 2px auto 0; background: #000; border: 1px solid #000; position: relative; }
#hud .label .lbar i { position: absolute; left: 0; top: 0; bottom: 0; }
#hud .num { position: absolute; transform: translate(-50%, -50%); font-weight: bold; font-style: italic; white-space: nowrap; }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

interface Slot {
  id: SpellId;
  root: HTMLDivElement;
  cd: HTMLDivElement;
  cdt: HTMLDivElement;
}

interface FloatNum {
  el: HTMLDivElement;
  pos: Vector3;
  t: number;
}

interface Label {
  root: HTMLDivElement;
  name: HTMLDivElement;
  bar: HTMLDivElement;
  ghost: HTMLElement;
  fill: HTMLElement;
}

export interface HudHost {
  useSlot(id: SpellId): void;
  readonly cooldowns: Record<SpellId, number>;
  readonly aiming: SpellId | null;
  readonly player: Player;
  readonly target: Mob | null;
  readonly mobs: Mob[];
  /** Position à l'écran d'un point du monde (null : derrière la caméra). */
  project(p: Vector3): { x: number; y: number } | null;
}

/** Interface en HTML par-dessus le canvas : cadres joueur / cible, barre d'action, barre d'XP, noms, dégâts, messages. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly slots: Slot[];
  private readonly labels = new Map<Mob, Label>();
  private nums: FloatNum[] = [];
  private readonly q: Record<string, HTMLElement> = {};
  private msgTimer = 0;
  private zoneTimer = 0;
  private bigTimer = 0;

  constructor(private readonly host: HudHost) {
    el('style', document.head).textContent = CSS;
    this.root = el('div', document.body);
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div id="labels"></div><div id="nums"></div>
      <div id="player" class="panel">
        <div id="portrait"></div><div id="plvl"></div>
        <div id="pname" class="stroke">Mage</div>
        <div class="bar hp"><i class="ghost"></i><i></i><b class="stroke"></b></div>
        <div class="bar mp"><i></i><b class="stroke"></b></div>
      </div>
      <div id="target" class="panel"><div id="tname" class="stroke"></div><div class="bar hp"><i class="ghost"></i><i></i><b class="stroke"></b></div></div>
      <div id="bar" class="panel"></div>
      <div id="xp"><i></i><b class="stroke"></b></div>
      <div id="msg" class="stroke"></div><div id="zone" class="stroke"></div><div id="big" class="stroke"></div>
      <div id="help" class="stroke">${HELP.join('\n')}</div>
      <div id="tip"></div><div id="fade"></div>`;
    for (const id of ['labels', 'nums', 'plvl', 'target', 'tname', 'bar', 'xp', 'msg', 'zone', 'big', 'help', 'tip', 'fade', 'player', 'portrait']) {
      this.q[id] = this.root.querySelector(`#${id}`)!;
    }
    this.q.portrait.style.backgroundImage = `url(${PORTRAIT})`;
    this.slots = ACTION_BAR.map((id) => this.makeSlot(id));
  }

  private makeSlot(id: SpellId): Slot {
    const s = SPELLS[id];
    const root = el('div', this.q.bar, 'slot');
    el('img', root).src = ICONS[s.icon];
    const cd = el('div', root, 'cd');
    const cdt = el('div', root, 'cdt stroke');
    el('div', root, `key stroke${s.keyLabel.length > 1 ? ' small' : ''}`).textContent = s.keyLabel;
    if (s.mana > 0) el('div', root, 'cost stroke').textContent = String(s.mana);
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.button === 0) this.host.useSlot(id);
    });
    root.addEventListener('pointerenter', () => this.showTip(id, root));
    root.addEventListener('pointerleave', () => (this.q.tip.style.display = 'none'));
    return { id, root, cd, cdt };
  }

  private showTip(id: SpellId, slot: HTMLElement): void {
    const s = SPELLS[id];
    const info: string[] = [];
    if (s.mana) info.push(`Mana : ${s.mana}`);
    if (s.cooldown) info.push(`Recharge : ${s.cooldown} s`);
    if (s.range) info.push(`Portée : ${s.range}`);
    const tip = this.q.tip;
    tip.innerHTML = `<b>${s.name}  [${s.keyLabel}]</b>\n${s.desc}${info.length ? `\n<span style="color:#9fc4ff">${info.join(' · ')}</span>` : ''}`;
    const r = slot.getBoundingClientRect();
    tip.style.left = `${r.left + r.width / 2}px`;
    tip.style.top = `${r.top - 12}px`;
    tip.style.display = 'block';
  }

  toggleHelp(): void {
    const h = this.q.help;
    h.style.display = h.style.display === 'none' ? '' : 'none';
  }

  message(text: string): void {
    const m = this.q.msg;
    m.textContent = text;
    m.style.transition = 'none';
    m.style.opacity = '1';
    clearTimeout(this.msgTimer);
    this.msgTimer = window.setTimeout(() => {
      m.style.transition = '';
      m.style.opacity = '0';
    }, 900);
  }

  zone(name: string): void {
    const z = this.q.zone;
    z.textContent = name;
    z.style.opacity = '1';
    clearTimeout(this.zoneTimer);
    this.zoneTimer = window.setTimeout(() => (z.style.opacity = '0'), 2800);
  }

  big(text: string, color: string, hold = 1400): void {
    const b = this.q.big;
    b.textContent = text;
    b.style.color = color;
    b.style.transition = 'none';
    b.style.opacity = '1';
    b.classList.remove('pop');
    void b.offsetWidth;
    b.classList.add('pop');
    clearTimeout(this.bigTimer);
    this.bigTimer = window.setTimeout(() => {
      b.style.transition = '';
      b.style.opacity = '0';
    }, hold);
  }

  /** Fondu au noir puis retour (réapparition au camp). */
  fadeIn(): void {
    const f = this.q.fade;
    f.style.transition = 'none';
    f.style.opacity = '1';
    void f.offsetWidth;
    f.style.transition = '';
    f.style.opacity = '0';
  }

  /** Chiffre flottant (dégâts, XP) accroché à un point du monde. */
  number(pos: Vector3, text: string, kind: 'mob' | 'crit' | 'player' | 'xp'): void {
    const e = el('div', this.q.nums, 'num stroke', text);
    const style = { mob: ['#ffffff', 20], crit: ['#ffd34f', 28], player: ['#ff6a6a', 20], xp: ['#b8f07a', 16] }[kind];
    e.style.color = style[0] as string;
    e.style.fontSize = `${style[1]}px`;
    this.nums.push({ el: e, pos: pos.clone().add({ x: (Math.random() - 0.5) * 16, y: 0, z: 0 } as Vector3), t: 0 });
  }

  update(dt: number): void {
    const h = this.host;
    const pl = h.player;
    const pct = (v: number): string => `calc(${Math.max(0, Math.min(1, v)) * 100}% - 4px)`;

    // joueur
    this.q.plvl.textContent = String(pl.level);
    const [phpGhost, phpFill] = this.q.player.querySelectorAll<HTMLElement>('.hp > i');
    phpFill.style.width = pct(pl.hp / pl.maxHp);
    phpGhost.style.width = pct(pl.hp / pl.maxHp);
    this.q.player.querySelector<HTMLElement>('.hp > b')!.textContent = `${Math.ceil(pl.hp)} / ${pl.maxHp}`;
    this.q.player.querySelector<HTMLElement>('.mp > i')!.style.width = pct(pl.mp / pl.maxMp);
    this.q.player.querySelector<HTMLElement>('.mp > b')!.textContent = `${Math.floor(pl.mp)} / ${pl.maxMp}`;

    // cible
    const t = h.target;
    this.q.target.style.display = t ? 'block' : 'none';
    if (t) {
      this.q.tname.textContent = t.def.name;
      this.q.tname.style.color = levelColor(t.level, pl.level);
      const [g, f] = this.q.target.querySelectorAll<HTMLElement>('.hp > i');
      g.style.width = pct(t.hpShownRatio);
      f.style.width = pct(t.hpRatio);
      this.q.target.querySelector<HTMLElement>('.hp > b')!.textContent = `${Math.ceil(t.hp)} / ${t.maxHp}`;
    }

    // barre d'action
    for (const s of this.slots) {
      const spell = SPELLS[s.id];
      const left = s.id === 'attack' ? 0 : h.cooldowns[s.id];
      const k = spell.cooldown > 0 ? left / spell.cooldown : 0;
      s.cd.style.background = k > 0 ? `conic-gradient(rgba(14,26,58,.72) ${k * 360}deg, transparent 0)` : 'none';
      s.cdt.textContent = left > 0 ? (left >= 1 ? String(Math.ceil(left)) : left.toFixed(1)) : '';
      s.root.classList.toggle('aiming', h.aiming === s.id);
    }

    // XP
    (this.q.xp.firstElementChild as HTMLElement).style.width = `${(pl.xp / pl.xpNeeded) * 100}%`;
    (this.q.xp.lastElementChild as HTMLElement).textContent = `Niv. ${pl.level} — XP ${pl.xp} / ${pl.xpNeeded} (${((pl.xp / pl.xpNeeded) * 100).toFixed(1)} %)`;

    this.updateLabels();

    // chiffres flottants : montent et s'effacent
    this.nums = this.nums.filter((n) => {
      n.t += dt;
      const p = h.project(n.pos.clone().setY(n.pos.y + n.t * 70));
      if (!p || n.t > 0.9) {
        n.el.remove();
        return false;
      }
      const s = n.t < 0.12 ? 0.6 + (n.t / 0.12) * 0.6 : Math.max(1, 1.2 - (n.t - 0.12) * 2);
      n.el.style.left = `${p.x}px`;
      n.el.style.top = `${p.y}px`;
      n.el.style.opacity = String(n.t > 0.55 ? 1 - (n.t - 0.55) / 0.35 : 1);
      n.el.style.transform = `translate(-50%, -50%) scale(${s})`;
      return true;
    });
  }

  /** Noms (couleur selon l'écart de niveau) et petites barres de vie au-dessus des mobs proches. */
  private updateLabels(): void {
    const h = this.host;
    const pl = h.player;
    for (const m of h.mobs) {
      let lab = this.labels.get(m);
      const near = m.alive && Math.hypot(m.x - pl.x, m.y - pl.y) < 1100;
      const p = near ? h.project(m.headPos(8)) : null;
      if (!p) {
        if (lab) lab.root.style.display = 'none';
        continue;
      }
      if (!lab) {
        const root = el('div', this.q.labels, 'label stroke');
        const name = el('div', root);
        name.textContent = m.def.name;
        const bar = el('div', root, 'lbar', '<i style="background:#fff;opacity:.8"></i><i style="background:#f0434a"></i>');
        lab = { root, name, bar, ghost: bar.children[0] as HTMLElement, fill: bar.children[1] as HTMLElement };
        this.labels.set(m, lab);
      }
      lab.root.style.display = '';
      lab.root.style.left = `${p.x}px`;
      lab.root.style.top = `${p.y}px`;
      const color = levelColor(m.level, pl.level);
      if (lab.name.style.color !== color) lab.name.style.color = color;
      const showBar = m.hp < m.maxHp || m === h.target;
      lab.bar.style.display = showBar ? '' : 'none';
      if (showBar) {
        lab.ghost.style.width = `${m.hpShownRatio * 100}%`;
        lab.fill.style.width = `${m.hpRatio * 100}%`;
      }
    }
  }
}
