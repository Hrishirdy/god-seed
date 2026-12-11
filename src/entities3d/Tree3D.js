import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';

/**
 * 5-stage 3D God Seed / Tree entity with gentle swaying, Stage 3+ root-slow ring,
 * Stage 5 orbiting golden light motes, and dramatic 3D evolution animation.
 */
export class Tree3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;

    this.stageIndex = 0; // 0..4 => stages 1..5
    this.waterInStage = 0;
    this.totalWaterPoured = 0;

    const first = GAME_CONFIG.TREE_STAGES[0];
    this.maxHp = first.maxHp;
    this.hp = this.maxHp;

    this.bossLocked = false;
    this.animTime = 0;
    this.evolveAnimTimer = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    scene.add(this.group);

    this.stageRoot = new THREE.Group();
    this.group.add(this.stageRoot);

    this.motes = [];
    this.glowLight = new THREE.PointLight(0xa8e6cf, 1.4, 12);
    this.glowLight.position.set(0, 2.2, 0);
    this.group.add(this.glowLight);

    this.rootAuraGroup = new THREE.Group();
    this.group.add(this.rootAuraGroup);

    this.rebuildStageMesh();
  }

  get stageConfig() {
    return GAME_CONFIG.TREE_STAGES[this.stageIndex];
  }

  get stageNumber() {
    return this.stageConfig.stage;
  }

  get stageName() {
    return this.stageConfig.name;
  }

  get isMaxStage() {
    return this.stageIndex >= GAME_CONFIG.TREE_STAGES.length - 1;
  }

  get trunkRadius() {
    return this.stageConfig.trunkRadius * WORLD_3D.SCALE;
  }

  get waterNeeded() {
    if (this.isMaxStage) return 0;
    return Math.max(0, this.stageConfig.waterToNext - this.waterInStage);
  }

  addWater(availableWater) {
    if (this.isMaxStage || availableWater <= 0 || this.bossLocked) {
      return { poured: 0, evolved: false, reachedGoal: false };
    }
    const needed = this.waterNeeded;
    const poured = Math.min(availableWater, needed);
    this.waterInStage += poured;
    this.totalWaterPoured += poured;

    const reachedGoal = this.waterInStage >= this.stageConfig.waterToNext;
    if (reachedGoal) {
      this.bossLocked = true;
    }
    return { poured, evolved: false, reachedGoal };
  }

  takeDamage(amount) {
    if (this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.15;
    return true;
  }

  unlockAndEvolve() {
    this.bossLocked = false;
    return this.evolve();
  }

  evolve() {
    if (this.isMaxStage) return false;
    this.stageIndex += 1;
    this.waterInStage = 0;

    const cfg = this.stageConfig;
    this.maxHp = cfg.maxHp;
    this.hp = Math.min(this.maxHp, this.hp + cfg.hpBonusOnEnter);

    this.rebuildStageMesh();
    this.evolveAnimTimer = 0.75;
    this.spawnEvolutionBurst();
    return true;
  }

  clearGroup(grp) {
    while (grp.children.length > 0) {
      const ch = grp.children[0];
      grp.remove(ch);
      ch.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    }
  }

  rebuildStageMesh() {
    this.clearGroup(this.stageRoot);
    this.clearGroup(this.rootAuraGroup);
    this.motes = [];

    const stage = this.stageNumber;
    const cfg = this.stageConfig;

    const matSoil = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.95 });
    const matBark = new THREE.MeshStandardMaterial({ color: 0x6b4223, roughness: 0.9, flatShading: true });
    const matLeaf1 = new THREE.MeshStandardMaterial({ color: 0x4ca852, roughness: 0.75, flatShading: true });
    const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x6fd464, roughness: 0.72, flatShading: true });

    // Soil mound scales gently with stage
    const moundRad = 1.2 + stage * 0.25;
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(moundRad * 0.78, moundRad, 0.36, 16),
      matSoil
    );
    mound.position.y = 0.14;
    mound.castShadow = true;
    mound.receiveShadow = true;
    this.stageRoot.add(mound);

    if (stage === 1) {
      // Stage 1: Glowing Seed
      const seedGeo = new THREE.SphereGeometry(0.48, 12, 10);
      seedGeo.scale(0.85, 1.38, 0.85);
      const seed = new THREE.Mesh(
        seedGeo,
        new THREE.MeshStandardMaterial({
          color: 0xb07840,
          emissive: 0x4ca662,
          emissiveIntensity: 0.35,
          roughness: 0.6,
        })
      );
      seed.position.y = 0.72;
      seed.castShadow = true;

      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.42, 7),
        new THREE.MeshStandardMaterial({
          color: 0x9bf6b8,
          emissive: 0x52d17c,
          emissiveIntensity: 0.55,
          roughness: 0.45,
        })
      );
      tip.position.y = 0.68;
      seed.add(tip);
      this.stageRoot.add(seed);
      this.swayPivot = seed;
      this.glowLight.color.setHex(0xa8e6cf);
      this.glowLight.intensity = 1.4;
    } else if (stage === 2) {
      // Stage 2: Twin-Leaf Sprout
      const pivot = new THREE.Group();
      pivot.position.y = 0.26;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 1.25, 8), matLeaf1);
      stem.position.y = 0.6;
      stem.castShadow = true;
      pivot.add(stem);

      for (const side of [-1, 1]) {
        const leafGeo = new THREE.SphereGeometry(0.46, 8, 6);
        leafGeo.scale(1.35, 0.28, 0.75);
        const leaf = new THREE.Mesh(leafGeo, matLeaf2);
        leaf.position.set(side * 0.52, 1.02, 0);
        leaf.rotation.z = side * 0.32;
        leaf.castShadow = true;
        pivot.add(leaf);
      }

      const bud = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.5, 7),
        new THREE.MeshStandardMaterial({
          color: 0xb8f2b6,
          emissive: 0x6fd464,
          emissiveIntensity: 0.35,
        })
      );
      bud.position.y = 1.38;
      bud.castShadow = true;
      pivot.add(bud);

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xb8f2b6);
      this.glowLight.intensity = 1.5;
    } else if (stage === 3) {
      // Stage 3: Young Tree with mossy roots
      const pivot = new THREE.Group();
      pivot.position.y = 0.24;
      const procYoung = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.54, 2.35, 9), matBark);
      trunk.position.y = 1.15;
      trunk.castShadow = true;
      procYoung.add(trunk);

      this.addRoots(procYoung, 4, 1.25, 0.14, matBark);

      const crownA = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), matLeaf1);
      crownA.position.set(0, 2.75, 0);
      crownA.scale.set(1.1, 0.9, 1.1);
      crownA.castShadow = true;
      const crownB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), matLeaf2);
      crownB.position.set(-0.65, 2.95, 0.35);
      crownB.castShadow = true;
      const crownC = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 1), matLeaf2);
      crownC.position.set(0.68, 2.85, -0.25);
      crownC.castShadow = true;
      procYoung.add(crownA, crownB, crownC);
      pivot.add(procYoung);

      loadNormalizedModel('/models/Tree3.glb', { targetHeight: 4.1 }).then((m) => {
        if (!m || this.stageNumber !== 3) return;
        pivot.remove(procYoung);
        pivot.add(m.wrapper);
      });

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xa8e6cf);
      this.glowLight.intensity = 1.8;
    } else if (stage === 4) {
      // Stage 4: Big Tree with lush multi-tiered canopy & healing fruits
      const pivot = new THREE.Group();
      pivot.position.y = 0.22;
      const procBig = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.8, 3.2, 10), matBark);
      trunk.position.y = 1.55;
      trunk.castShadow = true;
      procBig.add(trunk);

      this.addRoots(procBig, 6, 1.75, 0.18, matBark);

      const clusters = [
        [0, 3.6, 0, 1.85, matLeaf1],
        [-1.15, 3.35, 0.55, 1.25, matLeaf2],
        [1.15, 3.4, -0.45, 1.25, matLeaf2],
        [0, 4.35, 0.2, 1.3, matLeaf2],
      ];
      for (const [cx, cy, cz, cr, mat] of clusters) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), mat);
        c.position.set(cx, cy, cz);
        c.scale.y = 0.86;
        c.castShadow = true;
        procBig.add(c);
      }
      pivot.add(procBig);

      loadNormalizedModel('/models/Willow1.glb', { targetHeight: 5.1 }).then((m) => {
        if (!m || this.stageNumber !== 4) return;
        pivot.remove(procBig);
        pivot.add(m.wrapper);
      });

      // Hanging glowing healing fruits
      const fruitMat = new THREE.MeshStandardMaterial({
        color: 0xff595e,
        emissive: 0x991f24,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      });
      for (const [fx, fy, fz] of [
        [-1.25, 2.65, 0.9],
        [1.25, 2.7, 0.85],
        [0.1, 2.85, 1.45],
        [-0.7, 2.9, -1.15],
      ]) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fruitMat);
        fruit.position.set(fx, fy, fz);
        fruit.castShadow = true;
        pivot.add(fruit);
      }

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xb8f2b6);
      this.glowLight.intensity = 2.2;
    } else {
      // Stage 5: Golden God Tree with glowing bark, golden canopy & floating lights
      const pivot = new THREE.Group();
      pivot.position.y = 0.2;

      const matGodBark = new THREE.MeshStandardMaterial({
        color: 0x8f5d32,
        emissive: 0x6b4a12,
        emissiveIntensity: 0.35,
        roughness: 0.78,
        flatShading: true,
      });
      const matGoldLeaf = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xb8860b,
        emissiveIntensity: 0.42,
        roughness: 0.45,
        flatShading: true,
      });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 4.1, 12), matGodBark);
      trunk.position.y = 2.0;
      trunk.castShadow = true;
      pivot.add(trunk);

      this.addRoots(pivot, 8, 2.3, 0.22, matGodBark);

      const clusters = [
        [0, 4.5, 0, 2.4, matLeaf1],
        [-1.55, 4.1, 0.7, 1.55, matLeaf2],
        [1.55, 4.1, -0.6, 1.55, matLeaf2],
        [0, 5.45, 0, 1.65, matGoldLeaf],
        [-0.9, 5.05, -0.7, 1.1, matGoldLeaf],
        [0.9, 5.05, 0.7, 1.1, matGoldLeaf],
      ];
      for (const [cx, cy, cz, cr, mat] of clusters) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), mat);
        c.position.set(cx, cy, cz);
        c.scale.y = 0.85;
        c.castShadow = true;
        pivot.add(c);
      }

      // Golden sacred fruits
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI * 2 * i) / 4 + 0.4;
        const gf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), matGoldLeaf);
        gf.position.set(Math.cos(a) * 1.75, 3.35, Math.sin(a) * 1.75);
        pivot.add(gf);
      }

      // Orbiting floating golden light motes
      const moteMat = new THREE.MeshBasicMaterial({ color: 0xfff3a1 });
      for (let i = 0; i < 10; i++) {
        const mote = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), moteMat);
        mote.userData = {
          angle: (Math.PI * 2 * i) / 10,
          rad: 2.3 + (i % 3) * 0.55,
          height: 3.4 + (i % 4) * 0.65,
          speed: 0.65 + (i % 3) * 0.22,
        };
        pivot.add(mote);
        this.motes.push(mote);
      }

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xffe07d);
      this.glowLight.intensity = 3.6;
      this.glowLight.distance = 20;
      this.glowLight.position.y = 4.5;
    }

    // Stage 3+ visible mossy root-slow aura ring on the ground
    if (cfg.rootSlowRadius > 0) {
      const r = cfg.rootSlowRadius * WORLD_3D.SCALE;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.14, r, 44),
        new THREE.MeshBasicMaterial({
          color: 0x8be072,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.045;
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(r, 44),
        new THREE.MeshBasicMaterial({
          color: 0x58b368,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.035;
      this.rootAuraGroup.add(fill, ring);
    }
  }

  addRoots(parent, count, length, thickness, mat) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + 0.25;
      const root = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.5, thickness, length, 6), mat);
      root.position.set(Math.cos(angle) * (length * 0.45), 0.12, Math.sin(angle) * (length * 0.45));
      root.rotation.z = -Math.cos(angle) * 1.25;
      root.rotation.x = Math.sin(angle) * 1.25;
      root.castShadow = true;
      parent.add(root);
    }
  }

  spawnEvolutionBurst() {
    // Rising radiant light pillar
    const pillarGeo = new THREE.CylinderGeometry(1.1, 1.7, 9, 16, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a1,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(this.x, 4.5, this.z);
    this.scene.add(pillar);

    const start = performance.now();
    const animatePillar = (now) => {
      const t = Math.min(1, (now - start) / 700);
      pillar.scale.set(1 + t * 1.2, 1, 1 + t * 1.2);
      pillarMat.opacity = (1 - t) * 0.55;
      if (t < 1) {
        requestAnimationFrame(animatePillar);
      } else {
        this.scene.remove(pillar);
        pillarGeo.dispose();
        pillarMat.dispose();
      }
    };
    requestAnimationFrame(animatePillar);
  }

  update(dt) {
    this.animTime += dt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const flashOn = this.hitFlashTimer > 0;
      this.stageRoot.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          if (flashOn) {
            o.material.emissive.setHex(0xff5533);
          } else {
            o.material.emissive.setHex(0x000000);
          }
        }
      });
    }

    // Dramatic bounce right after evolution
    if (this.evolveAnimTimer > 0) {
      this.evolveAnimTimer = Math.max(0, this.evolveAnimTimer - dt);
      const p = 1 - this.evolveAnimTimer / 0.75;
      const s = 0.55 + Math.sin(p * Math.PI) * 0.65 + p * 0.45;
      this.stageRoot.scale.setScalar(Math.min(1.22, s));
      if (this.evolveAnimTimer === 0) {
        this.stageRoot.scale.setScalar(1);
      }
    }

    // Gentle wind swaying
    if (this.swayPivot) {
      if (this.stageNumber === 1) {
        this.swayPivot.position.y = 0.72 + Math.sin(this.animTime * 2.8) * 0.05;
        this.swayPivot.rotation.y += dt * 0.4;
      } else {
        const swayAmp = this.stageNumber === 2 ? 0.06 : 0.032;
        this.swayPivot.rotation.z = Math.sin(this.animTime * 1.6) * swayAmp;
        this.swayPivot.rotation.x = Math.cos(this.animTime * 1.3) * (swayAmp * 0.6);
      }
    }

    // Floating light motes on Stage 5 God Tree
    for (const m of this.motes) {
      const d = m.userData;
      d.angle += d.speed * dt;
      m.position.set(
        Math.cos(d.angle) * d.rad,
        d.height + Math.sin(this.animTime * 2.6 + d.angle) * 0.35,
        Math.sin(d.angle) * d.rad
      );
    }
  }
}
