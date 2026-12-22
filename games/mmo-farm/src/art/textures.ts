import { blob, makeCanvas, paint, star, type Ctx } from './draw';
import { CLASS_IDS, type ClassId } from '../data/classes';
import { modelPortrait } from '../render/portrait';

/**
 * Images 2D dessinées par le code (PROVISOIRES : liste dans README.md § Assets provisoires) : icônes de la barre
 * d'action et portrait (pour l'interface HTML), point lumineux des particules 3D.
 */

/** Icônes des sorts (data URL), par clé `icon_*`. */
export const ICONS: Record<string, string> = {};
/** Portrait de chaque classe (rendu de son modèle 3D). */
export const PORTRAITS = {} as Record<ClassId, string>;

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
  // vortex arcanique (le sort garde l'id `frost`) : trois bras de spirale blancs sur fond violet
  icon('icon_frost', ['#c79bff', '#4a1fa8'], (ctx) => {
    ctx.lineCap = 'round';
    for (const [w, c] of [[7, '#2a0a52'], [3.5, '#ffffff']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * Math.PI * 2;
        ctx.beginPath();
        for (let k = 0; k <= 20; k++) {
          const u = k / 20;
          const r = 3 + u * 14;
          const a = a0 + u * 3;
          ctx.lineTo(24 + Math.cos(a) * r, 25 + Math.sin(a) * r);
        }
        ctx.stroke();
      }
    }
    blob(ctx, 24, 25, 3.5, '#f3dcff');
  });
  // ---- Blade
  /** Lame stylisée (le long de +y depuis l'origine, poignée en bas). */
  const blade = (ctx: Ctx, len: number): void => {
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(-3, -len + 6);
    ctx.lineTo(0, -len);
    ctx.lineTo(3.4, -len + 7);
    ctx.lineTo(3.4, 0);
    ctx.closePath();
    paint(ctx, '#ffffff', '#1a1030', 2.5);
    ctx.fillStyle = '#9fe0ff';
    ctx.fillRect(1, -len + 8, 1.6, len - 10);
    ctx.beginPath();
    ctx.roundRect(-6.5, 0, 13, 3.5, 1.5);
    paint(ctx, '#ffd34f', '#1a1030', 2);
    ctx.beginPath();
    ctx.roundRect(-2.2, 3.5, 4.4, 9, 1.5);
    paint(ctx, '#c8262e', '#1a1030', 2);
  };
  icon('icon_slash', ['#ff7a6a', '#b0242e'], (ctx) => {
    for (const a of [-0.65, 0.65]) {
      ctx.save();
      ctx.translate(24 - Math.sin(a) * 9, 37);
      ctx.rotate(a);
      blade(ctx, 28);
      ctx.restore();
    }
  });
  icon('icon_dash', ['#6a7cff', '#2a1a8a'], (ctx) => {
    // traits de vitesse, silhouette qui file, lame
    ctx.lineCap = 'round';
    for (const [y, x0, w] of [[14, 6, 14], [22, 4, 18], [30, 7, 12]] as const) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + w, y);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(30, 40);
    ctx.rotate(0.9);
    blade(ctx, 26);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(26, 10);
    ctx.lineTo(42, 18);
    ctx.lineTo(28, 25);
    ctx.closePath();
    paint(ctx, '#ffd34f', '#1a1030', 2.5);
  });
  icon('icon_whirl', ['#58e0c8', '#16708a'], (ctx) => {
    // spirale de vent et deux lames en croix au centre
    ctx.lineCap = 'round';
    for (const [w, c] of [[7, '#0c3a4a'], [3.5, '#ffffff']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = i * 0.32;
        const rr = 4 + i * 0.45;
        const px = 24 + Math.cos(a) * rr;
        const py = 25 + Math.sin(a) * rr * 0.8;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    blob(ctx, 24, 25, 3.5, '#d8fff4');
  });
  icon('icon_potion', ['#ff8a8a', '#7a1430'], (ctx) => {
    // fiole ronde de liquide rouge, goulot, bouchon de liège, reflet
    ctx.beginPath();
    ctx.arc(24, 30, 13, 0, Math.PI * 2);
    paint(ctx, '#e8f4ff', '#1a0a18', 2.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(24, 30, 11.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#e0203a';
    ctx.fillRect(10, 27, 28, 20);
    ctx.fillStyle = '#ff5a6a';
    ctx.beginPath();
    ctx.ellipse(24, 27, 11.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(19.5, 10, 9, 9, 2);
    paint(ctx, '#e8f4ff', '#1a0a18', 2.5);
    ctx.beginPath();
    ctx.roundRect(18.5, 5, 11, 7, 3);
    paint(ctx, '#c98a45', '#1a0a18', 2.5);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.ellipse(18.5, 25, 2.6, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y] of [[29, 33], [25, 38]] as const) blob(ctx, x, y, 1.6, '#ffb0b8');
  });
  icon('icon_barrier', ['#9a5cff', '#2a0c60'], (ctx) => {
    // dôme violet translucide posé sur son anneau, reflet et éclats d'impact
    ctx.beginPath();
    ctx.arc(24, 31, 17, Math.PI, 0);
    ctx.closePath();
    paint(ctx, 'rgba(215,180,255,.55)', '#ffffff', 2.5);
    ctx.beginPath();
    ctx.ellipse(24, 31, 17, 4.5, 0, 0, Math.PI * 2);
    paint(ctx, 'rgba(120,60,220,.8)', '#ffffff', 2);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(24, 31, 11.5, Math.PI * 1.15, Math.PI * 1.45);
    ctx.stroke();
    for (const [x, y] of [[7, 13], [41, 13], [24, 7]] as const) blob(ctx, x, y, 2, '#ffe9ff');
  });
  icon('icon_root', ['#7a4bd8', '#1c0a48'], (ctx) => {
    // deux anneaux de chaîne violets qui enserrent une petite silhouette
    blob(ctx, 24, 24, 7, '#ffd9f2');
    ctx.lineWidth = 4;
    for (const [ry, col] of [[19, '#e9c8ff'], [29, '#c77dff']] as const) {
      ctx.strokeStyle = '#1c0a48';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(24, ry, 16, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(24, ry, 16, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  icon('icon_laser', ['#4fd2ff', '#1a3fb0'], (ctx) => {
    // rayon en diagonale qui part d'une boule d'énergie, avec un éclat au bout
    ctx.lineCap = 'round';
    for (const [w, col] of [[13, '#0b1d5c'], [9, '#7fe8ff'], [4, '#ffffff']] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(14, 35);
      ctx.lineTo(40, 9);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(13, 36, 8, 0, Math.PI * 2);
    paint(ctx, '#ffffff', '#0b1d5c', 2.5);
    blob(ctx, 13, 36, 4, '#7fe8ff');
    star(ctx, 39, 10, 6, 0.4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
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
  for (const c of CLASS_IDS) PORTRAITS[c] = modelPortrait(c);
}
