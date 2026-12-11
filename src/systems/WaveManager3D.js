import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { Monster3D } from '../entities3d/Monster3D.js';

/**
 * Spawns Mudling & Fang waves around the lake perimeter on the 3D island.
 */
export class WaveManager3D {
  constructor(scene) {
    this.scene = scene;
    this.spawnTimerSec = 1.6;
  }

  getSpawnIntervalSec(stageNumber) {
    const { BASE_SPAWN_INTERVAL_MS, MIN_SPAWN_INTERVAL_MS } = GAME_CONFIG.MONSTERS;
    return (
      Math.max(
        MIN_SPAWN_INTERVAL_MS,
        BASE_SPAWN_INTERVAL_MS - (stageNumber - 1) * 420
      ) / 1000
    );
  }

  getMaxAlive(stageNumber) {
    const { MAX_ALIVE_BASE, MAX_ALIVE_PER_STAGE } = GAME_CONFIG.MONSTERS;
    return MAX_ALIVE_BASE + (stageNumber - 1) * MAX_ALIVE_PER_STAGE;
  }

  pickSpawnPointAroundLake() {
    const { x: lx, z: lz } = WORLD_3D.LAKE_POS;
    const rx = WORLD_3D.LAKE_RADIUS_X + 1.4;
    const rz = WORLD_3D.LAKE_RADIUS_Z + 1.4;

    for (let attempt = 0; attempt < 12; attempt++) {
      const a = (Math.random() - 0.5) * Math.PI * 0.9;
      const sx = lx + Math.cos(a) * rx;
      const sz = lz + Math.sin(a) * rz;
      if (Math.hypot(sx, sz) <= WORLD_3D.ISLAND_SAFE_RADIUS - 1.2) {
        return { x: sx, z: sz };
      }
    }
    return { x: lx + rx + 0.4, z: lz };
  }

  update(dt, stageNumber, activeMonsters) {
    this.spawnTimerSec -= dt;
    if (this.spawnTimerSec > 0) return null;

    this.spawnTimerSec = this.getSpawnIntervalSec(stageNumber);
    if (activeMonsters.length >= this.getMaxAlive(stageNumber)) {
      return null;
    }

    const pos = this.pickSpawnPointAroundLake();
    const bruteChance = stageNumber <= 1 ? 0 : Math.min(0.45, 0.15 + (stageNumber - 2) * 0.1);
    const typeKey = Math.random() < bruteChance ? 'brute' : 'imp';
    return new Monster3D(this.scene, pos.x, pos.z, typeKey, stageNumber);
  }
}
