import { makeTextures } from './art/textures';
import { Game } from './game/Game';

// Jeu web libre en 3D (Three.js, pas de SDK Poki / CrazyGames) : plein écran, redimensionné avec la fenêtre.
// La page ne défile jamais (molette = zoom de la caméra, flèches = déplacement).
window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Tab' || e.key.startsWith('Arrow')) e.preventDefault();
});

/** Écran de chargement de index.html (absent si la page n'en a pas). */
const boot = (window as unknown as { __boot?: { set(p: number, text?: string): void; done(): void } }).__boot;
/**
 * Laisse le navigateur dessiner la barre avant l'étape suivante (les étapes bloquent le fil principal). Onglet en
 * arrière-plan : requestAnimationFrame est coupé, le délai de secours fait continuer le chargement quand même.
 */
const paint = (): Promise<void> =>
  new Promise((r) => {
    let done = false;
    const go = (): void => {
      if (done) return;
      done = true;
      setTimeout(r, 0);
    };
    requestAnimationFrame(go);
    setTimeout(go, 100);
  });

async function launch(): Promise<void> {
  boot?.set(0.65, 'Painting textures…');
  await paint();
  makeTextures();
  boot?.set(0.8, 'Building the world…');
  await paint();
  const game = new Game(document.getElementById('game')!);
  boot?.set(0.95, 'Almost there…');
  await paint();
  game.start();
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
  window.focus();
  // premières images rendues (shaders compilés) : on retire l'écran
  await paint();
  await paint();
  boot?.done();
}

void launch();
