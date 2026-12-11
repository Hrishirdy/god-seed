import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { Player } from '../entities/Player.js';
import { Tree } from '../entities/Tree.js';
import { Boss } from '../entities/Boss.js';
import { Pickup } from '../entities/Pickup.js';
import { Projectile } from '../entities/Projectile.js';
import { WaveManager } from '../systems/WaveManager.js';
import { AudioSystem } from '../systems/AudioSystem.js';
import { ART_THEME } from '../ui/theme.js';
import { drawWoodPanel } from '../ui/woodPanel.js';

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    const { ARENA } = GAME_CONFIG;
    this.cameras.main.fadeIn(320, 16, 22, 18);

    this.isGameOver = false;
    this.isVictory = false;
    this.isPausedForShop = false;
    this.isPausedManual = false;
    this.landGreenness = 0;
    this.elapsedTime = 0;

    // Audio system (share mute state across restarts via registry)
    this.audio = new AudioSystem();
    this.audio.muted = Boolean(this.registry.get('muted'));
    this.audio.playStart();

    // Ground & lake layers (grey/dry at Stage 1 -> vibrant green by Stage 5)
    this.groundGfx = this.add.graphics().setDepth(0);
    this.lakeCollider = {
      x: ARENA.LAKE_X,
      y: ARENA.LAKE_Y,
      rx: ARENA.LAKE_RADIUS_X,
      ry: ARENA.LAKE_RADIUS_Y,
    };
    this.lakeGfx = this.add.graphics().setDepth(2);
    this.lakeRippleGfx = this.add.graphics().setDepth(2.5);

    // Lake label
    this.add
      .text(ARENA.LAKE_X - 18, ARENA.LAKE_Y, 'LAKE', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#dff6ff',
        stroke: '#0e2d42',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(3.5);

    // Tree in the center
    this.tree = new Tree(this, ARENA.TREE_X, ARENA.TREE_Y);

    // Perimeter scenery (rocks, bushes, dead/living edge trees, lilypads) & drifting particles
    this.createWorldProps();
    this.createAmbientMotes();
    this.updateWorldAppearance();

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

    // Contextual wood-styled "Press E" interaction prompt
    this.promptContainer = this.add.container(0, 0).setDepth(50).setVisible(false);
    this.promptBg = this.add.graphics();
    this.promptText = this.add
      .text(0, 0, '', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fff6cc',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(0.5);
    this.promptContainer.add([this.promptBg, this.promptText]);

    // Controls: WASD + E + Space + Tab + P + M + Pointer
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
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.isPausedForShop) {
        this.toggleShop(false);
      } else {
        this.togglePause();
      }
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

  lerpHex(c1, c2, t) {
    const col1 = Phaser.Display.Color.IntegerToColor(c1);
    const col2 = Phaser.Display.Color.IntegerToColor(c2);
    const r = Math.round(Phaser.Math.Linear(col1.red, col2.red, t));
    const g = Math.round(Phaser.Math.Linear(col1.green, col2.green, t));
    const b = Math.round(Phaser.Math.Linear(col1.blue, col2.blue, t));
    return Phaser.Display.Color.GetColor(r, g, b);
  }

  getWorldGreenProgress() {
    if (this.landGreenness >= 1) return 1;
    const stage = this.tree ? this.tree.stageNumber : 1;
    return Phaser.Math.Clamp((stage - 1) / 4, 0, 1);
  }

  createWorldProps() {
    this.worldBushes = [];
    this.worldEdgeTrees = [];
    this.worldLilypads = [];

    // Perimeter rocks (uncluttered outer frame)
    const rocks = [
      [288, 98, 'prop_rock_1', 0.72],
      [790, 96, 'prop_rock_2', 0.75],
      [964, 236, 'prop_rock_2', 0.72],
      [960, 442, 'prop_rock_1', 0.74],
      [285, 580, 'prop_rock_2', 0.7],
      [740, 585, 'prop_rock_1', 0.68],
    ];
    for (const [rx, ry, key, sc] of rocks) {
      this.add.image(rx, ry, key).setScale(sc).setDepth(4);
    }

    // Perimeter bushes (dry in early stages -> lush green later)
    const bushCoords = [
      [365, 94, 0.72],
      [690, 92, 0.68],
      [956, 342, 0.75],
      [420, 588, 0.7],
      [835, 582, 0.74],
    ];
    for (const [bx, by, sc] of bushCoords) {
      const sprite = this.add.image(bx, by, 'prop_bush_dry').setScale(sc).setDepth(4.5);
      this.worldBushes.push(sprite);
    }

    // Corner dead trees that sprout green canopies in Stage 4-5
    const treeCoords = [
      [936, 152, 0.84],
      [942, 558, 0.88],
      [230, 146, 0.74],
    ];
    for (const [tx, ty, sc] of treeCoords) {
      const sprite = this.add.image(tx, ty, 'prop_dead_tree').setOrigin(0.5, 0.82).setScale(sc).setDepth(5);
      this.worldEdgeTrees.push(sprite);
    }

    // Bobbing lilypads inside the lake
    const lilyCoords = [
      [72, 232, 0.72, 0.4],
      [152, 260, 0.66, -0.5],
      [144, 424, 0.74, 0.7],
      [68, 448, 0.64, -0.3],
    ];
    for (const [lx, ly, sc, rot] of lilyCoords) {
      const pad = this.add.image(lx, ly, 'prop_lilypad').setScale(sc).setRotation(rot).setDepth(3.2);
      pad.baseY = ly;
      pad.phase = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.worldLilypads.push(pad);
    }
  }

  createAmbientMotes() {
    this.ambientMotes = [];
    const { WIDTH, HEIGHT } = GAME_CONFIG;
    for (let i = 0; i < 16; i++) {
      const x = Phaser.Math.FloatBetween(40, WIDTH - 40);
      const y = Phaser.Math.FloatBetween(80, HEIGHT - 40);
      const mote = this.add.circle(x, y, Phaser.Math.FloatBetween(1.8, 3.4), 0xcbc2b4, 0.4).setDepth(42);
      mote.vx = Phaser.Math.FloatBetween(8, 22);
      mote.vy = Phaser.Math.FloatBetween(-10, 6);
      mote.phase = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.ambientMotes.push(mote);
    }
  }

  updateWorldAppearance() {
    this.drawGround();
    this.drawLake();

    const stage = this.tree ? this.tree.stageNumber : 1;
    const lushBushes = stage >= 3 || this.landGreenness >= 1;
    const lushTrees = stage >= 4 || this.landGreenness >= 1;

    if (this.worldBushes) {
      for (const b of this.worldBushes) {
        b.setTexture(lushBushes ? 'prop_bush_green' : 'prop_bush_dry');
      }
    }
    if (this.worldEdgeTrees) {
      for (const t of this.worldEdgeTrees) {
        t.setTexture(lushTrees ? 'prop_edge_tree_green' : 'prop_dead_tree');
      }
    }
    if (this.worldLilypads) {
      for (const pad of this.worldLilypads) {
        pad.setAlpha(stage >= 2 ? 0.95 : 0.45);
      }
    }
    if (this.ambientMotes) {
      const moteColor = stage <= 2 ? 0xc8bfb2 : stage <= 4 ? 0xa3e67e : 0xffe478;
      for (const m of this.ambientMotes) {
        m.setFillStyle(moteColor, stage >= 4 ? 0.58 : 0.38);
      }
    }
  }

  updateAmbientWorld(dt) {
    const { WIDTH, HEIGHT } = GAME_CONFIG;
    if (this.worldLilypads) {
      for (const pad of this.worldLilypads) {
        pad.y = pad.baseY + Math.sin(this.elapsedTime * 1.8 + pad.phase) * 2.2;
      }
    }
    if (this.ambientMotes) {
      for (const m of this.ambientMotes) {
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(this.elapsedTime * 2 + m.phase) * 6) * dt;
        if (m.x > WIDTH - 20) m.x = 24;
        if (m.y < 72) m.y = HEIGHT - 32;
        if (m.y > HEIGHT - 24) m.y = 78;
      }
    }
  }

  drawGround() {
    const { WIDTH, HEIGHT, ARENA } = GAME_CONFIG;
    const g = this.groundGfx;
    g.clear();

    const p = this.getWorldGreenProgress();
    const baseColor = this.lerpHex(0x47413c, 0x357a44, p);
    const tileColorA = this.lerpHex(0x524a44, 0x459454, p);
    const tileColorB = this.lerpHex(0x3f3934, 0x2d6839, p);

    g.fillStyle(baseColor, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    // Organic hand-painted soil/grass patches (varied shapes, no repetitive grid)
    const patches = [
      [330, 155, 160, 68, tileColorA],
      [740, 175, 195, 80, tileColorB],
      [860, 320, 150, 96, tileColorA],
      [705, 505, 185, 72, tileColorA],
      [375, 500, 155, 64, tileColorB],
      [545, 130, 175, 56, tileColorB],
      [555, 555, 190, 62, tileColorA],
      [430, 310, 125, 76, tileColorA],
      [675, 325, 135, 82, tileColorB],
    ];
    for (const [px, py, pw, ph, col] of patches) {
      g.fillStyle(col, 0.32);
      g.fillEllipse(px, py, pw, ph);
    }

    // Expanding sunlit meadow halo around the growing tree
    if (p > 0) {
      const meadowR = 130 + p * 440;
      g.fillStyle(0x4ea65a, 0.16 + p * 0.18);
      g.fillCircle(ARENA.TREE_X, ARENA.TREE_Y, meadowR);
      g.fillStyle(0x78d66b, 0.08 + p * 0.14);
      g.fillCircle(ARENA.TREE_X, ARENA.TREE_Y, meadowR * 0.62);
    }

    // Dry cracks/pebbles early -> tiny grass tufts & wildflowers as world heals
    const accents = [
      [340, 165], [460, 130], [720, 160], [820, 250],
      [330, 480], [450, 535], [700, 505], [845, 435],
      [620, 195], [645, 455], [395, 255], [760, 345],
    ];
    for (let i = 0; i < accents.length; i++) {
      const [ax, ay] = accents[i];
      if (p < 0.35) {
        g.lineStyle(1.6, 0x302a26, 0.45);
        g.beginPath();
        g.moveTo(ax - 7, ay);
        g.lineTo(ax, ay + 3);
        g.lineTo(ax + 6, ay - 2);
        g.strokePath();
      } else {
        g.lineStyle(2, 0x6dd468, 0.55);
        g.beginPath();
        g.moveTo(ax - 4, ay + 3);
        g.lineTo(ax - 6, ay - 4);
        g.moveTo(ax, ay + 3);
        g.lineTo(ax, ay - 5);
        g.moveTo(ax + 4, ay + 3);
        g.lineTo(ax + 6, ay - 3);
        g.strokePath();

        if (p >= 0.7 && i % 2 === 0) {
          const flowerCol = i % 4 === 0 ? 0xf9ca24 : 0xffeaa7;
          g.fillStyle(flowerCol, 0.92);
          g.fillCircle(ax, ay - 5, 3.2);
        }
      }
    }

    const pad = ARENA.PADDING;
    const topPad = ARENA.TOP_PADDING ?? pad;
    g.lineStyle(2.5, this.lerpHex(0x63574b, 0x7fd48c, p), 0.55);
    g.strokeRoundedRect(pad, topPad, WIDTH - pad * 2, HEIGHT - topPad - pad, 12);
  }

  drawLake() {
    const { x, y, rx, ry } = this.lakeCollider;
    const { ARENA } = GAME_CONFIG;
    const g = this.lakeGfx;
    g.clear();

    const p = this.getWorldGreenProgress();
    const shoreCol = this.lerpHex(0x706354, 0x8a7759, p);
    const shallowCol = this.lerpHex(0x3a6f8f, 0x3596cc, p);
    const deepCol = this.lerpHex(0x254f6b, 0x1d689c, p);

    g.fillStyle(shoreCol, 0.95);
    g.fillEllipse(
      x,
      y,
      (rx + ARENA.SHORE_OUTER_OFFSET) * 2,
      (ry + ARENA.SHORE_OUTER_OFFSET) * 2
    );
    g.lineStyle(3, 0x241a14, 0.7);
    g.strokeEllipse(
      x,
      y,
      (rx + ARENA.SHORE_OUTER_OFFSET) * 2,
      (ry + ARENA.SHORE_OUTER_OFFSET) * 2
    );

    g.fillStyle(shallowCol, 1);
    g.fillEllipse(x, y, rx * 2, ry * 2);
    g.lineStyle(2, 0xbfefff, 0.35);
    g.strokeEllipse(x, y, rx * 2 - 4, ry * 2 - 4);

    g.fillStyle(deepCol, 0.92);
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

  isPaused() {
    return this.isGameOver || this.isPausedForShop || this.isPausedManual;
  }

  handleInteract() {
    if (this.isPaused()) return;

    if (this.isNearLake()) {
      const collected = this.player.collectWater();
      if (collected > 0) {
        this.player.playFillAnimation();
        this.audio.playCollect();
        this.spawnWaterSplash(this.player.x - 14, this.player.y + 4, 0);
        this.spawnFloatingText(this.player.x, this.player.y - 84, `+${collected}L Water`, '#7fe7ff');
      } else {
        this.spawnFloatingText(this.player.x, this.player.y - 84, 'Vessel Full!', '#bfefff');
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
        this.spawnFloatingText(this.player.x, this.player.y - 76, 'Need Water!', '#ffd166');
        return;
      }

      const result = this.tree.addWater(this.player.water);
      if (result.poured > 0) {
        this.player.spendWater(result.poured);
        this.player.playPourAnimation();
        this.audio.playPour();
        this.spawnWaterSplash(this.tree.x, this.tree.y - 6, Math.PI * 0.5);
        this.spawnFloatingText(this.tree.x, this.tree.y - 46, `-${result.poured}L`, '#7fe7ff');

        if (result.reachedGoal) {
          this.spawnStageBoss();
        }
        this.emitHudState();
      }
    }
  }

  handleAttack(pointer) {
    if (this.isPaused()) return;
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
    this.player.playAttackAnimation(weapon.id, aimAngle);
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

    // Muzzle flash burst
    const flash = this.add.circle(sx, sy, 9, 0xfff3b0, 0.9).setDepth(26);
    this.tweens.add({
      targets: flash,
      scale: 1.8,
      alpha: 0,
      duration: 100,
      onComplete: () => flash.destroy(),
    });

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
    this.drawMeleeArc(aimAngle, weapon.range, weapon.arcDeg, weapon.id === 'katana' ? 0x8cf0ff : 0xffeaa7);

    const halfArcRad = Phaser.Math.DegToRad(weapon.arcDeg / 2);
    let landedHit = false;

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
        landedHit = true;
        this.spawnBurstParticles(m.x, m.y, 0xffd166, 5, 70);
        this.spawnFloatingText(m.x, m.y - m.radius - 10, `-${weapon.damage}`, '#ffd166');

        if (m.isBoss) {
          this.emitHudState();
        }
        if (died) {
          this.onMonsterDefeated(m, i);
        }
      }
    }

    if (landedHit) {
      this.audio.playHit();
      this.cameras.main.shake(65, 0.0022);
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
    this.events.emit('wave-warning', `BOSS APPROACHING: ${boss.name}!`, 0xff7b54);
    this.emitHudState();
  }

  onMonsterDefeated(monster, index) {
    this.spawnDefeatPuff(monster.x, monster.y, monster.color, Boolean(monster.isBoss));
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
        this.updateWorldAppearance();
        this.cameras.main.flash(260, 120, 220, 140);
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
        this.events.emit(
          'wave-warning',
          `Stage ${this.tree.stageNumber}: ${this.tree.stageName} • Stronger Monsters Ahead!`,
          0xffd166
        );
      }
      this.emitHudState();
      return;
    }

    if (monster.coinDrop > 0) {
      this.pickups.push(new Pickup(this, monster.x, monster.y, 'coin', monster.coinDrop));
    }
    this.audio.playDefeat();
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
    if (this.isPausedManual) {
      this.isPausedManual = false;
      this.events.emit('pause-toggle', false);
    }
    this.isPausedForShop =
      typeof forceState === 'boolean' ? forceState : !this.isPausedForShop;
    this.audio.playShopToggle();
    this.events.emit('shop-toggle', this.isPausedForShop, this.getHudSnapshot());
  }

  togglePause(forceState) {
    if (this.isGameOver || this.isPausedForShop) return;
    this.isPausedManual =
      typeof forceState === 'boolean' ? forceState : !this.isPausedManual;
    this.audio.playPause();
    this.events.emit('pause-toggle', this.isPausedManual);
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

  spawnDefeatPuff(x, y, color, isBoss = false) {
    const puffCount = isBoss ? 8 : 5;
    const spread = isBoss ? 28 : 14;
    for (let i = 0; i < puffCount; i++) {
      const a = (Math.PI * 2 * i) / puffCount + Phaser.Math.FloatBetween(-0.3, 0.3);
      const r = Phaser.Math.FloatBetween(8, isBoss ? 20 : 13);
      const puffCol = i % 2 === 0 ? color : 0xf4efe6;
      const puff = this.add
        .circle(x + Math.cos(a) * 6, y + Math.sin(a) * 6, r, puffCol, 0.85)
        .setDepth(23);
      this.tweens.add({
        targets: puff,
        x: x + Math.cos(a) * (spread + 18),
        y: y + Math.sin(a) * (spread + 12) - 10,
        scale: 1.75,
        alpha: 0,
        duration: Phaser.Math.Between(240, 360),
        ease: 'Cubic.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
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

    g.fillStyle(color, 0.22);
    g.beginPath();
    g.moveTo(this.player.x, this.player.y);
    g.arc(this.player.x, this.player.y, range, angle - halfRad, angle + halfRad, false);
    g.closePath();
    g.fillPath();

    g.lineStyle(5, color, 0.9);
    g.beginPath();
    g.arc(this.player.x, this.player.y, range, angle - halfRad, angle + halfRad, false);
    g.strokePath();

    g.lineStyle(2, 0xffffff, 0.85);
    g.beginPath();
    g.arc(this.player.x, this.player.y, range - 5, angle - halfRad * 0.85, angle + halfRad * 0.85, false);
    g.strokePath();

    this.time.delayedCall(120, () => {
      if (this.slashGfx) this.slashGfx.clear();
    });
  }

  spawnWaterSplash(x, y, baseAngle = 0) {
    this.spawnExpandingRing(x, y, 0x8cf0ff, 44);
    for (let i = 0; i < 10; i++) {
      const a = baseAngle + Phaser.Math.FloatBetween(-1.1, 1.1);
      const dist = Phaser.Math.FloatBetween(22, 56);
      const dropCol = i % 3 === 0 ? 0xe0fbff : 0x4cc9f0;
      const drop = this.add.circle(x, y, Phaser.Math.FloatBetween(2.5, 4.5), dropCol, 0.95).setDepth(35);
      this.tweens.add({
        targets: drop,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist - 6,
        scale: 0.25,
        alpha: 0,
        duration: Phaser.Math.Between(240, 380),
        ease: 'Cubic.easeOut',
        onComplete: () => drop.destroy(),
      });
    }
  }

  spawnCoinCollectEffect(x, y) {
    this.spawnExpandingRing(x, y, 0xffd166, 36);
    this.spawnBurstParticles(x, y, 0xffeaa7, 5, 42);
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
      this.player.playDefeatAnimation();
      this.triggerGameOver('You fell defending the Seed.');
    }
  }

  damageTree(amount) {
    if (this.isGameOver) return;
    const hit = this.tree.takeDamage(amount);
    if (!hit) return;

    this.audio.playTreeHurt();
    this.cameras.main.shake(70, 0.0022);
    this.spawnFloatingText(this.tree.x, this.tree.y - 32, `-${amount}`, '#ff8a5b');
    this.emitHudState();

    if (this.tree.hp <= 0) {
      this.triggerGameOver('The Seed withered before reaching Godhood.');
    }
  }

  triggerGameOver(reason) {
    this.isGameOver = true;
    this.isVictory = false;
    this.promptContainer.setVisible(false);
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
    this.promptContainer.setVisible(false);

    // Clear active monsters
    for (const m of this.monsters) {
      this.spawnDefeatPuff(m.x, m.y, m.color);
      m.destroy();
    }
    this.monsters = [];

    // Land turns green with expanding emerald wave & celebrations
    this.landGreenness = 1;
    this.updateWorldAppearance();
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
    const sx = this.tree.x + 88;
    const sy = this.tree.y + 42;
    const c = this.add.container(sx, sy).setDepth(24);
    const halo = this.add.circle(0, 0, 26, 0xf9ca24, 0.3);
    const seedImg = this.add.image(0, -4, 'tree_stage_1').setScale(0.38);

    const lbl = this.add
      .text(0, 24, 'New Seed', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fff3b0',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    c.add([halo, seedImg, lbl]);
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
    const jitterX = Phaser.Math.Between(-10, 10);
    const txt = this.add
      .text(x + jitterX, y, msg, {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color,
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5)
      .setDepth(60)
      .setScale(0.65);

    this.tweens.add({
      targets: txt,
      scale: 1.12,
      duration: 110,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: txt,
          y: y - 30,
          scale: 0.95,
          alpha: 0,
          duration: 740,
          ease: 'Cubic.easeOut',
          onComplete: () => txt.destroy(),
        });
      },
    });
  }

  update(_time, delta) {
    if (this.isPaused()) return;
    const dt = Math.min(delta, 50) / 1000;
    this.elapsedTime += dt;
    this.drawLakeRipples();
    this.updateAmbientWorld(dt);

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
            this.cameras.main.shake(55, 0.002);
            this.spawnBurstParticles(m.x, m.y, 0xffd166, 5, 70);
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
          this.spawnCoinCollectEffect(pk.x, pk.y);
          this.spawnFloatingText(pk.x, pk.y - 16, `+${pk.value}c`, '#ffd166');
        } else if (pk.type === 'aura') {
          this.player.fireAura += pk.value;
          this.audio.playAura();
          this.spawnExpandingRing(pk.x, pk.y, 0xff7b54, 48);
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
    let msg = '';
    if (this.isNearLake()) {
      msg =
        this.player.water < this.player.waterCapacity
          ? 'Press E — Collect Water'
          : 'Vessel Full';
    } else if (this.isNearTree()) {
      if (this.tree.isMaxStage) {
        msg = 'God Tree (Stage 5)';
      } else if (this.tree.bossLocked) {
        msg = 'Defeat Boss to Evolve!';
      } else if (this.player.water <= 0) {
        msg = 'Collect Water at Lake';
      } else {
        msg = 'Press E — Pour Water';
      }
    }

    if (!msg) {
      this.promptContainer.setVisible(false);
      return;
    }

    this.promptText.setText(msg);
    const pw = Math.max(120, this.promptText.width + 26);
    const ph = 30;
    drawWoodPanel(this.promptBg, -pw / 2, -ph / 2, pw, ph, {
      radius: 8,
      leaves: false,
      nails: false,
    });
    const bob = Math.sin(this.elapsedTime * 5) * 2.5;
    this.promptContainer.setPosition(this.player.x, this.player.y - 64 + bob).setVisible(true);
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
      waterInStage: this.tree.waterInStage,
      waterToNext: this.tree.stageConfig.waterToNext,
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
