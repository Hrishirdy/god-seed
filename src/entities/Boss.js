import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

/**
 * Stage Boss spawned when a stage's water goal is met.
 * Blocks tree evolution until defeated, then drops Fire Aura and Coins.
 */
export class Boss {
  constructor(scene, x, y, stageNumber) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.isBoss = true;
    this.stageNumber = stageNumber;

    const cfg = GAME_CONFIG.BOSSES[stageNumber] || GAME_CONFIG.BOSSES[1];
    this.name = cfg.name;
    this.radius = cfg.radius;
    this.maxHp = cfg.hp;
    this.hp = this.maxHp;
    this.baseSpeed = cfg.speed;
    this.damage = cfg.damage;
    this.auraDrop = cfg.auraDrop;
    this.coinDrop = cfg.coinDrop;
    this.color = cfg.color;

    this.attackCooldownMs = 1100;
    this.attackTimer = 0;
    this.hitFlashTimer = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.slowFactor = 1;
    this.alive = true;

    this.container = scene.add.container(x, y).setDepth(19);
    this.gfx = scene.add.graphics();
    this.nameTag = scene.add
      .text(0, -this.radius - 16, this.name, {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffb870',
        stroke: '#141210',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.container.add([this.gfx, this.nameTag]);
    this.redraw();
  }

  redraw() {
    const g = this.gfx;
    g.clear();

    // Shadow
    g.fillStyle(0x000000, 0.36);
    g.fillEllipse(0, this.radius * 0.8, this.radius * 2.1, this.radius * 0.85);

    // Fiery aura ring
    g.lineStyle(3, 0xff9f43, 0.55);
    g.strokeCircle(0, 0, this.radius + 7);

    const fill = this.hitFlashTimer > 0 ? 0xffffff : this.color;

    // Crown spikes
    g.fillStyle(0xffbe76, 1);
    const spikes = 8;
    for (let i = 0; i < spikes; i++) {
      const a = (Math.PI * 2 * i) / spikes;
      const sx = Math.cos(a) * (this.radius + 7);
      const sy = Math.sin(a) * (this.radius + 7);
      const lx = Math.cos(a - 0.22) * (this.radius - 2);
      const ly = Math.sin(a - 0.22) * (this.radius - 2);
      const rx = Math.cos(a + 0.22) * (this.radius - 2);
      const ry = Math.sin(a + 0.22) * (this.radius - 2);
      g.fillTriangle(lx, ly, rx, ry, sx, sy);
    }

    // Core body
    g.fillStyle(fill, 1);
    g.fillCircle(0, 0, this.radius);
    g.lineStyle(3, 0x2d0e0a, 1);
    g.strokeCircle(0, 0, this.radius);

    // Glowing eyes
    g.fillStyle(0xfff3b0, 1);
    g.fillCircle(-8, -4, 4);
    g.fillCircle(8, -4, 4);

    // Root-slow visual ring if slowed
    if (this.slowFactor < 1) {
      g.lineStyle(2, 0x8bc34a, 0.85);
      g.strokeCircle(0, 0, this.radius + 3);
    }
  }

  takeDamage(amount, knockX = 0, knockY = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 100;
    // Bosses resist knockback more than small monsters
    this.knockVx = knockX * 0.35;
    this.knockVy = knockY * 0.35;
    this.redraw();

    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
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

    // Boss targets player if nearby, otherwise marches on the tree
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
  }

  destroy() {
    this.container.destroy();
  }
}
