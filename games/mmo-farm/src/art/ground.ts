import { blob, daisy, ellipse, line, pebble, prng, tuft, type Ctx } from './draw';

/**
 * Sol peint (PROVISOIRE) : tout le terrain est peint une fois au chargement dans quelques grandes textures (morceaux
 * de 2048 px au plus), plaquées sur le sol 3D. Herbe texturée, assombrie en forêt, plaques d'herbe, chemin et place de terre aux bords
 * herbus, étang, champ labouré, touffes, fleurs, cailloux, feuilles mortes.
 */

export interface GroundPlan {
  width: number;
  height: number;
  /** > 0 en forêt, < 0 en prairie. */
  forestness(x: number, y: number): number;
  /** Points du chemin, espacés régulièrement. */
  path: readonly { x: number; y: number }[];
  pathDistance(x: number, y: number): number;
  /** Place du village (ellipse de terre battue, pavée au centre). */
  plaza: { x: number; y: number; rx: number; ry: number };
  lake: { x: number; y: number; rx: number; ry: number };
  field: { x: number; y: number; w: number; h: number };
}

const CHUNK = 2048;
export const PATH_RADIUS = 30;

const GRASS = { base: '#55b65a', dark: '#3f9e55', mid: '#4aaa56', light: '#6cc862', pale: '#8ad870' };

/** Motif d'herbe qui se répète (aligné sur le monde). */
function grassPattern(ctx: Ctx): CanvasPattern {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const p = c.getContext('2d')!;
  p.fillStyle = GRASS.base;
  p.fillRect(0, 0, S, S);
  const rnd = prng(42);
  const colors = [GRASS.dark, GRASS.mid, GRASS.light, GRASS.mid, GRASS.pale];
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const h = 3 + rnd() * 4;
    const lean = (rnd() - 0.5) * 3;
    const color = colors[Math.floor(rnd() * colors.length)];
    // le brin est dessiné aussi de l'autre côté du bord : le motif se raccorde
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      p.beginPath();
      p.moveTo(x + dx - 0.8, y + dy);
      p.lineTo(x + dx + lean, y + dy - h);
      p.lineTo(x + dx + 0.8, y + dy);
      p.fillStyle = color;
      p.fill();
    }
  }
  return ctx.createPattern(c, 'repeat')!;
}

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Tache douce (dégradé radial vers transparent). */
function softSpot(ctx: Ctx, x: number, y: number, r: number, rgb: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Élément de décor peint au sol : centre et rayon (pour savoir quel morceau le dessine). */
interface Mark {
  x: number;
  y: number;
  r: number;
  draw(ctx: Ctx): void;
}

function inEllipse(x: number, y: number, e: { x: number; y: number; rx: number; ry: number }, pad = 0): boolean {
  const dx = (x - e.x) / (e.rx + pad);
  const dy = (y - e.y) / (e.ry + pad);
  return dx * dx + dy * dy <= 1;
}

function inRect(x: number, y: number, f: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  return x > f.x - pad && x < f.x + f.w + pad && y > f.y - pad && y < f.y + f.h + pad;
}

/** Couches peintes dans l'ordre, chacune une liste de marques. */
function buildMarks(plan: GroundPlan): Mark[][] {
  const rnd = prng(2024);
  const W = plan.width;
  const H = plan.height;
  const free = (x: number, y: number, pad: number): boolean =>
    plan.pathDistance(x, y) > PATH_RADIUS + pad && !inEllipse(x, y, plan.plaza, pad) && !inEllipse(x, y, plan.lake, pad + 14) && !inRect(x, y, plan.field, pad);

  // 1. variations de ton et assombrissement de la forêt
  const tones: Mark[] = [];
  for (let y = 0; y <= H; y += 110) {
    for (let x = 0; x <= W; x += 110) {
      const n = noise(x / 420, y / 420, 9);
      const f = plan.forestness(x, y);
      const k = Math.min(1, Math.max(0, (f + 80) / 260));
      tones.push({
        x,
        y,
        r: 170,
        draw: (ctx) => {
          if (n > 0.58) softSpot(ctx, x, y, 170, '60,120,40', (n - 0.58) * 0.7);
          else if (n < 0.4) softSpot(ctx, x, y, 170, '190,230,110', (0.4 - n) * 0.55);
          if (k > 0) softSpot(ctx, x, y, 160, '30,70,30', 0.3 * k);
        },
      });
    }
  }

  // 2. plaques d'herbe plus sombre / plus claire, bordées de brins
  const patches: Mark[] = [];
  for (let i = 0; i < 420; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    if (!free(x, y, 30)) continue;
    const forest = plan.forestness(x, y) > 0;
    const dark = rnd() < (forest ? 0.85 : 0.6);
    const color = dark ? (forest ? '#2f8048' : '#3f9e55') : '#7fd068';
    const rx = 30 + rnd() * 50;
    const ry = rx * (0.45 + rnd() * 0.2);
    const seed = Math.floor(rnd() * 1e6);
    patches.push({
      x,
      y,
      r: rx + 10,
      draw: (ctx) => {
        const r2 = prng(seed);
        ctx.globalAlpha = 0.75;
        for (let k = 0; k < 6; k++) ellipse(ctx, x + (r2() - 0.5) * rx, y + (r2() - 0.5) * ry * 0.8, rx * (0.4 + r2() * 0.35), ry * (0.5 + r2() * 0.4), color);
        ctx.globalAlpha = 1;
        for (let k = 0; k < rx * 0.7; k++) {
          const a = r2() * Math.PI * 2;
          const bx = x + Math.cos(a) * rx * (0.6 + r2() * 0.35);
          const by = y + Math.sin(a) * ry * (0.6 + r2() * 0.35);
          ctx.beginPath();
          ctx.moveTo(bx - 1, by + 2);
          ctx.lineTo(bx + (r2() - 0.5) * 3, by - 4 - r2() * 3);
          ctx.lineTo(bx + 1, by + 2);
          ctx.fillStyle = color;
          ctx.fill();
        }
      },
    });
  }

  // 3. champ labouré
  const field: Mark[] = [];
  {
    const f = plan.field;
    field.push({
      x: f.x + f.w / 2,
      y: f.y + f.h / 2,
      r: Math.max(f.w, f.h),
      draw: (ctx) => {
        ctx.beginPath();
        ctx.roundRect(f.x - 6, f.y - 6, f.w + 12, f.h + 12, 14);
        ctx.fillStyle = 'rgba(80,50,20,0.35)';
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(f.x, f.y, f.w, f.h, 10);
        ctx.fillStyle = '#8a5a30';
        ctx.fill();
        for (let y = f.y + 8; y < f.y + f.h - 4; y += 14) {
          ctx.fillStyle = '#a5703e';
          ctx.fillRect(f.x + 6, y, f.w - 12, 5);
          ctx.fillStyle = '#6e4422';
          ctx.fillRect(f.x + 6, y + 5, f.w - 12, 2);
        }
      },
    });
  }

  // 4. chemin et place du village
  const dirt: Mark[] = [];
  const plz = plan.plaza;
  const dirtLayers: [number, string][] = [
    [PATH_RADIUS + 5, 'rgba(110,80,40,0.35)'],
    [PATH_RADIUS, '#c99a5e'],
    [PATH_RADIUS - 5, '#d6aa6c'],
  ];
  for (const [r, color] of dirtLayers) {
    for (const p of plan.path) dirt.push({ x: p.x, y: p.y, r, draw: (ctx) => blob(ctx, p.x, p.y, r, color) });
    const d = r - PATH_RADIUS;
    dirt.push({ x: plz.x, y: plz.y, r: plz.rx + d, draw: (ctx) => ellipse(ctx, plz.x, plz.y, plz.rx + d, plz.ry + d, color) });
  }
  // nuances du sol de terre
  const dirtDetail: Mark[] = [];
  const dirtSpot = (x: number, y: number): void => {
    const seed = Math.floor(rnd() * 1e6);
    dirtDetail.push({
      x,
      y,
      r: 14,
      draw: (ctx) => {
        const r2 = prng(seed);
        const v = r2();
        if (v < 0.4) ellipse(ctx, x, y, 6 + r2() * 8, 3 + r2() * 3, '#e2bb80');
        else if (v < 0.75) ellipse(ctx, x, y, 5 + r2() * 8, 2.5 + r2() * 3, '#b8874d');
        else pebble(ctx, x, y, 1.8 + r2() * 2);
      },
    });
  };
  for (let i = 0; i < plan.path.length; i += 2) {
    const p = plan.path[i];
    dirtSpot(p.x + (rnd() - 0.5) * 44, p.y + (rnd() - 0.5) * 40);
  }
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    dirtSpot(plz.x + Math.cos(a) * plz.rx * 0.9 * d, plz.y + Math.sin(a) * plz.ry * 0.9 * d);
  }
  // pavés au centre de la place
  dirtDetail.push({
    x: plz.x,
    y: plz.y,
    r: plz.rx,
    draw: (ctx) => {
      const r2 = prng(77);
      const rx = plz.rx * 0.55;
      const ry = plz.ry * 0.55;
      for (let y = -ry; y < ry; y += 11) {
        for (let x = -rx + ((y / 11) % 2 ? 7 : 0); x < rx; x += 15) {
          const k = (x / rx) ** 2 + (y / ry) ** 2;
          if (k > 1 || r2() < k * 0.5) continue;
          ctx.beginPath();
          ctx.roundRect(plz.x + x, plz.y + y, 13, 9, 3);
          ctx.fillStyle = 'rgba(70,60,45,0.35)';
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(plz.x + x, plz.y + y - 1, 13, 8.5, 3);
          ctx.fillStyle = r2() < 0.5 ? '#c4bba4' : '#b2a990';
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fillRect(plz.x + x + 2, plz.y + y, 7, 1.5);
        }
      }
    },
  });
  // bords herbus qui débordent sur la terre
  const edges: Mark[] = [];
  const edgeTuft = (x: number, y: number): void => {
    if (plan.pathDistance(x, y) < PATH_RADIUS - 10 || inEllipse(x, y, plz, -14)) return;
    const seed = Math.floor(rnd() * 1e6);
    const size = 8 + rnd() * 9;
    edges.push({ x, y, r: size, draw: (ctx) => tuft(ctx, x, y, size, prng(seed), '#4e8f2e', '#67a83a', '#86c654') });
  };
  for (let i = 1; i < plan.path.length - 1; i++) {
    const a = plan.path[i - 1];
    const b = plan.path[i + 1];
    const p = plan.path[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    for (const side of [-1, 1]) {
      if (rnd() < 0.45) continue;
      const d = PATH_RADIUS - 3 + rnd() * 6;
      edgeTuft(p.x + nx * d * side, p.y + ny * d * side + 4);
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    edgeTuft(plz.x + Math.cos(a) * (plz.rx - 2), plz.y + Math.sin(a) * (plz.ry - 2) + 4);
  }

  // 5. étang
  const lake = plan.lake;
  const water: Mark[] = [
    {
      x: lake.x,
      y: lake.y,
      r: lake.rx + 30,
      draw: (ctx) => {
        const { x, y, rx, ry } = lake;
        ellipse(ctx, x, y + 6, rx + 22, ry + 20, 'rgba(50,90,30,0.35)');
        ellipse(ctx, x, y, rx + 16, ry + 14, '#d9c08a');
        ellipse(ctx, x, y + 3, rx + 6, ry + 5, '#b89a62');
        const g = ctx.createRadialGradient(x - rx * 0.2, y - ry * 0.3, 0, x, y, rx);
        g.addColorStop(0, '#2f7fc4');
        g.addColorStop(0.7, '#3f97d6');
        g.addColorStop(1, '#6cc0ee');
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // écume au bord, reflets
        ctx.beginPath();
        ctx.ellipse(x, y, rx - 3, ry - 3, 0, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.stroke();
        const r2 = prng(5);
        for (let i = 0; i < 22; i++) {
          const a = r2() * Math.PI * 2;
          const d = Math.sqrt(r2()) * 0.75;
          const px = x + Math.cos(a) * rx * d;
          const py = y + Math.sin(a) * ry * d;
          ctx.beginPath();
          ctx.ellipse(px, py, 8 + r2() * 14, 2, 0, Math.PI * 1.1, Math.PI * 1.9);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = 'rgba(220,245,255,0.55)';
          ctx.stroke();
        }
        // nénuphars
        for (const [dx, dy, r] of [[-0.45, 0.25, 9], [-0.3, 0.4, 7], [0.4, -0.2, 8], [0.55, 0.1, 6]] as const) {
          const px = x + dx * rx;
          const py = y + dy * ry;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.arc(px, py, r, 0.3, Math.PI * 2 - 0.1);
          ctx.closePath();
          ctx.fillStyle = '#4f9a3a';
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#2f6a26';
          ctx.stroke();
        }
        blob(ctx, x - 0.3 * rx + 2, y + 0.4 * ry - 2, 2.6, '#ff9ac0');
        // cailloux de la rive
        for (let i = 0; i < 28; i++) {
          const a = r2() * Math.PI * 2;
          pebble(ctx, x + Math.cos(a) * (rx + 10 + r2() * 6), y + Math.sin(a) * (ry + 9 + r2() * 5), 2.5 + r2() * 3);
        }
      },
    },
  ];
  // roseaux autour de l'étang
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const x = lake.x + Math.cos(a) * (lake.rx + 14);
    const y = lake.y + Math.sin(a) * (lake.ry + 12);
    const seed = Math.floor(rnd() * 1e6);
    water.push({
      x,
      y,
      r: 20,
      draw: (ctx) => {
        const r2 = prng(seed);
        tuft(ctx, x, y, 14, r2, '#3f7d2a', '#5c9e37', '#86c454');
        if (r2() < 0.6) {
          line(ctx, [[x + 2, y], [x + 3, y - 20]], '#4c7a2a', 1.3);
          ellipse(ctx, x + 3, y - 22, 1.8, 4.5, '#7a4a26');
        }
      },
    });
  }

  // 6. touffes, fleurs, cailloux, feuilles mortes
  const small: Mark[] = [];
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    if (!free(x, y, 6)) continue;
    const forest = plan.forestness(x, y) > 0;
    const seed = Math.floor(rnd() * 1e6);
    const v = rnd();
    if (v < 0.55) {
      const size = 7 + rnd() * 9;
      small.push({
        x,
        y,
        r: size,
        draw: (ctx) =>
          forest ? tuft(ctx, x, y, size, prng(seed), '#2f6a26', '#467f2e', '#64a33f') : tuft(ctx, x, y, size, prng(seed), '#4e8f2e', '#67a83a', '#90cf58'),
      });
    } else if (v < 0.8 && !forest) {
      const colors = [['#ffffff', '#ffcf3a'], ['#ffe14a', '#ff9a2a'], ['#ffb0d0', '#ffffff'], ['#b8a8ff', '#ffe14a']] as const;
      const [petal, heart] = colors[Math.floor(rnd() * colors.length)];
      small.push({
        x,
        y,
        r: 14,
        draw: (ctx) => {
          const r2 = prng(seed);
          const n = 1 + Math.floor(r2() * 3);
          for (let k = 0; k < n; k++) {
            const fx = x + (r2() - 0.5) * 16;
            const fy = y + (r2() - 0.5) * 10;
            line(ctx, [[fx, fy + 4], [fx, fy]], '#4e8f2e', 1);
            daisy(ctx, fx, fy, 2.4 + r2() * 0.8, petal, heart);
          }
        },
      });
    } else if (v < 0.9) {
      small.push({
        x,
        y,
        r: 10,
        draw: (ctx) => {
          const r2 = prng(seed);
          for (let k = 0; k < 1 + Math.floor(r2() * 3); k++) pebble(ctx, x + (r2() - 0.5) * 12, y + (r2() - 0.5) * 6, 1.8 + r2() * 2.4);
        },
      });
    } else if (forest) {
      small.push({
        x,
        y,
        r: 18,
        draw: (ctx) => {
          const r2 = prng(seed);
          for (let k = 0; k < 5; k++) {
            ellipse(ctx, x + (r2() - 0.5) * 26, y + (r2() - 0.5) * 12, 3.2, 1.8, ['#c98a35', '#a8602a', '#e0b048'][k % 3], r2() * Math.PI);
          }
        },
      });
    }
  }
  return [tones, patches, field, dirt, dirtDetail, edges, water, small];
}

export interface GroundChunk {
  x: number;
  y: number;
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
}

/** Peint le sol en morceaux (coordonnées du monde, 1 px = 1 unité). */
export function paintGround(plan: GroundPlan): GroundChunk[] {
  const layers = buildMarks(plan);
  const chunks: GroundChunk[] = [];
  for (let oy = 0; oy < plan.height; oy += CHUNK) {
    for (let ox = 0; ox < plan.width; ox += CHUNK) {
      const w = Math.min(CHUNK, plan.width - ox);
      const h = Math.min(CHUNK, plan.height - oy);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = grassPattern(ctx);
      ctx.fillRect(ox, oy, w, h);
      for (const layer of layers) {
        for (const m of layer) {
          if (m.x + m.r < ox || m.x - m.r > ox + w || m.y + m.r < oy || m.y - m.r > oy + h) continue;
          m.draw(ctx);
        }
      }
      chunks.push({ x: ox, y: oy, w, h, canvas });
    }
  }
  return chunks;
}
