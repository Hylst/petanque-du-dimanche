# À propos de La Pétanque du Dimanche

**La Pétanque du Dimanche** est un jeu d'adresse et de physique développé par **Geoffroy Streit** (alias **Hylst**), avec l'aide d'une IA.

## Le jeu

Un terrain de pétanque en terre battue, des boules bleues et rouges, un
cochonnet et des règles simples : glisser pour viser, lâcher pour lancer,
compter les boules les plus proches. Le mode solo affronte Marcel, une IA
déterministe qui vise le cochonnet, à trois niveaux de difficulté (Tranquille, Habituel, Terrible), avec un bilan des victoires et défaites contre chaque niveau ;
le mode deux joueurs alterne au même écran. Trois techniques de lancer sont
proposées (roulé, demi-portée et portée), avec un aperçu de visée adapté, et le
terrain peint sur canvas s'ouvre sur une illustration provençale peinte en 2:1.

## Stack technique

- React 19 + TypeScript 5.9 + Tailwind CSS 4
- Vite 7 + vite-plugin-singlefile
- Canvas 2D pour le terrain et la physique maison, Web Audio pour les sons
- Sauvegarde locale versionnée et défensive

## Contact

- Email : geoffroy.streit@ik.me
