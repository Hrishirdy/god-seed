import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { WorldBuilder } from '../world/WorldBuilder.js';
import { Hero3D } from '../entities3d/Hero3D.js';
import { Tree3D } from '../entities3d/Tree3D.js';
import { Boss3D } from '../entities3d/Boss3D.js';
import { Pickup3D } from '../entities3d/Pickup3D.js';
import { Projectile3D } from '../entities3d/Projectile3D.js';
import { WaveManager3D } from '../systems/WaveManager3D.js';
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
    this.audio = new AudioSystem();

    this.initRenderer();
    this.input = new InputManager(this.renderer.domElement);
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
      onBuyWater: (idx) => this.buyWaterUpgrade(idx),
      onBuyWeapon: (idx) => this.buyOrEquipWeapon(idx),
      onShopHover: () => this.audio.playUiHover(),
      onChooseBuff: (buffId) => this.chooseBossBuff(buffId),
      onToggleMute: () => this.toggleMute(),
    });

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
    this.activeBoss = null;
    this.fruitTimer = 4.5;

    this.scene = new THREE.Scene();
    this.world = new WorldBuilder(this.scene);
    this.tree = new Tree3D(this.scene, WORLD_3D.TREE_POS.x, WORLD_3D.TREE_POS.z);
    this.world.setTreeRadius(this.tree.trunkRadius);
    this.world.setGreenProgress(this.tree.stageNumber);

    this.hero = new Hero3D(this.scene, WORLD_3D.HERO_START.x, WORLD_3D.HERO_START.z);
    this.waveManager = new WaveManager3D(this.scene);
    this.input.resetMouseLook();
    this.cameraRig.snapTo(this.hero.x, this.hero.z, this.hero.facingAngle);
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
    this.input.on('attack', () => this.handleAttack());
    this.input.on('superPower', () => this.handleSuperPower());
    this.input.on('shop', () => this.toggleShop());
    this.input.on('pause', () => {
      if (this.state === 'shop') {
        this.toggleShop(false);
      } else if (this.state === 'playing' || this.state === 'paused') {
        this.togglePause();
      }
    });

    this.onStartKey = (e) => {
      if (e.code === 'KeyM' && this.state !== 'start') {
        this.toggleMute();
      }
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
    const { x, z } = WORLD_3D.LAKE_POS;
    const rx = WORLD_3D.LAKE_RADIUS_X + WORLD_3D.LAKE_INTERACT_MARGIN;
    const rz = WORLD_3D.LAKE_RADIUS_Z + WORLD_3D.LAKE_INTERACT_MARGIN;
    const dx = this.hero.x - x;
    const dz = this.hero.z - z;
    return (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1;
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

    // Attacks hit what is in front of the hero / along camera crosshair
    const range3D = weapon.range * WORLD_3D.SCALE;
    this.overlay.pulseCrosshair();
    this.hero.playAttackAnimation();
    this.audio.playAttack(weapon.id);

    if (weapon.isRanged) {
      const spawnDist = this.hero.radius + 0.4;
      const aimYaw = this.cameraRig.activeYaw;
      const sx = this.hero.x + Math.sin(this.hero.facingAngle) * spawnDist;
      const sz = this.hero.z + Math.cos(this.hero.facingAngle) * spawnDist;
      const sy = 1.05;
      const muzzle = new THREE.Vector3(sx, sy, sz);
      const aimDir = this.cameraRig.getCrosshairAimDirection(muzzle);
      // Keep bullet tray height gently clamped to arena combat plane
      aimDir.y = THREE.MathUtils.clamp(aimDir.y, -0.14, 0.14);
      aimDir.normalize();
      void aimYaw;

      this.spawnHitBurst(sx, sz, 0xfff3a1, 3);
      const proj = new Projectile3D(
        this.scene,
        sx,
        sy,
        sz,
        aimDir,
        weapon.projectileSpeed * WORLD_3D.SCALE,
        dmg,
        range3D,
        weapon.knockback * WORLD_3D.SCALE
      );
      this.projectiles.push(proj);
      return;
    }

    // Melee attack (Fist / Katana)
    this.spawnSlashArc(
      this.hero.x,
      this.hero.z,
      this.hero.facingAngle,
      range3D,
      weapon.arcDeg,
      this.hero.buffs.rage > 0 ? 0xff4757 : weapon.id === 'katana' ? 0x8cf0ff : 0xffeaa7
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
    const boss = new Boss3D(this.scene, pos.x, pos.z, this.tree.stageNumber);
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

      const evolved = this.tree.unlockAndEvolve();
      if (evolved) {
        this.world.setTreeRadius(this.tree.trunkRadius);
        this.world.setGreenProgress(this.tree.stageNumber);
        this.spawnEvolutionParticles(this.tree.x, this.tree.z);
        this.cameraRig.shake(0.25, 0.26);
        this.audio.playEvolve();

        if (this.tree.stageNumber === 3) {
          this.overlay.showCinematicBanner('evolve', '🌿 YOUNG TREE AWAKENED!', 'Mossy roots now slow nearby monsters!', 2600);
        } else if (this.tree.stageNumber === 4) {
          this.overlay.showCinematicBanner('evolve', '🍎 BIG TREE AWAKENED!', 'Healing Fruit drops unlocked around the tree!', 2600);
          this.fruitTimer = 2.5;
        } else {
          this.overlay.showCinematicBanner('evolve', `✨ ${this.tree.stageName.toUpperCase()} EVOLVED!`, 'The island grows greener and brighter!', 2400);
        }

        if (this.tree.isMaxStage) {
          this.triggerVictory();
          return;
        }

        // Bosses always offer one chosen buff plus Fire Aura
        this.state = 'buff_choice';
        this.input.clearAll();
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
    this.world.setGreenProgress(5);
    this.audio.playVictory();
    this.spawnEvolutionParticles(this.tree.x, this.tree.z);
    this.spawnNewSeedDrop();
    this.syncHud();
    this.endGame(true, `The island blooms green! +${wealth} Coins • 1 New Seed Dropped!`);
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

  toggleShop(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused' && this.state !== 'shop') return;
    const open = typeof forceState === 'boolean' ? forceState : this.state !== 'shop';
    this.input.clearAll();
    if (open) {
      this.state = 'shop';
      this.audio.playShopToggle();
      this.overlay.hidePauseScreen();
      this.overlay.setPrompt('');
      this.overlay.showShop(this.getHudSnapshot());
    } else {
      this.state = 'playing';
      this.audio.playShopToggle();
      this.overlay.hideShop();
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

  toggleMute() {
    this.audio.toggleMute();
    this.syncHud();
  }

  endGame(won, msg) {
    this.state = 'ended';
    this.input.clearAll();
    this.hero.clearBuffs();
    this.overlay.hideBuffChoice();
    this.overlay.hideTutorial();
    this.overlay.hideCinematicBanner();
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
    if (this.isNearLake()) {
      this.overlay.setPrompt(
        this.hero.water < this.hero.waterCapacity
          ? 'Press E — Collect Water'
          : 'Vessel Full'
      );
    } else if (this.isNearTree()) {
      if (this.tree.isMaxStage) {
        this.overlay.setPrompt('God Tree (Stage 5)');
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
    this.input.resetMouseLook();
    this.cameraRig.snapTo(this.hero.x, this.hero.z, this.hero.facingAngle);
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
    this.overlay.hideBuffChoice();
    this.overlay.hideTutorial();
    this.overlay.hideCinematicBanner();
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
      coins: this.hero.coins,
      aura: this.hero.fireAura,
      muted: this.audio.muted,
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
      this.input.updateMouseLook(dt);
      const axes = this.input.getMoveAxes();
      const expiredBuffs = this.hero.update(dt, axes, this.world.colliders);
      if (expiredBuffs && expiredBuffs.length > 0) {
        this.audio.playBuffExpire();
        const names = expiredBuffs.map((id) => (id === 'rage' ? 'Rage Orb' : 'Swift Wind')).join(' & ');
        this.overlay.showToast(`${names} wore off`);
      }
      if (this.input.isAttackHeld()) {
        this.handleAttack();
      }

      this.tree.update(dt);
      this.world.update(dt);
      this.updateTreeAbilities(dt);

      const spawned = this.waveManager.update(dt, this.tree.stageNumber, this.monsters);
      if (spawned) {
        this.monsters.push(spawned);
        if (this.monsters.length === 1) {
          this.overlay.showCinematicBanner('wave', '⚠️ WAVE APPROACHING!', `${spawned.name} spotted near the Lake!`);
        }
      }

      for (const m of this.monsters) {
        m.update(
          dt,
          this.hero,
          this.tree,
          this.world.colliders.lake,
          this.cameraRig.camera.position,
          this.damageHero,
          this.damageTree
        );
      }

      // Projectiles vs monsters
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.update(dt);
        if (p.alive) {
          for (let j = this.monsters.length - 1; j >= 0; j--) {
            const m = this.monsters[j];
            if (!m.alive) continue;
            if (Math.hypot(p.x - m.x, p.z - m.z) <= p.radius + m.radius) {
              const ang = Math.atan2(p.vx, p.vz);
              const died = m.takeDamage(p.damage, Math.sin(ang) * p.knockback, Math.cos(ang) * p.knockback);
              this.spawnHitBurst(m.x, m.z, 0xffe066, 4);
              this.audio.playHit();
              this.spawnFloating3D(m.x, 1.3, m.z, `-${p.damage}`, '#ffd166');
              this.hero.stamina = Math.min(this.hero.maxStamina, this.hero.stamina + 6);
              if (m.isBoss) this.syncHud();
              if (died) this.onMonsterDefeated(m, j);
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
        this.hero.facingAngle,
        this.input.mouseYaw,
        this.input.mousePitch,
        this.world.colliders
      );
      this.updatePrompt();
      // Keep stamina bar, compass & minimap smoothly synced in HUD
      this.syncHud();
      this.overlay.updateCompassAndMinimap({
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
        pickups: this.pickups,
        monsters: this.monsters,
      });
    } else if (this.state === 'start') {
      this.tree.update(dt);
      this.world.update(dt);
      const t = now * 0.00025;
      this.cameraRig.camera.position.set(Math.sin(t) * 16, 13.5, Math.cos(t) * 16);
      this.cameraRig.camera.lookAt(0, 1.2, 0);
    }

    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onStartKey);
    this.input.dispose();
    this.disposeSceneObjects(this.scene);
    this.renderer.dispose();
  }
}
