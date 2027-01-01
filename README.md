# Tidalmap
[Ouvrir la carte interactive](https://gaetanldl.github.io/Tidalmap/) · [Télécharger la carte hors ligne (ZIP)](https://github.com/GaetanLDL/Tidalmap/releases/latest/download/Tregastel-partage.zip)

Décompressez tout le ZIP, gardez le dossier `Tidalmap-data` à côté de la page, puis ouvrez `Tregastel.html` dans un navigateur. Les photos et le plan IGN, les observations et le modèle météo nécessitent Internet. Simulation indicative, hors navigation.

Interactive tide map of the coast from the Bay of Lannion to Plouézec, France. The interface is in French.

Run `python3 make.py --site` and serve `site/` with `python3 -m http.server -d site` to use the published terrain. For offline builds, first run `git clone --depth 1 https://github.com/GaetanLDL/Tidalmap-data.git ../Tidalmap-data` or set `TIDALMAP_TILES` to the checkout’s tiles directory. Run `python3 make.py` and open `index.html` in a browser. The [data repository](https://github.com/GaetanLDL/Tidalmap-data) includes one Litto3D block for Renote (0220_6880) and a 29-block Pleubian mosaic spanning 30 × 30 km with 542 supplied 1 km grids. Keep the offline data directory next to the HTML. Startup loads one overview per tile in the selected zone. The shared Pleubian mosaic starts at 8 m and loads finer data on demand. Switching zones keeps only overlapping tiles in memory. Failed overviews are retried automatically and can be requested again with Réessayer. Zooming loads visible 1 km grids, with up to 64 cached. The desktop viewer stays at 4 m when a finer view would exceed this budget. Phones start with 8 m overviews, load 4 m blocks and 1 m grids on demand and cache up to 16 detailed images. Their initial rendering limit is 1024 px and can be changed under Affichage.

- The initial view fits the entire coastline. Former area links open this same map.
- Drag to pan, pinch or scroll to zoom around the pointer. Double-click zooms in, Shift + double-click zooms out.
- On a phone, drag with one finger and pinch with two. Tap the play button on the map to start or pause. In full screen, drag the 24-hour slider to change time or tap the arrows at its ends to step by one day. Tap the time in the map readout to return to the current date and time. A green dot indicates live mode.
- Press F to toggle fullscreen, Escape to leave, and Space to play or pause. Arrow keys move the map.
- Zooming out reveals neighbouring blocks. Where no terrain is installed, the browser requests static orthophotos directly from IGN Géoplateforme via WMS in Lambert-93. These photographs do not change with tide. Dark blue-gray margins mean no imagery is available. Gray inside a terrain block means missing elevation data.
- **Maintenant** uses Paris time, with one-second updates. Hidden tabs suspend animation, live updates and rendering. Playback resumes at the last simulation time. Live mode catches up to the current time on return.

## Adding terrain

Download adjacent [Shom / IGN Litto3D Bretagne](https://diffusion.shom.fr/donnees/altimetrie-littorale/litto3d-bretagne-2018-2021.html) archives where available. Expected grid identifiers from north to south are shown below.

| West | Center | East |
|---|---|---|
| 0215_6885 | 0220_6885 | 0225_6885 |
| 0215_6880 | 0220_6880 | 0225_6880 |
| 0215_6875 | 0220_6875 | 0225_6875 |

Extract the MNT1m ASCII grids for the center and all available neighbors into a directory. With Python 3, NumPy, Pillow, libzstd and a C++17 compiler on Linux, run

```sh
python3 build.py /path/to/extracted/grids
python3 build.py --origin 0250_6880 /path/to/pleubian/{0240,0245,0250,0255,0260}_{6870,6875,6880,6885,6890} /path/to/pleubian/{0235_6875,0235_6870,0245_6865,0250_6865}
python3 make.py
```

Include all source grids together so the flood calculation crosses boundaries. The script writes blocks into ../Tidalmap-data/tiles/ by default, with signed east,south offsets for neighbors. The flood runs on one signed 16-bit grid with a queue of frontier indices. Temporary terrain arrays are cached on disk. Only load trusted local data. The raw archives are excluded from Git.

## Model and sources

Terrain from Litto3D Bretagne, Shom / IGN, distribution dated 2023-10-11, 1 m resolution, Lambert-93 / IGN69. Flood connectivity uses four neighbors from the north, west and east edges of the mosaic. At Pont Canada on the Jaudy, a local hydraulic opening connects the surveyed channel margins through the unsurveyed centre during flood calculation. Only missing cells in the Lambert-93 window 243350 ≤ X < 243440 and 6871730 < Y ≤ 6871840 can transmit flow under this assumption. They remain missing in the displayed terrain. The crossing contributes no additional sill, so downstream thresholds still apply. This is a connectivity assumption, not measured bathymetry. Run `python3 check_jaudy.py` after rebuilding the shared Pleubian mosaic.

The renderer uses centimetre flood thresholds. In harmonic mode, local sea levels use spatially interpolated Ifremer constituents. Retention is approximate. Currents and wave run-up are omitted. Do not use for navigation, crossing times or flood safety.

The default offline harmonic model covers 2020–2035. See [sources, validation and rebuild](analysis/tides/README.md). Height and vertical rate are computed at the selected second. The Roscoff comparison uses independent Roscoff predictions and raw REFMAR measurements for that station only.

The historical Renote reference table covers 23 December 2026 05:25 through 29 December 2026 22:41 Paris time. Local extrema from [Ploumanac’h](https://camonte.fr/ploumanac-h) are cosine-interpolated and reduced by 5.05 m to IGN69. Tide data provided by [api-maree.fr](https://api-maree.fr/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), calculated from Ifremer / PREVIMER harmonic components (CC BY) and calibrated using REFMAR observations (Shom and partners, Licence Ouverte 2.0, July 2026).

The optional weather mode uses [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) where available (CC BY). The hourly sea level model uses an approximate +0.45 m offset to local IGN69. These are interpolated estimates, not measured water levels. Without data the map shows terrain only until a manual level is selected.

### Trieux south of Lézardrieux

The four binary masks in `masks/trieux` are derived from Shom / IGN Litto3D Bretagne source rasters dated 2023-10-11 (Masque_Source, code 69). Only fictitious cells at −4.50 m IGN69 are hidden. The original flood calculation is retained. Regenerate these masks from the matching source rasters when updating the survey.

## Verification

Run `node check.cjs` for gesture and clock checks. Run `./check.sh` after building for a Firefox screenshot in view.png. Set FIREFOX to override the executable.

## Publishing

The online viewer revalidates the terrain catalog once per page load. When browser storage permits, it keeps up to 96 verified Zstandard grids in Cache Storage and fetches only missing or changed images. It falls back to normal HTTP loading if the catalog or storage is unavailable. This cache does not include IGN layers or replace the offline ZIP.

Each push to main tests and publishes only the website. Zstandard frames are served from https://gaetanldl.github.io/Tidalmap-data/tiles/ by a separate Pages workflow. Publish changes in the data repository first. For new coverage, update the block layout in make.py and the corresponding viewer configuration after deployment.

Run **Publish offline download** manually in GitHub Actions to refresh the latest ZIP from both repositories. Until then the link serves the last packaged version. Locally, use `python3 make.py --archive` for the ZIP or `python3 make.py --publish` for both builds. Extract the HTML and Tidalmap-data folder together.

### Retained water

Retention defaults to on with a 5 cm minimum and zero drainage. The high water must exceed the outlet and retained depth must strictly exceed the chosen minimum. Set 0 cm to include any positive residual depth. The water mask stores the escape threshold at centimetre precision. A high tide must exceed the escape threshold. After filling, the pool remains at its outlet when the sea recedes. By default, “Entre deux pleines mers” considers only sills overtopped by the latest high. When the following high is lower, the retention ceiling decreases linearly in elapsed UTC time between the two heights. Otherwise it holds at the last high. Local spill height and drainage can further limit the retained surface. This is a scenario assumption, not a physical prediction. Disable the option to preserve earlier filling events. Manual and imposed heights bypass this rule. The harmonic model uses the previous two UTC days plus the current day for retention, sampled every five minutes. Other modes use the available table or marine forecast. A manual peak can represent earlier filling. Missing terrain may create artificial barriers.

Positive drainage is a uniform loss in cm/h from the last descending threshold crossing. Manual mode carries the highest known level forward and assumes no elapsed time unless a peak and duration are supplied. This is a simplified retention model.

### Frame rate and resolution

Expand **Fluidité et résolution**. By default, playback and pause use the same 1,920 px long edge, even if the frame rate falls below the 30 FPS target. Adaptive rendering is optional. When enabled, during playback and gestures the viewer estimates cost per rendered pixel, reserves 25% of each frame for other work and adjusts the pixel budget in steps. Zoom, the 1 m terrain spacing, and screen dimensions limit unnecessary sampling. Playback caches terrain samples by view and grid level, and uses a separate pixel budget for movement. When paused it restores useful detail. Uncheck automatic resolution to fix the long edge at the slider value.

The map displays internal render dimensions and measured redraw FPS during continuous movement. FPS is a target, not a guarantee. A higher playback target advances more simulated time each second at the same tide step. Live clock synchronization remains once per second.

### Multiresolution

The Shom / IGN terrain stores centimetre heights and hydraulic sills.
The viewer selects 1, 2, 4, 8, 16, 32 or 64 m based on metres per rendered
pixel. The 64 m grid takes over at the geometric midpoint between 32 and
64 m (about 45.3 m per pixel). Finer levels retain their original thresholds.
The terrain probe uses the displayed grid. The browser derives 2 m
from 1 m detail, and requests the other levels directly. Coarser grids can
hide small rocks and pools. They do not change the underlying flood calculation.

Run `python3 pack_overviews.py` after generating `littoral.json` and before
regenerating the data catalogue. This generates `overviews.json` and three
Zstandard files per tile. The 16–64 m cells use the measured 8 m sample
nearest the mean height and its corresponding sill. Each file retains a
bit mask at 8 m spacing. Partial rows and columns at the east and south
edges are bounded by the 5 km tile.

The viewer loads visible tiles first. Its buffer extends 12% of the shorter
viewport dimension, between 200 and 1500 metres. New high-resolution grids
are requested only inside the viewport. Previously visited detail can be
kept within this buffer. Grids outside it are released from the renderer.
The browser's persistent cache is managed separately.

### Shoreline

“Résolution du trait de côte” controls edge supersampling. At ×2, ×4 (default) or ×8, a mixed pixel is sampled on a 2×2, 4×4 or 8×8 grid. The renderer interpolates signed depths from the visible grid using the tide or retained water level and respects the wet/dry classification at cell centres. The result changes colour coverage only. It cannot recover details lost in the overview grid. At ×1, smoothing is disabled. The optional rim remains available on the dry side. Both modes skip missing-data boundaries and pause during navigation. The optional dark rim is off by default.

### Incremental rendering and WebGL 2

The renderer indexes visible samples in 32 × 32 pixel blocks. It tracks the lowest sea connection and the range of possible retention thresholds in each block. During animation it refreshes potentially affected blocks and neighbouring pixels needed by the shoreline filter. A change of viewpoint, grid, rendering backend or shoreline style invalidates the cache.

Hardware WebGL 2 is enabled by default. The GPU applies the water palette, wet/dry classification, shoreline supersampling and optional rim. The CPU still computes harmonic tides and retained water levels. The map shows the active backend. Disable “Accélération GPU” under “Affichage → Fluidité et résolution” to compare the CPU path. The viewer falls back to CPU when no suitable context is available or the context is lost. Small colour rounding differences between backends are possible.


### Terrain compression

Each .zst frame contains four byte planes (low then high for elevation, low then high for spill residual). Both fields use row-wise 16-bit zigzag deltas. Elevation is in centimetres offset by 32768, with 65535 reserved for gaps. The residual is relative to elevation minus 32168 clamped to 0–1401. A spill value from 0 to 1400 represents −6 to +8 m IGN69. Higher codes are outside the flood graph. Regenerate the full frames, cropped grids, overviews and spatial weights together when changing this range. Use terrain-worker-v4.js with these grids. See terrain_codec.py for the reference encoder and decoder. A worker reconstructs hillshade from the current grid and transfers the decoded buffers to the viewer. Overview shading may differ from earlier PNGs. The portable build embeds the same worker and decoder for file URLs.

The vendored JavaScript and WebAssembly files come from @bokuweb/zstd-wasm 0.0.28 (dist/web). License notices are included in the worker.

### Baie de Lannion – Plouézec

La carte unique réunit les 55 dalles retenues à partir de 57 emprises
distinctes. Les dalles 0235_6875 et 0220_6865 sont hors masque. La marée harmonique est
interpolée localement avec les données Ifremer. Pleubian sert de référence
de secours. Les courbes d’isoaltitude et les tests en boucle se règlent
sous la carte.

Le découpage est permanent. Les seuils de connexion sont calculés avant le
découpage. Chaque cellule de 8 m contenant un point mesuré relié à la mer
à +8 m IGN69 ou moins est conservée, puis la marge de 200 m est appliquée
sur la mosaïque. Le découpage va jusqu’aux limites des dalles disponibles,
sans coupure à Bihit ni à Bilfot. Seul le lot Litto3D Bretagne 2018–2021 est
utilisé. Il ne couvre pas la pointe du Corbeau à Locquirec. Le masque conserve
les fonds mesurés et les estrans, y compris autour des îles.
Pour conserver le relief des îles et des points isolés, le découpage
réintègre les cellules mesurées des secteurs entièrement entourés par
cette marge, même à cheval sur plusieurs dalles. Les lacunes du levé
restent sans altitude.

Le dépôt de données ne contient que les grilles nécessaires à l’affichage.
Conserver les grilles complètes hors du dépôt pour recalculer le découpage.
Pour le régénérer, utiliser une copie de travail des originaux comme
`TIDALMAP_TILES` et transférer uniquement les fichiers référencés dans
`littoral.json` et `overviews.json` vers le dépôt de données.

Pour compléter les sources de `mosaics.py`, extraire les MNT 1 m IGN69
des dalles 0210, 0215, 0220, 0225, 0230 sur la rangée 6885 et des mêmes
dalles sauf 0215 sur la rangée 6890. Pour chaque dalle supplémentaire,
exécuter `TIDALMAP_TILES=/chemin/supplement python3 build.py --origin 0220_6885 /chemin/0220_6885`
en adaptant son identifiant.

Pour le sud-ouest, exécuter une seule fois la commande suivante avec
les huit dossiers extraits du lot Bretagne 2018–2021, afin de calculer
les connexions hydrauliques communes avant découpage.

```sh
TIDALMAP_TILES=/chemin/supplement python3 build.py --origin 0210_6870 \
  0210_6870 0215_6870 0220_6870 0225_6870 0220_6875 \
  0210_6865 0215_6865 0220_6865
```

Puis exécuter
`python3 pack_littoral.py /chemin/supplement` avec NumPy et SciPy.
Le fichier `littoral.json` référence chaque grille partagée une fois,
les grilles partielles sous `tiles/0210_6890` et les grilles entièrement
conservées à leur emplacement original. Les entrées nulles ne déclenchent
aucune requête. Régénérer les vues de 16 à 64 m avec
`python3 pack_overviews.py`.
Régénérer le catalogue des données et la page avec
`catalog.py` et `make.py` après toute modification.

### Ancien découpage du Jaudy (archive technique)

Le masque spécifique du Jaudy part de chaque cellule de 8 m contenant au moins
un point mesuré à 1 m dont le seuil de connexion est inférieur ou égal
à +8 m IGN69. Il ajoute une marge de 200 m par distance euclidienne.
Après ajout de la marge, seule la composante connexe du Jaudy est
retenue (huit voisins par cellule, point de départ Lambert-93 à
244500, 6875000). Sur 0240_6885, la limite ouest avant ajout de la marge
suit le méridien de grille de la pointe du Château (X = 243860 m).
L’anse de Gouermel est ainsi exclue de la simulation.
Les seuils sont calculés avant le découpage sur la mosaïque complète.
Le même masque à 8 m s’applique aux sept résolutions. Les aperçus à
8 et 4 m sont découpés avant compression. À 1 m, les grilles de 1 km
entièrement incluses sont réutilisées, les grilles partielles sont
découpées et les autres sont ignorées. La grille à 2 m est dérivée
de celle à 1 m. Le décodeur utilise des tableaux temporaires rectangulaires
puis conserve les cellules utiles et un index par blocs de 8 m.

### Recalcul des seuils sur la côte entière

Pour actualiser les seuils en gardant exactement le découpage existant,
utiliser les grilles complètes à 1 m produites par le prétraitement, avec
les dossiers attendus par `pack_littoral.sources`. Le dépôt de diffusion
ne contient que les grilles découpées et ne suffit pas pour ce calcul.

```bash
TIDALMAP_TILES=/chemin/grilles-completes python3 coast_flood.py /chemin/extra ../Tidalmap-data/tiles /chemin/travail
TIDALMAP_TILES=/chemin/travail/tiles python3 audit_seams.py
```

Le calcul utilise une grille de 55 000 × 30 000 points, soit 3,3 Go pour
les seuils seuls. Les 57 dalles partagent un seul calcul de connexion à
quatre voisins. Les grilles de diffusion sont écrites dans le dossier
de travail. L’audit vérifie que chaque cellule de bord peut être atteinte
au plus tard au maximum de son altitude et du seuil de sa voisine.
Les lignes avant le bilan indiquent les écarts par jonction de 1 km.
Le contrôle exclut les données absentes et les niveaux au-dessus de +8 m.
