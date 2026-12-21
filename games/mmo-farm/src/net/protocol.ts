import type { ClassId } from '../data/classes';
import type { SpellId } from '../data/spells';

/** Version du protocole : deux joueurs de versions différentes ne se voient pas (message d'avertissement). */
export const PROTOCOL = 5;

/** Cadences d'envoi (Hz) : état de son perso (chacun), état des mobs (le chef). */
export const SEND_RATE = { player: 15, mobs: 10 } as const;

/** Rayon autour d'un mob tué dans lequel chaque joueur du groupe gagne toute l'XP. */
export const PARTY_XP_RANGE = 900;

/** État de son perso, diffusé par chaque joueur (canal non fiable). */
export interface PlayerState {
  t: 'p';
  v: number;
  name: string;
  /** Classe (modèle, animations). */
  cl: ClassId;
  x: number;
  y: number;
  /** Hauteur des pieds (sur un décor, en l'air) et « en l'air » (animation de saut). */
  z: number;
  air: 0 | 1;
  /** Direction du regard (centièmes de radian). */
  f: number;
  mv: 0 | 1;
  dead: 0 | 1;
  hp: number;
  mhp: number;
  lv: number;
}

/**
 * Un mob dans l'état diffusé par le chef : id, x, y, PV, PV max, niveau, état (0 idle, 1 poursuite, 2 retour, 3 mort),
 * étourdissement (dixièmes de s), regard (centièmes de radian), compteur d'attaques (l'élan se joue à chaque hausse).
 */
export type MobRow = [number, number, number, number, number, number, number, number, number, number];

export interface MobsState {
  t: 'm';
  m: MobRow[];
}

/** Sort lancé : chaque autre joueur en rejoue l'effet visuel sur le perso du lanceur. */
export interface CastMsg {
  t: 'c';
  s: SpellId;
  /** Point visé (blink : arrivée, frost et barrier : centre). */
  x?: number;
  y?: number;
  /** Départ de la téléportation. */
  fx?: number;
  fy?: number;
  /** Mob ciblé (attaque, assaut mental, entrave). */
  m?: number;
}

/** Saut (poussière au départ chez les autres ; la hauteur arrive avec l'état). */
export interface JumpMsg {
  t: 'j';
}

/** Dégâts d'un joueur sur un mob, envoyés au chef qui les applique. */
export interface DamageMsg {
  t: 'd';
  m: number;
  d: number;
  /** Étourdissement (s). */
  st?: number;
}

/** Coup d'un mob sur un joueur, envoyé par le chef au joueur touché (qui gère ses PV). */
export interface HitMsg {
  t: 'h';
  m: number;
  d: number;
}

/** Mob tué (diffusé par le chef) : XP pour les joueurs proches, effet de mort. */
export interface KillMsg {
  t: 'k';
  m: number;
}

export type NetMsg = PlayerState | MobsState | CastMsg | JumpMsg | DamageMsg | HitMsg | KillMsg;
