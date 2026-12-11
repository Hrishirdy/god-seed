import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

/**
 * Monster entity rendered with Mudling (imp) and Fang (brute) SVG sprites.
 * Preserves exact stats, hitboxes, knockback, and AI while animating spawn,
 * move, attack, hit, and root-slow visuals.
 */
export class Monster {
  constructor(scene, x, y, typeKey, stageNumber) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.typeKey = typeKey;

    const base = GAME_CONFIG.MONSTERS.TYPES[typeKey];
    const mult =
      GAME_CONFIG.MONSTERS.STAGE_MULTIPLIERS[stageNumber] ||
      GAME_CONFIG.MONSTERS.STAGE_MULTIPLIERS[1];

    this.name = typeKey === 'brute' ? 'Fang' : 'Mudling';
    this.radius = base.radius;
    this.maxHp = Math.round(base.hp * mult.hp);
    this.hp = this.maxHp;
    this.baseSpeed = Math.round(base.speed * mult.speed);
    this.damage = Math.round(base.damage * mult.damage);
    this.attackCooldownMs = base.attackCooldownMs;
    this.coinDrop = base.coinDrop;
    this.color = typeKey === 'brute' ? 0x4e4066 : 0x7a5236;

    this.primaryTarget = Math.random() < 0.55 ? 'tree' : 'player';
    this.attackTimer = 0;
    this.hitFlashTimer = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.slowFactor = 1;
    this.alive = true;

    // Animation state
    this.animTime = Phaser.Math.FloatBetween(0, 6);
    this.spawnTimer = 300;
    this.attackAnimTimer = 0;
    this.attackAnimAngle = 0;

    this.container = scene.add.container(x, y).setDepth(18);
    this.shadowGfx = scene.add.graphics();
    this.slowRingGfx = scene.add.graphics();

    const textureKey = typeKey === 'brute' ? 'monster_fang' : 'monster_mudling';
    this.baseScale = typeKey === 'brute' ? 0.54 : 0.48;
    this.sprite = scene.add
      .image(0, -2, textureKey)
      .setScale(this.baseScale * 0.2)
      .setAlpha(0);

    this.hpBar = scene.add.graphics();
    this.container.add([this.shadowGfx, this.slowRingGfx, this.sprite, this.hpBar]);

    this.playSpawnSplash();
    this.redraw();
  }

  playSpawnSplash() {
    const ring = this.scene.add.circle(this.x, this.y + 4, 8, 0x8be0ff, 0).setDepth(17);
    ring.setStrokeStyle(2.5, this.typeKey === 'brute' ? 0x9b72cf : 0x7ec8e3, 0.85);
    this.scene.tweens.add({
      targets: ring,
      scale: 3.2,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  redraw() {
    const sh = this.shadowGfx;
    sh.clear();
    sh.fillStyle(0x000000, 0.3);
    sh.fillEllipse(0, this.radius * 0.85, this.radius * 2.1, this.radius * 0.85);

    const sr = this.slowRingGfx;
    sr.clear();
    if (this.slowFactor < 1) {
      sr.lineStyle(2.2, 0x8bc34a, 0.9);
      sr.strokeCircle(0, 2, this.radius + 5);
    }

    if (this.hitFlashTimer > 0) {
      this.sprite.setTintFill(0xffffff);
    } else if (this.slowFactor < 1) {
      this.sprite.setTint(0xbce8a8);
    } else {
      this.sprite.clearTint();
    }

    this.redrawHpBar();
  }

  redrawHpBar() {
    const bar = this.hpBar;
    bar.clear();
    if (this.hp >= this.maxHp) return;

    const w = this.radius * 2.4;
    const h = 6;
    const bx = -w / 2;
    const by = -this.radius - 18;
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);

    bar.fillStyle(0x21140c, 0.92);
    bar.fillRoundedRect(bx, by, w, h, 3);
    bar.fillStyle(0xff595e, 1);
    bar.fillRoundedRect(bx + 1, by + 1, Math.max(1, (w - 2) * ratio), h - 2, 2);
  }

  takeDamage(amount, knockX = 0, knockY = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 115;
    this.knockVx = knockX;
    this.knockVy = knockY;
    this.primaryTarget = 'player';
    this.redraw();

    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  playAttackAnim(targetX, targetY) {
    this.attackAnimTimer = 180;
    this.attackAnimAngle = Math.atan2(targetY - this.y, targetX - this.x);
  }

  updateAnimations(dt, targetX) {
    this.animTime += dt;

    // Flip horizontally toward target
    this.sprite.setFlipX(targetX < this.x);

    // Spawn pop-in
    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - dt * 1000);
      const p = 1 - this.spawnTimer / 300;
      const overshoot = p < 0.7 ? Phaser.Math.Linear(0.2, 1.15, p / 0.7) : Phaser.Math.Linear(1.15, 1.0, (p - 0.7) / 0.3);
      this.sprite.setScale(this.baseScale * overshoot);
      this.sprite.setAlpha(Math.min(1, p * 1.4));
      return;
    }

    this.sprite.setAlpha(1);

    // Attack lunge animation
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt * 1000);
      const p = 1 - this.attackAnimTimer / 180;
      const lunge = Math.sin(p * Math.PI);
      this.sprite.setPosition(
        Math.cos(this.attackAnimAngle) * 8 * lunge,
        -2 + Math.sin(this.attackAnimAngle) * 8 * lunge
      );
      this.sprite.setScale(this.baseScale * (1 + 0.16 * lunge), this.baseScale * (1 - 0.08 * lunge));
      return;
    }

    // Hit squash
    if (this.hitFlashTimer > 0) {
      this.sprite.setPosition(0, -2);
      this.sprite.setScale(this.baseScale * 1.22, this.baseScale * 0.8);
      return;
    }

    // Move cycle (Mudling squishy hop vs Fang shadow float)
    if (this.typeKey === 'brute') {
      const hover = Math.sin(this.animTime * 5.2) * 3.5;
      this.sprite.setPosition(0, -4 + hover);
      this.sprite.setAngle(Math.sin(this.animTime * 4.2) * 6);
      this.sprite.setScale(this.baseScale, this.baseScale * (1 + Math.sin(this.animTime * 5.2) * 0.04));
    } else {
      const hop = Math.abs(Math.sin(this.animTime * 7.5));
      const sq = Math.sin(this.animTime * 7.5);
      this.sprite.setPosition(0, -2 - hop * 5);
      this.sprite.setAngle(sq * 4);
      this.sprite.setScale(this.baseScale * (1 - hop * 0.08), this.baseScale * (1 + hop * 0.1));
    }
  }

  update(dt, player, tree, lakeCollider) {
    if (!this.alive) return;

    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt * 1000);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt * 1000);
      if (this.hitFlashTimer === 0) this.redraw();
    }

    const distPlayer = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    const distTree = Phaser.Math.Distance.Between(this.x, this.y, tree.x, tree.y);
    const usePlayer = this.primaryTarget === 'player' || distPlayer < 75;
    const target = usePlayer ? player : tree;
    const targetRadius = usePlayer ? player.radius : tree.trunkRadius;

    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = usePlayer ? distPlayer : distTree;

    const speed = this.baseSpeed * this.slowFactor;
    let vx = 0;
    let vy = 0;

    if (dist > targetRadius + this.radius + 4) {
      vx = (dx / Math.max(1, dist)) * speed;
      vy = (dy / Math.max(1, dist)) * speed;
    } else if (this.attackTimer <= 0) {
      this.attackTimer = this.attackCooldownMs;
      this.playAttackAnim(target.x, target.y);
      if (usePlayer) {
        this.scene.damagePlayer(this.damage, this.x, this.y);
      } else {
        this.scene.damageTree(this.damage);
      }
    }

    this.x += (vx + this.knockVx) * dt;
    this.y += (vy + this.knockVy) * dt;
    this.knockVx *= Math.pow(0.0015, dt);
    this.knockVy *= Math.pow(0.0015, dt);

    if (lakeCollider) {
      const ldx = this.x - lakeCollider.x;
      const ldy = this.y - lakeCollider.y;
      const rx = lakeCollider.rx + this.radius * 0.3;
      const ry = lakeCollider.ry + this.radius * 0.3;
      const norm = (ldx * ldx) / (rx * rx) + (ldy * ldy) / (ry * ry);
      if (norm < 1 && norm > 0.0001) {
        const scale = 1 / Math.sqrt(norm);
        this.x = lakeCollider.x + ldx * scale;
        this.y = lakeCollider.y + ldy * scale;
      }
    }

    const pad = GAME_CONFIG.ARENA.PADDING + this.radius;
    const topPad = (GAME_CONFIG.ARENA.TOP_PADDING ?? pad) + this.radius;
    this.x = Phaser.Math.Clamp(this.x, pad, GAME_CONFIG.WIDTH - pad);
    this.y = Phaser.Math.Clamp(this.y, topPad, GAME_CONFIG.HEIGHT - pad);

    this.container.setPosition(this.x, this.y);
    this.updateAnimations(dt, target.x);
  }

  destroy() {
    this.container.destroy();
  }
}
