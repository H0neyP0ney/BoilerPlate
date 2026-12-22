/**
 * Touches réglables par le joueur (écran « Key bindings »), mémorisées dans le navigateur.
 * Une touche = un CARACTÈRE (`event.key` en minuscules) : ZQSD tels qu'écrits sur un clavier AZERTY.
 * Toujours actives et non réglables : les flèches (déplacement) et Échap (annuler / fermer).
 */

export type Action = 'up' | 'down' | 'left' | 'right' | 'jump' | 'attack' | 'spell1' | 'spell2' | 'spell3' | 'spell4' | 'spell5' | 'spell6' | 'spell7' | 'item1' | 'target' | 'inventory' | 'help' | 'keys';

/** Cases de la barre d'action, dans l'ordre (case 0 = attaque de base). Le sort d'une case dépend de la classe. */
export const SLOT_ACTIONS: Action[] = ['attack', 'spell1', 'spell2', 'spell3', 'spell4', 'spell5', 'spell6', 'spell7'];

/** Cases d'objets, à droite des sorts (objet de chaque case : `ITEM_BAR` de `data/spells.ts`). */
export const ITEM_ACTIONS: Action[] = ['item1'];

/** Ordre et libellés de l'écran de réglage (les cases de sort affichent aussi le sort de la classe en cours). */
export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'up', label: 'Move forward' },
  { id: 'down', label: 'Move back' },
  { id: 'left', label: 'Move left' },
  { id: 'right', label: 'Move right' },
  { id: 'jump', label: 'Jump' },
  { id: 'attack', label: 'Basic attack' },
  { id: 'spell1', label: 'Skill 1' },
  { id: 'spell2', label: 'Skill 2' },
  { id: 'spell3', label: 'Skill 3' },
  { id: 'spell4', label: 'Skill 4' },
  { id: 'spell5', label: 'Skill 5' },
  { id: 'spell6', label: 'Skill 6' },
  { id: 'spell7', label: 'Skill 7' },
  { id: 'item1', label: 'Item 1 (Health Potion)' },
  { id: 'target', label: 'Next target' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'help', label: 'Show / hide help' },
  { id: 'keys', label: 'Key bindings' },
];

export const DEFAULT_BINDINGS: Readonly<Record<Action, string>> = {
  up: 'z',
  down: 's',
  left: 'q',
  right: 'd',
  jump: ' ',
  attack: 'r',
  spell1: 'a',
  spell2: 'f',
  spell3: 'x',
  spell4: 'e',
  spell5: 'b',
  spell6: 'c',
  spell7: 't',
  item1: "'", // touche du 4 sans Maj sur AZERTY
  target: 'tab',
  inventory: 'i',
  help: 'h',
  keys: 'k',
};

/** Touches qu'on ne peut pas assigner. */
export const RESERVED_KEYS = new Set(['escape', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'enter', 'meta', 'os', 'contextmenu', 'dead', 'unidentified']);

const STORAGE_KEY = 'mmo-farm:keys';

function load(): Record<Action, string> {
  const b = { ...DEFAULT_BINDINGS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<Action | 'blink' | 'nova' | 'frost' | 'mind', string>>;
    // anciennes touches (une par sort du mage) : passées aux cases 1 à 4
    const old = { blink: 'spell1', nova: 'spell2', frost: 'spell3', mind: 'spell4' } as const;
    for (const [from, to] of Object.entries(old) as [keyof typeof old, Action][]) if (saved[from] && !saved[to]) saved[to] = saved[from];
    for (const a of ACTIONS) {
      const k = saved[a.id];
      if (typeof k === 'string' && k && !RESERVED_KEYS.has(k)) b[a.id] = k;
    }
  } catch {
    // stockage indisponible ou illisible : touches par défaut
  }
  return b;
}

/** Touches en cours (lues partout dans le jeu). */
export const bindings: Record<Action, string> = load();

const listeners: (() => void)[] = [];

/** Appelé à chaque changement de touche (libellés de la barre d'action, aide). */
export function onBindingsChange(fn: () => void): void {
  listeners.push(fn);
}

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // stockage indisponible : le réglage vaut pour la session
  }
  for (const fn of listeners) fn();
}

/** Assigne une touche ; si une autre action l'utilisait, elle prend l'ancienne touche (échange). Faux : touche refusée. */
export function setBinding(action: Action, key: string): boolean {
  if (RESERVED_KEYS.has(key)) return false;
  const other = ACTIONS.find((a) => a.id !== action && bindings[a.id] === key);
  if (other) bindings[other.id] = bindings[action];
  bindings[action] = key;
  save();
  return true;
}

export function resetBindings(): void {
  Object.assign(bindings, DEFAULT_BINDINGS);
  save();
}

/** Action liée à une touche (null : aucune). */
export function actionOf(key: string): Action | null {
  for (const a of ACTIONS) if (bindings[a.id] === key) return a.id;
  return null;
}

const NAMES: Record<string, string> = {
  ' ': 'Space',
  tab: 'Tab',
  shift: 'Shift',
  control: 'Ctrl',
  alt: 'Alt',
  altgraph: 'AltGr',
  backspace: 'Backspace',
  delete: 'Del',
  insert: 'Ins',
  capslock: 'Caps',
  home: 'Home',
  end: 'End',
  pageup: 'PgUp',
  pagedown: 'PgDn',
};

/** Nom affiché d'une touche. */
export function keyName(key: string): string {
  if (NAMES[key]) return NAMES[key];
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** Nom affiché de la touche d'une action. */
export function keyOf(action: Action): string {
  return keyName(bindings[action]);
}
