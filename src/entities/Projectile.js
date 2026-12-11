import Phaser from 'phaser';

/**
 * Ranged projectile fired by the Gun weapon.
 */
export class Projectile {
  constructor(scene, x, y, angle, speed, damage, maxRange, knockback) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.maxRange = maxRange;
    this.knockback = knockback;
    this.distanceTraveled = 0;
    this.radius = 5;
    this.alive = true;

    this.gfx = scene.add.graphics().setDepth(24);
    this.gfx.fillStyle(0xffeaa7, 1);
    this.gfx.fillCircle(0, 0, this.radius);
    this.gfx.lineStyle(2, 0xff7b54, 1);
    this.gfx.strokeCircle(0, 0, this.radius + 1);
    this.gfx.setPosition(x, y);
  }

  update(dt, bounds) {
    if (!this.alive) return;

    const stepX = this.vx * dt;
    const stepY = this.vy * dt;
    this.x += stepX;
    this.y += stepY;
    this.distanceTraveled += Math.hypot(stepX, stepY);
    this.gfx.setPosition(this.x, this.y);

    if (
      this.distanceTraveled >= this.maxRange ||
      this.x < 0 ||
      this.x > bounds.width ||
      this.y < 0 ||
      this.y > bounds.height
    ) {
      this.alive = false;
    }
  }

  destroy() {
    this.gfx.destroy();
  }
}
