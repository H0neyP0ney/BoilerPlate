import { log } from '../core/log';
import { BasePublisher } from './BasePublisher';
import type { PublisherCapabilities } from './Publisher';

/**
 * Wrapper autour du SDK HTML5 CrazyGames v3 (https://docs.crazygames.com/sdk/intro/).
 * Les garanties communes (gameplayStart / Stop sans doublon, rien pendant une pub, son coupé…) sont dans `BasePublisher`.
 *
 * Basic Launch : les pubs sont désactivées par la plateforme et aucun revenu n'est partagé ; le SDK sert seulement à `gameplayStart`.
 * Passer au Full Launch = mettre `ads` et `rewarded` à `true` dans `CRAZYGAMES_CAPABILITIES` (et appliquer les règles des pubs : docs/PUBLISHERS.md).
 */

interface CGAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CGSdk {
  init(): Promise<void>;
  /** `local` (localhost) : pubs remplacées par un texte ; `crazygames` : normal ; `disabled` : autre domaine, tout appel lève une erreur. */
  environment: 'local' | 'crazygames' | 'disabled';
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    loadingStart?(): void;
    loadingStop?(): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks: CGAdCallbacks): void;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CGSdk };
  }
}

/** Capacités de CrazyGames pour ce jeu (voir plus haut : Basic Launch = solo, sans pubs). */
export const CRAZYGAMES_CAPABILITIES: PublisherCapabilities = { multiplayer: false, ads: false, rewarded: false, analytics: false, shareLinks: false };

/** Délai max entre la demande d'une pub et son démarrage ; passé ce délai, la demande est abandonnée (le jeu ne doit jamais rester bloqué). */
const AD_START_TIMEOUT = 10_000;

export class CrazyGamesPublisher extends BasePublisher {
  readonly id = 'crazygames' as const;
  readonly capabilities: PublisherCapabilities = CRAZYGAMES_CAPABILITIES;

  private sdk: CGSdk | undefined;

  /** À appeler avant de créer le jeu. Ne rejette jamais. */
  async init(): Promise<void> {
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) {
      log.warn('[crazygames] SDK absent (adblock ?) — le jeu continue sans.');
      return;
    }
    try {
      await sdk.init();
    } catch {
      log.warn('[crazygames] init en erreur — on charge le jeu quand même');
      return;
    }
    if (sdk.environment === 'disabled') {
      log.warn('[crazygames] domaine non autorisé (environment: disabled) — SDK ignoré.');
      return;
    }
    log.info(`[crazygames] SDK initialisé (environment: ${sdk.environment})`);
    this.sdk = sdk;
    this.safe(() => sdk.game.loadingStart?.());
  }

  protected adsAvailable(): boolean {
    return !!this.sdk && this.capabilities.ads;
  }

  /** Jamais de récompense sans vidéo vue (adblock, erreur, pubs désactivées au Basic Launch). */
  protected rewardWithoutAd(): boolean | null {
    return this.sdk && this.capabilities.rewarded ? null : false;
  }

  protected sdkLoadingFinished(): void {
    this.sdk?.game.loadingStop?.();
  }

  protected sdkGameplayStart(): void {
    this.sdk?.game.gameplayStart();
  }

  protected sdkGameplayStop(): void {
    this.sdk?.game.gameplayStop();
  }

  protected async sdkCommercialBreak(onStart: () => void): Promise<void> {
    await this.requestAd('midgame', onStart);
  }

  protected sdkRewardedBreak(onStart: () => void): Promise<boolean> {
    return this.requestAd('rewarded', onStart);
  }

  /** `requestAd` à callbacks enveloppé en promesse : true seulement sur `adFinished` (une erreur, adblock compris, ne donne rien). */
  private requestAd(type: 'midgame' | 'rewarded', onStart: () => void): Promise<boolean> {
    const sdk = this.sdk;
    if (!sdk) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      let started = false;
      let done = false;
      const finish = (ok: boolean): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => {
        if (!started) finish(false);
      }, AD_START_TIMEOUT);
      sdk.ad.requestAd(type, {
        adStarted: () => {
          started = true;
          onStart();
        },
        adFinished: () => finish(true),
        adError: (error) => {
          if (import.meta.env.DEV) log.info(`[crazygames] pub ${type} : ${String((error as { code?: string } | undefined)?.code ?? error)}`);
          finish(false);
        },
      });
    });
  }

  // `measure`, `shareableURL` : aucun équivalent dans le SDK CrazyGames (voir docs/PUBLISHERS.md § Analytics).
}
