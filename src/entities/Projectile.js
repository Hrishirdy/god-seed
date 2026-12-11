import Phaser from 'phaser';

/**
 * Ranged spirit projectile fired by the Gun weapon with soft shadow and bright core.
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

    this.container = scene.add.container(x, y).setDepth(24);
    const shadow = scene.add.ellipse(0, 8, 10, 4, 0x000000, 0.22);
    const halo = scene.add.circle(0, 0, 9, 0xff9f43, 0.35);
    const core = scene.add.circle(0, 0, this.radius, 0xfff3b0, 1);
    core.setStrokeStyle(2, 0x241a14, 1);
    this.container.add([shadow, halo, core]);
  }

  update(dt, bounds) {
    if (!this.alive) return;

    const stepX = this.vx * dt;
    const stepY = this.vy * dt;
    this.x += stepX;
    this.y += stepY;
    this.distanceTraveled += Math.hypot(stepX, stepY);
    this.container.setPosition(this.x, this.y);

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
    this.container.destroy();
  }
}
