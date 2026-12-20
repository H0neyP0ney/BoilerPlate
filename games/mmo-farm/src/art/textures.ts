import { blob, makeCanvas, paint, star, type Ctx } from './draw';
import { portraitCanvas } from './characters';

/**
 * Images 2D dessinées par le code (PROVISOIRES : liste dans README.md § Assets provisoires) : icônes de la barre
 * d'action et portrait (pour l'interface HTML), point lumineux des particules 3D.
 */

/** Icônes des sorts (data URL), par clé `icon_*`. */
export const ICONS: Record<string, string> = {};
export let PORTRAIT = '';

/** Point lumineux blanc (particules, halos). */
export function dotCanvas(): HTMLCanvasElement {
  return makeCanvas(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Icônes 48 × 48 de la barre d'action : carré arrondi coloré, reflet en haut, symbole blanc cerné. */
function makeIcons(): void {
  const icon = (key: string, bg: [string, string], draw: (ctx: Ctx) => void): void => {
    ICONS[key] = makeCanvas(96, 96, (ctx) => {
      ctx.scale(2, 2);
      const g = ctx.createLinearGradient(0, 0, 0, 48);
      g.addColorStop(0, bg[0]);
      g.addColorStop(1, bg[1]);
      ctx.beginPath();
      ctx.roundRect(1, 1, 46, 46, 9);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(5, 4, 38, 14, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
      draw(ctx);
    }).toDataURL();
  };
  icon('icon_attack', ['#3fc8f0', '#1866b8'], (ctx) => {
    ctx.save();
    ctx.translate(24, 24);
    ctx.rotate(-Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-2, -8, 7, -7.5);
    ctx.arc(7, 0, 7.5, -Math.PI / 2, Math.PI / 2);
    ctx.quadraticCurveTo(-2, 8, -16, 0);
    paint(ctx, '#ffffff', '#0d3d78', 2.5);
    blob(ctx, 7, 0, 3.5, '#9ff0ff');
    ctx.restore();
  });
  icon('icon_blink', ['#a774ff', '#4a24a8'], (ctx) => {
    ctx.beginPath();
    ctx.arc(24, 25, 13, 0.3, Math.PI * 1.7);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#2a1060';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(37, 10);
    ctx.lineTo(43, 24);
    ctx.lineTo(29, 21);
    ctx.closePath();
    paint(ctx, '#ffffff', '#2a1060', 2.5);
    star(ctx, 24, 25, 5);
    ctx.fillStyle = '#ffd93a';
    ctx.fill();
  });
  icon('icon_nova', ['#ffb03a', '#d4561e'], (ctx) => {
    star(ctx, 24, 25, 17, 0.5);
    paint(ctx, '#fff3b0', '#8a3410', 2.5);
    blob(ctx, 24, 25, 5, '#ffffff');
  });
  icon('icon_frost', ['#7ad8ff', '#2a78c8'], (ctx) => {
    ctx.lineCap = 'round';
    for (const [w, c] of [[7, '#0f3e78'], [3.5, '#ffffff']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(24 + Math.cos(a) * 15, 25 + Math.sin(a) * 15);
        ctx.lineTo(24 - Math.cos(a) * 15, 25 - Math.sin(a) * 15);
        ctx.stroke();
      }
    }
    blob(ctx, 24, 25, 3.5, '#bff0ff');
  });
  icon('icon_mind', ['#b46cff', '#4a1aa0'], (ctx) => {
    // un œil violet au centre d'ondes psychiques
    ctx.lineWidth = 2.5;
    for (const [r, a] of [[19, 0.45], [14, 0.75]] as const) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.ellipse(24, 25, r, r * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(24, 25, 10, 6.5, 0, 0, Math.PI * 2);
    paint(ctx, '#ffffff', '#2a0c60', 2.5);
    blob(ctx, 24, 25, 4.5, '#8a3dff');
    blob(ctx, 24, 25, 2, '#14052e');
    blob(ctx, 22.5, 23.5, 1.1, '#ffffff');
  });
}

export function makeTextures(): void {
  makeIcons();
  PORTRAIT = portraitCanvas().toDataURL();
}
