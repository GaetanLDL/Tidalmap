# Tidalmap
afficher la marée sur les cartes

Interactive tide map for Île Renote, Trégastel, France. The interface is in French.

Run `python3 make.py` and open `index.html` in a browser. The repository includes all 25 encoded terrain grids for Litto3D block 0220_6880. The portable HTML embeds these grids and works offline.

- Drag to pan, pinch or scroll to zoom around the pointer. Double-click zooms in, Shift + double-click zooms out.
- Press F to toggle fullscreen, Escape to leave, Home to reset. Arrow keys move the map. The map toolbar includes playback, zoom and reset.
- **Alentours** displays up to eight neighboring 5 km blocks. Where no terrain is installed, the browser requests static orthophotos directly from IGN Géoplateforme via WMS in Lambert-93. These photographs do not change with tide. Dark blue-gray margins mean no imagery is available. Gray inside a terrain block means missing elevation data.
- **Maintenant** uses Paris time, with one-second updates. The animation can advance by 1, 10 or 60 simulated seconds per frame.

## Adding terrain

Download adjacent [Shom / IGN Litto3D Bretagne](https://diffusion.shom.fr/donnees/altimetrie-littorale/litto-3d/litto3d-bretagne-2018-2021.html) archives where available. Expected grid identifiers from north to south are shown below.

| West | Center | East |
|---|---|---|
| 0215_6885 | 0220_6885 | 0225_6885 |
| 0215_6880 | 0220_6880 | 0225_6880 |
| 0215_6875 | 0220_6875 | 0225_6875 |

Extract the MNT1m ASCII grids for the center and all available neighbors into a directory. With Python 3, NumPy, Pillow and a C compiler on Linux, run

```sh
python3 build.py /path/to/extracted/grids
python3 make.py
```

Include all source grids together so the flood calculation crosses boundaries. The script writes blocks into tiles/, with signed east,south offsets for neighbors. A full nine-block build needs several GB of RAM. Only load trusted local data. The raw archives are excluded from Git.

## Model and sources

Terrain from Litto3D Bretagne, Shom / IGN, distribution dated 2023-10-11, 1 m resolution, Lambert-93 / IGN69. Flood connectivity uses four neighbors from the north, west and east edges of the mosaic. The renderer uses centimetre flood thresholds. One water level is applied across the map. Retention is approximate. Currents and wave run-up are omitted. Do not use for navigation, crossing times or flood safety.

The default offline harmonic model covers 2020–2035. See [sources, validation and rebuild](analysis/tides/README.md). Height and vertical rate are computed at the selected second. The Roscoff comparison uses independent Roscoff predictions and raw REFMAR measurements for that station only.

The optional historical cosine table covers 23 December 2026 05:25 through 29 December 2026 22:41 Paris time. Local extrema from [Ploumanac’h](https://camonte.fr/ploumanac-h) are cosine-interpolated and reduced by 5.05 m to IGN69. Tide data provided by [api-maree.fr](https://api-maree.fr/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), calculated from Ifremer / PREVIMER harmonic components (CC BY) and calibrated using REFMAR observations (Shom and partners, Licence Ouverte 2.0, July 2026).

The optional weather mode uses [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) where available (CC BY). The hourly sea level model uses an approximate +0.45 m offset to local IGN69. These are interpolated estimates, not measured water levels. Without data the map shows terrain only until a manual level is selected.

## Verification

Run `node check.cjs` for gesture and clock checks. Run `./check.sh` after building for a Firefox screenshot in view.png. Set FIREFOX to override the executable.

## Publishing

The project owner can run `./publish.sh` with an authenticated GitHub CLI to create the private GaetanLDL/Tidalmap repository if needed and push main without force.

### Progressive basin filling

The default rendering uses a separate spill.png per block. A second traversal across the connected grid assigns an illustrative cost of 0.25 mm of equivalent tide rise per metre traveled beyond a sill, capped at 51 cm. Water fades in over another 10 cm. Falling water reverses that effect. Missing terrain can hide channels and change the route. Disable “Remplissage progressif des bassins” to compare the static thresholds. The visual timing is not a hydraulic prediction.

### Retained water

Retention defaults to on with a 5 cm minimum and zero drainage. The high water must exceed the outlet and retained depth must strictly exceed the chosen minimum. Set 0 cm to include any positive residual depth. The water mask stores the escape threshold at centimetre precision. A high tide must exceed the escape threshold. After filling, the pool remains at its outlet when the sea recedes. By default, “Entre deux pleines mers” considers only sills overtopped by the latest high. When the following high is lower, the retention ceiling decreases linearly in elapsed UTC time between the two heights. Otherwise it holds at the last high. Local spill height and drainage can further limit the retained surface. This is a scenario assumption, not a physical prediction. Disable the option to preserve earlier filling events. Manual and imposed heights bypass this rule. The harmonic model uses the previous two UTC days plus the current day for retention, sampled every five minutes. Other modes use the available table or marine forecast. A manual peak can represent earlier filling. Missing terrain may create artificial barriers.

Positive drainage is a uniform loss in cm/h from the last descending threshold crossing. Manual mode carries the highest known level forward and assumes no elapsed time unless a peak and duration are supplied. This is a simplified retention model.

### Frame rate and resolution

Expand **Fluidité et résolution**. Adaptive rendering is enabled by default with a target of 20 FPS and a 1,920 px long-edge cap. During playback and gestures the viewer estimates cost per rendered pixel, reserves 25% of each frame for other work and adjusts the pixel budget in steps. Zoom, the 1 m terrain spacing, and screen dimensions limit unnecessary sampling. Playback caches terrain samples by view and grid level, and uses a separate pixel budget for movement. When paused it restores useful detail. Uncheck automatic resolution to fix the long edge at the slider value.

The map displays internal render dimensions and measured redraw FPS during continuous movement. FPS is a target, not a guarantee. A higher playback target advances more simulated time each second at the same tide step. Live clock synchronization remains once per second.

### Multiresolution

The source is the Shom / IGN 1 m MNT, with elevations encoded to centimetres (the finest spacing found in this block). The browser builds 2, 4 and 8 m overview grids from aligned 2 × 2 groups. Each group uses a valid sample nearest the mean height, its spill threshold and its travel mask, plus average hillshade. Groups with fewer than two valid cells are masked. Overview grids can hide small rocks or pools. No extra detail is synthesized below one metre.

The renderer chooses the largest spacing no greater than the metres per rendered pixel, down to 1 m. The status shows the active spacing. “Forcer la grille de 1 m” bypasses the overview grids, though the viewport can still undersample terrain. Hovering reads the original 1 m cell in all modes. The full-resolution flood calculation runs before overview selection. Rebuild any additional blocks using the current build.py before packaging.

### Shoreline

“Lisser le trait de côte” blends mixed wet/dry edges with a 1–6 px adjustable radius (default 3 px). The optional “Ajouter un fin liseré sombre” accent is off by default. It operates on a separate image, leaves the underlying grid and model intact, and skips missing-data boundaries. During navigation the filter pauses until the view settles.
