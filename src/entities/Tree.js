import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';

const TREE_VISUAL_SCALES = {
  1: 0.56,
  2: 0.62,
  3: 0.72,
  4: 0.78,
  5: 0.84,
};

/**
 * The God Seed / Tree entity spanning 5 hand-painted SVG stages
 * with gentle swaying, Stage 3+ mossy root aura, Stage 5 floating light motes,
 * and a dramatic evolution animation.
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

    this.bossLocked = false;
    this.hitFlashTimer = 0;
    this.animTime = 0;
    this.isEvolvingAnim = false;

    this.container = scene.add.container(x, y).setDepth(15);

    // Ground root aura & soft shadow
    this.auraGfx = scene.add.graphics();
    this.shadowGfx = scene.add.graphics();

    // Seed/God-tree gentle radial pulse
    this.glowCircle = scene.add.circle(0, -14, 34, 0xffeaa7, 0.18);

    // Main tree sprite anchored at root base for natural swaying
    this.sprite = scene.add
      .image(0, 14, 'tree_stage_1')
      .setOrigin(0.5, 0.82)
      .setScale(TREE_VISUAL_SCALES[1]);

    // Floating light motes for Golden God Tree (Stage 5)
    this.lightMotes = [];
    for (let i = 0; i < 8; i++) {
      const mote = scene.add
        .circle(0, -40, Phaser.Math.FloatBetween(2.5, 4.5), 0xfff3a1, 0.85)
        .setVisible(false);
      mote.orbitAngle = (Math.PI * 2 * i) / 8;
      mote.orbitRadius = Phaser.Math.FloatBetween(44, 88);
      mote.orbitSpeed = Phaser.Math.FloatBetween(0.5, 0.95);
      mote.floatOffset = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.lightMotes.push(mote);
    }

    this.label = scene.add
      .text(0, 56, '', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f7efd8',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    this.container.add([
      this.auraGfx,
      this.shadowGfx,
      this.glowCircle,
      this.sprite,
      ...this.lightMotes,
      this.label,
    ]);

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
    this.playEvolutionAnimation();

    return true;
  }

  playEvolutionAnimation() {
    const targetScale = TREE_VISUAL_SCALES[this.stageNumber] || 0.7;
    this.isEvolvingAnim = true;

    // Radiant light pillar behind the tree
    const beam = this.scene.add
      .rectangle(this.x, this.y - 80, 56, 260, 0xfff3a1, 0.65)
      .setDepth(14);
    this.scene.tweens.add({
      targets: beam,
      scaleX: 2.2,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => beam.destroy(),
    });

    // Double shockwave rings
    [0xa8e6cf, 0xf9ca24].forEach((col, idx) => {
      const ring = this.scene.add.circle(this.x, this.y, 18, col, 0).setDepth(26);
      ring.setStrokeStyle(4, col, 0.95);
      this.scene.tweens.add({
        targets: ring,
        scale: 7 + idx * 2.5,
        alpha: 0,
        duration: 580 + idx * 140,
        delay: idx * 80,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    });

    // Bursting leaves & golden motes
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16 + Phaser.Math.FloatBetween(-0.2, 0.2);
      const dist = Phaser.Math.FloatBetween(45, 115);
      const col = i % 2 === 0 ? 0x78e08f : 0xffd166;
      const mote = this.scene.add.circle(this.x, this.y - 16, Phaser.Math.FloatBetween(3.5, 6), col, 0.95).setDepth(36);
      this.scene.tweens.add({
        targets: mote,
        x: this.x + Math.cos(a) * dist,
        y: this.y - 24 + Math.sin(a) * dist * 0.75,
        scale: 0.2,
        alpha: 0,
        duration: Phaser.Math.Between(460, 720),
        ease: 'Cubic.easeOut',
        onComplete: () => mote.destroy(),
      });
    }

    // Dramatic elastic scale overshoot on the new stage sprite
    this.sprite.setScale(targetScale * 0.55);
    this.sprite.setTint(0xffffcc);
    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: targetScale * 1.18,
      scaleY: targetScale * 1.24,
      duration: 240,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.sprite.clearTint();
        this.scene.tweens.add({
          targets: this.sprite,
          scaleX: targetScale,
          scaleY: targetScale,
          duration: 280,
          ease: 'Elastic.easeOut',
          onComplete: () => {
            this.isEvolvingAnim = false;
          },
        });
      },
    });
  }

  redraw() {
    const cfg = this.stageConfig;
    const stage = cfg.stage;
    const scale = TREE_VISUAL_SCALES[stage] || 0.7;

    // Swap sprite texture & scale
    this.sprite.setTexture(`tree_stage_${stage}`);
    if (!this.isEvolvingAnim) {
      this.sprite.setScale(scale);
    }

    // Stage 3+ mossy root-slow aura ring
    const aura = this.auraGfx;
    aura.clear();
    if (cfg.rootSlowRadius > 0) {
      aura.fillStyle(0x58b368, 0.09);
      aura.fillCircle(0, 0, cfg.rootSlowRadius);
      aura.lineStyle(2.5, 0x8be072, 0.42);
      aura.strokeCircle(0, 0, cfg.rootSlowRadius);

      // Decorative mossy root ticks around the slow circle
      aura.lineStyle(3, 0x6ab04c, 0.5);
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + 0.25;
        aura.beginPath();
        aura.moveTo(Math.cos(a) * (cfg.rootSlowRadius - 8), Math.sin(a) * (cfg.rootSlowRadius - 8));
        aura.lineTo(Math.cos(a) * (cfg.rootSlowRadius + 4), Math.sin(a) * (cfg.rootSlowRadius + 4));
        aura.strokePath();
      }
    }

    // Soft ground shadow scaled to tree stage
    const shadow = this.shadowGfx;
    shadow.clear();
    const sw = 36 + stage * 22;
    const sh = 14 + stage * 8;
    shadow.fillStyle(0x000000, 0.28);
    shadow.fillEllipse(0, 16, sw, sh);

    // Glow halo (strong on glowing Seed and Golden God Tree)
    if (stage === 1) {
      this.glowCircle.setPosition(0, -8).setRadius(32).setFillStyle(0xb8f2b6, 0.22).setVisible(true);
    } else if (stage === 5) {
      this.glowCircle.setPosition(0, -48).setRadius(112).setFillStyle(0xffeaa7, 0.2).setVisible(true);
    } else {
      this.glowCircle.setVisible(false);
    }

    // Stage 5 floating light motes
    const showMotes = stage === 5;
    for (const m of this.lightMotes) {
      m.setVisible(showMotes);
    }

    // Label placement & text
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
    this.sprite.setTint(0xff8a80);
    return true;
  }

  update(dt) {
    this.animTime += dt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt * 1000);
      if (this.hitFlashTimer === 0 && !this.isEvolvingAnim) {
        this.sprite.clearTint();
      }
    }

    const stage = this.stageNumber;

    // Gentle breeze sway & breathing
    if (!this.isEvolvingAnim) {
      const baseScale = TREE_VISUAL_SCALES[stage] || 0.7;
      if (stage === 1) {
        const pulse = 1 + Math.sin(this.animTime * 3.1) * 0.04;
        this.sprite.setScale(baseScale * pulse);
        this.sprite.setAngle(Math.sin(this.animTime * 1.8) * 1.2);
        this.glowCircle.setAlpha(0.16 + (Math.sin(this.animTime * 3.1) + 1) * 0.09);
      } else {
        const swayDeg = stage === 2 ? 3.2 : 2.1;
        this.sprite.setAngle(Math.sin(this.animTime * 1.65) * swayDeg);
        const breath = 1 + Math.sin(this.animTime * 2.2) * 0.015;
        this.sprite.setScale(baseScale, baseScale * breath);
      }
    }

    // Orbiting floating lights on Golden God Tree
    if (stage === 5) {
      this.glowCircle.setAlpha(0.16 + (Math.sin(this.animTime * 2.4) + 1) * 0.07);
      for (const m of this.lightMotes) {
        m.orbitAngle += m.orbitSpeed * dt;
        const mx = Math.cos(m.orbitAngle) * m.orbitRadius;
        const my = -56 + Math.sin(m.orbitAngle) * (m.orbitRadius * 0.45) + Math.sin(this.animTime * 2.8 + m.floatOffset) * 10;
        m.setPosition(mx, my);
        m.setAlpha(0.55 + (Math.sin(this.animTime * 4 + m.floatOffset) + 1) * 0.22);
      }
    }
  }
}
