# Chenaux expérimentaux

Chaque fichier contient les lignes du Plan IGN, les profils estimés sur le relief Litto3D (Shom et IGN) et les lignes OpenStreetMap. Les coordonnées en mètres partent du coin nord-ouest de la dalle de référence Lambert-93, vers l’est et le sud.

- Les lignes sont des couples [type, points]. Le type 1 signale un cours temporaire pour l’IGN et un passage souterrain pour OSM.
- Chaque trajet contient un indicateur de cours temporaire, ses points et, le cas échéant, l’identifiant du chemin OSM source.
- Chaque point contient x, y, l’altitude en cm IGN69, le seuil de connexion en cm au-dessus de −6 m et, pour les profils à 1 m, des groupes [dx, dy, hauteur à franchir en cm, seuil de connexion].
- À la Pointe, le seuil OSM 385426446 sert de repère de départ. Le tracé aval suit les points bas du relief à 1 m. Les tracés proposés ne constituent ni un relevé de débit ni une observation d’eau douce.

Renote, Pleubian–Laneros et Paimpol utilisent également les données [© contributeurs OpenStreetMap](https://www.openstreetmap.org/copyright) du 26 décembre 2026. Les bases dérivées sont disponibles dans ce répertoire sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les tracés OSM et leurs profils couvrent Renote, Pleubian–Laneros et la baie de Paimpol. Les 15 profils de Laneros à 1 m remplacent dix anciens tracés à 4 m.

À Paimpol, 21 profils à 1 m remplacent 13 tracés à 4 m. La valeur `lagoon` identifie le trajet possible du trop-plein de Poulafret, déduit du relief indépendamment des tracés IGN et OSM. Le passage du Quinic dans les bassins du port reste indéterminé.

### Trébeurden – Île Milliau

`0215_6875.json` couvre les dalles 0210_6875 et 0215_6875 avec une origine
en Lambert-93 à (215000, 6875000). Les 69 tracés IGN et 33 tracés
OpenStreetMap sont complétés par cinq profils de chenaux estimés sur
le relief Litto3D. Ces profils ne mesurent pas un débit.

### Penvénan – Port-Blanc

`0235_6880.json` couvre les dalles 0230_6880, 0235_6880, 0240_6880,
0235_6885 et 0240_6885 avec une origine
en Lambert-93 à (235000, 6880000). Il contient 306 tracés IGN, 80 tracés
OpenStreetMap et seize profils de chenaux estimés sur le relief Litto3D.

### Perros-Guirec

`0225_6880.json` couvre les dalles 0225_6880, 0230_6880, 0225_6875 et
0230_6875 avec une origine Lambert-93 à (225000, 6880000). Les 460 tracés
IGN et les 102 tracés OpenStreetMap sont complétés par 12 profils de
chenaux estimés sur le relief Litto3D.

### Île-Grande

`0215_6880.json` couvre les dalles 0210_6880 et 0215_6880, avec une
origine Lambert-93 à (215000, 6880000). Il contient 33 tracés IGN,
6 tracés OpenStreetMap et 14 profils de chenaux estimés sur le relief
Litto3D. La couverture du relief est partielle au large, surtout à l’ouest.
