import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * Low-poly 3D Hero: 16-year-old boy with messy dark hair, green scarf,
 * brown leather vest over cream tunic, dark pants, brown boots, water vessels,
 * equipped weapon (Fist/Katana/Gun), stamina & hurt/attack/defeat animations.
 */
export class Hero3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.radius = WORLD_3D.HERO_RADIUS;
    this.speed = WORLD_3D.HERO_SPEED;

    this.maxHp = GAME_CONFIG.PLAYER.MAX_HP;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.attackCooldown = 0;

    this.maxStamina = 100;
    this.stamina = this.maxStamina;
    this.superCost = 75;

    this.buffs = { rage: 0, swift: 0 };
    this.healAuraTimer = 0;

    this.water = 0;
    this.waterUpgradeIndex = 0;
    this.weaponIndex = 0;
    this.ownedWeapons = new Set(['fist']);
    this.coins = 0;
    this.fireAura = 0;

    this.facingAngle = WORLD_3D.HERO_START.facing || Math.PI / 2;
    this.attackAimLockTimer = 0;
    this.walkCycle = 0;
    this.idleTime = 0;
    this.isMoving = false;
    this.actionAnim = null; // 'fill' | 'pour' | 'attack' | 'super' | 'defeat'
    this.actionTimer = 0;
    this.actionDuration = 0;
    this.isDefeated = false;

    this.buildMesh();
    this.updateVesselVisual();
    this.updateWeaponVisual();
    this.group.position.set(x, 0, z);
    scene.add(this.group);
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

  buildMesh() {
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    const matSkin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.75 });
    const matHair = new THREE.MeshStandardMaterial({ color: 0x35251e, roughness: 0.85 });
    const matScarf = new THREE.MeshStandardMaterial({ color: 0x4ca662, roughness: 0.7 });
    const matTunic = new THREE.MeshStandardMaterial({ color: 0xebe2cb, roughness: 0.8 });
    const matVest = new THREE.MeshStandardMaterial({ color: 0x7d4e2d, roughness: 0.85 });
    const matPants = new THREE.MeshStandardMaterial({ color: 0x3a4554, roughness: 0.85 });
    const matBoots = new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.85 });
    const matEye = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.4 });
    const matWood = new THREE.MeshStandardMaterial({ color: 0x8f5b34, roughness: 0.8 });
    const matWater = new THREE.MeshStandardMaterial({
      color: 0x4cc9f0,
      emissive: 0x165b78,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const matSteel = new THREE.MeshStandardMaterial({ color: 0xdcebf7, metalness: 0.55, roughness: 0.3 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xf4c95d, metalness: 0.4, roughness: 0.4 });

    this.tintMaterials = [matSkin, matScarf, matTunic, matVest];

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.group.add(shadow);

    // Legs & boots
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.2, 0.52, 0);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), matPants);
    legL.position.y = -0.14;
    legL.castShadow = true;
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.22, 0.34), matBoots);
    bootL.position.set(0, -0.38, 0.04);
    bootL.castShadow = true;
    this.leftLeg.add(legL, bootL);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.2, 0.52, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), matPants);
    legR.position.y = -0.14;
    legR.castShadow = true;
    const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.22, 0.34), matBoots);
    bootR.position.set(0, -0.38, 0.04);
    bootR.castShadow = true;
    this.rightLeg.add(legR, bootR);
    this.rig.add(this.leftLeg, this.rightLeg);

    // Torso & vest
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.68, 0.42), matTunic);
    torso.position.y = 0.88;
    torso.castShadow = true;
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.56, 0.46), matVest);
    vest.position.y = 0.92;
    vest.castShadow = true;
    this.rig.add(torso, vest);

    // Backpack Tank (15L)
    this.tankGroup = new THREE.Group();
    this.tankGroup.position.set(0, 0.96, -0.36);
    const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.54, 10), matWood);
    const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10), matGold);
    tankCap.position.y = 0.24;
    this.tankWaterGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10), matWater);
    this.tankGroup.add(tankBody, tankCap, this.tankWaterGlow);
    this.tankGroup.visible = false;
    this.rig.add(this.tankGroup);

    // Backpack Oak Barrel (10L) with iron hoops & water core
    this.barrelGroup = new THREE.Group();
    this.barrelGroup.position.set(0, 0.94, -0.38);
    const barrelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.26, 0.48, 10), matWood);
    const hoopMat = new THREE.MeshStandardMaterial({ color: 0x454e59, metalness: 0.5, roughness: 0.5 });
    const hoopTop = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.06, 10), hoopMat);
    hoopTop.position.y = 0.14;
    const hoopBot = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.06, 10), hoopMat);
    hoopBot.position.y = -0.14;
    this.barrelWater = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), matWater);
    this.barrelWater.position.y = 0.24;
    this.barrelGroup.add(barrelBody, hoopTop, hoopBot, this.barrelWater);
    this.barrelGroup.visible = false;
    this.rig.add(this.barrelGroup);

    // Green scarf collar + flowing tail
    const scarfCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.18, 12), matScarf);
    scarfCollar.position.y = 1.24;
    scarfCollar.castShadow = true;
    this.rig.add(scarfCollar);

    this.scarfTail = new THREE.Group();
    this.scarfTail.position.set(0.08, 1.2, -0.22);
    const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.58), matScarf);
    tailMesh.position.set(0, -0.04, -0.26);
    tailMesh.rotation.x = 0.22;
    tailMesh.castShadow = true;
    this.scarfTail.add(tailMesh);
    this.rig.add(this.scarfTail);

    // Head + messy dark hair + eyes
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.56;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.52), matSkin);
    head.castShadow = true;
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.58), matHair);
    hairTop.position.set(0, 0.24, -0.02);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.22), matHair);
    hairBack.position.set(0, 0.08, -0.22);
    for (const [sx, sy, sz, rz] of [
      [-0.14, 0.39, 0.04, 0.28],
      [0.06, 0.42, 0.0, -0.18],
      [0.2, 0.36, -0.06, -0.35],
    ]) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), matHair);
      tuft.position.set(sx, sy, sz);
      tuft.rotation.z = rz;
      this.headGroup.add(tuft);
    }
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.05), matEye);
    eyeL.position.set(-0.12, 0.02, 0.26);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.05), matEye);
    eyeR.position.set(0.12, 0.02, 0.26);
    this.headGroup.add(head, hairTop, hairBack, eyeL, eyeR);
    this.rig.add(this.headGroup);

    // Left Arm + Spoon/Bucket
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.46, 1.12, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.22), matTunic);
    armL.position.y = -0.22;
    armL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), matSkin);
    handL.position.y = -0.48;
    this.leftArm.add(armL, handL);

    this.spoonGroup = new THREE.Group();
    this.spoonGroup.position.set(0, -0.46, 0.18);
    const spHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), matWood);
    spHandle.rotation.x = Math.PI / 2.4;
    spHandle.position.z = 0.14;
    const spBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.09, 8), matWood);
    spBowl.position.set(0, -0.06, 0.36);
    this.spoonWater = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.05, 8), matWater);
    this.spoonWater.position.set(0, -0.02, 0.36);
    this.spoonGroup.add(spHandle, spBowl, this.spoonWater);

    this.bucketGroup = new THREE.Group();
    this.bucketGroup.position.set(0, -0.62, 0.12);
    const bkBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.34, 10), matWood);
    this.bucketWater = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 10), matWater);
    this.bucketWater.position.y = 0.13;
    this.bucketGroup.add(bkBody, this.bucketWater);
    this.bucketGroup.visible = false;

    this.glassGroup = new THREE.Group();
    this.glassGroup.position.set(0, -0.56, 0.14);
    const glBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.12, 0.28, 10),
      new THREE.MeshStandardMaterial({
        color: 0xbfefff,
        transparent: true,
        opacity: 0.55,
        roughness: 0.15,
      })
    );
    this.glassWater = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8), matWater);
    this.glassWater.position.y = -0.02;
    this.glassGroup.add(glBody, this.glassWater);
    this.glassGroup.visible = false;

    this.leftArm.add(this.spoonGroup, this.glassGroup, this.bucketGroup);

    // Right Arm + Katana / Gun
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.46, 1.12, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.22), matTunic);
    armR.position.y = -0.22;
    armR.castShadow = true;
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), matSkin);
    handR.position.y = -0.48;
    this.rightArm.add(armR, handR);

    this.katanaGroup = new THREE.Group();
    this.katanaGroup.position.set(0, -0.48, 0.12);
    const kGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 6), matScarf);
    kGrip.rotation.x = Math.PI / 2;
    const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), matGold);
    kGuard.position.z = 0.16;
    const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.05), matSteel);
    kBlade.position.z = 0.7;
    this.katanaGroup.add(kGrip, kGuard, kBlade);
    this.katanaGroup.visible = false;

    this.gunGroup = new THREE.Group();
    this.gunGroup.position.set(0, -0.44, 0.16);
    const gBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.56), matSteel);
    gBarrel.position.z = 0.24;
    const gTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.18, 0.12), matGold);
    gTip.position.z = 0.48;
    this.gunGroup.add(gBarrel, gTip);
    this.gunGroup.visible = false;

    this.spearGroup = new THREE.Group();
    this.spearGroup.position.set(0, -0.46, 0.1);
    const spShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), matWood);
    spShaft.rotation.x = Math.PI / 2;
    spShaft.position.z = 0.58;
    const spCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), matGold);
    spCollar.rotation.x = Math.PI / 2;
    spCollar.position.z = 1.44;
    const spTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.46, 4), matSteel);
    spTip.rotation.x = Math.PI / 2;
    spTip.position.z = 1.7;
    this.spearGroup.add(spShaft, spCollar, spTip);
    this.spearGroup.visible = false;

    this.staffGroup = new THREE.Group();
    this.staffGroup.position.set(0, -0.46, 0.1);
    const stRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 1.55, 6), matWood);
    stRod.rotation.x = Math.PI / 2;
    stRod.position.z = 0.52;
    const stCrown = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12), matGold);
    stCrown.position.z = 1.32;
    this.staffOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({
        color: 0xff6b35,
        emissive: 0xff4500,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    this.staffOrb.position.z = 1.34;
    this.staffGroup.add(stRod, stCrown, this.staffOrb);
    this.staffGroup.visible = false;

    this.rightArm.add(this.katanaGroup, this.gunGroup, this.spearGroup, this.staffGroup);
    this.rig.add(this.leftArm, this.rightArm);

    this.buildBuffAuras();
  }

  buildBuffAuras() {
    // Red fiery Rage aura ring + sparks
    this.rageAuraGroup = new THREE.Group();
    const rageRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: 0xff4757, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    rageRing.rotation.x = -Math.PI / 2;
    rageRing.position.y = 0.05;
    this.rageAuraGroup.add(rageRing);
    for (let i = 0; i < 4; i++) {
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0xff7b54 })
      );
      spark.userData = { baseAngle: (Math.PI * 2 * i) / 4 };
      this.rageAuraGroup.add(spark);
    }
    this.rageAuraGroup.visible = false;
    this.group.add(this.rageAuraGroup);

    // Blue swirling Swift Wind aura
    this.swiftAuraGroup = new THREE.Group();
    const swiftRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.02, 24),
      new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    swiftRing.rotation.x = -Math.PI / 2;
    swiftRing.position.y = 0.06;
    this.swiftAuraGroup.add(swiftRing);
    for (let i = 0; i < 3; i++) {
      const breeze = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.06, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x90e0ef, transparent: true, opacity: 0.85 })
      );
      breeze.userData = { baseAngle: (Math.PI * 2 * i) / 3 };
      this.swiftAuraGroup.add(breeze);
    }
    this.swiftAuraGroup.visible = false;
    this.group.add(this.swiftAuraGroup);

    // Green Heart Fruit heal burst ring
    this.healAuraMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.05, 24),
      new THREE.MeshBasicMaterial({ color: 0x52d17c, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    this.healAuraMesh.rotation.x = -Math.PI / 2;
    this.healAuraMesh.position.y = 0.07;
    this.healAuraMesh.visible = false;
    this.group.add(this.healAuraMesh);
  }

  getDamageMultiplier() {
    return this.buffs.rage > 0 ? GAME_CONFIG.BUFFS.RAGE_ORB.damageMult : 1;
  }

  getSpeedMultiplier() {
    const containerWeight = this.waterUpgrade.speedMult ?? 1.0;
    const swiftBoost =
      this.buffs.swift > 0
        ? GAME_CONFIG.BUFFS.SWIFT_WIND.speedMult *
          (this.water > 0 ? GAME_CONFIG.BUFFS.SWIFT_WIND.waterCarryMult || 1.15 : 1)
        : 1;
    return containerWeight * swiftBoost;
  }

  applyBuff(buffType) {
    let result = null;
    if (buffType === 'heart') {
      const amount = Math.round(this.maxHp * GAME_CONFIG.BUFFS.HEART_FRUIT.healFraction);
      const healed = Math.min(amount, this.maxHp - this.hp);
      this.hp = Math.min(this.maxHp, this.hp + amount);
      this.healAuraTimer = 1.0;
      result = { id: 'heart', healed };
    } else if (buffType === 'rage') {
      this.buffs.rage = GAME_CONFIG.BUFFS.RAGE_ORB.durationMs / 1000;
      result = { id: 'rage', duration: this.buffs.rage };
    } else if (buffType === 'swift') {
      this.buffs.swift = GAME_CONFIG.BUFFS.SWIFT_WIND.durationMs / 1000;
      result = { id: 'swift', duration: this.buffs.swift };
    }
    this.updateBuffAuras();
    return result;
  }

  clearBuffs() {
    this.buffs.rage = 0;
    this.buffs.swift = 0;
    this.healAuraTimer = 0;
    if (this.rageAuraGroup) this.rageAuraGroup.visible = false;
    if (this.swiftAuraGroup) this.swiftAuraGroup.visible = false;
    if (this.healAuraMesh) this.healAuraMesh.visible = false;
  }

  faceDirectionImmediate(angle) {
    this.facingAngle = angle;
    this.attackAimLockTimer = 0.28;
    if (this.rig) {
      this.rig.rotation.y = this.facingAngle;
    }
  }

  update(dt, moveVec, colliders) {
    if (this.isDefeated) return [];
    this.idleTime += dt;

    const expired = [];
    if (this.buffs.rage > 0) {
      this.buffs.rage = Math.max(0, this.buffs.rage - dt);
      if (this.buffs.rage === 0) expired.push('rage');
    }
    if (this.buffs.swift > 0) {
      this.buffs.swift = Math.max(0, this.buffs.swift - dt);
      if (this.buffs.swift === 0) expired.push('swift');
    }
    if (this.healAuraTimer > 0) {
      this.healAuraTimer = Math.max(0, this.healAuraTimer - dt);
    }

    const mx = moveVec?.x || 0;
    const mz = moveVec?.z || 0;
    this.isMoving = mx !== 0 || mz !== 0;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackAimLockTimer > 0) {
      this.attackAimLockTimer = Math.max(0, this.attackAimLockTimer - dt);
    }

    // Passive stamina regen
    this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);

    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      if (this.actionTimer === 0) this.actionAnim = null;
    }

    const speedMult = this.getSpeedMultiplier();
    if (this.isMoving) {
      this.x += mx * this.speed * speedMult * dt;
      this.z += mz * this.speed * speedMult * dt;
      if (this.attackAimLockTimer <= 0) {
        this.turnTowardAngle(Math.atan2(mx, mz), WORLD_3D.HERO_TURN_SPEED * dt);
      }
      this.walkCycle += dt * 12 * speedMult;
    } else {
      this.walkCycle = 0;
    }

    this.resolveCollisions(colliders);
    this.group.position.set(this.x, 0, this.z);
    this.rig.rotation.y = this.facingAngle;
    this.animateRig();
    this.updateBuffAuras();
    return expired;
  }

  updateBuffAuras() {
    if (this.rageAuraGroup) {
      this.rageAuraGroup.visible = this.buffs.rage > 0;
      if (this.rageAuraGroup.visible) {
        for (const ch of this.rageAuraGroup.children) {
          if (ch.userData.baseAngle !== undefined) {
            const a = ch.userData.baseAngle + this.idleTime * 4.2;
            ch.position.set(Math.cos(a) * 0.85, 0.8 + Math.sin(a * 2) * 0.25, Math.sin(a) * 0.85);
            ch.rotation.y = a;
          }
        }
      }
    }

    if (this.swiftAuraGroup) {
      this.swiftAuraGroup.visible = this.buffs.swift > 0;
      if (this.swiftAuraGroup.visible) {
        for (const ch of this.swiftAuraGroup.children) {
          if (ch.userData.baseAngle !== undefined) {
            const a = ch.userData.baseAngle - this.idleTime * 5.6;
            ch.position.set(Math.cos(a) * 0.92, 0.55 + Math.cos(a * 2) * 0.18, Math.sin(a) * 0.92);
            ch.rotation.y = -a;
          }
        }
      }
    }

    if (this.healAuraMesh) {
      this.healAuraMesh.visible = this.healAuraTimer > 0;
      if (this.healAuraMesh.visible) {
        const p = 1 - this.healAuraTimer;
        this.healAuraMesh.scale.setScalar(1 + p * 0.65);
        this.healAuraMesh.material.opacity = (1 - p) * 0.85;
      }
    }
  }

  turnTowardAngle(targetAngle, lerpAmt = 1) {
    let diff = targetAngle - this.facingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.facingAngle += diff * Math.min(1, lerpAmt);
  }

  resolveCollisions(colliders) {
    const maxR = WORLD_3D.ISLAND_SAFE_RADIUS - this.radius;
    const distCenter = Math.hypot(this.x, this.z);
    if (distCenter > maxR && distCenter > 0.0001) {
      const s = maxR / distCenter;
      this.x *= s;
      this.z *= s;
    }

    if (colliders.lake) {
      const l = colliders.lake;
      const dx = this.x - l.x;
      const dz = this.z - l.z;
      const rx = l.rx + this.radius * 0.45;
      const rz = l.rz + this.radius * 0.45;
      const norm = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
      if (norm < 1 && norm > 0.0001) {
        const scale = 1 / Math.sqrt(norm);
        this.x = l.x + dx * scale;
        this.z = l.z + dz * scale;
      }
    }

    if (colliders.circles) {
      for (const c of colliders.circles) {
        const dx = this.x - c.x;
        const dz = this.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minDist = c.radius + this.radius;
        if (dist < minDist) {
          if (dist > 0.0001) {
            this.x = c.x + (dx / dist) * minDist;
            this.z = c.z + (dz / dist) * minDist;
          } else {
            this.z = c.z + minDist;
          }
        }
      }
    }
  }

  animateRig() {
    const stride = this.isMoving ? Math.sin(this.walkCycle) : 0;
    const bob = this.isMoving
      ? Math.abs(Math.cos(this.walkCycle)) * 0.09
      : Math.sin(this.idleTime * 2.8) * 0.03;

    this.rig.position.y = bob;
    this.leftLeg.rotation.x = stride * 0.65;
    this.rightLeg.rotation.x = -stride * 0.65;
    this.leftArm.rotation.x = -stride * 0.5;
    this.rightArm.rotation.x = stride * 0.5;
    this.rightArm.rotation.y = 0;
    this.rightArm.position.z = 0;

    const scarfWave = Math.sin(this.idleTime * 5.2 + this.walkCycle) * (this.isMoving ? 0.25 : 0.08);
    this.scarfTail.rotation.x = (this.isMoving ? 0.45 : 0.12) + scarfWave * 0.4;
    this.scarfTail.rotation.y = scarfWave;

    this.rig.rotation.x = 0;
    this.rig.rotation.z = 0;
    this.rig.scale.setScalar(1);

    // Hit flash tint
    const flash = this.hitFlashTimer > 0;
    for (const m of this.tintMaterials) {
      m.emissive.setHex(flash ? 0xff4444 : 0x000000);
      m.emissiveIntensity = flash ? 0.75 : 0;
    }

    if (this.actionAnim === 'fill') {
      const p = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const dip = Math.sin(p * Math.PI);
      this.rig.position.y = bob - dip * 0.22;
      this.rig.rotation.x = dip * 0.28;
      this.leftArm.rotation.x = -0.75 * dip;
    } else if (this.actionAnim === 'pour') {
      const p = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const lean = Math.sin(p * Math.PI);
      this.rig.rotation.x = lean * 0.26;
      this.leftArm.rotation.x = -1.1 * lean;
    } else if (this.actionAnim === 'attack') {
      const p = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const swing = Math.sin(p * Math.PI);
      if (this.weapon.id === 'katana') {
        this.rightArm.rotation.x = -1.25;
        this.rightArm.rotation.y = THREE.MathUtils.lerp(-1.25, 1.25, p);
      } else if (this.weapon.id === 'spear') {
        this.rightArm.rotation.x = -1.52;
        this.rightArm.position.z = swing * 0.48;
      } else if (this.weapon.id === 'gun') {
        this.rightArm.rotation.x = -1.48 + swing * 0.26;
      } else if (this.weapon.id === 'staff') {
        this.rightArm.rotation.x = -2.0 * swing;
        this.rig.position.y = bob + swing * 0.1;
      } else {
        this.rightArm.rotation.x = -1.35 * swing;
      }
    } else if (this.actionAnim === 'super') {
      const p = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const lift = Math.sin(p * Math.PI);
      this.rig.position.y = bob + lift * 0.55;
      this.leftArm.rotation.x = -1.6 * lift;
      this.rightArm.rotation.x = -1.6 * lift;
    } else if (flash) {
      this.rig.rotation.x = -0.22;
    }
  }

  playFillAnimation() {
    this.actionAnim = 'fill';
    this.actionDuration = 0.28;
    this.actionTimer = 0.28;
  }

  playPourAnimation() {
    this.actionAnim = 'pour';
    this.actionDuration = 0.3;
    this.actionTimer = 0.3;
  }

  playAttackAnimation() {
    this.actionAnim = 'attack';
    this.actionDuration = 0.2;
    this.actionTimer = 0.2;
  }

  playSuperAnimation() {
    this.actionAnim = 'super';
    this.actionDuration = 0.36;
    this.actionTimer = 0.36;
  }

  playDefeatAnimation() {
    this.isDefeated = true;
    this.rig.rotation.z = Math.PI / 2;
    this.rig.position.y = 0.28;
  }

  updateVesselVisual() {
    const id = this.waterUpgrade.id;
    this.spoonGroup.visible = id === 'spoon';
    this.glassGroup.visible = id === 'glass';
    this.bucketGroup.visible = id === 'bucket';
    this.barrelGroup.visible = id === 'barrel';
    this.tankGroup.visible = id === 'tank';
    const hasWater = this.water > 0;
    this.spoonWater.visible = hasWater;
    this.glassWater.visible = hasWater;
    this.bucketWater.visible = hasWater;
    this.barrelWater.visible = hasWater;
    this.tankWaterGlow.visible = hasWater;
  }

  updateWeaponVisual() {
    const id = this.weapon.id;
    this.katanaGroup.visible = id === 'katana';
    this.spearGroup.visible = id === 'spear';
    this.gunGroup.visible = id === 'gun';
    this.staffGroup.visible = id === 'staff';
  }

  equipOwnedWeapon(index) {
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    if (!item || !this.ownedWeapons.has(item.id)) return false;
    if (this.weaponIndex === index) return true;
    this.weaponIndex = index;
    this.updateWeaponVisual();
    return true;
  }

  collectWater() {
    const missing = this.waterCapacity - this.water;
    if (missing <= 0) return 0;
    this.water = this.waterCapacity;
    this.updateVesselVisual();
    return missing;
  }

  spendWater(amount) {
    const poured = Math.min(this.water, amount);
    this.water -= poured;
    this.updateVesselVisual();
    return poured;
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = GAME_CONFIG.PLAYER.INVULN_MS / 1000;
    this.hitFlashTimer = 0.16;
    return true;
  }

  buyWaterUpgrade(index) {
    const item = GAME_CONFIG.WATER_UPGRADES[index];
    if (!item || index <= this.waterUpgradeIndex) return false;
    if (this.coins < item.costCoins) return false;
    this.coins -= item.costCoins;
    this.waterUpgradeIndex = index;
    this.updateVesselVisual();
    return true;
  }

  buyOrEquipWeapon(index) {
    const item = GAME_CONFIG.WEAPON_UPGRADES[index];
    if (!item) return false;
    if (this.ownedWeapons.has(item.id)) {
      if (this.weaponIndex === index) return false;
      this.weaponIndex = index;
      this.updateWeaponVisual();
      return true;
    }
    if (this.fireAura < item.costAura) return false;
    this.fireAura -= item.costAura;
    this.ownedWeapons.add(item.id);
    this.weaponIndex = index;
    this.updateWeaponVisual();
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
