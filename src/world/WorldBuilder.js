import * as THREE from 'three';
import { WORLD_3D } from '../world/WorldConfig.js';
import { loadNormalizedModel } from './ModelLoader3D.js';

/**
 * Builds the 3D fantasy island world: ocean, sloped dry-to-green island,
 * animated lake with lilypads, rocks, grass tufts & wildflowers,
 * warm lighting, soft shadows, and progressive stage fog/sky.
 */
export class WorldBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = {
      lake: {
        x: WORLD_3D.LAKE_POS.x,
        z: WORLD_3D.LAKE_POS.z,
        rx: WORLD_3D.LAKE_RADIUS_X,
        rz: WORLD_3D.LAKE_RADIUS_Z,
      },
      circles: [
        {
          x: WORLD_3D.TREE_POS.x,
          z: WORLD_3D.TREE_POS.z,
          radius: 0.75,
          kind: 'tree',
        },
      ],
    };
    this.elapsed = 0;
    this.grassTufts = [];
    this.flowerHeads = [];
    this.lilypads = [];
    this.bushModels = [];

    this.setupLightingAndFog();
    this.buildOceanAndIsland();
    this.buildLake();
    this.buildRocksAndGrass();
    this.buildAmbientMotes();
    this.setGreenProgress(1);
  }

  setupLightingAndFog() {
    this.skyColor = new THREE.Color(0x4f4944);
    this.scene.background = this.skyColor.clone();
    this.scene.fog = new THREE.FogExp2(0x4f4944, 0.015);

    this.hemiLight = new THREE.HemisphereLight(0xe6dfd5, 0x52483f, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.45);
    this.sunLight.position.set(14, 24, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  buildOceanAndIsland() {
    // Surrounding ocean water
    const oceanGeo = new THREE.PlaneGeometry(180, 180, 24, 24);
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: 0x265470,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.ocean = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.65;
    this.ocean.receiveShadow = true;
    this.scene.add(this.ocean);

    // Sandy coastal ring (below island top so it rings the shore)
    const shoreGeo = new THREE.CylinderGeometry(
      WORLD_3D.ISLAND_RADIUS + 0.6,
      WORLD_3D.ISLAND_RADIUS + 2.5,
      1.1,
      40
    );
    this.shoreMat = new THREE.MeshStandardMaterial({ color: 0x7d6e5a, roughness: 0.95 });
    const shore = new THREE.Mesh(shoreGeo, this.shoreMat);
    shore.position.y = -0.68;
    shore.receiveShadow = true;
    this.scene.add(shore);

    // Main flat island terrain
    const islandGeo = new THREE.CylinderGeometry(
      WORLD_3D.ISLAND_RADIUS - 0.5,
      WORLD_3D.ISLAND_RADIUS + 0.2,
      0.7,
      40
    );
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0x564e47,
      roughness: 0.94,
    });
    const island = new THREE.Mesh(islandGeo, this.groundMat);
    island.position.y = -0.35;
    island.receiveShadow = true;
    this.scene.add(island);

    // Meadow glow disc around center tree (expands with stage)
    this.meadowMat = new THREE.MeshStandardMaterial({
      color: 0x4ca662,
      roughness: 0.92,
      transparent: true,
      opacity: 0,
    });
    this.meadowRing = new THREE.Mesh(new THREE.CircleGeometry(1, 32), this.meadowMat);
    this.meadowRing.rotation.x = -Math.PI / 2;
    this.meadowRing.position.y = 0.006;
    this.meadowRing.receiveShadow = true;
    this.scene.add(this.meadowRing);

    // Subtle dirt/grass patch discs
    this.patchMat = new THREE.MeshStandardMaterial({ color: 0x48403a, roughness: 0.98 });
    const patches = [
      [6, -6, 3.2],
      [-5, 9, 2.8],
      [9, 7, 3.5],
      [-2, -10, 2.6],
      [13, -1, 3.0],
    ];
    for (const [px, pz, pr] of patches) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(pr, 16), this.patchMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(px, 0.01, pz);
      disc.receiveShadow = true;
      this.scene.add(disc);
    }
  }

  buildLake() {
    const { x, z } = WORLD_3D.LAKE_POS;
    const { LAKE_RADIUS_X: rx, LAKE_RADIUS_Z: rz } = WORLD_3D;

    const rim = new THREE.Mesh(
      new THREE.CircleGeometry(1, 32),
      new THREE.MeshStandardMaterial({ color: 0x7d6e5a, roughness: 0.95 })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(rx + 0.85, rz + 0.85, 1);
    rim.position.set(x, 0.02, z);
    rim.receiveShadow = true;
    this.scene.add(rim);

    this.lakeMat = new THREE.MeshStandardMaterial({
      color: 0x3584b0,
      emissive: 0x103c54,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.15,
    });
    this.lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 32), this.lakeMat);
    this.lakeMesh.rotation.x = -Math.PI / 2;
    this.lakeMesh.scale.set(rx, rz, 1);
    this.lakeMesh.position.set(x, 0.04, z);
    this.lakeMesh.receiveShadow = true;
    this.scene.add(this.lakeMesh);

    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0xb8f0ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 28), this.rippleMat);
    this.rippleRing.rotation.x = -Math.PI / 2;
    this.rippleRing.position.set(x - 0.5, 0.052, z);
    this.scene.add(this.rippleRing);

    // Floating lilypads inside the lake (brighter in greener stages)
    const padMat = new THREE.MeshStandardMaterial({ color: 0x4ea854, roughness: 0.7 });
    for (const [lx, lz, sc] of [
      [x - 1.8, z - 3.6, 0.55],
      [x + 1.6, z - 2.4, 0.48],
      [x + 1.4, z + 3.2, 0.6],
      [x - 1.5, z + 4.1, 0.46],
    ]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(sc, sc, 0.04, 10), padMat);
      pad.position.set(lx, 0.055, lz);
      pad.userData.baseY = 0.055;
      pad.userData.phase = lx + lz;
      this.scene.add(pad);
      this.lilypads.push(pad);
    }
  }

  buildRocksAndGrass() {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x726b64,
      roughness: 0.9,
      flatShading: true,
    });
    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0x73634c,
      roughness: 0.92,
      flatShading: true,
    });

    const rockSpecs = [
      [-6.5, -13.5, 1.15],
      [5.5, -14.0, 1.25],
      [14.5, -8.5, 1.3],
      [16.2, 2.5, 1.1],
      [13.0, 12.2, 1.25],
      [2.5, 15.6, 1.15],
      [-7.5, 14.5, 1.2],
      [-17.0, 9.2, 1.05],
      [-16.8, -9.8, 1.0],
    ];

    for (let rIdx = 0; rIdx < rockSpecs.length; rIdx++) {
      const [rx, rz, rad] = rockSpecs[rIdx];
      const holder = new THREE.Group();
      holder.position.set(rx, 0, rz);
      holder.rotation.y = rx * 0.4 + rz * 0.7;

      const fallbackRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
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

      this.colliders.circles.push({
        x: rx,
        z: rz,
        radius: rad * 0.92,
        kind: 'rock',
      });
    }

    const tuftPositions = [
      [-3, -13], [9, -12], [15, -3], [14, 8], [7, 14], [-4, 14], [-14, 11], [-14, -11],
      [3, -8], [8, 4], [-5, 6], [10, -5], [-8, -6],
    ];
    for (let idx = 0; idx < tuftPositions.length; idx++) {
      const [gx, gz] = tuftPositions[idx];
      const tuft = new THREE.Group();
      tuft.position.set(gx, 0, gz);
      const fallbackGroup = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), this.grassMat);
        blade.position.set((i - 1) * 0.16, 0.26, (i % 2) * 0.12);
        blade.rotation.z = (i - 1) * 0.24;
        blade.castShadow = true;
        fallbackGroup.add(blade);
      }
      tuft.add(fallbackGroup);

      // Enhance alternating props with Quaternius CC0 Grass1 & Bush1 models
      const propPath = idx % 3 === 0 ? '/models/Bush1.glb' : '/models/Grass1.glb';
      const propHeight = idx % 3 === 0 ? 0.95 : 0.65;
      loadNormalizedModel(propPath, { targetHeight: propHeight }).then((m) => {
        if (!m) return;
        tuft.remove(fallbackGroup);
        m.wrapper.rotation.y = idx * 1.1;
        tuft.add(m.wrapper);
        this.bushModels.push(m);
      });

      // Wildflower bud (hidden until Stage 3+)
      const flowerCol = idx % 2 === 0 ? 0xffd166 : 0xff9ff3;
      const flower = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({ color: flowerCol, roughness: 0.6 })
      );
      flower.position.set(0, 0.56, 0);
      flower.visible = false;
      tuft.add(flower);
      this.flowerHeads.push(flower);

      this.scene.add(tuft);
      this.grassTufts.push(tuft);
    }
  }

  buildAmbientMotes() {
    const count = 32;
    const positions = new Float32Array(count * 3);
    this.moteSeeds = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 2 + Math.random() * 17;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = 0.6 + Math.random() * 3.4;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteSeeds.push({ x, y, z, phase: Math.random() * 6.28, speed: 0.4 + Math.random() * 0.6 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ambientMoteMat = new THREE.PointsMaterial({
      color: 0xd8c39a,
      size: 0.22,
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

  /**
   * Smoothly transforms island terrain, grass, lake, lighting, and fog
   * from dry grey (Stage 1) to vibrant emerald fantasy (Stage 5).
   */
  setGreenProgress(stageNumber) {
    const t = THREE.MathUtils.clamp((stageNumber - 1) / 4, 0, 1);

    const dryGround = new THREE.Color(0x564e47);
    const greenGround = new THREE.Color(0x3a8448);
    this.groundMat.color.copy(dryGround).lerp(greenGround, t);

    const dryPatch = new THREE.Color(0x48403a);
    const greenPatch = new THREE.Color(0x4fa85e);
    this.patchMat.color.copy(dryPatch).lerp(greenPatch, t);

    const dryGrass = new THREE.Color(0x73634c);
    const lushGrass = new THREE.Color(0x5cc458);
    this.grassMat.color.copy(dryGrass).lerp(lushGrass, t);

    const dryLake = new THREE.Color(0x357496);
    const brightLake = new THREE.Color(0x289ce0);
    this.lakeMat.color.copy(dryLake).lerp(brightLake, t);

    const drySky = new THREE.Color(0x4f4944);
    const brightSky = new THREE.Color(0x6e9c80);
    const sky = drySky.lerp(brightSky, t);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.scene.fog.density = THREE.MathUtils.lerp(0.015, 0.0085, t);

    this.sunLight.intensity = THREE.MathUtils.lerp(1.45, 1.75, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 1.05, t);

    // Expanding center meadow ring
    if (t > 0) {
      const r = 4 + t * 15;
      this.meadowRing.scale.set(r, r, 1);
      this.meadowMat.opacity = 0.25 + t * 0.35;
    } else {
      this.meadowMat.opacity = 0;
    }

    // Wildflowers appear in Stage 3+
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
      this.ambientMoteMat.size = 0.2 + t * 0.14;
    }
  }

  update(dt) {
    this.elapsed += dt;

    const rp = (this.elapsed * 0.55) % 1;
    const scaleX = WORLD_3D.LAKE_RADIUS_X * (0.35 + rp * 0.7);
    const scaleZ = WORLD_3D.LAKE_RADIUS_Z * (0.35 + rp * 0.7);
    this.rippleRing.scale.set(scaleX, scaleZ, 1);
    this.rippleMat.opacity = (1 - rp) * 0.38;

    for (const pad of this.lilypads) {
      if (pad.visible) {
        pad.position.y = pad.userData.baseY + Math.sin(this.elapsed * 1.9 + pad.userData.phase) * 0.018;
      }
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
