import { ballGrad, blob, circle, ellipse, line, makeCanvas, paint, star, vgrad, type Ctx } from './draw';

/**
 * Mage chibi en 2D (PROVISOIRE) : ne sert plus qu'au portrait de l'interface (le jeu affiche le modèle 3D).
 */

/** Mage : taille logique, point au sol et bout du bâton (départ des tirs), en px dans l'image. */
export const MAGE = { w: 60, h: 80, baseY: 75, centerX: 28, staffTip: { x: 51, y: 15 } } as const;

// ---------------------------------------------------------------- mage

const SKIN = '#ffdcbf';
const SKIN_SHADE = '#f0b994';
const SKIN_LINE = '#b5734f';
const HAIR = '#7a4426';
const HAIR_LIGHT = '#a8673a';
const HAIR_LINE = '#3e1f0e';
const ROBE = '#6a46c8';
const ROBE_DARK = '#4a2e98';
const ROBE_LIGHT = '#8a6ae0';
const ROBE_LINE = '#271660';
const GOLD = '#ffcf3a';
const GOLD_LINE = '#9a6a12';

/** Œil anime : iris en dégradé, reflets. */
function animeEye(ctx: Ctx, x: number, y: number, h: number, iris: [string, string]): void {
  ctx.beginPath();
  ctx.ellipse(x, y, h * 0.42, h * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + h * 0.04, y + h * 0.05, h * 0.36, h * 0.48, 0, 0, Math.PI * 2);
  ctx.fillStyle = vgrad(ctx, y - h * 0.4, y + h * 0.5, iris[0], iris[1]);
  ctx.fill();
  ellipse(ctx, x + h * 0.05, y + h * 0.08, h * 0.16, h * 0.24, '#14102a');
  ellipse(ctx, x - h * 0.1, y - h * 0.18, h * 0.13, h * 0.16, '#ffffff');
  blob(ctx, x + h * 0.15, y + h * 0.25, h * 0.06, '#ffffff');
  // paupière
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.08, h * 0.46, h * 0.52, 0, Math.PI * 1.1, Math.PI * 1.9);
  ctx.lineWidth = h * 0.16;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2a1408';
  ctx.stroke();
}

export function drawMage(ctx: Ctx): void {
  const cx = MAGE.centerX;
  // cape rouge qui flotte derrière
  ctx.beginPath();
  ctx.moveTo(cx - 6, 44);
  ctx.bezierCurveTo(cx - 16, 50, cx - 22, 60, cx - 24, 70);
  ctx.quadraticCurveTo(cx - 18, 72, cx - 15, 68);
  ctx.quadraticCurveTo(cx - 12, 74, cx - 6, 71);
  ctx.lineTo(cx + 2, 48);
  ctx.closePath();
  paint(ctx, vgrad(ctx, 44, 72, '#e8474a', '#a82432'), '#5e1018', 1.5);
  // jambes et bottes
  for (const [x, dx] of [[cx - 5, -1], [cx + 5, 1]] as const) {
    ctx.beginPath();
    ctx.roundRect(x - 3, 64, 6, 7, 2);
    paint(ctx, '#3a2a5a', ROBE_LINE, 1.2);
    ctx.beginPath();
    ctx.ellipse(x + dx, 72, 5, 3.2, 0, 0, Math.PI * 2);
    paint(ctx, vgrad(ctx, 69, 75, '#8a5a32', '#5e3a1e'), '#2a1808', 1.2);
  }
  // robe en cloche
  ctx.beginPath();
  ctx.moveTo(cx - 8, 46);
  ctx.lineTo(cx + 8, 46);
  ctx.bezierCurveTo(cx + 11, 54, cx + 14, 62, cx + 15, 67);
  ctx.quadraticCurveTo(cx, 70, cx - 15, 67);
  ctx.bezierCurveTo(cx - 14, 62, cx - 11, 54, cx - 8, 46);
  paint(ctx, vgrad(ctx, 46, 68, ROBE_LIGHT, ROBE), ROBE_LINE, 1.6);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ROBE_DARK;
  ctx.beginPath();
  ctx.moveTo(cx + 3, 46);
  ctx.bezierCurveTo(cx + 8, 55, cx + 10, 62, cx + 16, 70);
  ctx.lineTo(cx + 20, 46);
  ctx.fill();
  // ourlet doré
  ctx.beginPath();
  ctx.moveTo(cx - 16, 64.5);
  ctx.quadraticCurveTo(cx, 68, cx + 16, 64.5);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  // pan central
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(cx - 2, 47, 4, 22);
  ctx.restore();
  // ceinture et boucle
  ctx.beginPath();
  ctx.roundRect(cx - 9.5, 52, 19, 3.5, 1.5);
  paint(ctx, '#7a4a26', '#3b2312', 1);
  ctx.beginPath();
  ctx.roundRect(cx - 2.5, 51.2, 5, 5, 1);
  paint(ctx, GOLD, GOLD_LINE, 1);
  // col blanc
  ctx.beginPath();
  ctx.moveTo(cx - 8, 45);
  ctx.quadraticCurveTo(cx, 51, cx + 8, 45);
  ctx.quadraticCurveTo(cx, 47, cx - 8, 45);
  paint(ctx, '#ffffff', '#8a8aa8', 1);
  // bâton
  line(ctx, [[cx + 18, 72], [MAGE.staffTip.x, MAGE.staffTip.y + 6]], '#3b2312', 4.6);
  line(ctx, [[cx + 18, 72], [MAGE.staffTip.x, MAGE.staffTip.y + 6]], '#a8703a', 2.4);
  // tête du bâton : croissant doré + cristal bleu
  const tx = MAGE.staffTip.x;
  const ty = MAGE.staffTip.y;
  const glow = ctx.createRadialGradient(tx, ty, 0, tx, ty, 12);
  glow.addColorStop(0, 'rgba(140,220,255,0.85)');
  glow.addColorStop(1, 'rgba(140,220,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(tx - 12, ty - 12, 24, 24);
  ctx.beginPath();
  ctx.arc(tx, ty + 1, 6.5, Math.PI * 0.15, Math.PI * 0.85);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tx, ty - 6);
  ctx.lineTo(tx + 3.6, ty);
  ctx.lineTo(tx, ty + 5);
  ctx.lineTo(tx - 3.6, ty);
  ctx.closePath();
  paint(ctx, vgrad(ctx, ty - 6, ty + 5, '#e6fbff', '#3aa8ff'), '#1a4a9a', 1.2);
  blob(ctx, tx - 1, ty - 2, 1, '#ffffff');
  // bras et main sur le bâton
  ctx.beginPath();
  ctx.moveTo(cx + 3, 48);
  ctx.quadraticCurveTo(cx + 12, 50, cx + 16, 55);
  ctx.lineTo(cx + 13, 59);
  ctx.quadraticCurveTo(cx + 8, 55, cx + 1, 54);
  ctx.closePath();
  paint(ctx, ROBE_LIGHT, ROBE_LINE, 1.3);
  circle(ctx, cx + 16, 57.5, 3.3);
  paint(ctx, SKIN, SKIN_LINE, 1);

  // ---- tête (grosse, chibi)
  const hx = cx + 1;
  const hy = 32;
  // cheveux arrière
  ctx.beginPath();
  ctx.ellipse(hx - 2, hy + 2, 15.5, 15, 0, 0, Math.PI * 2);
  paint(ctx, HAIR, HAIR_LINE, 1.5);
  ctx.beginPath();
  ctx.moveTo(hx - 15, hy);
  ctx.quadraticCurveTo(hx - 19, hy + 12, hx - 12, hy + 16);
  ctx.lineTo(hx - 8, hy + 6);
  ctx.closePath();
  paint(ctx, HAIR, HAIR_LINE, 1.3);
  // visage
  ctx.beginPath();
  ctx.ellipse(hx + 1, hy + 3, 13, 12.5, 0, 0, Math.PI * 2);
  paint(ctx, ballGrad(ctx, hx + 1, hy + 3, 13, '#fff0e2', SKIN, SKIN_SHADE), SKIN_LINE, 1.3);
  // oreille
  ctx.beginPath();
  ctx.ellipse(hx - 9, hy + 5, 2.6, 3.4, 0, 0, Math.PI * 2);
  paint(ctx, SKIN_SHADE, SKIN_LINE, 1);
  // yeux (3/4 vers la droite)
  animeEye(ctx, hx + 9, hy + 5, 8.5, ['#4aa8ff', '#1a4ab0']);
  animeEye(ctx, hx + 0.5, hy + 5, 7.5, ['#4aa8ff', '#1a4ab0']);
  ellipse(ctx, hx - 1, hy + 11, 2.6, 1.4, 'rgba(255,120,120,0.45)');
  ellipse(ctx, hx + 11, hy + 11, 2.2, 1.3, 'rgba(255,120,120,0.45)');
  // bouche
  ctx.beginPath();
  ctx.arc(hx + 6, hy + 11.5, 1.4, 0.2, Math.PI - 0.2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#8a3a2a';
  ctx.stroke();
  // frange
  ctx.beginPath();
  ctx.moveTo(hx - 12, hy + 2);
  ctx.quadraticCurveTo(hx - 10, hy - 10, hx + 2, hy - 9);
  ctx.quadraticCurveTo(hx + 13, hy - 9, hx + 15, hy + 2);
  ctx.lineTo(hx + 12, hy - 1);
  ctx.lineTo(hx + 10, hy + 3);
  ctx.lineTo(hx + 6, hy - 2);
  ctx.lineTo(hx + 3, hy + 2);
  ctx.lineTo(hx - 1, hy - 2);
  ctx.lineTo(hx - 5, hy + 3);
  ctx.lineTo(hx - 7, hy - 1);
  ctx.closePath();
  paint(ctx, vgrad(ctx, hy - 10, hy + 3, HAIR_LIGHT, HAIR), HAIR_LINE, 1.2);
  line(ctx, [[hx - 6, hy - 6], [hx - 1, hy - 7]], 'rgba(255,220,180,0.5)', 1.3);

  // ---- chapeau de mage : bord large, pointe recourbée vers l'arrière, bandeau doré, étoile
  ctx.beginPath();
  ctx.ellipse(hx + 1, hy - 7, 21, 5.5, -0.08, 0, Math.PI * 2);
  paint(ctx, vgrad(ctx, hy - 12, hy - 2, ROBE_LIGHT, ROBE_DARK), ROBE_LINE, 1.6);
  ctx.beginPath();
  ctx.moveTo(hx - 11, hy - 8);
  ctx.bezierCurveTo(hx - 9, hy - 22, hx - 6, hy - 28, hx - 16, hy - 31);
  ctx.bezierCurveTo(hx - 2, hy - 34, hx + 8, hy - 24, hx + 13, hy - 9);
  ctx.closePath();
  paint(ctx, vgrad(ctx, hy - 32, hy - 8, ROBE_LIGHT, ROBE), ROBE_LINE, 1.6);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ROBE_DARK;
  ctx.beginPath();
  ctx.moveTo(hx + 3, hy - 30);
  ctx.bezierCurveTo(hx + 8, hy - 22, hx + 12, hy - 14, hx + 16, hy - 8);
  ctx.lineTo(hx + 20, hy - 30);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.fillRect(hx - 14, hy - 14, 30, 3.6);
  ctx.restore();
  star(ctx, hx + 2, hy - 20, 3.6);
  paint(ctx, GOLD, GOLD_LINE, 0.8);
}

/** Portrait du cadre joueur : la tête du mage 2D dans un disque (112 × 112). */
export function portraitCanvas(): HTMLCanvasElement {
  return makeCanvas(112, 112, (ctx) => {
    ctx.scale(2, 2);
    ctx.save();
    circle(ctx, 28, 28, 27);
    ctx.clip();
    ctx.fillStyle = vgrad(ctx, 0, 56, '#8fd0ff', '#3a7fd8');
    ctx.fillRect(0, 0, 56, 56);
    ctx.translate(-9, -12);
    ctx.scale(1.25, 1.25);
    drawMage(ctx);
    ctx.restore();
  });
}
