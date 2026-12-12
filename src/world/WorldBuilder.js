import * as THREE from 'three';
import { WORLD_3D } from './WorldConfig.js';
import { loadNormalizedModel } from './ModelLoader3D.js';

/**
 * Builds the medium open-world 3D fantasy island (~3.6x larger radius):
 * - Central Sacred Meadow, Main Lake, Second Small Pond (Crystal Pond)
 * - Dense Forest, Rocky Hill, Monster Swamp, Ruined Village
 * - Perimeter Cliffs, Coastal Rivers, Edge Fog, and 4 glowing Monster Portals
 * - Shared materials/geometries, distance culling, and hero-following shadow frustum
 */
export class WorldBuilder {
  constructor(scene) {
    this.scene = scene;
    const mainLake = {
      x: WORLD_3D.LAKE_POS.x,
      z: WORLD_3D.LAKE_POS.z,
      rx: WORLD_3D.LAKE_RADIUS_X,
      rz: WORLD_3D.LAKE_RADIUS_Z,
      kind: 'lake',
    };
    const secondPond = {
      x: WORLD_3D.SECOND_POND.x,
      z: WORLD_3D.SECOND_POND.z,
      rx: WORLD_3D.SECOND_POND.rx,
      rz: WORLD_3D.SECOND_POND.rz,
      kind: 'pond',
    };

    this.colliders = {
      lake: mainLake,
      lakes: [mainLake, secondPond],
      circles: [
        {
          x: WORLD_3D.TREE_POS.x,
          z: WORLD_3D.TREE_POS.z,
          radius: 0.75,
          kind: 'tree',
        },
      ],
      boxes: [],
    };

    this.elapsed = 0;
    this.grassTufts = [];
    this.flowerHeads = [];
    this.lilypads = [];
    this.bushModels = [];
    this.cullables = [];
    this.portalVisuals = [];
    this.riverMeshes = [];
    this.activePortalIds = new Set();

    this.createSharedMaterials();
    this.setupLightingAndFog();
    this.buildOceanAndIsland();
    this.buildWaterBodies();
    this.buildBiomesAndLandmarks();
    this.buildNaturalBoundary();
    this.buildPortals();
    this.buildRocksAndGrass();
    this.buildAmbientMotes();
    this.setGreenProgress(1);
  }

  createSharedMaterials() {
    this.mats = {
      rock: new THREE.MeshStandardMaterial({ color: 0x726b64, roughness: 0.9, flatShading: true }),
      cliff: new THREE.MeshStandardMaterial({ color: 0x5d5750, roughness: 0.94, flatShading: true }),
      hillStone: new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 0.92, flatShading: true }),
      ruinStone: new THREE.MeshStandardMaterial({ color: 0x7a7066, roughness: 0.9, flatShading: true }),
      ruinFloor: new THREE.MeshStandardMaterial({ color: 0x574e46, roughness: 0.96 }),
      crateWood: new THREE.MeshStandardMaterial({ color: 0x785130, roughness: 0.85, flatShading: true }),
      deadWood: new THREE.MeshStandardMaterial({ color: 0x4b3f37, roughness: 0.92, flatShading: true }),
      forestTrunk: new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.9, flatShading: true }),
      forestLeaves: new THREE.MeshStandardMaterial({ color: 0x35693d, roughness: 0.85, flatShading: true }),
      grass: new THREE.MeshStandardMaterial({ color: 0x73634c, roughness: 0.92, flatShading: true }),
      pad: new THREE.MeshStandardMaterial({ color: 0x4ea854, roughness: 0.7 }),
      swampPool: new THREE.MeshStandardMaterial({
        color: 0x3d5c40,
        emissive: 0x2a1f3d,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      }),
      shoreRim: new THREE.MeshStandardMaterial({ color: 0x7d6e5a, roughness: 0.95 }),
    };

    this.geos = {
      grassBlade: new THREE.ConeGeometry(0.14, 0.55, 5),
      flower: new THREE.DodecahedronGeometry(0.14, 0),
      crate: new THREE.BoxGeometry(1.1, 0.95, 1.1),
      pillar: new THREE.CylinderGeometry(0.45, 0.52, 2.2, 8),
      stump: new THREE.CylinderGeometry(0.28, 0.44, 2.4, 7),
    };
  }

  registerCullable(obj, x, z, maxDist = WORLD_3D.CULL_DISTANCE) {
    this.cullables.push({ obj, x, z, maxDistSq: maxDist * maxDist });
  }

  setupLightingAndFog() {
    this.skyColor = new THREE.Color(0x4f4944);
    this.scene.background = this.skyColor.clone();
    this.scene.fog = new THREE.FogExp2(0x4f4944, 0.0092);

    this.hemiLight = new THREE.HemisphereLight(0xe6dfd5, 0x52483f, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.48);
    this.sunLight.position.set(20, 34, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  buildOceanAndIsland() {
    const oceanGeo = new THREE.PlaneGeometry(460, 460, 32, 32);
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: 0x265470,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.ocean = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.75;
    this.ocean.receiveShadow = true;
    this.scene.add(this.ocean);

    const shoreGeo = new THREE.CylinderGeometry(
      WORLD_3D.ISLAND_RADIUS + 1.2,
      WORLD_3D.ISLAND_RADIUS + 5.5,
      1.3,
      56
    );
    this.shoreMat = new THREE.MeshStandardMaterial({ color: 0x7d6e5a, roughness: 0.95 });
    const shore = new THREE.Mesh(shoreGeo, this.shoreMat);
    shore.position.y = -0.78;
    shore.receiveShadow = true;
    this.scene.add(shore);

    const islandGeo = new THREE.CylinderGeometry(
      WORLD_3D.ISLAND_RADIUS - 0.5,
      WORLD_3D.ISLAND_RADIUS + 0.5,
      0.8,
      56
    );
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0x564e47,
      roughness: 0.94,
    });
    const island = new THREE.Mesh(islandGeo, this.groundMat);
    island.position.y = -0.4;
    island.receiveShadow = true;
    this.scene.add(island);

    // Expanding green meadow disc around center tree
    this.meadowMat = new THREE.MeshStandardMaterial({
      color: 0x4ca662,
      roughness: 0.92,
      transparent: true,
      opacity: 0,
    });
    this.meadowRing = new THREE.Mesh(new THREE.CircleGeometry(1, 36), this.meadowMat);
    this.meadowRing.rotation.x = -Math.PI / 2;
    this.meadowRing.position.y = 0.008;
    this.meadowRing.receiveShadow = true;
    this.scene.add(this.meadowRing);

    // Decorative soil/meadow dirt patches around center meadow
    this.patchMat = new THREE.MeshStandardMaterial({ color: 0x48403a, roughness: 0.98 });
    const patches = [
      [10, -10, 4.4],
      [-8, 13, 4.0],
      [15, 11, 4.6],
      [-4, -18, 3.8],
      [20, -4, 4.2],
      [-26, 6, 4.5],
      [8, -24, 4.0],
    ];
    for (const [px, pz, pr] of patches) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(pr, 16), this.patchMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(px, 0.01, pz);
      disc.receiveShadow = true;
      this.scene.add(disc);
    }
  }

  buildWaterBodies() {
    this.lakeMat = new THREE.MeshStandardMaterial({
      color: 0x3584b0,
      emissive: 0x103c54,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.15,
    });
    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0xb8f0ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });

    const addWaterEllipse = (cx, cz, rx, rz, padsSpec) => {
      const rim = new THREE.Mesh(new THREE.CircleGeometry(1, 32), this.mats.shoreRim);
      rim.rotation.x = -Math.PI / 2;
      rim.scale.set(rx + 1.0, rz + 1.0, 1);
      rim.position.set(cx, 0.02, cz);
      rim.receiveShadow = true;
      this.scene.add(rim);

      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 32), this.lakeMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(rx, rz, 1);
      mesh.position.set(cx, 0.04, cz);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 28), this.rippleMat);
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(cx - 0.3, 0.052, cz);
      this.scene.add(ripple);

      for (const [ox, oz, sc] of padsSpec) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(sc, sc, 0.04, 10), this.mats.pad);
        pad.position.set(cx + ox, 0.055, cz + oz);
        pad.userData.baseY = 0.055;
        pad.userData.phase = cx + ox + oz;
        this.scene.add(pad);
        this.lilypads.push(pad);
      }

      return { ripple, rx, rz };
    };

    // 1. Main Lake near Tree
    this.mainRippleInfo = addWaterEllipse(
      WORLD_3D.LAKE_POS.x,
      WORLD_3D.LAKE_POS.z,
      WORLD_3D.LAKE_RADIUS_X,
      WORLD_3D.LAKE_RADIUS_Z,
      [
        [-2.2, -4.4, 0.62],
        [2.1, -3.0, 0.54],
        [1.8, 4.0, 0.66],
        [-2.0, 5.1, 0.52],
      ]
    );

    // 2. Second Small Pond (Crystal Pond in East Meadow)
    this.pondRippleInfo = addWaterEllipse(
      WORLD_3D.SECOND_POND.x,
      WORLD_3D.SECOND_POND.z,
      WORLD_3D.SECOND_POND.rx,
      WORLD_3D.SECOND_POND.rz,
      [
        [-1.3, -1.4, 0.48],
        [1.5, 1.3, 0.52],
      ]
    );
  }

  buildBiomesAndLandmarks() {
    this.buildDenseForest();
    this.buildRockyHill();
    this.buildMonsterSwamp();
    this.buildRuinedVillage();
  }

  buildDenseForest() {
    // Ground biome carpet
    this.forestGroundMat = new THREE.MeshStandardMaterial({ color: 0x324b33, roughness: 0.96 });
    const forestFloor = new THREE.Mesh(new THREE.CircleGeometry(24, 28), this.forestGroundMat);
    forestFloor.rotation.x = -Math.PI / 2;
    forestFloor.position.set(38, 0.012, -36);
    forestFloor.receiveShadow = true;
    this.scene.add(forestFloor);

    // Clustered forest trees leaving walkable glades and portal route
    const treeSpecs = [
      [26, -24, 3.8], [34, -22, 4.4], [44, -24, 4.1],
      [24, -36, 4.2], [33, -34, 4.9], [46, -33, 4.5],
      [29, -46, 4.6], [40, -47, 5.1], [49, -54, 4.0],
      [58, -30, 4.3], [62, -22, 3.9], [20, -48, 4.0],
    ];

    for (let i = 0; i < treeSpecs.length; i++) {
      const [tx, tz, height] = treeSpecs[i];
      const holder = new THREE.Group();
      holder.position.set(tx, 0, tz);
      holder.rotation.y = i * 1.37;

      const fallback = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.48, height * 0.42, 7),
        this.mats.forestTrunk
      );
      trunk.position.y = height * 0.21;
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(
        new THREE.ConeGeometry(height * 0.36, height * 0.55, 7),
        this.mats.forestLeaves
      );
      crown1.position.y = height * 0.56;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(
        new THREE.ConeGeometry(height * 0.26, height * 0.42, 7),
        this.mats.forestLeaves
      );
      crown2.position.y = height * 0.82;
      crown2.castShadow = true;
      fallback.add(trunk, crown1, crown2);
      holder.add(fallback);
      this.scene.add(holder);

      const glb = i % 3 === 0 ? '/models/Willow1.glb' : '/models/Tree3.glb';
      loadNormalizedModel(glb, { targetHeight: height }).then((m) => {
        if (!m) return;
        holder.remove(fallback);
        holder.add(m.wrapper);
      });

      this.colliders.circles.push({ x: tx, z: tz, radius: 0.72, kind: 'forest_tree' });
      this.registerCullable(holder, tx, tz, 64);
    }
  }

  buildRockyHill() {
    // Low-poly terraced hill discs (cosmetic ground step-ups, walkable except rock spires)
    const hillX = 40;
    const hillZ = 32;
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 0.14, 24), this.mats.hillStone);
    baseDisc.position.set(hillX, 0.04, hillZ);
    baseDisc.receiveShadow = true;
    this.scene.add(baseDisc);

    const midDisc = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 14.5, 0.18, 18), this.mats.cliff);
    midDisc.position.set(hillX + 2, 0.14, hillZ - 1);
    midDisc.receiveShadow = true;
    this.scene.add(midDisc);

    // Tall rock spires & crags framing Rocky Hill with wide central pass
    const crags = [
      [27, 26, 2.1], [35, 21, 1.8], [49, 24, 2.3],
      [29, 41, 1.9], [43, 44, 2.2], [58, 33, 2.0],
      [39, 31, 1.5], [46, 35, 1.6],
    ];
    for (let i = 0; i < crags.length; i++) {
      const [rx, rz, rad] = crags[i];
      const holder = new THREE.Group();
      holder.position.set(rx, 0.12, rz);
      holder.rotation.y = i * 0.9;

      const fallback = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), this.mats.cliff);
      fallback.scale.set(1.05, 1.25, 0.95);
      fallback.position.y = rad * 0.6;
      fallback.castShadow = true;
      fallback.receiveShadow = true;
      holder.add(fallback);
      this.scene.add(holder);

      const glb = i % 2 === 0 ? '/models/Rock1.glb' : '/models/Rock2.glb';
      loadNormalizedModel(glb, { targetHeight: rad * 2.05, tintColor: 0x625a52 }).then((m) => {
        if (!m) return;
        holder.remove(fallback);
        holder.add(m.wrapper);
      });

      this.colliders.circles.push({ x: rx, z: rz, radius: rad * 0.88, kind: 'rock' });
      this.registerCullable(holder, rx, rz, 64);
    }
  }

  buildMonsterSwamp() {
    this.swampFloorMat = new THREE.MeshStandardMaterial({ color: 0x353b2c, roughness: 0.97 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 28), this.swampFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-42, 0.012, -34);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Shallow murky swamp pools (decorative mire discs)
    for (const [px, pz, r] of [
      [-36, -28, 3.8],
      [-48, -33, 4.4],
      [-39, -44, 3.5],
      [-54, -24, 3.0],
    ]) {
      const mire = new THREE.Mesh(new THREE.CircleGeometry(r, 18), this.mats.swampPool);
      mire.rotation.x = -Math.PI / 2;
      mire.position.set(px, 0.022, pz);
      mire.receiveShadow = true;
      this.scene.add(mire);
    }

    // Dead twisted trees & stumps (circular colliders)
    const snags = [
      [-30, -34], [-43, -24], [-50, -40], [-33, -44], [-58, -32], [-44, -49],
    ];
    for (let i = 0; i < snags.length; i++) {
      const [sx, sz] = snags[i];
      const snag = new THREE.Group();
      snag.position.set(sx, 0, sz);
      snag.rotation.y = i * 1.25;

      const trunk = new THREE.Mesh(this.geos.stump, this.mats.deadWood);
      trunk.position.y = 1.2;
      trunk.rotation.z = 0.08 * (i % 2 === 0 ? 1 : -1);
      trunk.castShadow = true;
      snag.add(trunk);

      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.18, 1.35, 5),
        this.mats.deadWood
      );
      branch.position.set(0.42, 1.95, 0);
      branch.rotation.z = -0.85;
      branch.castShadow = true;
      snag.add(branch);

      this.scene.add(snag);
      this.colliders.circles.push({ x: sx, z: sz, radius: 0.65, kind: 'rock' });
      this.registerCullable(snag, sx, sz, WORLD_3D.CULL_DISTANCE);
    }
  }

  buildRuinedVillage() {
    // Stone plaza floor
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(19, 24), this.mats.ruinFloor);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(-38, 0.015, 36);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Axis-aligned broken stone walls forming open courtyards (with wide walkways between!)
    const walls = [
      { x: -42, z: 27, w: 7.5, d: 1.3, h: 2.3 },
      { x: -31, z: 28, w: 5.5, d: 1.3, h: 1.9 },
      { x: -46, z: 36, w: 1.3, d: 7.5, h: 2.4 },
      { x: -30, z: 39, w: 1.3, d: 6.2, h: 2.0 },
      { x: -38, z: 46, w: 8.0, d: 1.3, h: 2.1 },
    ];
    for (const w of walls) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w.w, w.h, w.d),
        this.mats.ruinStone
      );
      mesh.position.set(w.x, w.h / 2, w.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      this.colliders.boxes.push({
        x: w.x,
        z: w.z,
        halfW: w.w / 2,
        halfD: w.d / 2,
        height: w.h,
        kind: 'wall',
      });
    }

    // Broken pillars & crates inside courtyard
    const pillars = [
      [-38, 34, 1.0],
      [-35, 42, 0.85],
      [-42, 41, 0.9],
    ];
    for (const [px, pz, hScale] of pillars) {
      const p = new THREE.Mesh(this.geos.pillar, this.mats.ruinStone);
      p.scale.set(1, hScale, 1);
      p.position.set(px, 1.1 * hScale, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      this.scene.add(p);
      this.colliders.circles.push({ x: px, z: pz, radius: 0.6, kind: 'rock' });
      this.registerCullable(p, px, pz, WORLD_3D.CULL_DISTANCE);
    }

    const crates = [
      [-43.5, 32.5],
      [-43.5, 34.0],
      [-32.5, 33.2],
      [-40.5, 44.0],
    ];
    for (const [cx, cz] of crates) {
      const c = new THREE.Mesh(this.geos.crate, this.mats.crateWood);
      c.position.set(cx, 0.48, cz);
      c.rotation.y = cx * 0.35;
      c.castShadow = true;
      c.receiveShadow = true;
      this.scene.add(c);
      this.colliders.circles.push({ x: cx, z: cz, radius: 0.65, kind: 'rock' });
      this.registerCullable(c, cx, cz, 46);
    }
  }

  buildNaturalBoundary() {
    // Segmented outer cliff bluffs + perimeter boulders circling the island edge (r ≈ 78.5..81)
    const totalCliffs = 36;
    const portalAngles = WORLD_3D.PORTALS.map((p) => Math.atan2(p.z, p.x));
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x2679a6,
      emissive: 0x0b2f45,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });

    for (let i = 0; i < totalCliffs; i++) {
      const ang = (Math.PI * 2 * i) / totalCliffs;
      // Check proximity to portals so gateways stay visually clean
      const nearPortal = portalAngles.some((pa) => {
        let diff = Math.abs(ang - pa);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        return diff < 0.16;
      });
      if (nearPortal) continue;

      const r = WORLD_3D.ISLAND_SAFE_RADIUS + 2.2 + (i % 3) * 0.7;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const w = 8.2;
      const h = 4.2 + (i % 4) * 1.1;
      const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.55, 0), this.mats.cliff);
      cliff.scale.set(1.3, h / 4.2, 0.9);
      cliff.position.set(cx, h * 0.32, cz);
      cliff.rotation.set(0.1 * (i % 2), -ang + Math.PI / 2, 0.08);
      cliff.castShadow = true;
      cliff.receiveShadow = true;
      this.scene.add(cliff);

      this.colliders.circles.push({ x: cx, z: cz, radius: 3.4, kind: 'cliff' });
    }

    // Two coastal boundary river bands curving inside N & S rim (natural water walls)
    const addRiverArc = (radius, startAng, endAng, segs) => {
      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs;
        const ang = THREE.MathUtils.lerp(startAng, endAng, t);
        const rx = Math.cos(ang) * radius;
        const rz = Math.sin(ang) * radius;
        const seg = new THREE.Mesh(new THREE.CircleGeometry(4.2, 12), riverMat);
        seg.rotation.x = -Math.PI / 2;
        seg.scale.set(1.4, 0.85, 1);
        seg.rotation.z = -ang;
        seg.position.set(rx, 0.032, rz);
        this.scene.add(seg);
        this.colliders.circles.push({ x: rx, z: rz, radius: 3.2, kind: 'cliff' });
      }
    };
    // North canyon river & South boundary river (kept clear of portals)
    addRiverArc(75.5, -Math.PI * 0.62, -Math.PI * 0.38, 7);
    addRiverArc(75.5, Math.PI * 0.38, Math.PI * 0.62, 7);
  }

  buildPortals() {
    for (const p of WORLD_3D.PORTALS) {
      const group = new THREE.Group();
      group.position.set(p.x, 0, p.z);
      // Face toward center Sacred Tree (0, 0)
      const faceCenter = Math.atan2(-p.x, -p.z);
      group.rotation.y = faceCenter;

      // Ground dark summoning circle
      const baseMat = new THREE.MeshBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      });
      const baseDisc = new THREE.Mesh(new THREE.RingGeometry(1.1, 2.3, 24), baseMat);
      baseDisc.rotation.x = -Math.PI / 2;
      baseDisc.position.y = 0.04;
      group.add(baseDisc);

      // Twin obsidian/stone arch pillars flanking the portal
      for (const sx of [-1.55, 1.55]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.6, 0.7), this.mats.cliff);
        pil.position.set(sx, 1.8, 0);
        pil.castShadow = true;
        group.add(pil);

        const worldOffX = p.x + Math.cos(faceCenter) * sx;
        const worldOffZ = p.z - Math.sin(faceCenter) * sx;
        this.colliders.circles.push({ x: worldOffX, z: worldOffZ, radius: 0.48, kind: 'rock' });
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.65, 0.85), this.mats.cliff);
      lintel.position.set(0, 3.7, 0);
      lintel.castShadow = true;
      group.add(lintel);

      // Glowing vortex torus inside archway
      const vortexMat = new THREE.MeshBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.85,
      });
      const vortex = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.14, 10, 24), vortexMat);
      vortex.position.set(0, 1.85, 0);
      group.add(vortex);

      // Vertical sky beacon visible across open map when portal is active
      const beamMat = new THREE.MeshBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 22, 12, 1, true), beamMat);
      beam.position.set(0, 11.0, 0);
      group.add(beam);

      this.scene.add(group);
      this.portalVisuals.push({
        id: p.id,
        group,
        vortex,
        vortexMat,
        baseMat,
        beam,
        beamMat,
      });
    }
  }

  setActivePortals(portalIds = []) {
    this.activePortalIds = new Set(portalIds);
  }

  buildRocksAndGrass() {
    // Distributed rocks across outer meadow and pathways
    const rockSpecs = [
      [-8, -20, 1.2], [11, -18, 1.25], [22, -12, 1.3], [21, 14, 1.2],
      [6, 22, 1.25], [-12, 20, 1.2], [-27, 15, 1.15], [-26, -15, 1.1],
      [-5, -48, 1.4], [14, -56, 1.35], [-10, 52, 1.35], [16, 56, 1.4],
      [-60, 4, 1.5], [60, -8, 1.4],
    ];

    for (let rIdx = 0; rIdx < rockSpecs.length; rIdx++) {
      const [rx, rz, rad] = rockSpecs[rIdx];
      const holder = new THREE.Group();
      holder.position.set(rx, 0, rz);
      holder.rotation.y = rx * 0.4 + rz * 0.7;

      const fallbackRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), this.mats.rock);
      fallbackRock.scale.set(1.1, 0.78, 1.0);
      fallbackRock.position.y = rad * 0.42;
      fallbackRock.rotation.set(rx * 0.4, 0, 0.2);
      fallbackRock.castShadow = true;
      fallbackRock.receiveShadow = true;
      holder.add(fallbackRock);
      this.scene.add(holder);

      const modelPath = rIdx % 2 === 0 ? '/models/Rock1.glb' : '/models/Rock2.glb';
      loadNormalizedModel(modelPath, { targetHeight: rad * 1.4, tintColor: 0x726b64 }).then((m) => {
        if (!m) return;
        holder.remove(fallbackRock);
        holder.add(m.wrapper);
      });

      this.colliders.circles.push({ x: rx, z: rz, radius: rad * 0.9, kind: 'rock' });
      this.registerCullable(holder, rx, rz, WORLD_3D.CULL_DISTANCE);
    }

    // Spread reused grass & bushes across meadow & biomes
    const tuftPositions = [
      [-3, -13], [9, -12], [18, -5], [16, 10], [8, 17], [-6, 16], [-18, 14], [-18, -14],
      [4, -8], [11, 5], [-5, 7], [13, -6], [-10, -8],
      [27, -28], [39, -31], [44, -40], [32, -41], [50, -37],
      [34, 14], [46, 20], [28, 34], [51, 39],
      [-28, -28], [-39, -22], [-46, -37], [-34, -48],
      [-28, 28], [-35, 32], [-41, 40], [-31, 47],
      [0, -34], [6, -42], [-6, 36], [12, 42], [-26, 2], [25, -2],
    ];

    for (let idx = 0; idx < tuftPositions.length; idx++) {
      const [gx, gz] = tuftPositions[idx];
      const tuft = new THREE.Group();
      tuft.position.set(gx, 0, gz);
      const fallbackGroup = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(this.geos.grassBlade, this.mats.grass);
        blade.position.set((i - 1) * 0.16, 0.26, (i % 2) * 0.12);
        blade.rotation.z = (i - 1) * 0.24;
        blade.castShadow = true;
        fallbackGroup.add(blade);
      }
      tuft.add(fallbackGroup);

      const propPath = idx % 3 === 0 ? '/models/Bush1.glb' : '/models/Grass1.glb';
      const propHeight = idx % 3 === 0 ? 1.05 : 0.72;
      loadNormalizedModel(propPath, { targetHeight: propHeight }).then((m) => {
        if (!m) return;
        tuft.remove(fallbackGroup);
        m.wrapper.rotation.y = idx * 1.1;
        tuft.add(m.wrapper);
        this.bushModels.push(m);
      });

      const flowerCol = idx % 2 === 0 ? 0xffd166 : 0xff9ff3;
      const flower = new THREE.Mesh(
        this.geos.flower,
        new THREE.MeshStandardMaterial({ color: flowerCol, roughness: 0.6 })
      );
      flower.position.set(0, 0.56, 0);
      flower.visible = false;
      tuft.add(flower);
      this.flowerHeads.push(flower);

      this.scene.add(tuft);
      this.grassTufts.push(tuft);
      this.registerCullable(tuft, gx, gz, WORLD_3D.CULL_DISTANCE);
    }
  }

  buildAmbientMotes() {
    const count = 88;
    const positions = new Float32Array(count * 3);
    this.moteSeeds = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * (WORLD_3D.ISLAND_SAFE_RADIUS - 6);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = 0.7 + Math.random() * 4.0;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteSeeds.push({ x, y, z, phase: Math.random() * 6.28, speed: 0.4 + Math.random() * 0.6 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ambientMoteMat = new THREE.PointsMaterial({
      color: 0xd8c39a,
      size: 0.28,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ambientMotes = new THREE.Points(geo, this.ambientMoteMat);
    this.scene.add(this.ambientMotes);
  }

  setTreeRadius(radius) {
    const treeCollider = this.colliders.circles.find((c) => c.kind === 'tree');
    if (treeCollider) {
      treeCollider.radius = Math.max(0.7, radius);
    }
  }

  setGreenProgress(stageNumber) {
    const totalStages = 6;
    const t = THREE.MathUtils.clamp((stageNumber - 1) / (totalStages - 1), 0, 1);

    const dryGround = new THREE.Color(0x564e47);
    const greenGround = new THREE.Color(0x3a8448);
    this.groundMat.color.copy(dryGround).lerp(greenGround, t);

    const dryPatch = new THREE.Color(0x48403a);
    const greenPatch = new THREE.Color(0x4fa85e);
    this.patchMat.color.copy(dryPatch).lerp(greenPatch, t);

    const dryGrass = new THREE.Color(0x73634c);
    const lushGrass = new THREE.Color(0x5cc458);
    this.mats.grass.color.copy(dryGrass).lerp(lushGrass, t);

    const dryLake = new THREE.Color(0x357496);
    const brightLake = new THREE.Color(0x289ce0);
    this.lakeMat.color.copy(dryLake).lerp(brightLake, t);

    const drySky = new THREE.Color(0x4f4944);
    const brightSky = new THREE.Color(0x6e9c80);
    const sky = drySky.lerp(brightSky, t);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.scene.fog.density = THREE.MathUtils.lerp(0.0092, 0.0052, t);

    this.sunLight.intensity = THREE.MathUtils.lerp(1.48, 1.8, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 1.08, t);

    if (t > 0) {
      const r = 6 + t * 24;
      this.meadowRing.scale.set(r, r, 1);
      this.meadowMat.opacity = 0.25 + t * 0.35;
    } else {
      this.meadowMat.opacity = 0;
    }

    const showFlowers = stageNumber >= 3;
    for (const f of this.flowerHeads) {
      f.visible = showFlowers;
    }

    for (const pad of this.lilypads) {
      pad.visible = stageNumber >= 2;
    }

    if (this.ambientMoteMat) {
      const dryMote = new THREE.Color(0xc4b08e);
      const magicMote = new THREE.Color(stageNumber >= 5 ? 0xffe066 : 0xb8f2b6);
      this.ambientMoteMat.color.copy(dryMote).lerp(magicMote, t);
      this.ambientMoteMat.opacity = 0.4 + t * 0.45;
      this.ambientMoteMat.size = 0.25 + t * 0.16;
    }
  }

  update(dt, heroX = 0, heroZ = 0) {
    this.elapsed += dt;

    // Follow-hero crisp shadow frustum
    this.sunLight.target.position.set(heroX, 0, heroZ);
    this.sunLight.position.set(heroX + 20, 34, heroZ + 22);
    this.sunLight.target.updateMatrixWorld();

    // Distance culling for decorative details
    for (const item of this.cullables) {
      const dx = item.x - heroX;
      const dz = item.z - heroZ;
      item.obj.visible = dx * dx + dz * dz <= item.maxDistSq;
    }

    // Water ripples
    const rp = (this.elapsed * 0.55) % 1;
    for (const info of [this.mainRippleInfo, this.pondRippleInfo]) {
      if (!info) continue;
      info.ripple.scale.set(info.rx * (0.35 + rp * 0.7), info.rz * (0.35 + rp * 0.7), 1);
    }
    this.rippleMat.opacity = (1 - rp) * 0.38;

    for (const pad of this.lilypads) {
      if (pad.visible) {
        pad.position.y = pad.userData.baseY + Math.sin(this.elapsed * 1.9 + pad.userData.phase) * 0.018;
      }
    }

    // Animate edge portals (spin & intensify when wave spawns from portal)
    for (const pv of this.portalVisuals) {
      const isActive = this.activePortalIds.has(pv.id);
      pv.vortex.rotation.z += dt * (isActive ? 3.2 : 1.1);
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4.5);
      pv.vortexMat.opacity = isActive ? 0.8 + pulse * 0.2 : 0.42;
      pv.beamMat.opacity = isActive ? 0.22 + pulse * 0.16 : 0.05;
      pv.baseMat.opacity = isActive ? 0.48 + pulse * 0.22 : 0.22;
    }

    if (this.ambientMotes && this.moteSeeds) {
      const attr = this.ambientMotes.geometry.getAttribute('position');
      for (let i = 0; i < this.moteSeeds.length; i++) {
        const s = this.moteSeeds[i];
        const t = this.elapsed * s.speed + s.phase;
        attr.setXYZ(
          i,
          s.x + Math.sin(t * 0.8) * 0.6,
          s.y + Math.sin(t * 1.3) * 0.35,
          s.z + Math.cos(t * 0.7) * 0.6
        );
      }
      attr.needsUpdate = true;
    }
  }
}
