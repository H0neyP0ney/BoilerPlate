import { BasePublisher } from './BasePublisher';
import type { PublisherCapabilities } from './Publisher';

/**
 * Aucun SDK : hébergement de test, itch.io, démo. Le jeu est entièrement jouable ; les « pubs » sont instantanées et la
 * récompense est accordée tout de suite. Choisi par `VITE_PUBLISHER=none`.
 */
export class NullPublisher extends BasePublisher {
  readonly id = 'none' as const;
  readonly capabilities: PublisherCapabilities = { multiplayer: true, ads: false, rewarded: true, analytics: false, shareLinks: false };

  async init(): Promise<void> {}

  protected adsAvailable(): boolean {
    return false;
  }

  protected rewardWithoutAd(): boolean | null {
    return true;
  }
}
