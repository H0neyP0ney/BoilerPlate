import type { Vector3 } from 'three';
import { FONT } from '../config';
import { CLASS_IDS, CLASSES, type ClassId } from '../data/classes';
import { BUFFS, type ActiveBuff, type BuffId } from '../data/buffs';
import { SPELLS, type SpellId } from '../data/spells';
import { ICONS, PORTRAITS } from '../art/textures';
import { ACTIONS, type Action, bindings, keyName, keyOf, onBindingsChange, resetBindings, RESERVED_KEYS, setBinding, SLOT_ACTIONS } from '../game/bindings';
import type { Mob } from '../game/Mob';
import type { Player } from '../game/Player';
import { MAX_PARTY, type Net } from '../net/Net';

/** Texte de l'aide, avec les touches réglées. */
function helpLines(cls: ClassId): string[] {
  const k = keyOf;
  const move = (['up', 'left', 'down', 'right'] as Action[]).map(k);
  const bar = CLASSES[cls].bar;
  return [
    `${move.every((m) => m.length === 1) ? move.join('') : move.join(' ')} / arrows: move (relative to the camera)`,
    'Left click on the ground: walk there (hold: follow the cursor)',
    'Left click on a monster: target it (click again: attack)',
    'Smartcast: a spell key fires at the cursor (targeted spells pick the monster nearest to it)',
    'Hold right click: rotate the camera · Wheel: zoom',
    `${k('jump')}: jump · ${k('attack')}: attack target · ${k('target')}: next target`,
    ...bar.slice(1).map((id, i) => `${k(SLOT_ACTIONS[i + 1])}: ${SPELLS[id].name} — ${SPELLS[id].desc.split('.')[0].toLowerCase()}`),
    `Esc: cancel · ${k('help')}: help · ${k('keys')}: key bindings`,
    'Menu button (top right): switch class, key bindings, help',
  ];
}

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
#hud #portrait { position: absolute; left: -2px; top: -2px; width: 82px; height: 82px; border-radius: 50%; border: 3px solid #f2b632; box-shadow: 0 0 0 3px #0e1a3a; background: #3a7fd8 center/cover; pointer-events: auto; cursor: pointer; }
#hud #portrait:hover { filter: brightness(1.15); box-shadow: 0 0 0 3px #0e1a3a, 0 0 12px #ffd34f; }
#hud #classWrap { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(8,14,32,.55); pointer-events: auto; }
#hud #classes { padding: 16px 20px 18px; text-align: center; }
#hud #classes h3 { margin: 0 0 12px; font-size: 22px; color: #ffd34f; }
#hud #classList { display: flex; gap: 16px; }
#hud .ccard { width: 200px; padding: 12px; border-radius: 12px; background: #0e1a3a; box-shadow: inset 0 0 0 2px #f2b632; cursor: pointer; }
#hud .ccard:hover, #hud .ccard.on { box-shadow: inset 0 0 0 3px #fff2b8, 0 0 14px #ffd34f; }
#hud .ccard img.face { width: 110px; height: 110px; border-radius: 50%; border: 3px solid #f2b632; background: #3a7fd8; }
#hud .ccard .cn { font-size: 20px; font-weight: bold; margin-top: 6px; }
#hud .ccard .cd2 { font-size: 12px; color: #c8d8ff; margin: 4px 0 8px; min-height: 32px; }
#hud .ccard .icons { display: flex; gap: 4px; justify-content: center; }
#hud .ccard .icons img { width: 30px; height: 30px; border-radius: 6px; }
#hud #plvl { position: absolute; left: 22px; top: 64px; min-width: 34px; padding: 0 5px; height: 22px; line-height: 22px; text-align: center; font-weight: bold; font-size: 14px; color: #ffd34f; background: #1f3266; border: 2px solid #f2b632; border-radius: 11px; box-shadow: 0 0 0 2px #0e1a3a; }
#hud #pname { position: absolute; left: 92px; top: 6px; font-weight: bold; font-size: 15px; }
#hud #player .hp { position: absolute; left: 90px; right: 12px; top: 28px; }
#hud #player .mp { position: absolute; left: 90px; right: 12px; top: 50px; }
#hud #target { position: absolute; left: 50%; top: 12px; width: 300px; margin-left: -150px; height: 60px; display: none; }
#hud #tname { position: absolute; left: 0; right: 0; top: 7px; text-align: center; font-weight: bold; font-size: 16px; }
#hud #target .hp { position: absolute; left: 14px; right: 14px; top: 32px; }
#hud #bar { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 8px; padding: 10px 10px 32px; pointer-events: auto; }
/* barre d'XP à 10 crans dans le cadre de la barre d'action, sous les sorts ; niveau et XP écrits dessus */
#hud #xp { position: absolute; left: 10px; right: 10px; bottom: 7px; height: 18px; border-radius: 6px; overflow: hidden; background: #070d24; box-shadow: inset 0 0 0 2px #f2b632; }
#hud #xp > i { position: absolute; left: 2px; top: 2px; bottom: 2px; max-width: calc(100% - 4px); border-radius: 4px; background: linear-gradient(#ffd45a, #f0a31e 55%, #c97a0c); }
#hud #xp::after { content: ''; position: absolute; left: 2px; right: 2px; top: 2px; bottom: 2px; background: repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 2px), rgba(7,13,36,.9) calc(10% - 2px), rgba(7,13,36,.9) 10%); pointer-events: none; }
#hud #xptxt { position: absolute; inset: 0; z-index: 1; text-align: center; font-size: 12px; line-height: 18px; font-weight: bold; color: #ffffff; white-space: nowrap; letter-spacing: .3px; }
#hud .slot { position: relative; width: 58px; height: 58px; border-radius: 12px; background: #0e1a3a; cursor: pointer; box-shadow: inset 0 0 0 2px #f2b632; }
#hud .slot:hover { box-shadow: inset 0 0 0 2px #fff2b8, 0 0 10px #ffd34f; }
#hud .slot.aiming { box-shadow: inset 0 0 0 3px #b48cff, 0 0 12px #b48cff; }
/* auto-attaque active : double contour animé (deux éclats qui courent autour de la case, un liseré intérieur en sens inverse) */
@property --auto-a { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
#hud .slot.auto { box-shadow: inset 0 0 0 2px #f2b632, 0 0 12px rgba(95,227,255,.75); }
#hud .slot.auto::before, #hud .slot.auto::after { content: ''; position: absolute; z-index: 2; pointer-events: none; -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
#hud .slot.auto::before { inset: -5px; padding: 3px; border-radius: 16px; background: conic-gradient(from var(--auto-a), rgba(95,227,255,.25) 0 12%, #5fe3ff 22%, #ffffff 30%, rgba(95,227,255,.25) 36% 62%, #5fe3ff 72%, #ffffff 80%, rgba(95,227,255,.25) 86%); animation: autospin 1.5s linear infinite; filter: drop-shadow(0 0 3px #5fe3ff); }
#hud .slot.auto::after { inset: 3px; padding: 2px; border-radius: 9px; background: conic-gradient(from var(--auto-a), transparent 0 18%, #ffe27a 28%, #ffffff 33%, transparent 40% 68%, #ffe27a 78%, #ffffff 83%, transparent 90%); animation: autospin 1.5s linear infinite reverse; }
@keyframes autospin { to { --auto-a: 360deg; } }
#hud .slot img { position: absolute; left: 4px; top: 4px; width: 50px; height: 50px; border-radius: 9px; }
#hud .slot .cd { position: absolute; left: 4px; top: 4px; width: 50px; height: 50px; border-radius: 9px; }
#hud .slot .cdt { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: bold; }
#hud .slot .key { position: absolute; left: 5px; top: 2px; font-size: 14px; font-weight: bold; }
#hud .slot .key.small { font-size: 10px; }
#hud .slot .cost { position: absolute; right: 5px; bottom: 2px; font-size: 10px; font-weight: bold; color: #9fc4ff; }
#hud #msg { position: absolute; left: 0; right: 0; bottom: 120px; text-align: center; font-size: 18px; font-weight: bold; color: #ffd34f; opacity: 0; transition: opacity .4s; }
#hud #zone { position: absolute; left: 0; right: 0; top: 110px; text-align: center; font-size: 32px; font-weight: bold; opacity: 0; transition: opacity .6s, transform .6s; }
#hud #big { position: absolute; left: 0; right: 0; top: 34%; text-align: center; font-size: 40px; font-weight: bold; white-space: pre; opacity: 0; transition: opacity .5s; }
#hud #big.pop { animation: pop .35s cubic-bezier(.3,1.6,.6,1); }
@keyframes pop { from { transform: scale(.5); } to { transform: scale(1); } }
#hud #menuBtn { position: absolute; right: 12px; top: 12px; padding: 6px 14px; border-radius: 10px; border: 2px solid #0e1a3a; font: bold 14px ${FONT}; color: #0e1a3a; background: linear-gradient(#ffe27a, #f2b632); cursor: pointer; pointer-events: auto; box-shadow: 0 3px 8px rgba(0,0,0,.3); }
#hud #menuBtn:hover, #hud #menu button:hover { filter: brightness(1.1); }
#hud #menu { position: absolute; right: 12px; top: 52px; z-index: 5; display: none; flex-direction: column; gap: 6px; padding: 10px; pointer-events: auto; }
#hud #menu.open { display: flex; }
#hud #menu button { display: flex; align-items: center; gap: 6px; min-height: 36px; padding: 4px 12px; border-radius: 10px; border: 2px solid #0e1a3a; font: bold 13px ${FONT}; color: #0e1a3a; background: linear-gradient(#ffe27a, #f2b632); cursor: pointer; white-space: nowrap; }
#hud #help { position: absolute; right: 12px; top: 56px; max-width: 420px; padding: 10px 14px; font-size: 13px; line-height: 1.55; background: rgba(31,50,102,.9); border-radius: 10px; pointer-events: auto; }
#hud #tip { position: absolute; display: none; padding: 8px 10px; font-size: 13px; line-height: 1.45; background: rgba(31,50,102,.95); border-radius: 8px; transform: translate(-50%, -100%); white-space: pre-wrap; max-width: 260px; }
#hud #fade { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity .4s; }
/* noms au-dessus des têtes : contour net tracé sous le remplissage (pas 8 ombres décalées, qui bavent à cette taille) */
#hud .label { position: absolute; transform: translate(-50%, -100%); text-align: center; white-space: nowrap; font-size: 13px; font-weight: bold; letter-spacing: .4px; text-shadow: 0 2px 2px rgba(8,12,34,.55); -webkit-text-stroke: 3.5px #0e1a3a; paint-order: stroke fill; stroke-linejoin: round; }
/* icône d'énervement (veine de manga) en haut à droite du corps d'un mob agressif qui vient de repérer un joueur (sous son nom) */
#hud .label .anger { position: absolute; left: 50%; top: 100%; width: 30px; height: 30px; margin: 0 0 0 16px; opacity: 0; pointer-events: none; }
#hud .label .anger svg { width: 100%; height: 100%; display: block; }
#hud .label .anger.on { animation: anger 1.6s ease-out forwards; }
@keyframes anger { 0% { opacity: 1; transform: scale(.2) rotate(-25deg); } 12% { transform: scale(1.5) rotate(8deg); } 22% { transform: scale(1) rotate(0); } 34% { transform: scale(1.22); } 46% { transform: scale(1); } 58% { transform: scale(1.22); } 70% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(.9); } }
#hud .label .lbar { width: 44px; height: 5px; margin: 2px auto 0; background: #000; border: 1px solid #000; position: relative; }
#hud .label .lbar i { position: absolute; left: 0; top: 0; bottom: 0; }
#hud .label.ally { color: #a8ffb0; }
#hud .label.ally .lv { color: #ffd34f; }
#hud #under { position: absolute; left: 12px; top: 100px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
#hud #buffs { display: flex; gap: 5px; }
#hud #buffs:empty { display: none; }
#hud .buff { position: relative; width: 36px; height: 36px; border-radius: 8px; background: #0e1a3a; box-shadow: inset 0 0 0 2px #f2b632, 0 2px 6px rgba(0,0,0,.3); pointer-events: auto; }
#hud .buff.debuff { box-shadow: inset 0 0 0 2px #ff5a5a, 0 2px 6px rgba(0,0,0,.3); }
#hud .buff.ending { animation: buffBlink .5s steps(2) infinite; }
@keyframes buffBlink { 50% { opacity: .45; } }
#hud .buff img { position: absolute; left: 3px; top: 3px; width: 30px; height: 30px; border-radius: 6px; }
#hud .buff .cd { position: absolute; left: 3px; top: 3px; width: 30px; height: 30px; border-radius: 6px; }
#hud .buff b { position: absolute; right: 2px; bottom: 0; font-size: 12px; }
#hud #menu #clsBtn { padding-left: 4px; }
#hud #clsBtn img { width: 24px; height: 24px; border-radius: 50%; border: 2px solid #0e1a3a; background: #3a7fd8; }
#hud #party { position: absolute; left: 12px; top: 144px; display: flex; flex-direction: column; gap: 6px; }
#hud .member { position: relative; width: 200px; height: 40px; border-width: 2px; border-radius: 10px; }
#hud .member .mname { position: absolute; left: 10px; top: 3px; right: 10px; font-size: 12px; font-weight: bold; white-space: nowrap; overflow: hidden; }
#hud .member .bar { position: absolute; left: 8px; right: 8px; top: 20px; height: 12px; }
#hud .member .bar > b { font-size: 9px; line-height: 12px; }
#hud .member.dead { filter: grayscale(1) brightness(.7); }
#hud #net { position: absolute; left: 12px; bottom: 16px; width: 236px; padding: 10px 12px; pointer-events: auto; font-size: 13px; }
#hud #net h3 { margin: 0 0 8px; font-size: 15px; color: #ffd34f; }
#hud #net .row { display: flex; gap: 6px; margin-top: 6px; }
#hud #net input { flex: 1; min-width: 0; padding: 5px 8px; border-radius: 7px; border: 2px solid #0e1a3a; font: bold 13px ${FONT}; color: #0e1a3a; background: #fff8e0; }
#hud #net input.code { letter-spacing: 1px; }
#hud #net button { padding: 5px 10px; border-radius: 7px; border: 2px solid #0e1a3a; font: bold 13px ${FONT}; color: #0e1a3a; background: linear-gradient(#ffe27a, #f2b632); cursor: pointer; white-space: nowrap; }
#hud #net button:hover { filter: brightness(1.1); }
#hud #net button.alt { background: linear-gradient(#c9d6f5, #8fa6dc); }
#hud #net .big { width: 100%; }
#hud #net .pcode { font-size: 22px; font-weight: bold; letter-spacing: 3px; color: #fff; }
#hud #net .small { font-size: 11px; color: #c8d8ff; margin-top: 4px; }
#hud #net .hide { display: none; }
#hud #help button, #hud #keys button { padding: 4px 10px; border-radius: 7px; border: 2px solid #0e1a3a; font: bold 12px ${FONT}; color: #0e1a3a; background: linear-gradient(#ffe27a, #f2b632); cursor: pointer; }
#hud #help button { margin-top: 6px; }
#hud #help button:hover, #hud #keys button:hover { filter: brightness(1.1); }
#hud #keysWrap { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(8,14,32,.45); pointer-events: auto; }
#hud #keys { width: 380px; padding: 14px 18px 16px; }
#hud #keys h3 { margin: 0 0 4px; font-size: 20px; color: #ffd34f; text-align: center; }
#hud #keys .hint { font-size: 12px; color: #c8d8ff; text-align: center; margin-bottom: 10px; }
#hud #keys .krow { display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: bold; padding: 3px 0; }
#hud #keys .krow button { min-width: 104px; font-size: 14px; }
#hud #keys .krow button.wait { background: linear-gradient(#e7d9ff, #b48cff); animation: blink 0.8s infinite; }
@keyframes blink { 50% { filter: brightness(1.25); } }
#hud #keys .kfoot { display: flex; justify-content: space-between; margin-top: 12px; }
#hud #keys .kfoot button.alt { background: linear-gradient(#c9d6f5, #8fa6dc); }
/* chiffres de dégâts : gros, en dégradé, double contour (sombre puis liseré de couleur) et ombre portée */
#hud .num { position: absolute; transform: translate(-50%, -50%); font-weight: 900; font-style: italic; white-space: nowrap; letter-spacing: 1px; line-height: 1; padding: 0 .12em; filter: drop-shadow(0 .09em 0 rgba(10,8,40,.5)); }
#hud .num > span { position: relative; background: linear-gradient(var(--c0) 20%, var(--c1) 55%, var(--c2) 90%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
#hud .num::before, #hud .num::after { content: attr(data-t); position: absolute; left: 0; top: 0; padding: inherit; z-index: -1; -webkit-text-stroke: .2em #1b1140; -webkit-text-fill-color: #1b1140; }
/* LEVEL UP! : texte jaune à contour blanc, accroché au-dessus du perso, qui pop en « bump » d'échelle */
#hud .lvlup { position: absolute; transform: translate(-50%, -50%); font-size: 46px; font-weight: 900; font-style: italic; letter-spacing: 2px; white-space: nowrap; line-height: 1; padding: 0 .2em; pointer-events: none; filter: drop-shadow(0 0 14px rgba(255,190,30,.75)); }
#hud .lvlup > span { position: relative; background: linear-gradient(#fff6a0 15%, #ffd21f 55%, #ffa600 92%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
/* contour : épais blanc net, bordé d'un fin liseré brun doré pour qu'il se détache même sur la colonne de lumière */
#hud .lvlup::before, #hud .lvlup::after { content: attr(data-t); position: absolute; left: 0; top: 0; padding: inherit; -webkit-text-fill-color: #ffffff; }
#hud .lvlup::before { z-index: -1; -webkit-text-stroke: 14px #ffffff; }
#hud .lvlup::after { z-index: -2; -webkit-text-stroke: 20px #8a4c00; -webkit-text-fill-color: #8a4c00; }
#hud .num::after { z-index: -2; -webkit-text-stroke: .34em var(--rim); -webkit-text-fill-color: var(--rim); }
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
  /** Touche de la case (attack, spell1…). */
  action: Action;
  root: HTMLDivElement;
  key: HTMLDivElement;
  cd: HTMLDivElement;
  cdt: HTMLDivElement;
}

interface FloatNum {
  el: HTMLDivElement;
  pos: Vector3;
  t: number;
  /** Inclinaison (degrés) et dérive latérale (px/s) tirées au hasard ; critique : claque plus fort. */
  tilt: number;
  drift: number;
  crit: boolean;
}

interface Label {
  root: HTMLDivElement;
  name: HTMLDivElement;
  /** Mob agressif : icône d'énervement et dernier état « en poursuite » vu (pour la rejouer à chaque aggro). */
  anger?: HTMLElement;
  chasing?: boolean;
  bar: HTMLDivElement;
  ghost: HTMLElement;
  fill: HTMLElement;
}

/** Chiffres flottants : taille, dégradé (haut, milieu, bas) et liseré extérieur. */
const NUM_STYLE = {
  mob: { size: 36, c0: '#ffffff', c1: '#fff4b8', c2: '#ffb833', rim: '#ff7a1a' },
  crit: { size: 44, c0: '#fff7a8', c1: '#ffb020', c2: '#ff3d2e', rim: '#ffffff' },
  player: { size: 34, c0: '#ffd0d0', c1: '#ff6a6a', c2: '#d81e3c', rim: '#ffffff' },
  xp: { size: 24, c0: '#f2ffd0', c1: '#b8f07a', c2: '#5cc23a', rim: '#1b1140' },
} as const;

export interface HudHost {
  useSlot(id: SpellId): void;
  setClass(cls: ClassId): void;
  readonly cooldowns: Record<SpellId, number>;
  /** Buffs / debuffs actifs du joueur (barre sous le portrait). */
  activeBuffs(): ActiveBuff[];
  readonly aiming: SpellId | null;
  /** Auto-attaque en cours (contour animé sur la première case). */
  readonly attacking: boolean;
  readonly player: Player;
  readonly target: Mob | null;
  readonly mobs: Mob[];
  /** Position à l'écran d'un point du monde (null : derrière la caméra). */
  project(p: Vector3): { x: number; y: number } | null;
  /** Groupe (multijoueur). */
  readonly net: Net;
  readonly remotes: ReadonlyMap<string, Player>;
  hostParty(): Promise<string | null>;
  joinParty(code: string): Promise<boolean>;
  leaveParty(): Promise<void>;
  inviteLink(): string;
  setName(name: string): void;
}

interface Member {
  root: HTMLDivElement;
  name: HTMLDivElement;
  fill: HTMLElement;
  text: HTMLElement;
}

/** Interface en HTML par-dessus le canvas : cadres joueur / cible, barre d'action, barre d'XP, noms, dégâts, messages. */
export class Hud {
  private readonly root: HTMLDivElement;
  private slots: Slot[] = [];
  private readonly labels = new Map<Mob, Label>();
  private readonly allyLabels = new Map<Player, Label>();
  private readonly members = new Map<Player, Member>();
  private nums: FloatNum[] = [];
  /** Texte LEVEL UP! en cours (accroché à la tête du perso). */
  private lvlUp: { el: HTMLElement; t: number } | null = null;
  private readonly q: Record<string, HTMLElement> = {};
  private readonly buffEls = new Map<BuffId, { root: HTMLDivElement; cd: HTMLElement; txt: HTMLElement }>();
  private xpText!: HTMLDivElement;
  private xpFill!: HTMLElement;
  private xpShown = '';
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
      <div id="msg" class="stroke"></div><div id="zone" class="stroke"></div><div id="big" class="stroke"></div>
      <div id="help" class="stroke"><div id="helpText"></div><button id="helpKeys">Key bindings</button></div>
      <div id="keysWrap"><div id="keys" class="panel">
        <h3 class="stroke">Key bindings</h3>
        <div class="hint stroke">Click an action, then press its new key (Esc: cancel).<br>Arrows always move too.</div>
        <div id="keysList"></div>
        <div class="kfoot"><button id="keysReset" class="alt">Reset to defaults</button><button id="keysClose">Close</button></div>
      </div></div>
      <div id="classWrap"><div id="classes" class="panel">
        <h3 class="stroke">Choose your class</h3>
        <div id="classList"></div>
      </div></div>
      <div id="under"><div id="buffs"></div></div>
      <button id="menuBtn">☰ Menu</button>
      <div id="menu" class="panel"><button id="clsBtn"><img id="clsImg"><span id="clsName"></span></button><button id="menuClass">Choose class…</button><button id="menuKeys">Key bindings</button><button id="menuHelp">Help</button></div>
      <div id="party"></div>
      <div id="net" class="panel">
        <h3 class="stroke">Play with friends</h3>
        <div id="netSolo">
          <div class="row"><input id="netName" maxlength="16" placeholder="Your name"></div>
          <div class="row"><button id="netHost" class="big">Create a party</button></div>
          <div class="row"><input id="netCode" class="code" maxlength="24" placeholder="Code"><button id="netJoin">Join</button></div>
        </div>
        <div id="netWait" class="hide stroke">Connecting…</div>
        <div id="netOn" class="hide">
          <div class="stroke">Party code</div>
          <div id="netPcode" class="pcode stroke"></div>
          <div id="netCount" class="small stroke"></div>
          <div class="row"><button id="netCopy">Copy invite link</button><button id="netLeave" class="alt">Leave</button></div>
        </div>
      </div>
      <div id="tip"></div><div id="fade"></div>`;
    for (const id of ['labels', 'nums', 'plvl', 'target', 'tname', 'bar', 'msg', 'zone', 'big', 'help', 'tip', 'fade', 'player', 'portrait', 'pname', 'party', 'net', 'netSolo', 'netWait', 'netOn', 'netName', 'netHost', 'netCode', 'netJoin', 'netPcode', 'netCount', 'netCopy', 'netLeave', 'helpText', 'helpKeys', 'keysWrap', 'keys', 'keysList', 'keysReset', 'keysClose', 'classWrap', 'classList', 'clsBtn', 'clsImg', 'clsName', 'buffs', 'menuBtn', 'menu', 'menuClass', 'menuKeys', 'menuHelp']) {
      this.q[id] = this.root.querySelector(`#${id}`)!;
    }
    this.rebuildBar();
    this.setupNetPanel();
    this.setupClassPanel();
    this.setupKeysPanel();
    this.setupMenu();
    // aide repliée au départ : on l'ouvre depuis le Menu (ou avec sa touche)
    this.q.help.style.display = 'none';
    this.refreshKeys();
    onBindingsChange(() => this.refreshKeys());
  }

  /** Barre d'action et portrait de la classe du joueur (à refaire après un changement de classe). */
  rebuildBar(): void {
    const cls = this.host.player.cls;
    this.q.portrait.style.backgroundImage = `url(${PORTRAITS[cls]})`;
    // bouton de changement : montre l'autre classe (un clic bascule directement)
    const other = CLASS_IDS[(CLASS_IDS.indexOf(cls) + 1) % CLASS_IDS.length];
    (this.q.clsImg as HTMLImageElement).src = PORTRAITS[other];
    this.q.clsName.textContent = `Switch to ${CLASSES[other].name}`;
    this.q.bar.replaceChildren();
    this.slots = CLASSES[cls].bar.map((id, i) => this.makeSlot(id, SLOT_ACTIONS[i]));
    const xp = el('div', this.q.bar);
    xp.id = 'xp';
    this.xpFill = el('i', xp);
    this.xpText = el('div', xp, 'stroke');
    this.xpText.id = 'xptxt';
    this.refreshKeys();
  }

  /** Écran de choix de classe : une carte par classe (portrait, description, sorts). Ouvert par le portrait. */
  private setupClassPanel(): void {
    const wrap = this.q.classWrap;
    wrap.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === wrap && !this.classForced) this.toggleClasses(false);
    });
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      const card = el('div', this.q.classList, 'ccard');
      card.dataset.cls = id;
      el('img', card, 'face').src = PORTRAITS[id];
      el('div', card, 'cn stroke').textContent = c.name;
      el('div', card, 'cd2 stroke').textContent = c.desc;
      const icons = el('div', card, 'icons');
      for (const s of c.bar) Object.assign(el('img', icons), { src: ICONS[SPELLS[s].icon], title: SPELLS[s].name });
      card.addEventListener('click', () => {
        this.host.setClass(id);
        this.toggleClasses(false);
      });
    }
    this.q.portrait.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.q.portrait.addEventListener('click', () => this.toggleClasses(true));
    this.q.portrait.title = 'Change class';
    this.q.clsBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.q.clsBtn.addEventListener('click', () => {
      const ids = CLASS_IDS;
      this.host.setClass(ids[(ids.indexOf(this.host.player.cls) + 1) % ids.length]);
      (this.q.clsBtn as HTMLButtonElement).blur();
    });
  }

  /** Bouton « Menu » en haut à droite : changement de classe, touches, aide. Un clic ailleurs le referme. */
  private setupMenu(): void {
    const { menu, menuBtn } = this.q;
    const close = (): void => menu.classList.remove('open');
    for (const e of [menu, menuBtn]) e.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    menuBtn.addEventListener('click', () => {
      menu.classList.toggle('open');
      (menuBtn as HTMLButtonElement).blur();
    });
    window.addEventListener('pointerdown', close);
    const item = (id: string, run: () => void): void =>
      this.q[id].addEventListener('click', () => {
        close();
        (this.q[id] as HTMLButtonElement).blur();
        run();
      });
    item('clsBtn', () => {});
    item('menuClass', () => this.toggleClasses(true));
    item('menuKeys', () => this.toggleKeys(true));
    item('menuHelp', () => this.toggleHelp());
  }

  /** Écran ouvert au premier lancement : il ne se ferme qu'en choisissant une classe. */
  private classForced = false;

  /** Ouvre / ferme l'écran de choix de classe (`forced` : pas de fermeture sans choix). */
  toggleClasses(open: boolean, forced = false): void {
    this.classForced = open && forced;
    this.q.classWrap.style.display = open ? 'flex' : 'none';
    for (const card of this.q.classList.children as HTMLCollectionOf<HTMLElement>) card.classList.toggle('on', !forced && card.dataset.cls === this.host.player.cls);
  }

  /** Action en attente de sa nouvelle touche (écran « Key bindings »). */
  private waitKey: Action | null = null;
  private readonly keyButtons = new Map<Action, HTMLButtonElement>();

  /** Libellés des touches : barre d'action, aide, écran de réglage. */
  private refreshKeys(): void {
    for (const s of this.slots) {
      const label = keyOf(s.action);
      s.key.textContent = label;
      s.key.classList.toggle('small', label.length > 1);
    }
    // une ligne = un bloc : l'aide garde sa mise en page même si le navigateur réécrit le texte
    this.q.helpText.replaceChildren(...helpLines(this.host.player.cls).map((line) => Object.assign(document.createElement('div'), { textContent: line })));
    for (const [a, b] of this.keyButtons) b.textContent = a === this.waitKey ? 'Press a key…' : keyName(bindings[a]);
    // cases de sort : le nom du sort de la classe en cours à côté
    const bar = CLASSES[this.host.player.cls].bar;
    for (const [a, span] of this.keyLabels) {
      const i = SLOT_ACTIONS.indexOf(a);
      const base = ACTIONS.find((x) => x.id === a)!.label;
      span.textContent = i >= 0 ? `${base}${bar[i] ? ` (${SPELLS[bar[i]].name})` : ' (—)'}` : base;
    }
  }

  private readonly keyLabels = new Map<Action, HTMLSpanElement>();

  private setupKeysPanel(): void {
    for (const a of ACTIONS) {
      const row = el('div', this.q.keysList, 'krow');
      const span = el('span', row, 'stroke');
      span.textContent = a.label;
      this.keyLabels.set(a.id, span);
      const b = el('button', row);
      b.addEventListener('click', () => {
        this.waitKey = this.waitKey === a.id ? null : a.id;
        for (const [id, btn] of this.keyButtons) btn.classList.toggle('wait', id === this.waitKey);
        this.refreshKeys();
      });
      this.keyButtons.set(a.id, b);
    }
    this.q.keysWrap.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.q.keysWrap) this.toggleKeys(false);
    });
    this.q.keysReset.addEventListener('click', () => resetBindings());
    this.q.keysClose.addEventListener('click', () => this.toggleKeys(false));
    this.q.helpKeys.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.q.helpKeys.addEventListener('click', () => this.toggleKeys(true));
  }

  get keysOpen(): boolean {
    return this.q.keysWrap.style.display === 'flex';
  }

  /** Ouvre / ferme l'écran « Key bindings » ; ouvert, il capte tout le clavier (le jeu ne reçoit rien). */
  toggleKeys(open = !this.keysOpen): void {
    if (open === this.keysOpen) return;
    this.q.keysWrap.style.display = open ? 'flex' : 'none';
    this.waitKey = null;
    for (const b of this.keyButtons.values()) b.classList.remove('wait');
    this.refreshKeys();
    if (open) window.addEventListener('keydown', this.captureKey, true);
    else window.removeEventListener('keydown', this.captureKey, true);
  }

  private readonly captureKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (!this.waitKey) {
      if (key === 'escape') this.toggleKeys(false);
      return;
    }
    const action = this.waitKey;
    this.waitKey = null;
    for (const b of this.keyButtons.values()) b.classList.remove('wait');
    if (key !== 'escape') {
      if (RESERVED_KEYS.has(key)) this.message(`${keyName(key)} can't be assigned`);
      else setBinding(action, key);
    }
    this.refreshKeys();
  };

  /** Panneau « Play with friends » : nom, créer un groupe, rejoindre par code ; en groupe : code, lien, quitter. */
  private setupNetPanel(): void {
    const h = this.host;
    const name = this.q.netName as HTMLInputElement;
    const code = this.q.netCode as HTMLInputElement;
    name.value = h.player.name;
    // les clics du panneau ne passent pas au jeu (pas de déplacement au sol derrière)
    this.q.net.addEventListener('pointerdown', (e) => e.stopPropagation());
    name.addEventListener('change', () => {
      h.setName(name.value);
      name.value = h.player.name;
    });
    const blurOnEnter = (input: HTMLInputElement, action?: () => void) =>
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          action?.();
          input.blur();
        } else if (e.key === 'Escape') input.blur();
      });
    blurOnEnter(name);
    const join = (): void => {
      if (code.value.trim()) void h.joinParty(code.value.trim());
    };
    blurOnEnter(code, join);
    this.q.netHost.addEventListener('click', () => void h.hostParty());
    this.q.netJoin.addEventListener('click', join);
    this.q.netLeave.addEventListener('click', () => void h.leaveParty());
    this.q.netCopy.addEventListener('click', () => {
      const link = h.inviteLink();
      void navigator.clipboard?.writeText(link).then(
        () => this.message('Invite link copied!'),
        () => this.message(link),
      );
    });
  }

  private updateNetPanel(): void {
    const net = this.host.net;
    this.q.netSolo.classList.toggle('hide', net.status !== 'solo');
    this.q.netWait.classList.toggle('hide', net.status !== 'connecting');
    this.q.netOn.classList.toggle('hide', net.status !== 'online');
    if (net.online) {
      this.q.netPcode.textContent = net.code ?? '';
      const n = this.host.remotes.size + 1;
      this.q.netCount.textContent = `${n} / ${MAX_PARTY} players${net.isLeader ? ' · you lead (monsters run here)' : ''}`;
    }
  }

  private makeSlot(id: SpellId, action: Action): Slot {
    const s = SPELLS[id];
    const root = el('div', this.q.bar, 'slot');
    el('img', root).src = ICONS[s.icon];
    const cd = el('div', root, 'cd');
    const cdt = el('div', root, 'cdt stroke');
    const key = el('div', root, 'key stroke');
    if (s.mana > 0) el('div', root, 'cost stroke').textContent = String(s.mana);
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.button === 0) this.host.useSlot(id);
    });
    root.addEventListener('pointerenter', () => this.showTip(id, action, root));
    root.addEventListener('pointerleave', () => (this.q.tip.style.display = 'none'));
    return { id, action, root, key, cd, cdt };
  }

  private showTip(id: SpellId, action: Action, slot: HTMLElement): void {
    const s = SPELLS[id];
    const info: string[] = [];
    if (s.mana) info.push(`Mana: ${s.mana}`);
    if (s.cooldown) info.push(`Cooldown: ${s.cooldown} s`);
    if (s.range) info.push(`Range: ${s.range}`);
    const tip = this.q.tip;
    tip.innerHTML = `<b>${s.name}  [${keyOf(action)}]</b>\n${s.desc}${info.length ? `\n<span style="color:#9fc4ff">${info.join(' · ')}</span>` : ''}`;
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

  /** LEVEL UP! au-dessus du perso : jaillit trop gros, rebondit (bump d'échelle), tient, puis monte en s'effaçant. */
  levelUp(): void {
    this.lvlUp?.el.remove();
    const e = el('div', this.q.nums, 'lvlup');
    el('span', e, '', 'LEVEL UP!');
    e.dataset.t = 'LEVEL UP!';
    this.lvlUp = { el: e, t: 0 };
  }

  /** Chiffre flottant (dégâts, XP) accroché à un point du monde. */
  number(pos: Vector3, text: string, kind: 'mob' | 'crit' | 'player' | 'xp'): void {
    const st = NUM_STYLE[kind];
    const shown = kind === 'crit' ? `${text}!` : text;
    const e = el('div', this.q.nums, 'num');
    el('span', e, '', shown);
    e.dataset.t = shown;
    e.style.fontSize = `${st.size}px`;
    for (const k of ['c0', 'c1', 'c2', 'rim'] as const) e.style.setProperty(`--${k}`, st[k]);
    this.nums.push({ el: e, pos: pos.clone().add({ x: (Math.random() - 0.5) * 16, y: 0, z: 0 } as Vector3), t: 0, tilt: (Math.random() - 0.5) * (kind === 'crit' ? 16 : 10), drift: (Math.random() - 0.5) * 60, crit: kind === 'crit' });
  }

  update(dt: number): void {
    const h = this.host;
    const pl = h.player;
    const pct = (v: number): string => `calc(${Math.max(0, Math.min(1, v)) * 100}% - 4px)`;

    // joueur
    this.q.plvl.textContent = String(pl.level);
    if (this.q.pname.textContent !== pl.name) this.q.pname.textContent = pl.name;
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
      this.q.tname.style.color = mobNameColor(t);
      const [g, f] = this.q.target.querySelectorAll<HTMLElement>('.hp > i');
      g.style.width = pct(t.hpShownRatio);
      f.style.width = pct(t.hpRatio);
      this.q.target.querySelector<HTMLElement>('.hp > b')!.textContent = `${Math.ceil(t.hp)} / ${t.maxHp}`;
    }

    // barre d'action
    for (const s of this.slots) {
      const spell = SPELLS[s.id];
      const left = spell.auto ? 0 : h.cooldowns[s.id];
      const k = spell.cooldown > 0 ? left / spell.cooldown : 0;
      s.cd.style.background = k > 0 ? `conic-gradient(rgba(14,26,58,.72) ${k * 360}deg, transparent 0)` : 'none';
      s.cdt.textContent = left > 0 ? (left >= 1 ? String(Math.ceil(left)) : left.toFixed(1)) : '';
      s.root.classList.toggle('aiming', h.aiming === s.id);
      s.root.classList.toggle('auto', !!spell.auto && h.attacking && !!h.target?.alive);
    }

    // buffs / debuffs actifs : une icône par effet, voile qui se vide et secondes restantes
    const active = h.activeBuffs();
    for (const [id, b] of this.buffEls) {
      if (active.some((a) => a.id === id)) continue;
      b.root.remove();
      this.buffEls.delete(id);
      this.q.tip.style.display = 'none';
    }
    for (const a of active) {
      let b = this.buffEls.get(a.id);
      if (!b) {
        const def = BUFFS[a.id];
        const root = el('div', this.q.buffs, def.debuff ? 'buff debuff' : 'buff');
        el('img', root).src = ICONS[def.icon];
        b = { root, cd: el('div', root, 'cd'), txt: el('b', root, 'stroke') };
        root.addEventListener('pointerdown', (e) => e.stopPropagation());
        root.addEventListener('pointerenter', () => {
          const tip = this.q.tip;
          tip.innerHTML = `<b>${def.name}</b>\n${def.desc}`;
          const r = root.getBoundingClientRect();
          tip.style.left = `${Math.max(140, r.left + r.width / 2)}px`;
          tip.style.top = `${r.bottom + 12}px`;
          tip.style.transform = 'translate(-50%, 0)';
          tip.style.display = 'block';
        });
        root.addEventListener('pointerleave', () => {
          this.q.tip.style.display = 'none';
          this.q.tip.style.transform = '';
        });
        this.buffEls.set(a.id, b);
      }
      const gone = 1 - Math.max(0, Math.min(1, a.left / a.total));
      b.cd.style.background = `conic-gradient(rgba(14,26,58,.72) ${gone * 360}deg, transparent 0)`;
      b.txt.textContent = a.left >= 1 ? String(Math.ceil(a.left)) : a.left.toFixed(1);
      b.root.classList.toggle('ending', a.left < 1);
    }

    // XP
    this.xpFill.style.width = `calc(${Math.min(1, pl.xp / pl.xpNeeded) * 100}% - 4px)`;
    const xp = `Lv. ${pl.level} · XP ${pl.xp} / ${pl.xpNeeded} · ${((pl.xp / pl.xpNeeded) * 100).toFixed(1)}%`;
    if (xp !== this.xpShown || !this.xpText.firstChild) this.xpText.innerHTML = this.xpShown = xp;

    this.updateLabels();
    this.updateAllies();
    this.updateNetPanel();

    // LEVEL UP! : sort du perso en montant vite, échelle 0,2 → 1,45 (0,12 s), 0,85, 1,12, 1 (rebonds), flotte un peu
    // au-dessus de sa tête en montant doucement, puis reprend sa montée et s'efface (2,2 s)
    if (this.lvlUp) {
      const u = this.lvlUp;
      u.t += dt;
      // hauteur : jaillit du perso (poitrine) jusqu'au-dessus de sa tête en ralentissant (0,4 s), y flotte en montant
      // doucement, puis reprend sa montée en accélérant
      const rise = Math.min(1, u.t / 0.4);
      const late = Math.max(0, u.t - 1.6);
      const y = 45 + 95 * (1 - Math.pow(1 - rise, 3)) + Math.max(0, u.t - 0.4) * 14 + late * late * 260;
      const p = h.project(h.player.model.root.position.clone().setY(h.player.z + y));
      if (!p || u.t > 2.2) {
        u.el.remove();
        this.lvlUp = null;
      } else {
        const keys: [number, number][] = [[0, 0.2], [0.12, 1.45], [0.22, 0.85], [0.32, 1.12], [0.42, 0.97], [0.5, 1]];
        let s = 1;
        for (let i = 1; i < keys.length; i++) {
          if (u.t < keys[i][0]) {
            const [t0, s0] = keys[i - 1];
            const [t1, s1] = keys[i];
            s = s0 + (s1 - s0) * ((u.t - t0) / (t1 - t0));
            break;
          }
        }
        u.el.style.left = `${p.x}px`;
        u.el.style.top = `${p.y}px`;
        u.el.style.opacity = String(u.t > 1.6 ? 1 - (u.t - 1.6) / 0.6 : 1);
        u.el.style.transform = `translate(-50%, -50%) scale(${s})`;
      }
    }

    // chiffres flottants : montent et s'effacent
    this.nums = this.nums.filter((n) => {
      n.t += dt;
      const life = n.crit ? 1.15 : 0.95;
      const p = h.project(n.pos.clone().setY(n.pos.y + n.t * 55 + Math.min(n.t, 0.25) * 90));
      if (!p || n.t > life) {
        n.el.remove();
        return false;
      }
      // « pop » : jaillit trop gros puis se pose (un critique claque plus fort et tremble un instant)
      const top = n.crit ? 1.3 : 1.2;
      const s = n.t < 0.09 ? 0.3 + (n.t / 0.09) * (top - 0.3) : Math.max(1, top - (n.t - 0.09) * 3.2);
      const shake = n.crit && n.t < 0.3 ? Math.sin(n.t * 90) * 4 * (1 - n.t / 0.3) : 0;
      n.el.style.left = `${p.x + n.drift * n.t + shake}px`;
      n.el.style.top = `${p.y}px`;
      n.el.style.opacity = String(n.t > life - 0.3 ? (life - n.t) / 0.3 : 1);
      n.el.style.transform = `translate(-50%, -50%) rotate(${n.tilt}deg) scale(${s})`;
      return true;
    });
  }

  /** Autres joueurs : nom, niveau et barre de vie au-dessus du perso, et un cadre par joueur sous le sien. */
  private updateAllies(): void {
    const h = this.host;
    for (const [p, lab] of this.allyLabels) {
      if (h.remotes.get(p.id) !== p) {
        lab.root.remove();
        this.allyLabels.delete(p);
      }
    }
    for (const [p, m] of this.members) {
      if (h.remotes.get(p.id) !== p) {
        m.root.remove();
        this.members.delete(p);
      }
    }
    for (const p of h.remotes.values()) {
      const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
      // au-dessus du perso
      let lab = this.allyLabels.get(p);
      if (!lab) {
        const root = el('div', this.q.labels, 'label ally stroke');
        const name = el('div', root);
        const bar = el('div', root, 'lbar', '<i style="background:#fff;opacity:.8"></i><i style="background:#4fd86a"></i>');
        lab = { root, name, bar, ghost: bar.children[0] as HTMLElement, fill: bar.children[1] as HTMLElement };
        this.allyLabels.set(p, lab);
      }
      const pos = Math.hypot(p.x - h.player.x, p.y - h.player.y) < 1600 ? h.project(p.model.root.position.clone().setY(p.z + 96)) : null;
      lab.root.style.display = pos ? '' : 'none';
      if (pos) {
        lab.root.style.left = `${pos.x}px`;
        lab.root.style.top = `${pos.y}px`;
        const html = `<span class="lv">Lv.${p.level}</span> ${escapeHtml(p.name)}`;
        if (lab.name.innerHTML !== html) lab.name.innerHTML = html;
        lab.ghost.style.width = `${ratio * 100}%`;
        lab.fill.style.width = `${ratio * 100}%`;
      }
      // cadre du groupe
      let m = this.members.get(p);
      if (!m) {
        const root = el('div', this.q.party, 'member panel');
        const name = el('div', root, 'mname stroke');
        const bar = el('div', root, 'bar hp', '<i></i><b class="stroke"></b>');
        m = { root, name, fill: bar.children[0] as HTMLElement, text: bar.children[1] as HTMLElement };
        this.members.set(p, m);
      }
      const leader = h.net.leaderId === p.id ? ' ♛' : '';
      const text = `Lv.${p.level} ${p.name}${leader}`;
      if (m.name.textContent !== text) m.name.textContent = text;
      m.fill.style.width = `calc(${ratio * 100}% - 4px)`;
      m.text.textContent = p.dead ? 'Dead' : `${Math.ceil(p.hp)} / ${p.maxHp}`;
      m.root.classList.toggle('dead', p.dead);
    }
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
      // mob agressif qui passe en poursuite : l'icône d'énervement se rejoue
      if (m.aggressive) {
        const chasing = m.state === 'chase';
        if (chasing && lab.chasing === false) {
          lab.anger ??= el('div', lab.root, 'anger', ANGER_SVG);
          lab.anger.classList.remove('on');
          void lab.anger.offsetWidth;
          lab.anger.classList.add('on');
        }
        lab.chasing = chasing;
      }
      const color = mobNameColor(m);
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

/** Veine d'énervement de manga : quatre arcs rouges à contour sombre. */
const ANGER_SVG = '<svg viewBox="0 0 32 32"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#3a0508" stroke-width="8"><path d="M5 12q7 0 7-7M27 12q-7 0-7-7M5 20q7 0 7 7M27 20q-7 0-7 7"/></g><g stroke="#ff2b2b" stroke-width="4.5"><path d="M5 12q7 0 7-7M27 12q-7 0-7-7M5 20q7 0 7 7M27 20q-7 0-7 7"/></g></g></svg>';

/** Couleur du nom d'un mob : rouge s'il attaque de lui-même les joueurs à portée (`aggressive`), blanc sinon. */
function mobNameColor(m: Mob): string {
  return m.aggressive ? '#ff5a5a' : '#ffffff';
}

function escapeHtml(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
