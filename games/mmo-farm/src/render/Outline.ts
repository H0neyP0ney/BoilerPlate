import {
  Color,
  DepthStencilFormat,
  DepthTexture,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedInt248Type,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** Réglages des contours (cel shading). */
export const OUTLINE = {
  /** Épaisseur en pixels CSS (multipliée par la densité de l'écran). */
  width: 1.15,
  /** Saut de profondeur relatif à partir duquel on trace (0,02 = 2 %), et pleine opacité. */
  from: 0.012,
  to: 0.05,
  /** Le contour assombrit la couleur dessous (0 = noir pur) et se teinte de cette couleur. */
  keep: 0.3,
  color: 0x2a2048,
  /** Les contours s'effacent dans le lointain (même distances que le brouillard). */
  fadeFrom: 1400,
  fadeTo: 3000,
};

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float near;
uniform float far;
uniform float from;
uniform float to;
uniform float keep;
uniform vec3 lineColor;
uniform float fadeFrom;
uniform float fadeTo;
varying vec2 vUv;

float viewZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return near * far / (far - d * (far - near));
}

void main() {
  vec4 col = texture2D(tColor, vUv);
  float zc = viewZ(vUv);
  float zl = viewZ(vUv - vec2(texel.x, 0.0));
  float zr = viewZ(vUv + vec2(texel.x, 0.0));
  float zd = viewZ(vUv - vec2(0.0, texel.y));
  float zu = viewZ(vUv + vec2(0.0, texel.y));
  // laplacien de 1/z : nul sur tout plan (le sol penché ne fait pas de trait), fort sur un saut de profondeur
  float wc = 1.0 / zc;
  float lx = abs(1.0 / zl + 1.0 / zr - 2.0 * wc);
  float ly = abs(1.0 / zd + 1.0 / zu - 2.0 * wc);
  float e = max(lx, ly) / wc;
  float a = smoothstep(from, to, e);
  float zmin = min(zc, min(min(zl, zr), min(zd, zu)));
  a *= 1.0 - smoothstep(fadeFrom, fadeTo, zmin);
  vec3 line = col.rgb * keep + lineColor * (1.0 - keep) * 0.35;
  gl_FragColor = vec4(mix(col.rgb, line, a), 1.0);
  #include <colorspace_fragment>
}`;

/**
 * Contours façon dessin animé : la scène est rendue dans une texture (couleur + profondeur), puis un passage
 * plein écran trace un trait sombre partout où la profondeur saute (silhouettes des persos, du décor).
 */
export class Outline {
  private readonly target: WebGLRenderTarget;
  private readonly quad: Mesh;
  private readonly quadScene = new Scene();
  private readonly quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: ShaderMaterial;

  constructor(private readonly renderer: WebGLRenderer) {
    const depth = new DepthTexture(1, 1, UnsignedInt248Type);
    depth.format = DepthStencilFormat;
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples: 4,
      stencilBuffer: true,
      depthTexture: depth,
    });
    this.mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: depth },
        texel: { value: new Vector2() },
        near: { value: 1 },
        far: { value: 1000 },
        from: { value: OUTLINE.from },
        to: { value: OUTLINE.to },
        keep: { value: OUTLINE.keep },
        lineColor: { value: new Color(OUTLINE.color) },
        fadeFrom: { value: OUTLINE.fadeFrom },
        fadeTo: { value: OUTLINE.fadeTo },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Taille en pixels CSS ; la texture suit la densité de l'écran. */
  setSize(w: number, h: number): void {
    const dpr = this.renderer.getPixelRatio();
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));
    this.target.setSize(pw, ph);
    const px = OUTLINE.width * dpr;
    (this.mat.uniforms.texel.value as Vector2).set(px / pw, px / ph);
  }

  /** Rend la scène avec ses contours dans `out` (`null` = l'écran). */
  render(scene: Scene, camera: PerspectiveCamera, out: WebGLRenderTarget | null = null): void {
    const u = this.mat.uniforms;
    u.near.value = camera.near;
    u.far.value = camera.far;
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(out);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
