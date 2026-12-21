import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import type { ClassId } from '../data/classes';
import { buildBlade, buildMage } from './models';

/**
 * Portrait du cadre du joueur, rendu une fois depuis le modèle 3D de la classe (gros plan sur le visage), dans un
 * contexte WebGL temporaire. Renvoie une image (data URL) ; chaîne vide si WebGL manque.
 */
export function modelPortrait(cls: ClassId, size = 192): string {
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = SRGBColorSpace;
    const scene = new Scene();
    scene.add(new HemisphereLight(0xffffff, 0x8a90c8, 1.7));
    const sun = new DirectionalLight(0xfff4e8, 2.2);
    sun.position.set(20, 60, 80);
    scene.add(sun);
    const mage = cls === 'blade' ? buildBlade() : buildMage();
    scene.add(mage.root);
    // bâton hors du cadre : ni flamme ni lumière bleue sur le visage
    mage.light.visible = false;
    for (const f of mage.flame) f.visible = false;
    const cam = new PerspectiveCamera(30, 1, 1, 1000);
    cam.position.set(14, 60, 84);
    cam.lookAt(0, 57, 0);
    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL();
    renderer.dispose();
    renderer.forceContextLoss();
    return url;
  } catch {
    return '';
  }
}
