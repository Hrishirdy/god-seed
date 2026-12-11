import * as THREE from 'three';

/**
 * 3D Spirit projectile fired by the Gun along the camera aim direction
 * with a bright tapered glowing bullet trail.
 */
export class Projectile3D {
  constructor(scene, x, y, z, dir, speed, damage, maxRange, knockback) {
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
    this.distance = 0;
    this.radius = 0.28;
    this.alive = true;

    this.group = new THREE.Group();
    this.group.position.set(x, y, z);

    this.coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3a1 })
    );
    this.group.add(this.coreMesh);

    // Glowing tapered bullet trail pointing opposite velocity direction
    const trailLen = 1.65;
    const trailGeo = new THREE.ConeGeometry(0.14, trailLen, 6);
    trailGeo.translate(0, -trailLen * 0.5, 0);
    trailGeo.rotateX(Math.PI / 2);
    this.trailMesh = new THREE.Mesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffc34d,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.group.add(this.trailMesh);

    // Glow halo
    this.haloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 6, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    this.group.add(this.haloMesh);

    this.group.lookAt(x + norm.x * 4, y + norm.y * 4, z + norm.z * 4);
    scene.add(this.group);
  }

  update(dt) {
    if (!this.alive) return;
    const sx = this.vx * dt;
    const sy = this.vy * dt;
    const sz = this.vz * dt;
    this.x += sx;
    this.y = Math.max(0.25, this.y + sy);
    this.z += sz;
    this.distance += Math.hypot(sx, sy, sz);
    this.group.position.set(this.x, this.y, this.z);

    if (this.distance >= this.maxRange || Math.hypot(this.x, this.z) > 28 || this.y > 14) {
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
