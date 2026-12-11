import * as THREE from 'three';
import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * Smooth angled third-person camera that follows the hero from above,
 * supports light screen shake, and never clips below terrain or outside safe bounds.
 */
export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 160);
    this.targetPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.snapTo(WORLD_3D.HERO_START.x, WORLD_3D.HERO_START.z);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  snapTo(heroX, heroZ) {
    const { OFFSET_X, OFFSET_Y, OFFSET_Z, LOOK_AHEAD_Z } = WORLD_3D.CAMERA;
    this.camera.position.set(heroX + OFFSET_X, OFFSET_Y, heroZ + OFFSET_Z);
    this.lookTarget.set(heroX, 0.9, heroZ + LOOK_AHEAD_Z);
    this.camera.lookAt(this.lookTarget);
  }

  shake(durationSec = 0.14, intensity = 0.28) {
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  update(dt, heroX, heroZ) {
    const { OFFSET_X, OFFSET_Y, OFFSET_Z, LOOK_AHEAD_Z, SMOOTHING } = WORLD_3D.CAMERA;
    const clampedX = THREE.MathUtils.clamp(heroX, -20, 20);
    const clampedZ = THREE.MathUtils.clamp(heroZ, -19, 19);

    this.targetPos.set(clampedX + OFFSET_X, OFFSET_Y, clampedZ + OFFSET_Z);
    const alpha = 1 - Math.exp(-SMOOTHING * dt);
    this.camera.position.lerp(this.targetPos, alpha);

    // Ensure camera height never clips close to terrain
    this.camera.position.y = Math.max(10, this.camera.position.y);

    const desiredLook = new THREE.Vector3(clampedX, 0.9, clampedZ + LOOK_AHEAD_Z);
    this.lookTarget.lerp(desiredLook, alpha);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime > 0 ? this.shakeIntensity : 0;
      this.camera.position.x += (Math.random() - 0.5) * 2 * decay;
      this.camera.position.y += (Math.random() - 0.5) * 1.4 * decay;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.lookTarget);
  }
}
