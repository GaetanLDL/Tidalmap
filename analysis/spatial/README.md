# Marée spatiale locale

Le site et la version hors ligne utilisent le même catalogue
`analysis/spatial/manifest.json`. Les fichiers de ce catalogue se trouvent
dans le dossier `spatial` du dépôt Tidalmap-data. Après régénération,
mettre à jour le catalogue du site et celui du dépôt de données ensemble.
La carte ne contacte pas Ifremer pendant la lecture.

## Régénération

Utiliser un dossier de travail distinct, avec le dépôt de l’application dans
PYTHONPATH, Python 3, NumPy, SciPy, pyproj, libzstd, g++ et Node.js.
Depuis ce dossier, définir R comme chemin du dépôt, puis exécuter les commandes
suivantes en adaptant la source des dalles complémentaires indiquées dans le README principal.

```sh
export PYTHONPATH="$R"
python3 "$R/analysis/spatial/fetch.py"
python3 "$R/analysis/spatial/prepare.py" /chemin/vers/les/originaux/complementaires
g++ -std=c++17 -O3 "$R/analysis/interpolation/weights.cpp" -o nearest
./nearest <in >out
python3 "$R/analysis/spatial/pack.py"
mkdir -p "$R/../Tidalmap-data/spatial"
cp public/* "$R/../Tidalmap-data/spatial/"
cp public/manifest.json "$R/analysis/spatial/manifest.json"
cd "$R"
mkdir -p Tidalmap-data/spatial
cp ../Tidalmap-data/spatial/points-*.js Tidalmap-data/spatial/
python3 analysis/spatial/ranges.py
python3 make.py
```

Conserver le dossier spatial à côté des autres données de la page hors ligne.
Le cache de travail contient des réponses binaires DAP2. Vérifier les dates
effectives à chaque actualisation, les indices temporels peuvent changer.

## Modèle

Source [Ifremer MARC MANW250](https://tds1.ifremer.fr/thredds/dodsC/MARC-MANW250-L1_MARS2D-FOR_FULL_TIME_SERIE.html).
Le lot local comprend 832 instants entre les 7 novembre 2025 et 15 novembre
2026. Un instant incomplet a été écarté. La différence XE − DELTA_XE
approxime le signal de marée. Les 35 composantes sont ajustées ensemble par
moindres carrés avec une base astronomique commune issue de Renote. Un point
sur treize est réservé au contrôle. Les seuils de filtrage sont dans prepare.py.
Le niveau moyen du modèle est remplacé par une estimation IGN69 interpolée
par distance inverse au carré à partir des six références locales existantes.
Ce dernier calcul utilise la distance directe.

Le masque maritime est calculé avant découpage des 57 dalles sur une grille
de 8 m. Il admet les points accessibles à +8 m IGN69 et les lacunes reliées
au nord. Une recherche de Dijkstra multi-source sur huit voisins, sans
franchissement diagonal des coins terrestres, fournit quatre mailles. Sur
les terres en marge et les petites composantes sans quatre mailles, on
prolonge les poids de la cellule valide la plus proche. Cette extrapolation
peut franchir un obstacle. Les poids sont fixes, même à basse mer. Les
résolutions de 16 à 64 m reprennent le point représentatif du relief.

Les fichiers contiennent quatre indices et trois poids entiers sur 16 bits.
Le premier poids complète la somme à 65535. Les poids restent en mémoire
avec les aperçus visibles. Chaque image utilise les hauteurs et dérivées des
seules mailles concernées. Les pics de rétention sont approximés par nœud
avec trois points autour de chaque maximum au pas de 30 minutes. Les plafonds
et les hauteurs de pleine mer sont ensuite pondérés. Le drainage utilise
les passages à la baisse interpolés sur cette même série. La courbe centrale
et ses horaires proviennent de la somme harmonique pondérée au point retenu.

Ce modèle ne simule ni les débits fluviaux ni le temps de propagation dans
un chenal plus étroit que la maille. Les contrôles comparent la reconstruction
aux données du modèle, sans validation indépendante par des marégraphes locaux.

## Distances par la mer

Chaque aperçu optionnel contient la moyenne des distances des quatre mailles,
pondérée avec les poids entiers utilisés à l’affichage et arrondie au mètre.
Le bit de poids fort signale une extrapolation. Aux échelles de 16 à 64 m,
un octet supplémentaire identifie la cellule de 8 m sélectionnée pour le relief.
Au clic, le navigateur recherche des chemins minimaux équivalents sur le
masque maritime binaire, avec les mêmes coûts de 800 et 1 131 cm et la
même interdiction de franchir un coin terrestre. Plusieurs tracés peuvent
avoir la même longueur. La phase de la marée provient des séries harmoniques
interpolées et ne se déduit pas d’une vitesse de propagation uniforme.

## Déphasage lié au choix des trajets

Deux interpolations au même point utilisent les mêmes coefficients complexes
Ifremer. La référence choisit ses quatre mailles par distance euclidienne sur
la grille de 8 m, avec des poids normalisés en 1/d². Le calcul maritime utilise
les indices et poids quantifiés du rendu. Leurs jeux de mailles peuvent différer.

Pour M2, le signal est la partie réelle de C exp(iωt). L’écart en secondes
est −3600 arg(C_mer × conj(C_direct)) / ω, avec ω en radians par heure.
Un décalage positif indique un retard. La valeur arrondie à la seconde est
stockée avec un biais de 16384. Le bit de poids fort marque une extrapolation.
La carte sature à ±5 minutes, la valeur au point reste entière.

Pour la pleine mer sélectionnée, les deux séries de 35 composantes sont
reconstruites séparément. Le navigateur cherche la pleine mer maritime
la plus proche de l’heure choisie, puis la pleine mer directe correspondante
à moins de deux heures. L’écart est une sensibilité du modèle au choix de
distance et ne mesure pas un temps de transit physique de l’onde.
