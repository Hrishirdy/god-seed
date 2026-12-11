import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

/**
 * Player entity with simple geometric placeholder visuals
 * (easy to swap for sprites later without changing movement/inventory logic).
 */
export class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.radius = GAME_CONFIG.PLAYER.RADIUS;
    this.speed = GAME_CONFIG.PLAYER.SPEED;

    this.maxHp = GAME_CONFIG.PLAYER.MAX_HP;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.attackCooldownTimer = 0;

    // Inventory & upgrades
    this.water = 0;
    this.waterUpgradeIndex = 0; // 0: Spoon (1L), 1: Bucket (5L), 2: Tank (15L)
    this.weaponIndex = 0; // 0: Fist, 1: Katana, 2: Gun
    this.ownedWeapons = new Set(['fist']);
    this.coins = 0;
    this.fireAura = 0;

    // Facing angle in radians
    this.facingAngle = 0;

    // Placeholder visual container
    this.container = scene.add.container(x, y);
    this.gfx = scene.add.graphics();
    this.waterText = scene.add
      .text(0, -this.radius - 14, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#7fe7ff',
        stroke: '#141210',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.container.add([this.gfx, this.waterText]);
    this.container.setDepth(20);
    this.redraw();
  }

  get waterUpgrade() {
    return GAME_CONFIG.WATER_UPGRADES[this.waterUpgradeIndex];
  }

  get waterCapacity() {
    return this.waterUpgrade.capacity;
  }

  get weapon() {
    return GAME_CONFIG.WEAPON_UPGRADES[this.weaponIndex];
  }

  redraw() {
    const g = this.gfx;
    g.clear();

    // Soft shadow
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(0, this.radius * 0.75, this.radius * 1.9, this.radius * 0.8);

    // Body circle
    const bodyColor =
      this.hitFlashTimer > 0
        ? 0xff7675
        : this.invulnTimer > 0 && Math.floor(this.invulnTimer / 70) % 2 === 0
          ? 0xffeaa7
          : GAME_CONFIG.COLORS.PLAYER_BODY;
    g.fillStyle(bodyColor, 1);
    g.fillCircle(0, 0, this.radius);
    g.lineStyle(3, GAME_CONFIG.COLORS.PLAYER_OUTLINE, 1);
    g.strokeCircle(0, 0, this.radius);

    // Facing pointer / equipped weapon silhouette
    const cos = Math.cos(this.facingAngle);
    const sin = Math.sin(this.facingAngle);
    const fx = cos * (this.radius - 2);
    const fy = sin * (this.radius - 2);

    if (this.weapon.id === 'katana') {
      g.lineStyle(3, 0xa8d8ff, 1);
      g.beginPath();
      g.moveTo(cos * 10, sin * 10);
      g.lineTo(cos * (this.radius + 14), sin * (this.radius + 14));
      g.strokePath();
    } else if (this.weapon.id === 'gun') {
      g.lineStyle(4, 0xdfe6e9, 1);
      g.beginPath();
      g.moveTo(cos * 8, sin * 8);
      g.lineTo(cos * (this.radius + 10), sin * (this.radius + 10));
      g.strokePath();
    }

    g.fillStyle(GAME_CONFIG.COLORS.PLAYER_FACING, 1);
    g.fillCircle(fx, fy, 5);

    // Carried water indicator dot on back/side
    if (this.water > 0) {
      const ratio = Phaser.Math.Clamp(this.water / this.waterCapacity, 0.25, 1);
      g.fillStyle(GAME_CONFIG.COLORS.WATER_FILL, 0.95);
      g.fillCircle(-Math.cos(this.facingAngle) * 6, -Math.sin(this.facingAngle) * 6, 4 + 4 * ratio);
      g.lineStyle(1.5, 0xffffff, 0.8);
      g.strokeCircle(-Math.cos(this.facingAngle) * 6, -Math.sin(this.facingAngle) * 6, 4 + 4 * ratio);
      this.waterText.setText(`${this.water}L`);
    } else {
      this.waterText.setText('');
    }
  }

  update(dt, inputDir, bounds, lakeCollider, treeCollider) {
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt * 1000);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt * 1000);
    }
    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt * 1000);
    }

    let vx = inputDir.x;
    let vy = inputDir.y;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      this.facingAngle = Math.atan2(vy, vx);
    }

    const nextX = this.x + vx * this.speed * dt;
    const nextY = this.y + vy * this.speed * dt;

    // Clamp to arena bounds
    const pad = GAME_CONFIG.ARENA.PADDING + this.radius;
    const topPad = (GAME_CONFIG.ARENA.TOP_PADDING ?? GAME_CONFIG.ARENA.PADDING) + this.radius;
    this.x = Phaser.Math.Clamp(nextX, pad, bounds.width - pad);
    this.y = Phaser.Math.Clamp(nextY, topPad, bounds.height - pad);

    // Keep player on the shore outside the deep lake ellipse
    if (lakeCollider) {
      const dx = this.x - lakeCollider.x;
      const dy = this.y - lakeCollider.y;
      const rx = lakeCollider.rx + this.radius * 0.4;
      const ry = lakeCollider.ry + this.radius * 0.4;
      const norm = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (norm < 1 && norm > 0.0001) {
        const scale = 1 / Math.sqrt(norm);
        this.x = lakeCollider.x + dx * scale;
        this.y = lakeCollider.y + dy * scale;
      }
    }

    // Keep player from walking directly inside the tree trunk
    if (treeCollider) {
      const dx = this.x - treeCollider.x;
      const dy = this.y - treeCollider.y;
      const dist = Math.hypot(dx, dy);
      const minDist = treeCollider.trunkRadius + this.radius;
      if (dist < minDist) {
        if (dist > 0.001) {
          this.x = treeCollider.x + (dx / dist) * minDist;
          this.y = treeCollider.y + (dy / dist) * minDist;
        } else {
          this.y = treeCollider.y + minDist;
        }
      }
    }

    this.container.setPosition(this.x, this.y);
    this.redraw();
  }

  collectWater() {
    const missing = this.waterCapacity - this.water;
    if (missing <= 0) return 0;
    this.water = this.waterCapacity;
    this.redraw();
    return missing;
  }

  spendWater(amount) {
    const poured = Math.min(this.water, amount);
    this.water -= poured;
    this.redraw();
    return poured;
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = GAME_CONFIG.PLAYER.INVULN_MS;
    this.hitFlashTimer = 140;
    this.redraw();
    return true;
  }

  buyWaterUpgrade(index) {
    const item = GAME_CONFIG.WATER_UPGRADES[index];
    if (!item || index <= this.waterUpgradeIndex) return false;
    if (this.coins < item.costCoins) return false;

    this.coins -= item.costCoins;
    this.waterUpgradeIndex = index;
    this.redraw();
    return true;
  }

  buyOrEquipWeapon(index) {
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    if (!item) return false;

    if (this.ownedWeapons.has(item.id)) {
      if (this.weaponIndex === index) return false;
      this.weaponIndex = index;
      this.redraw();
      return true;
    }

    if (this.fireAura < item.costAura) return false;
    this.fireAura -= item.costAura;
    this.ownedWeapons.add(item.id);
    this.weaponIndex = index;
    this.redraw();
    return true;
  }
}
