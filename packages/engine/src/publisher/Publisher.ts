import type Phaser from 'phaser';

/**
 * Ce qu'un éditeur (Poki, CrazyGames…) permet. Le jeu s'en sert pour masquer ce qui n'a pas de sens sur la plateforme
 * (menu multijoueur, boutons de pub vidéo…) au lieu de tester le nom de l'éditeur.
 */
export interface PublisherCapabilities {
  /** Parties en ligne (transport réseau disponible et autorisé). */
  multiplayer: boolean;
  /** Pubs interstitielles entre deux parties. */
  ads: boolean;
  /** Pubs récompensées (revive, relance…) : faux = les boutons « vidéo » ne doivent pas être affichés. */
  rewarded: boolean;
  /** Événements d'analytics (`measure`) réellement envoyés quelque part. */
  analytics: boolean;
  /** Lien de partage / d'invitation fourni par la plateforme (`shareableURL`). */
  shareLinks: boolean;
}

/**
 * Interface commune des SDK d'éditeurs. Une implémentation par plateforme (`PokiPublisher`, `CrazyGamesPublisher`, `NullPublisher`),
 * choisie à la compilation par `VITE_PUBLISHER` (voir `publisher/index.ts`). Le jeu ne parle qu'à cette interface.
 *
 * Garanties communes (`BasePublisher`) : le jeu tourne même sans SDK, gameplayStart / gameplayStop ne partent jamais deux fois de suite,
 * aucun event pendant une pub, son coupé et inputs désactivés pendant les pubs.
 */
export interface Publisher {
  readonly id: 'poki' | 'crazygames' | 'none';
  readonly capabilities: PublisherCapabilities;

  /** À appeler avant de créer le jeu. Ne rejette jamais. */
  init(): Promise<void>;
  attachGame(game: Phaser.Game): void;

  readonly isGameplayActive: boolean;
  readonly isAdPlaying: boolean;

  /** Une seule fois, quand les assets essentiels sont chargés. */
  gameLoadingFinished(): void;
  /** Premier input du joueur, sortie de pause, fin du choix d'upgrade, relance. */
  gameplayStart(): void;
  /** Pause, menu, mort, fin de partie. */
  gameplayStop(): void;

  /** Pub interstitielle entre deux parties. Ne fait rien si la plateforme ne l'autorise pas. */
  commercialBreak(): Promise<void>;
  /** Pub récompensée, sur choix explicite du joueur. true = la récompense doit être donnée. */
  rewardedBreak(placement?: string): Promise<boolean>;

  /** Analytics (category / what / action). Sans effet si la plateforme n'en propose pas. */
  measure(category: string, what: string | number, action: string): void;
  /** Comme `measure`, mais une seule fois par partie (`resetOnce` au début de chaque partie). */
  measureOnce(category: string, what: string | number, action: string): void;
  resetOnce(): void;

  /** Paramètre d'URL : passe par le SDK s'il le propose, repli sur `location.search`. */
  getURLParam(key: string): string | undefined;
  shareableURL(params: Record<string, string>): Promise<string | undefined>;
  /** Tout lien sortant passe par ici (jamais de window.open direct). */
  openExternalLink(url: string): void;
  /** Déplace le bouton de la plateforme sur mobile s'il gêne l'UI (Poki seulement). */
  movePill(topPercent: number, topPx?: number): void;
}
