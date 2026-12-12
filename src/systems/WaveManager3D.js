import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { Monster3D } from '../entities3d/Monster3D.js';

/**
 * Structured discrete wave manager for 3D God Seed:
 * Spawns waves from 1-4 glowing edge Monster Portals while tracking active
 * portal directions for HUD/minimap warning arrows.
 */
export class WaveManager3D {
  constructor(scene, difficultyKey = GAME_CONFIG.DEFAULT_DIFFICULTY) {
    this.scene = scene;
    this.difficultyKey = difficultyKey;
    this.waveNumber = 0;
    this.remainingInWave = 0;
    this.waveActive = false;
    this.restTimerSec = (GAME_CONFIG.WAVES.FIRST_WAVE_DELAY_MS || 1800) / 1000;
    this.staggerTimerSec = 0;
    this.activePortals = [WORLD_3D.PORTALS[0]];
  }

  get difficulty() {
    return GAME_CONFIG.DIFFICULTIES[this.difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;
  }

  getWaveSize(stageNumber, nextWaveNum) {
    const cfg = GAME_CONFIG.WAVES;
    const raw =
      cfg.START_COUNT +
      (stageNumber - 1) * cfg.COUNT_PER_STAGE +
      Math.max(0, nextWaveNum - 1) * cfg.COUNT_PER_WAVE;
    const scaled = Math.round(raw * this.difficulty.waveSizeMult);
    return Math.max(2, Math.min(cfg.MAX_WAVE_COUNT, scaled));
  }

  getMaxAlive(stageNumber) {
    const cfg = GAME_CONFIG.WAVES;
    return Math.min(cfg.MAX_WAVE_COUNT, cfg.MAX_ALIVE_BASE + (stageNumber - 1) * cfg.MAX_ALIVE_PER_STAGE);
  }

  chooseWavePortals(stageNumber, waveNum) {
    const all = WORLD_3D.PORTALS;
    if (waveNum <= 1 && stageNumber <= 1) {
      // First wave always emerges from Monster Swamp Gate so player learns directions cleanly
      this.activePortals = [all[0]];
      return this.activePortals;
    }
    const desiredCount = Math.min(
      all.length,
      stageNumber <= 1 ? 1 : stageNumber === 2 ? 2 : stageNumber === 3 ? 3 : 4
    );
    const shuffled = [...all].sort(() => Math.random() - 0.5);
    this.activePortals = shuffled.slice(0, desiredCount);
    return this.activePortals;
  }

  pickSpawnPointAtPortal() {
    const pool = this.activePortals.length > 0 ? this.activePortals : WORLD_3D.PORTALS;
    const portal = pool[Math.floor(Math.random() * pool.length)];
    // Spawn slightly inward toward the center from the portal mouth
    const inwardAng = Math.atan2(-portal.x, -portal.z) + (Math.random() - 0.5) * 0.9;
    const dist = 2.0 + Math.random() * 1.4;
    const sx = portal.x + Math.sin(inwardAng) * dist;
    const sz = portal.z + Math.cos(inwardAng) * dist;
    const r = Math.hypot(sx, sz);
    const maxR = WORLD_3D.ISLAND_SAFE_RADIUS - 2.0;
    if (r > maxR && r > 0.001) {
      return { x: (sx / r) * maxR, z: (sz / r) * maxR, portal };
    }
    return { x: sx, z: sz, portal };
  }

  pickSpawnPointAroundLake() {
    const { x: lx, z: lz } = WORLD_3D.LAKE_POS;
    const rx = WORLD_3D.LAKE_RADIUS_X + 1.6;
    const rz = WORLD_3D.LAKE_RADIUS_Z + 1.6;

    for (let attempt = 0; attempt < 12; attempt++) {
      const a = (Math.random() - 0.5) * Math.PI * 0.9;
      const sx = lx + Math.cos(a) * rx;
      const sz = lz + Math.sin(a) * rz;
      if (Math.hypot(sx, sz) <= WORLD_3D.ISLAND_SAFE_RADIUS - 1.5) {
        return { x: sx, z: sz };
      }
    }
    return { x: lx + rx + 0.5, z: lz };
  }

  /**
   * Returns { spawned: Monster3D | null, waveStarted: number | 0, waveCleared: number | 0 }
   */
  update(dt, stageNumber, activeMonsters) {
    const nonBossAlive = activeMonsters.filter((m) => m.alive && !m.isBoss).length;

    if (!this.waveActive) {
      this.restTimerSec -= dt;
      if (this.restTimerSec > 0) {
        return { spawned: null, waveStarted: 0, waveCleared: 0 };
      }
      this.waveNumber += 1;
      this.chooseWavePortals(stageNumber, this.waveNumber);
      this.remainingInWave = this.getWaveSize(stageNumber, this.waveNumber);
      this.waveActive = true;
      this.staggerTimerSec = 0;
      const spawned = this.spawnOne(stageNumber);
      this.remainingInWave = Math.max(0, this.remainingInWave - (spawned ? 1 : 0));
      this.staggerTimerSec = (GAME_CONFIG.WAVES.SPAWN_STAGGER_MS || 1200) / 1000;
      return { spawned, waveStarted: this.waveNumber, waveCleared: 0 };
    }

    if (this.remainingInWave > 0) {
      this.staggerTimerSec -= dt;
      if (this.staggerTimerSec <= 0 && nonBossAlive < this.getMaxAlive(stageNumber)) {
        this.staggerTimerSec = (GAME_CONFIG.WAVES.SPAWN_STAGGER_MS || 1200) / 1000;
        const spawned = this.spawnOne(stageNumber);
        if (spawned) {
          this.remainingInWave -= 1;
        }
        return { spawned, waveStarted: 0, waveCleared: 0 };
      }
      return { spawned: null, waveStarted: 0, waveCleared: 0 };
    }

    if (nonBossAlive === 0) {
      const clearedNum = this.waveNumber;
      this.waveActive = false;
      this.restTimerSec = (GAME_CONFIG.WAVES.REST_BETWEEN_WAVES_MS || 4500) / 1000;
      return { spawned: null, waveStarted: 0, waveCleared: clearedNum };
    }

    return { spawned: null, waveStarted: 0, waveCleared: 0 };
  }

  spawnOne(stageNumber) {
    const pos = this.pickSpawnPointAtPortal();
    const bruteChance =
      this.waveNumber <= 1 && stageNumber <= 1
        ? 0
        : stageNumber <= 1
          ? 0.12
          : Math.min(0.42, 0.16 + (stageNumber - 2) * 0.08);
    const typeKey = Math.random() < bruteChance ? 'brute' : 'imp';
    return new Monster3D(this.scene, pos.x, pos.z, typeKey, stageNumber, this.difficultyKey);
  }
}
