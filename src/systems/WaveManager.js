import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { Monster } from '../entities/Monster.js';

/**
 * Spawns monster waves around the lake perimeter, scaling with tree stage.
 */
export class WaveManager {
  constructor(scene) {
    this.scene = scene;
    this.spawnTimerMs = 1500; // first monster arrives quickly so action starts right away
  }

  getSpawnInterval(stageNumber) {
    const { BASE_SPAWN_INTERVAL_MS, MIN_SPAWN_INTERVAL_MS } = GAME_CONFIG.MONSTERS;
    return Math.max(
      MIN_SPAWN_INTERVAL_MS,
      BASE_SPAWN_INTERVAL_MS - (stageNumber - 1) * 420
    );
  }

  getMaxAlive(stageNumber) {
    const { MAX_ALIVE_BASE, MAX_ALIVE_PER_STAGE } = GAME_CONFIG.MONSTERS;
    return MAX_ALIVE_BASE + (stageNumber - 1) * MAX_ALIVE_PER_STAGE;
  }

  pickSpawnPointAroundLake() {
    const { ARENA, WIDTH, HEIGHT } = GAME_CONFIG;
    const pad = ARENA.PADDING + 24;
    const topPad = (ARENA.TOP_PADDING ?? pad) + 24;

    // Sample along the eastern/upper/lower arc around the lake shore
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = Phaser.Math.FloatBetween(-Math.PI * 0.45, Math.PI * 0.45);
      const x = ARENA.LAKE_X + Math.cos(angle) * (ARENA.LAKE_RADIUS_X + 34);
      const y = ARENA.LAKE_Y + Math.sin(angle) * (ARENA.LAKE_RADIUS_Y + 34);
      if (x >= pad && x <= WIDTH - pad && y >= topPad && y <= HEIGHT - pad) {
        return { x, y };
      }
    }

    return {
      x: ARENA.LAKE_X + ARENA.LAKE_RADIUS_X + 36,
      y: ARENA.LAKE_Y,
    };
  }

  update(dt, stageNumber, activeMonsters) {
    this.spawnTimerMs -= dt * 1000;
    if (this.spawnTimerMs > 0) return null;

    this.spawnTimerMs = this.getSpawnInterval(stageNumber);
    if (activeMonsters.length >= this.getMaxAlive(stageNumber)) {
      return null;
    }

    const pos = this.pickSpawnPointAroundLake();
    const bruteChance = stageNumber <= 1 ? 0 : Math.min(0.45, 0.15 + (stageNumber - 2) * 0.1);
    const typeKey = Math.random() < bruteChance ? 'brute' : 'imp';

    return new Monster(this.scene, pos.x, pos.y, typeKey, stageNumber);
  }
}
