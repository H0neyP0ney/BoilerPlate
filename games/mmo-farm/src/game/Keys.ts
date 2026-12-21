import { actionOf, bindings } from './bindings';

/**
 * Clavier lu par CARACTÈRE (`event.key`) et non par position physique : ZQSD tels qu'écrits sur un clavier AZERTY.
 * Touches réglables (`bindings.ts`) ; les flèches déplacent toujours aussi.
 */
export class Keys {
  private readonly held = new Set<string>();

  constructor(private readonly onPress: (key: string) => void) {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.clear);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.clear);
  }

  isDown(key: string): boolean {
    return this.held.has(key);
  }

  /** Direction de déplacement normalisée. */
  moveDir(): { x: number; y: number } {
    const b = bindings;
    const x = (this.isDown(b.right) || this.isDown('arrowright') ? 1 : 0) - (this.isDown(b.left) || this.isDown('arrowleft') ? 1 : 0);
    const y = (this.isDown(b.down) || this.isDown('arrowdown') ? 1 : 0) - (this.isDown(b.up) || this.isDown('arrowup') ? 1 : 0);
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  private readonly down = (e: KeyboardEvent): void => {
    // saisie dans un champ (nom, code de groupe) : pas une commande de jeu
    if (e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    // pas d'action du navigateur sur une touche du jeu (Tab, Espace, flèches, raccourcis réglés)
    if (key === 'tab' || key === ' ' || key.startsWith('arrow') || actionOf(key)) e.preventDefault();
    if (this.held.has(key)) return; // répétition automatique
    this.held.add(key);
    this.onPress(key);
  };

  private readonly up = (e: KeyboardEvent): void => {
    this.held.delete(e.key.toLowerCase());
  };

  /** Relâche toutes les touches (ouverture d'un écran qui capte le clavier). */
  readonly clear = (): void => {
    this.held.clear();
  };
}
