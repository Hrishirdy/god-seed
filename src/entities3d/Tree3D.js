import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';

/**
 * 6-stage 3D God Seed / Tree entity:
 * - Heights: 0.2m Seed -> 0.6m Sprout -> 2m Young -> 5m Big -> 9m Full-Grown -> 16m God Tree
 * - Smooth scale-up evolution animation, glowing crown, floating leaves & light rays
 * - 3 orbital Ring Defence slots (Thorn Roots, Lure Lantern, Root Wall) repairable with water
 */
export class Tree3D {
  constructor(scene, x, z) {
    this.scene = scene;
    this.x = x;
    this.z = z;

    this.stageIndex = 0; // 0..5 => stages 1..6
    this.waterInStage = 0;
    this.totalWaterPoured = 0;

    const first = GAME_CONFIG.TREE_STAGES[0];
    this.maxHp = first.maxHp;
    this.hp = this.maxHp;

    this.bossLocked = false;
    this.animTime = 0;
    this.evolveAnimTimer = 0;
    this.evolveDuration = 1.65;
    this.evolveStartScale = 0.4;
    this.hitFlashTimer = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    scene.add(this.group);

    this.stageRoot = new THREE.Group();
    this.group.add(this.stageRoot);

    this.motes = [];
    this.floatingLeaves = [];
    this.lightRays = [];
    this.glowLight = new THREE.PointLight(0xa8e6cf, 1.4, 14);
    this.glowLight.position.set(0, 1.2, 0);
    this.group.add(this.glowLight);

    this.rootAuraGroup = new THREE.Group();
    this.group.add(this.rootAuraGroup);

    this.defencesGroup = new THREE.Group();
    this.group.add(this.defencesGroup);

    // 3 orbital Tree Defence slots
    this.defences = GAME_CONFIG.TREE_DEFENCES.map((cfg) => {
      const dx = x + Math.cos(cfg.orbitAngle) * cfg.orbitRadius;
      const dz = z + Math.sin(cfg.orbitAngle) * cfg.orbitRadius;
      return {
        id: cfg.id,
        name: cfg.name,
        cfg,
        x: dx,
        z: dz,
        localX: Math.cos(cfg.orbitAngle) * cfg.orbitRadius,
        localZ: Math.sin(cfg.orbitAngle) * cfg.orbitRadius,
        radius: cfg.blockRadius || cfg.auraRadius || 1.4,
        blockRadius: cfg.blockRadius || 1.5,
        blocking: Boolean(cfg.blocking),
        unlocked: this.stageNumber >= cfg.unlockStage,
        maxHp: cfg.maxHp,
        hp: cfg.maxHp,
        alive: true,
        cooldown: 0,
        hitFlashTimer: 0,
        meshGroup: null,
        ringMat: null,
        hpBarFill: null,
        hpBarGrp: null,
        wallBody: null,
      };
    });

    this.rebuildStageMesh();
    this.rebuildDefenceMeshes();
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
    const prevHeight = this.stageConfig.heightMeters || 0.2;
    this.stageIndex += 1;
    this.waterInStage = 0;

    const cfg = this.stageConfig;
    this.maxHp = cfg.maxHp;
    this.hp = Math.min(this.maxHp, this.hp + cfg.hpBonusOnEnter);

    this.evolveStartScale = Math.max(0.28, Math.min(0.68, prevHeight / Math.max(0.2, cfg.heightMeters)));
    this.evolveDuration = cfg.stage >= 5 ? 1.85 : 1.45;
    this.evolveAnimTimer = this.evolveDuration;

    const newlyUnlocked = [];
    for (const def of this.defences) {
      if (!def.unlocked && this.stageNumber >= def.cfg.unlockStage) {
        def.unlocked = true;
        def.hp = def.maxHp;
        def.alive = true;
        newlyUnlocked.push(def.name);
      }
    }

    this.rebuildStageMesh();
    this.rebuildDefenceMeshes();
    this.spawnEvolutionBurst();
    return { evolved: true, unlockedDefences: newlyUnlocked };
  }

  getActiveWallDefences() {
    return this.defences.filter((d) => d.unlocked && d.blocking && d.hp > 0);
  }

  getUnlockedDefences() {
    return this.defences.filter((d) => d.unlocked);
  }

  hasDamagedDefence() {
    return this.defences.some((d) => d.unlocked && d.hp < d.maxHp);
  }

  damageDefence(def, amount) {
    if (!def || !def.unlocked || def.hp <= 0) return false;
    def.hp = Math.max(0, def.hp - amount);
    def.hitFlashTimer = 0.14;
    def.alive = def.hp > 0;
    this.syncDefenceVisual(def);
    return def.hp <= 0;
  }

  repairDefencesWithWater(availableWater) {
    if (availableWater <= 0) return null;
    // Prioritize broken or most damaged unlocked defence
    const damaged = this.defences
      .filter((d) => d.unlocked && d.hp < d.maxHp)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (damaged.length === 0) return null;

    const target = damaged[0];
    const reqWater = target.cfg.repairWaterCost || 1;
    const waterSpent = Math.min(reqWater, availableWater);
    const healRatio = waterSpent / reqWater;
    const healAmt = Math.max(15, Math.round(target.cfg.repairAmount * healRatio));
    const wasBroken = target.hp <= 0;
    target.hp = Math.min(target.maxHp, target.hp + healAmt);
    target.alive = target.hp > 0;
    this.syncDefenceVisual(target);

    return {
      repairedName: target.name,
      waterSpent,
      healedAmount: healAmt,
      wallRestored: wasBroken && target.blocking && target.hp > 0,
    };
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

  rebuildDefenceMeshes() {
    this.clearGroup(this.defencesGroup);
    for (const def of this.defences) {
      def.meshGroup = null;
      if (!def.unlocked) continue;

      const g = new THREE.Group();
      g.position.set(def.localX, 0, def.localZ);

      const ringRad =
        def.id === 'thorn_roots'
          ? def.cfg.auraRadius
          : def.id === 'lure_lantern'
            ? 2.2
            : def.cfg.blockRadius;

      const ringMat = new THREE.MeshBasicMaterial({
        color: def.cfg.color,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(ringRad - 0.14, ringRad, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);
      def.ringMat = ringMat;

      if (def.id === 'thorn_roots') {
        const matThorn = new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.85, flatShading: true });
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 5), matThorn);
          thorn.position.set(Math.cos(a) * 0.75, 0.34, Math.sin(a) * 0.75);
          thorn.rotation.z = -Math.cos(a) * 0.45;
          thorn.rotation.x = Math.sin(a) * 0.45;
          thorn.castShadow = true;
          g.add(thorn);
        }
      } else if (def.id === 'lure_lantern') {
        const matPost = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.85, 6), matPost);
        post.position.y = 0.92;
        post.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), matPost);
        arm.position.set(0.22, 1.8, 0);
        const lantern = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({
            color: 0xffd166,
            emissive: 0xff9f1c,
            emissiveIntensity: 0.85,
          })
        );
        lantern.position.set(0.45, 1.56, 0);
        def.lanternOrb = lantern;
        g.add(post, arm, lantern);
      } else if (def.id === 'root_wall') {
        const wallGrp = new THREE.Group();
        const matRoot = new THREE.MeshStandardMaterial({ color: 0x784f2b, roughness: 0.9, flatShading: true });
        for (const sx of [-0.9, -0.45, 0, 0.45, 0.9]) {
          const h = 1.35 + (1 - Math.abs(sx)) * 0.45;
          const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, h, 7), matRoot);
          stake.position.set(sx, h / 2, 0);
          stake.castShadow = true;
          wallGrp.add(stake);
        }
        wallGrp.rotation.y = Math.atan2(def.localX, def.localZ);
        def.wallBody = wallGrp;
        g.add(wallGrp);
      }

      // Overhead defence HP bar
      const hpGrp = new THREE.Group();
      hpGrp.position.y = 2.25;
      hpGrp.visible = false;
      const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.DoubleSide })
      );
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 0.09),
        new THREE.MeshBasicMaterial({ color: 0x52d17c, side: THREE.DoubleSide })
      );
      fill.position.z = 0.01;
      hpGrp.add(bg, fill);
      g.add(hpGrp);
      def.hpBarGrp = hpGrp;
      def.hpBarFill = fill;
      def.meshGroup = g;

      this.defencesGroup.add(g);
      this.syncDefenceVisual(def);
    }
  }

  syncDefenceVisual(def) {
    if (!def || !def.meshGroup) return;
    const ratio = Math.max(0, def.hp / Math.max(1, def.maxHp));
    const broken = def.hp <= 0;
    if (def.ringMat) {
      def.ringMat.color.setHex(broken ? 0x636e72 : def.cfg.color);
      def.ringMat.opacity = broken ? 0.2 : 0.55;
    }
    if (def.wallBody) {
      def.wallBody.scale.y = broken ? 0.22 : 1.0;
    }
    if (def.lanternOrb) {
      def.lanternOrb.material.emissiveIntensity = broken ? 0.05 : 0.9;
    }
    if (def.hpBarGrp && def.hpBarFill) {
      def.hpBarGrp.visible = def.hp < def.maxHp;
      def.hpBarFill.scale.x = Math.max(0.02, ratio);
      def.hpBarFill.position.x = -(1 - ratio) * 0.53;
      def.hpBarFill.material.color.setHex(broken ? 0xff595e : 0x52d17c);
    }
  }

  rebuildStageMesh() {
    this.clearGroup(this.stageRoot);
    this.clearGroup(this.rootAuraGroup);
    this.motes = [];
    this.floatingLeaves = [];
    this.lightRays = [];

    const stage = this.stageNumber;
    const cfg = this.stageConfig;
    const targetH = cfg.heightMeters || 1.0;

    const matSoil = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.95 });
    const matBark = new THREE.MeshStandardMaterial({ color: 0x6b4223, roughness: 0.9, flatShading: true });
    const matLeaf1 = new THREE.MeshStandardMaterial({ color: 0x4ca852, roughness: 0.75, flatShading: true });
    const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x6fd464, roughness: 0.72, flatShading: true });

    const moundRad = 0.65 + stage * 0.28;
    const moundH = stage === 1 ? 0.08 : 0.26;
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(moundRad * 0.78, moundRad, moundH, 16),
      matSoil
    );
    mound.position.y = moundH * 0.4;
    mound.castShadow = true;
    mound.receiveShadow = true;
    this.stageRoot.add(mound);

    if (stage === 1) {
      // Stage 1: Tiny Seed (~0.2 m height) with subtle emerald aura halo so it's readable
      const pivot = new THREE.Group();
      pivot.position.y = 0.06;
      const seedGeo = new THREE.SphereGeometry(0.11, 10, 8);
      seedGeo.scale(0.85, 1.35, 0.85);
      const seed = new THREE.Mesh(
        seedGeo,
        new THREE.MeshStandardMaterial({
          color: 0xc88a4b,
          emissive: 0x52d17c,
          emissiveIntensity: 0.6,
          roughness: 0.5,
        })
      );
      seed.position.y = 0.1;
      seed.castShadow = true;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.1, 6),
        new THREE.MeshStandardMaterial({ color: 0xa8f9c0, emissive: 0x52d17c, emissiveIntensity: 0.7 })
      );
      tip.position.y = 0.15;
      seed.add(tip);
      pivot.add(seed);
      this.stageRoot.add(pivot);
      this.swayPivot = seed;
      this.glowLight.color.setHex(0xa8e6cf);
      this.glowLight.intensity = 1.3;
      this.glowLight.position.y = 0.8;
    } else if (stage === 2) {
      // Stage 2: Sprout (0.6 m)
      const pivot = new THREE.Group();
      pivot.position.y = 0.14;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.44, 8), matLeaf1);
      stem.position.y = 0.22;
      stem.castShadow = true;
      pivot.add(stem);

      for (const side of [-1, 1]) {
        const leafGeo = new THREE.SphereGeometry(0.24, 8, 6);
        leafGeo.scale(1.35, 0.26, 0.75);
        const leaf = new THREE.Mesh(leafGeo, matLeaf2);
        leaf.position.set(side * 0.26, 0.36, 0);
        leaf.rotation.z = side * 0.32;
        leaf.castShadow = true;
        pivot.add(leaf);
      }

      const bud = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.22, 7),
        new THREE.MeshStandardMaterial({ color: 0xb8f2b6, emissive: 0x6fd464, emissiveIntensity: 0.4 })
      );
      bud.position.y = 0.48;
      bud.castShadow = true;
      pivot.add(bud);

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xb8f2b6);
      this.glowLight.intensity = 1.5;
      this.glowLight.position.y = 1.1;
    } else if (stage === 3) {
      // Stage 3: Young Tree (2.0 m)
      const pivot = new THREE.Group();
      pivot.position.y = 0.18;
      const procYoung = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 1.1, 8), matBark);
      trunk.position.y = 0.55;
      trunk.castShadow = true;
      procYoung.add(trunk);
      this.addRoots(procYoung, 4, 0.85, 0.1, matBark);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 1), matLeaf1);
      crown.position.set(0, 1.38, 0);
      crown.castShadow = true;
      procYoung.add(crown);
      pivot.add(procYoung);

      loadNormalizedModel('/models/Tree3.glb', { targetHeight: 2.0 }).then((m) => {
        if (!m || this.stageNumber !== 3) return;
        pivot.remove(procYoung);
        pivot.add(m.wrapper);
      });

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xa8e6cf);
      this.glowLight.intensity = 1.9;
      this.glowLight.position.y = 1.8;
    } else if (stage === 4) {
      // Stage 4: Big Tree (5.0 m) + healing fruits
      const pivot = new THREE.Group();
      pivot.position.y = 0.18;
      const procBig = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 3.0, 10), matBark);
      trunk.position.y = 1.5;
      trunk.castShadow = true;
      procBig.add(trunk);
      this.addRoots(procBig, 6, 1.65, 0.17, matBark);

      for (const [cx, cy, cz, cr, mat] of [
        [0, 3.4, 0, 1.7, matLeaf1],
        [-1.1, 3.1, 0.5, 1.15, matLeaf2],
        [1.1, 3.2, -0.4, 1.15, matLeaf2],
        [0, 4.1, 0.15, 1.2, matLeaf2],
      ]) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), mat);
        c.position.set(cx, cy, cz);
        c.castShadow = true;
        procBig.add(c);
      }
      pivot.add(procBig);

      loadNormalizedModel('/models/Willow1.glb', { targetHeight: 5.0 }).then((m) => {
        if (!m || this.stageNumber !== 4) return;
        pivot.remove(procBig);
        pivot.add(m.wrapper);
      });

      const fruitMat = new THREE.MeshStandardMaterial({
        color: 0xff595e,
        emissive: 0x991f24,
        emissiveIntensity: 0.35,
      });
      for (const [fx, fy, fz] of [
        [-1.2, 2.55, 0.85],
        [1.2, 2.6, 0.8],
        [0.1, 2.75, 1.35],
      ]) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 7), fruitMat);
        fruit.position.set(fx, fy, fz);
        pivot.add(fruit);
      }

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xb8f2b6);
      this.glowLight.intensity = 2.4;
      this.glowLight.position.y = 3.2;
    } else if (stage === 5) {
      // Stage 5: Full-Grown Tree (9.0 m) towering majestic guardian
      const pivot = new THREE.Group();
      pivot.position.y = 0.2;
      const procFull = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.25, 5.2, 10), matBark);
      trunk.position.y = 2.6;
      trunk.castShadow = true;
      procFull.add(trunk);
      this.addRoots(procFull, 7, 2.5, 0.25, matBark);

      const crowns = [
        [0, 6.2, 0, 2.9, matLeaf1],
        [-2.0, 5.6, 0.8, 1.95, matLeaf2],
        [2.0, 5.7, -0.7, 1.95, matLeaf2],
        [0, 7.6, 0, 2.05, matLeaf2],
        [0.2, 5.5, 1.9, 1.75, matLeaf1],
      ];
      for (const [cx, cy, cz, cr, mat] of crowns) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), mat);
        c.position.set(cx, cy, cz);
        c.scale.y = 0.86;
        c.castShadow = true;
        procFull.add(c);
      }
      pivot.add(procFull);

      loadNormalizedModel('/models/Willow1.glb', { targetHeight: 9.0 }).then((m) => {
        if (!m || this.stageNumber !== 5) return;
        pivot.remove(procFull);
        pivot.add(m.wrapper);
      });

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xd8f3dc);
      this.glowLight.intensity = 2.9;
      this.glowLight.distance = 22;
      this.glowLight.position.y = 5.4;
    } else {
      // Stage 6: 16 m Golden God Tree with glowing crown, floating leaves & light rays
      const pivot = new THREE.Group();
      pivot.position.y = 0.2;

      const matGodBark = new THREE.MeshStandardMaterial({
        color: 0x9c6635,
        emissive: 0x6b4a12,
        emissiveIntensity: 0.42,
        roughness: 0.72,
        flatShading: true,
      });
      const matGoldLeaf = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xd49b1a,
        emissiveIntensity: 0.55,
        roughness: 0.4,
        flatShading: true,
      });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.0, 9.2, 12), matGodBark);
      trunk.position.y = 4.6;
      trunk.castShadow = true;
      pivot.add(trunk);

      this.addRoots(pivot, 8, 3.6, 0.36, matGodBark);

      const clusters = [
        [0, 10.6, 0, 4.6, matLeaf1],
        [-3.1, 9.8, 1.3, 3.0, matLeaf2],
        [3.1, 9.8, -1.2, 3.0, matLeaf2],
        [0, 13.0, 0, 3.4, matGoldLeaf],
        [-1.8, 12.1, -1.5, 2.3, matGoldLeaf],
        [1.8, 12.1, 1.5, 2.3, matGoldLeaf],
        [0, 14.5, 0, 2.1, matGoldLeaf],
      ];
      for (const [cx, cy, cz, cr, mat] of clusters) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), mat);
        c.position.set(cx, cy, cz);
        c.scale.y = 0.85;
        c.castShadow = true;
        pivot.add(c);
      }

      // Glowing sacred crown halo orbiting above top spire (~15.8m)
      const crownRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.8, 0.22, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xfff3a1, transparent: true, opacity: 0.92 })
      );
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 15.6;
      pivot.add(crownRing);

      // Volumetric golden light rays beaming down from crown (visible across whole island)
      for (let i = 0; i < 4; i++) {
        const rayMat = new THREE.MeshBasicMaterial({
          color: 0xffe885,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ray = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 5.5, 16, 12, 1, true), rayMat);
        ray.position.y = 8.0;
        ray.rotation.y = (Math.PI * i) / 4;
        ray.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
        pivot.add(ray);
        this.lightRays.push({ mesh: ray, baseOpacity: 0.14, phase: i * 1.4 });
      }

      // Drifting floating leaves around canopy
      const leafMat = new THREE.MeshBasicMaterial({ color: 0xffdf70, side: THREE.DoubleSide });
      const leafGeo = new THREE.PlaneGeometry(0.45, 0.28);
      for (let i = 0; i < 22; i++) {
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.userData = {
          angle: Math.random() * Math.PI * 2,
          rad: 2.2 + Math.random() * 4.2,
          height: 3.0 + Math.random() * 11.0,
          speed: 0.45 + Math.random() * 0.45,
          fall: 0.6 + Math.random() * 0.7,
        };
        pivot.add(leaf);
        this.floatingLeaves.push(leaf);
      }

      // Orbiting golden light motes
      const moteMat = new THREE.MeshBasicMaterial({ color: 0xfff3a1 });
      for (let i = 0; i < 14; i++) {
        const mote = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), moteMat);
        mote.userData = {
          angle: (Math.PI * 2 * i) / 14,
          rad: 3.8 + (i % 3) * 1.1,
          height: 6.5 + (i % 5) * 1.8,
          speed: 0.55 + (i % 3) * 0.2,
        };
        pivot.add(mote);
        this.motes.push(mote);
      }

      this.stageRoot.add(pivot);
      this.swayPivot = pivot;
      this.glowLight.color.setHex(0xffe07d);
      this.glowLight.intensity = 4.8;
      this.glowLight.distance = 36;
      this.glowLight.position.y = 9.0;
    }

    // Visible root-slow aura ring on ground
    if (cfg.rootSlowRadius > 0) {
      const r = cfg.rootSlowRadius * WORLD_3D.SCALE;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.16, r, 48),
        new THREE.MeshBasicMaterial({
          color: stage >= 6 ? 0xffe066 : 0x8be072,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.042;
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(r, 48),
        new THREE.MeshBasicMaterial({
          color: stage >= 6 ? 0xffd166 : 0x58b368,
          transparent: true,
          opacity: 0.09,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.032;
      this.rootAuraGroup.add(fill, ring);
    }

    if (this.evolveAnimTimer > 0) {
      this.stageRoot.scale.setScalar(this.evolveStartScale);
    } else {
      this.stageRoot.scale.setScalar(1);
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
    const h = Math.max(6, (this.stageConfig.heightMeters || 2) * 1.15);
    const pillarGeo = new THREE.CylinderGeometry(1.1, 2.0, h, 16, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a1,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(this.x, h * 0.5, this.z);
    this.scene.add(pillar);

    const start = performance.now();
    const animatePillar = (now) => {
      const t = Math.min(1, (now - start) / 1100);
      pillar.scale.set(1 + t * 1.5, 1, 1 + t * 1.5);
      pillarMat.opacity = (1 - t) * 0.62;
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

  update(dt, cameraPos = null) {
    this.animTime += dt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const flashOn = this.hitFlashTimer > 0;
      this.stageRoot.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          o.material.emissive.setHex(flashOn ? 0xff5533 : 0x000000);
        }
      });
    }

    // Smooth scale-up evolution animation with celebratory overshoot
    if (this.evolveAnimTimer > 0) {
      this.evolveAnimTimer = Math.max(0, this.evolveAnimTimer - dt);
      const p = 1 - this.evolveAnimTimer / Math.max(0.01, this.evolveDuration);
      const easeOut = 1 - Math.pow(1 - p, 3);
      const bump = Math.sin(p * Math.PI) * 0.14;
      const sc = THREE.MathUtils.lerp(this.evolveStartScale, 1.0, easeOut) + bump;
      this.stageRoot.scale.setScalar(sc);
      if (this.evolveAnimTimer === 0) {
        this.stageRoot.scale.setScalar(1);
      }
    }

    if (this.swayPivot) {
      if (this.stageNumber === 1) {
        this.swayPivot.position.y = 0.1 + Math.sin(this.animTime * 2.8) * 0.025;
        this.swayPivot.rotation.y += dt * 0.5;
      } else {
        const swayAmp = this.stageNumber === 2 ? 0.05 : 0.025;
        this.swayPivot.rotation.z = Math.sin(this.animTime * 1.5) * swayAmp;
        this.swayPivot.rotation.x = Math.cos(this.animTime * 1.2) * (swayAmp * 0.5);
      }
    }

    for (const def of this.defences) {
      if (!def.unlocked) continue;
      if (def.cooldown > 0) def.cooldown = Math.max(0, def.cooldown - dt);
      if (def.hitFlashTimer > 0) {
        def.hitFlashTimer = Math.max(0, def.hitFlashTimer - dt);
      }
      if (def.lanternOrb && def.hp > 0) {
        def.lanternOrb.position.y = 1.56 + Math.sin(this.animTime * 3.1) * 0.08;
      }
      if (def.hpBarGrp && def.hpBarGrp.visible && cameraPos) {
        def.hpBarGrp.lookAt(cameraPos);
      }
    }

    for (const r of this.lightRays) {
      r.mesh.rotation.y += dt * 0.25;
      r.mesh.material.opacity = r.baseOpacity + Math.sin(this.animTime * 2.0 + r.phase) * 0.05;
    }

    for (const lf of this.floatingLeaves) {
      const d = lf.userData;
      d.angle += d.speed * dt;
      d.height -= d.fall * dt;
      if (d.height < 1.2) d.height = 12.5 + Math.random() * 2.0;
      lf.position.set(Math.cos(d.angle) * d.rad, d.height, Math.sin(d.angle) * d.rad);
      lf.rotation.x = this.animTime * 2 + d.angle;
      lf.rotation.y = this.animTime * 1.5;
    }

    for (const m of this.motes) {
      const d = m.userData;
      d.angle += d.speed * dt;
      m.position.set(
        Math.cos(d.angle) * d.rad,
        d.height + Math.sin(this.animTime * 2.6 + d.angle) * 0.45,
        Math.sin(d.angle) * d.rad
      );
    }
  }
}
