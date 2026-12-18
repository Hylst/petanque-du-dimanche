# Changelog

## 2.9.0 - 2026-12-18

- Trois techniques de lancer : Roulé au sol, Demi-portée (petit lob qui passe au-dessus des boules et roule un peu) et Portée (grand lob qui atterrit presque sur place). Sélecteur dans le HUD, touches 1, 2 et 3, aide affichée sous les boutons.
- Aperçu de visée adapté au style : trait et cible fantôme pour le Roulé, arc pointillé, réticule d'atterrissage et roulage restant pour les lobs, vent compris. Les boules en vol ont une ombre décalée et grossissent légèrement.
- Physique : une boule en vol ignore la friction et les collisions, subit davantage le vent, puis atterrit et roule selon la technique. Marcel joue toujours au Roulé.
- Terrain et boules plus riches : traces de ratissage, graviers et poussière fine, ombre d'arbre adoucie, lavande et branches d'olivier aux coins, cercle de lancer à la craie, poussière soulevée à l'atterrissage et à l'arrêt, météo renforcée.
- Nouvelle illustration d'intro peinte en local (cochonnet en bois, boules bleues et rouges sur une terre battue provençale), affichée en 2:1.
- Sauvegarde version 2 inchangée, une boule en vol reprise d'une sauvegarde revient au sol.
- Tests Vitest de physique et de sauvegarde, test E2E du sélecteur, du clavier et d'un lancer en Portée.

## 2.8.0 - 2026-12-18

- Météo de manche : soleil, ciel voilé ou mistral selon le vent, affichée dans le HUD et représentée sur le terrain (lumière dorée, passages nuageux ou poussière soulevée).
- Le mistral accompagne les manches où le vent dépasse le seuil de 22, sinon le ciel alterne soleil et voile.
- Test unitaire de `weatherForRound` et des libellés, test E2E sur la manche 2 (mistral) et la manche 1 (soleil).

## 2.7.0 - 2026-12-18

- Bilan par niveau de Marcel : le menu affiche les victoires et défaites en solo contre Tranquille, Habituel et Terrible, le niveau sélectionné en évidence.
- Les compteurs par niveau sont conservés dans la sauvegarde locale, avec valeurs par défaut pour les anciennes sauvegardes.
- Test unitaire de normalisation et de comptage par niveau, test E2E d'une défaite en Tranquille inscrite au menu.

## 2.6.1 - 2026-12-18

- Marcel relance bien quand sa boule reste la plus éloignée et qu'il doit enchaîner deux lancers de suite : le minuteur de son tour attend la fin de l'animation au lieu de se perdre.

## 2.6.0 - 2026-12-18

- Le bilan de manche annonce qui commence la manche suivante.
- Une sauvegarde de manche sans boule restante est refusée à la reprise, et un lancer impossible est bloqué.

## 2.5.0 - 2026-12-18

- Les bilans de manche et de fin de partie gardent le focus au clavier.
- Les rebonds sur les bords du terrain ont leur propre son mat.
- Le menu affiche les défaites et présente Marcel à trois niveaux d'exigence.

## 2.4.0 - 2026-12-18

- Anneau pointillé autour de la boule en tête, la plus proche du cochonnet, dès que tout s'arrête.
- Niveau de Marcel affiché dans le HUD pendant une partie solo.

## 2.3.0 - 2026-12-18

- Mesure du dernier lancer affichée sous le statut, en centimètres du cochonnet.
- Vent de la manche dessiné sur le terrain (rafales et feuilles poussées).
- Modale des règles : piège de tabulation, focus rendu au bouton, fermeture par clic sur le fond, niveau de Marcel rappelé.
- Documentation de about à jour sur les trois niveaux de Marcel.

## 2.2.0 - 2026-12-18

- Trois niveaux de Marcel : Tranquille, Habituel et Terrible, choisis au menu et mémorisés dans la sauvegarde.
- Modale de règles du jeu accessible au menu, fermée par Échap ou le bouton J'ai compris.
- Bilan de manche avec la distance au cochonnet de chaque équipe, en centimètres.
- Sauvegarde version 2, migration silencieuse des anciennes parties en niveau Habituel.

## 2.1.0 - 2026-12-18

- Vent de manche affiché dans le HUD, qui dévie légèrement les boules.
- Choc sur le cochonnet avec un son de bois distinct.
- Traînées de mouvement derrière les boules lancées.
- Taux de victoire au menu et pastille quand Marcel réfléchit.
- Bilan de manche avec la boule la plus proche.

## 2.0.0 - 2026-12-18

- Ordre de jeu réel : l'équipe la plus loin du cochonnet rejoue tant qu'il lui reste des boules.
- Reprise de la partie en cours après rechargement, depuis le menu.
- Illustration de menu générée en local ; terrain, boules et cochonnet redessinés (marbrures, gravures, veines du bois).
- Sons enrichis : roulement continu des boules et impacts dosés, entièrement synthétisés en Web Audio.
- Jauge de puissance, pastilles de boules en main et visée au clavier (flèches puis Espace).
- Version affichée au menu, animations coupées en mouvement réduit.

## 1.0.0 - 2026-12-15

- Première version complète de La Pétanque du Dimanche.
- Physique de boules au doigt, mode solo contre Marcel et mode deux joueurs.
- Comptage des points, manches jusqu'à 13, sauvegarde locale versionnée.
- Sons synthétisés en Web Audio et réglage du son conservé.
- Tests Vitest et Playwright, CI GitHub Actions.
