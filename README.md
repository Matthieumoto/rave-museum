# Rave Museum — Underground Warehouse (UK 1988-1994)

Musée virtuel et interactif pour le projet de semestre d'anglais (WR301D, BUT MMI Troyes), thème Rave Party.
On entre dans un hangar underground en pleine rave : lumières, fumée, murs d'enceintes, foule qui danse.
Des archives d'époque (flyers, presse, lois) sont cachées dans le hangar et racontent l'histoire en anglais.

## Technique

- 3D temps réel dans le navigateur (Three.js + Vite).
- Assets réalistes : Poly Haven (CC0) et Sketchfab (CC BY). Liste dans [docs/ASSETS.md](docs/ASSETS.md), crédits dans [assets/sketchfab/CREDITS.md](assets/sketchfab/CREDITS.md).

## Assets bruts

Les fichiers bruts (environ 400 Mo) ne sont pas dans le dépôt. Pour les récupérer :
1. Poly Haven : lancer le script de téléchargement : `python3 tools/fetch_polyhaven.py assets`.
2. Sketchfab : télécharger les modèles listés dans `CREDITS.md` (GLB) dans `assets/sketchfab/`.

La musique d'époque n'est pas incluse dans le dépôt : elle est protégée par le droit d'auteur.
