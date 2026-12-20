import { makeTextures } from './art/textures';
import { Game } from './game/Game';

// Jeu web libre en 3D (Three.js, pas de SDK Poki / CrazyGames) : plein écran, redimensionné avec la fenêtre.
// La page ne défile jamais (molette = zoom de la caméra, flèches = déplacement).
window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Tab' || e.key.startsWith('Arrow')) e.preventDefault();
});

makeTextures();
const game = new Game(document.getElementById('game')!);
game.start();

if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
window.focus();
