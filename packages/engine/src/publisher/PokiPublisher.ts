import { log } from '../core/log';
import { BasePublisher } from './BasePublisher';
import type { PublisherCapabilities } from './Publisher';

/**
 * Wrapper autour du SDK HTML5 Poki (https://developers.poki.com/guide/sdk-html5).
 * Les garanties communes (gameplayStart / Stop sans doublon, rien pendant une pub, son coupé…) sont dans `BasePublisher`.
 */

interface PokiSDKApi {
  init(): Promise<void>;
  setDebug?(debug: boolean): void;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<void>;
  rewardedBreak(onStart?: () => void): Promise<boolean>;
  measure?(category: string, what: string, action: string): void;
  shareableURL?(params: Record<string, string>): Promise<string>;
  getURLParam?(key: string): string | undefined;
  openExternalLink?(url: string): void;
  movePill?(topPercent: number, topPx: number): void;
}

/**
 * Interrupteur des pubs Poki. VRAI : le jeu demande au SDK les pubs récompensées (revive) et interstitielles (entre deux parties, voir la
 * règle du jeu). Mettre à `false` coupe toutes les pubs : une « pub » passe alors instantanément (pas de retard à la reprise / au
 * redémarrage) et la récompense est accordée tout de suite ; les events de gameplay (gameplayStart / Stop, measure) restent envoyés.
 * Règles pub : voir CLAUDE.md.
 */
export const ADS_ENABLED = true;

declare global {
  interface Window {
    PokiSDK?: PokiSDKApi;
  }
}

export class PokiPublisher extends BasePublisher {
  readonly id = 'poki' as const;
  readonly capabilities: PublisherCapabilities = { multiplayer: true, ads: true, rewarded: true, analytics: true, shareLinks: true };

  private sdk: PokiSDKApi | undefined;

  /** À appeler avant de créer le jeu. Ne rejette jamais. */
  async init(): Promise<void> {
    const sdk = window.PokiSDK;
    if (!sdk) {
      log.warn('[poki] SDK absent (adblock ?) — le jeu continue sans.');
      return;
    }
    try {
      await sdk.init();
      log.info('[poki] SDK initialisé');
    } catch {
      log.warn('[poki] init en erreur — on charge le jeu quand même');
    }
    this.sdk = sdk;
    if (import.meta.env.DEV) sdk.setDebug?.(true);
  }

  protected adsAvailable(): boolean {
    return ADS_ENABLED && !!this.sdk;
  }

  /** Pubs coupées ou SDK absent (développement, hébergement de test, adblock) : rien à montrer, la récompense est accordée (le jeu reste jouable). */
  protected rewardWithoutAd(): boolean | null {
    return !ADS_ENABLED || !this.sdk ? true : null;
  }

  protected sdkLoadingFinished(): void {
    this.sdk?.gameLoadingFinished();
  }

  protected sdkGameplayStart(): void {
    this.sdk?.gameplayStart();
  }

  protected sdkGameplayStop(): void {
    this.sdk?.gameplayStop();
  }

  /**
   * Events de jeu (https://developers.poki.com/guide/game-events). `start` → `complete` / `fail` forment un entonnoir de progression,
   * `visible` → `interact` un bouton affiché puis cliqué (même `category` et même `what`) ; toute autre action = « % de parties qui l'ont atteint ».
   * Aucun event pendant une pub.
   */
  protected sdkMeasure(category: string, what: string, action: string): void {
    this.sdk?.measure?.(category, what, action);
  }

  protected async sdkCommercialBreak(onStart: () => void): Promise<void> {
    await this.sdk?.commercialBreak(onStart);
  }

  protected async sdkRewardedBreak(onStart: () => void): Promise<boolean> {
    return (await this.sdk?.rewardedBreak(onStart)) ?? false;
  }

  /** Paramètre d'URL : passe par Poki en prod, repli sur location.search en local (`BasePublisher`). */
  protected sdkURLParam(key: string): string | undefined {
    return this.sdk?.getURLParam?.(key);
  }

  async shareableURL(params: Record<string, string>): Promise<string | undefined> {
    try {
      return await this.sdk?.shareableURL?.(params);
    } catch {
      return undefined;
    }
  }

  /** Obligatoire pour tout lien sortant (jamais de window.open direct). */
  openExternalLink(url: string): void {
    this.safe(() => this.sdk?.openExternalLink?.(url));
  }

  /** Déplace la "pill" Poki sur mobile si elle gêne l'UI. topPercent : 0-50. */
  movePill(topPercent: number, topPx = 0): void {
    this.safe(() => this.sdk?.movePill?.(topPercent, topPx));
  }
}
