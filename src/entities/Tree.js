import { GAME_CONFIG } from '../config.js';

/**
 * The God Seed / Tree entity spanning 5 visual & mechanical stages.
 * Simple shape placeholders are grouped cleanly inside redraw() for easy sprite replacement.
 */
export class Tree {
  constructor(scene, x, y) {
    this.scene = scene;
    this.x = x;
    this.y = y;

    this.stageIndex = 0; // 0..4 => stages 1..5
    this.waterInStage = 0;
    this.totalWaterPoured = 0;

    const firstStage = GAME_CONFIG.TREE_STAGES[0];
    this.maxHp = firstStage.maxHp;
    this.hp = this.maxHp;

    // Gate for Milestone 4 bosses (always false in Milestone 1)
    this.bossLocked = false;
    this.hitFlashTimer = 0;

    this.container = scene.add.container(x, y);
    this.gfx = scene.add.graphics();
    this.label = scene.add
      .text(0, 56, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f2e8cf',
        stroke: '#141210',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.container.add([this.gfx, this.label]);
    this.container.setDepth(15);

    this.redraw();
  }

  get stageConfig() {
    return GAME_CONFIG.TREE_STAGES[this.stageIndex];
  }

  get stageNumber() {
    return this.stageConfig.stage;
  }

  get stageName() {
    return this.stageConfig.name;
  }

  get isMaxStage() {
    return this.stageIndex >= GAME_CONFIG.TREE_STAGES.length - 1;
  }

  get trunkRadius() {
    return this.stageConfig.trunkRadius;
  }

  get waterNeeded() {
    if (this.isMaxStage) return 0;
    return Math.max(0, this.stageConfig.waterToNext - this.waterInStage);
  }

  /**
   * Pour water into the tree. Returns { poured, evolved, reachedGoal }.
   * Reaching the water goal locks evolution until the stage boss is defeated.
   */
  addWater(availableWater) {
    if (this.isMaxStage || availableWater <= 0 || this.bossLocked) {
      return { poured: 0, evolved: false, reachedGoal: false };
    }

    const needed = this.waterNeeded;
    const poured = Math.min(availableWater, needed);
    this.waterInStage += poured;
    this.totalWaterPoured += poured;

    const reachedGoal = this.waterInStage >= this.stageConfig.waterToNext;
    if (reachedGoal) {
      this.bossLocked = true;
    }

    this.redraw();
    return { poured, evolved: false, reachedGoal };
  }

  unlockAndEvolve() {
    this.bossLocked = false;
    return this.evolve();
  }

  evolve() {
    if (this.isMaxStage) return false;
    this.stageIndex += 1;
    this.waterInStage = 0;

    const cfg = this.stageConfig;
    this.maxHp = cfg.maxHp;
    this.hp = Math.min(this.maxHp, this.hp + cfg.hpBonusOnEnter);

    this.redraw();

    // Subtle growth pulse animation
    this.scene.tweens.add({
      targets: this.container,
      scaleX: 1.15,
      scaleY: 1.15,
      duration: 180,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    return true;
  }

  redraw() {
    const g = this.gfx;
    const cfg = this.stageConfig;
    const stage = cfg.stage;
    g.clear();

    // Stage 3+ root slow aura preview ring
    if (cfg.rootSlowRadius > 0) {
      g.lineStyle(2, 0x8bc34a, 0.35);
      g.strokeCircle(0, 0, cfg.rootSlowRadius);
      g.fillStyle(0x6ab04c, 0.08);
      g.fillCircle(0, 0, cfg.rootSlowRadius);
    }

    // Soil mound under the tree
    g.fillStyle(0x523c28, 1);
    g.fillEllipse(0, 10, cfg.trunkRadius * 3.1, cfg.trunkRadius * 1.5);

    if (stage === 1) {
      // Stage 1: Tiny Seed
      g.fillStyle(GAME_CONFIG.COLORS.TREE_SEED, 1);
      g.fillEllipse(0, 0, 20, 26);
      g.lineStyle(2, 0x3e2723, 1);
      g.strokeEllipse(0, 0, 20, 26);
      // Little tiny tip
      g.fillStyle(0xa8d582, 1);
      g.fillTriangle(-4, -10, 4, -10, 0, -18);
    } else if (stage === 2) {
      // Stage 2: Sprout
      g.fillStyle(GAME_CONFIG.COLORS.TREE_TRUNK, 1);
      g.fillRoundedRect(-5, -16, 10, 24, 4);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_1, 1);
      g.fillEllipse(-12, -18, 20, 12);
      g.fillEllipse(12, -20, 20, 12);
      g.fillCircle(0, -24, 10);
    } else if (stage === 3) {
      // Stage 3: Young Tree (visible roots + leafy crown)
      this.drawRoots(g, 4, 38, 6);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_TRUNK, 1);
      g.fillCircle(0, 0, cfg.trunkRadius);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_1, 0.95);
      g.fillCircle(0, -14, cfg.canopyRadius);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_2, 0.8);
      g.fillCircle(-14, -20, cfg.canopyRadius * 0.55);
      g.fillCircle(14, -18, cfg.canopyRadius * 0.52);
    } else if (stage === 4) {
      // Stage 4: Big Tree (thick roots, lush layered canopy, fruit buds)
      this.drawRoots(g, 6, 54, 8);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_TRUNK, 1);
      g.fillCircle(0, 0, cfg.trunkRadius);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_1, 0.95);
      g.fillCircle(0, -16, cfg.canopyRadius);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_2, 0.85);
      g.fillCircle(-24, -26, cfg.canopyRadius * 0.58);
      g.fillCircle(24, -22, cfg.canopyRadius * 0.56);
      g.fillCircle(0, -34, cfg.canopyRadius * 0.55);
      // Decorative fruit buds on canopy
      g.fillStyle(0xff6b6b, 1);
      g.fillCircle(-26, -12, 5);
      g.fillCircle(22, -28, 5);
      g.fillCircle(6, -4, 5);
    } else {
      // Stage 5: God Tree (radiant golden aura, grand canopy)
      g.fillStyle(GAME_CONFIG.COLORS.TREE_GOD_GLOW, 0.16);
      g.fillCircle(0, -10, cfg.canopyRadius + 24);
      g.lineStyle(3, GAME_CONFIG.COLORS.TREE_GOD_GLOW, 0.7);
      g.strokeCircle(0, -10, cfg.canopyRadius + 14);

      this.drawRoots(g, 8, 68, 10);
      g.fillStyle(0x7c4d25, 1);
      g.fillCircle(0, 0, cfg.trunkRadius);

      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_3, 0.95);
      g.fillCircle(0, -18, cfg.canopyRadius);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_LEAVES_2, 0.85);
      g.fillCircle(-32, -28, cfg.canopyRadius * 0.55);
      g.fillCircle(32, -28, cfg.canopyRadius * 0.55);
      g.fillStyle(GAME_CONFIG.COLORS.TREE_GOD_GLOW, 0.75);
      g.fillCircle(0, -40, cfg.canopyRadius * 0.35);
    }

    this.label.setY(cfg.trunkRadius + 30);
    if (this.isMaxStage) {
      this.label.setText(`${cfg.name} (MAX)`);
    } else if (this.bossLocked) {
      this.label.setText(`${cfg.name} — Defeat Boss!`);
    } else {
      this.label.setText(`${cfg.name} (${this.waterInStage}/${cfg.waterToNext}L)`);
    }
  }

  takeDamage(amount) {
    if (this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 140;
    this.container.setAlpha(0.75);
    return true;
  }

  update(dt) {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt * 1000);
      if (this.hitFlashTimer === 0) {
        this.container.setAlpha(1);
      }
    }
  }

  drawRoots(g, count, length, thickness) {
    g.lineStyle(thickness, 0x563518, 0.95);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + 0.3;
      const x1 = Math.cos(angle) * (this.trunkRadius * 0.7);
      const y1 = Math.sin(angle) * (this.trunkRadius * 0.7);
      const x2 = Math.cos(angle) * length;
      const y2 = Math.sin(angle) * length;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.strokePath();
    }
  }
}
