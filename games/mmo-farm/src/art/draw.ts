/**
 * Aides de dessin 2D (canvas) pour les textures procédurales : sol peint, icônes, portrait
 * (PROVISOIRES, liste dans README.md § Assets provisoires).
 */

export type Ctx = CanvasRenderingContext2D;

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
}

export function blob(ctx: Ctx, x: number, y: number, r: number, color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  circle(ctx, x, y, r);
  ctx.fill();
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient, rot = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  ctx.fill();
}

/** Remplit le chemin courant puis le cerne (contour arrondi). */
export function paint(ctx: Ctx, fill: string | CanvasGradient, stroke: string, lw = 2): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw <= 0) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

export function line(ctx: Ctx, pts: readonly (readonly [number, number])[], color: string, lw: number): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function star(ctx: Ctx, x: number, y: number, r: number, inner = 0.45, points = 5): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 === 0 ? r : r * inner;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export function shadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, alpha = 0.32): void {
  ellipse(ctx, cx, cy, rx, ry, `rgba(28,58,18,${alpha})`);
}

/** Dégradé vertical (haut → bas). */
export function vgrad(ctx: Ctx, y0: number, y1: number, top: string, bottom: string): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}

/** Dégradé radial avec reflet en haut à gauche (volumes ronds). */
export function ballGrad(ctx: Ctx, x: number, y: number, r: number, light: string, mid: string, dark: string): CanvasGradient {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, light);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, dark);
  return g;
}

/** Brin d'herbe courbé (base en x, y), vers le haut. */
export function blade(ctx: Ctx, x: number, y: number, h: number, lean: number, color: string, w = 1.6): void {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x + lean * 0.3, y - h * 0.6, x + lean, y - h);
  ctx.quadraticCurveTo(x + lean * 0.3 + w * 0.4, y - h * 0.55, x + w, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Touffe d'herbe peinte (base en x, y). */
export function tuft(ctx: Ctx, x: number, y: number, size: number, rnd: () => number, dark: string, mid: string, light: string): void {
  const n = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    blade(ctx, x + t * size * 0.9, y, size * (0.6 + rnd() * 0.5), t * size * 0.9 + (rnd() - 0.5) * 3, i % 3 === 0 ? light : i % 2 ? dark : mid, 1.4 + rnd() * 0.6);
  }
}

/** Marguerite : pétales blancs, cœur jaune. */
export function daisy(ctx: Ctx, x: number, y: number, r: number, petal = '#ffffff', heart = '#ffcf3a'): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ellipse(ctx, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.4, petal, a);
  }
  blob(ctx, x, y, r * 0.42, heart);
}

/** Petit caillou gris en volume. */
export function pebble(ctx: Ctx, x: number, y: number, r: number): void {
  ellipse(ctx, x + 0.5, y + r * 0.45, r * 1.05, r * 0.5, 'rgba(40,40,30,0.25)');
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
  paint(ctx, ballGrad(ctx, x, y, r, '#e4e1d6', '#b7b3a6', '#86826f'), '#6b6757', 1);
}

/** Canvas de la taille donnée, dessiné tout de suite. */
export function makeCanvas(w: number, h: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  draw(c.getContext('2d')!);
  return c;
}
