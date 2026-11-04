// @xiao/engine — briques réutilisables. Ce package ne doit JAMAIS importer un jeu.

// Éditeur (Poki, CrazyGames…) & démarrage
export { publisher, BasePublisher, type Publisher, type PublisherCapabilities } from './publisher';
/** Ancien nom de `publisher` (alias conservé : le jeu s'appelait « poki » avant l'abstraction par éditeur). */
export { publisher as poki } from './publisher';
export { bootPokiGame, preventPageScroll, type BootOptions } from './core/bootstrap';
export { RunFlow, type RunState } from './flow/RunFlow';

// Core
export { log } from './core/log';
export { DEV_TOOLS } from './core/devTools';
export { storage } from './core/storage';
export { device } from './core/device';
export { createI18n, type I18n, type Vars } from './core/i18n';

// Input & UI
export { DEFAULT_MOVE_KEYS, MoveInput, type MoveKeyCodes } from './input/MoveInput';
export { VirtualJoystick } from './ui/VirtualJoystick';
export { Button, REWARDED_ICON, type ButtonOptions, type ButtonVariant } from './ui/Button';
export { theme, setTheme, type Theme } from './ui/theme';
export { StepSlider, type StepSliderOptions } from './ui/StepSlider';
export { NavBar, type NavBarOptions, type NavTab } from './ui/NavBar';
export { ProgressMap, silhouetteGlow, type ProgressMapNode, type ProgressMapOptions, type ProgressMapState } from './ui/ProgressMap';

// Audio
export { music } from './audio/music';
export { sfx, type SfxOptions } from './audio/sfx';

// Simulation (sans Phaser : aussi dispo via '@xiao/engine/sim' pour un serveur)
export * from './sim/index';
export { rng } from './math/random';

// Art : procédural + planches de sprites
export { canvasTexture, captureCanvasTextures, roundRect, fillOutlined, type LazyCanvasTexture } from './art/canvasTexture';
export { TextureFactory, hideMissingTexture } from './art/textureFactory';
export { recolorPixels, recolorTexture, type RecolorSpec } from './art/recolor';
export { SpriteCatalog, sprites, type SpriteDef } from './art/SpriteCatalog';
export { loadAssets, loadAssetsLater, applyAssets, range, type AssetEntry, type AnimSpec, type SheetSprite, type AsepriteSprite } from './art/assetManifest';

// Debug
export { DebugOverlay } from './debug/DebugOverlay';
export { devLog, toggleDevLog } from './debug/DevLog';
