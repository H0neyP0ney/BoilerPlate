# Éditeurs (Poki, CrazyGames…) : une abstraction, un build par éditeur

Le jeu ne parle plus à « Poki » mais à un **éditeur** (`Publisher`, `packages/engine/src/publisher/`), choisi **à la compilation**. On peut sortir le même jeu sur Poki et sur CrazyGames, et passer de l'un à l'autre à la demande, sans rien perdre des fonctions Poki (multi, analytics, pubs).

## Choisir l'éditeur d'un build

`VITE_PUBLISHER` (`poki` par défaut, `crazygames`, `none`) et `VITE_SDK_URL` (script du SDK, injecté dans `index.html`) viennent des fichiers d'environnement de `games/xiao-swarm/` : `.env` (Poki, défaut : dev, simulations, build normal) et `.env.crazygames` (surcharge, chargé par `--mode crazygames`). Le choix ne peut pas se faire à l'exécution : le script du SDK change dans le HTML, et charger le SDK d'un autre éditeur serait une requête externe interdite. `import.meta.env` est remplacé statiquement : le code des autres éditeurs est **éliminé** du build.

| | Poki | CrazyGames |
|---|---|---|
| Développer | `npm run dev` | `npm run dev:crazygames` (SDK en `environment: local` sur localhost : pubs remplacées par un texte, logs du SDK dans la console) |
| Build + zip | `npm run zip` (`poki-build.zip`, depuis `dist/`) | `npm run zip:crazygames` (`crazygames-build.zip`, depuis `dist-crazygames/`) |
| Build complet (typecheck, sims, zip) | `build-poki.bat` / `npm run build:poki` | `build-crazygames.bat` / `npm run build:crazygames` (`scripts/build-release.sh <éditeur> [--fast]`) |
| Aperçu dans Claude | config `swarm` / `swarm-preview` | config `swarm-crazygames` (port 5176) de `.claude/launch.json` |
| Budget de taille (`scripts/zip.mjs`) | 5 Mo initial / 8 Mo total | 20 Mo (page d'accueil mobile) / 50 Mo initial / 250 Mo total / 1 500 fichiers |

`npm run deploy` (FTP de test) construit toujours la version Poki.

## `Publisher` et capacités

Interface : `Publisher.ts` ; logique commune (garde-fous des events de gameplay, pubs avec son et inputs coupés, `measureOnce`, paramètres d'URL) : `BasePublisher.ts` ; une classe par plateforme (`PokiPublisher`, `CrazyGamesPublisher`, `NullPublisher` = aucun SDK) ; `index.ts` exporte `publisher`. L'ancien nom `poki` reste un **alias** de `publisher` (`@xiao/engine`), donc le code existant n'a pas changé ; le nouveau code utilise `publisher`.

Le jeu n'a jamais `if (poki)` : il lit `publisher.capabilities` :

| Capacité | Poki | CrazyGames (Basic Launch) | Utilisée par |
|---|---|---|---|
| `multiplayer` | oui | **non** | `TitleScene` (bouton Multiplayer absent, Solo centré), `online.ts` (`?net=` / `?room=` ignorés hors dev) |
| `rewarded` | oui | **non** | `GameScene` (`canRewardReroll`, `chestAd`, `canRevive` du revive par vidéo) : pas de bouton qui ne ferait rien |
| `ads` | oui | non | `GameScene.adBeforeNextGame` (interstitielle) |
| `analytics` | oui | non | informatif : `measure` est sans effet |
| `shareLinks` | oui | non | informatif (`shareableURL`) |

Le **Free Revive** (sans pub) et la version « test playtime » (`PLAYTIME_TEST`) ne dépendent pas de l'éditeur.

## Différences de comportement des pubs

- **Poki** : sans SDK (adblock, dev) ou avec `ADS_ENABLED = false` (`PokiPublisher.ts`), la récompense est **accordée** (le jeu reste jouable).
- **CrazyGames** : **jamais de récompense sans vidéo vue** (`adFinished` seulement ; `adError`, adblock, SDK absent ⇒ refus). Une demande de pub qui ne démarre pas en 10 s est abandonnée (jamais de jeu bloqué). Les pubs sont désactivées par la plateforme pendant le **Basic Launch** (erreur `adsDisabledBasicLaunch`) : d'où `ads` et `rewarded` à `false` (`CRAZYGAMES_CAPABILITIES`).

## Ajouter un éditeur

1. Classe dans `publisher/` qui étend `BasePublisher` : `id`, `capabilities`, `init`, `adsAvailable`, `rewardWithoutAd`, puis les appels SDK utiles (`sdkGameplayStart`, `sdkCommercialBreak`, `sdkRewardedBreak`…).
2. Un cas dans `publisher/index.ts` (`pick`).
3. `.env.<éditeur>` (`VITE_PUBLISHER`, `VITE_SDK_URL`), dossier de sortie dans `vite.config.ts`, entrée dans `PUBLISHERS` de `scripts/zip.mjs`, scripts `…:<éditeur>` dans `games/xiao-swarm/package.json`.

## CrazyGames : état et suite

**Fait (Basic Launch, solo)** : abstraction, adaptateur SDK v3 (`init`, `loadingStart/Stop`, `gameplayStart/Stop`), build et zip, Solo seul, pas de pub vidéo, contenu = version test playtime. Règles de la doc retenues : chemins relatifs, anglais par défaut, aucun bouton plein écran maison, `user-select: none` préfixé, jouable sans SDK.

**À faire pour le Full Launch** (une fois le jeu sélectionné) :
1. **Pubs** : `ads` et `rewarded` à `true` dans `CRAZYGAMES_CAPABILITIES`, puis appliquer leurs règles : pas de pub depuis un bouton de navigation, bouton de refus de même taille / police / couleur que celui d'acceptation, alternative sans pub au revive (ex. monnaie du jeu), message de récompense reçue, « réessaie plus tard » sur erreur, aucun bouton rewarded sur un écran de jeu actif (revoir le coffre à diamants), avis adblock sans popup, une seule offre après une mort (pas à chaque mort).
2. **Sauvegarde** : s'appuyer sur `SDK.data` (API calquée sur `localStorage`, 1 Mo, synchro cloud) au lieu de `localStorage` : `core/storage.ts` à backend interchangeable, migration des clés `xiao-swarm:*`, case « Progress Save » à la soumission.
3. **Analytics** : aucun équivalent de `measure` dans le SDK. Voir `docs/ANALYTICS.md` (piste : interface `Analytics` séparée avec sortie vide / console / collecteur HTTP, après réponse du support CrazyGames sur les requêtes externes).
4. **Multijoueur** : `NetlibTransport` (`@poki/netlib`, signalisation et TURN hébergés par Poki) ne marche plus tel quel hors Poki. Netlib se **self-héberge** (serveur de signalisation Go + coturn, `new Network(id, { signalingServer, stunServer, turnServer })`, ~5 €/mois) : un seul fichier à adapter (`transport/NetlibTransport.ts`, `online.ts`). Puis le flux CrazyGames : `updateRoom` / `inviteLink` / join listener, pseudos CrazyGames. Photon (partenaire cité) a été écarté : relais payant à la bande passante, trafic du jeu ≈ 2,4 Go par heure de partie à 4.
5. **Divers** : `reportGameCompletedPercentage`, `happytime`, tests dans leurs tailles d'iframe (907×510, 1216×684, 800×450…), audio iOS repris dans un geste utilisateur (`keepAudioUnlocked` le fait déjà).

À noter : `@poki/netlib` reste dans le build CrazyGames (code réseau inutilisé, quelques Ko) ; à retirer si on n'y rejoue jamais en ligne.
