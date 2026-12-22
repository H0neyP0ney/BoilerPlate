import { blob, daisy, ellipse, line, pebble, prng, type Ctx } from './draw';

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
  /** Distance au rivage de l'île (> 0 sur l'île, < 0 en mer). */
  shore(x: number, y: number): number;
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

/**
 * Herbe : dégradé de 5 tons (référence de DA : grandes nappes douces, de l'ombre fraîche au jaune-vert ensoleillé),
 * plus foncé en forêt.
 */
const MEADOW = ['#378636', '#479a40', '#5aa746', '#72b646', '#95ca4a'];
const FOREST = ['#2c7232', '#357d37', '#41893b', '#4f943e', '#5f9f42'];

function rgbOf(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
const MEADOW_RGB = MEADOW.map(rgbOf);
const FOREST_RGB = FOREST.map(rgbOf);

function rampAt(ramp: [number, number, number][], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(0.9999, t)) * (ramp.length - 1);
  const i = Math.floor(k);
  const f = k - i;
  const a = ramp[i];
  const b = ramp[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Ton de l'herbe en un point : bruit à grande échelle (nappes) + moyenne échelle, assombri en forêt. */
function grassTone(plan: GroundPlan, x: number, y: number): [number, number, number] {
  const big = noise(x / 900, y / 900, 21) * 0.55 + noise(x / 420, y / 420, 22) * 0.3 + noise(x / 170, y / 170, 23) * 0.15;
  const t = Math.max(0, Math.min(1, (big - 0.3) / 0.4));
  const f = Math.max(0, Math.min(1, (plan.forestness(x, y) + 120) / 300));
  const m = rampAt(MEADOW_RGB, t);
  const fo = rampAt(FOREST_RGB, t);
  const grass: [number, number, number] = [m[0] + (fo[0] - m[0]) * f, m[1] + (fo[1] - m[1]) * f, m[2] + (fo[2] - m[2]) * f];
  // plage : sable clair au bord de l'eau, bord d'herbe irrégulier ; sable mouillé plus foncé sous l'eau
  const d = plan.shore(x, y) + (noise(x / 60, y / 60, 31) - 0.5) * 50;
  const sandK = Math.max(0, Math.min(1, (150 - d) / 40));
  if (sandK <= 0) return grass;
  const wet = Math.max(0, Math.min(1, (70 - d) / 30));
  const sand = [SAND[0] + (WET[0] - SAND[0]) * wet, SAND[1] + (WET[1] - SAND[1]) * wet, SAND[2] + (WET[2] - SAND[2]) * wet];
  return [grass[0] + (sand[0] - grass[0]) * sandK, grass[1] + (sand[1] - grass[1]) * sandK, grass[2] + (sand[2] - grass[2]) * sandK];
}
const SAND = rgbOf('#f1dc9c');
const WET = rgbOf('#c9b17a');

/** Fond d'herbe d'un morceau : champ de couleur calculé en basse définition (1 point / 8 unités) puis agrandi lissé. */
function paintGrassBase(ctx: Ctx, plan: GroundPlan, ox: number, oy: number, w: number, h: number): void {
  const STEP = 8;
  const lw = Math.ceil(w / STEP) + 2;
  const lh = Math.ceil(h / STEP) + 2;
  const low = document.createElement('canvas');
  low.width = lw;
  low.height = lh;
  const lc = low.getContext('2d')!;
  const img = lc.createImageData(lw, lh);
  for (let j = 0; j < lh; j++) {
    for (let i = 0; i < lw; i++) {
      const [r, g, b] = grassTone(plan, ox + (i - 1) * STEP, oy + (j - 1) * STEP);
      const o = (j * lw + i) * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  }
  lc.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(low, 1, 1, lw - 2, lh - 2, ox, oy, (lw - 2) * STEP, (lh - 2) * STEP);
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

/** Touffe d'herbe posée en 3D par `render/groundDetail.ts` (rien n'est peint au sol). */
export interface TuftSpot {
  x: number;
  y: number;
  size: number;
  forest: boolean;
}

/** Touffes d'herbe tirées par le dernier `paintGround` (même tirage qu'avant : positions inchangées). */
export const grassTufts: TuftSpot[] = [];

/** Couches peintes dans l'ordre, chacune une liste de marques. */
function buildMarks(plan: GroundPlan): Mark[][] {
  const rnd = prng(2024);
  grassTufts.length = 0;
  const W = plan.width;
  const H = plan.height;
  const free = (x: number, y: number, pad: number): boolean =>
    plan.shore(x, y) > 160 + pad &&
    plan.pathDistance(x, y) > PATH_RADIUS + pad && !inEllipse(x, y, plan.plaza, pad) && !inEllipse(x, y, plan.lake, pad + 14) && !inRect(x, y, plan.field, pad);

  // 1. coups de pinceau doux : taches allongées à peine plus claires / plus sombres (grain peint de l'herbe)
  const tones: Mark[] = [];
  for (let i = 0; i < (W * H) / 2600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 18 + rnd() * 46;
    const light = rnd() < 0.5;
    const a = 0.05 + rnd() * 0.06;
    const rot = (rnd() - 0.5) * 0.6;
    tones.push({
      x,
      y,
      r,
      draw: (ctx) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(1, 0.45);
        softSpot(ctx, 0, 0, r, light ? '200,235,110' : '25,80,30', a);
        ctx.restore();
      },
    });
  }
  const patches: Mark[] = [];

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
    [PATH_RADIUS + 3, 'rgba(120,80,30,0.28)'],
    [PATH_RADIUS, '#d79d5c'],
    [PATH_RADIUS - 4, '#e2aa66'],
    [PATH_RADIUS - 14, '#e8b26e'],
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
      r: 26,
      draw: (ctx) => {
        const r2 = prng(seed);
        const v = r2();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((r2() - 0.5) * 0.5);
        ctx.scale(1, 0.4);
        if (v < 0.5) softSpot(ctx, 0, 0, 14 + r2() * 12, '250,205,140', 0.45);
        else softSpot(ctx, 0, 0, 12 + r2() * 12, '170,110,50', 0.22);
        ctx.restore();
      },
    });
  };
  for (let i = 0; i < plan.path.length; i++) {
    const p = plan.path[i];
    dirtSpot(p.x + (rnd() - 0.5) * 40, p.y + (rnd() - 0.5) * 36);
  }
  for (let i = 0; i < 110; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    dirtSpot(plz.x + Math.cos(a) * plz.rx * 0.9 * d, plz.y + Math.sin(a) * plz.ry * 0.9 * d);
  }
  // dalles plates posées sur le chemin (pas japonais) et petits cailloux gris
  for (let i = 4; i < plan.path.length - 4; i += 3) {
    const p = plan.path[i];
    const v = rnd();
    const seed = Math.floor(rnd() * 1e6);
    const ox = (rnd() - 0.5) * (PATH_RADIUS * 1.1);
    const oy = (rnd() - 0.5) * (PATH_RADIUS * 0.9);
    if (v < 0.16) dirtDetail.push({ x: p.x + ox, y: p.y + oy, r: 30, draw: (ctx) => flatStone(ctx, p.x + ox, p.y + oy, 12 + prng(seed)() * 9, prng(seed + 1)) });
    else if (v < 0.42) {
      dirtDetail.push({
        x: p.x + ox,
        y: p.y + oy,
        r: 14,
        draw: (ctx) => {
          const r2 = prng(seed);
          for (let k = 0; k < 1 + Math.floor(r2() * 3); k++) greyPebble(ctx, p.x + ox + (r2() - 0.5) * 16, p.y + oy + (r2() - 0.5) * 8, 1.6 + r2() * 2.4);
        },
      });
    }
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
  const edgeTuft = (x: number, y: number, size: number): void => {
    if (plan.pathDistance(x, y) < PATH_RADIUS - 9 || inEllipse(x, y, plz, -12)) return;
    const seed = Math.floor(rnd() * 1e6);
    edges.push({ x, y, r: size + 4, draw: (ctx) => fringe(ctx, x, y, size, prng(seed), grassTone(plan, x, y)) });
  };
  for (let i = 1; i < plan.path.length - 1; i++) {
    const a = plan.path[i - 1];
    const b = plan.path[i + 1];
    const p = plan.path[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const along = (rnd() - 0.5) * 8;
        const d = PATH_RADIUS - 2 + rnd() * 5;
        edgeTuft(p.x + nx * d * side + ((b.x - a.x) / len) * along, p.y + ny * d * side + ((b.y - a.y) / len) * along + 3, 5 + rnd() * 5);
      }
      if (rnd() < 0.08) {
        const d = PATH_RADIUS + 4 + rnd() * 6;
        const x = p.x + nx * d * side;
        const y = p.y + ny * d * side + 4;
        const seed = Math.floor(rnd() * 1e6);
        const size = 16 + rnd() * 9;
        void seed;
        grassTufts.push({ x, y, size, forest: plan.forestness(x, y) > 0 });
      }
    }
  }
  for (let i = 0; i < 240; i++) {
    const a = rnd() * Math.PI * 2;
    edgeTuft(plz.x + Math.cos(a) * (plz.rx - 1), plz.y + Math.sin(a) * (plz.ry - 1) + 3, 5 + rnd() * 5);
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

  // 6. touffes d'herbe (rares, bien dessinées), bouquets de fleurs, cailloux, feuilles mortes en forêt
  const small: Mark[] = [];
  for (let i = 0; i < (W * H) / 9000; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    if (!free(x, y, 10)) continue;
    const forest = plan.forestness(x, y) > 0;
    const seed = Math.floor(rnd() * 1e6);
    const v = rnd();
    if (v < 0.55) {
      const size = 16 + rnd() * 10;
      grassTufts.push({ x, y, size, forest });
    } else if (v < 0.8 && !forest) {
      const colors = [['#ffffff', '#ffc93a'], ['#ffffff', '#ffc93a'], ['#ff9ec0', '#ffe27a'], ['#9fc8ff', '#ffffff'], ['#ffe04a', '#ff9a2a']] as const;
      const [petal, heart] = colors[Math.floor(rnd() * colors.length)];
      small.push({
        x,
        y,
        r: 18,
        draw: (ctx) => {
          const r2 = prng(seed);
          const n = 2 + Math.floor(r2() * 3);
          for (let k = 0; k < n; k++) {
            const fx = x + (r2() - 0.5) * 22;
            const fy = y + (r2() - 0.5) * 12;
            line(ctx, [[fx, fy + 6], [fx + (r2() - 0.5) * 2, fy]], '#3f8a2c', 1.2);
            ellipse(ctx, fx + 2, fy + 5, 2.6, 1.1, '#4c9a33', 0.5);
            ellipse(ctx, fx, fy + 0.8, 3.6, 2.4, 'rgba(30,70,20,0.25)');
            daisy(ctx, fx, fy, 3 + r2() * 0.8, petal, heart);
          }
        },
      });
    } else if (v < 0.88) {
      small.push({
        x,
        y,
        r: 12,
        draw: (ctx) => {
          const r2 = prng(seed);
          for (let k = 0; k < 1 + Math.floor(r2() * 3); k++) greyPebble(ctx, x + (r2() - 0.5) * 14, y + (r2() - 0.5) * 7, 1.8 + r2() * 2.4);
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

/** Ancienne touffe d'herbe peinte (brins courbes en dégradé), gardée pour revenir en arrière. */
export function grassTuft(ctx: Ctx, x: number, y: number, size: number, rnd: () => number, forest: boolean): void {
  const [base, tip] = forest ? ['#276a2a', '#93cc4e'] : ['#358628', '#dcf06a'];
  ctx.fillStyle = 'rgba(20,60,15,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 1, size * 0.5, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const h = size * (0.65 + rnd() * 0.45) * (1 - Math.abs(t) * 0.5);
    const lean = t * size * 1.1 + (rnd() - 0.5) * 2;
    const bx = x + t * size * 0.45;
    const g = ctx.createLinearGradient(0, y, 0, y - h);
    g.addColorStop(0, base);
    g.addColorStop(1, tip);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - 2.4, y);
    ctx.quadraticCurveTo(bx + lean * 0.15, y - h * 0.55, bx + lean, y - h);
    ctx.quadraticCurveTo(bx + lean * 0.35 + 1.2, y - h * 0.45, bx + 2.4, y);
    ctx.closePath();
    ctx.fill();
  }
}

/** Frange de petits brins de la couleur de l'herbe voisine, posée sur le bord du chemin (bord effiloché). */
function fringe(ctx: Ctx, x: number, y: number, size: number, rnd: () => number, rgb: [number, number, number]): void {
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const lift = 0.9 + rnd() * 0.35;
    ctx.fillStyle = `rgb(${Math.min(255, rgb[0] * lift)},${Math.min(255, rgb[1] * lift)},${Math.min(255, rgb[2] * lift)})`;
    const bx = x + (rnd() - 0.5) * size * 1.4;
    const h = size * (0.6 + rnd() * 0.6);
    const lean = (rnd() - 0.5) * size * 0.9;
    ctx.beginPath();
    ctx.moveTo(bx - 1.6, y + 1);
    ctx.quadraticCurveTo(bx + lean * 0.2, y - h * 0.5, bx + lean, y - h);
    ctx.quadraticCurveTo(bx + lean * 0.3 + 0.8, y - h * 0.4, bx + 1.6, y + 1);
    ctx.fill();
  }
}

/** Dalle plate de pierre posée dans la terre : polygone beige, bord bas plus sombre, reflet sur le dessus. */
function flatStone(ctx: Ctx, x: number, y: number, r: number, rnd: () => number): void {
  const n = 6 + Math.floor(rnd() * 2);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.4;
    const d = r * (0.8 + rnd() * 0.25);
    pts.push([x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.62]);
  }
  const path = (dy: number): void => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py + dy) : ctx.moveTo(px, py + dy)));
    ctx.closePath();
  };
  path(2.2);
  ctx.fillStyle = '#a87e52';
  ctx.fill();
  path(0);
  ctx.fillStyle = '#d9b485';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120,85,50,0.6)';
  ctx.stroke();
  ctx.save();
  path(0);
  ctx.clip();
  softSpot(ctx, x - r * 0.3, y - r * 0.2, r * 0.9, '255,235,200', 0.55);
  ctx.restore();
}

/** Petit caillou gris clair (bord inférieur sombre, reflet). */
function greyPebble(ctx: Ctx, x: number, y: number, r: number): void {
  ellipse(ctx, x + 0.6, y + r * 0.5, r * 1.1, r * 0.5, 'rgba(60,40,20,0.28)');
  ellipse(ctx, x, y, r, r * 0.68, '#9d9a90');
  ellipse(ctx, x - r * 0.15, y - r * 0.15, r * 0.8, r * 0.48, '#c9c6bb');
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
      paintGrassBase(ctx, plan, ox, oy, w, h);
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
