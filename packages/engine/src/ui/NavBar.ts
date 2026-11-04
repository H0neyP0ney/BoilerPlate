import Phaser from 'phaser';
import { Button } from './Button';
import { theme } from './theme';

export interface NavTab {
  id: string;
  label: string;
  /** Texture de l'icône (posée au centre du cadre, au-dessus du libellé). */
  icon: string;
}

export interface NavBarOptions {
  tabs: NavTab[];
  /** Onglet affiché comme actif (cadre `frameActive`, plus grand). */
  active: string;
  /** Cadre d'un onglet (vide : icône et libellé posés par le code) et cadre de l'onglet actif. */
  frame: string;
  frameActive: string;
  /** Largeur maximale d'un onglet (px écran). Défaut 190. */
  maxTab?: number;
  /** Agrandissement de l'onglet actif. Défaut 1,3. */
  activeScale?: number;
  /** Hauteur maximale de la barre, en fraction de la hauteur de l'écran (paysage : la barre ne mange pas l'écran). Défaut 0,17. */
  maxHeight?: number;
  /** Bande sombre derrière la barre (lisibilité sur un fond chargé) : opacité, 0 = aucune. Défaut 0,45. */
  backdrop?: number;
  onSelect: (id: string) => void;
}

/** Proportions des cadres (hauteur / largeur) : lues sur les textures, à défaut celles de la maquette. */
const ratio = (scene: Phaser.Scene, key: string, fallback: number): number => {
  if (!scene.textures.exists(key)) return fallback;
  const f = scene.textures.getFrame(key);
  return f.height / f.width;
};

/**
 * Barre de navigation du bas « hybrid casual » : une rangée d'onglets (cadre + icône + libellé), l'onglet actif plus grand
 * avec son propre cadre. Elle ne fait que signaler le choix (`onSelect`) : c'est le jeu qui change d'écran.
 * `NavBar.height(scene, w, options)` donne la hauteur occupée en bas de l'écran, pour que les écrans laissent la place.
 */
export class NavBar {
  private readonly scene: Phaser.Scene;
  private readonly opts: NavBarOptions;
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, opts: NavBarOptions) {
    this.scene = scene;
    this.opts = opts;
    this.root = scene.add.container(0, 0);
  }

  get container(): Phaser.GameObjects.Container {
    return this.root;
  }

  /** Taille d'un onglet normal et hauteur totale réservée en bas de l'écran (px). */
  static metrics(scene: Phaser.Scene, w: number, opts: Pick<NavBarOptions, 'tabs' | 'frame' | 'frameActive' | 'maxTab' | 'activeScale' | 'maxHeight'>): { tabW: number; tabH: number; activeW: number; activeH: number; height: number; margin: number } {
    const n = opts.tabs.length;
    const k = opts.activeScale ?? 1.3;
    const margin = 6;
    const gap = 2;
    const r = ratio(scene, opts.frame, 0.92);
    const ra = ratio(scene, opts.frameActive, 0.84);
    // largeur d'un onglet : la rangée tient dans l'écran, et la barre (onglet actif compris) ne dépasse pas `maxHeight` de la hauteur
    const byHeight = ((opts.maxHeight ?? 0.17) * scene.scale.height) / Math.max(r, k * ra);
    const tabW = Math.min(opts.maxTab ?? 190, byHeight, (w - 2 * margin - (n - 1) * gap) / (n - 1 + k));
    const tabH = tabW * r;
    const activeW = tabW * k;
    const activeH = activeW * ra;
    return { tabW, tabH, activeW, activeH, height: Math.max(tabH, activeH) + 2 * margin, margin };
  }

  /** Onglets construits par `layout` : conteneur placé (x, échelle), contenu (survol), deux cadres (fondu de l'un à l'autre). */
  private items = new Map<string, { c: Phaser.GameObjects.Container; inner: Phaser.GameObjects.Container; frame: Phaser.GameObjects.GameObject & { alpha: number }; active: Phaser.GameObjects.GameObject & { alpha: number } }>();
  private size = { w: 0, h: 0 };

  /** Onglet actif. */
  get active(): string {
    return this.opts.active;
  }

  /** Position (centre x) et échelle de chaque onglet quand `active` est l'onglet actif. */
  private place(active: string): Map<string, { x: number; scale: number }> {
    const m = NavBar.metrics(this.scene, this.size.w, this.opts);
    const k = m.activeW / m.tabW;
    const widths = this.opts.tabs.map((t) => (t.id === active ? m.activeW : m.tabW));
    const total = widths.reduce((a, b) => a + b, 0) + (this.opts.tabs.length - 1) * 2;
    let x = this.size.w / 2 - total / 2;
    const out = new Map<string, { x: number; scale: number }>();
    this.opts.tabs.forEach((t, i) => {
      out.set(t.id, { x: x + widths[i] / 2, scale: t.id === active ? k : 1 });
      x += widths[i] + 2;
    });
    return out;
  }

  /**
   * Change l'onglet actif. Avec `animate` : l'onglet choisi grossit (et prend le cadre actif en fondu), l'ancien rétrécit,
   * et les autres glissent pour leur faire de la place.
   */
  setActive(id: string, animate = true): void {
    if (id === this.opts.active || !this.items.has(id)) return;
    this.opts.active = id;
    const target = this.place(id);
    for (const [tid, it] of this.items) {
      const p = target.get(tid)!;
      const on = tid === id;
      this.scene.tweens.killTweensOf([it.c, it.frame, it.active]);
      if (!animate) {
        it.c.setPosition(p.x, it.c.y).setScale(p.scale);
        it.frame.alpha = on ? 0 : 1;
        it.active.alpha = on ? 1 : 0;
        continue;
      }
      // l'onglet choisi grossit avec un petit dépassement ; les autres glissent sans rebond
      this.scene.tweens.add({ targets: it.c, x: p.x, scale: p.scale, duration: on ? 320 : 260, ease: on ? 'Back.Out' : 'Cubic.Out' });
      this.scene.tweens.add({ targets: it.active, alpha: on ? 1 : 0, duration: 180 });
      this.scene.tweens.add({ targets: it.frame, alpha: on ? 0 : 1, duration: 180 });
      if (on) it.inner.setScale(1);
    }
  }

  /** Place la barre pour un écran de `w × h` (sans animation) ; renvoie la hauteur occupée en bas. */
  layout(w: number, h: number): number {
    const { scene, opts } = this;
    this.scene.tweens.killTweensOf(this.root.getAll());
    this.root.removeAll(true);
    this.items.clear();
    this.size = { w, h };
    const m = NavBar.metrics(scene, w, opts);
    const cy = h - m.margin - Math.max(m.tabH, m.activeH) / 2;
    if ((opts.backdrop ?? 0.45) > 0) {
      const bandH = m.tabH + 2 * m.margin + 10;
      this.root.add(scene.add.rectangle(w / 2, h - bandH / 2, w, bandH, 0x07041a, opts.backdrop ?? 0.45));
    }
    const pos = this.place(opts.active);
    const tw = m.tabW; // tout onglet est construit à la taille normale, l'onglet actif est agrandi par l'échelle de son conteneur
    const th = m.tabH;
    const ra = m.activeH / m.activeW;
    for (const tab of opts.tabs) {
      const on = tab.id === opts.active;
      const p = pos.get(tab.id)!;
      const c = scene.add.container(p.x, cy).setScale(p.scale);
      const inner = scene.add.container(0, 0);
      const mk = (key: string, fallback: number, hgt: number): Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle =>
        scene.textures.exists(key) ? scene.add.image(0, 0, key).setDisplaySize(tw, hgt) : scene.add.rectangle(0, 0, tw, hgt, fallback).setStrokeStyle(3, 0x0b1430);
      const frame = mk(opts.frame, 0x1d4f9c, th).setAlpha(on ? 0 : 1);
      const active = mk(opts.frameActive, 0xf5a623, tw * ra).setAlpha(on ? 1 : 0);
      inner.add([frame, active]);
      // icône dans le haut du cadre, libellé dans le bas
      if (scene.textures.exists(tab.icon)) {
        const icon = scene.add.image(0, -th * 0.1, tab.icon);
        icon.setScale(Math.min((tw * 0.62) / icon.width, (th * 0.42) / icon.height));
        inner.add(icon);
      }
      const label = scene.add
        .text(0, th * 0.24, tab.label.toUpperCase(), { fontFamily: theme.font, fontSize: `${Math.round(tw * 0.13)}px`, fontStyle: 'bold', color: '#ffffff', stroke: '#0b1430', strokeThickness: Math.max(3, Math.round(tw * 0.03)) })
        .setOrigin(0.5);
      if (label.width > tw * 0.8) label.setScale((tw * 0.8) / label.width);
      inner.add(label);
      c.add(inner);
      // zone de clic : un appui puis un relâchement sur l'onglet (comme `Button`) ; survol : léger grossissement du contenu
      const zone = scene.add.zone(0, 0, tw, th).setInteractive({ useHandCursor: true });
      let pressed = false;
      const hover = (s: number): void => {
        scene.tweens.killTweensOf(inner);
        scene.tweens.add({ targets: inner, scale: s, duration: 100 });
      };
      zone.on('pointerdown', () => {
        pressed = true;
        if (tab.id !== this.opts.active) hover(0.94); // enfoncé
      });
      zone.on('pointerout', () => {
        pressed = false;
        hover(1);
      });
      zone.on('pointerover', () => {
        if (tab.id !== this.opts.active) hover(1.05);
      });
      zone.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        if (tab.id === this.opts.active) return;
        Button.clickHook?.(scene);
        hover(1);
        this.setActive(tab.id);
        opts.onSelect(tab.id);
      });
      c.add(zone);
      this.root.add(c);
      this.items.set(tab.id, { c, inner, frame, active });
    }
    return m.height;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.root.getAll());
    this.root.destroy();
  }
}