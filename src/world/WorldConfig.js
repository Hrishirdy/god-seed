import { GAME_CONFIG } from '../config.js';

/**
 * Maps 2D config.js balance values cleanly into 3D island coordinates.
 * 1 3D meter ≈ 22 2D pixels; Tree sits at (0, 0).
 */
export const WORLD_3D = {
  SCALE: 1 / 22,
  ISLAND_RADIUS: 22.5,
  ISLAND_SAFE_RADIUS: 20.6,

  TREE_POS: { x: 0, z: 0 },
  TREE_INTERACT_RADIUS: GAME_CONFIG.ARENA.TREE_INTERACT_RADIUS / 22,

  LAKE_POS: { x: -11.5, z: 0 },
  LAKE_RADIUS_X: 4.8,
  LAKE_RADIUS_Z: 7.4,
  LAKE_INTERACT_MARGIN: 2.1,

  HERO_START: { x: -4.2, z: 1.6, facing: Math.PI / 2 },
  HERO_RADIUS: GAME_CONFIG.PLAYER.RADIUS / 22, // ~0.73
  HERO_SPEED: GAME_CONFIG.PLAYER.SPEED / 22,   // ~10.45 units/s
  HERO_TURN_SPEED: 11.0, // Smooth character turn responsiveness

  CAMERA: {
    DISTANCE: 6.2,
    HEIGHT_OFFSET: 1.52,
    SHOULDER_OFFSET: 0.82,
    PITCH_DEFAULT: 0.24,
    PITCH_MIN: -0.08, // slightly above horizon so camera never flips or goes underground
    PITCH_MAX: 0.72,
    MIN_DIST: 1.6,
    LOOK_AHEAD: 18.0,
    KB_YAW_SPEED: 2.35,
    KB_PITCH_SPEED: 1.35,
    SMOOTHING: 15.0,
  },
};
