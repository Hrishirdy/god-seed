# God Seed 3D — Asset & Technology Credits

## 3D Models (CC0 1.0 Universal Public Domain)
Low-poly 3D `.glb` models by **Quaternius** ([quaternius.com](https://quaternius.com)), licensed under **CC0 1.0 Universal (Public Domain)**:

- **Platformer Game Kit** (`https://quaternius.com/packs/ultimateplatformer.html`)
  - `public/models/Enemy.glb` — Mudling animated enemy (`Idle`, `Walk`, `Bite_Front`, `HitRecieve`, `Death`)
  - `public/models/Coin.glb` — Gold Coin pickup
  - `public/models/Fruit.glb` — Healing Fruit pickup
- **Easy Enemy Pack** (`https://quaternius.com/packs/easyenemy.html`)
  - `public/models/Spider.glb` — Fang animated enemy (`Spider_Idle`, `Spider_Walk`, `Spider_Attack`, `Spider_Death`)
  - `public/models/Frog.glb` — Lake Guardian animated boss (`Frog_Idle`, `Frog_Jump`, `Frog_Attack`, `Frog_Death`)
- **Simple Nature Pack** (`https://quaternius.com/packs/simplenature.html`)
  - `public/models/Tree3.glb` — Young Tree (Stage 3)
  - `public/models/Rock1.glb`, `public/models/Rock2.glb` — Island boulders
  - `public/models/Bush1.glb`, `public/models/Grass1.glb` — Island foliage
- **Ultimate Nature Pack** (`https://quaternius.com/packs/ultimatenature.html`)
  - `public/models/Willow1.glb` — Big Tree (Stage 4)

All models include seamless procedural Three.js 3D fallback geometry if loading is unavailable.

## Procedural 3D Geometry, UI & Audio
- **Custom Three.js Procedural Models**: 16-year-old Teenage Boy Hero (with messy dark hair, green scarf, brown vest, Spoon/Bucket/Tank, Fist/Katana/Gun), Glowing Seed (Stage 1), Sprout (Stage 2), Golden God Tree (Stage 5), Fire Aura crystal, terrain, lake & particle effects.
- **2D HUD / Shop Icons (`public/assets/`)**: Custom inline SVG UI/weapon/vessel icons authored for God Seed.
- **Audio & Music (`src/systems/AudioSystem.js`)**: Procedural Web Audio API sound effects and pentatonic ambient music loop (zero external audio dependencies).

## Engine & Libraries
- **Three.js** (`GLTFLoader`, `SkeletonUtils`, `PCFSoftShadowMap`, `ACESFilmicToneMapping`)
- **Vite** (dev server & production bundler)
