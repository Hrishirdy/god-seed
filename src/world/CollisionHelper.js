import { WORLD_3D } from './WorldConfig.js';

/**
 * Shared 2D XZ collision resolver for Hero, Monsters, and Bosses.
 * Enforces island boundary, deep lakes/ponds, circle obstacles (trees/rocks/cliffs),
 * and axis-aligned wall boxes (ruined village walls, river bridges/barriers).
 */
export function resolveEntityCollisions(entity, colliders) {
  const rad = entity.radius || 0.7;

  // 1. Keep inside safe walkable island boundary
  const maxR = WORLD_3D.ISLAND_SAFE_RADIUS - rad;
  const distCenter = Math.hypot(entity.x, entity.z);
  if (distCenter > maxR && distCenter > 0.0001) {
    const s = maxR / distCenter;
    entity.x *= s;
    entity.z *= s;
  }

  if (!colliders) return;

  // 2. Keep out of lakes & ponds (elliptical water colliders)
  const lakes = colliders.lakes || (colliders.lake ? [colliders.lake] : []);
  for (const l of lakes) {
    const dx = entity.x - l.x;
    const dz = entity.z - l.z;
    const rx = l.rx + rad * 0.4;
    const rz = l.rz + rad * 0.4;
    const norm = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
    if (norm < 1 && norm > 0.0001) {
      const s = 1 / Math.sqrt(norm);
      entity.x = l.x + dx * s;
      entity.z = l.z + dz * s;
    }
  }

  // 3. Push out of circular obstacles (tree trunk, rocks, forest trunks, cliffs, portals, barricades)
  const circleGroups = [colliders.circles, colliders.dynamicCircles];
  for (const list of circleGroups) {
    if (!list) continue;
    for (const c of list) {
      const dx = entity.x - c.x;
      const dz = entity.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = (c.blockRadius || c.radius) + rad;
      if (dist < minDist) {
        if (dist > 0.0001) {
          entity.x = c.x + (dx / dist) * minDist;
          entity.z = c.z + (dz / dist) * minDist;
        } else {
          entity.z = c.z + minDist;
        }
      }
    }
  }

  // 4. Push out of axis-aligned wall boxes (ruined village walls, cliff walls)
  if (colliders.boxes) {
    for (const box of colliders.boxes) {
      const minX = box.x - box.halfW;
      const maxX = box.x + box.halfW;
      const minZ = box.z - box.halfD;
      const maxZ = box.z + box.halfD;
      const closestX = Math.max(minX, Math.min(maxX, entity.x));
      const closestZ = Math.max(minZ, Math.min(maxZ, entity.z));
      const dx = entity.x - closestX;
      const dz = entity.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < rad * rad) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = rad - dist;
          entity.x += (dx / dist) * push;
          entity.z += (dz / dist) * push;
        } else {
          // Center inside box -> push out along nearest edge
          const penLeft = Math.abs(entity.x - minX);
          const penRight = Math.abs(maxX - entity.x);
          const penTop = Math.abs(entity.z - minZ);
          const penBot = Math.abs(maxZ - entity.z);
          const m = Math.min(penLeft, penRight, penTop, penBot);
          if (m === penLeft) entity.x = minX - rad;
          else if (m === penRight) entity.x = maxX + rad;
          else if (m === penTop) entity.z = minZ - rad;
          else entity.z = maxZ + rad;
        }
      }
    }
  }
}
