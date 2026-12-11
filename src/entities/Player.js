import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';

/**
 * Hero entity: 16-year-old boy in top-down 3/4 view with messy dark hair,
 * green scarf, brown vest, boots, and visible water vessel & equipped weapon.
 * Preserves exact collision radius, speed, HP, inventory, and upgrade API.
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

    // Visual & animation state
    this.facingAngle = 0;
    this.facingDir = 'down'; // 'down' | 'up' | 'left' | 'right'
    this.isMoving = false;
    this.walkCycle = 0;
    this.idleTime = 0;

    // Timed action animations (purely visual)
    this.actionAnim = null; // 'fill' | 'pour' | 'attack' | 'hurt' | 'defeat'
    this.actionTimer = 0;
    this.actionDuration = 0;
    this.attackAimAngle = 0;
    this.attackWeaponId = 'fist';
    this.isDefeated = false;

    this.buildRig(scene, x, y);
    this.redraw();
  }

  buildRig(scene, x, y) {
    this.container = scene.add.container(x, y).setDepth(20);

    // Soft ground shadow
    this.shadowGfx = scene.add.graphics();
    this.shadowGfx.fillStyle(0x000000, 0.34);
    this.shadowGfx.fillEllipse(0, 14, 34, 15);

    // Inner animated body rig (allows crouch, tilt, collapse without shifting world x/y)
    this.rig = scene.add.container(0, -4);

    // Flowing scarf tail
    this.scarfTail = scene.add.image(0, -10, 'hero_scarf_tail').setOrigin(0.15, 0.5).setScale(0.42);

    // Backpack Tank (shown when Tank upgrade equipped)
    this.tankSprite = scene.add.image(0, -6, 'vessel_tank').setScale(0.46).setVisible(false);

    // Boots
    this.leftBoot = scene.add.image(-6, 11, 'hero_boot').setScale(0.44);
    this.rightBoot = scene.add.image(6, 11, 'hero_boot').setScale(0.44);

    // Arms
    this.leftArm = scene.add.image(-12, -2, 'hero_arm').setOrigin(0.5, 0.2).setScale(0.42);
    this.rightArm = scene.add.image(12, -2, 'hero_arm').setOrigin(0.5, 0.2).setScale(0.42);

    // Torso & Head
    this.torsoSprite = scene.add.image(0, -4, 'hero_torso_down').setScale(0.45);
    this.headSprite = scene.add.image(0, -21, 'hero_head_down').setScale(0.46);

    // Carried hand vessel (Spoon or Bucket) + water glow dot
    this.handVessel = scene.add.image(-15, 4, 'vessel_spoon').setScale(0.44);
    this.waterGlow = scene.add.graphics();

    // Equipped weapon sprite (Katana / Gun)
    this.weaponSprite = scene.add.image(12, 2, 'weapon_katana').setOrigin(0.2, 0.5).setScale(0.46).setVisible(false);

    this.rig.add([
      this.tankSprite,
      this.scarfTail,
      this.leftBoot,
      this.rightBoot,
      this.leftArm,
      this.torsoSprite,
      this.rightArm,
      this.handVessel,
      this.waterGlow,
      this.weaponSprite,
      this.headSprite,
    ]);

    this.waterText = scene.add
      .text(0, -this.radius - 28, '', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#8cf0ff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.container.add([this.shadowGfx, this.rig, this.waterText]);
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

  updateFacingDirection() {
    const deg = Phaser.Math.RadToDeg(this.facingAngle);
    if (deg >= -45 && deg <= 45) {
      this.facingDir = 'right';
    } else if (deg > 45 && deg < 135) {
      this.facingDir = 'down';
    } else if (deg >= -135 && deg < -45) {
      this.facingDir = 'up';
    } else {
      this.facingDir = 'left';
    }
  }

  redraw() {
    this.updateFacingDirection();

    // Water label above head
    if (this.water > 0) {
      this.waterText.setText(`${this.water}L`);
    } else {
      this.waterText.setText('');
    }

    // Water indicator glow inside/near vessel
    this.waterGlow.clear();
    if (this.water > 0) {
      const ratio = Phaser.Math.Clamp(this.water / this.waterCapacity, 0.25, 1);
      this.waterGlow.fillStyle(ART_THEME.HERO.WATER, 0.9);
      if (this.waterUpgrade.id === 'tank') {
        this.waterGlow.fillCircle(0, -7, 4 + 3 * ratio);
      } else {
        this.waterGlow.fillCircle(this.handVessel.x, this.handVessel.y - 2, 3.5 + 2.5 * ratio);
      }
      this.waterGlow.lineStyle(1.5, 0xffffff, 0.85);
      if (this.waterUpgrade.id === 'tank') {
        this.waterGlow.strokeCircle(0, -7, 4 + 3 * ratio);
      } else {
        this.waterGlow.strokeCircle(this.handVessel.x, this.handVessel.y - 2, 3.5 + 2.5 * ratio);
      }
    }

    // Select directional textures & flip
    const isSide = this.facingDir === 'left' || this.facingDir === 'right';
    const flipLeft = this.facingDir === 'left';

    if (this.facingDir === 'up') {
      this.headSprite.setTexture('hero_head_up').setFlipX(false);
      this.torsoSprite.setTexture('hero_torso_up').setFlipX(false);
    } else if (isSide) {
      this.headSprite.setTexture('hero_head_side').setFlipX(flipLeft);
      this.torsoSprite.setTexture('hero_torso_side').setFlipX(flipLeft);
    } else {
      this.headSprite.setTexture('hero_head_down').setFlipX(false);
      this.torsoSprite.setTexture('hero_torso_down').setFlipX(false);
    }

    // Vessel visibility (Spoon / Bucket in hand vs Tank on back)
    const vid = this.waterUpgrade.id;
    if (vid === 'tank') {
      this.tankSprite.setVisible(true);
      this.handVessel.setVisible(false);
    } else {
      this.tankSprite.setVisible(false);
      this.handVessel.setVisible(true);
      this.handVessel.setTexture(vid === 'bucket' ? 'vessel_bucket' : 'vessel_spoon');
    }

    // Equipped weapon visual
    const wid = this.weapon.id;
    if (wid === 'katana') {
      this.weaponSprite.setTexture('weapon_katana').setVisible(true);
    } else if (wid === 'gun') {
      this.weaponSprite.setTexture('weapon_gun').setVisible(true);
    } else {
      this.weaponSprite.setVisible(false);
    }

    // Hit / invulnerability flash tint
    const sprites = [
      this.headSprite,
      this.torsoSprite,
      this.leftArm,
      this.rightArm,
      this.leftBoot,
      this.rightBoot,
      this.scarfTail,
    ];
    if (this.hitFlashTimer > 0) {
      sprites.forEach((s) => s.setTint(0xff8080));
    } else if (this.invulnTimer > 0 && Math.floor(this.invulnTimer / 70) % 2 === 0) {
      sprites.forEach((s) => s.setAlpha(0.65).clearTint());
    } else {
      sprites.forEach((s) => s.setAlpha(1).clearTint());
    }
  }

  playFillAnimation() {
    if (this.isDefeated) return;
    this.actionAnim = 'fill';
    this.actionDuration = 280;
    this.actionTimer = 280;
  }

  playPourAnimation() {
    if (this.isDefeated) return;
    this.actionAnim = 'pour';
    this.actionDuration = 300;
    this.actionTimer = 300;
  }

  playAttackAnimation(weaponId, aimAngle) {
    if (this.isDefeated) return;
    this.actionAnim = 'attack';
    this.attackWeaponId = weaponId;
    this.attackAimAngle = aimAngle;
    this.actionDuration = weaponId === 'katana' ? 210 : 170;
    this.actionTimer = this.actionDuration;
  }

  playDefeatAnimation() {
    this.isDefeated = true;
    this.actionAnim = 'defeat';
    this.actionTimer = 0;
    this.rig.setAngle(-82);
    this.rig.setPosition(0, 6);
    this.headSprite.setTint(0xc8c0b4);
  }

  updateAnimations(dt) {
    if (this.isDefeated) return;

    this.idleTime += dt;
    if (this.isMoving) {
      this.walkCycle += dt * 13;
    } else {
      this.walkCycle = 0;
    }

    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt * 1000);
      if (this.actionTimer === 0) {
        this.actionAnim = null;
      }
    }

    const stride = this.isMoving ? Math.sin(this.walkCycle) : 0;
    const bounce = this.isMoving ? Math.abs(Math.cos(this.walkCycle)) * 2.5 : Math.sin(this.idleTime * 3.2) * 1.1;

    // Layer ordering based on 4-way facing
    const isUp = this.facingDir === 'up';
    const isLeft = this.facingDir === 'left';
    const isRight = this.facingDir === 'right';

    this.rig.sendToBack(isUp ? this.headSprite : this.tankSprite);
    if (isUp) {
      // Back view: tank sits in front of torso, scarf tail drapes down
      this.rig.bringToTop(this.torsoSprite);
      this.rig.bringToTop(this.headSprite);
      this.rig.bringToTop(this.scarfTail);
      this.rig.bringToTop(this.tankSprite);
      this.tankSprite.setPosition(0, -4 - bounce * 0.5);
    } else {
      this.rig.sendToBack(this.tankSprite);
      this.rig.sendToBack(this.scarfTail);
      this.rig.bringToTop(this.torsoSprite);
      this.rig.bringToTop(this.leftArm);
      this.rig.bringToTop(this.rightArm);
      this.rig.bringToTop(this.handVessel);
      this.rig.bringToTop(this.waterGlow);
      this.rig.bringToTop(this.weaponSprite);
      this.rig.bringToTop(this.headSprite);
      this.tankSprite.setPosition(isLeft ? 8 : isRight ? -8 : 0, -6 - bounce * 0.5);
    }

    // Boots stride
    if (isLeft || isRight) {
      this.leftBoot.setPosition(-3 + stride * 6, 11 - Math.max(0, stride) * 2.5);
      this.rightBoot.setPosition(3 - stride * 6, 11 - Math.max(0, -stride) * 2.5);
    } else {
      this.leftBoot.setPosition(-6, 11 + stride * 3.5);
      this.rightBoot.setPosition(6, 11 - stride * 3.5);
    }

    // Base head & torso bob
    this.torsoSprite.setPosition(0, -4 - bounce);
    this.headSprite.setPosition(0, -21 - bounce * 1.15);

    // Flowing scarf tail
    const scarfFlutter = Math.sin(this.idleTime * 6 + this.walkCycle) * (this.isMoving ? 14 : 6);
    if (isRight) {
      this.scarfTail.setFlipX(true).setOrigin(0.85, 0.5).setPosition(-7, -11 - bounce);
      this.scarfTail.setAngle(-8 + scarfFlutter);
    } else if (isLeft) {
      this.scarfTail.setFlipX(false).setOrigin(0.15, 0.5).setPosition(7, -11 - bounce);
      this.scarfTail.setAngle(8 - scarfFlutter);
    } else if (isUp) {
      this.scarfTail.setFlipX(false).setOrigin(0.15, 0.5).setPosition(4, -10 - bounce);
      this.scarfTail.setAngle(75 + scarfFlutter * 0.6);
    } else {
      this.scarfTail.setFlipX(false).setOrigin(0.15, 0.5).setPosition(7, -12 - bounce);
      this.scarfTail.setAngle(22 + scarfFlutter * 0.7);
    }

    // Default arm, vessel & weapon positions
    const armSideX = isLeft ? -8 : isRight ? 8 : 12;
    const offSideX = isLeft ? 8 : isRight ? -8 : -12;
    this.leftArm.setPosition(offSideX, -3 - bounce - stride * 2).setAngle(stride * 10);
    this.rightArm.setPosition(armSideX, -3 - bounce + stride * 2).setAngle(-stride * 10);

    this.handVessel.setPosition(offSideX + (isLeft ? 3 : -3), 5 - bounce - stride * 2);
    this.handVessel.setAngle(stride * 8);

    // Weapon placement in hand
    if (this.weapon.id === 'katana') {
      this.weaponSprite.setPosition(armSideX, 2 - bounce);
      this.weaponSprite.setAngle(Phaser.Math.RadToDeg(this.facingAngle) - 32);
    } else if (this.weapon.id === 'gun') {
      this.weaponSprite.setPosition(armSideX, 1 - bounce);
      this.weaponSprite.setAngle(Phaser.Math.RadToDeg(this.facingAngle));
      this.weaponSprite.setFlipY(Math.cos(this.facingAngle) < 0);
    }

    // Reset rig transforms before applying action pose
    this.rig.setPosition(0, -4);
    this.rig.setScale(1, 1);
    this.rig.setAngle(0);

    // Action pose overrides
    if (this.actionAnim === 'fill') {
      const p = 1 - this.actionTimer / Math.max(1, this.actionDuration);
      const dip = Math.sin(p * Math.PI);
      this.rig.setPosition(0, -4 + dip * 7);
      this.rig.setScale(1 + dip * 0.08, 1 - dip * 0.12);
      this.handVessel.setAngle(-45 * dip);
    } else if (this.actionAnim === 'pour') {
      const p = 1 - this.actionTimer / Math.max(1, this.actionDuration);
      const lean = Math.sin(p * Math.PI);
      this.rig.setAngle((isLeft ? -1 : 1) * 14 * lean);
      this.handVessel.setAngle((isLeft ? -65 : 65) * lean);
      this.handVessel.setPosition(this.handVessel.x + Math.cos(this.facingAngle) * 8 * lean, this.handVessel.y - 4 * lean);
    } else if (this.actionAnim === 'attack') {
      const p = 1 - this.actionTimer / Math.max(1, this.actionDuration);
      const swing = Math.sin(p * Math.PI);
      const deg = Phaser.Math.RadToDeg(this.attackAimAngle);

      if (this.attackWeaponId === 'fist') {
        this.rig.setPosition(Math.cos(this.attackAimAngle) * 7 * swing, -4 + Math.sin(this.attackAimAngle) * 7 * swing);
        this.rightArm.setPosition(
          this.rightArm.x + Math.cos(this.attackAimAngle) * 11 * swing,
          this.rightArm.y + Math.sin(this.attackAimAngle) * 11 * swing
        );
      } else if (this.attackWeaponId === 'katana') {
        const sweep = Phaser.Math.Linear(-75, 75, p);
        this.weaponSprite.setPosition(
          Math.cos(this.attackAimAngle) * 10,
          Math.sin(this.attackAimAngle) * 10 - 2
        );
        this.weaponSprite.setAngle(deg + sweep);
        this.rig.setPosition(Math.cos(this.attackAimAngle) * 5 * swing, -4 + Math.sin(this.attackAimAngle) * 5 * swing);
      } else if (this.attackWeaponId === 'gun') {
        const recoil = Math.sin(p * Math.PI) * 5;
        this.weaponSprite.setPosition(
          Math.cos(this.attackAimAngle) * (8 - recoil),
          Math.sin(this.attackAimAngle) * (8 - recoil)
        );
        this.weaponSprite.setAngle(deg);
        this.rig.setPosition(-Math.cos(this.attackAimAngle) * recoil * 0.6, -4 - Math.sin(this.attackAimAngle) * recoil * 0.6);
      }
    } else if (this.hitFlashTimer > 0) {
      this.rig.setAngle(-10);
      this.rig.setScale(1.06, 0.94);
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

    this.isMoving = vx !== 0 || vy !== 0;

    if (this.isMoving) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      this.facingAngle = Math.atan2(vy, vx);
    }

    const nextX = this.x + vx * this.speed * dt;
    const nextY = this.y + vy * this.speed * dt;

    const pad = GAME_CONFIG.ARENA.PADDING + this.radius;
    const topPad = (GAME_CONFIG.ARENA.TOP_PADDING ?? GAME_CONFIG.ARENA.PADDING) + this.radius;
    this.x = Phaser.Math.Clamp(nextX, pad, bounds.width - pad);
    this.y = Phaser.Math.Clamp(nextY, topPad, bounds.height - pad);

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
    this.updateAnimations(dt);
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
