import * as THREE from 'three';
import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * Third-person chase camera behind & slightly above the hero's right shoulder.
 * Tracks independent camera yaw/pitch (pointer lock + keyboard orbit), clamps vertical
 * tilt to prevent ground clipping or flipping, pulls closer smoothly when blocked by
 * trees or boulders, and avoids edge jitter via unified exponential smoothing.
 */
export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.3, 340);
    this.smoothHeroPos = new THREE.Vector3(WORLD_3D.HERO_START.x, 0, WORLD_3D.HERO_START.z);
    this.anchorPos = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.pullbackTimer = 0;
    this.pullbackDuration = 1;
    this.pullbackExtra = 0;
    this.currentDist = WORLD_3D.CAMERA.DISTANCE;
    this.activeYaw = WORLD_3D.HERO_START.facing || Math.PI / 2;
    this.activePitch = WORLD_3D.CAMERA.PITCH_DEFAULT;

    this.snapTo(
      WORLD_3D.HERO_START.x,
      WORLD_3D.HERO_START.z,
      WORLD_3D.HERO_START.facing || Math.PI / 2
    );
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  computeVectors(baseX, baseZ, yaw, pitch, dist) {
    const { HEIGHT_OFFSET, SHOULDER_OFFSET, LOOK_AHEAD } = WORLD_3D.CAMERA;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    // Screen-right vector when looking along (fwdX, 0, fwdZ) with +Y up
    const rightX = -fwdZ;
    const rightZ = fwdX;

    this.anchorPos.set(
      baseX + rightX * SHOULDER_OFFSET,
      HEIGHT_OFFSET,
      baseZ + rightZ * SHOULDER_OFFSET
    );

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    this.desiredPos.set(
      this.anchorPos.x - fwdX * dist * cosP,
      Math.max(0.58, this.anchorPos.y + dist * sinP),
      this.anchorPos.z - fwdZ * dist * cosP
    );

    const look = new THREE.Vector3(
      this.anchorPos.x + fwdX * LOOK_AHEAD * cosP,
      Math.max(-2.5, this.anchorPos.y - LOOK_AHEAD * sinP),
      this.anchorPos.z + fwdZ * LOOK_AHEAD * cosP
    );

    return { look };
  }

  snapTo(heroX, heroZ, yaw = WORLD_3D.HERO_START.facing || Math.PI / 2, pitch = WORLD_3D.CAMERA.PITCH_DEFAULT) {
    this.smoothHeroPos.set(heroX, 0, heroZ);
    this.activeYaw = yaw;
    this.activePitch = THREE.MathUtils.clamp(
      pitch,
      WORLD_3D.CAMERA.PITCH_MIN,
      WORLD_3D.CAMERA.PITCH_MAX
    );
    this.currentDist = WORLD_3D.CAMERA.DISTANCE;
    const { look } = this.computeVectors(
      heroX,
      heroZ,
      this.activeYaw,
      this.activePitch,
      this.currentDist
    );
    this.camera.position.copy(this.desiredPos);
    this.lookTarget.copy(look);
    this.camera.lookAt(this.lookTarget);
  }

  shake(durationSec = 0.14, intensity = 0.25) {
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  triggerEvolutionPullback(durationSec = 2.6, extraDist = 5.5) {
    this.pullbackDuration = Math.max(0.5, durationSec);
    this.pullbackTimer = this.pullbackDuration;
    this.pullbackExtra = Math.max(this.pullbackExtra, extraDist);
  }

  /**
   * Pulls the camera closer along the anchor->desired ray whenever blocked by
   * tree trunks/canopies, rocks, or ground plane.
   */
  resolveCollisionDistance(baseX, baseZ, yaw, pitch, colliders) {
    const { DISTANCE, MIN_DIST } = WORLD_3D.CAMERA;
    this.computeVectors(baseX, baseZ, yaw, pitch, DISTANCE);

    let maxAllowed = DISTANCE;
    const rayDirX = (this.desiredPos.x - this.anchorPos.x) / DISTANCE;
    const rayDirY = (this.desiredPos.y - this.anchorPos.y) / DISTANCE;
    const rayDirZ = (this.desiredPos.z - this.anchorPos.z) / DISTANCE;

    // Ground plane safety so camera never goes under y = 0.58
    if (rayDirY < -0.001) {
      const groundHitT = (0.58 - this.anchorPos.y) / rayDirY;
      if (groundHitT > 0.1) {
        maxAllowed = Math.min(maxAllowed, groundHitT);
      }
    }

    if (colliders?.circles) {
      for (const c of colliders.circles) {
        const blockRad = c.radius + 0.45;
        const maxH = c.kind === 'tree' ? 5.2 : c.kind === 'cliff' ? 6.0 : 2.4;
        const ox = this.anchorPos.x - c.x;
        const oz = this.anchorPos.z - c.z;
        const a = rayDirX * rayDirX + rayDirZ * rayDirZ;
        if (a < 0.0001) continue;
        const b = 2 * (ox * rayDirX + oz * rayDirZ);
        const cc = ox * ox + oz * oz - blockRad * blockRad;
        const disc = b * b - 4 * a * cc;
        if (disc <= 0) continue;

        const sqrtD = Math.sqrt(disc);
        const t1 = (-b - sqrtD) / (2 * a);
        const t2 = (-b + sqrtD) / (2 * a);
        const tHit = t1 > 0.05 ? t1 : t2 > 0.05 ? t2 : -1;
        if (tHit > 0.05 && tHit < maxAllowed) {
          const hitY = this.anchorPos.y + rayDirY * tHit;
          if (hitY >= -0.1 && hitY <= maxH) {
            maxAllowed = Math.max(MIN_DIST, tHit - 0.35);
          }
        }
      }
    }

    if (colliders?.boxes) {
      for (const box of colliders.boxes) {
        const minX = box.x - box.halfW - 0.35;
        const maxX = box.x + box.halfW + 0.35;
        const minZ = box.z - box.halfD - 0.35;
        const maxZ = box.z + box.halfD + 0.35;
        let tMin = 0.05;
        let tMax = maxAllowed;
        if (Math.abs(rayDirX) < 1e-5) {
          if (this.anchorPos.x < minX || this.anchorPos.x > maxX) continue;
        } else {
          let tx1 = (minX - this.anchorPos.x) / rayDirX;
          let tx2 = (maxX - this.anchorPos.x) / rayDirX;
          if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
          tMin = Math.max(tMin, tx1);
          tMax = Math.min(tMax, tx2);
        }
        if (Math.abs(rayDirZ) < 1e-5) {
          if (this.anchorPos.z < minZ || this.anchorPos.z > maxZ) continue;
        } else {
          let tz1 = (minZ - this.anchorPos.z) / rayDirZ;
          let tz2 = (maxZ - this.anchorPos.z) / rayDirZ;
          if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
          tMin = Math.max(tMin, tz1);
          tMax = Math.min(tMax, tz2);
        }
        if (tMin <= tMax && tMin < maxAllowed) {
          const hitY = this.anchorPos.y + rayDirY * tMin;
          if (hitY >= -0.1 && hitY <= (box.height || 2.8)) {
            maxAllowed = Math.max(MIN_DIST, tMin - 0.25);
          }
        }
      }
    }

    return THREE.MathUtils.clamp(maxAllowed, MIN_DIST, DISTANCE);
  }

  update(dt, heroX, heroZ, targetYaw, targetPitch, colliders = null) {
    const { PITCH_MIN, PITCH_MAX, SMOOTHING } = WORLD_3D.CAMERA;
    const clampedPitch = THREE.MathUtils.clamp(targetPitch, PITCH_MIN, PITCH_MAX);

    // Smooth hero follow eliminates abrupt border/step snaps
    const posAlpha = 1 - Math.exp(-SMOOTHING * dt);
    this.smoothHeroPos.x = THREE.MathUtils.lerp(this.smoothHeroPos.x, heroX, posAlpha);
    this.smoothHeroPos.z = THREE.MathUtils.lerp(this.smoothHeroPos.z, heroZ, posAlpha);

    // Responsive yet jitter-free angular damping
    const rotAlpha = 1 - Math.exp(-22 * dt);
    let yawDiff = targetYaw - this.activeYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.activeYaw += yawDiff * rotAlpha;
    this.activePitch += (clampedPitch - this.activePitch) * rotAlpha;

    const safeDist = this.resolveCollisionDistance(
      this.smoothHeroPos.x,
      this.smoothHeroPos.z,
      this.activeYaw,
      this.activePitch,
      colliders
    );
    let targetDist = safeDist;
    if (this.pullbackTimer > 0) {
      this.pullbackTimer = Math.max(0, this.pullbackTimer - dt);
      const p = 1 - this.pullbackTimer / this.pullbackDuration;
      const bell = Math.sin(p * Math.PI);
      targetDist = safeDist + this.pullbackExtra * bell;
      if (this.pullbackTimer === 0) this.pullbackExtra = 0;
    }
    const distRate = targetDist < this.currentDist ? 22 : 7.5;
    this.currentDist += (targetDist - this.currentDist) * (1 - Math.exp(-distRate * dt));

    const { look } = this.computeVectors(
      this.smoothHeroPos.x,
      this.smoothHeroPos.z,
      this.activeYaw,
      this.activePitch,
      this.currentDist
    );

    this.camera.position.copy(this.desiredPos);
    this.camera.position.y = Math.max(0.58, this.camera.position.y);
    this.lookTarget.copy(look);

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

  /**
   * Computes world aim direction directly along the screen-center crosshair ray
   * from a weapon/hand origin so bullets & abilities fly where the crosshair aims.
   */
  getCrosshairAimDirection(originPos) {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const farPoint = this.camera.position.clone().addScaledVector(camDir, 28);
    const dir = farPoint.sub(originPos);
    if (dir.lengthSq() < 0.0001) {
      return camDir.clone().normalize();
    }
    return dir.normalize();
  }
}
