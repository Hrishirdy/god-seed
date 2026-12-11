import * as THREE from 'three';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';

/**
 * 3D world pickups: Gold Coin, Fire Aura crystal, Healing Fruit,
 * and glowing temporary Buff drops (Heart Fruit, Rage Orb, Swift Wind).
 */
export class Pickup3D {
  constructor(scene, x, z, type, value = 1, lifetimeSec = 0) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.type = type; // 'coin' | 'aura' | 'fruit' | 'heart' | 'rage' | 'swift'
    this.value = value;
    this.lifetimeSec = lifetimeSec;
    this.radius = 0.45;
    this.alive = true;
    this.expired = false;
    this.age = 0;

    const a = Math.random() * Math.PI * 2;
    const spd = type === 'fruit' ? 0 : 1.6 + Math.random() * 1.4;
    this.vx = Math.cos(a) * spd;
    this.vz = Math.sin(a) * spd;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);

    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.025;
    this.group.add(sh);

    if (type === 'coin') {
      this.visual = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0x9e6a08,
          emissiveIntensity: 0.35,
          metalness: 0.45,
          roughness: 0.3,
        })
      );
      this.visual.rotation.z = Math.PI / 2;
      this.visual.position.y = 0.42;
      this.visual.castShadow = true;
      this.group.add(this.visual);
      loadNormalizedModel('/models/Coin.glb', { targetHeight: 0.62 }).then((m) => {
        if (!m || !this.alive) return;
        this.group.remove(this.visual);
        this.visual = m.wrapper;
        this.visual.position.y = 0.25;
        this.group.add(this.visual);
      });
    } else if (type === 'aura') {
      this.visual = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff7b54,
          emissive: 0xff5400,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      );
      this.visual.position.y = 0.58;
      this.visual.castShadow = true;
      this.group.add(this.visual);
    } else if (type === 'heart' || type === 'rage' || type === 'swift') {
      const buffColors = {
        heart: { main: 0x52d17c, emissive: 0x2ecc71 },
        rage: { main: 0xff4757, emissive: 0xc0392b },
        swift: { main: 0x4cc9f0, emissive: 0x0096c7 },
      };
      const palette = buffColors[type];
      this.glowRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.62, 20),
        new THREE.MeshBasicMaterial({
          color: palette.main,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.glowRing.rotation.x = -Math.PI / 2;
      this.glowRing.position.y = 0.04;
      this.group.add(this.glowRing);

      this.visual = new THREE.Group();
      this.visual.position.y = 0.56;
      if (type === 'heart') {
        const orb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({
            color: palette.main,
            emissive: palette.emissive,
            emissiveIntensity: 0.65,
            roughness: 0.3,
          })
        );
        const leaf = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.24, 5),
          new THREE.MeshStandardMaterial({ color: 0xb8f2b6, emissive: 0x4ca662, emissiveIntensity: 0.4 })
        );
        leaf.position.set(0.06, 0.34, 0);
        leaf.rotation.z = -0.35;
        orb.castShadow = true;
        this.visual.add(orb, leaf);
      } else if (type === 'rage') {
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.35, 0),
          new THREE.MeshStandardMaterial({
            color: palette.main,
            emissive: palette.emissive,
            emissiveIntensity: 0.8,
            roughness: 0.22,
          })
        );
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.44, 0.05, 6, 16),
          new THREE.MeshBasicMaterial({ color: 0xffa502 })
        );
        halo.rotation.x = Math.PI / 3;
        orb.castShadow = true;
        this.visual.add(orb, halo);
      } else {
        const orb = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({
            color: palette.main,
            emissive: palette.emissive,
            emissiveIntensity: 0.72,
            roughness: 0.2,
          })
        );
        const wingRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.045, 6, 18),
          new THREE.MeshBasicMaterial({ color: 0x90e0ef })
        );
        wingRing.rotation.x = -Math.PI / 2.6;
        orb.castShadow = true;
        this.visual.add(orb, wingRing);
      }
      this.group.add(this.visual);
    } else {
      this.visual = new THREE.Group();
      this.visual.position.y = 0.36;
      const apple = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xff595e, emissive: 0x701418, emissiveIntensity: 0.3 })
      );
      apple.castShadow = true;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.26, 5),
        new THREE.MeshStandardMaterial({ color: 0x8ac926 })
      );
      leaf.position.set(0.08, 0.3, 0);
      leaf.rotation.z = -0.5;
      this.visual.add(apple, leaf);
      this.group.add(this.visual);
      loadNormalizedModel('/models/Fruit.glb', { targetHeight: 0.65 }).then((m) => {
        if (!m || !this.alive) return;
        this.group.remove(this.visual);
        this.visual = m.wrapper;
        this.visual.position.y = 0.2;
        this.group.add(this.visual);
      });
    }

    scene.add(this.group);
  }

  update(dt, hero, magnetRadius) {
    if (!this.alive) return false;
    this.age += dt;

    if (this.lifetimeSec > 0) {
      const remaining = this.lifetimeSec - this.age;
      if (remaining <= 0) {
        this.alive = false;
        this.expired = true;
        return false;
      }
      // Blink clearly during the final 3 seconds before vanishing
      if (remaining <= 3.0) {
        this.group.visible = Math.sin(this.age * 18) > -0.15;
      }
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vx *= Math.pow(0.01, dt);
    this.vz *= Math.pow(0.01, dt);

    const dx = hero.x - this.x;
    const dz = hero.z - this.z;
    const dist = Math.hypot(dx, dz);

    const needsHeal = this.type === 'fruit' || this.type === 'heart';
    const canCollect = !needsHeal || hero.hp < hero.maxHp;
    if (canCollect && dist < magnetRadius && dist > 0.05) {
      const pull = 12.5;
      this.x += (dx / dist) * pull * dt;
      this.z += (dz / dist) * pull * dt;
    }

    this.group.position.set(this.x, 0, this.z);
    if (this.visual) {
      this.visual.rotation.y += dt * 3.2;
      const baseY = this.type === 'aura' || this.type === 'heart' || this.type === 'rage' || this.type === 'swift' ? 0.58 : 0.4;
      this.visual.position.y = baseY + Math.sin(this.age * 4.5) * 0.1;
    }
    if (this.glowRing) {
      const pulse = 1 + Math.sin(this.age * 5.2) * 0.14;
      this.glowRing.scale.setScalar(pulse);
    }

    if (dist <= hero.radius + this.radius + 0.18) {
      if (!canCollect) return false;
      this.alive = false;
      return true;
    }
    return false;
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
