import * as THREE from 'three';

/**
 * 3D Spirit projectile fired by the Gun weapon.
 */
export class Projectile3D {
  constructor(scene, x, z, angle, speed, damage, maxRange, knockback) {
    this.scene = scene;
    this.x = x;
    this.z = z;
    this.vx = Math.sin(angle) * speed;
    this.vz = Math.cos(angle) * speed;
    this.damage = damage;
    this.maxRange = maxRange;
    this.knockback = knockback;
    this.distance = 0;
    this.radius = 0.25;
    this.alive = true;

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.mesh.position.set(x, 0.9, z);
    scene.add(this.mesh);
  }

  update(dt) {
    if (!this.alive) return;
    const sx = this.vx * dt;
    const sz = this.vz * dt;
    this.x += sx;
    this.z += sz;
    this.distance += Math.hypot(sx, sz);
    this.mesh.position.set(this.x, 0.9, this.z);

    if (this.distance >= this.maxRange || Math.hypot(this.x, this.z) > 26) {
      this.alive = false;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
