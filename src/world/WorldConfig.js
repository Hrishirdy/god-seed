import { GAME_CONFIG } from '../config.js';

/**
 * Maps 2D config.js balance values cleanly into the 3D medium open-world island.
 * Expanded ~3.6x in radius (~164m diameter, crossable in ~15-40s depending on terrain & vessel).
 * Tree sits at (0, 0) with Main Lake nearby and 6 distinct outer regions + 4 edge portals.
 */
export const WORLD_3D = {
  SCALE: 1 / 22,
  ISLAND_RADIUS: 82.0,
  ISLAND_SAFE_RADIUS: 77.5,
  CULL_DISTANCE: 54.0,

  TREE_POS: { x: 0, z: 0 },
  TREE_INTERACT_RADIUS: GAME_CONFIG.ARENA.TREE_INTERACT_RADIUS / 22,

  LAKE_POS: { x: -16.0, z: -2.0 },
  LAKE_RADIUS_X: 6.2,
  LAKE_RADIUS_Z: 9.2,
  LAKE_INTERACT_MARGIN: 2.3,

  SECOND_POND: {
    x: 32.0,
    z: 4.0,
    rx: 4.6,
    rz: 4.2,
    interactMargin: 2.1,
  },

  HERO_START: { x: -4.8, z: 2.0, facing: Math.PI / 2 },
  HERO_RADIUS: GAME_CONFIG.PLAYER.RADIUS / 22, // ~0.73
  HERO_SPEED: GAME_CONFIG.PLAYER.SPEED / 22,   // ~10.45 units/s
  HERO_TURN_SPEED: 11.0,

  ZONES: [
    { id: 'meadow', name: 'Sacred Meadow', x: 0, z: 0, radius: 24, mapColor: 'rgba(92, 168, 90, 0.28)' },
    { id: 'forest', name: 'Dense Forest', x: 38, z: -36, radius: 22, mapColor: 'rgba(34, 94, 46, 0.42)' },
    { id: 'hill', name: 'Rocky Hill', x: 40, z: 32, radius: 20, mapColor: 'rgba(130, 118, 102, 0.42)' },
    { id: 'swamp', name: 'Monster Swamp', x: -42, z: -34, radius: 22, mapColor: 'rgba(72, 62, 92, 0.46)' },
    { id: 'village', name: 'Ruined Village', x: -38, z: 36, radius: 19, mapColor: 'rgba(110, 95, 78, 0.4)' },
    { id: 'pond', name: 'Crystal Pond', x: 32, z: 4, radius: 8.5, mapColor: 'rgba(42, 134, 178, 0.36)' },
  ],

  PORTALS: [
    { id: 'swamp', name: 'Swamp Gate', zone: 'Monster Swamp', x: -56, z: -42, radius: 2.2, color: 0x9b5de5 },
    { id: 'forest', name: 'Forest Rift', zone: 'Dense Forest', x: 54, z: -44, radius: 2.2, color: 0xff595e },
    { id: 'hill', name: 'Crag Portal', zone: 'Rocky Hill', x: 52, z: 46, radius: 2.2, color: 0xff9f43 },
    { id: 'village', name: 'Ruin Gate', zone: 'Ruined Village', x: -50, z: 48, radius: 2.2, color: 0xf15bb5 },
  ],

  CAMERA: {
    DISTANCE: 6.2,
    HEIGHT_OFFSET: 1.52,
    SHOULDER_OFFSET: 0.82,
    PITCH_DEFAULT: 0.24,
    PITCH_MIN: -0.08,
    PITCH_MAX: 0.72,
    MIN_DIST: 1.6,
    LOOK_AHEAD: 18.0,
    KB_YAW_SPEED: 2.35,
    KB_PITCH_SPEED: 1.35,
    SMOOTHING: 15.0,
  },
};
