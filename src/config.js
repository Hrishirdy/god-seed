/**
 * Centralized balance & layout configuration for "God Seed".
 * All tuning values live here so pacing and stats can be adjusted in one place.
 */
export const GAME_CONFIG = {
  // Single-screen arena dimensions
  WIDTH: 1024,
  HEIGHT: 640,

  // Target full-run duration (~10 minutes = 600s)
  TARGET_RUN_SECONDS: 600,

  // Arena layout
  ARENA: {
    PADDING: 28,
    TOP_PADDING: 68,
    TREE_X: 550,
    TREE_Y: 342,
    TREE_INTERACT_RADIUS: 84,
    LAKE_X: 115,
    LAKE_Y: 342,
    LAKE_RADIUS_X: 115,
    LAKE_RADIUS_Y: 195,
    LAKE_INTERACT_MARGIN: 44,
    SHORE_OUTER_OFFSET: 18,
  },

  // Placeholder palette (easy to swap for sprites later)
  COLORS: {
    GROUND_BARREN: 0x3b3127,
    GROUND_PATCH: 0x473a2d,
    GROUND_GREEN: 0x2e6f40,
    GROUND_GREEN_ACCENT: 0x4ca662,
    LAKE_DEEP: 0x1e5f8a,
    LAKE_SHALLOW: 0x3484b5,
    LAKE_SHORE: 0x6b5b45,
    PLAYER_BODY: 0xf4d35e,
    PLAYER_OUTLINE: 0x26211c,
    PLAYER_FACING: 0xfff3b0,
    WATER_FILL: 0x4cc9f0,
    TREE_TRUNK: 0x6b4423,
    TREE_SEED: 0x9c7248,
    TREE_LEAVES_1: 0x6ab04c,
    TREE_LEAVES_2: 0x44bd32,
    TREE_LEAVES_3: 0x2ecc71,
    TREE_GOD_GLOW: 0xf9ca24,
    HP_PLAYER: 0x52d17c,
    HP_TREE: 0x6bd425,
    HP_BG: 0x1f1b18,
  },

  // Player stats
  PLAYER: {
    RADIUS: 16,
    SPEED: 230,
    MAX_HP: 100,
    INVULN_MS: 450,
    PICKUP_RADIUS: 42,
    START_X: 430,
    START_Y: 360,
  },

  // 5 Tree stages (Water needed for each next stage: 5L, 15L, 30L, 50L)
  TREE_STAGES: [
    {
      stage: 1,
      name: 'Seed',
      waterToNext: 5,
      maxHp: 120,
      hpBonusOnEnter: 0,
      trunkRadius: 12,
      canopyRadius: 16,
      rootSlowRadius: 0,
      fruitHealIntervalMs: 0,
    },
    {
      stage: 2,
      name: 'Sprout',
      waterToNext: 15,
      maxHp: 220,
      hpBonusOnEnter: 100,
      trunkRadius: 16,
      canopyRadius: 28,
      rootSlowRadius: 0,
      fruitHealIntervalMs: 0,
    },
    {
      stage: 3,
      name: 'Young Tree',
      waterToNext: 30,
      maxHp: 360,
      hpBonusOnEnter: 140,
      trunkRadius: 22,
      canopyRadius: 46,
      rootSlowRadius: 145,
      rootSlowFactor: 0.55,
      fruitHealIntervalMs: 0,
    },
    {
      stage: 4,
      name: 'Big Tree',
      waterToNext: 50,
      maxHp: 540,
      hpBonusOnEnter: 180,
      trunkRadius: 30,
      canopyRadius: 68,
      rootSlowRadius: 165,
      rootSlowFactor: 0.5,
      fruitHealIntervalMs: 9000,
      fruitHealAmount: 25,
      fruitMaxActive: 3,
    },
    {
      stage: 5,
      name: 'God Tree',
      waterToNext: 0,
      maxHp: 780,
      hpBonusOnEnter: 240,
      trunkRadius: 38,
      canopyRadius: 92,
      rootSlowRadius: 190,
      rootSlowFactor: 0.45,
      fruitHealIntervalMs: 7000,
      fruitHealAmount: 35,
      fruitMaxActive: 4,
    },
  ],

  // Water vessel upgrades (bought with coins)
  WATER_UPGRADES: [
    {
      id: 'spoon',
      name: 'Spoon',
      capacity: 1,
      costCoins: 0,
      description: 'Holds 1L of water',
    },
    {
      id: 'bucket',
      name: 'Bucket',
      capacity: 5,
      costCoins: 20,
      description: 'Holds 5L of water',
    },
    {
      id: 'tank',
      name: 'Tank',
      capacity: 15,
      costCoins: 75,
      description: 'Holds 15L of water',
    },
  ],

  // Weapon upgrades (bought with fire aura)
  WEAPON_UPGRADES: [
    {
      id: 'fist',
      name: 'Fist',
      costAura: 0,
      damage: 14,
      cooldownMs: 360,
      range: 52,
      arcDeg: 110,
      knockback: 180,
      isRanged: false,
      description: 'Quick close-range strike',
    },
    {
      id: 'katana',
      name: 'Katana',
      costAura: 1,
      damage: 32,
      cooldownMs: 300,
      range: 84,
      arcDeg: 145,
      knockback: 230,
      isRanged: false,
      description: 'Wide, sharp melee slash',
    },
    {
      id: 'gun',
      name: 'Gun',
      costAura: 2,
      damage: 38,
      cooldownMs: 260,
      range: 520,
      projectileSpeed: 540,
      knockback: 140,
      isRanged: true,
      description: 'Fast aimed spirit shot',
    },
  ],

  // Small monster wave tuning (paced for ~10-minute full run)
  MONSTERS: {
    BASE_SPAWN_INTERVAL_MS: 3000,
    MIN_SPAWN_INTERVAL_MS: 1250,
    MAX_ALIVE_BASE: 8,
    MAX_ALIVE_PER_STAGE: 4,
    TYPES: {
      imp: {
        name: 'Ash Imp',
        radius: 13,
        hp: 28,
        speed: 88,
        damage: 8,
        attackCooldownMs: 900,
        coinDrop: 2,
        color: 0xd9534f,
      },
      brute: {
        name: 'Cinder Brute',
        radius: 18,
        hp: 64,
        speed: 62,
        damage: 15,
        attackCooldownMs: 1200,
        coinDrop: 5,
        color: 0xb53471,
      },
    },
    STAGE_MULTIPLIERS: {
      1: { hp: 1.0, damage: 1.0, speed: 1.0 },
      2: { hp: 1.35, damage: 1.25, speed: 1.06 },
      3: { hp: 1.8, damage: 1.55, speed: 1.12 },
      4: { hp: 2.35, damage: 1.9, speed: 1.18 },
      5: { hp: 2.6, damage: 2.1, speed: 1.2 },
    },
  },

  // Boss tuning per stage transition (1->2, 2->3, 3->4, 4->5)
  BOSSES: {
    1: {
      name: 'Ember Stalker',
      hp: 120,
      speed: 68,
      damage: 11,
      radius: 26,
      auraDrop: 1,
      coinDrop: 12,
      color: 0xff6b35,
    },
    2: {
      name: 'Magma Warden',
      hp: 300,
      speed: 74,
      damage: 18,
      radius: 30,
      auraDrop: 2,
      coinDrop: 22,
      color: 0xe84118,
    },
    3: {
      name: 'Scorch Titan',
      hp: 760,
      speed: 82,
      damage: 32,
      radius: 34,
      auraDrop: 2,
      coinDrop: 35,
      color: 0xc23616,
    },
    4: {
      name: 'Ashen Sovereign',
      hp: 1250,
      speed: 88,
      damage: 40,
      radius: 38,
      auraDrop: 3,
      coinDrop: 55,
      color: 0x8c1d18,
    },
  },

  // Monster & Boss Buff pickups
  BUFFS: {
    DROP_CHANCE: 0.25,
    SWIFT_SHARE: 0.28, // fraction of normal monster buff drops that roll Swift Wind
    PICKUP_LIFETIME_MS: 10000,
    HEART_FRUIT: {
      id: 'heart',
      name: 'Heart Fruit',
      healFraction: 0.25,
      color: 0x52d17c,
      description: 'Restores 25% Max HP',
    },
    RAGE_ORB: {
      id: 'rage',
      name: 'Rage Orb',
      damageMult: 2.0,
      durationMs: 15000,
      color: 0xff4757,
      description: 'Double damage for 15s',
    },
    SWIFT_WIND: {
      id: 'swift',
      name: 'Swift Wind',
      speedMult: 1.3,
      waterCarryMult: 1.15,
      durationMs: 15000,
      color: 0x4cc9f0,
      description: '+30% speed & faster water carry for 15s',
    },
  },

  // Victory rewards
  VICTORY: {
    WEALTH_COINS: 999,
  },
};
