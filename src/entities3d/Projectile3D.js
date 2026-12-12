import * as THREE from 'three';
import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * 3D projectile fired along camera aim direction or from Stage 4+ Tree Defences:
 * - 'bullet': golden Gun spirit shot
 * - 'fireball': blazing Fire Staff orb with AoE splash & burn DoT
 * - 'thorn': glowing emerald thorn dart fired automatically by Big+ Tree
 */
export class Projectile3D {
  constructor(scene, x, y, z, dir, speed, damage, maxRange, knockback, opts = {}) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.z = z;
    const norm = dir.clone().normalize();
    this.vx = norm.x * speed;
    this.vy = norm.y * speed;
    this.vz = norm.z * speed;
    this.damage = damage;
    this.maxRange = maxRange;
    this.knockback = knockback;
    this.kind = opts.kind || 'bullet';
    this.aoeRadius = opts.aoeRadius || 0;
    this.burnDps = opts.burnDps || 0;
    this.burnDuration = opts.burnDuration || 0;
    this.fromTree = Boolean(opts.fromTree);
    this.distance = 0;
    this.radius = this.kind === 'fireball' ? 0.36 : 0.28;
    this.alive = true;
    this.age = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, y, z);

    const isFire = this.kind === 'fireball';
    const isThorn = this.kind === 'thorn';
    const coreColor = isFire ? 0xff7b29 : isThorn ? 0x8be072 : 0xfff3a1;
    const trailColor = isFire ? 0xff4500 : isThorn ? 0x4ca662 : 0xffc34d;
    const haloColor = isFire ? 0xffa502 : isThorn ? 0xb8f2b6 : 0xffe066;

    this.coreMesh = new THREE.Mesh(
      isThorn ? new THREE.ConeGeometry(0.14, 0.56, 5) : new THREE.SphereGeometry(isFire ? 0.28 : 0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: coreColor })
    );
    if (isThorn) this.coreMesh.rotation.x = Math.PI / 2;
    this.group.add(this.coreMesh);

    const trailLen = isFire ? 2.1 : isThorn ? 1.2 : 1.65;
    const trailGeo = new THREE.ConeGeometry(isFire ? 0.22 : 0.13, trailLen, 6);
    trailGeo.translate(0, -trailLen * 0.5, 0);
    trailGeo.rotateX(Math.PI / 2);
    this.trailMesh = new THREE.Mesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        color: trailColor,
        transparent: true,
        opacity: isFire ? 0.8 : 0.72,
        depthWrite: false,
      })
    );
    this.group.add(this.trailMesh);

    this.haloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isFire ? 0.45 : 0.3, 8, 8),
      new THREE.MeshBasicMaterial({
        color: haloColor,
        transparent: true,
        opacity: isFire ? 0.42 : 0.32,
        depthWrite: false,
      })
    );
    this.group.add(this.haloMesh);

    this.group.lookAt(x + norm.x * 4, y + norm.y * 4, z + norm.z * 4);
    scene.add(this.group);
  }

  update(dt) {
    if (!this.alive) return;
    this.age += dt;
    const sx = this.vx * dt;
    const sy = this.vy * dt;
    const sz = this.vz * dt;
    this.x += sx;
    this.y = Math.max(0.25, this.y + sy);
    this.z += sz;
    this.distance += Math.hypot(sx, sy, sz);
    this.group.position.set(this.x, this.y, this.z);
    if (this.kind === 'fireball') {
      this.group.rotation.z += dt * 9;
    }

    if (
      this.distance >= this.maxRange ||
      Math.hypot(this.x, this.z) > WORLD_3D.ISLAND_RADIUS + 6 ||
      this.y > 18
    ) {
      this.alive = false;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
