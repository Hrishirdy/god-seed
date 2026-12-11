import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { Player } from '../entities/Player.js';
import { Tree } from '../entities/Tree.js';
import { Boss } from '../entities/Boss.js';
import { Pickup } from '../entities/Pickup.js';
import { Projectile } from '../entities/Projectile.js';
import { WaveManager } from '../systems/WaveManager.js';
import { AudioSystem } from '../systems/AudioSystem.js';

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    const { ARENA } = GAME_CONFIG;

    this.isGameOver = false;
    this.isVictory = false;
    this.isPausedForShop = false;
    this.landGreenness = 0;
    this.elapsedTime = 0;

    // Audio system (share mute state across restarts via registry)
    this.audio = new AudioSystem();
    this.audio.muted = Boolean(this.registry.get('muted'));

    // Ground layer (barren earth -> green on victory)
    this.groundGfx = this.add.graphics().setDepth(0);
    this.drawGround();

    // Lake on the left side
    this.lakeCollider = {
      x: ARENA.LAKE_X,
      y: ARENA.LAKE_Y,
      rx: ARENA.LAKE_RADIUS_X,
      ry: ARENA.LAKE_RADIUS_Y,
    };
    this.lakeGfx = this.add.graphics().setDepth(2);
    this.lakeRippleGfx = this.add.graphics().setDepth(2.5);
    this.drawLake();

    // Lake label
    this.add
      .text(ARENA.LAKE_X - 18, ARENA.LAKE_Y, 'LAKE', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#bfefff',
        stroke: '#0e2d42',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(3);

    // Tree in the center
    this.tree = new Tree(this, ARENA.TREE_X, ARENA.TREE_Y);

    // Player
    this.player = new Player(this, GAME_CONFIG.PLAYER.START_X, GAME_CONFIG.PLAYER.START_Y);

    // Combat, waves, pickups & projectiles
    this.monsters = [];
    this.activeBoss = null;
    this.pickups = [];
    this.projectiles = [];
    this.waveManager = new WaveManager(this);
    this.slashGfx = this.add.graphics().setDepth(25);
    this.droppedSeedContainer = null;
    this.fruitTimerMs = 4500;

    // Contextual interaction prompt near lake or tree
    this.promptText = this.add
      .text(0, 0, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fff6cc',
        backgroundColor: '#1f1a16cc',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setVisible(false);

    // Controls: WASD + E + Space + Tab + Pointer
    this.keys = this.input.keyboard.addKeys({
      w: Phaser.Input.Keyboard.KeyCodes.W,
      a: Phaser.Input.Keyboard.KeyCodes.A,
      s: Phaser.Input.Keyboard.KeyCodes.S,
      d: Phaser.Input.Keyboard.KeyCodes.D,
      e: Phaser.Input.Keyboard.KeyCodes.E,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      tab: Phaser.Input.Keyboard.KeyCodes.TAB,
    });

    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.TAB,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
    ]);

    this.input.keyboard.on('keydown-E', () => this.handleInteract());
    this.input.keyboard.on('keydown-TAB', (event) => {
      if (event?.preventDefault) event.preventDefault();
      this.toggleShop();
    });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.isPausedForShop) this.toggleShop(false);
    });
    this.input.keyboard.on('keydown-M', () => this.toggleMute());
    this.input.keyboard.on('keydown-SPACE', () => this.handleAttack(null));
    this.input.on('pointerdown', (pointer) => {
      if (pointer.leftButtonDown()) {
        this.handleAttack(pointer);
      }
    });

    this.emitHudState();
  }

  drawGround() {
    const { WIDTH, HEIGHT, COLORS } = GAME_CONFIG;
    const g = this.groundGfx;
    g.clear();

    const baseColor = this.landGreenness > 0 ? COLORS.GROUND_GREEN : COLORS.GROUND_BARREN;
    const patchColor = this.landGreenness > 0 ? COLORS.GROUND_GREEN_ACCENT : COLORS.GROUND_PATCH;

    g.fillStyle(baseColor, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    g.fillStyle(patchColor, this.landGreenness > 0 ? 0.45 : 0.7);
    const patches = [
      [340, 140, 70, 32],
      [760, 170, 95, 42],
      [690, 480, 110, 48],
      [360, 510, 80, 36],
      [880, 330, 64, 52],
    ];
    for (const [px, py, pw, ph] of patches) {
      g.fillEllipse(px, py, pw, ph);
    }

    // Extra lush flowers/grass accents when the land turns green
    if (this.landGreenness > 0) {
      const blossoms = [
        [310, 190, 0xf9ca24],
        [410, 125, 0xffeaa7],
        [720, 210, 0xf9ca24],
        [830, 420, 0xff9ff3],
        [630, 520, 0xffeaa7],
        [390, 470, 0xf9ca24],
        [860, 230, 0xffeaa7],
        [480, 550, 0xff9ff3],
      ];
      for (const [bx, by, bColor] of blossoms) {
        g.fillStyle(0x78e08f, 0.9);
        g.fillCircle(bx, by, 7);
        g.fillStyle(bColor, 1);
        g.fillCircle(bx, by, 3.5);
      }
    }

    const pad = GAME_CONFIG.ARENA.PADDING;
    const topPad = GAME_CONFIG.ARENA.TOP_PADDING ?? pad;
    g.lineStyle(2, this.landGreenness > 0 ? 0x88d498 : 0x5c4b3b, 0.55);
    g.strokeRoundedRect(pad, topPad, WIDTH - pad * 2, HEIGHT - topPad - pad, 12);
  }

  drawLake() {
    const { x, y, rx, ry } = this.lakeCollider;
    const { COLORS, ARENA } = GAME_CONFIG;
    const g = this.lakeGfx;
    g.clear();

    g.fillStyle(COLORS.LAKE_SHORE, 0.9);
    g.fillEllipse(
      x,
      y,
      (rx + ARENA.SHORE_OUTER_OFFSET) * 2,
      (ry + ARENA.SHORE_OUTER_OFFSET) * 2
    );

    g.fillStyle(COLORS.LAKE_SHALLOW, 1);
    g.fillEllipse(x, y, rx * 2, ry * 2);

    g.fillStyle(COLORS.LAKE_DEEP, 0.9);
    g.fillEllipse(x - 16, y, rx * 1.45, ry * 1.45);
  }

  isNearLake() {
    const { x, y, rx, ry } = this.lakeCollider;
    const margin = GAME_CONFIG.ARENA.LAKE_INTERACT_MARGIN;
    const dx = this.player.x - x;
    const dy = this.player.y - y;
    const erx = rx + margin;
    const ery = ry + margin;
    return (dx * dx) / (erx * erx) + (dy * dy) / (ery * ery) <= 1;
  }

  isNearTree() {
    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.tree.x,
      this.tree.y
    );
    return dist <= GAME_CONFIG.ARENA.TREE_INTERACT_RADIUS + this.tree.trunkRadius * 0.5;
  }

  handleInteract() {
    if (this.isGameOver || this.isPausedForShop) return;

    if (this.isNearLake()) {
      const collected = this.player.collectWater();
      if (collected > 0) {
        this.audio.playCollect();
        this.spawnBurstParticles(this.player.x, this.player.y, 0x7fe7ff, 7, 75);
        this.spawnFloatingText(this.player.x, this.player.y - 56, `+${collected}L Water`, '#7fe7ff');
      } else {
        this.spawnFloatingText(this.player.x, this.player.y - 56, 'Vessel Full!', '#bfefff');
      }
      this.emitHudState();
      return;
    }

    if (this.isNearTree()) {
      if (this.tree.isMaxStage) {
        this.spawnFloatingText(this.tree.x, this.tree.y - 54, 'God Tree Reached!', '#f9ca24');
        return;
      }
      if (this.tree.bossLocked) {
        const bossName = this.activeBoss?.name || 'the Boss';
        this.spawnFloatingText(this.tree.x, this.tree.y - 56, `Defeat ${bossName}!`, '#ff7b54');
        return;
      }
      if (this.player.water <= 0) {
        this.spawnFloatingText(this.player.x, this.player.y - 56, 'Need Water!', '#ffd166');
        return;
      }

      const result = this.tree.addWater(this.player.water);
      if (result.poured > 0) {
        this.player.spendWater(result.poured);
        this.audio.playPour();
        this.spawnBurstParticles(this.tree.x, this.tree.y - 6, 0x4cc9f0, 9, 85);
        this.spawnFloatingText(this.tree.x, this.tree.y - 46, `-${result.poured}L`, '#7fe7ff');

        if (result.reachedGoal) {
          this.spawnStageBoss();
        }
        this.emitHudState();
      }
    }
  }

  handleAttack(pointer) {
    if (this.isGameOver || this.isPausedForShop) return;
    if (this.player.attackCooldownTimer > 0) return;

    const weapon = this.player.weapon;
    this.player.attackCooldownTimer = weapon.cooldownMs;

    let aimAngle = this.player.facingAngle;
    if (pointer) {
      aimAngle = Phaser.Math.Angle.Between(
        this.player.x,
        this.player.y,
        pointer.worldX,
        pointer.worldY
      );
      this.player.facingAngle = aimAngle;
      this.player.redraw();
    }

    this.audio.playAttack(weapon.id);
    if (weapon.isRanged) {
      this.performRangedAttack(weapon, aimAngle);
    } else {
      this.performMeleeAttack(weapon, aimAngle);
    }
  }

  performRangedAttack(weapon, aimAngle) {
    const spawnDist = this.player.radius + 8;
    const sx = this.player.x + Math.cos(aimAngle) * spawnDist;
    const sy = this.player.y + Math.sin(aimAngle) * spawnDist;
    const proj = new Projectile(
      this,
      sx,
      sy,
      aimAngle,
      weapon.projectileSpeed,
      weapon.damage,
      weapon.range,
      weapon.knockback
    );
    this.projectiles.push(proj);
  }

  performMeleeAttack(weapon, aimAngle) {
    this.drawMeleeArc(aimAngle, weapon.range, weapon.arcDeg, weapon.id === 'katana' ? 0x70a1ff : 0xffeaa7);

    const halfArcRad = Phaser.Math.DegToRad(weapon.arcDeg / 2);

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (!m.alive) continue;

      const dx = m.x - this.player.x;
      const dy = m.y - this.player.y;
      const dist = Math.hypot(dx, dy);

      if (dist > weapon.range + m.radius) continue;

      const angleToMonster = Math.atan2(dy, dx);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(angleToMonster - aimAngle));

      // Hit if inside swing cone OR directly touching player
      if (diff <= halfArcRad || dist <= this.player.radius + m.radius + 14) {
        const kx = Math.cos(angleToMonster) * weapon.knockback;
        const ky = Math.sin(angleToMonster) * weapon.knockback;
        const died = m.takeDamage(weapon.damage, kx, ky);
        this.audio.playHit();
        this.spawnBurstParticles(m.x, m.y, 0xffd166, 4, 65);
        this.spawnFloatingText(m.x, m.y - m.radius - 10, `-${weapon.damage}`, '#ffd166');

        if (m.isBoss) {
          this.emitHudState();
        }
        if (died) {
          this.onMonsterDefeated(m, i);
        }
      }
    }
  }

  spawnStageBoss() {
    if (this.activeBoss) return;
    const pos = this.waveManager.pickSpawnPointAroundLake();
    const boss = new Boss(this, pos.x, pos.y, this.tree.stageNumber);
    this.activeBoss = boss;
    this.monsters.push(boss);

    this.audio.playBossSpawn();
    this.cameras.main.shake(220, 0.007);
    this.spawnExpandingRing(boss.x, boss.y, 0xff6b35, 90);
    this.spawnFloatingText(this.tree.x, this.tree.y - 82, `BOSS: ${boss.name}!`, '#ff7b54');
    this.emitHudState();
  }

  onMonsterDefeated(monster, index) {
    this.spawnDefeatPuff(monster.x, monster.y, monster.color);
    this.spawnBurstParticles(monster.x, monster.y, monster.color, monster.isBoss ? 18 : 6, monster.isBoss ? 140 : 80);

    if (monster.isBoss) {
      this.cameras.main.shake(180, 0.006);
      if (monster.auraDrop > 0) {
        this.pickups.push(new Pickup(this, monster.x - 10, monster.y, 'aura', monster.auraDrop));
      }
      if (monster.coinDrop > 0) {
        this.pickups.push(new Pickup(this, monster.x + 10, monster.y, 'coin', monster.coinDrop));
      }
      this.activeBoss = null;
      monster.destroy();
      this.monsters.splice(index, 1);

      const evolved = this.tree.unlockAndEvolve();
      if (evolved) {
        this.spawnExpandingRing(this.tree.x, this.tree.y, 0xa8e6cf, 140);
        this.spawnBurstParticles(this.tree.x, this.tree.y - 10, 0x8bc34a, 14, 120);
        this.spawnFloatingText(
          this.tree.x,
          this.tree.y - 78,
          `Evolved: ${this.tree.stageName}!`,
          '#a8e6cf'
        );
        if (this.tree.stageNumber === 3) {
          this.spawnFloatingText(this.tree.x, this.tree.y - 104, 'Roots Slow Monsters!', '#8bc34a');
        } else if (this.tree.stageNumber === 4) {
          this.spawnFloatingText(this.tree.x, this.tree.y - 104, 'Healing Fruit Unlocked!', '#ff6b6b');
          this.fruitTimerMs = 2500;
        }

        if (this.tree.isMaxStage) {
          this.triggerVictory();
          return;
        }
        this.audio.playEvolve();
      }
      this.emitHudState();
      return;
    }

    if (monster.coinDrop > 0) {
      this.pickups.push(new Pickup(this, monster.x, monster.y, 'coin', monster.coinDrop));
    }
    monster.destroy();
    this.monsters.splice(index, 1);
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    this.registry.set('muted', muted);
    this.emitHudState();
    this.spawnFloatingText(
      this.player.x,
      this.player.y - 42,
      muted ? 'Sound OFF' : 'Sound ON',
      '#e6dec8'
    );
  }

  toggleShop(forceState) {
    if (this.isGameOver) return;
    this.isPausedForShop =
      typeof forceState === 'boolean' ? forceState : !this.isPausedForShop;
    this.events.emit('shop-toggle', this.isPausedForShop, this.getHudSnapshot());
  }

  buyWaterUpgrade(index) {
    if (!this.player.buyWaterUpgrade(index)) return false;
    const item = GAME_CONFIG.WATER_UPGRADES[index];
    this.audio.playShopBuy();
    this.spawnFloatingText(this.player.x, this.player.y - 42, `Equipped ${item.name}!`, '#7fe7ff');
    this.emitHudState();
    this.events.emit('shop-refresh', this.getHudSnapshot());
    return true;
  }

  buyOrEquipWeapon(index) {
    if (!this.player.buyOrEquipWeapon(index)) return false;
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    this.audio.playShopBuy();
    this.spawnFloatingText(this.player.x, this.player.y - 42, `Equipped ${item.name}!`, '#ff9f43');
    this.emitHudState();
    this.events.emit('shop-refresh', this.getHudSnapshot());
    return true;
  }

  spawnDefeatPuff(x, y, color) {
    const puff = this.add.circle(x, y, 12, color, 0.75).setDepth(22);
    this.tweens.add({
      targets: puff,
      scale: 2,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => puff.destroy(),
    });
  }

  spawnBurstParticles(x, y, color, count = 8, speed = 90) {
    for (let i = 0; i < count; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = Phaser.Math.FloatBetween(speed * 0.35, speed);
      const p = this.add.circle(x, y, Phaser.Math.FloatBetween(2.5, 4.5), color, 0.9).setDepth(35);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        scale: 0.2,
        alpha: 0,
        duration: Phaser.Math.Between(240, 420),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  spawnExpandingRing(x, y, color, maxRadius = 110) {
    const ring = this.add.circle(x, y, 14, color, 0).setDepth(26);
    ring.setStrokeStyle(3, color, 0.9);
    this.tweens.add({
      targets: ring,
      scale: maxRadius / 14,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  drawLakeRipples() {
    const g = this.lakeRippleGfx;
    if (!g) return;
    g.clear();

    const { x, y, rx, ry } = this.lakeCollider;
    const wave = (Math.sin(this.elapsedTime * 2.2) + 1) * 0.5;
    g.lineStyle(1.5, 0x9be7ff, 0.14 + wave * 0.12);
    g.strokeEllipse(x - 10, y, rx * (0.95 + wave * 0.14), ry * (0.95 + wave * 0.14));
    g.strokeEllipse(x - 16, y, rx * (0.55 + (1 - wave) * 0.12), ry * (0.55 + (1 - wave) * 0.12));
  }

  drawMeleeArc(angle, range, arcDeg, color) {
    const g = this.slashGfx;
    g.clear();
    const halfRad = Phaser.Math.DegToRad(arcDeg / 2);

    g.fillStyle(color, 0.25);
    g.beginPath();
    g.moveTo(this.player.x, this.player.y);
    g.arc(this.player.x, this.player.y, range, angle - halfRad, angle + halfRad, false);
    g.closePath();
    g.fillPath();

    g.lineStyle(3, color, 0.85);
    g.beginPath();
    g.arc(this.player.x, this.player.y, range, angle - halfRad, angle + halfRad, false);
    g.strokePath();

    this.time.delayedCall(110, () => {
      if (this.slashGfx) this.slashGfx.clear();
    });
  }

  damagePlayer(amount, fromX, fromY) {
    if (this.isGameOver) return;
    const hit = this.player.takeDamage(amount);
    if (!hit) return;

    this.audio.playPlayerHurt();
    this.cameras.main.shake(100, 0.004);
    this.spawnFloatingText(this.player.x, this.player.y - 32, `-${amount}`, '#ff6b6b');

    // Slight knockback away from attacker
    const angle = Math.atan2(this.player.y - fromY, this.player.x - fromX);
    this.player.x += Math.cos(angle) * 14;
    this.player.y += Math.sin(angle) * 14;
    this.player.container.setPosition(this.player.x, this.player.y);

    this.emitHudState();

    if (this.player.hp <= 0) {
      this.triggerGameOver('You fell defending the Seed.');
    }
  }

  damageTree(amount) {
    if (this.isGameOver) return;
    const hit = this.tree.takeDamage(amount);
    if (!hit) return;

    this.spawnFloatingText(this.tree.x, this.tree.y - 32, `-${amount}`, '#ff8a5b');
    this.emitHudState();

    if (this.tree.hp <= 0) {
      this.triggerGameOver('The Seed withered before reaching Godhood.');
    }
  }

  triggerGameOver(reason) {
    this.isGameOver = true;
    this.isVictory = false;
    this.promptText.setVisible(false);
    this.audio.playGameOver();
    this.emitHudState();
    this.events.emit('game-end', {
      won: false,
      reason,
      stageNumber: this.tree.stageNumber,
      stageName: this.tree.stageName,
    });
  }

  triggerVictory() {
    this.isGameOver = true;
    this.isVictory = true;
    this.promptText.setVisible(false);

    // Clear active monsters
    for (const m of this.monsters) {
      this.spawnDefeatPuff(m.x, m.y, m.color);
      m.destroy();
    }
    this.monsters = [];

    // Land turns green with expanding emerald wave & celebrations
    this.landGreenness = 1;
    this.drawGround();
    this.audio.playVictory();
    this.spawnExpandingRing(this.tree.x, this.tree.y, 0x4ca662, 480);
    this.spawnBurstParticles(this.tree.x, this.tree.y, 0xf9ca24, 24, 190);
    this.spawnBurstParticles(this.player.x, this.player.y, 0xffd166, 16, 120);

    // Player receives great wealth
    const wealth = GAME_CONFIG.VICTORY.WEALTH_COINS;
    this.player.coins += wealth;
    this.spawnFloatingText(this.player.x, this.player.y - 50, `+${wealth} Coins!`, '#ffd166');

    // Tree drops one new seed
    this.spawnNewSeedDrop();

    this.emitHudState();
    this.events.emit('game-end', {
      won: true,
      wealth,
      coins: this.player.coins,
    });
  }

  spawnNewSeedDrop() {
    const sx = this.tree.x + 86;
    const sy = this.tree.y + 42;
    const c = this.add.container(sx, sy).setDepth(24);
    const g = this.add.graphics();
    g.fillStyle(0xf9ca24, 0.28);
    g.fillCircle(0, 0, 22);
    g.fillStyle(GAME_CONFIG.COLORS.TREE_SEED, 1);
    g.fillEllipse(0, 0, 16, 22);
    g.lineStyle(2, 0xfff3b0, 1);
    g.strokeEllipse(0, 0, 16, 22);
    g.fillStyle(0xa8e6cf, 1);
    g.fillTriangle(-3, -9, 3, -9, 0, -16);

    const lbl = this.add
      .text(0, 22, 'New Seed', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fff3b0',
        stroke: '#141210',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    c.add([g, lbl]);
    this.droppedSeedContainer = c;

    this.tweens.add({
      targets: c,
      y: sy - 7,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  restartGame() {
    this.scene.stop('UIScene');
    this.scene.restart();
    this.scene.launch('UIScene');
  }

  spawnFloatingText(x, y, msg, color = '#ffffff') {
    const txt = this.add
      .text(x, y, msg, {
        fontSize: '14px',
        fontStyle: 'bold',
        color,
        stroke: '#141210',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.tweens.add({
      targets: txt,
      y: y - 26,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  update(_time, delta) {
    if (this.isGameOver || this.isPausedForShop) return;
    const dt = Math.min(delta, 50) / 1000;
    this.elapsedTime += dt;
    this.drawLakeRipples();

    const dir = { x: 0, y: 0 };
    if (this.keys.a.isDown) dir.x -= 1;
    if (this.keys.d.isDown) dir.x += 1;
    if (this.keys.w.isDown) dir.y -= 1;
    if (this.keys.s.isDown) dir.y += 1;

    this.player.update(
      dt,
      dir,
      { width: GAME_CONFIG.WIDTH, height: GAME_CONFIG.HEIGHT },
      this.lakeCollider,
      this.tree
    );

    // Hold space or left mouse for continuous attacks on cooldown
    if (this.keys.space.isDown) {
      this.handleAttack(null);
    } else if (this.input.activePointer.isDown && this.input.activePointer.leftButtonDown()) {
      this.handleAttack(this.input.activePointer);
    }

    this.tree.update(dt);

    // Stage 3+ Root Slow + Stage 4+ Healing Fruit tree abilities
    this.updateTreeAbilities(dt);

    // Spawn and update monsters
    const spawned = this.waveManager.update(dt, this.tree.stageNumber, this.monsters);
    if (spawned) {
      this.monsters.push(spawned);
    }

    for (const m of this.monsters) {
      m.update(dt, this.player, this.tree, this.lakeCollider);
    }

    // Update projectiles vs monsters
    const bounds = { width: GAME_CONFIG.WIDTH, height: GAME_CONFIG.HEIGHT };
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.update(dt, bounds);

      if (p.alive) {
        for (let j = this.monsters.length - 1; j >= 0; j--) {
          const m = this.monsters[j];
          if (!m.alive) continue;
          const dist = Phaser.Math.Distance.Between(p.x, p.y, m.x, m.y);
          if (dist <= p.radius + m.radius) {
            const angle = Math.atan2(p.vy, p.vx);
            const died = m.takeDamage(
              p.damage,
              Math.cos(angle) * p.knockback,
              Math.sin(angle) * p.knockback
            );
            this.audio.playHit();
            this.spawnBurstParticles(m.x, m.y, 0xffd166, 4, 65);
            this.spawnFloatingText(m.x, m.y - m.radius - 10, `-${p.damage}`, '#ffd166');
            if (m.isBoss) {
              this.emitHudState();
            }
            if (died) {
              this.onMonsterDefeated(m, j);
            }
            p.alive = false;
            break;
          }
        }
      }

      if (!p.alive) {
        p.destroy();
        this.projectiles.splice(i, 1);
      }
    }

    // Update pickups
    const magnetRadius = GAME_CONFIG.PLAYER.PICKUP_RADIUS * 1.8;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      const collected = pk.update(dt, this.player, magnetRadius);
      if (collected) {
        if (pk.type === 'coin') {
          this.player.coins += pk.value;
          this.audio.playCoin();
          this.spawnFloatingText(pk.x, pk.y - 16, `+${pk.value}c`, '#ffd166');
        } else if (pk.type === 'aura') {
          this.player.fireAura += pk.value;
          this.audio.playAura();
          this.spawnFloatingText(pk.x, pk.y - 18, `+${pk.value} Fire Aura`, '#ff7b54');
        } else if (pk.type === 'fruit') {
          const healed = Math.min(pk.value, this.player.maxHp - this.player.hp);
          this.player.hp += healed;
          this.audio.playHeal();
          this.spawnBurstParticles(this.player.x, this.player.y, 0x52d17c, 6, 60);
          this.spawnFloatingText(this.player.x, this.player.y - 36, `+${healed} HP`, '#52d17c');
        }
        this.emitHudState();
        pk.destroy();
        this.pickups.splice(i, 1);
      }
    }

    this.updatePrompt();
  }

  updateTreeAbilities(dt) {
    const cfg = this.tree.stageConfig;

    // Stage 3+: roots slow nearby monsters
    for (const m of this.monsters) {
      const prevSlow = m.slowFactor;
      if (cfg.rootSlowRadius > 0) {
        const dist = Phaser.Math.Distance.Between(m.x, m.y, this.tree.x, this.tree.y);
        if (dist <= cfg.rootSlowRadius + m.radius) {
          m.slowFactor = m.isBoss
            ? 1 - (1 - cfg.rootSlowFactor) * 0.5
            : cfg.rootSlowFactor;
        } else {
          m.slowFactor = 1;
        }
      } else {
        m.slowFactor = 1;
      }
      if (m.slowFactor !== prevSlow && m.redraw) {
        m.redraw();
      }
    }

    // Stage 4+: periodic healing fruit drop around the tree
    if (cfg.fruitHealIntervalMs > 0) {
      this.fruitTimerMs -= dt * 1000;
      if (this.fruitTimerMs <= 0) {
        this.fruitTimerMs = cfg.fruitHealIntervalMs;
        const activeFruits = this.pickups.filter((pk) => pk.alive && pk.type === 'fruit').length;
        if (activeFruits < (cfg.fruitMaxActive || 3)) {
          const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
          const dist = this.tree.trunkRadius + Phaser.Math.FloatBetween(36, 68);
          const fx = Phaser.Math.Clamp(
            this.tree.x + Math.cos(angle) * dist,
            GAME_CONFIG.ARENA.PADDING + 24,
            GAME_CONFIG.WIDTH - GAME_CONFIG.ARENA.PADDING - 24
          );
          const fy = Phaser.Math.Clamp(
            this.tree.y + Math.sin(angle) * dist,
            (GAME_CONFIG.ARENA.TOP_PADDING ?? 68) + 24,
            GAME_CONFIG.HEIGHT - GAME_CONFIG.ARENA.PADDING - 24
          );
          this.pickups.push(new Pickup(this, fx, fy, 'fruit', cfg.fruitHealAmount || 25));
          this.spawnFloatingText(fx, fy - 18, 'Healing Fruit!', '#a8e6cf');
        }
      }
    }
  }

  updatePrompt() {
    if (this.isNearLake()) {
      const msg =
        this.player.water < this.player.waterCapacity
          ? '[E] Collect Water'
          : 'Vessel Full';
      this.promptText
        .setText(msg)
        .setPosition(this.player.x, this.player.y - 38)
        .setVisible(true);
    } else if (this.isNearTree()) {
      let msg = '[E] Pour Water';
      if (this.tree.isMaxStage) {
        msg = 'God Tree (Stage 5)';
      } else if (this.tree.bossLocked) {
        msg = 'Defeat Boss to Evolve!';
      } else if (this.player.water <= 0) {
        msg = 'Collect Water at Lake';
      }
      this.promptText
        .setText(msg)
        .setPosition(this.player.x, this.player.y - 38)
        .setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }
  }

  getHudSnapshot() {
    return {
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
      treeHp: this.tree.hp,
      treeMaxHp: this.tree.maxHp,
      water: this.player.water,
      waterCapacity: this.player.waterCapacity,
      waterName: this.player.waterUpgrade.name,
      waterUpgradeIndex: this.player.waterUpgradeIndex,
      weaponName: this.player.weapon.name,
      weaponIndex: this.player.weaponIndex,
      ownedWeapons: Array.from(this.player.ownedWeapons),
      coins: this.player.coins,
      aura: this.player.fireAura,
      stageNumber: this.tree.stageNumber,
      stageName: this.tree.stageName,
      waterNeeded: this.tree.waterNeeded,
      isMaxStage: this.tree.isMaxStage,
      bossLocked: this.tree.bossLocked,
      muted: this.audio ? this.audio.muted : false,
      boss: this.activeBoss && this.activeBoss.alive
        ? {
            name: this.activeBoss.name,
            hp: this.activeBoss.hp,
            maxHp: this.activeBoss.maxHp,
          }
        : null,
    };
  }

  emitHudState() {
    this.events.emit('hud-update', this.getHudSnapshot());
  }
}
