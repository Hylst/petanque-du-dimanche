# La Pétanque du Dimanche

**Le cochonnet a la flemme, les boules font le reste.**

Joue sur : [games.hylst.fr/petanque-du-dimanche/](https://games.hylst.fr/petanque-du-dimanche/)

## Comment jouer

Un carré de terre battue, trois boules par équipe et un adversaire qui vise
le cochonnet. Glissez sur le terrain dans la direction du lancer puis
relâchez : la longueur du glissement règle la puissance. L'équipe la plus
proche du cochonnet marque un point par boule plus proche que la meilleure
boule adverse. Premier à 13 points.

- **Partie solo** : vous contre Marcel, qui tire tout seul.
- **Deux joueurs** : à tour de rôle sur le même écran.
- **Clavier** : les flèches visent (gauche/droite pour l'angle, haut/bas pour la
  puissance), Espace lance. Espace seul, sans visée, tente un tir assisté vers
  le cochonnet. Les touches 1, 2 et 3 changent de technique de lancer.

Trois techniques de lancer : **Roulé** (au sol), **Demi-portée** (petit lob qui
passe au-dessus des boules et roule un peu) et **Portée** (grand lob qui
atterrit presque sur place, sensible au vent). Le sélecteur est dans le HUD et
l'aperçu de visée dessine l'arc, le réticule d'atterrissage et le point d'arrêt
prévu. Marcel joue toujours au roulé.

Le vent de la manche est affiché dans le HUD : il dévie légèrement les boules.
La météo suit le vent : soleil, ciel voilé ou mistral, avec son ambiance sur le
terrain.

## Sauvegarde

Les statistiques (parties gagnées, défaites, manches jouées, record de manche),
le bilan contre chaque niveau de Marcel, le réglage du son et la manche en
cours sont conservés localement dans une
sauvegarde versionnée tolérante aux données abîmées. Après un rechargement,
le menu propose de reprendre la partie là où elle s'était arrêtée.

## Niveaux de Marcel

En solo, Marcel joue à trois niveaux : Tranquille, Habituel et Terrible. Le
choix est mémorisé avec le son, les statistiques et la partie en cours, et le
menu tient le bilan des victoires et défaites contre chaque niveau. Une
modale de règles explique le comptage et l'effet du vent, et le bilan de manche
affiche la distance au cochonnet de chaque équipe en centimètres. Pendant la
partie, la distance du dernier lancer s'affiche sous le statut, le vent se
voit aussi sur le terrain, en rafales et feuilles poussées, et un anneau
pointillé entoure la boule en tête dès que tout est immobile. Le bilan de manche
annonce qui commence la suivante. En solo, le HUD
rappelle le niveau de Marcel. Les rebonds sur les bords du terrain ont un son
mat dédié, et les bilans de manche et de fin de partie gardent le focus au
clavier.

## Commandes

```bash
npm ci
npm run dev
npm run build
npm run typecheck
npm test
npm run test:e2e
```

## Crédits

Créé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés
par IA. Sons synthétisés en Web Audio.

## Licence

AGPL-3.0-or-later. Voir `LICENSE`.
