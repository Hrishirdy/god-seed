import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';
import { resolveEntityCollisions } from '../world/CollisionHelper.js';
import { PathFollower, resolveMonsterTarget } from '../systems/PathFollower.js';

/**
 * 3D low-poly Mudling (imp) and Fang (brute) monsters with spawn, move,
 * attack lunge, hit flash, stun, and root-slow visuals.
 */
export class Monster3D {
  constructor(scene, x, z, typeKey, stageNumber, difficultyKey = GAME_CONFIG.DEFAULT_DIFFICULTY) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.typeKey = typeKey;

    const base = GAME_CONFIG.MONSTERS.TYPES[typeKey];
    const mult =
      GAME_CONFIG.MONSTERS.STAGE_MULTIPLIERS[stageNumber] ||
      GAME_CONFIG.MONSTERS.STAGE_MULTIPLIERS[1];
    const diff = GAME_CONFIG.DIFFICULTIES[difficultyKey] || GAME_CONFIG.DIFFICULTIES.normal;

    this.name = base.name;
    this.radius = base.radius * WORLD_3D.SCALE;
    this.maxHp = Math.max(1, Math.round(base.hp * mult.hp * diff.monsterHpMult));
    this.hp = this.maxHp;
    this.baseSpeed = base.speed * WORLD_3D.SCALE * mult.speed * diff.monsterSpeedMult;
    this.damage = Math.max(1, Math.round(base.damage * mult.damage * diff.monsterDmgMult));
    this.attackCooldown = base.attackCooldownMs / 1000;
    this.windupDuration = (GAME_CONFIG.MONSTERS.ATTACK_WINDUP_MS || 500) / 1000;
    this.coinDrop = base.coinDrop;
    this.color = typeKey === 'brute' ? 0x4e4066 : 0x6b4528;

    this.primaryTarget = Math.random() < 0.5 ? 'tree' : 'player';
    this.attackTimer = 0;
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

    this.animTime = Math.random() * 6;
    this.spawnTimer = 0.32;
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

    // Soft shadow
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius * 1.05, 14),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.025;
    this.group.add(sh);

    // Slow indicator ring
    this.slowRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 1.1, this.radius * 1.28, 20),
      new THREE.MeshBasicMaterial({ color: 0x8be072, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.slowRing.rotation.x = -Math.PI / 2;
    this.slowRing.position.y = 0.04;
    this.slowRing.visible = false;
    this.group.add(this.slowRing);

    // 0.5s attack wind-up telegraph ring
    this.windupRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 0.95, this.radius * 1.45, 22),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    this.windupRing.rotation.x = -Math.PI / 2;
    this.windupRing.position.y = 0.05;
    this.windupRing.visible = false;
    this.group.add(this.windupRing);

    // Fire Staff Burn DoT ring
    this.burnRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 0.85, this.radius * 1.18, 18),
      new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.burnRing.rotation.x = -Math.PI / 2;
    this.burnRing.position.y = 0.045;
    this.burnRing.visible = false;
    this.group.add(this.burnRing);

    this.tintMaterials = [];

    if (this.typeKey === 'brute') {
      // Fang: thin shadow creature with oversized white teeth
      const cloakMat = new THREE.MeshStandardMaterial({ color: 0x322745, roughness: 0.85, flatShading: true });
      this.tintMaterials.push(cloakMat);

      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.55, 7), cloakMat);
      cloak.position.y = 0.88;
      cloak.castShadow = true;
      this.body.add(cloak);

      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), cloakMat);
      head.position.set(0, 1.48, 0.06);
      head.castShadow = true;
      this.body.add(head);

      // Ears
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 4), cloakMat);
        ear.position.set(s * 0.28, 1.82, 0);
        ear.rotation.z = -s * 0.35;
        this.body.add(ear);
      }

      // Glowing yellow eyes
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), eyeMat);
        eye.position.set(s * 0.14, 1.52, 0.36);
        this.body.add(eye);
      }

      // Oversized white teeth
      const toothMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.4 });
      for (let i = -2; i <= 2; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 4), toothMat);
        tooth.position.set(i * 0.1, 1.24, 0.41);
        tooth.rotation.x = Math.PI;
        this.body.add(tooth);
      }
    } else {
      // Mudling: cute dripping mud blob with glowing yellow eyes
      const mudMat = new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.55, flatShading: true });
      this.tintMaterials.push(mudMat);

      const basePuddle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.12, 10), mudMat);
      basePuddle.position.y = 0.06;
      basePuddle.receiveShadow = true;
      this.body.add(basePuddle);

      const blobGeo = new THREE.SphereGeometry(0.52, 10, 8);
      blobGeo.scale(1.0, 1.12, 1.0);
      const blob = new THREE.Mesh(blobGeo, mudMat);
      blob.position.y = 0.5;
      blob.castShadow = true;
      this.body.add(blob);

      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe94d });
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), eyeMat);
        eye.position.set(s * 0.18, 0.58, 0.44);
        this.body.add(eye);
      }
    }

    // Move procedural children into procBody so CC0 GLTF model swaps cleanly when loaded
    for (const child of [...this.body.children]) {
      if (child !== this.procBody) this.procBody.add(child);
    }

    const glbPath = this.typeKey === 'brute' ? '/models/Spider.glb' : '/models/Enemy.glb';
    const glbHeight = this.typeKey === 'brute' ? 1.25 : 1.12;
    const glbTint = this.typeKey === 'brute' ? 0x3b2c52 : 0x7a4b2a;
    loadNormalizedModel(glbPath, { targetHeight: glbHeight, tintColor: glbTint }).then((m) => {
      if (!m || !this.alive) return;
      this.procBody.visible = false;
      this.gltfModel = m;
      this.body.add(m.wrapper);
      m.play(['Walk', 'Spider_Walk']);
    });

    // Floating 3D HP bar (visible only when damaged)
    this.hpGroup = new THREE.Group();
    this.hpGroup.position.y = this.typeKey === 'brute' ? 2.18 : 1.35;
    this.hpGroup.visible = false;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.DoubleSide })
    );
    this.hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xff595e, side: THREE.DoubleSide })
    );
    this.hpFill.position.z = 0.01;
    this.hpGroup.add(bg, this.hpFill);
    this.group.add(this.hpGroup);

    this.body.scale.setScalar(0.2);
  }

  takeDamage(amount, knockX = 0, knockZ = 0, stunSec = 0) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.12;
    this.knockVx = knockX;
    this.knockVz = knockZ;
    this.primaryTarget = 'player';
    if (stunSec > 0) {
      this.stunTimer = Math.max(this.stunTimer, stunSec);
      this.windupTimer = 0;
    }

    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpGroup.visible = this.hp < this.maxHp && this.hp > 0;
    this.hpFill.scale.x = Math.max(0.01, ratio);
    this.hpFill.position.x = -(1 - ratio) * 0.51;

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

  update(dt, hero, tree, collidersOrLake, cameraPos, onHitHero, onHitTree, onBurnTick, pathfinder = null, extras = {}) {
    if (!this.alive) return;
    this.animTime += dt;

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnRing.visible = this.burnTimer > 0;
      this.burnRing.rotation.z += dt * 4.5;
      this.burnTickTimer -= dt;
      if (this.burnTickTimer <= 0 && this.burnTimer > 0) {
        this.burnTickTimer = 0.6;
        const dmg = Math.max(1, Math.round(this.burnDps * 0.6));
        const died = this.takeDamage(dmg, 0, 0);
        onBurnTick?.(this, dmg, died);
        if (!this.alive) return;
      }
    } else {
      this.burnRing.visible = false;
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
        m.emissiveIntensity = flashOn ? 0.75 : 0;
      }
      if (this.gltfModel) {
        this.gltfModel.setHitFlash(flashOn, 0xffffff);
      }
    }

    const effectiveSlow = this.getEffectiveSlow();
    this.slowRing.visible = effectiveSlow < 1;

    // Billboard HP bar toward camera
    if (this.hpGroup.visible && cameraPos) {
      this.hpGroup.lookAt(cameraPos);
    }

    // Target selection (Lure -> Bait Scarecrow -> Hero / Tree / Blocking Barricade)
    const distHero = Math.hypot(hero.x - this.x, hero.z - this.z);
    const preferHero = this.primaryTarget === 'player' || distHero < 3.4;
    const resolved = resolveMonsterTarget(this, hero, tree, preferHero, this.pathFollower, extras);
    const target = resolved.target;
    const targetKind = resolved.kind;
    const targetRad = resolved.targetRad;
    const dist = resolved.dist;

    const dx = target.x - this.x;
    const dz = target.z - this.z;
    if (dist > 0.01) {
      this.facingAngle = Math.atan2(dx, dz);
    }

    let vx = 0;
    let vz = 0;

    // 0.5s Attack Wind-up Telegraph (dodgeable by moving out of reach)
    if (this.windupTimer > 0 && this.stunTimer <= 0) {
      this.windupTimer = Math.max(0, this.windupTimer - dt);
      const p = 1 - this.windupTimer / Math.max(0.05, this.windupDuration);
      this.windupRing.visible = true;
      this.windupRing.scale.setScalar(0.85 + p * 0.35);
      this.windupRing.material.color.setHex(p > 0.65 ? 0xff4757 : 0xffd166);
      if (this.windupTimer === 0) {
        this.windupRing.visible = false;
        const onTree = this.windupTarget === 'tree';
        this.attackTimer =
          this.attackCooldown * (onTree ? GAME_CONFIG.MONSTERS.TREE_ATTACK_COOLDOWN_MULT : 1);
        this.attackAnimTimer = 0.18;
        if (this.windupTarget === 'obstacle' && this.windupObstacle?.alive) {
          const obDist = Math.hypot(this.windupObstacle.x - this.x, this.windupObstacle.z - this.z);
          const obRad = this.windupObstacle.blockRadius || this.windupObstacle.radius || 1.1;
          if (obDist <= obRad + this.radius + 0.65) {
            const mult = this.windupObstacle.cfg?.monsterDamageMult || 1.25;
            const obDmg = Math.max(1, Math.round(this.damage * mult));
            extras.onHitObstacle?.(this.windupObstacle, obDmg);
          }
        } else if (dist <= targetRad + this.radius + 0.48) {
          if (this.windupTarget === 'hero') {
            onHitHero(this.damage, this.x, this.z);
          } else if (this.windupTarget === 'tree') {
            const treeDmg = Math.max(1, Math.round(this.damage * GAME_CONFIG.MONSTERS.TREE_DAMAGE_MULT));
            onHitTree(treeDmg);
          }
        }
        this.windupObstacle = null;
      }
    } else {
      this.windupRing.visible = false;
    }

    if (this.stunTimer <= 0 && this.spawnTimer <= 0 && this.windupTimer <= 0) {
      const stopDist = targetRad + this.radius + 0.24;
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
    this.knockVx *= Math.pow(0.002, dt);
    this.knockVz *= Math.pow(0.002, dt);

    // Keep outside lakes, obstacles, walls & inside island boundary
    const colliders = collidersOrLake?.circles || collidersOrLake?.lakes
      ? collidersOrLake
      : collidersOrLake
        ? { lake: collidersOrLake }
        : null;
    resolveEntityCollisions(this, colliders);

    this.group.position.set(this.x, 0, this.z);
    this.body.rotation.y = this.facingAngle;

    // Animations (GLTF skeletal clips + procedural fallback/overlay)
    if (this.gltfModel) {
      this.gltfModel.update(dt);
      if (this.attackAnimTimer > 0) {
        this.gltfModel.play(['Bite_Front', 'Spider_Attack', 'Attack'], { once: true, timeScale: 1.5 });
      } else if (this.hitFlashTimer > 0) {
        this.gltfModel.play(['HitRecieve', 'Hit'], { once: true, timeScale: 1.3 });
      } else if (this.stunTimer > 0) {
        this.gltfModel.play(['Idle', 'Spider_Idle']);
      } else {
        this.gltfModel.play(['Walk', 'Spider_Walk'], { timeScale: Math.max(0.45, this.slowFactor) });
      }
    }

    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - dt);
      const p = 1 - this.spawnTimer / 0.32;
      this.body.scale.setScalar(0.2 + p * 0.8);
    } else if (this.windupTimer > 0) {
      const p = 1 - this.windupTimer / Math.max(0.05, this.windupDuration);
      this.body.rotation.x = -0.28 * Math.sin(p * Math.PI);
      this.body.position.y = Math.sin(p * Math.PI) * 0.12;
      this.body.scale.set(1.08, 0.92, 1.08);
    } else if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
      const lunge = Math.sin((1 - this.attackAnimTimer / 0.18) * Math.PI);
      this.body.position.set(0, 0, 0);
      this.body.rotation.x = lunge * 0.35;
      this.body.scale.set(1 + lunge * 0.15, 1 - lunge * 0.08, 1 + lunge * 0.15);
    } else if (this.stunTimer > 0) {
      this.body.rotation.z = Math.sin(this.animTime * 24) * 0.18;
      this.body.scale.setScalar(1);
    } else if (this.hitFlashTimer > 0) {
      this.body.scale.set(1.22, 0.78, 1.22);
    } else if (this.gltfModel) {
      this.body.position.y = 0;
      this.body.rotation.x = 0;
      this.body.rotation.z = 0;
      this.body.scale.setScalar(1);
    } else if (this.typeKey === 'brute') {
      this.body.position.y = Math.sin(this.animTime * 5) * 0.12 + 0.08;
      this.body.rotation.x = 0.08;
      this.body.rotation.z = Math.sin(this.animTime * 4) * 0.08;
      this.body.scale.setScalar(1);
    } else {
      const hop = Math.abs(Math.sin(this.animTime * 7.2));
      this.body.position.y = hop * 0.24;
      this.body.rotation.x = 0;
      this.body.rotation.z = 0;
      this.body.scale.set(1 - hop * 0.08, 1 + hop * 0.12, 1 - hop * 0.08);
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
