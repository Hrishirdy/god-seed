import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

/**
 * Monster entity with simple geometric placeholder shapes and knockback support.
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

    this.name = base.name;
    this.radius = base.radius;
    this.maxHp = Math.round(base.hp * mult.hp);
    this.hp = this.maxHp;
    this.baseSpeed = Math.round(base.speed * mult.speed);
    this.damage = Math.round(base.damage * mult.damage);
    this.attackCooldownMs = base.attackCooldownMs;
    this.coinDrop = base.coinDrop;
    this.color = base.color;

    // Target either the tree or the player
    this.primaryTarget = Math.random() < 0.55 ? 'tree' : 'player';
    this.attackTimer = 0;
    this.hitFlashTimer = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.slowFactor = 1;
    this.alive = true;

    this.container = scene.add.container(x, y);
    this.gfx = scene.add.graphics();
    this.hpBar = scene.add.graphics();
    this.container.add([this.gfx, this.hpBar]);
    this.container.setDepth(18);

    this.redraw();
  }

  redraw() {
    const g = this.gfx;
    g.clear();

    // Shadow
    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(0, this.radius * 0.75, this.radius * 1.7, this.radius * 0.7);

    const fill = this.hitFlashTimer > 0 ? 0xffffff : this.color;

    if (this.typeKey === 'brute') {
      // Diamond/hexagon-like heavy shape
      g.fillStyle(fill, 1);
      g.fillRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
      g.lineStyle(2.5, 0x241318, 1);
      g.strokeRect(-this.radius, -this.radius, this.radius * 2, this.radius * 2);
    } else {
      // Ash Imp: circle with horns
      g.fillStyle(fill, 1);
      g.fillCircle(0, 0, this.radius);
      g.lineStyle(2, 0x241318, 1);
      g.strokeCircle(0, 0, this.radius);
      g.fillStyle(0xffc048, 1);
      g.fillTriangle(-6, -this.radius + 2, -2, -this.radius - 6, 1, -this.radius + 2);
      g.fillTriangle(6, -this.radius + 2, 2, -this.radius - 6, -1, -this.radius + 2);
    }

    // Small eyes
    g.fillStyle(0xfff3b0, 1);
    g.fillCircle(-4, -2, 2.2);
    g.fillCircle(4, -2, 2.2);

    // Root-slow indicator ring when caught in Stage 3+ roots
    if (this.slowFactor < 1) {
      g.lineStyle(2, 0x8bc34a, 0.9);
      g.strokeCircle(0, 0, this.radius + 4);
    }

    this.redrawHpBar();
  }

  redrawHpBar() {
    const bar = this.hpBar;
    bar.clear();
    if (this.hp >= this.maxHp) return;

    const w = this.radius * 2.2;
    const h = 5;
    const bx = -w / 2;
    const by = -this.radius - 13;
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);

    bar.fillStyle(0x1a1512, 0.9);
    bar.fillRect(bx, by, w, h);
    bar.fillStyle(0xff595e, 1);
    bar.fillRect(bx + 1, by + 1, Math.max(1, (w - 2) * ratio), h - 2);
  }

  takeDamage(amount, knockX = 0, knockY = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 110;
    this.knockVx = knockX;
    this.knockVy = knockY;
    // Aggro briefly onto player when struck
    this.primaryTarget = 'player';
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

    // Choose target: attack player if very close, otherwise follow primaryTarget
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
      if (usePlayer) {
        this.scene.damagePlayer(this.damage, this.x, this.y);
      } else {
        this.scene.damageTree(this.damage);
      }
    }

    // Apply movement + decaying knockback
    this.x += (vx + this.knockVx) * dt;
    this.y += (vy + this.knockVy) * dt;
    this.knockVx *= Math.pow(0.0015, dt);
    this.knockVy *= Math.pow(0.0015, dt);

    // Keep outside deep lake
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

    // Clamp to arena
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
