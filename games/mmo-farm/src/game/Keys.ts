/**
 * Clavier lu par CARACTÈRE (`event.key`) et non par position physique : ZQSD / A / F / X / R tels qu'écrits sur un clavier AZERTY.
 * Les flèches déplacent aussi.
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
    const x = (this.isDown('d') || this.isDown('arrowright') ? 1 : 0) - (this.isDown('q') || this.isDown('arrowleft') ? 1 : 0);
    const y = (this.isDown('s') || this.isDown('arrowdown') ? 1 : 0) - (this.isDown('z') || this.isDown('arrowup') ? 1 : 0);
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  private readonly down = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    if (key === 'tab' || key === ' ' || key.startsWith('arrow')) e.preventDefault();
    if (this.held.has(key)) return; // répétition automatique
    this.held.add(key);
    this.onPress(key);
  };

  private readonly up = (e: KeyboardEvent): void => {
    this.held.delete(e.key.toLowerCase());
  };

  private readonly clear = (): void => {
    this.held.clear();
  };
}
