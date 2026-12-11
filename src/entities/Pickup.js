import Phaser from 'phaser';

/**
 * Collectible world drops: coins (from monsters), fire aura (from bosses),
 * and healing fruit (from Stage 4+ tree).
 */
export class Pickup {
  constructor(scene, x, y, type, value = 1) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.type = type; // 'coin' | 'aura' | 'fruit'
    this.value = value;
    this.radius = type === 'coin' ? 9 : type === 'aura' ? 12 : 11;
    this.alive = true;
    this.age = 0;

    // Small initial scatter pop
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const speed = type === 'fruit' ? 0 : Phaser.Math.FloatBetween(35, 70);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;

    this.container = scene.add.container(x, y).setDepth(16);
    this.gfx = scene.add.graphics();
    this.container.add(this.gfx);
    this.redraw();
  }

  redraw() {
    const g = this.gfx;
    g.clear();

    if (this.type === 'coin') {
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(0, 8, 12, 5);
      g.fillStyle(0xffd166, 1);
      g.fillCircle(0, 0, 7);
      g.lineStyle(1.5, 0xb8860b, 1);
      g.strokeCircle(0, 0, 7);
      g.fillStyle(0xfff3b0, 1);
      g.fillCircle(-2, -2, 2);
    } else if (this.type === 'aura') {
      g.fillStyle(0xff6b35, 0.28);
      g.fillCircle(0, 0, 16);
      g.fillStyle(0xff7b54, 1);
      g.fillTriangle(0, -12, -9, 6, 9, 6);
      g.fillStyle(0xffeaa7, 1);
      g.fillCircle(0, 0, 4);
    } else if (this.type === 'fruit') {
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(0, 10, 16, 6);
      g.fillStyle(0xff595e, 1);
      g.fillCircle(0, 0, 9);
      g.lineStyle(1.5, 0x8c1d18, 1);
      g.strokeCircle(0, 0, 9);
      g.fillStyle(0x8ac926, 1);
      g.fillEllipse(3, -9, 8, 4);
    }
  }

  update(dt, player, magnetRadius) {
    if (!this.alive) return false;
    this.age += dt;

    // Decay scatter velocity
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= Math.pow(0.01, dt);
    this.vy *= Math.pow(0.01, dt);

    // Gentle bob
    const bob = Math.sin(this.age * 5) * 2.5;

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);

    // Magnetic pull when close (skip if fruit and player is already full HP)
    const shouldMagnet =
      this.type !== 'fruit' || player.hp < player.maxHp;

    if (shouldMagnet && dist < magnetRadius && dist > 1) {
      const pullSpeed = 290;
      this.x += (dx / dist) * pullSpeed * dt;
      this.y += (dy / dist) * pullSpeed * dt;
    }

    this.container.setPosition(this.x, this.y + bob);

    if (dist <= player.radius + this.radius + 4) {
      if (this.type === 'fruit' && player.hp >= player.maxHp) {
        return false;
      }
      this.alive = false;
      return true;
    }

    return false;
  }

  destroy() {
    this.container.destroy();
  }
}
