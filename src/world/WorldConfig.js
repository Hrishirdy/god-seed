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
  HERO_TURN_SPEED: 3.15, // rad/sec for ArrowLeft / ArrowRight

  CAMERA: {
    DISTANCE: 6.1,
    HEIGHT_OFFSET: 1.48,
    SHOULDER_OFFSET: 0.78,
    PITCH_DEFAULT: 0.23,
    PITCH_MIN: 0.04,
    PITCH_MAX: 0.62,
    MIN_DIST: 1.55,
    LOOK_AHEAD: 16.0,
    SMOOTHING: 11.5,
  },
};
