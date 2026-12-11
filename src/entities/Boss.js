import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';

/**
 * Stage Boss rendered as the Lake Guardian: huge moss-covered beast with glowing red eyes.
 * Preserves exact config stats, aura/coin drops, knockback resistance, and AI.
 */
export class Boss {
  constructor(scene, x, y, stageNumber) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.isBoss = true;
    this.stageNumber = stageNumber;

    const cfg = GAME_CONFIG.BOSSES[stageNumber] || GAME_CONFIG.BOSSES[1];
    this.name = `Lake Guardian • ${cfg.name}`;
    this.radius = cfg.radius;
    this.maxHp = cfg.hp;
    this.hp = this.maxHp;
    this.baseSpeed = cfg.speed;
    this.damage = cfg.damage;
    this.auraDrop = cfg.auraDrop;
    this.coinDrop = cfg.coinDrop;
    this.color = 0x4f9946;

    this.attackCooldownMs = 1100;
    this.attackTimer = 0;
    this.hitFlashTimer = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.slowFactor = 1;
    this.alive = true;

    // Animation state
    this.animTime = 0;
    this.spawnTimer = 420;
    this.attackAnimTimer = 0;
    this.attackAnimAngle = 0;

    this.container = scene.add.container(x, y).setDepth(19);
    this.shadowGfx = scene.add.graphics();
    this.auraGfx = scene.add.graphics();

    this.baseScale = 0.56 + (stageNumber - 1) * 0.05;
    this.sprite = scene.add
      .image(0, -6, 'boss_lake_guardian')
      .setScale(this.baseScale * 0.25)
      .setAlpha(0);

    this.nameTag = scene.add
      .text(0, -this.radius - 24, this.name, {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffb870',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    this.container.add([this.shadowGfx, this.auraGfx, this.sprite, this.nameTag]);

    this.playSpawnSplash();
    this.redraw();
  }

  playSpawnSplash() {
    for (let i = 0; i < 2; i++) {
      const ring = this.scene.add.circle(this.x, this.y + 4, 16, 0xff6b35, 0).setDepth(18);
      ring.setStrokeStyle(3.5, i === 0 ? 0xff7b54 : 0x75c458, 0.9);
      this.scene.tweens.add({
        targets: ring,
        scale: 4.5 + i * 1.5,
        alpha: 0,
        duration: 460 + i * 120,
        delay: i * 90,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    }
  }

  redraw() {
    const sh = this.shadowGfx;
    sh.clear();
    sh.fillStyle(0x000000, 0.36);
    sh.fillEllipse(0, this.radius * 0.82, this.radius * 2.3, this.radius * 0.95);

    const ag = this.auraGfx;
    ag.clear();
    ag.lineStyle(3, 0xff6b35, 0.52);
    ag.strokeCircle(0, 0, this.radius + 7);
    if (this.slowFactor < 1) {
      ag.lineStyle(2.5, 0x8bc34a, 0.9);
      ag.strokeCircle(0, 0, this.radius + 12);
    }

    if (this.hitFlashTimer > 0) {
      this.sprite.setTintFill(0xffffff);
    } else if (this.slowFactor < 1) {
      this.sprite.setTint(0xbce8a8);
    } else {
      this.sprite.clearTint();
    }
  }

  takeDamage(amount, knockX = 0, knockY = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 105;
    this.knockVx = knockX * 0.35;
    this.knockVy = knockY * 0.35;
    this.redraw();

    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  playAttackAnim(targetX, targetY) {
    this.attackAnimTimer = 220;
    this.attackAnimAngle = Math.atan2(targetY - this.y, targetX - this.x);
  }

  updateAnimations(dt, targetX) {
    this.animTime += dt;
    this.sprite.setFlipX(targetX < this.x);

    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - dt * 1000);
      const p = 1 - this.spawnTimer / 420;
      const overshoot = p < 0.7 ? Phaser.Math.Linear(0.25, 1.18, p / 0.7) : Phaser.Math.Linear(1.18, 1.0, (p - 0.7) / 0.3);
      this.sprite.setScale(this.baseScale * overshoot);
      this.sprite.setAlpha(Math.min(1, p * 1.4));
      return;
    }

    this.sprite.setAlpha(1);

    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt * 1000);
      const p = 1 - this.attackAnimTimer / 220;
      const lunge = Math.sin(p * Math.PI);
      this.sprite.setPosition(
        Math.cos(this.attackAnimAngle) * 11 * lunge,
        -6 + Math.sin(this.attackAnimAngle) * 11 * lunge
      );
      this.sprite.setScale(this.baseScale * (1 + 0.14 * lunge), this.baseScale * (1 - 0.06 * lunge));
      return;
    }

    if (this.hitFlashTimer > 0) {
      this.sprite.setPosition(0, -6);
      this.sprite.setScale(this.baseScale * 1.14, this.baseScale * 0.88);
      return;
    }

    // Heavy mossy stomp-sway
    const stomp = Math.abs(Math.sin(this.animTime * 4.2));
    this.sprite.setPosition(0, -6 - stomp * 4);
    this.sprite.setAngle(Math.sin(this.animTime * 4.2) * 4.5);
    this.sprite.setScale(this.baseScale * (1 + stomp * 0.04), this.baseScale * (1 - stomp * 0.03));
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
    const usePlayer = distPlayer <= distTree + 40;
    const target = usePlayer ? player : tree;
    const targetRadius = usePlayer ? player.radius : tree.trunkRadius;

    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = usePlayer ? distPlayer : distTree;

    const speed = this.baseSpeed * this.slowFactor;
    let vx = 0;
    let vy = 0;

    if (dist > targetRadius + this.radius + 6) {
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
    this.knockVx *= Math.pow(0.001, dt);
    this.knockVy *= Math.pow(0.001, dt);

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
