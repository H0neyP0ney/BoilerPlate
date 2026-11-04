import Phaser from 'phaser';
import { NavBar, publisher, type NavBarOptions } from '@xiao/engine';
import { SCENES } from '../config';
import { t } from '../i18n';
import { ArmoryScene } from './ArmoryScene';

/** Onglets de la barre du bas et écran ouvert par chacun. */
export type NavTabId = 'armory' | 'upgrades' | 'progress' | 'multi' | 'outfit';

const TAB_SCENE: Record<NavTabId, string> = {
  armory: SCENES.armory, // armurerie, onglet Soldats
  upgrades: SCENES.armory, // armurerie, onglet Équipement
  progress: SCENES.map,
  multi: SCENES.multiplayer,
  outfit: SCENES.shop, // vestiaire (skins, trails)
};
/** Écrans d'onglet : un seul ouvert à la fois sous la barre. */
const TAB_SCENES = [SCENES.armory, SCENES.map, SCENES.multiplayer, SCENES.shop];

/** Onglets affichés (sans le multijoueur chez un éditeur qui ne l'a pas : CrazyGames). Visuels : `ui/map/nav_*.png` (docs/CARTE_PROGRESSION.md). */
function tabs(): NavBarOptions['tabs'] {
  const all: { id: NavTabId; label: string }[] = [
    { id: 'armory', label: t('navArmory') },
    { id: 'upgrades', label: t('navUpgrades') },
    { id: 'progress', label: t('navProgress') },
    { id: 'multi', label: t('navMulti') },
    { id: 'outfit', label: t('navOutfit') },
  ];
  return all.filter((tab) => tab.id !== 'multi' || publisher.capabilities.multiplayer).map((tab) => ({ ...tab, icon: `ui_nav_icon_${tab.id}` }));
}

const BAR = { frame: 'ui_nav_frame', frameActive: 'ui_nav_frame_active' } as const;

/** Hauteur réservée en bas de l'écran par la barre (les écrans d'onglet y calent leur contenu). */
export function navBarHeight(scene: Phaser.Scene): number {
  return NavBar.metrics(scene, scene.scale.width, { tabs: tabs(), ...BAR }).height;
}

/** Affiche la barre (au-dessus de l'écran `from`) avec l'onglet `tab` actif. À appeler dans le `create` de chaque écran d'onglet. */
export function showNav(from: Phaser.Scene, tab: NavTabId): void {
  const nav = from.scene.get(SCENES.nav) as NavScene;
  if (from.scene.isActive(SCENES.nav)) nav.setTab(tab);
  else from.scene.launch(SCENES.nav, { tab });
  from.scene.bringToTop(SCENES.nav);
  if (from.scene.isActive(SCENES.hud)) from.scene.bringToTop(SCENES.hud); // roue des réglages, son, musique : au-dessus de tout
}

/** Cache la barre (départ d'une partie, écrans multijoueur Join / Lobby). */
export function hideNav(from: Phaser.Scene): void {
  if (from.scene.isActive(SCENES.nav)) from.scene.stop(SCENES.nav);
}

/**
 * Barre de navigation du bas « hybrid casual » (`NavBar` de l'engine) : ARMORY, UPGRADES, PROGRESS (carte de progression, écran d'accueil),
 * MULTIJOUEUR, OUTFIT. Scène à part, posée au-dessus de l'écran d'onglet ouvert : changer d'onglet ferme cet écran et ouvre le suivant.
 */
export class NavScene extends Phaser.Scene {
  private bar: NavBar | null = null;
  private tab: NavTabId = 'progress';

  constructor() {
    super(SCENES.nav);
  }

  create(data: { tab?: NavTabId }): void {
    this.tab = data.tab ?? 'progress';
    this.rebuild();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.bar?.destroy();
      this.bar = null;
    });
  }

  /** Onglet actif : l'onglet grossit et pousse les autres (animation de `NavBar.setActive`). */
  setTab(tab: NavTabId): void {
    if (tab === this.tab) return;
    this.tab = tab;
    if (this.bar) this.bar.setActive(tab);
    else this.rebuild();
  }

  private rebuild(): void {
    this.bar?.destroy();
    this.bar = new NavBar(this, { tabs: tabs(), active: this.tab, ...BAR, onSelect: (id) => this.go(id as NavTabId) });
    this.bar.layout(this.scale.width, this.scale.height);
  }

  /** Ouvre l'écran de l'onglet `tab` à la place de celui qui est ouvert. */
  private go(tab: NavTabId): void {
    if (tab === 'armory' || tab === 'upgrades') ArmoryScene.tab = tab === 'armory' ? 'soldiers' : 'equipment';
    for (const key of TAB_SCENES) if (this.scene.isActive(key)) this.scene.stop(key);
    this.scene.launch(TAB_SCENE[tab]);
    this.setTab(tab);
  }
}
