# Structure de La Pétanque du Dimanche

```text
petanque-du-dimanche-game-development/
├── e2e/petanque.spec.ts            # tests Playwright (solo, local, tactile 320 px)
├── public/
│   ├── apple-touch-icon.png        # icône Apple 180 x 180
│   ├── favicon.png                 # favicon 32 x 32
│   ├── icon.webp                   # icône menu 128 x 128
│   ├── images/menu-petanque.webp   # illustration peinte de l'intro (2:1)
│   └── og-image.png                # image Open Graph 1200 x 630
├── src/
│   ├── App.tsx                     # états de partie, IA, HUD et écrans
│   ├── components/PetanqueCanvas.tsx # rendu canvas et gestes de visée
│   ├── game/
│   │   ├── audio.ts                # sons synthétisés en Web Audio
│   │   ├── physics.ts              # boules, collisions, score et IA
│   │   ├── physics.test.ts         # tests Vitest de la physique
│   │   ├── save.ts                 # sauvegarde locale versionnée
│   │   ├── save.test.ts            # tests Vitest de la sauvegarde
│   │   ├── version.ts              # version affichée au menu
│   │   └── version.test.ts         # garde-fou version package
│   ├── game.css                    # styles du menu et du terrain
│   ├── index.css                   # import Tailwind
│   └── main.tsx                    # point d'entrée
├── index.html                      # SEO complet et icônes
├── package.json
├── playwright.config.ts
├── vite.config.ts
└── vitest.config.mts
```
