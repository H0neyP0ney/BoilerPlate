import { type PerspectiveCamera, type Scene, Vector2, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Outline } from './Outline';

/** Bloom : seules les zones plus claires que `threshold` (couleurs linéaires, > 1 = plus que le blanc) (soleil, flammes, sorts, cristaux) diffusent un halo. */
export const BLOOM = { strength: 0.5, radius: 0.5, threshold: 1.15 };

/** Passe d'EffectComposer qui rend la scène avec ses contours (`Outline`). */
class OutlinePass extends Pass {
  constructor(
    private readonly outline: Outline,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
  ) {
    super();
  }

  override render(_r: WebGLRenderer, writeBuffer: WebGLRenderTarget): void {
    this.outline.render(this.scene, this.camera, this.renderToScreen ? null : writeBuffer);
  }
}

/** Chaîne de rendu : scène + contours → bloom → sortie sRGB. */
export class Post {
  private readonly outline: Outline;
  private readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    this.outline = new Outline(renderer);
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new OutlinePass(this.outline, scene, camera));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number): void {
    this.outline.setSize(w, h);
    this.composer.setSize(w, h);
  }

  render(): void {
    this.composer.render();
  }
}
