import Phaser from 'phaser';

/**
 * Collectible world drops with hand-painted SVG visuals, soft ground shadows,
 * bobbing gleam, and magnetic pull toward the Hero.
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

    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const speed = type === 'fruit' ? 0 : Phaser.Math.FloatBetween(42, 78);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;

    this.container = scene.add.container(x, y).setDepth(16).setScale(0.3);
    this.shadow = scene.add.ellipse(0, 9, 18, 7, 0x000000, 0.28);

    if (type === 'coin') {
      this.visual = scene.add.image(0, 0, 'icon_coin').setScale(0.5);
    } else if (type === 'aura') {
      this.glow = scene.add.circle(0, 0, 16, 0xff7b54, 0.26);
      this.visual = scene.add.image(0, 0, 'icon_aura').setScale(0.65);
    } else {
      // Hand-painted healing fruit
      const g = scene.add.graphics();
      g.fillStyle(0xff595e, 1);
      g.fillCircle(0, 0, 9.5);
      g.lineStyle(2.2, 0x241a14, 1);
      g.strokeCircle(0, 0, 9.5);
      g.fillStyle(0x8ac926, 1);
      g.fillEllipse(3.5, -9, 9, 4.5);
      g.lineStyle(1.6, 0x241a14, 1);
      g.strokeEllipse(3.5, -9, 9, 4.5);
      g.fillStyle(0xffd6d6, 0.85);
      g.fillCircle(-3, -3, 2.6);
      this.visual = g;
    }

    const children = this.glow
      ? [this.shadow, this.glow, this.visual]
      : [this.shadow, this.visual];
    this.container.add(children);

    // Pop-in bounce
    scene.tweens.add({
      targets: this.container,
      scale: 1,
      duration: 220,
      ease: 'Back.easeOut',
    });
  }

  update(dt, player, magnetRadius) {
    if (!this.alive) return false;
    this.age += dt;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= Math.pow(0.01, dt);
    this.vy *= Math.pow(0.01, dt);

    const bob = Math.sin(this.age * 5.2) * 2.8;
    if (this.visual && this.visual.setY) {
      this.visual.setY(bob);
    }
    if (this.glow) {
      this.glow.setScale(1 + Math.sin(this.age * 6) * 0.14);
    }

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);

    const shouldMagnet = this.type !== 'fruit' || player.hp < player.maxHp;

    if (shouldMagnet && dist < magnetRadius && dist > 1) {
      const pullSpeed = 310;
      this.x += (dx / dist) * pullSpeed * dt;
      this.y += (dy / dist) * pullSpeed * dt;
    }

    this.container.setPosition(this.x, this.y);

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
