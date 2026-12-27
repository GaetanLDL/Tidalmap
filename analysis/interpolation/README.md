# Démonstration locale de Renote

Dans ce répertoire, ajouter le dossier racine et analysis/tides au PYTHONPATH.
Avec les données ASCII MANW250 dans coord et time, exécuter prep.py, pack.py
puis build.py (NumPy, SciPy, pyproj, libzstd, g++). Garder les sorties en local.
Les fichiers du test sont dans ~/Renote/ifdemo.

La fenêtre va de 23 h UTC le 14 décembre 2026 à 23 h UTC le 15 décembre,
97 pas. Vérifier XE.time avant toute réutilisation, les indices du serveur
peuvent évoluer. Le masque et les mailles sont fixes pour ce test.
Le poids le plus élevé est reconstitué par différence avec 65535.
Les tailles gzip excluent le masque commun, la liste des séries et la page.
Le cas 16 m est un benchmark avec un seul représentant par carré de 2 × 2
(sauf cellules isolées en diagonale). La démonstration utilise 8 m.
Les écarts sont mesurés face à une interpolation directe sur les mêmes données,
sans comparaison avec des marégraphes.
