# Chenaux expérimentaux

Chaque fichier contient les lignes du Plan IGN, les profils estimés sur le relief Litto3D (Shom et IGN) et les lignes OpenStreetMap. Les coordonnées en mètres partent du coin nord-ouest de la dalle de référence Lambert-93, vers l’est et le sud.

- Les lignes sont des couples [type, points]. Le type 1 signale un cours temporaire pour l’IGN et un passage souterrain pour OSM.
- Chaque trajet contient un indicateur de cours temporaire, ses points et, le cas échéant, l’identifiant du chemin OSM source.
- Chaque point contient x, y, l’altitude en cm IGN69, le seuil de connexion en cm au-dessus de −6 m et, pour les profils à 1 m, des groupes [dx, dy, hauteur à franchir en cm, seuil de connexion].
- À la Pointe, le seuil OSM 385426446 sert de repère de départ. Le tracé aval suit les points bas du relief à 1 m. Les tracés proposés ne constituent ni un relevé de débit ni une observation d’eau douce.

Renote utilise également les données [© contributeurs OpenStreetMap](https://www.openstreetmap.org/copyright) du 26 décembre 2026. La base dérivée de Renote est disponible dans ce répertoire sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les tracés OSM et leurs profils ne couvrent que Renote.
