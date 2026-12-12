import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { WorldBuilder } from '../world/WorldBuilder.js';
import { Hero3D } from '../entities3d/Hero3D.js';
import { Tree3D } from '../entities3d/Tree3D.js';
import { Boss3D } from '../entities3d/Boss3D.js';
import { Pickup3D } from '../entities3d/Pickup3D.js';
import { Projectile3D } from '../entities3d/Projectile3D.js';
import { Trap3D, buildTrapVisual } from '../entities3d/Trap3D.js';
import { WaveManager3D } from '../systems/WaveManager3D.js';
import { Pathfinder } from '../systems/Pathfinder.js';
import { AudioSystem } from '../systems/AudioSystem.js';
import { InputManager } from './InputManager.js';
import { CameraRig } from './CameraRig.js';

/**
 * Main Three.js 3D game coordinator (Step 3: Monsters, Bosses, Auto-Aim Combat,
 * Super Power + Stamina, Boss Stage-Lock, Pickups, and Tree Abilities).
 */
export class Game3D {
  constructor(container, overlay) {
    this.container = container;
    this.overlay = overlay;

    this.state = 'start'; // 'start' | 'playing' | 'paused' | 'shop' | 'buff_choice' | 'ended'
    this.rafId = null;
    this.lastTime = 0;
    this.seenTutorial = false;
    this.difficultyKey = GAME_CONFIG.DEFAULT_DIFFICULTY;
    this.audio = new AudioSystem();

    this.initRenderer();
    this.input = new InputManager(this.renderer.domElement);
    this.input.setCanLockChecker(() => this.state === 'playing');
    this.buildSession();
    this.bindInputEvents();

    window.addEventListener('resize', this.handleResize);
    this.overlay.setCallbacks({
      onStart: () => this.startGame(),
      onPause: () => this.togglePause(),
      onResume: () => this.togglePause(false),
      onRestart: () => this.restartGame(),
      onSuperPower: () => this.handleSuperPower(),
      onToggleShop: (force) => this.toggleShop(force),
      onToggleMap: (force) => this.toggleMap(force),
      onToggleBuild: (force) => this.toggleBuildMode(force),
      onSelectTrapIndex: (idx) => this.selectTrapIndex(idx),
      onBuyWater: (idx) => this.buyWaterUpgrade(idx),
      onBuyWeapon: (idx) => this.buyOrEquipWeapon(idx),
      onBuyTrap: (trapId) => this.buyTrap(trapId),
      onShopHover: () => this.audio.playUiHover(),
      onChooseBuff: (buffId) => this.chooseBossBuff(buffId),
      onContinueEndless: () => this.continueEndless(),
      onToggleMute: () => this.toggleMute(),
      onSelectWeaponSlot: (slot) => this.selectWeaponSlot(slot),
      onSetSensitivity: (val) => this.input.setSensitivity(val),
      onSetInvertY: (flag) => this.input.setInvertY(flag),
      onSetDifficulty: (diffKey) => this.setDifficulty(diffKey),
    });

    this.overlay.setDifficultyUi(this.difficultyKey);
    this.overlay.syncSettings(this.input.sensitivity, this.input.invertY);
    this.overlay.showStartScreen();
    this.syncHud();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  initRenderer() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.cameraRig = new CameraRig(w / Math.max(1, h));
  }

  buildSession() {
    if (this.scene) {
      this.disposeSceneObjects(this.scene);
    }
    this.particles = [];
    this.rings = [];
    this.monsters = [];
    this.pickups = [];
    this.projectiles = [];
    this.traps = [];
    this.activeBoss = null;
    this.fruitTimer = 4.5;
    this.thornTickTimer = 0.7;
    this.thornBoltTimer = 2.0;
    this.godPulseTimer = 30.0;
    this.endlessMode = false;

    this.buildMode = false;
    this.selectedTrapIndex = 0;
    this.buildRotation = 0;
    this.buildGhost = null;
    this.buildGhostType = null;
    this.buildGhostPos = { x: 0, z: 0 };
    this.buildGhostValid = false;
    this.buildGhostReason = '';

    this.scene = new THREE.Scene();
    this.world = new WorldBuilder(this.scene);
    this.tree = new Tree3D(this.scene, WORLD_3D.TREE_POS.x, WORLD_3D.TREE_POS.z);
    this.world.setTreeRadius(this.tree.trunkRadius);
    this.world.setGreenProgress(this.tree.stageNumber);
    this.pathfinder = new Pathfinder(this.world.colliders);
    this.syncDynamicCollidersAndNav();

    this.hero = new Hero3D(this.scene, WORLD_3D.HERO_START.x, WORLD_3D.HERO_START.z);
    this.waveManager = new WaveManager3D(this.scene, this.difficultyKey);
    this.input.resetCameraAngles(this.hero.facingAngle);
    this.cameraRig.snapTo(this.hero.x, this.hero.z, this.input.camYaw, this.input.camPitch);
  }

  disposeSceneObjects(scene) {
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  bindInputEvents() {
    this.input.on('interact', () => this.handleInteract());
    this.input.on('attack', () => {
      if (this.buildMode && this.state === 'playing') {
        this.placeSelectedTrap();
      } else {
        this.handleAttack();
      }
    });
    this.input.on('superPower', () => this.handleSuperPower());
    this.input.on('shop', () => this.toggleShop());
    this.input.on('toggleBuild', () => this.toggleBuildMode());
    this.input.on('rotateBuild', () => this.rotateBuildGhost());
    this.input.on('placeBuild', () => {
      if (this.buildMode && this.state === 'playing') {
        this.placeSelectedTrap();
      }
    });
    this.input.on('map', () => this.toggleMap());
    this.input.on('mute', () => {
      if (this.state !== 'start') this.toggleMute();
    });
    this.input.on('pause', () => {
      if (this.state === 'map') {
        this.toggleMap(false);
      } else if (this.state === 'shop') {
        this.toggleShop(false);
      } else if (this.buildMode && this.state === 'playing') {
        this.toggleBuildMode(false);
      } else if (this.state === 'playing' || this.state === 'paused') {
        this.togglePause();
      }
    });
    this.input.on('pointerLockPause', () => {
      if (this.state === 'playing') {
        this.togglePause(true);
      }
    });
    this.input.on('debugBalance', () => this.printBalanceReport());
    this.input.on('weaponSlot', (slot) => {
      if (this.buildMode && this.state === 'playing') {
        this.selectTrapIndex(slot - 1);
      } else {
        this.selectWeaponSlot(slot);
      }
    });

    this.onStartKey = (e) => {
      if (this.state === 'buff_choice') {
        if (e.code === 'Digit1') this.chooseBossBuff('heart');
        else if (e.code === 'Digit2') this.chooseBossBuff('rage');
        else if (e.code === 'Digit3') this.chooseBossBuff('swift');
        return;
      }
      if (this.state === 'start' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.startGame();
      }
    };
    window.addEventListener('keydown', this.onStartKey);
  }

  isNearLake() {
    const checkEllipse = (x, z, rx, rz) => {
      const dx = this.hero.x - x;
      const dz = this.hero.z - z;
      return (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1;
    };
    if (
      checkEllipse(
        WORLD_3D.LAKE_POS.x,
        WORLD_3D.LAKE_POS.z,
        WORLD_3D.LAKE_RADIUS_X + WORLD_3D.LAKE_INTERACT_MARGIN,
        WORLD_3D.LAKE_RADIUS_Z + WORLD_3D.LAKE_INTERACT_MARGIN
      )
    ) {
      return true;
    }
    const sp = WORLD_3D.SECOND_POND;
    return checkEllipse(sp.x, sp.z, sp.rx + sp.interactMargin, sp.rz + sp.interactMargin);
  }

  isNearTree() {
    const dist = Math.hypot(this.hero.x - this.tree.x, this.hero.z - this.tree.z);
    return dist <= WORLD_3D.TREE_INTERACT_RADIUS + this.tree.trunkRadius * 0.5;
  }

  handleInteract() {
    if (this.state !== 'playing') return;

    if (this.isNearLake()) {
      const collected = this.hero.collectWater();
      if (collected > 0) {
        this.hero.playFillAnimation();
        this.audio.playCollect();
        this.spawnWaterSplash(this.hero.x - 0.5, 0.5, this.hero.z);
        this.overlay.showToast(`+${collected}L Water Collected`);
      } else {
        this.overlay.showToast('Vessel Full!');
      }
      this.syncHud();
      return;
    }

    if (this.isNearTree()) {
      // Repair any damaged or broken Tree Defence slot with carried water first
      if (this.hero.water > 0 && this.tree.hasDamagedDefence()) {
        const rep = this.tree.repairDefencesWithWater(this.hero.water);
        if (rep) {
          this.hero.spendWater(rep.waterSpent);
          this.hero.playPourAnimation();
          this.audio.playHeal();
          this.spawnWaterSplash(this.tree.x, 0.9, this.tree.z);
          this.spawnFloating3D(this.tree.x, 2.2, this.tree.z, `+${rep.healedAmount} ${rep.repairedName}`, '#52d17c');
          this.overlay.showToast(`Repaired ${rep.repairedName} (-${rep.waterSpent}L Water)`);
          if (rep.wallRestored) this.syncDynamicCollidersAndNav();
          this.syncHud();
          return;
        }
      }

      if (this.tree.isMaxStage) {
        this.overlay.showToast('God Tree Reached!');
        return;
      }
      if (this.tree.bossLocked) {
        this.overlay.showToast(`Defeat ${this.activeBoss?.name || 'the Boss'} first!`);
        return;
      }
      if (this.hero.water <= 0) {
        this.overlay.showToast('Collect Water at the Lake!');
        return;
      }

      const result = this.tree.addWater(this.hero.water);
      if (result.poured > 0) {
        this.hero.spendWater(result.poured);
        this.hero.playPourAnimation();
        this.audio.playPour();
        this.spawnWaterSplash(this.tree.x, 0.8, this.tree.z);
        this.overlay.hideTutorial();

        if (result.reachedGoal) {
          this.spawnStageBoss();
        } else {
          this.overlay.showToast(`Poured ${result.poured}L`);
        }
        this.syncHud();
      }
    }
  }

  findAutoAimTarget(maxRange) {
    let best = null;
    let bestDist = maxRange;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - this.hero.x, m.z - this.hero.z) - m.radius;
      if (d <= bestDist) {
        bestDist = d;
        best = m;
      }
    }
    return best;
  }

  handleAttack() {
    if (this.state !== 'playing') return;
    if (this.hero.attackCooldown > 0) return;

    const weapon = this.hero.weapon;
    const dmg = Math.round(weapon.damage * this.hero.getDamageMultiplier());
    this.hero.attackCooldown = weapon.cooldownMs / 1000;

    // Hero immediately turns toward crosshair direction when attacking
    this.hero.faceDirectionImmediate(this.cameraRig.activeYaw);
    const range3D = weapon.range * WORLD_3D.SCALE;
    this.overlay.pulseCrosshair();
    this.hero.playAttackAnimation();
    this.audio.playAttack(weapon.id);

    if (weapon.isRanged) {
      const spawnDist = this.hero.radius + 0.4;
      const sx = this.hero.x + Math.sin(this.hero.facingAngle) * spawnDist;
      const sz = this.hero.z + Math.cos(this.hero.facingAngle) * spawnDist;
      const sy = 1.05;
      const muzzle = new THREE.Vector3(sx, sy, sz);
      const aimDir = this.cameraRig.getCrosshairAimDirection(muzzle);
      aimDir.y = THREE.MathUtils.clamp(aimDir.y, -0.25, 0.25);
      aimDir.normalize();

      const isFireStaff = weapon.projectileType === 'fireball';
      this.spawnHitBurst(sx, sz, isFireStaff ? 0xff6b35 : 0xfff3a1, isFireStaff ? 5 : 3);
      const proj = new Projectile3D(
        this.scene,
        sx,
        sy,
        sz,
        aimDir,
        weapon.projectileSpeed * WORLD_3D.SCALE,
        dmg,
        range3D,
        weapon.knockback * WORLD_3D.SCALE,
        {
          kind: weapon.projectileType || 'bullet',
          aoeRadius: (weapon.aoeRadius || 0) * WORLD_3D.SCALE,
          burnDps: (weapon.burnDps || 0) * this.hero.getDamageMultiplier(),
          burnDuration: (weapon.burnDurationMs || 0) / 1000,
        }
      );
      this.projectiles.push(proj);
      return;
    }

    // Melee attack (Fist / Katana / Spear)
    const slashColor =
      this.hero.buffs.rage > 0
        ? 0xff4757
        : weapon.id === 'katana'
          ? 0x8cf0ff
          : weapon.id === 'spear'
            ? 0xa8e6cf
            : 0xffeaa7;
    this.spawnSlashArc(
      this.hero.x,
      this.hero.z,
      this.hero.facingAngle,
      range3D,
      weapon.arcDeg,
      slashColor
    );

    const halfArcRad = THREE.MathUtils.degToRad(weapon.arcDeg / 2);
    let hitAny = false;

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (!m.alive) continue;

      const dx = m.x - this.hero.x;
      const dz = m.z - this.hero.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range3D + m.radius) continue;

      const angleTo = Math.atan2(dx, dz);
      let diff = angleTo - this.hero.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      if (
        Math.abs(diff) <= halfArcRad ||
        (dist <= this.hero.radius + m.radius + 0.4 && Math.abs(diff) <= Math.PI * 0.6)
      ) {
        const kb = weapon.knockback * WORLD_3D.SCALE;
        const died = m.takeDamage(dmg, Math.sin(angleTo) * kb, Math.cos(angleTo) * kb);
        hitAny = true;
        this.spawnHitBurst(m.x, m.z, this.hero.buffs.rage > 0 ? 0xff4757 : 0xffd166, 5);
        this.spawnFloating3D(
          m.x,
          1.3,
          m.z,
          `-${dmg}`,
          this.hero.buffs.rage > 0 ? '#ff6b6b' : '#ffd166'
        );
        this.hero.stamina = Math.min(this.hero.maxStamina, this.hero.stamina + 8);

        if (m.isBoss) this.syncHud();
        if (died) this.onMonsterDefeated(m, i);
      }
    }

    if (hitAny) {
      this.audio.playHit();
      this.cameraRig.shake(0.08, 0.14);
      this.syncHud();
    }
  }

  handleSuperPower() {
    if (this.state !== 'playing') return;
    if (this.hero.stamina < this.hero.superCost) {
      this.overlay.showToast('Not enough Stamina!');
      return;
    }

    this.hero.stamina -= this.hero.superCost;
    this.hero.invulnTimer = Math.max(this.hero.invulnTimer, 0.75);
    if (this.hero.hp < this.hero.maxHp) {
      const heal = Math.min(15, this.hero.maxHp - this.hero.hp);
      this.hero.hp += heal;
      this.spawnFloating3D(this.hero.x, 2.0, this.hero.z, `+${Math.round(heal)}`, '#8bf587');
    }
    this.hero.playSuperAnimation();
    this.audio.playSuperPower();

    const novaRadius = 6.2;
    const novaDamage = Math.round((75 + this.tree.stageNumber * 15) * this.hero.getDamageMultiplier());
    this.spawnRing(this.hero.x, this.hero.z, 0xffe066, novaRadius, 0.45);
    this.spawnRing(this.hero.x, this.hero.z, 0x6fd464, novaRadius * 0.78, 0.36);
    this.spawnEvolutionParticles(this.hero.x, this.hero.z);
    this.cameraRig.shake(0.24, 0.3);

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (!m.alive) continue;
      const dx = m.x - this.hero.x;
      const dz = m.z - this.hero.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= novaRadius + m.radius) {
        const ang = Math.atan2(dx, dz);
        const died = m.takeDamage(
          novaDamage,
          Math.sin(ang) * 11,
          Math.cos(ang) * 11,
          1.4
        );
        this.spawnHitBurst(m.x, m.z, 0xffe066, 8);
        this.spawnFloating3D(m.x, 1.5, m.z, `-${novaDamage}`, '#ffe066');
        if (died) this.onMonsterDefeated(m, i);
      }
    }

    this.overlay.showToast('NATURE NOVA!');
    this.syncHud();
  }

  spawnStageBoss() {
    if (this.activeBoss) return;
    const pos = this.waveManager.pickSpawnPointAroundLake();
    const boss = new Boss3D(this.scene, pos.x, pos.z, this.tree.stageNumber, this.difficultyKey);
    this.activeBoss = boss;
    this.monsters.push(boss);

    this.spawnRing(boss.x, boss.z, 0xff6b35, 3.8, 0.5);
    this.cameraRig.shake(0.26, 0.28);
    this.audio.playBossSpawn();
    this.overlay.showCinematicBanner('boss', '☠️ LAKE GUARDIAN EMERGES!', boss.name, 2600);
    this.syncHud();
  }

  onMonsterDefeated(monster, index) {
    this.spawnDeathPuff(monster.x, monster.z, monster.color, Boolean(monster.isBoss));
    this.audio.playDefeat();

    if (monster.isBoss) {
      if (monster.auraDrop > 0) {
        this.pickups.push(new Pickup3D(this.scene, monster.x - 0.5, monster.z, 'aura', monster.auraDrop));
      }
      if (monster.coinDrop > 0) {
        this.pickups.push(new Pickup3D(this.scene, monster.x + 0.5, monster.z, 'coin', monster.coinDrop));
      }
      this.activeBoss = null;
      monster.dispose();
      this.monsters.splice(index, 1);

      const evoRes = this.tree.unlockAndEvolve();
      if (evoRes && evoRes.evolved) {
        this.world.setTreeRadius(this.tree.trunkRadius);
        this.world.setGreenProgress(this.tree.stageNumber);
        this.syncDynamicCollidersAndNav();
        this.spawnEvolutionParticles(this.tree.x, this.tree.z);
        this.cameraRig.shake(0.32, 0.34);
        this.cameraRig.triggerEvolutionPullback(2.6, Math.min(9.0, 3.0 + this.tree.stageNumber * 1.1));
        this.audio.playEvolve();

        const defenceNote =
          evoRes.unlockedDefences?.length > 0
            ? ` • Unlocked Tree Defence: ${evoRes.unlockedDefences.join(', ')}!`
            : '';

        if (this.tree.stageNumber === 3) {
          this.overlay.showCinematicBanner('evolve', '🌿 YOUNG TREE AWAKENED (2m)!', `Roots slow enemies${defenceNote}`, 2800);
        } else if (this.tree.stageNumber === 4) {
          this.overlay.showCinematicBanner('evolve', '🍎 BIG TREE AWAKENED (5m)!', `Healing Fruit & Thorn Bolts unlocked${defenceNote}`, 2800);
          this.fruitTimer = 2.5;
          this.thornBoltTimer = 1.6;
        } else if (this.tree.stageNumber === 5) {
          this.overlay.showCinematicBanner('evolve', '🌳 FULL-GROWN TREE (9m)!', `Towering canopy & stronger thorn bolts!`, 2800);
        } else {
          this.overlay.showCinematicBanner('evolve', `✨ ${this.tree.stageName.toUpperCase()} (${this.tree.stageConfig.heightMeters}m)!`, `The island blooms${defenceNote}`, 2600);
        }

        if (this.tree.isMaxStage) {
          this.triggerGodTreePulse(true);
          this.triggerVictory();
          return;
        }

        // Bosses always offer one chosen buff plus Fire Aura
        this.state = 'buff_choice';
        this.input.clearAll();
        this.input.exitPointerLock();
        this.overlay.setPrompt('');
        this.overlay.showBuffChoice(monster.name);
      }
      this.syncHud();
      return;
    }

    if (monster.coinDrop > 0) {
      this.pickups.push(new Pickup3D(this.scene, monster.x, monster.z, 'coin', monster.coinDrop));
    }
    if (Math.random() < GAME_CONFIG.BUFFS.DROP_CHANCE) {
      const buffType =
        Math.random() < GAME_CONFIG.BUFFS.SWIFT_SHARE
          ? 'swift'
          : monster.typeKey === 'brute'
            ? 'rage'
            : 'heart';
      const lifetimeSec = GAME_CONFIG.BUFFS.PICKUP_LIFETIME_MS / 1000;
      this.pickups.push(
        new Pickup3D(this.scene, monster.x + 0.35, monster.z - 0.25, buffType, 1, lifetimeSec)
      );
    }
    monster.dispose();
    this.monsters.splice(index, 1);
  }

  applyBuffPickup(buffType) {
    const res = this.hero.applyBuff(buffType);
    if (!res) return;
    if (buffType === 'heart') {
      this.audio.playBuffHeart();
      this.spawnRing(this.hero.x, this.hero.z, GAME_CONFIG.BUFFS.HEART_FRUIT.color, 2.5, 0.45);
      this.spawnFloating3D(this.hero.x, 2.0, this.hero.z, `+${res.healed} HP`, '#52d17c');
      this.overlay.showToast(`Heart Fruit: +${res.healed} HP!`);
    } else if (buffType === 'rage') {
      this.audio.playBuffRage();
      this.spawnRing(this.hero.x, this.hero.z, GAME_CONFIG.BUFFS.RAGE_ORB.color, 2.7, 0.45);
      this.spawnFloating3D(this.hero.x, 2.0, this.hero.z, 'RAGE 2x!', '#ff4757');
      this.overlay.showToast('Rage Orb: Double Damage (15s)!');
    } else if (buffType === 'swift') {
      this.audio.playBuffSwift();
      this.spawnRing(this.hero.x, this.hero.z, GAME_CONFIG.BUFFS.SWIFT_WIND.color, 2.7, 0.45);
      this.spawnFloating3D(this.hero.x, 2.0, this.hero.z, 'SWIFT +30%!', '#4cc9f0');
      this.overlay.showToast('Swift Wind: +30% Speed & Fast Carry (15s)!');
    }
    this.syncHud();
  }

  chooseBossBuff(buffId) {
    if (this.state !== 'buff_choice') return;
    this.overlay.hideBuffChoice();
    this.state = 'playing';
    this.input.clearAll();
    this.applyBuffPickup(buffId);
  }

  damageHero = (amount, fromX, fromZ) => {
    if (this.state !== 'playing') return;
    if (!this.hero.takeDamage(amount)) return;

    this.cameraRig.shake(0.14, 0.22);
    this.audio.playPlayerHurt();
    this.spawnFloating3D(this.hero.x, 1.8, this.hero.z, `-${amount}`, '#ff6b6b');
    const ang = Math.atan2(this.hero.x - fromX, this.hero.z - fromZ);
    this.hero.x += Math.sin(ang) * 0.65;
    this.hero.z += Math.cos(ang) * 0.65;
    this.syncHud();

    if (this.hero.hp <= 0) {
      this.hero.playDefeatAnimation();
      this.endGame(false, 'You fell defending the Seed.');
    }
  };

  damageTree = (amount) => {
    if (this.state !== 'playing') return;
    if (!this.tree.takeDamage(amount)) return;

    this.cameraRig.shake(0.08, 0.12);
    this.audio.playTreeHurt();
    this.spawnFloating3D(this.tree.x, 1.8, this.tree.z, `-${amount}`, '#ff8a5b');
    this.syncHud();

    if (this.tree.hp <= 0) {
      this.endGame(false, 'The Seed withered before reaching Godhood.');
    }
  };

  triggerVictory() {
    for (const m of this.monsters) {
      this.spawnDeathPuff(m.x, m.z, m.color, false);
      m.dispose();
    }
    this.monsters = [];
    this.activeBoss = null;

    const wealth = GAME_CONFIG.VICTORY.WEALTH_COINS;
    this.hero.coins += wealth;
    this.world.setGreenProgress(GAME_CONFIG.TREE_STAGES.length);
    this.audio.playVictory();
    this.spawnEvolutionParticles(this.tree.x, this.tree.z);
    this.spawnNewSeedDrop();
    this.syncHud();
    this.endGame(true, `God Tree (16m) awakens! +${wealth} Coins • 1 New Seed Dropped!`);
  }

  continueEndless() {
    if (this.state !== 'ended') return;
    this.endlessMode = true;
    this.state = 'playing';
    this.overlay.hideEndScreen();
    this.overlay.showHud(true);
    this.audio.startMusic();
    this.overlay.showToast('God Tree Guardian Pulse active every 30s!');
    this.syncHud();
  }

  spawnNewSeedDrop() {
    const sx = this.tree.x + 2.6;
    const sz = this.tree.z + 1.4;
    const seed = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xd49b54,
        emissive: 0xf9ca24,
        emissiveIntensity: 0.6,
      })
    );
    seed.scale.set(0.85, 1.35, 0.85);
    seed.position.set(sx, 0.6, sz);
    seed.castShadow = true;
    this.scene.add(seed);
  }

  spawnFloating3D(wx, wy, wz, text, color) {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.cameraRig.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (-v.y * 0.5 + 0.5) * h;
    if (v.z < 1) {
      this.overlay.spawnDamageText(sx, sy, text, color);
    }
  }

  setDifficulty(diffKey) {
    if (!GAME_CONFIG.DIFFICULTIES[diffKey]) return;
    this.difficultyKey = diffKey;
    if (this.waveManager) {
      this.waveManager.difficultyKey = diffKey;
    }
    this.overlay.setDifficultyUi(diffKey);
    this.overlay.showToast(`Difficulty: ${GAME_CONFIG.DIFFICULTIES[diffKey].label}`);
  }

  printBalanceReport() {
    const diff = GAME_CONFIG.DIFFICULTIES[this.difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;
    const totalWater = GAME_CONFIG.TREE_STAGES.reduce((sum, s) => sum + (s.waterToNext || 0), 0);
    const totalBossAura = [1, 2, 3, 4, 5].reduce(
      (sum, st) => sum + (GAME_CONFIG.BOSSES[st]?.auraDrop || 0),
      0
    );
    const lines = [
      `=== GOD SEED 3D BALANCE REPORT (F9) ===`,
      `Difficulty: ${diff.label} (HP x${diff.monsterHpMult}, DMG x${diff.monsterDmgMult}, Spd x${diff.monsterSpeedMult}, Regen x${diff.regenMult}, WaveSize x${diff.waveSizeMult})`,
      `Hero: ${GAME_CONFIG.PLAYER.MAX_HP} HP | Invuln: ${GAME_CONFIG.PLAYER.INVULN_MS}ms | Safe Regen: ${(GAME_CONFIG.PLAYER.PASSIVE_REGEN_PER_SEC * diff.regenMult).toFixed(1)} HP/s | Wave Heal: +${Math.round(GAME_CONFIG.PLAYER.WAVE_CLEAR_HEAL * diff.regenMult)} HP`,
      `Telegraph: ${GAME_CONFIG.MONSTERS.ATTACK_WINDUP_MS}ms wind-up | Tree Bite Mult: ${GAME_CONFIG.MONSTERS.TREE_ATTACK_COOLDOWN_MULT}x slower`,
      `Hits (${diff.label}): Mudling ${Math.round(GAME_CONFIG.MONSTERS.TYPES.imp.damage * diff.monsterDmgMult)} | Fang ${Math.round(GAME_CONFIG.MONSTERS.TYPES.brute.damage * diff.monsterDmgMult)} | Boss ${Math.round(GAME_CONFIG.BOSSES[1].damage * diff.monsterDmgMult)}`,
      `Waves: Stage1=${this.waveManager.getWaveSize(1, 1)}..${this.waveManager.getWaveSize(1, 3)} | Stage6=${this.waveManager.getWaveSize(6, 2)} (Cap ${GAME_CONFIG.WAVES.MAX_WAVE_COUNT}) | Rest ${GAME_CONFIG.WAVES.REST_BETWEEN_WAVES_MS / 1000}s`,
      `Water Needed (6 Stages): 5+15+25+35+50 = ${totalWater}L | Target Run: ${(GAME_CONFIG.TARGET_RUN_SECONDS / 60).toFixed(0)} min (10-15m)`,
      `Boss Fire Aura Total: ${totalBossAura} (Stages 1->5: 1+2+2+2+3)`,
      `Traps: ${GAME_CONFIG.TRAPS.map((t) => `${t.name} (${t.costCoins}c, max ${t.maxCount})`).join(', ')}`,
      `Weapons:`,
      ...GAME_CONFIG.WEAPON_UPGRADES.map(
        (w) => `  - ${w.name}: ${w.damage} DMG, ${(w.cooldownMs / 1000).toFixed(2)}s CD (${Math.round((w.damage * 1000) / w.cooldownMs)} DPS), Cost ${w.costAura} Aura`
      ),
      `Containers:`,
      ...GAME_CONFIG.WATER_UPGRADES.map(
        (u) => `  - ${u.name}: ${u.capacity}L, ${u.costCoins} Coins (${Math.round((u.speedMult ?? 1) * 100)}% speed)`
      ),
    ];
    const report = lines.join('\n');
    console.info(report);
    this.overlay.toggleBalancePanel(report);
    return report;
  }

  toggleShop(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused' && this.state !== 'shop' && this.state !== 'map') return;
    const open = typeof forceState === 'boolean' ? forceState : this.state !== 'shop';
    this.input.clearAll();
    if (open) {
      this.state = 'shop';
      this.buildMode = false;
      if (this.buildGhost) this.buildGhost.visible = false;
      this.input.exitPointerLock();
      this.audio.playShopToggle();
      this.overlay.hidePauseScreen();
      this.overlay.hideFullMap();
      this.overlay.setPrompt('');
      this.overlay.showShop(this.getHudSnapshot());
    } else {
      this.state = 'playing';
      this.audio.playShopToggle();
      this.overlay.hideShop();
    }
  }

  toggleMap(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused' && this.state !== 'map') return;
    const open = typeof forceState === 'boolean' ? forceState : this.state !== 'map';
    this.input.clearAll();
    if (open) {
      this.state = 'map';
      this.buildMode = false;
      if (this.buildGhost) this.buildGhost.visible = false;
      this.input.exitPointerLock();
      this.overlay.hidePauseScreen();
      this.overlay.setPrompt('');
      this.overlay.showFullMap(this.getNavSnapshot());
    } else {
      this.state = 'playing';
      this.overlay.hideFullMap();
    }
  }

  buyWaterUpgrade(index) {
    if (!this.hero.buyWaterUpgrade(index)) return;
    const item = GAME_CONFIG.WATER_UPGRADES[index];
    this.audio.playShopBuy();
    this.overlay.showToast(`Equipped ${item.name}!`);
    this.syncHud();
    if (this.state === 'shop') {
      this.overlay.renderShop(this.getHudSnapshot());
    }
  }

  buyOrEquipWeapon(index) {
    if (!this.hero.buyOrEquipWeapon(index)) return;
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    this.audio.playShopBuy();
    this.overlay.showToast(`Equipped ${item.name}!`);
    this.syncHud();
    if (this.state === 'shop') {
      this.overlay.renderShop(this.getHudSnapshot());
    }
  }

  buyTrap(trapId) {
    if (!this.hero.buyTrap(trapId)) return;
    const item = GAME_CONFIG.TRAPS.find((t) => t.id === trapId);
    this.audio.playShopBuy();
    this.overlay.showToast(`Bought ${item?.name || trapId} (+1)! Press B to place`);
    this.syncHud();
    if (this.state === 'shop') {
      this.overlay.renderShop(this.getHudSnapshot());
    }
  }

  toggleBuildMode(forceState) {
    if (this.state !== 'playing') return;
    const next = typeof forceState === 'boolean' ? forceState : !this.buildMode;
    this.buildMode = next;
    if (this.buildMode) {
      this.rebuildBuildGhost();
      this.updateBuildGhost();
      this.overlay.showToast('Build Mode ON (Click/Space: Place • R: Rotate • B: Exit)');
    } else if (this.buildGhost) {
      this.buildGhost.visible = false;
    }
    this.syncHud();
  }

  selectTrapIndex(idx) {
    if (idx < 0 || idx >= GAME_CONFIG.TRAPS.length) return;
    this.selectedTrapIndex = idx;
    if (this.buildMode) {
      this.rebuildBuildGhost();
      this.updateBuildGhost();
    }
    this.syncHud();
  }

  rotateBuildGhost() {
    if (!this.buildMode || this.state !== 'playing') return;
    this.buildRotation = (this.buildRotation + Math.PI / 4) % (Math.PI * 2);
    if (this.buildGhost) this.buildGhost.rotation.y = this.buildRotation;
  }

  rebuildBuildGhost() {
    if (this.buildGhost) {
      this.scene.remove(this.buildGhost);
      this.buildGhost.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this.buildGhost = null;
    }
    const cfg = GAME_CONFIG.TRAPS[this.selectedTrapIndex] || GAME_CONFIG.TRAPS[0];
    this.buildGhostType = cfg.id;
    this.buildGhost = buildTrapVisual(cfg.id, true);
    this.buildGhost.rotation.y = this.buildRotation;
    this.buildGhost.visible = this.buildMode;
    this.scene.add(this.buildGhost);
  }

  evaluateTrapPlacement(x, z, cfg) {
    if (cfg.requiresWeapon && !this.hero.ownedWeapons.has(cfg.requiresWeapon)) {
      return { valid: false, reason: 'Requires Fire Staff!' };
    }
    const stock = this.hero.trapStock[cfg.id] || 0;
    if (stock <= 0) {
      return { valid: false, reason: `Out of ${cfg.name} stock (Buy in Shop)` };
    }
    const placedCount = this.traps.filter((t) => t.alive && t.id === cfg.id).length;
    if (placedCount >= cfg.maxCount) {
      return { valid: false, reason: `Max ${cfg.maxCount} ${cfg.name}s placed!` };
    }
    if (Math.hypot(x, z) > WORLD_3D.ISLAND_SAFE_RADIUS - 2.4) {
      return { valid: false, reason: 'Too close to edge cliff!' };
    }
    if (Math.hypot(x - this.tree.x, z - this.tree.z) < this.tree.trunkRadius + cfg.radius + 1.35) {
      return { valid: false, reason: 'Too close to Sacred Tree!' };
    }
    for (const p of WORLD_3D.PORTALS) {
      if (Math.hypot(x - p.x, z - p.z) < 4.5) {
        return { valid: false, reason: 'Cannot block Monster Portal!' };
      }
    }
    for (const l of this.world.colliders.lakes || []) {
      const dx = x - l.x;
      const dz = z - l.z;
      const rx = l.rx + cfg.radius + 0.6;
      const rz = l.rz + cfg.radius + 0.6;
      if ((dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1) {
        return { valid: false, reason: 'Cannot build in water!' };
      }
    }
    for (const c of this.world.colliders.circles || []) {
      if (c.kind === 'tree') continue;
      if (Math.hypot(x - c.x, z - c.z) < c.radius + cfg.radius + 0.35) {
        return { valid: false, reason: 'Blocked by rock/tree obstacle!' };
      }
    }
    for (const b of this.world.colliders.boxes || []) {
      const pad = cfg.radius + 0.35;
      if (x >= b.x - b.halfW - pad && x <= b.x + b.halfW + pad && z >= b.z - b.halfD - pad && z <= b.z + b.halfD + pad) {
        return { valid: false, reason: 'Blocked by stone wall!' };
      }
    }
    for (const tr of this.traps) {
      if (!tr.alive) continue;
      if (Math.hypot(x - tr.x, z - tr.z) < 1.65) {
        return { valid: false, reason: 'Overlaps another trap!' };
      }
    }
    if (cfg.blocking && Math.hypot(x - this.hero.x, z - this.hero.z) < this.hero.radius + cfg.radius + 0.25) {
      return { valid: false, reason: 'Too close to Hero!' };
    }
    return { valid: true, reason: '' };
  }

  updateBuildGhost() {
    if (!this.buildMode || this.state !== 'playing') {
      if (this.buildGhost) this.buildGhost.visible = false;
      return;
    }
    const cfg = GAME_CONFIG.TRAPS[this.selectedTrapIndex] || GAME_CONFIG.TRAPS[0];
    if (!this.buildGhost || this.buildGhostType !== cfg.id) {
      this.rebuildBuildGhost();
    }
    const placeDist = 3.8;
    const rawX = this.hero.x + Math.sin(this.cameraRig.activeYaw) * placeDist;
    const rawZ = this.hero.z + Math.cos(this.cameraRig.activeYaw) * placeDist;
    const gx = Math.round(rawX);
    const gz = Math.round(rawZ);
    this.buildGhostPos = { x: gx, z: gz };

    const check = this.evaluateTrapPlacement(gx, gz, cfg);
    this.buildGhostValid = check.valid;
    this.buildGhostReason = check.reason;

    this.buildGhost.visible = true;
    this.buildGhost.position.set(gx, 0, gz);
    this.buildGhost.rotation.y = this.buildRotation;

    const tint = check.valid ? 0x52d17c : 0xff4757;
    this.buildGhost.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material.color?.setHex(tint);
        o.material.emissive?.setHex(tint);
        o.material.emissiveIntensity = 0.45;
      }
    });
  }

  placeSelectedTrap() {
    if (!this.buildMode || this.state !== 'playing') return false;
    const cfg = GAME_CONFIG.TRAPS[this.selectedTrapIndex] || GAME_CONFIG.TRAPS[0];
    this.updateBuildGhost();
    const { x, z } = this.buildGhostPos;
    const check = this.evaluateTrapPlacement(x, z, cfg);
    if (!check.valid) {
      this.overlay.showToast(check.reason || 'Invalid spot!');
      return false;
    }
    this.hero.trapStock[cfg.id] = Math.max(0, (this.hero.trapStock[cfg.id] || 0) - 1);
    const trap = new Trap3D(this.scene, x, z, this.buildRotation, cfg.id);
    this.traps.push(trap);
    this.audio.playBuild();
    this.spawnRing(x, z, cfg.color || 0x52d17c, 1.8, 0.3);
    this.syncDynamicCollidersAndNav();
    this.overlay.showToast(`Placed ${cfg.name}!`);
    this.syncHud();
    return true;
  }

  syncDynamicCollidersAndNav() {
    const blockers = [
      ...this.traps.filter((t) => t.alive && t.blocking),
      ...this.tree.getActiveWallDefences(),
    ];
    this.world.colliders.dynamicCircles = blockers;
    if (this.pathfinder) {
      this.pathfinder.updateDynamicObstacles(blockers);
    }
  }

  handleObstacleDamaged = (obstacle, dmg) => {
    if (!obstacle) return;
    if (obstacle.cfg && obstacle.id && obstacle.id.includes('_')) {
      // Tree orbital defence slot
      const broke = this.tree.damageDefence(obstacle, dmg);
      this.audio.playTreeHurt();
      this.spawnFloating3D(obstacle.x, 1.7, obstacle.z, `-${dmg}`, '#ff8a5b');
      if (broke) {
        this.audio.playTrapBreak();
        this.spawnDeathPuff(obstacle.x, obstacle.z, 0x8f5d32, false);
        this.overlay.showToast(`${obstacle.name} broken! Repair with Water (E) at Tree`);
        this.syncDynamicCollidersAndNav();
      }
      return;
    }

    // Player-placed Trap / Barricade
    const broke = obstacle.takeDamage(dmg);
    this.audio.playTreeHurt();
    this.spawnFloating3D(obstacle.x, 1.5, obstacle.z, `-${dmg}`, '#ffa502');
    if (broke) {
      this.audio.playTrapBreak();
      this.spawnDeathPuff(obstacle.x, obstacle.z, obstacle.cfg?.color || 0x9b6b43, false);
      obstacle.dispose();
      const idx = this.traps.indexOf(obstacle);
      if (idx !== -1) this.traps.splice(idx, 1);
      this.syncDynamicCollidersAndNav();
      this.overlay.showToast(`${obstacle.name} destroyed!`);
      this.syncHud();
    }
  };

  selectWeaponSlot(slotNumber) {
    if (this.state !== 'playing') return;
    const index = slotNumber - 1;
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    if (!item) return;
    if (!this.hero.equipOwnedWeapon(index)) {
      this.overlay.showToast(`Unlock ${item.name} in Shop (${item.costAura} Aura)`);
      return;
    }
    this.audio.playShopToggle();
    this.overlay.showToast(`Switched to ${item.name}`);
    this.syncHud();
  }

  toggleMute() {
    this.audio.toggleMute();
    this.syncHud();
  }

  endGame(won, msg) {
    this.state = 'ended';
    this.buildMode = false;
    if (this.buildGhost) this.buildGhost.visible = false;
    this.input.clearAll();
    this.input.exitPointerLock();
    this.hero.clearBuffs();
    this.overlay.hideBuffChoice();
    this.overlay.hideFullMap();
    this.overlay.hideTutorial();
    this.overlay.hideCinematicBanner();
    this.overlay.hideToast();
    this.audio.stopMusic();
    if (!won) this.audio.playGameOver();
    this.overlay.setPrompt('');
    this.syncHud();
    this.overlay.showEndScreen(won, msg);
  }

  spawnSlashArc(x, z, angle, range, arcDeg, color) {
    const arcRad = THREE.MathUtils.degToRad(arcDeg);
    const geo = new THREE.RingGeometry(range * 0.45, range, 18, 1, -arcRad / 2, arcRad);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = angle - Math.PI / 2;
    mesh.position.set(x, 0.85, z);
    this.scene.add(mesh);

    this.rings.push({ mesh, life: 0.14, maxLife: 0.14, startScale: 1, endScale: 1.08 });
  }

  spawnRing(x, z, color, maxRadius, duration = 0.4) {
    const geo = new THREE.RingGeometry(0.65, 1.0, 28);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);

    this.rings.push({ mesh, life: duration, maxLife: duration, startScale: 0.4, endScale: maxRadius });
  }

  spawnHitBurst(x, z, color, count = 5) {
    const geo = new THREE.SphereGeometry(0.11, 5, 5);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.75, z);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 2.5;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.8 + Math.random() * 1.8,
        vz: Math.sin(a) * spd,
        life: 0.3,
        maxLife: 0.3,
        gravity: 8,
      });
    }
  }

  spawnDeathPuff(x, z, color, isBoss) {
    const count = isBoss ? 12 : 6;
    const geo = new THREE.SphereGeometry(isBoss ? 0.32 : 0.2, 7, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? color : 0xf4efe6,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.45, z);
      this.scene.add(mesh);
      const a = (Math.PI * 2 * i) / count;
      const spd = (isBoss ? 3.2 : 1.8) + Math.random();
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.4 + Math.random() * 1.6,
        vz: Math.sin(a) * spd,
        life: 0.38,
        maxLife: 0.38,
        gravity: 2.5,
      });
    }
  }

  spawnWaterSplash(x, y, z) {
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xd9f7ff : 0x4cc9f0,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.4;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 2.0,
        vz: Math.sin(angle) * spd,
        life: 0.45,
        maxLife: 0.45,
        gravity: 9.5,
      });
    }
  }

  spawnEvolutionParticles(x, z) {
    const geo = new THREE.SphereGeometry(0.14, 7, 6);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x8be072 : 0xffd166,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 1.0, z);
      this.scene.add(mesh);

      const angle = (Math.PI * 2 * i) / 18;
      const spd = 2.6 + Math.random() * 2.4;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.4 + Math.random() * 2.6,
        vz: Math.sin(angle) * spd,
        life: 0.72,
        maxLife: 0.72,
        gravity: 5.5,
      });
    }
  }

  updateParticlesAndRings(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = p.life / p.maxLife;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, prog);
      r.mesh.scale.set(sc, sc, 1);
      r.mesh.material.opacity = (1 - prog) * 0.85;
    }
  }

  triggerGodTreePulse(silentWin = false) {
    const cfg = GAME_CONFIG.TREE_STAGES[GAME_CONFIG.TREE_STAGES.length - 1];
    const pulseRad = (cfg.pulseRadius || 380) * WORLD_3D.SCALE;
    const kb = (cfg.pulseKnockback || 420) * WORLD_3D.SCALE;
    const dmg = cfg.pulseDamage || 32;

    this.audio.playPulse();
    this.cameraRig.shake(0.28, 0.28);
    this.spawnRing(this.tree.x, this.tree.z, 0xffe066, pulseRad, 0.72);
    this.spawnRing(this.tree.x, this.tree.z, 0x8be072, pulseRad * 0.72, 0.56);

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (!m.alive) continue;
      const dx = m.x - this.tree.x;
      const dz = m.z - this.tree.z;
      const d = Math.hypot(dx, dz);
      if (d <= pulseRad + m.radius) {
        const ang = Math.atan2(dx, dz);
        const died = m.takeDamage(dmg, Math.sin(ang) * kb, Math.cos(ang) * kb, 0.8);
        this.spawnHitBurst(m.x, m.z, 0xffe066, 5);
        this.spawnFloating3D(m.x, 1.5, m.z, `-${dmg}`, '#ffe066');
        if (died) this.onMonsterDefeated(m, i);
      }
    }
    if (!silentWin) {
      this.overlay.showToast('✨ GOD TREE GUARDIAN PULSE!');
    }
  }

  updateTraps(dt) {
    let anyRemoved = false;
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.update(dt, this.cameraRig.camera.position);
      if (!tr.alive) continue;

      if (tr.id === 'mud') {
        let hitAny = false;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - tr.x, m.z - tr.z) <= tr.radius + m.radius) {
            m.applyTrapSlow(tr.cfg.slowFactor, 0.4);
            hitAny = true;
          }
        }
        if (hitAny && tr.takeDamage((tr.cfg.selfWearRate || 1.1) * dt)) {
          this.audio.playTrapBreak();
          tr.dispose();
          this.traps.splice(i, 1);
          anyRemoved = true;
        }
      } else if (tr.id === 'spike' && tr.cooldown <= 0) {
        const hits = [];
        for (let j = this.monsters.length - 1; j >= 0; j--) {
          const m = this.monsters[j];
          if (!m.alive) continue;
          if (Math.hypot(m.x - tr.x, m.z - tr.z) <= tr.radius + m.radius) {
            hits.push(m);
          }
        }
        if (hits.length > 0) {
          tr.cooldown = (tr.cfg.triggerCooldownMs || 1200) / 1000;
          tr.triggerFlash = 0.24;
          this.audio.playHit();
          for (const m of hits) {
            if (!m.alive) continue;
            m.applyTrapSlow(tr.cfg.slowFactor || 0.65, (tr.cfg.slowDurationMs || 1800) / 1000);
            const died = m.takeDamage(tr.cfg.damage || 14, 0, 0);
            this.spawnHitBurst(m.x, m.z, 0xcfd8dc, 3);
            this.spawnFloating3D(m.x, 1.35, m.z, `-${tr.cfg.damage || 14}`, '#dfe6e9');
            if (died) {
              const curIdx = this.monsters.indexOf(m);
              if (curIdx !== -1) this.onMonsterDefeated(m, curIdx);
            }
          }
          if (tr.takeDamage(tr.cfg.selfWearDamage || 6)) {
            this.audio.playTrapBreak();
            this.spawnDeathPuff(tr.x, tr.z, tr.cfg.color, false);
            tr.dispose();
            this.traps.splice(i, 1);
            anyRemoved = true;
          }
        }
      } else if (tr.id === 'firepot' && tr.cooldown <= 0) {
        const hits = [];
        for (let j = this.monsters.length - 1; j >= 0; j--) {
          const m = this.monsters[j];
          if (!m.alive) continue;
          if (Math.hypot(m.x - tr.x, m.z - tr.z) <= tr.radius + m.radius) {
            hits.push(m);
          }
        }
        if (hits.length > 0) {
          tr.cooldown = (tr.cfg.triggerCooldownMs || 1400) / 1000;
          tr.triggerFlash = 0.3;
          this.audio.playFireExplosion();
          this.spawnRing(tr.x, tr.z, 0xff5400, tr.radius * 1.15, 0.35);
          for (const m of hits) {
            if (!m.alive) continue;
            m.applyBurn(tr.cfg.burnDps || 14, (tr.cfg.burnDurationMs || 3200) / 1000);
            const died = m.takeDamage(tr.cfg.directDamage || 10, 0, 0);
            this.spawnFloating3D(m.x, 1.35, m.z, `-${tr.cfg.directDamage || 10}🔥`, '#ff7b54');
            if (died) {
              const curIdx = this.monsters.indexOf(m);
              if (curIdx !== -1) this.onMonsterDefeated(m, curIdx);
            }
          }
          if (tr.takeDamage(tr.cfg.selfWearDamage || 7)) {
            this.audio.playTrapBreak();
            this.spawnDeathPuff(tr.x, tr.z, tr.cfg.color, false);
            tr.dispose();
            this.traps.splice(i, 1);
            anyRemoved = true;
          }
        }
      }
    }
    if (anyRemoved) {
      this.syncDynamicCollidersAndNav();
    }
  }

  updateTreeAbilities(dt) {
    const cfg = this.tree.stageConfig;
    const slowRad = cfg.rootSlowRadius * WORLD_3D.SCALE;

    for (const m of this.monsters) {
      if (slowRad > 0) {
        const dist = Math.hypot(m.x - this.tree.x, m.z - this.tree.z);
        if (dist <= slowRad + m.radius) {
          m.slowFactor = m.isBoss ? 1 - (1 - cfg.rootSlowFactor) * 0.5 : cfg.rootSlowFactor;
        } else {
          m.slowFactor = 1;
        }
      } else {
        m.slowFactor = 1;
      }
    }

    // 3 Ring Defences: Thorn Roots & Lure Lantern
    this.thornTickTimer -= dt;
    const doThornDamage = this.thornTickTimer <= 0;
    if (doThornDamage) this.thornTickTimer = 0.7;

    for (const def of this.tree.getUnlockedDefences()) {
      if (def.hp <= 0) continue;
      if (def.id === 'thorn_roots') {
        const rad = def.cfg.auraRadius || 3.6;
        for (let i = this.monsters.length - 1; i >= 0; i--) {
          const m = this.monsters[i];
          if (!m.alive) continue;
          if (Math.hypot(m.x - def.x, m.z - def.z) <= rad + m.radius) {
            m.applyTrapSlow(def.cfg.slowFactor || 0.55, 0.35);
            if (doThornDamage) {
              const dmg = Math.max(2, Math.round((def.cfg.dps || 9) * 0.7));
              const died = m.takeDamage(dmg, 0, 0);
              this.spawnHitBurst(m.x, m.z, 0x52d17c, 2);
              this.spawnFloating3D(m.x, 1.35, m.z, `-${dmg}`, '#8be072');
              if (died) this.onMonsterDefeated(m, i);
            }
          }
        }
      } else if (def.id === 'lure_lantern' && def.cooldown <= 0) {
        const lureRad = def.cfg.lureRadius || 9.2;
        const lureDur = (def.cfg.lureDurationMs || 3000) / 1000;
        let luredCount = 0;
        for (const m of this.monsters) {
          if (!m.alive || m.isBoss) continue;
          if (Math.hypot(m.x - def.x, m.z - def.z) <= lureRad) {
            m.applyLure(def, lureDur);
            luredCount++;
          }
        }
        if (luredCount > 0) {
          def.cooldown = (def.cfg.lureCooldownMs || 6500) / 1000;
          this.spawnRing(def.x, def.z, 0xffd166, 3.0, 0.45);
        }
      }
    }

    // Surprise Stage 4+: Tree shoots light thorn bolts at closest monsters
    if (cfg.thornBoltIntervalMs > 0 && this.monsters.length > 0) {
      this.thornBoltTimer -= dt;
      if (this.thornBoltTimer <= 0) {
        const range3D = (cfg.thornBoltRange || 280) * WORLD_3D.SCALE;
        let closest = null;
        let bestDist = range3D;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - this.tree.x, m.z - this.tree.z);
          if (d <= bestDist) {
            bestDist = d;
            closest = m;
          }
        }
        if (closest) {
          this.thornBoltTimer = cfg.thornBoltIntervalMs / 1000;
          const originY = Math.min(4.2, Math.max(1.4, (cfg.heightMeters || 5) * 0.42));
          const origin = new THREE.Vector3(this.tree.x, originY, this.tree.z);
          const dir = new THREE.Vector3(closest.x - this.tree.x, 0.8 - originY, closest.z - this.tree.z).normalize();
          const bolt = new Projectile3D(
            this.scene,
            origin.x,
            origin.y,
            origin.z,
            dir,
            24,
            cfg.thornBoltDamage || 24,
            range3D + 3,
            3.5,
            { kind: 'thorn', fromTree: true }
          );
          this.projectiles.push(bolt);
          this.spawnHitBurst(this.tree.x, this.tree.z, 0x8be072, 3);
        } else {
          this.thornBoltTimer = 0.5;
        }
      }
    }

    // Surprise God Tree (Stage 6): 30s radial Guardian Pulse pushing everything back
    if (cfg.pulseIntervalMs > 0) {
      this.godPulseTimer -= dt;
      if (this.godPulseTimer <= 0) {
        this.godPulseTimer = cfg.pulseIntervalMs / 1000;
        this.triggerGodTreePulse(false);
      }
    }

    if (cfg.fruitHealIntervalMs > 0) {
      this.fruitTimer -= dt;
      if (this.fruitTimer <= 0) {
        this.fruitTimer = cfg.fruitHealIntervalMs / 1000;
        const activeFruits = this.pickups.filter((pk) => pk.alive && pk.type === 'fruit').length;
        if (activeFruits < (cfg.fruitMaxActive || 3)) {
          const a = Math.random() * Math.PI * 2;
          const d = this.tree.trunkRadius + 1.4 + Math.random() * 1.4;
          const fx = this.tree.x + Math.cos(a) * d;
          const fz = this.tree.z + Math.sin(a) * d;
          this.pickups.push(new Pickup3D(this.scene, fx, fz, 'fruit', cfg.fruitHealAmount || 25));
        }
      }
    }
  }

  updatePrompt() {
    if (this.state !== 'playing') {
      this.overlay.setPrompt('');
      return;
    }
    if (this.buildMode) {
      const cfg = GAME_CONFIG.TRAPS[this.selectedTrapIndex] || GAME_CONFIG.TRAPS[0];
      const msg = this.buildGhostValid
        ? `Click / Space — Place ${cfg.name} (R: Rotate)`
        : `Cannot Place: ${this.buildGhostReason}`;
      this.overlay.setPrompt(msg);
      return;
    }
    if (this.isNearLake()) {
      this.overlay.setPrompt(
        this.hero.water < this.hero.waterCapacity
          ? 'Press E — Collect Water'
          : 'Vessel Full'
      );
    } else if (this.isNearTree()) {
      if (this.hero.water > 0 && this.tree.hasDamagedDefence()) {
        this.overlay.setPrompt('Press E — Repair Tree Defences');
      } else if (this.tree.isMaxStage) {
        this.overlay.setPrompt(`God Tree (${this.tree.stageConfig.heightMeters}m)`);
      } else if (this.tree.bossLocked) {
        this.overlay.setPrompt('Defeat Boss to Evolve!');
      } else if (this.hero.water <= 0) {
        this.overlay.setPrompt('Collect Water at Lake');
      } else {
        this.overlay.setPrompt('Press E — Pour Water');
      }
    } else {
      this.overlay.setPrompt('');
    }
  }

  startGame() {
    this.state = 'playing';
    this.input.clearAll();
    this.input.resetCameraAngles(this.hero.facingAngle);
    this.cameraRig.snapTo(this.hero.x, this.hero.z, this.input.camYaw, this.input.camPitch);
    this.audio.playStart();
    this.audio.startMusic();
    this.overlay.hideStartScreen();
    this.overlay.hidePauseScreen();
    this.overlay.hideShop();
    this.overlay.hideEndScreen();
    this.overlay.showHud(true);
    if (!this.seenTutorial) {
      this.seenTutorial = true;
      this.overlay.showTutorial();
    }
    this.syncHud();
  }

  togglePause(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const pause = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
    this.state = pause ? 'paused' : 'playing';
    this.input.clearAll();
    this.audio.playPause();
    if (pause) {
      this.buildMode = false;
      if (this.buildGhost) this.buildGhost.visible = false;
      this.input.exitPointerLock();
      this.overlay.showPauseScreen();
      this.overlay.setPrompt('');
    } else {
      this.overlay.hidePauseScreen();
    }
  }

  restartGame() {
    this.input.clearAll();
    this.buildSession();
    this.state = 'playing';
    this.audio.playStart();
    this.audio.startMusic();
    this.overlay.hidePauseScreen();
    this.overlay.hideShop();
    this.overlay.hideFullMap();
    this.overlay.hideBuffChoice();
    this.overlay.hideTutorial();
    this.overlay.hideCinematicBanner();
    this.overlay.hideBalancePanel();
    this.overlay.hideToast();
    this.overlay.hideStartScreen();
    this.overlay.hideEndScreen();
    this.overlay.showHud(true);
    this.syncHud();
  }

  getHudSnapshot() {
    return {
      heroHp: this.hero.hp,
      heroMaxHp: this.hero.maxHp,
      stamina: this.hero.stamina,
      maxStamina: this.hero.maxStamina,
      superCost: this.hero.superCost,
      treeHp: this.tree.hp,
      treeMaxHp: this.tree.maxHp,
      stageNumber: this.tree.stageNumber,
      stageName: this.tree.stageName,
      treeHeight: this.tree.stageConfig.heightMeters,
      waterInStage: this.tree.waterInStage,
      waterToNext: this.tree.stageConfig.waterToNext,
      bossLocked: this.tree.bossLocked,
      water: this.hero.water,
      waterCapacity: this.hero.waterCapacity,
      waterName: this.hero.waterUpgrade.name,
      waterUpgradeIndex: this.hero.waterUpgradeIndex,
      weaponName: this.hero.weapon.name,
      weaponIndex: this.hero.weaponIndex,
      ownedWeapons: Array.from(this.hero.ownedWeapons),
      trapStock: { ...this.hero.trapStock },
      trapPlacedCounts: this.traps.reduce((acc, t) => {
        if (t.alive) acc[t.id] = (acc[t.id] || 0) + 1;
        return acc;
      }, {}),
      buildMode: this.buildMode,
      selectedTrapIndex: this.selectedTrapIndex,
      coins: this.hero.coins,
      aura: this.hero.fireAura,
      muted: this.audio.muted,
      pointerLocked: this.input.isPointerLocked,
      buffs: {
        rage: this.hero.buffs.rage,
        rageMax: GAME_CONFIG.BUFFS.RAGE_ORB.durationMs / 1000,
        swift: this.hero.buffs.swift,
        swiftMax: GAME_CONFIG.BUFFS.SWIFT_WIND.durationMs / 1000,
      },
      boss:
        this.activeBoss && this.activeBoss.alive
          ? { name: this.activeBoss.name, hp: this.activeBoss.hp, maxHp: this.activeBoss.maxHp }
          : null,
    };
  }

  syncHud() {
    this.overlay.updateHud(this.getHudSnapshot());
  }

  handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.cameraRig.setAspect(w / Math.max(1, h));
  };

  loop = (now) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.state === 'playing') {
      this.input.updateKeyboardCamera(dt);
      const moveVec = this.input.getCameraRelativeMoveVector(this.cameraRig.activeYaw);
      const expiredBuffs = this.hero.update(dt, moveVec, this.world.colliders);
      if (expiredBuffs && expiredBuffs.length > 0) {
        this.audio.playBuffExpire();
        const names = expiredBuffs.map((id) => (id === 'rage' ? 'Rage Orb' : 'Swift Wind')).join(' & ');
        this.overlay.showToast(`${names} wore off`);
      }
      if (this.input.isAttackHeld() && !this.buildMode) {
        this.handleAttack();
      }

      this.tree.update(dt, this.cameraRig.camera.position);
      this.world.update(dt, this.hero.x, this.hero.z);
      this.updateTraps(dt);
      this.updateBuildGhost();
      this.updateTreeAbilities(dt);

      // Hero slow out-of-combat passive regeneration (+2 HP/sec when safe)
      const safeDist = GAME_CONFIG.PLAYER.PASSIVE_REGEN_SAFE_RADIUS * WORLD_3D.SCALE;
      const monsterNearby = this.monsters.some(
        (m) => m.alive && Math.hypot(m.x - this.hero.x, m.z - this.hero.z) <= safeDist
      );
      if (!monsterNearby && this.hero.hp > 0 && this.hero.hp < this.hero.maxHp) {
        const diff = GAME_CONFIG.DIFFICULTIES[this.difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;
        const rate = (GAME_CONFIG.PLAYER.PASSIVE_REGEN_PER_SEC || 2) * diff.regenMult;
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + rate * dt);
      }

      const waveResult = this.waveManager.update(dt, this.tree.stageNumber, this.monsters);
      if (waveResult.spawned) {
        this.monsters.push(waveResult.spawned);
      }
      this.world.setActivePortals(
        this.waveManager.waveActive ? this.waveManager.activePortals.map((p) => p.id) : []
      );
      if (waveResult.waveStarted > 0) {
        const portalNames = this.waveManager.activePortals.map((p) => p.name).join(' & ');
        this.overlay.showCinematicBanner(
          'wave',
          `⚠️ WAVE ${waveResult.waveStarted} APPROACHING!`,
          `${this.waveManager.getWaveSize(this.tree.stageNumber, waveResult.waveStarted)} monsters marching from ${portalNames}!`
        );
      }
      if (waveResult.waveCleared > 0) {
        const diff = GAME_CONFIG.DIFFICULTIES[this.difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;
        const waveHeal = Math.round((GAME_CONFIG.PLAYER.WAVE_CLEAR_HEAL || 25) * diff.regenMult);
        const gained = Math.min(waveHeal, this.hero.maxHp - this.hero.hp);
        if (gained > 0) {
          this.hero.hp += gained;
          this.audio.playHeal();
          this.spawnFloating3D(this.hero.x, 2.0, this.hero.z, `+${Math.round(gained)}`, '#52d17c');
        }
        this.overlay.showToast(`Wave ${waveResult.waveCleared} Cleared! +${Math.round(gained)} HP`);
      }

      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m.alive) continue;
        m.update(
          dt,
          this.hero,
          this.tree,
          this.world.colliders,
          this.cameraRig.camera.position,
          this.damageHero,
          this.damageTree,
          (burnedMonster, dmg, died) => {
            this.audio.playBurnTick();
            this.spawnHitBurst(burnedMonster.x, burnedMonster.z, 0xff6b35, 3);
            this.spawnFloating3D(burnedMonster.x, 1.45, burnedMonster.z, `-${dmg}🔥`, '#ff7b54');
            if (burnedMonster.isBoss) this.syncHud();
            if (died) {
              const curIdx = this.monsters.indexOf(burnedMonster);
              if (curIdx !== -1) this.onMonsterDefeated(burnedMonster, curIdx);
            }
          },
          this.pathfinder,
          { traps: this.traps, onHitObstacle: this.handleObstacleDamaged }
        );
      }

      // Projectiles vs monsters (handles both Gun bullets & Fire Staff AoE burn fireballs)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.update(dt);
        if (p.alive) {
          for (let j = this.monsters.length - 1; j >= 0; j--) {
            const m = this.monsters[j];
            if (!m.alive) continue;
            if (Math.hypot(p.x - m.x, p.z - m.z) <= p.radius + m.radius) {
              if (p.kind === 'fireball' && p.aoeRadius > 0) {
                this.audio.playFireExplosion();
                this.spawnRing(p.x, p.z, 0xff5400, p.aoeRadius, 0.36);
                this.spawnHitBurst(p.x, p.z, 0xff6b35, 10);
                this.cameraRig.shake(0.11, 0.16);
                let hitCount = 0;
                for (let k = this.monsters.length - 1; k >= 0; k--) {
                  const target = this.monsters[k];
                  if (!target.alive) continue;
                  const dx = target.x - p.x;
                  const dz = target.z - p.z;
                  if (Math.hypot(dx, dz) <= p.aoeRadius + target.radius) {
                    const ang = Math.atan2(dx, dz);
                    const died = target.takeDamage(
                      p.damage,
                      Math.sin(ang) * p.knockback,
                      Math.cos(ang) * p.knockback
                    );
                    target.applyBurn(p.burnDps, p.burnDuration);
                    this.spawnFloating3D(target.x, 1.35, target.z, `-${p.damage}`, '#ff7b54');
                    hitCount++;
                    if (target.isBoss) this.syncHud();
                    if (died) this.onMonsterDefeated(target, k);
                  }
                }
                this.hero.stamina = Math.min(this.hero.maxStamina, this.hero.stamina + 5 * Math.min(3, hitCount));
              } else {
                const ang = Math.atan2(p.vx, p.vz);
                const died = m.takeDamage(p.damage, Math.sin(ang) * p.knockback, Math.cos(ang) * p.knockback);
                this.spawnHitBurst(m.x, m.z, p.fromTree ? 0x8be072 : 0xffe066, 4);
                this.audio.playHit();
                this.spawnFloating3D(m.x, 1.3, m.z, `-${p.damage}`, p.fromTree ? '#8be072' : '#ffd166');
                if (!p.fromTree) {
                  this.hero.stamina = Math.min(this.hero.maxStamina, this.hero.stamina + 6);
                }
                if (m.isBoss) this.syncHud();
                if (died) this.onMonsterDefeated(m, j);
              }
              p.alive = false;
              break;
            }
          }
        }
        if (!p.alive) {
          p.dispose();
          this.projectiles.splice(i, 1);
        }
      }

      // Pickups (with buff types + 10s expiry disposal)
      const magnet = GAME_CONFIG.PLAYER.PICKUP_RADIUS * 1.9 * WORLD_3D.SCALE;
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        const collected = pk.update(dt, this.hero, magnet);
        if (collected) {
          if (pk.type === 'coin') {
            this.hero.coins += pk.value;
            this.audio.playCoin();
            this.overlay.showToast(`+${pk.value} Coins`);
          } else if (pk.type === 'aura') {
            this.hero.fireAura += pk.value;
            this.audio.playAura();
            this.overlay.showToast(`+${pk.value} Fire Aura!`);
          } else if (pk.type === 'fruit') {
            const heal = Math.min(pk.value, this.hero.maxHp - this.hero.hp);
            this.hero.hp += heal;
            this.audio.playHeal();
            this.overlay.showToast(`+${Math.round(heal)} HP`);
          } else if (pk.type === 'heart' || pk.type === 'rage' || pk.type === 'swift') {
            this.applyBuffPickup(pk.type);
          }
          this.syncHud();
          pk.dispose();
          this.pickups.splice(i, 1);
        } else if (!pk.alive) {
          pk.dispose();
          this.pickups.splice(i, 1);
        }
      }

      this.updateParticlesAndRings(dt);
      this.cameraRig.update(
        dt,
        this.hero.x,
        this.hero.z,
        this.input.camYaw,
        this.input.camPitch,
        this.world.colliders
      );
      this.updatePrompt();
      // Keep stamina bar, compass & minimap smoothly synced in HUD
      this.syncHud();
      this.overlay.updateCompassAndMinimap(this.getNavSnapshot());
    } else if (this.state === 'start') {
      this.tree.update(dt);
      this.world.update(dt, 0, 0);
      const t = now * 0.00022;
      this.cameraRig.camera.position.set(Math.sin(t) * 28, 18.5, Math.cos(t) * 28);
      this.cameraRig.camera.lookAt(0, 1.4, 0);
    }

    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  getNavSnapshot() {
    return {
      heroX: this.hero.x,
      heroZ: this.hero.z,
      heroFacing: this.hero.facingAngle,
      camYaw: this.cameraRig.activeYaw,
      treeX: this.tree.x,
      treeZ: this.tree.z,
      lakeX: WORLD_3D.LAKE_POS.x,
      lakeZ: WORLD_3D.LAKE_POS.z,
      lakeRx: WORLD_3D.LAKE_RADIUS_X,
      lakeRz: WORLD_3D.LAKE_RADIUS_Z,
      islandRadius: WORLD_3D.ISLAND_RADIUS,
      stageNumber: this.tree.stageNumber,
      rocks: this.world.colliders.circles.filter((c) => c.kind === 'rock'),
      forestTrees: this.world.colliders.circles.filter((c) => c.kind === 'forest_tree'),
      walls: this.world.colliders.boxes || [],
      activePortals: this.waveManager.waveActive ? this.waveManager.activePortals : [],
      traps: this.traps.filter((t) => t.alive),
      pickups: this.pickups,
      monsters: this.monsters,
    };
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onStartKey);
    this.input.dispose();
    this.disposeSceneObjects(this.scene);
    this.renderer.dispose();
  }
}
