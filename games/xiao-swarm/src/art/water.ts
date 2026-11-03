import type Phaser from 'phaser';
import { canvasTexture } from '@xiao/engine';

/**
 * Eau autour de l'île (PROVISOIRE, dessinée par le code ; à remplacer par de vraies textures qui se raccordent) :
 * fond d'eau, voile de reflets clairs (caustiques) et bande d'écume du rivage. Affichées par `view/ArenaView.ts`.
 * Les deux premières sont carrées et se raccordent dans les deux sens, l'écume se raccorde en largeur.
 */
export const WATER_TILE = 256;
export const FOAM_W = 256;
export const FOAM_H = 48;

/** Générateur seedé : mêmes textures à chaque lancement (pas de `Math.random`). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Dessine `draw` aux 9 places décalées d'une période : ce qui dépasse d'un bord réapparaît de l'autre, la texture se raccorde. */
function wrapped(w: number, h: number, draw: (dx: number, dy: number) => void): void {
  for (const dy of [-h, 0, h]) for (const dx of [-w, 0, w]) draw(dx, dy);
}

export function makeWaterTextures(scene: Phaser.Scene): void {
  const S = WATER_TILE;
  // Fond d'eau : bleu turquoise, nappes plus sombres et petites vaguelettes claires en arc.
  canvasTexture(scene, 'water_tile', S, S, (ctx) => {
    const rnd = seeded(0x51a7e2);
    ctx.fillStyle = '#2b86ad';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 30 + rnd() * 60;
      const dark = rnd() < 0.6;
      wrapped(S, S, (dx, dy) => {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, dark ? 'rgba(20,90,130,0.45)' : 'rgba(80,175,200,0.35)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      });
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const len = 10 + rnd() * 18;
      ctx.strokeStyle = `rgba(210,245,255,${0.12 + rnd() * 0.12})`;
      ctx.lineWidth = 2 + rnd() * 1.5;
      wrapped(S, S, (dx, dy) => {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy + len, len, Math.PI * 1.25, Math.PI * 1.75); // vaguelette « ‿ » retournée
        ctx.stroke();
      });
    }
  });
  // Reflets clairs (affichés en additif, faible opacité) : réseau de lignes courbes floues, comme la lumière au fond d'une eau peu profonde.
  canvasTexture(scene, 'water_caustic', S, S, (ctx) => {
    const rnd = seeded(0xc0a571c);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 3;
    for (let i = 0; i < 26; i++) {
      let x = rnd() * S;
      let y = rnd() * S;
      let a = rnd() * Math.PI * 2;
      const pts: [number, number][] = [[x, y]];
      for (let k = 0; k < 4; k++) {
        a += (rnd() - 0.5) * 1.6;
        x += Math.cos(a) * (12 + rnd() * 14);
        y += Math.sin(a) * (12 + rnd() * 14);
        pts.push([x, y]);
      }
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + rnd() * 0.35})`;
      ctx.lineWidth = 1.5 + rnd() * 2;
      wrapped(S, S, (dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy);
        for (let k = 1; k < pts.length - 1; k++) {
          const mx = (pts[k][0] + pts[k + 1][0]) / 2;
          const my = (pts[k][1] + pts[k + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[k][0] + dx, pts[k][1] + dy, mx + dx, my + dy);
        }
        ctx.stroke();
      });
    }
  });
  // Écume du rivage : blanche et dense en BAS (posée contre la côte), qui se dissout vers le haut (le large), bord festonné de bulles.
  canvasTexture(scene, 'water_foam', FOAM_W, FOAM_H, (ctx) => {
    const rnd = seeded(0xf0a3);
    const g = ctx.createLinearGradient(0, 0, 0, FOAM_H);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(235,250,255,0.35)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FOAM_W, FOAM_H);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * FOAM_W;
      const y = FOAM_H * (0.25 + rnd() * 0.6);
      const r = 1.5 + rnd() * 4.5;
      ctx.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.5})`;
      for (const dx of [-FOAM_W, 0, FOAM_W]) {
        ctx.beginPath();
        ctx.arc(x + dx, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}
