import * as THREE from 'three';
import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * Over-the-shoulder third-person chase camera (Free Fire / PUBG style).
 * Follows behind & above the hero's right shoulder along hero facing yaw + optional
 * mouse-drag orbit, pulls closer smoothly to prevent clipping through trees/rocks/ground,
 * and exposes the camera forward aim ray for Gun trajectories & navigation.
 */
export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.3, 180);
    this.targetPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.anchorPos = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.shakeTime = 0;
    this.shakeIntensity = 0;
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

  computeVectors(heroX, heroZ, yaw, pitch, dist) {
    const { HEIGHT_OFFSET, SHOULDER_OFFSET, LOOK_AHEAD } = WORLD_3D.CAMERA;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    // Screen-right in Three.js Y-up right-handed coords when looking along (fwdX, 0, fwdZ)
    const rightX = -fwdZ;
    const rightZ = fwdX;

    this.anchorPos.set(
      heroX + rightX * SHOULDER_OFFSET,
      HEIGHT_OFFSET,
      heroZ + rightZ * SHOULDER_OFFSET
    );

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    this.desiredPos.set(
      this.anchorPos.x - fwdX * dist * cosP,
      Math.max(0.55, this.anchorPos.y + dist * sinP),
      this.anchorPos.z - fwdZ * dist * cosP
    );

    const look = new THREE.Vector3(
      this.anchorPos.x + fwdX * LOOK_AHEAD * cosP,
      Math.max(0.4, this.anchorPos.y - LOOK_AHEAD * sinP * 0.48),
      this.anchorPos.z + fwdZ * LOOK_AHEAD * cosP
    );

    return { fwdX, fwdZ, rightX, rightZ, cosP, sinP, look };
  }

  snapTo(heroX, heroZ, facingAngle = WORLD_3D.HERO_START.facing || Math.PI / 2) {
    this.activeYaw = facingAngle;
    this.activePitch = WORLD_3D.CAMERA.PITCH_DEFAULT;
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

  shake(durationSec = 0.14, intensity = 0.28) {
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  /**
   * Computes shortest non-clipping distance from anchor toward desired camera pos
   * against solid circular colliders (tree trunk, rocks) and ground plane.
   */
  resolveCollisionDistance(heroX, heroZ, yaw, pitch, colliders) {
    const { DISTANCE, MIN_DIST } = WORLD_3D.CAMERA;
    const { cosP, sinP } = this.computeVectors(heroX, heroZ, yaw, pitch, DISTANCE);

    let maxAllowed = DISTANCE;
    const rayDirX = (this.desiredPos.x - this.anchorPos.x) / DISTANCE;
    const rayDirY = (this.desiredPos.y - this.anchorPos.y) / DISTANCE;
    const rayDirZ = (this.desiredPos.z - this.anchorPos.z) / DISTANCE;

    // Ground clamp: keep camera >= 0.55m above y=0 terrain
    if (rayDirY < -0.001) {
      const groundHitT = (0.55 - this.anchorPos.y) / rayDirY;
      if (groundHitT > 0) {
        maxAllowed = Math.min(maxAllowed, groundHitT);
      }
    }

    // Ray vs vertical collider cylinders (tree trunk & boulders)
    if (colliders?.circles) {
      for (const c of colliders.circles) {
        const blockRad = c.radius + 0.42;
        const maxH = c.kind === 'tree' ? 4.2 : 1.75;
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

    // Also pull in smoothly near sinP ceiling so we stay nicely above horizon
    void cosP;
    void sinP;
    return THREE.MathUtils.clamp(maxAllowed, MIN_DIST, DISTANCE);
  }

  update(dt, heroX, heroZ, heroFacing, mouseYaw = 0, mousePitch = 0, colliders = null) {
    const { PITCH_DEFAULT, PITCH_MIN, PITCH_MAX, SMOOTHING } = WORLD_3D.CAMERA;
    const desiredYaw = heroFacing + mouseYaw;
    const desiredPitch = THREE.MathUtils.clamp(PITCH_DEFAULT + mousePitch, PITCH_MIN, PITCH_MAX);

    // Angle shortest-path smoothing on camera yaw (prevents spin at +/-PI)
    let yawDiff = desiredYaw - this.activeYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const alpha = 1 - Math.exp(-SMOOTHING * dt);
    this.activeYaw += yawDiff * alpha;
    this.activePitch += (desiredPitch - this.activePitch) * alpha;

    const safeDist = this.resolveCollisionDistance(
      heroX,
      heroZ,
      this.activeYaw,
      this.activePitch,
      colliders
    );
    // Pull in rapidly when blocked, ease back out smoothly when clear
    const distRate = safeDist < this.currentDist ? 18 : 6.5;
    this.currentDist += (safeDist - this.currentDist) * (1 - Math.exp(-distRate * dt));

    const { look } = this.computeVectors(
      heroX,
      heroZ,
      this.activeYaw,
      this.activePitch,
      this.currentDist
    );

    this.targetPos.copy(this.desiredPos);
    this.camera.position.lerp(this.targetPos, alpha);
    this.camera.position.y = Math.max(0.55, this.camera.position.y);

    this.lookTarget.lerp(look, alpha);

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
   * Returns a normalized 3D world aim direction passing through the screen-center
   * crosshair from the camera toward an aim point ahead of the muzzle.
   */
  getCrosshairAimDirection(muzzlePos) {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const farPoint = this.camera.position.clone().addScaledVector(camDir, 28);
    // Aim horizontal + gentle vertical convergence at target height
    const dir = farPoint.sub(muzzlePos);
    if (dir.lengthSq() < 0.0001) {
      return camDir.clone().normalize();
    }
    return dir.normalize();
  }
}
