import { GEAR, type GearDef, RARITY } from '../data/gear';

/**
 * Icônes PROVISOIRES des objets d'équipement, dessinées par le code (64 × 64, data URL mise en cache) :
 * fond sombre teinté de la couleur de la rareté, une forme par catégorie (casque, robe, gants, ceinture, bottes,
 * bague, baguette, bâton, livre) aux couleurs de l'objet, contour sombre, petit reflet ; étincelles pour épique et
 * légendaire. À remplacer par de vraies icônes (README § Assets provisoires).
 */
const cache = new Map<string, string>();
const OUT = '#0e1a3a';

export function gearIcon(id: string): string {
  let url = cache.get(id);
  if (!url) {
    url = draw(GEAR[id]);
    cache.set(id, url);
  }
  return url;
}

/** Icône grise d'un emplacement vide (silhouette de la catégorie). */
export function emptySlotIcon(look: GearDef['look']): string {
  const key = `empty:${look}`;
  let url = cache.get(key);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.globalAlpha = 0.28;
    shape(ctx, look, '#9fb2dc', '#9fb2dc', false);
    url = c.toDataURL();
    cache.set(key, url);
  }
  return url;
}

function draw(g: GearDef): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const r = RARITY[g.rarity];
  // fond : halo de la couleur de rareté (discret pour un objet normal)
  const bg = ctx.createRadialGradient(32, 30, 4, 32, 32, 44);
  bg.addColorStop(0, g.rarity === 'normal' ? 'rgba(160,180,220,.28)' : hexA(r.color, 0.5));
  bg.addColorStop(1, 'rgba(14,26,58,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);
  shape(ctx, g.look, g.colors[0], g.colors[1], true);
  if (g.rarity === 'epic' || g.rarity === 'legendary') {
    ctx.fillStyle = g.rarity === 'legendary' ? '#fff3c0' : '#f0dcff';
    for (const [x, y, s] of [[12, 13, 3], [52, 18, 2.4], [50, 52, 2.8], [14, 50, 2]] as const) star(ctx, x, y, s);
  }
  return c.toDataURL();
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - s * 2);
  ctx.quadraticCurveTo(x, y, x + s * 2, y);
  ctx.quadraticCurveTo(x, y, x, y + s * 2);
  ctx.quadraticCurveTo(x, y, x - s * 2, y);
  ctx.quadraticCurveTo(x, y, x, y - s * 2);
  ctx.fill();
}

/** Remplit le chemin courant en dégradé (clair en haut), contour sombre. */
function fillOut(ctx: CanvasRenderingContext2D, col: string, y0 = 8, y1 = 56, line = true): void {
  const gr = ctx.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, shade(col, 0.35));
  gr.addColorStop(0.55, col);
  gr.addColorStop(1, shade(col, -0.35));
  ctx.fillStyle = gr;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function gem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, line: boolean): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  fillOut(ctx, col, y - r, y + r, line);
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function shape(ctx: CanvasRenderingContext2D, look: GearDef['look'], main: string, acc: string, line: boolean): void {
  ctx.save();
  switch (look) {
    case 'helmet': {
      // calotte ronde, bandeau, gemme au front
      ctx.beginPath();
      ctx.moveTo(12, 42);
      ctx.bezierCurveTo(10, 14, 54, 14, 52, 42);
      ctx.closePath();
      fillOut(ctx, main, 14, 42, line);
      ctx.beginPath();
      ctx.roundRect(9, 38, 46, 9, 4);
      fillOut(ctx, acc, 38, 47, line);
      gem(ctx, 32, 33, 5, acc, line);
      break;
    }
    case 'armor': {
      // robe : épaules, taille, bas évasé ; col et ceinture en accent
      ctx.beginPath();
      ctx.moveTo(20, 10);
      ctx.lineTo(44, 10);
      ctx.lineTo(54, 20);
      ctx.lineTo(46, 26);
      ctx.lineTo(44, 34);
      ctx.lineTo(50, 56);
      ctx.lineTo(14, 56);
      ctx.lineTo(20, 34);
      ctx.lineTo(18, 26);
      ctx.lineTo(10, 20);
      ctx.closePath();
      fillOut(ctx, main, 10, 56, line);
      ctx.beginPath();
      ctx.moveTo(24, 10);
      ctx.lineTo(32, 22);
      ctx.lineTo(40, 10);
      ctx.closePath();
      fillOut(ctx, acc, 10, 22, line);
      ctx.beginPath();
      ctx.rect(19, 33, 26, 5);
      fillOut(ctx, acc, 33, 38, line);
      break;
    }
    case 'gloves': {
      // gant : paume arrondie, pouce, manchette en accent
      ctx.beginPath();
      ctx.moveTo(20, 50);
      ctx.lineTo(18, 24);
      ctx.bezierCurveTo(18, 12, 30, 10, 32, 12);
      ctx.bezierCurveTo(40, 8, 46, 14, 44, 24);
      ctx.lineTo(52, 26);
      ctx.bezierCurveTo(56, 30, 52, 36, 46, 36);
      ctx.lineTo(44, 50);
      ctx.closePath();
      fillOut(ctx, main, 10, 50, line);
      ctx.beginPath();
      ctx.roundRect(17, 46, 30, 11, 3);
      fillOut(ctx, acc, 46, 57, line);
      break;
    }
    case 'belt': {
      // sangle horizontale, boucle carrée au centre
      ctx.beginPath();
      ctx.moveTo(6, 26);
      ctx.quadraticCurveTo(32, 32, 58, 26);
      ctx.lineTo(58, 38);
      ctx.quadraticCurveTo(32, 44, 6, 38);
      ctx.closePath();
      fillOut(ctx, main, 26, 44, line);
      ctx.beginPath();
      ctx.roundRect(22, 22, 20, 22, 4);
      fillOut(ctx, acc, 22, 44, line);
      ctx.beginPath();
      ctx.roundRect(27, 27, 10, 12, 2);
      ctx.fillStyle = shade(main, -0.3);
      ctx.fill();
      break;
    }
    case 'boots': {
      ctx.beginPath();
      ctx.moveTo(18, 8);
      ctx.lineTo(36, 8);
      ctx.lineTo(36, 36);
      ctx.bezierCurveTo(48, 36, 56, 40, 56, 50);
      ctx.lineTo(56, 56);
      ctx.lineTo(16, 56);
      ctx.lineTo(18, 36);
      ctx.closePath();
      fillOut(ctx, main, 8, 56, line);
      ctx.beginPath();
      ctx.rect(16, 50, 40, 6);
      fillOut(ctx, shade(main, -0.45), 50, 56, line);
      ctx.beginPath();
      ctx.rect(16, 8, 22, 8);
      fillOut(ctx, acc, 8, 16, line);
      break;
    }
    case 'ring': {
      ctx.beginPath();
      ctx.arc(32, 38, 16, 0, Math.PI * 2);
      ctx.arc(32, 38, 10, 0, Math.PI * 2, true);
      fillOut(ctx, main, 22, 54, line);
      gem(ctx, 32, 20, 9, acc, line);
      break;
    }
    case 'wand': {
      // baguette en diagonale, gemme taillée au bout
      ctx.translate(32, 32);
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.roundRect(-3.5, -12, 7, 38, 3);
      fillOut(ctx, main, -12, 26, line);
      ctx.beginPath();
      ctx.roundRect(-5, 14, 10, 6, 2);
      fillOut(ctx, acc, 14, 20, line);
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(7, -18);
      ctx.lineTo(0, -10);
      ctx.lineTo(-7, -18);
      ctx.closePath();
      fillOut(ctx, acc, -28, -10, line);
      break;
    }
    case 'staff': {
      // long bâton en diagonale, crochet et orbe au sommet
      ctx.translate(32, 32);
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.roundRect(-3, -16, 6, 46, 3);
      fillOut(ctx, main, -16, 30, line);
      ctx.beginPath();
      ctx.arc(0, -20, 10, Math.PI * 0.15, Math.PI * 1.85);
      ctx.lineWidth = 5;
      ctx.strokeStyle = line ? OUT : main;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = main;
      ctx.stroke();
      gem(ctx, 0, -20, 6, acc, line);
      break;
    }
    case 'offhand': {
      // livre fermé : couverture, tranche claire, fermoir, emblème
      ctx.beginPath();
      ctx.roundRect(14, 10, 38, 46, 4);
      fillOut(ctx, shade(acc, 0.5), 10, 56, line);
      ctx.beginPath();
      ctx.roundRect(11, 8, 36, 46, 4);
      fillOut(ctx, main, 8, 54, line);
      ctx.beginPath();
      ctx.rect(11, 8, 6, 46);
      ctx.fillStyle = shade(main, -0.35);
      ctx.fill();
      ctx.fillStyle = acc;
      star(ctx, 31, 30, 5);
      ctx.beginPath();
      ctx.roundRect(42, 26, 8, 8, 2);
      fillOut(ctx, acc, 26, 34, line);
      break;
    }
  }
  ctx.restore();
}
