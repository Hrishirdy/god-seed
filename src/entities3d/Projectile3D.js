import * as THREE from 'three';

/**
 * 3D projectile fired along the camera aim direction:
 * - 'bullet': golden Gun spirit shot with a bright tapered tracer trail
 * - 'fireball': blazing Fire Staff orb with AoE splash & burn DoT metadata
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
    this.distance = 0;
    this.radius = this.kind === 'fireball' ? 0.36 : 0.28;
    this.alive = true;
    this.age = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, y, z);

    const isFire = this.kind === 'fireball';
    this.coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isFire ? 0.28 : 0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: isFire ? 0xff7b29 : 0xfff3a1 })
    );
    this.group.add(this.coreMesh);

    const trailLen = isFire ? 2.1 : 1.65;
    const trailGeo = new THREE.ConeGeometry(isFire ? 0.22 : 0.14, trailLen, 6);
    trailGeo.translate(0, -trailLen * 0.5, 0);
    trailGeo.rotateX(Math.PI / 2);
    this.trailMesh = new THREE.Mesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        color: isFire ? 0xff4500 : 0xffc34d,
        transparent: true,
        opacity: isFire ? 0.8 : 0.72,
        depthWrite: false,
      })
    );
    this.group.add(this.trailMesh);

    this.haloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isFire ? 0.45 : 0.32, 8, 8),
      new THREE.MeshBasicMaterial({
        color: isFire ? 0xffa502 : 0xffe066,
        transparent: true,
        opacity: isFire ? 0.42 : 0.35,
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
