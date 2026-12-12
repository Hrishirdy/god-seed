/**
 * Shared steering + 2-second stuck fallback controller for 3D monsters and bosses.
 */
export class PathFollower {
  constructor() {
    this.waypoints = [];
    this.repathTimer = Math.random() * 0.25;
    this.lastGoalX = 0;
    this.lastGoalZ = 0;
    this.blockingObstacle = null;

    this.stuckOriginX = null;
    this.stuckOriginZ = null;
    this.stuckTimer = 0;
    this.stuckStrikes = 0;
  }

  resetStuck(x, z) {
    this.stuckOriginX = x;
    this.stuckOriginZ = z;
    this.stuckTimer = 0;
  }

  forceRepath() {
    this.repathTimer = 0;
    this.waypoints = [];
  }

  /**
   * Computes steering direction (dx, dz) along A* waypoints and runs 2s stuck detection.
   * Returns { dirX, dirZ, blockingObstacle, rerouted, teleported }.
   */
  step(entity, targetX, targetZ, distToTarget, stopDist, pathfinder, dt) {
    if (this.stuckOriginX === null) {
      this.resetStuck(entity.x, entity.z);
    }

    let rerouted = false;
    let teleported = false;

    // 2-second stuck detector while actively trying to move
    if (distToTarget > stopDist + 0.15) {
      this.stuckTimer += dt;
      if (this.stuckTimer >= 2.0) {
        const progressed = Math.hypot(entity.x - this.stuckOriginX, entity.z - this.stuckOriginZ);
        this.resetStuck(entity.x, entity.z);

        if (progressed < 0.4) {
          this.stuckStrikes += 1;
          this.forceRepath();
          rerouted = true;
          if (this.stuckStrikes >= 2 && pathfinder) {
            const safePos = pathfinder.findNearestWalkableWorld(entity.x, entity.z, targetX, targetZ);
            entity.x = safePos.x;
            entity.z = safePos.z;
            this.resetStuck(entity.x, entity.z);
            this.stuckStrikes = 0;
            teleported = true;
          }
        } else {
          this.stuckStrikes = 0;
        }
      }
    } else {
      this.resetStuck(entity.x, entity.z);
      this.stuckStrikes = 0;
    }

    if (!pathfinder) {
      const len = Math.max(0.01, distToTarget);
      return {
        dirX: (targetX - entity.x) / len,
        dirZ: (targetZ - entity.z) / len,
        blockingObstacle: null,
        rerouted,
        teleported,
      };
    }

    // Direct dash if already close & no dynamic obstacle blocking
    if (distToTarget < 4.5 && pathfinder.dynamicList.length === 0) {
      const startG = pathfinder.worldToGrid(entity.x, entity.z);
      const goalG = pathfinder.worldToGrid(targetX, targetZ);
      if (pathfinder.hasLineOfSight(startG.gx, startG.gz, goalG.gx, goalG.gz, false)) {
        const len = Math.max(0.01, distToTarget);
        return {
          dirX: (targetX - entity.x) / len,
          dirZ: (targetZ - entity.z) / len,
          blockingObstacle: null,
          rerouted,
          teleported,
        };
      }
    }

    this.repathTimer -= dt;
    const goalShift = Math.hypot(targetX - this.lastGoalX, targetZ - this.lastGoalZ);
    if (this.repathTimer <= 0 || this.waypoints.length === 0 || goalShift > 2.6) {
      const res = pathfinder.findPath(entity.x, entity.z, targetX, targetZ);
      this.waypoints = res.waypoints;
      this.blockingObstacle = res.blockingObstacle;
      this.lastGoalX = targetX;
      this.lastGoalZ = targetZ;
      this.repathTimer = 0.48 + Math.random() * 0.22;
    }

    while (
      this.waypoints.length > 1 &&
      Math.hypot(this.waypoints[0].x - entity.x, this.waypoints[0].z - entity.z) < 1.25
    ) {
      this.waypoints.shift();
    }

    const wp = this.waypoints[0] || { x: targetX, z: targetZ };
    const dx = wp.x - entity.x;
    const dz = wp.z - entity.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) {
      return {
        dirX: 0,
        dirZ: 0,
        blockingObstacle: this.blockingObstacle,
        rerouted,
        teleported,
      };
    }
    return {
      dirX: dx / d,
      dirZ: dz / d,
      blockingObstacle: this.blockingObstacle,
      rerouted,
      teleported,
    };
  }
}

/**
 * Resolves the active combat target (Lure -> Bait Scarecrow -> Hero/Tree, plus blocking Barricade/Root Wall).
 */
export function resolveMonsterTarget(entity, hero, tree, preferHero, follower, extras = {}) {
  const distHero = Math.hypot(hero.x - entity.x, hero.z - entity.z);
  const distTree = Math.hypot(tree.x - entity.x, tree.z - entity.z);

  let target = preferHero ? hero : tree;
  let kind = preferHero ? 'hero' : 'tree';
  let targetRad = preferHero ? hero.radius : tree.trunkRadius;
  let dist = preferHero ? distHero : distTree;

  if (entity.lureTimer > 0 && entity.lureTarget && entity.lureTarget.alive) {
    target = entity.lureTarget;
    kind = 'obstacle';
    targetRad = target.blockRadius || target.radius || 1.2;
    dist = Math.hypot(target.x - entity.x, target.z - entity.z);
  } else if (!entity.isBoss && extras?.traps?.length) {
    let bestScarecrow = null;
    let bestD = Infinity;
    for (const tr of extras.traps) {
      if (!tr.alive || tr.id !== 'scarecrow') continue;
      const d = Math.hypot(tr.x - entity.x, tr.z - entity.z);
      if (d <= (tr.cfg?.tauntRadius || 9.5) && d < bestD) {
        bestD = d;
        bestScarecrow = tr;
      }
    }
    if (bestScarecrow) {
      target = bestScarecrow;
      kind = 'obstacle';
      targetRad = bestScarecrow.radius || 0.9;
      dist = bestD;
    }
  }

  // Attack a blocking Barricade or Root Wall if our A* path requires breaching it and we are in reach
  const blocker = follower?.blockingObstacle;
  if (blocker && blocker.alive && blocker.hp > 0) {
    const bRad = blocker.blockRadius || blocker.radius || 1.1;
    const bDist = Math.hypot(blocker.x - entity.x, blocker.z - entity.z);
    if (bDist <= bRad + entity.radius + 0.65) {
      return { target: blocker, kind: 'obstacle', targetRad: bRad, dist: bDist };
    }
  }

  return { target, kind, targetRad, dist };
}

