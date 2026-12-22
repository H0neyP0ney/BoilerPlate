import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, UniformsLib, UniformsUtils, Vector3 } from 'three';
import { CENTER, COAST, MAP_R, SEA } from '../config';

/** Couleurs du ciel façon Wind Waker : bleu franc en haut, blanc bleuté à l'horizon (= brouillard). */
export const SKY = { top: 0x3f9ff0, mid: 0x86cdf8, horizon: 0xd2f1ee, cloud: 0xffffff, cloudShade: 0xcfe6f7, sun: 0xfffbe8, halo: 0xfff0a8 };

/** Soleil dessiné dans le ciel : rayon du disque (radians) et hauteur au-dessus de l'horizon. */
export const SUN = { radius: 0.06, elevation: 0.42 };

/** Bruit de valeur 2D et fbm (partagés par le ciel et l'eau). */
const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}`;

/**
 * Dôme du ciel : dégradé et nuages de dessin animé (aplats blancs à bord net, dessous bleuté).
 * Il suit la caméra et n'écrit pas la profondeur (pas de contour).
 */
export function skyDome(sunDir: Vector3): { mesh: Mesh; mat: ShaderMaterial } {
  const mat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color(SKY.top) },
      mid: { value: new Color(SKY.mid) },
      sunCol: { value: new Color(SKY.sun) },
      haloCol: { value: new Color(SKY.halo) },
      sunDir: { value: sunDir.clone().normalize() },
      sunR: { value: SUN.radius },
      horizon: { value: new Color(SKY.horizon) },
      cloud: { value: new Color(SKY.cloud) },
      cloudShade: { value: new Color(SKY.cloudShade) },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 top, mid, horizon, cloud, cloudShade, sunCol, haloCol, sunDir;
uniform float time, sunR;
varying vec3 vDir;
${NOISE}
void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.18, h));
  col = mix(col, top, smoothstep(0.18, 0.7, h));
  // soleil : grand halo doux qui éclaircit le ciel, rayons et anneaux en aplats, disque blanc
  float ang = acos(clamp(dot(dir, sunDir), -1.0, 1.0));
  col = mix(col, horizon, 0.55 * exp(-ang * 3.0));
  vec3 side = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0)));
  vec3 upv = cross(side, sunDir);
  float th = atan(dot(dir, upv), dot(dir, side));
  float rays = step(0.55, fract(th * 12.0 / 6.2832 + time * 0.02)) * (1.0 - smoothstep(sunR * 2.0, sunR * 7.0, ang));
  // nuages projetés sur un plafond : plus serrés vers l'horizon
  vec2 p = dir.xz / (dir.y + 0.18) * 1.6 + vec2(time * 0.012, 0.0);
  float n = fbm(p);
  float band = smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.55, 0.8, h));
  float c = step(0.56, n) * band;
  float shade = step(0.56, fbm(p + vec2(0.0, 0.09))) ;
  vec3 cc = mix(cloudShade, cloud, shade);
  col = mix(col, cc, c);
  col = mix(col, haloCol, rays * 0.35);
  col = mix(col, mix(haloCol, sunCol, 0.5), 0.55 * step(ang, sunR * 1.9));
  col = mix(col, haloCol * 1.6, step(ang, sunR * 1.35));
  col = mix(col, sunCol * 3.0, step(ang, sunR));
  col += haloCol * 0.6 * exp(-ang * 14.0); // lueur au-delà du blanc : le bloom la diffuse
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new Mesh(new SphereGeometry(9000, 32, 16), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/**
 * Eau de l'étang façon Wind Waker : bleu profond opaque, motifs de vagues blancs en arabesques qui bougent,
 * écume blanche au bord. Pour une `CircleGeometry` (uv 0..1, bord à 0,5 du centre).
 */
export function waterMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        deep: { value: new Color(0x1c64c8) },
        shallow: { value: new Color(0x3fb2ee) },
        foam: { value: new Color(0xffffff) },
        time: { value: 0 },
      },
    ]),
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 deep, shallow, foam;
uniform float time;
varying vec2 vUv;
varying vec2 vWorld;
${NOISE}
void main() {
  float r = length(vUv - 0.5) * 2.0;
  vec3 col = mix(deep, shallow, smoothstep(0.55, 0.92, r));
  // arabesques blanches : lignes de niveau d'un bruit qui dérive
  vec2 p = vWorld * 0.018;
  float n = fbm(p + vec2(time * 0.08, time * 0.05)) + 0.35 * vnoise(p * 2.5 - time * 0.1);
  float lines = fract(n * 4.0);
  float wave = step(0.9, lines) * step(0.45, vnoise(p * 1.3 + time * 0.05));
  col = mix(col, foam, wave * 0.85);
  // écume du bord, qui ondule
  float edge = 0.9 + 0.04 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 9.0 + time * 1.5);
  col = mix(col, foam, step(edge, r));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

/** Rayon du rivage en GLSL : même formule que `coastR` de `config.ts` (vagues + caps), générée depuis `COAST`. */
function coastGlsl(): string {
  const f = (n: number): string => n.toFixed(4);
  const waves = COAST.waves.map(([n, amp, ph]) => `  r += ${f(amp)} * sin(${f(n)} * a + ${f(ph)});`).join('\n');
  const capes = COAST.capes
    .map(([ca, amp, w]) => `  { float d = atan(sin(a - ${f(ca)}), cos(a - ${f(ca)})) / ${f(w)}; r += ${f(amp)} * exp(-d * d); }`)
    .join('\n');
  return `float coastR(float a) {\n  float r = ${f(MAP_R)};\n${waves}\n${capes}\n  return r;\n}`;
}

/**
 * Océan autour de l'île (PROVISOIRE, même style que l'étang) : turquoise près du rivage, bleu profond au large,
 * arabesques blanches qui dérivent, liseré d'écume qui ondule là où la plage plonge sous l'eau. Opaque, dans le
 * brouillard (le large se fond dans l'horizon).
 */
export function oceanMaterial(): ShaderMaterial {
  // distance au rivage où le sol passe sous la surface (voir `SEA` : plage en pente douce)
  const waterline = SEA.beach + SEA.surface / SEA.slope;
  return new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        deep: { value: new Color(0x1557b8) },
        shallow: { value: new Color(0x38c6e0) },
        foam: { value: new Color(0xffffff) },
        time: { value: 0 },
      },
    ]),
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec2 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 deep, shallow, foam;
uniform float time;
varying vec2 vWorld;
${NOISE}
${coastGlsl()}
void main() {
  vec2 c = vWorld - vec2(${CENTER.x.toFixed(1)}, ${CENTER.y.toFixed(1)});
  float a = atan(c.y, c.x);
  // distance au trait d'eau (< 0 vers le large), un peu bruitée pour un bord naturel
  float d = coastR(a) - length(c) - ${waterline.toFixed(2)} + (vnoise(vWorld * 0.02) - 0.5) * 18.0;
  vec3 col = mix(deep, shallow, smoothstep(-520.0, -40.0, d));
  vec2 p = vWorld * 0.012;
  float n = fbm(p + vec2(time * 0.06, time * 0.04)) + 0.35 * vnoise(p * 2.5 - time * 0.08);
  float wave = step(0.9, fract(n * 4.0)) * step(0.45, vnoise(p * 1.3 + time * 0.05));
  col = mix(col, foam, wave * 0.75);
  // écume du rivage : un liseré qui respire, et un second qui part vers le large
  float surf = sin(time * 1.4 + a * 40.0) * 4.0;
  col = mix(col, foam, smoothstep(-14.0 + surf, -4.0 + surf, d));
  float far = mod(time * 18.0, 70.0);
  col = mix(col, foam, 0.55 * (1.0 - smoothstep(0.0, 5.0, abs(d + 20.0 + far))) * (1.0 - far / 70.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}
