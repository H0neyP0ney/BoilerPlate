import Phaser from 'phaser';
import { DEV_TOOLS, ProgressMap, poki, theme, type ProgressMapState } from '@xiao/engine';
import { SCENES } from '../config';
import { hudOnTop } from './hudOnTop';
import { hideNav, navBarHeight, showNav } from './NavScene';
import { hudTop } from '../view/hudLayout';
import { MAP_BG_FOCUS, MAP_HOVER, MAP_PATH, MAP_LEVELS, MAP_NODE_SCALE, MAP_NODES, mapNodeKey } from '../data/progressMap';
import { t } from '../i18n';
import { settings } from '../settings';
import type { GameScene } from './GameScene';

/**
 * Carte de progression (`ProgressMapScreen`, ex-SoloScreen) : 10 niveaux sur un chemin (composant `ProgressMap` de l'engine,
 * positions dans `data/progressMap.ts` ; remplacer les assets : `docs/CARTE_PROGRESSION.md`). Un nœud débloqué lance la run (comme l'ancien Play :
 * la partie attend le premier input) ; la victoire débloque le suivant (`settings.completeMapLevel`). Écran d'accueil (onglet PROGRESS de la barre de navigation du bas,
 * `NavScene`) ; compteur de pièces en haut à droite (à gauche des boutons du HUD).
 * Pour l'instant un niveau ne change rien à la run : toutes se jouent en Normal.
 */
export class ProgressMapScene extends Phaser.Scene {
  private game_!: GameScene;
  private map: ProgressMap | null = null;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private toast: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(SCENES.map);
  }

  create(): void {
    hudOnTop(this); // roue des réglages, son et musique du HUD au-dessus de la carte
    this.game_ = this.scene.get(SCENES.game) as GameScene;
    showNav(this, 'progress'); // barre de navigation du bas (onglet PROGRESS = écran d'accueil)
    this.rebuild();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.clear();
    });
  }

  private states(): ProgressMapState[] {
    const unlocked = settings.mapUnlockedNow();
    return Array.from({ length: MAP_LEVELS }, (_, i) => (i < unlocked - 1 ? 'done' : i === unlocked - 1 ? 'current' : 'locked'));
  }

  private rebuild(): void {
    this.clear();
    const { width: w, height: h } = this.scale;
    const top = hudTop();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objects.push(o);
      return o;
    };
    const states = this.states();
    if (this.textures.exists('ui_map_bg')) {
      this.map = new ProgressMap(this, {
        bg: 'ui_map_bg',
        bgFocus: MAP_BG_FOCUS,
        nodes: MAP_NODES.map((n) => ({ x: n.x, y: n.y, r: n.r, clickDy: n.clickDy, markerY: n.markerY, halo: n.halo })),
        states,
        top: top + 4, // l'interface est dans les coins, le chemin au milieu : il peut aller jusqu'aux bords (comme sur les maquettes)
        bottom: navBarHeight(this) + 6, // au-dessus de la barre de navigation
        marker: 'ui_map_arrow',
        markerScale: 0.8,
        decorate: (i, state) => this.decorate(i, state),
        onSelect: (i) => this.select(i),
        onLocked: (i) => this.showToast(t('mapLocked', { level: i })),
        hover: MAP_HOVER,
        // lueur de survol calculée sur la silhouette de l'image du nœud (même accroche et échelle que `decorate`)
        silhouette: (i, state) => ({ key: mapNodeKey(i, state), originX: MAP_NODES[i].anchor.x, originY: MAP_NODES[i].anchor.y, scale: MAP_NODES[i].scale * MAP_NODE_SCALE }),
        path: MAP_PATH,
        debug: DEV_TOOLS && poki.getURLParam('mapdebug') !== undefined, // `?mapdebug=1` : zones de clic, centres des socles, emprise
      });
      this.map.layout(w, h);
    }
    // compteur de pièces en haut à droite, à gauche de la colonne roue / son / musique du HUD
    const pw = 210;
    const ph = 60;
    const px = w - 92 - pw / 2;
    const py = top + 34;
    add(this.add.image(px, py, 'ui_map_coins').setDisplaySize(pw, ph));
    add(this.add.text(px - 4, py, String(settings.coins), { fontFamily: theme.font, fontSize: '28px', fontStyle: 'bold', color: '#fff3dc', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5));
  }

  /** Visuel d'un nœud : le fichier `node_<n>_<état>.png`, son centre de socle (`anchor`) posé sur le point du nœud. */
  private decorate(i: number, state: ProgressMapState): Phaser.GameObjects.GameObject[] {
    const n = MAP_NODES[i];
    const key = mapNodeKey(i, state);
    if (!this.textures.exists(key)) return [];
    return [this.add.image(n.x, n.y, key).setOrigin(n.anchor.x, n.anchor.y).setScale(n.scale * MAP_NODE_SCALE)];
  }
  private select(i: number): void {
    if (i >= MAP_LEVELS) return;
    settings.setMapLevel(i);
    poki.measure('map', 'select', `level_${i + 1}`);
    this.game_.titleOpen = false; // comme l'ancien Play : la partie attend le premier input
    hideNav(this);
    this.scene.stop();
  }

  /** Message bref en haut de l'écran (niveau verrouillé). */
  private showToast(text: string): void {
    this.toast?.destroy();
    const { width: w } = this.scale;
    const toast = this.add
      .text(w / 2, hudTop() + 110, text, { fontFamily: theme.font, fontSize: '24px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 5, align: 'center' })
      .setOrigin(0.5)
      .setDepth(50);
    this.toast = toast;
    this.tweens.add({ targets: toast, alpha: 0, delay: 1400, duration: 400, onComplete: () => {
        toast.destroy();
        if (this.toast === toast) this.toast = null;
      } });
  }

  private clear(): void {
    this.map?.destroy();
    this.map = null;
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.toast?.destroy();
    this.toast = null;
  }
}
