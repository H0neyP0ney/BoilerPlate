# Carte de progression (ProgressMapScreen) : remplacer les assets

L'écran : `games/xiao-swarm/src/scenes/ProgressMapScene.ts`. Les données : `src/data/progressMap.ts`. Le composant générique : `packages/engine/src/ui/ProgressMap.ts`.

Il y a deux calques :
- le **fond**, une seule image recadrée pour couvrir l'écran, en paysage comme en portrait ;
- le **calque des nœuds**. Le chemin en pointillés y est tracé par le code, avec un visuel par nœud et par état. Ce calque est mis à l'échelle et centré dans la zone libre de l'écran.

## Règle : même nom = remplacé

Tous les assets sont dans `games/xiao-swarm/public/assets/ui/map/`, avec des **noms fixes**. Pour remplacer un provisoire, on dépose le vrai fichier **sous le même nom**. Aucun code à toucher.

Le script des provisoires (`python tools/slice-progress-map.py`) **n'écrase jamais un fichier présent**, on peut donc le relancer sans risque. Pour revenir au provisoire d'un fichier :

```
python tools/slice-progress-map.py --force node_3_done.png
```

`--force` seul refait tous les provisoires et écrase donc les vrais fichiers. À éviter.

| Fichier | Contenu | Conseils |
|---|---|---|
| `bg.webp` | fond **sans chemin ni nœuds ni boutons** | 16:9 conseillé (1672 × 941 aujourd'hui) ; le centre (`MAP_BG_FOCUS`) reste visible en portrait, donc rien d'important sur les bords gauche et droit |
| `node_<n>_done.png` | niveau terminé (`n` = 1 à 10, 10 = boss) | fond transparent ; coche comprise dans l'image |
| `node_<n>_current.png` | niveau en cours (le prochain à jouer) | le code ajoute un halo jaune qui pulse et la flèche |
| `node_<n>_locked.png` | niveau verrouillé | gris + cadenas compris dans l'image |
| `nav_frame.png`, `nav_frame_active.png` | cadre d'onglet de la barre du bas (vide), cadre de l'onglet actif (orange) | sans icône ni texte (posés par le code, libellés traduits) |
| `nav_icon_<armory|upgrades|progress|multi|outfit>.png` | icônes des onglets | fond transparent |
| `arrow.png` | flèche au-dessus du niveau en cours | pointe vers le bas, accrochée par son bas |
| `btn_back.png`, `coin_panel.png`, `btn_shop.png`, `btn_upgrades.png` | boutons | **sans texte** (libellés et nombre de pièces écrits par le code, traduits) |

Un fond en PNG ou en JPG marche aussi. Il faut alors changer son `url` dans `src/assets/manifest.ts` (`ui_map_bg`) et dans `src/assets/packTable.ts`, ou le convertir en `bg.webp`.

## État actuel (04/11)

- **Vrais assets** :
  - g.webp, converti de rt-src/progress_map_bg.png ;
  - nœuds 1 à 9, découpés de la planche rt-src/progress_map_nodes.png par python tools/slice-map-nodes.py.
- Comment marche la découpe :
  - la planche est sur **fond noir**, avec des contours noirs : la découpe retrouve chaque pastille par sa partie claire, puis lui rend son contour ;
  - les cases de la planche sont des bornes fixes, en tête du script ;
  - les socles vierges servent aux nœuds 2, 5 et 8, et le numéro est écrit par le script ;
  - le socle doré du niveau 3 est recoloré en bleu par le script (états fait et en cours ; l'œuf garde ses couleurs) : règles `RECOLOR` en tête du script ;
  - le script affiche l'nchor de chaque nœud, à reporter dans MAP_NODES.
- **Provisoires** : le boss (
ode_10_*, absent de la planche), la flèche et les quatre boutons.
- Une nouvelle planche au même format : on la remplace dans rt-src/, on relance python tools/slice-map-nodes.py, puis on reporte les accroches affichées.

## Caler un nouveau visuel de nœud

Chaque image de nœud est posée par **le centre de son socle**. C'est là que se trouvent le point du nœud, le chemin, le halo et la zone de clic. Si la nouvelle image n'a pas le même cadrage que la provisoire, on règle `MAP_NODES` dans `src/data/progressMap.ts` :

- `anchor` : position du centre du socle **dans l'image**, en fractions de sa largeur et de sa hauteur. `{ x: 0.5, y: 0.7 }` veut dire au milieu, à 70 % de la hauteur, comme pour un socle surmonté d'une icône.
- `scale` : échelle de l'image de ce nœud. `MAP_NODE_SCALE` multiplie tous les nœuds d'un coup, pratique si toute la planche est à une autre résolution.
- `x`, `y` : position du nœud sur le calque. Les unités sont les pixels de la maquette paysage ; seules les positions relatives comptent.
- `r`, `clickDy` : zone de clic et halo de survol, centrés sur `y + clickDy`.
- `halo` : taille du halo jaune du niveau en cours.
- `markerY` : bas de la flèche.

Les trois états d'un même nœud partagent `anchor` et `scale` : garder le **même cadrage** pour `done`, `current` et `locked`.

**Aide au calage** : `?mapdebug=1` (en dev ou avec `?debug=1`) dessine plusieurs repères :
- les zones de clic, en rouge ;
- le centre de chaque socle, en croix verte (là où doit tomber le centre du socle de l'image) ;
- l'emprise du calque, en magenta.

Exemple d'URL : `http://localhost:5173/?ptest=0&maplevel=4&mapdebug=1`.

## Réglages visuels faits par le code

Tous ces réglages sont dans `src/data/progressMap.ts`, sauf indication contraire :
- **Survol** (souris, niveaux débloqués) : lueur blanc-jaune qui **épouse le contour de la pastille**, léger grossissement (×1,06) et curseur main. La lueur est calculée au chargement depuis l'image du nœud (`silhouetteGlow` de l'engine) : une pastille remplacée a donc automatiquement la bonne lueur. Réglage : `MAP_HOVER` (couleur, `blur` = étalement en px de l'image, `strength` = densité).
- **Chemin conquis** : les tronçons qui partent d'un niveau terminé sont un **trait bleu plein**, les autres des pointillés bleus. Réglage : `MAP_PATH` (`doneSolid`, couleurs).
- **Chemin en pointillés** : couleurs dans `MAP_PATH` ; épaisseur et longueur des tirets via l'option `path` de `ProgressMap` (valeurs par défaut dans le composant).
- **Recadrage du fond** : `MAP_BG_FOCUS`.

## Tests

- `?ptest=0` : la version test playtime coupe les menus.
- `?maplevel=N` : N niveaux débloqués.
- `?unlockall=1` : tous les niveaux débloqués.
- `?mapdebug=1` : repères de calage.
