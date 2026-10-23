import { CrazyGamesPublisher } from './CrazyGamesPublisher';
import { NullPublisher } from './NullPublisher';
import { PokiPublisher } from './PokiPublisher';
import type { Publisher } from './Publisher';

export { BasePublisher } from './BasePublisher';
export type { Publisher, PublisherCapabilities } from './Publisher';

/**
 * L'éditeur de CE build, choisi à la compilation par `VITE_PUBLISHER` (`poki` par défaut, `crazygames`, `none`) :
 * `vite build --mode crazygames` charge `.env.crazygames` (voir games/xiao-swarm/.env*). `import.meta.env` est remplacé
 * statiquement : les autres éditeurs sont éliminés du build. Le choix ne peut pas se faire à l'exécution, car le script
 * du SDK lui-même change dans le HTML (charger le SDK d'un autre éditeur serait une requête externe interdite).
 */
function pick(): Publisher {
  switch (import.meta.env.VITE_PUBLISHER) {
    case 'crazygames':
      return new CrazyGamesPublisher();
    case 'none':
      return new NullPublisher();
    default:
      return new PokiPublisher();
  }
}

export const publisher: Publisher = pick();
