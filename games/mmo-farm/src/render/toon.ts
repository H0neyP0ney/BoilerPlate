import {
  DataTexture,
  DoubleSide,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  type Texture,
} from 'three';

/**
 * Cel shading façon Wind Waker : éclairage en aplats (paliers de lumière de `TOON_STEPS`),
 * les contours noirs sont ajoutés après coup par `Outline.ts`.
 */

/** Paliers de lumière (0 = ombre, 255 = plein soleil) : peu de paliers = aplats bien tranchés. */
export const TOON_STEPS = [168, 168, 168, 172, 205, 246, 255, 255];

let gradient: DataTexture | null = null;

/** Texture de paliers partagée par tous les matériaux toon. */
export function toonGradient(): DataTexture {
  if (!gradient) {
    gradient = new DataTexture(new Uint8Array(TOON_STEPS), TOON_STEPS.length, 1, RedFormat);
    gradient.minFilter = NearestFilter;
    gradient.magFilter = NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export interface ToonOpts {
  emissive?: number;
  map?: Texture;
  side?: 'double';
  /** Facettes visibles (cristaux) ; par défaut lisse, comme les persos de Wind Waker. */
  flat?: boolean;
}

/** Matériau toon (aplats de lumière). */
export function toon(color: number, opts: ToonOpts = {}): MeshToonMaterial {
  const m = new MeshToonMaterial({
    color,
    emissive: opts.emissive ?? 0,
    map: opts.map ?? null,
    gradientMap: toonGradient(),
  });
  // `side` n'est passé que s'il est double (undefined fait râler Three.js à chaque matériau)
  if (opts.side === 'double') m.side = DoubleSide;
  // `flatShading` n'est pas typé sur MeshToonMaterial mais son shader le gère
  if (opts.flat) (m as unknown as { flatShading: boolean }).flatShading = true;
  return m;
}
