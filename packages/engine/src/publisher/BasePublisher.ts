import type Phaser from 'phaser';
import { log } from '../core/log';
import type { Publisher, PublisherCapabilities } from './Publisher';

/**
 * Logique commune aux éditeurs : garde-fous des events de gameplay, pubs (son et inputs coupés), `measureOnce`, paramètres d'URL.
 * Une plateforme ne fournit que les appels à son SDK (méthodes `sdk…`).
 *
 * Garanties apportées (requirements Poki et CrazyGames) :
 *  - le jeu tourne même si le SDK est bloqué (adblock) ou absent ;
 *  - gameplayStart / gameplayStop ne partent jamais deux fois de suite ;
 *  - aucun event SDK n'est émis pendant une pub (interstitielle ou récompensée) ;
 *  - son coupé + inputs désactivés pendant les pubs ;
 *  - pas de récompense si la pub n'a pas été vue, sauf si la plateforme décide autrement (`rewardWithoutAd`).
 */
export abstract class BasePublisher implements Publisher {
  abstract readonly id: Publisher['id'];
  abstract readonly capabilities: PublisherCapabilities;

  protected game: Phaser.Game | undefined;
  private loadingFinished = false;
  private inGameplay = false;
  private adPlaying_ = false;
  /** La pub en cours a vraiment démarré (`onAdStart` appelé par le SDK) : sinon aucune pub n'était disponible. */
  private adStarted = false;
  private mutedBeforeAd = false;
  /** Événements `measureOnce` déjà envoyés dans la partie en cours. */
  private readonly sent = new Set<string>();

  abstract init(): Promise<void>;

  attachGame(game: Phaser.Game): void {
    this.game = game;
  }

  get isGameplayActive(): boolean {
    return this.inGameplay;
  }

  get isAdPlaying(): boolean {
    return this.adPlaying_;
  }

  // ---------- à fournir par la plateforme ----------

  /** Une pub interstitielle peut-elle être demandée (SDK présent et pubs autorisées) ? */
  protected abstract adsAvailable(): boolean;
  /** Si aucune pub ne peut être montrée : `true` = récompense accordée quand même, `false` = refusée ; `null` = on peut demander une pub. */
  protected abstract rewardWithoutAd(): boolean | null;
  protected sdkLoadingFinished(): void {}
  protected sdkGameplayStart(): void {}
  protected sdkGameplayStop(): void {}
  protected sdkMeasure(_category: string, _what: string, _action: string): void {}
  protected sdkCommercialBreak(_onStart: () => void): Promise<void> {
    return Promise.resolve();
  }
  /** true = la pub a été vue en entier. `onStart` est appelé quand elle démarre vraiment. */
  protected sdkRewardedBreak(_onStart: () => void): Promise<boolean> {
    return Promise.resolve(false);
  }
  protected sdkURLParam(_key: string): string | undefined {
    return undefined;
  }

  // ---------- events de gameplay ----------

  gameLoadingFinished(): void {
    if (this.loadingFinished) return;
    this.loadingFinished = true;
    this.safe(() => this.sdkLoadingFinished());
  }

  gameplayStart(): void {
    if (this.inGameplay || this.adPlaying_) return;
    this.inGameplay = true;
    this.safe(() => this.sdkGameplayStart());
  }

  gameplayStop(): void {
    if (!this.inGameplay || this.adPlaying_) return;
    this.inGameplay = false;
    this.safe(() => this.sdkGameplayStop());
  }

  // ---------- pubs ----------

  /**
   * Pub interstitielle, à placer aux pauses naturelles juste avant de reprendre le gameplay (retry, niveau suivant).
   * La plateforme gère la fréquence : ne jamais ajouter de timer maison.
   */
  async commercialBreak(): Promise<void> {
    if (!this.adsAvailable() || this.adPlaying_) return;
    this.gameplayStop();
    this.adPlaying_ = true;
    try {
      await this.sdkCommercialBreak(() => this.onAdStart());
    } catch {
      /* pub non dispo : on continue */
    } finally {
      this.onAdEnd();
    }
  }

  /**
   * Pub récompensée, uniquement sur choix explicite du joueur.
   * Retourne true seulement si la récompense doit être donnée.
   * `placement` (analytics) : après la pub, `reward/<placement>/ad-shown` si une vidéo s'est vraiment affichée, sinon `reward/<placement>/no-ad` (aucune pub disponible).
   */
  async rewardedBreak(placement?: string): Promise<boolean> {
    const without = this.rewardWithoutAd();
    if (without !== null) return without;
    if (this.adPlaying_) return false;
    this.gameplayStop();
    this.adPlaying_ = true;
    let success = false;
    this.adStarted = false;
    try {
      success = await this.sdkRewardedBreak(() => this.onAdStart());
    } catch {
      success = false;
    } finally {
      this.onAdEnd();
    }
    if (placement) this.measure('reward', placement, this.adStarted ? 'ad-shown' : 'no-ad');
    return success;
  }

  // ---------- analytics ----------

  measure(category: string, what: string | number, action: string): void {
    if (this.adPlaying_) return;
    const clean = (v: string | number) => String(v).replace(/[/^]/g, '-');
    const [c, w, a] = [clean(category), clean(what), clean(action)];
    if (import.meta.env.DEV) log.info(`[${this.id}] measure ${c}/${w}/${a}`);
    this.safe(() => this.sdkMeasure(c, w, a));
  }

  measureOnce(category: string, what: string | number, action: string): void {
    const key = `${category}^${what}^${action}`;
    if (this.sent.has(key)) return;
    this.sent.add(key);
    this.measure(category, what, action);
  }

  resetOnce(): void {
    this.sent.clear();
  }

  // ---------- divers ----------

  getURLParam(key: string): string | undefined {
    const fromSdk = this.sdkURLParam(key);
    if (fromSdk) return fromSdk;
    return new URLSearchParams(window.location.search).get(key) ?? undefined;
  }

  async shareableURL(_params: Record<string, string>): Promise<string | undefined> {
    return undefined;
  }

  openExternalLink(url: string): void {
    window.open(url, '_blank', 'noopener');
  }

  movePill(_topPercent: number, _topPx = 0): void {}

  // ---------- interne ----------

  private onAdStart(): void {
    this.adStarted = true;
    const game = this.game;
    if (!game) return;
    this.mutedBeforeAd = game.sound.mute;
    game.sound.mute = true;
    game.input.enabled = false;
  }

  private onAdEnd(): void {
    this.adPlaying_ = false;
    const game = this.game;
    if (!game) return;
    game.sound.mute = this.mutedBeforeAd;
    game.input.enabled = true;
  }

  /** Appel au SDK qui ne doit jamais faire planter le jeu. */
  protected safe(fn: () => void): void {
    try {
      fn();
    } catch (e) {
      log.warn(`[${this.id}] appel SDK en erreur`, e);
    }
  }
}
