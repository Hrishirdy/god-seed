import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';
import { resolveEntityCollisions } from '../world/CollisionHelper.js';
import { PathFollower, resolveMonsterTarget } from '../systems/PathFollower.js';

/**
 * Lake Guardian Boss: huge moss-covered stone beast with glowing red eyes,
 * stage aura, attack wind-up glow, stun support, and Fire Aura + Coin drops.
 */
export class Boss3D {
  constructor(scene, x, z, stageNumber, difficultyKey = GAME_CONFIG.DEFAULT_DIFFICULTY) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.isBoss = true;
    this.stageNumber = stageNumber;

    const cfg = GAME_CONFIG.BOSSES[stageNumber] || GAME_CONFIG.BOSSES[1];
    const diff = GAME_CONFIG.DIFFICULTIES[difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;
    this.name = `Lake Guardian • ${cfg.name}`;
    this.radius = cfg.radius * WORLD_3D.SCALE;
    this.maxHp = Math.max(1, Math.round(cfg.hp * diff.monsterHpMult));
    this.hp = this.maxHp;
    this.baseSpeed = cfg.speed * WORLD_3D.SCALE * diff.monsterSpeedMult;
    this.damage = Math.max(1, Math.round(cfg.damage * diff.monsterDmgMult));
    this.auraDrop = cfg.auraDrop;
    this.coinDrop = cfg.coinDrop;
    this.color = 0x4f9946;

    this.attackCooldown = (GAME_CONFIG.BOSS_COMBAT?.ATTACK_COOLDOWN_MS || 1450) / 1000;
    this.windupDuration = (GAME_CONFIG.BOSS_COMBAT?.ATTACK_WINDUP_MS || 500) / 1000;
    this.attackTimer = 0.6;
    this.windupTimer = 0;
    this.windupTarget = null;
    this.hitFlashTimer = 0;
    this.stunTimer = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.slowFactor = 1;
    this.trapSlowFactor = 1;
    this.trapSlowTimer = 0;
    this.lureTimer = 0;
    this.lureTarget = null;
    this.burnTimer = 0;
    this.burnDps = 0;
    this.burnTickTimer = 0;
    this.alive = true;

    this.animTime = 0;
    this.spawnTimer = 0.45;
    this.attackAnimTimer = 0;
    this.facingAngle = 0;
    this.pathFollower = new PathFollower();

    this.buildMesh();
    this.group.position.set(x, 0, z);
    scene.add(this.group);
  }

  buildMesh() {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.procBody = new THREE.Group();
    this.body.add(this.procBody);
    this.group.add(this.body);
    this.gltfModel = null;

    const scale = 1.0 + (this.stageNumber - 1) * 0.14;
    this.baseScale = scale;

    // Shadow
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius * 1.15, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    this.group.add(sh);

    // Boss fiery aura ring
    this.auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 1.1, this.radius * 1.3, 28),
      this.auraRingMat
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.045;
    this.group.add(this.auraRing);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5349, roughness: 0.9, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x479642, roughness: 0.78, flatShading: true });
    this.tintMaterials = [stoneMat, mossMat];

    // Heavy stone legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.5), stoneMat);
      leg.position.set(s * 0.44, 0.28, 0);
      leg.castShadow = true;
      this.body.add(leg);
    }

    // Hulking stone torso
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), stoneMat);
    torso.position.y = 1.25;
    torso.scale.set(1.12, 1.05, 0.95);
    torso.castShadow = true;
    this.body.add(torso);

    // Thick moss cap + twigs
    const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mossMat);
    mossCap.position.y = 1.88;
    mossCap.scale.set(1.2, 0.55, 1.08);
    mossCap.castShadow = true;
    this.body.add(mossCap);

    for (const [rx, rz, ang] of [[-0.45, -0.1, 0.3], [0.45, 0.1, -0.35]]) {
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 5), mossMat);
      twig.position.set(rx, 2.35, rz);
      twig.rotation.z = ang;
      this.body.add(twig);
    }

    // Boulder arms
    this.leftArm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), stoneMat);
    this.leftArm.position.set(-1.18, 1.15, 0.15);
    this.leftArm.castShadow = true;
    this.rightArm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), stoneMat);
    this.rightArm.position.set(1.18, 1.15, 0.15);
    this.rightArm.castShadow = true;
    this.body.add(this.leftArm, this.rightArm);

    // Glowing red eyes
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), redMat);
      eye.position.set(s * 0.32, 1.45, 0.88);
      this.body.add(eye);
    }

    for (const child of [...this.body.children]) {
      if (child !== this.procBody) this.procBody.add(child);
    }

    // Load CC0 Quaternius Frog swamp-beast model as moss-covered Lake Guardian
    loadNormalizedModel('/models/Frog.glb', { targetHeight: 2.35, tintColor: 0x3b7a38 }).then((m) => {
      if (!m || !this.alive) return;
      this.procBody.visible = false;
      this.gltfModel = m;
      this.body.add(m.wrapper);
      for (const s of [-1, 1]) {
        const gEye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), redMat);
        gEye.position.set(s * 0.34, 1.85, 0.85);
        this.body.add(gEye);
      }
      m.play(['Frog_Jump', 'Frog_Idle']);
    });

    this.body.scale.setScalar(scale * 0.25);
  }

  takeDamage(amount, knockX = 0, knockZ = 0, stunSec = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.11;
    this.knockVx = knockX * 0.3;
    this.knockVz = knockZ * 0.3;
    if (stunSec > 0) {
      this.stunTimer = Math.max(this.stunTimer, stunSec);
      this.windupTimer = 0; // Super Power interrupts boss wind-up!
    }

    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  applyBurn(dps, durationSec) {
    if (!this.alive) return;
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTimer = Math.max(this.burnTimer, durationSec);
    if (this.burnTickTimer <= 0) this.burnTickTimer = 0.6;
  }

  applyTrapSlow(factor, durationSec) {
    if (!this.alive) return;
    this.trapSlowFactor = Math.min(this.trapSlowFactor, factor);
    this.trapSlowTimer = Math.max(this.trapSlowTimer, durationSec);
  }

  applyLure(targetObj, durationSec) {
    if (!this.alive || !targetObj) return;
    this.lureTarget = targetObj;
    this.lureTimer = Math.max(this.lureTimer, durationSec);
    this.pathFollower.forceRepath();
  }

  getEffectiveSlow() {
    const trapMul = this.trapSlowTimer > 0 ? this.trapSlowFactor : 1;
    return Math.min(this.slowFactor, trapMul);
  }

  update(dt, hero, tree, collidersOrLake, _cameraPos, onHitHero, onHitTree, onBurnTick, pathfinder = null, extras = {}) {
    if (!this.alive) return;
    this.animTime += dt;

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer -= dt;
      if (this.burnTickTimer <= 0 && this.burnTimer > 0) {
        this.burnTickTimer = 0.6;
        const dmg = Math.max(1, Math.round(this.burnDps * 0.6));
        const died = this.takeDamage(dmg, 0, 0);
        onBurnTick?.(this, dmg, died);
        if (!this.alive) return;
      }
    }

    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.trapSlowTimer > 0) {
      this.trapSlowTimer = Math.max(0, this.trapSlowTimer - dt);
      if (this.trapSlowTimer === 0) this.trapSlowFactor = 1;
    }
    if (this.lureTimer > 0) {
      this.lureTimer = Math.max(0, this.lureTimer - dt);
      if (this.lureTimer === 0) this.lureTarget = null;
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const flashOn = this.hitFlashTimer > 0;
      for (const m of this.tintMaterials) {
        m.emissive.setHex(flashOn ? 0xffffff : 0x000000);
        m.emissiveIntensity = flashOn ? 0.7 : 0;
      }
      if (this.gltfModel) {
        this.gltfModel.setHitFlash(flashOn, 0xffffff);
      }
    }

    const distHero = Math.hypot(hero.x - this.x, hero.z - this.z);
    const distTree = Math.hypot(tree.x - this.x, tree.z - this.z);
    const preferHero = distHero <= distTree + 1.8;
    const resolved = resolveMonsterTarget(this, hero, tree, preferHero, this.pathFollower, extras);
    const target = resolved.target;
    const targetKind = resolved.kind;
    const targetRad = resolved.targetRad;
    const dist = resolved.dist;
    const effectiveSlow = this.getEffectiveSlow();

    const dx = target.x - this.x;
    const dz = target.z - this.z;
    if (dist > 0.01) {
      this.facingAngle = Math.atan2(dx, dz);
    }

    // 0.5s Wind-up telegraph before slam (dodgeable by stepping back)
    if (this.windupTimer > 0 && this.stunTimer <= 0) {
      this.windupTimer = Math.max(0, this.windupTimer - dt);
      this.auraRingMat.color.setHex(0xffd166);
      this.auraRingMat.opacity = 0.95;
      if (this.windupTimer === 0) {
        const onTree = this.windupTarget === 'tree';
        this.attackTimer =
          this.attackCooldown * (onTree ? GAME_CONFIG.BOSS_COMBAT.TREE_ATTACK_COOLDOWN_MULT : 1);
        this.attackAnimTimer = 0.24;
        if (this.windupTarget === 'obstacle' && this.windupObstacle?.alive) {
          const obDist = Math.hypot(this.windupObstacle.x - this.x, this.windupObstacle.z - this.z);
          const obRad = this.windupObstacle.blockRadius || this.windupObstacle.radius || 1.1;
          if (obDist <= obRad + this.radius + 0.8) {
            const mult = this.windupObstacle.cfg?.monsterDamageMult || 1.3;
            extras.onHitObstacle?.(this.windupObstacle, Math.max(1, Math.round(this.damage * mult)));
          }
        } else if (dist <= targetRad + this.radius + 0.72) {
          if (this.windupTarget === 'hero') {
            onHitHero(this.damage, this.x, this.z);
          } else if (this.windupTarget === 'tree') {
            const treeDmg = Math.max(
              1,
              Math.round(this.damage * GAME_CONFIG.BOSS_COMBAT.TREE_DAMAGE_MULT)
            );
            onHitTree(treeDmg);
          }
        }
        this.windupObstacle = null;
      }
    } else {
      this.auraRingMat.color.setHex(effectiveSlow < 1 ? 0x8be072 : 0xff6b35);
      this.auraRingMat.opacity = 0.65;
    }

    let vx = 0;
    let vz = 0;
    if (this.stunTimer <= 0 && this.spawnTimer <= 0 && this.windupTimer <= 0) {
      const stopDist = targetRad + this.radius + 0.35;
      if (dist > stopDist) {
        const steer = this.pathFollower.step(this, target.x, target.z, dist, stopDist, pathfinder, dt);
        const spd = this.baseSpeed * effectiveSlow;
        vx = steer.dirX * spd;
        vz = steer.dirZ * spd;
        if (Math.hypot(vx, vz) > 0.01) {
          this.facingAngle = Math.atan2(vx, vz);
        }
      } else {
        this.pathFollower.resetStuck(this.x, this.z);
        if (this.attackTimer <= 0) {
          this.windupTimer = this.windupDuration;
          this.windupTarget = targetKind;
          this.windupObstacle = targetKind === 'obstacle' ? target : null;
        }
      }
    } else {
      this.pathFollower.resetStuck(this.x, this.z);
    }

    this.x += (vx + this.knockVx) * dt;
    this.z += (vz + this.knockVz) * dt;
    this.knockVx *= Math.pow(0.001, dt);
    this.knockVz *= Math.pow(0.001, dt);

    const colliders = collidersOrLake?.circles || collidersOrLake?.lakes
      ? collidersOrLake
      : collidersOrLake
        ? { lake: collidersOrLake }
        : null;
    resolveEntityCollisions(this, colliders);

    this.group.position.set(this.x, 0, this.z);
    this.body.rotation.y = this.facingAngle;

    if (this.gltfModel) {
      this.gltfModel.update(dt);
      if (this.attackAnimTimer > 0 || this.windupTimer > 0) {
        this.gltfModel.play(['Frog_Attack'], { once: true, timeScale: 1.4 });
      } else if (this.stunTimer > 0) {
        this.gltfModel.play(['Frog_Idle']);
      } else {
        this.gltfModel.play(['Frog_Jump', 'Frog_Idle'], { timeScale: Math.max(0.45, this.slowFactor) });
      }
    }

    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - dt);
      const p = 1 - this.spawnTimer / 0.45;
      this.body.scale.setScalar(this.baseScale * (0.25 + p * 0.75));
    } else if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
      const slam = Math.sin((1 - this.attackAnimTimer / 0.24) * Math.PI);
      this.body.rotation.x = slam * 0.32;
      this.body.scale.setScalar(this.baseScale * (1 + slam * 0.1));
    } else if (this.stunTimer > 0) {
      this.body.rotation.z = Math.sin(this.animTime * 20) * 0.14;
    } else {
      const stomp = Math.abs(Math.sin(this.animTime * 4));
      this.body.position.y = stomp * 0.14;
      this.body.rotation.z = Math.sin(this.animTime * 4) * 0.05;
      this.body.rotation.x = 0;
      this.body.scale.setScalar(this.baseScale);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
