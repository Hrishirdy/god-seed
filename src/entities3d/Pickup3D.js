import * as THREE from 'three';
import { loadNormalizedModel } from '../world/ModelLoader3D.js';

/**
 * 3D world pickups: spinning Gold Coin, glowing Fire Aura crystal, and Healing Fruit.
 */
export class Pickup3D {
  constructor(scene, x, z, type, value = 1) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.type = type; // 'coin' | 'aura' | 'fruit'
    this.value = value;
    this.radius = 0.45;
    this.alive = true;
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

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vx *= Math.pow(0.01, dt);
    this.vz *= Math.pow(0.01, dt);

    const dx = hero.x - this.x;
    const dz = hero.z - this.z;
    const dist = Math.hypot(dx, dz);

    const canCollect = this.type !== 'fruit' || hero.hp < hero.maxHp;
    if (canCollect && dist < magnetRadius && dist > 0.05) {
      const pull = 12.5;
      this.x += (dx / dist) * pull * dt;
      this.z += (dz / dist) * pull * dt;
    }

    this.group.position.set(this.x, 0, this.z);
    if (this.visual) {
      this.visual.rotation.y += dt * 3.2;
      this.visual.position.y = (this.type === 'aura' ? 0.58 : 0.4) + Math.sin(this.age * 4.5) * 0.1;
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
      if (o.material) o.material.dispose();
    });
  }
}
