import Phaser from 'phaser';

/** Nœud de la carte, en coordonnées du calque des nœuds (unités libres, ex. px de la maquette d'où les nœuds sont tirés). */
export interface ProgressMapNode {
  /** Point d'accroche du nœud (centre du socle) : le chemin en pointillés relie ces points. */
  x: number;
  y: number;
  /** Rayon de la zone de clic, autour de (x, y + clickDy). */
  r: number;
  /** Décalage vertical du centre de la zone de clic (négatif : vers le haut, pour couvrir une icône posée sur le socle). */
  clickDy?: number;
  /** Bas de la flèche du nœud en cours (par défaut : au-dessus de la zone de clic). */
  markerY?: number;
  /** Demi-axes du halo du nœud en cours, centré sur (x, y). */
  halo?: { rx: number; ry: number };
}

export type ProgressMapState = 'done' | 'current' | 'locked';

export interface ProgressMapOptions {
  /** Texture du fond (sans chemin ni nœuds) : elle couvre tout l'écran, recadrée autour de `bgFocus`. */
  bg: string;
  /** Point du fond gardé au centre de l'écran quand il est recadré (fractions 0-1). Défaut : centre. */
  bgFocus?: { x: number; y: number };
  nodes: ProgressMapNode[];
  states: ProgressMapState[];
  /** Marges de l'écran réservées à l'interface (px écran) : le calque des nœuds se met à l'échelle et se centre entre elles. */
  top: number;
  bottom: number;
  side?: number;
  /** Échelle maximale du calque des nœuds (évite d'agrandir des images au-delà de leur netteté). Défaut 1,3. */
  maxScale?: number;
  /**
   * Chemin tracé entre les nœuds successifs (false : aucun) : pointillés `color` / `glow` (défaut bleu). Le tronçon qui part d'un nœud
   * terminé (« conquis ») prend `doneColor` / `doneGlow` et, avec `doneSolid` (défaut vrai), devient un trait plein.
   */
  path?: false | { color?: number; glow?: number; doneColor?: number; doneGlow?: number; doneSolid?: boolean; width?: number; dash?: number; gap?: number; inset?: number };
  /**
   * Image principale d'un nœud (texture, accroche, échelle, comme posée par `decorate`) : la lueur de survol est calculée à partir
   * de sa silhouette et épouse son contour. Sans elle : lueur ovale autour de la zone de clic.
   */
  silhouette?: (i: number, state: ProgressMapState) => { key: string; originX: number; originY: number; scale: number } | null;
  /** Texture de la flèche posée au-dessus du nœud en cours (rebondit). */
  marker?: string;
  markerScale?: number;
  /** Couleur du halo qui pulse sous le nœud en cours. Défaut jaune. */
  haloColor?: number;
  /** Visuels d'un nœud (socle, icône, cadenas, numéro…) en coordonnées du calque ; c'est le jeu qui les choisit selon l'état. */
  decorate: (i: number, state: ProgressMapState, node: ProgressMapNode) => Phaser.GameObjects.GameObject[];
  /** Clic sur un nœud débloqué. */
  onSelect: (i: number) => void;
  /** Clic sur un nœud verrouillé (ses visuels tremblent déjà). */
  onLocked?: (i: number) => void;
  /**
   * Survol d'un nœud débloqué à la souris : lueur autour du nœud et léger grossissement (false : rien). Défaut : blanc-jaune, ×1,06.
   * `blur` : étalement de la lueur de silhouette (px de l'image du nœud), `strength` : nombre de passes (plus = plus dense au bord).
   */
  hover?: false | { color?: number; alpha?: number; scale?: number; blur?: number; strength?: number };
  /** Aide au calage des visuels : zones de clic (rouge), centres des socles (vert), emprise du calque (magenta). */
  debug?: boolean;
}

/**
 * Carte de progression « saga » en deux calques : un **fond** unique qui couvre l'écran (recadré selon son format), et au-dessus
 * le **calque des nœuds** (chemin en pointillés tracé par le code, visuels des nœuds fournis par le jeu, halo et flèche du nœud
 * en cours), mis à l'échelle et centré dans la zone libre de l'écran : le même tracé sert en portrait comme en paysage.
 * Appeler `layout(w, h)` à chaque redimensionnement, `destroy()` en quittant.
 */
export class ProgressMap {
  private readonly scene: Phaser.Scene;
  private readonly opts: ProgressMapOptions;
  private readonly root: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Image;
  private readonly layer: Phaser.GameObjects.Container;
  private readonly decor = new Map<number, Phaser.GameObjects.GameObject[]>();
  private readonly glows = new Map<number, Phaser.GameObjects.Container | Phaser.GameObjects.Image>();
  private hovered = -1;
  private readonly bounds: { x0: number; y0: number; x1: number; y1: number };
  private s = 1;
  private readonly createdAt: number;

  constructor(scene: Phaser.Scene, opts: ProgressMapOptions) {
    this.scene = scene;
    this.opts = opts;
    this.root = scene.add.container(0, 0);
    this.bg = scene.add.image(0, 0, opts.bg).setOrigin(0);
    this.layer = scene.add.container(0, 0);
    this.root.add([this.bg, this.layer]);
    this.bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    this.build();
    this.createdAt = scene.time.now;
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointermove', this.onMove, this);
  }

  /** Index du nœud sous le point écran (x, y), -1 sinon. */
  private nodeAt(x: number, y: number): number {
    const lx = (x - this.layer.x) / this.s;
    const ly = (y - this.layer.y) / this.s;
    return this.opts.nodes.findIndex((n) => (lx - n.x) ** 2 + (ly - n.y - (n.clickDy ?? 0)) ** 2 <= n.r * n.r);
  }

  /** Survol à la souris : halo et grossissement du nœud débloqué sous le curseur, curseur « main ». */
  private onMove(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (p.wasTouch) return; // au doigt, pas de survol
    const i = over.length ? -1 : this.nodeAt(p.x, p.y);
    const target = i >= 0 && this.opts.states[i] !== 'locked' ? i : -1;
    if (target === this.hovered) return;
    this.setHover(this.hovered, false);
    this.hovered = target;
    this.setHover(target, true);
    this.scene.input.setDefaultCursor(target >= 0 ? 'pointer' : '');
  }

  private setHover(i: number, on: boolean): void {
    if (i < 0 || this.opts.hover === false) return;
    const k = on ? (this.opts.hover?.scale ?? 1.06) : 1;
    const glow = this.glows.get(i);
    if (glow) {
      this.scene.tweens.killTweensOf(glow);
      glow.setVisible(true);
      const tw: Phaser.Types.Tweens.TweenBuilderConfig = { targets: glow, alpha: on ? ((glow.getData('maxAlpha') as number | undefined) ?? 1) : 0, duration: on ? 140 : 200, ease: 'Quad.Out', onComplete: () => glow.setVisible(on) };
      if (glow instanceof Phaser.GameObjects.Image) {
        // lueur de silhouette : grossit avec le nœud pour rester collée à son contour
        const base = (glow.getData('baseScale') as number | undefined) ?? glow.scaleX;
        glow.setData('baseScale', base);
        Object.assign(tw, { scaleX: base * k, scaleY: base * k });
      }
      this.scene.tweens.add(tw);
    }
    for (const o of this.decor.get(i) ?? []) {
      const t = o as unknown as { scaleX?: number };
      if (typeof t.scaleX !== 'number') continue;
      const base = (o.getData('baseScale') as number | undefined) ?? t.scaleX;
      o.setData('baseScale', base);
      this.scene.tweens.add({ targets: o, scaleX: base * k, scaleY: base * k, duration: 140, ease: 'Quad.Out' });
    }
  }

  /** Conteneur racine (pour régler sa profondeur). */
  get container(): Phaser.GameObjects.Container {
    return this.root;
  }

  private build(): void {
    const { scene, opts } = this;
    const n = opts.nodes;
    // chemin en pointillés entre les nœuds successifs, sous les nœuds
    if (opts.path !== false) {
      const p = { color: 0x8fe3ff, glow: 0x2fa8ff, doneColor: 0x8fe3ff, doneGlow: 0x2fa8ff, doneSolid: true, width: 9, dash: 20, gap: 14, inset: 0.75, ...(opts.path ?? {}) };
      const g = scene.add.graphics();
      for (let i = 0; i + 1 < n.length; i++) {
        const a = n[i];
        const b = n[i + 1];
        const conquered = opts.states[i] === 'done'; // tronçon qui part d'un niveau terminé : chemin conquis
        const color = conquered ? p.doneColor : p.color;
        const glowColor = conquered ? p.doneGlow : p.glow;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const from = a.r * p.inset;
        const to = len - b.r * p.inset;
        // chemin conquis : trait plein (`doneSolid`) ; à venir : pointillés
        const step = conquered && p.doneSolid ? to - from : p.dash + p.gap;
        const dash = conquered && p.doneSolid ? to - from : p.dash;
        for (let d = from; d < to; d += step) {
          const e = Math.min(to, d + dash);
          g.lineStyle(p.width + 8, glowColor, conquered ? 0.35 : 0.25).lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * e, a.y + uy * e);
          g.lineStyle(p.width, color, 1).lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * e, a.y + uy * e);
        }
      }
      this.layer.add(g);
    }
    // halo du nœud en cours, sous ses visuels
    const cur = opts.states.indexOf('current');
    const color = opts.haloColor ?? 0xffd23a;
    if (cur >= 0) {
      const c = n[cur];
      const h = c.halo ?? { rx: c.r, ry: c.r * 0.6 };
      const halo = scene.add.ellipse(c.x, c.y, h.rx * 2.3, h.ry * 2.3, color, 0.4).setBlendMode(Phaser.BlendModes.ADD);
      const ring = scene.add.ellipse(c.x, c.y, h.rx * 2, h.ry * 2).setStrokeStyle(4, color, 0.9).setBlendMode(Phaser.BlendModes.ADD);
      this.layer.add([halo, ring]);
      scene.tweens.add({ targets: halo, alpha: 0.12, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      scene.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 1100, repeat: -1, ease: 'Quad.Out' });
    }
    const hv = opts.hover === false ? null : { color: 0xfff1a8, alpha: 1, scale: 1.06, blur: 10, strength: 3, ...(opts.hover ?? {}) };
    n.forEach((node, i) => {
      // lueur de survol (nœuds débloqués), cachée, sous les visuels du nœud : silhouette de son image floutée, sinon ellipses douces
      const sil = hv && opts.states[i] !== 'locked' ? opts.silhouette?.(i, opts.states[i]) : null;
      const tex = sil && hv && scene.textures.exists(sil.key) ? silhouetteGlow(scene, sil.key, hv.color, hv.blur, hv.strength) : null;
      if (sil && tex && hv) {
        const src = scene.textures.get(sil.key).getSourceImage();
        const glow = scene.add
          .image(node.x, node.y, tex.key)
          .setOrigin((sil.originX * src.width + tex.pad) / (src.width + 2 * tex.pad), (sil.originY * src.height + tex.pad) / (src.height + 2 * tex.pad))
          .setScale(sil.scale)
          .setAlpha(0)
          .setVisible(false)
          .setBlendMode(Phaser.BlendModes.ADD);
        glow.setData('maxAlpha', hv.alpha);
        this.layer.add(glow);
        this.glows.set(i, glow);
      } else if (hv && opts.states[i] !== 'locked') {
        // lueur autour de la zone de clic (≈ l'image du nœud) : elle doit déborder du visuel posé par-dessus
        const glow = scene.add.container(node.x, node.y + (node.clickDy ?? 0)).setAlpha(0).setVisible(false);
        for (const [k, a] of [[1.45, 0.16], [1.25, 0.28], [1.05, 0.42]] as const) {
          glow.add(scene.add.ellipse(0, 0, node.r * 2 * k, node.r * 1.85 * k, hv.color, a * hv.alpha).setBlendMode(Phaser.BlendModes.ADD));
        }
        this.layer.add(glow);
        this.glows.set(i, glow);
      }
      const objs = opts.decorate(i, opts.states[i], node);
      this.layer.add(objs);
      this.decor.set(i, objs);
    });
    // flèche au-dessus du nœud en cours, par-dessus tout
    let markerTop = Infinity;
    if (cur >= 0 && opts.marker && scene.textures.exists(opts.marker)) {
      const c = n[cur];
      const k = opts.markerScale ?? 1;
      const my = c.markerY ?? c.y + (c.clickDy ?? 0) - c.r * 1.05;
      const arrow = scene.add.image(c.x, my, opts.marker).setOrigin(0.5, 1).setScale(k);
      this.layer.add(arrow);
      markerTop = my - arrow.displayHeight - 14 * k;
      scene.tweens.add({ targets: arrow, y: my - 14 * k, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    // emprise du calque : zones de clic des nœuds (et flèche)
    for (const node of n) {
      const cy = node.y + (node.clickDy ?? 0);
      this.bounds.x0 = Math.min(this.bounds.x0, node.x - node.r);
      this.bounds.x1 = Math.max(this.bounds.x1, node.x + node.r);
      this.bounds.y0 = Math.min(this.bounds.y0, cy - node.r);
      this.bounds.y1 = Math.max(this.bounds.y1, cy + node.r, node.y + node.r * 0.6);
    }
    this.bounds.y0 = Math.min(this.bounds.y0, markerTop);
    if (opts.debug) {
      // aide au calage : zones de clic (rouge), centre de chaque socle (croix verte, accroche de l'image), emprise du calque (magenta)
      const g = scene.add.graphics();
      for (const node of n) {
        g.lineStyle(2, 0xff3b3b, 0.9).strokeCircle(node.x, node.y + (node.clickDy ?? 0), node.r);
        g.lineStyle(3, 0x3bff6a, 1).lineBetween(node.x - 12, node.y, node.x + 12, node.y).lineBetween(node.x, node.y - 12, node.x, node.y + 12);
      }
      const b = this.bounds;
      g.lineStyle(2, 0xff3bff, 0.8).strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      this.layer.add(g);
    }
  }

  /** Place la carte pour un écran de `w × h` (à rappeler au redimensionnement). */
  layout(w: number, h: number): void {
    const { opts, bounds: b } = this;
    // fond : couvre l'écran, recadré autour de son point focal
    const src = this.scene.textures.get(opts.bg).getSourceImage();
    const k = Math.max(w / src.width, h / src.height);
    const f = opts.bgFocus ?? { x: 0.5, y: 0.5 };
    this.bg.setScale(k);
    this.bg.setPosition(
      Phaser.Math.Clamp(w / 2 - f.x * src.width * k, w - src.width * k, 0),
      Phaser.Math.Clamp(h / 2 - f.y * src.height * k, h - src.height * k, 0),
    );
    // calque des nœuds : la plus grande échelle où il tient entre les marges, centré dans la zone libre
    const side = opts.side ?? 0;
    const roomW = Math.max(1, w - 2 * side);
    const roomH = Math.max(1, h - opts.top - opts.bottom);
    const s = Math.min(roomW / (b.x1 - b.x0), roomH / (b.y1 - b.y0), opts.maxScale ?? 1.3);
    this.s = s;
    this.layer.setScale(s);
    this.layer.setPosition(w / 2 - ((b.x0 + b.x1) / 2) * s, opts.top + roomH / 2 - ((b.y0 + b.y1) / 2) * s);
  }

  private onUp(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over.length) return; // relâché sur un bouton de l'écran
    if (p.downTime < this.createdAt) return; // clic commencé avant l'ouverture de la carte (bouton de l'écran précédent)
    if (p.getDistance() > 12) return; // glissement, pas un clic
    const i = this.nodeAt(p.x, p.y);
    if (i < 0) return;
    if (this.opts.states[i] === 'locked') {
      for (const o of this.decor.get(i) ?? []) {
        const t = o as unknown as { x: number };
        if (typeof t.x === 'number') this.scene.tweens.add({ targets: o, x: t.x + 5, duration: 45, yoyo: true, repeat: 3 });
      }
      this.opts.onLocked?.(i);
      return;
    }
    this.opts.onSelect(i);
  }

  destroy(): void {
    this.scene.input.off('pointerup', this.onUp, this);
    this.scene.input.off('pointermove', this.onMove, this);
    if (this.hovered >= 0) this.scene.input.setDefaultCursor('');
    this.scene.tweens.killTweensOf([...this.layer.list, ...this.glows.values()]);
    this.root.destroy();
  }
}

/**
 * Texture de lueur qui épouse la silhouette de `key` : son canal alpha flouté (ombre portée du canvas, sans décalage visible),
 * teinté de `color`, `passes` fois pour densifier le bord. Marge `pad` ajoutée autour de l'image (à compter dans l'accroche).
 * Mise en cache par paramètres ; recalculée si l'image change de taille (asset remplacé).
 */
export function silhouetteGlow(scene: Phaser.Scene, key: string, color: number, blur: number, passes: number): { key: string; pad: number } | null {
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const pad = Math.ceil(blur * 2.2);
  const glowKey = `__pm_glow_${key}_${color.toString(16)}_${blur}_${passes}`;
  const w = src.width + 2 * pad;
  const h = src.height + 2 * pad;
  if (scene.textures.exists(glowKey)) {
    const f = scene.textures.getFrame(glowKey);
    if (f && f.width === w && f.height === h) return { key: glowKey, pad };
    scene.textures.remove(glowKey);
  }
  const tex = scene.textures.createCanvas(glowKey, w, h);
  if (!tex) return null;
  const ctx = tex.getContext();
  const css = `#${color.toString(16).padStart(6, '0')}`;
  const far = w + h + 100; // l'image est dessinée hors du canvas, seule son ombre (décalée d'autant) y tombe
  ctx.shadowColor = css;
  ctx.shadowOffsetX = far;
  // liseré net collé au contour (petit flou, plusieurs passes = presque opaque), puis halo large qui s'éteint
  ctx.shadowBlur = Math.max(2, blur * 0.3);
  for (let k = 0; k < passes + 2; k++) ctx.drawImage(src, pad - far, pad);
  ctx.shadowBlur = blur;
  for (let k = 0; k < passes; k++) ctx.drawImage(src, pad - far, pad);
  tex.refresh();
  return { key: glowKey, pad };
}
