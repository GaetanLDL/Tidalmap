# Reconstruction harmonique

Les coefficients nécessaires au navigateur sont déjà dans le fichier harmonics.json du projet. Pour reproduire le calcul, utiliser Python 3.13, UTide 0.4.0, NumPy et SciPy depuis ce répertoire.

1. Exécuter `python fetch.py` pour la maille [177,207] du [modèle Ifremer MARC MANW250](https://tds1.ifremer.fr/thredds/dodsC/MARC-MANW250-L1_MARS2D-FOR_FULL_TIME_SERIE.html), 48,844991° N et 3,508292° O. Les requêtes OPeNDAP partent des indices de l’agrégation disponibles le 24 décembre 2026. Vérifier la période effective dans les horodatages UTC retournés si cette agrégation évolue.
2. Exécuter `python validate.py` pour le lot de contrôle de décembre, puis `python gauges.py` pour les observations horaires validées de Roscoff en 2025 ([REFMAR, station 54, source 4](https://services.data.shom.fr/support/en/services/refmar)).
3. Exécuter `python fit.py`. Examiner les résidus, puis copier harmonics.json à la racine du projet et relancer make.py.

Pour Renote, on ajuste 35 composantes à 4 726 valeurs du modèle entre novembre 2025 et novembre 2026, échantillonnées toutes les deux heures. La différence XE − DELTA_XE sert d’approximation de la composante de marée. La moyenne estimée est remplacée par +0,45 m IGN69 (niveau moyen 5,50 m moins zéro IGN69 à 5,05 m au-dessus du zéro hydrographique, [étude de Perros-Guirec, p. 118–119](https://www.cotes-darmor.gouv.fr/contenu/telechargement/70803/585529/file/Eval_Env-IndD_Tome1_1-2.pdf#page=119)). Ce rattachement est approximatif. Pour Roscoff, ajustement indépendant de 37 composantes et de la moyenne sur 8 490 mesures.

UTide fournit les facteurs astronomiques. Après retrait de la rotation rapide, on interpole les enveloppes complexes hebdomadaires et on réintroduit la rotation à l’instant UTC demandé. La dérivée analytique inclut la variation de l'enveloppe. Les prédictions éloignées de la période d’ajustement sont des extrapolations.

Contrôles du 24 décembre 2026 avec la version navigateur : écart quadratique moyen de 7,9 cm sur les 276 points Ifremer réservés du 1 au 23 décembre (même modèle, sans validation du zéro vertical). Écarts absolus moyens sur les 27 extrêmes de la table de Ploumanac’h du 23 au 29 décembre : 2,36 min et 22,2 cm. Aucune de ces comparaisons ne mesure l’erreur face à la mer réelle à Renote.

## Pleubian · 0250_6880

Le point Ifremer [194,325] se situe à 48,883292° N, 3,110738° O. Le niveau moyen de Port-Béni est utilisé sur toute la dalle. Les [références altimétriques maritimes du Shom](https://services.data.shom.fr/INSPIRE/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=RAM_BDD_WLD_WGS84G_WFS:ram_3857&outputFormat=application/json) donnent NM = 5,70 m au-dessus du zéro hydrographique et ZH = −5,274 m IGN69. Leur somme vaut +0,426 m IGN69. Ce transfert est approximatif, en particulier dans les chenaux.

Depuis ce répertoire, après génération du fichier principal Renote et Roscoff, utiliser un cache séparé pour Pleubian.

```sh
mkdir -p pleubian
cd pleubian
ROW=194 COL=325 python ../fetch.py
ROW=194 COL=325 python ../validate.py
python ../fit.py --pleubian
cd ../../..
node analysis/tides/peak.cjs
```

Le dernier script recherche le maximum de chaque série entre 2020 et 2035 pour le masque IGN dans terrain.js. Vérifier les dates des fichiers récupérés avant chaque ajustement. Les indices temporels du serveur peuvent évoluer.

Pour Pleubian, l’ajustement des 35 composantes utilise 4 726 valeurs de novembre 2025 à novembre 2026. L’écart quadratique moyen sur les 276 points réservés de décembre 2026 est de 9,2 cm relativement au modèle Ifremer. Ce contrôle ne mesure ni les erreurs du modèle océanographique, ni celles du rattachement à IGN69.

### Trébeurden – Île Milliau

Pour Milliau, utiliser le point MANW250 (ligne 144, colonne 175) à
48,770642° N et 3,616103° O et lancer `fit.py --milliau` avec les séries
du point. Le niveau moyen de Trébeurden (RAM du Shom) vaut
5,480 − 5,043 = 0,437 m IGN69. L’ajustement porte sur 4 726 échantillons
de novembre 2025 à novembre 2026. La comparaison de décembre 2026
porte sur le même modèle, sans validation par des observations locales.

### Penvénan – Port-Blanc

Utiliser la maille MANW250 [181,263] à 48,854003° N et 3,319622° O,
puis lancer `fit.py --portblanc` dans le répertoire des séries du point.
Le niveau moyen de Tréguier (RAM du Shom, 5,72 − 5,288 = 0,432 m IGN69)
est transféré à Port-Blanc sans validation locale. Sur les 276 points de
décembre 2026 exclus des 4 726 échantillons d’ajustement, l’écart
quadratique moyen au modèle Ifremer est de 9,7 cm. Ce contrôle ne
mesure pas l’écart à la mer réelle.

### Perros-Guirec – Île Tomé

Utiliser la maille MANW250 [174,230] à 48,838232° N et 3,430803° O
puis lancer `fit.py --perros` dans le répertoire des séries du point.
Le RAM du Shom à Perros-Guirec donne 5,52 − 4,989 = +0,531 m IGN69.
La station est commune aux quatre dalles. Après ajustement sur 4 726
échantillons, l’écart quadratique moyen sur les 276 points de contrôle de
décembre 2026 est de 9,1 cm par rapport au même modèle Ifremer.

### Île-Grande

Utiliser la maille MANW250 [162,181] à 48,811196° N et 3,595889° O,
puis lancer `fit.py --grande` dans le répertoire des séries du point.
Le niveau moyen de Trébeurden (RAM du Shom, 5,48 − 5,043 = 0,437 m IGN69)
est transféré aux deux dalles. Les coefficients sont propres à cette
maille, distincte de celle de Milliau.
Après ajustement sur 4 726 échantillons, l’écart quadratique moyen sur les
276 points de contrôle de décembre 2026 est de 8,3 cm par rapport au même
modèle Ifremer, sans validation par des observations locales.
