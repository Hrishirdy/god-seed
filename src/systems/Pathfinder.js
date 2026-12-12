import { WORLD_3D } from '../world/WorldConfig.js';

/**
 * 2D Grid A* pathfinder across the open-world island (-80..+80m at 2m resolution).
 * Supports static natural obstacles (lakes, cliffs, forest trees, rocks, village walls)
 * and dynamic player-built barricades with weighted breach fallback when paths are sealed.
 */
export class Pathfinder {
  constructor(colliders, cellSize = 2.0, halfExtent = 80.0) {
    this.cellSize = cellSize;
    this.halfExtent = halfExtent;
    this.gridSize = Math.ceil((halfExtent * 2) / cellSize); // 80 x 80 = 6400 cells
    const total = this.gridSize * this.gridSize;

    // 0 = free, 1 = static solid wall
    this.staticGrid = new Uint8Array(total);
    // 0 = free, 1+ = dynamic barricade cell (maps to obstacle list index + 1)
    this.dynamicGrid = new Uint16Array(total);
    this.dynamicList = [];

    // Scratch typed arrays reused across A* calls (zero per-call allocation)
    this.gScore = new Float32Array(total);
    this.fScore = new Float32Array(total);
    this.parent = new Int32Array(total);
    this.closed = new Uint8Array(total);
    this.visitStamp = new Uint32Array(total);
    this.stampId = 1;

    this.buildStaticGrid(colliders);
  }

  idx(gx, gz) {
    return gz * this.gridSize + gx;
  }

  worldToGrid(wx, wz) {
    const gx = Math.max(0, Math.min(this.gridSize - 1, Math.floor((wx + this.halfExtent) / this.cellSize)));
    const gz = Math.max(0, Math.min(this.gridSize - 1, Math.floor((wz + this.halfExtent) / this.cellSize)));
    return { gx, gz };
  }

  gridToWorld(gx, gz) {
    return {
      x: (gx + 0.5) * this.cellSize - this.halfExtent,
      z: (gz + 0.5) * this.cellSize - this.halfExtent,
    };
  }

  buildStaticGrid(colliders) {
    this.staticGrid.fill(0);
    const n = this.gridSize;
    const pad = 0.45;

    for (let gz = 0; gz < n; gz++) {
      for (let gx = 0; gx < n; gx++) {
        const { x, z } = this.gridToWorld(gx, gz);
        const i = this.idx(gx, gz);

        if (Math.hypot(x, z) > WORLD_3D.ISLAND_SAFE_RADIUS - 0.35) {
          this.staticGrid[i] = 1;
          continue;
        }

        if (!colliders) continue;

        let blocked = false;
        const lakes = colliders.lakes || (colliders.lake ? [colliders.lake] : []);
        for (const l of lakes) {
          const rx = l.rx + pad;
          const rz = l.rz + pad;
          const dx = x - l.x;
          const dz = z - l.z;
          if ((dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          this.staticGrid[i] = 1;
          continue;
        }

        if (colliders.circles) {
          for (const c of colliders.circles) {
            // Keep Sacred Tree center approachable so monsters walk right to the trunk
            if (c.kind === 'tree') continue;
            const r = c.radius + pad;
            if ((x - c.x) ** 2 + (z - c.z) ** 2 <= r * r) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) {
          this.staticGrid[i] = 1;
          continue;
        }

        if (colliders.boxes) {
          for (const b of colliders.boxes) {
            if (
              x >= b.x - b.halfW - pad &&
              x <= b.x + b.halfW + pad &&
              z >= b.z - b.halfD - pad &&
              z <= b.z + b.halfD + pad
            ) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) {
          this.staticGrid[i] = 1;
        }
      }
    }
  }

  /**
   * Updates blocking grid for player barricades / root walls.
   * Each entry expects { x, z, radius, blocking, alive }.
   */
  updateDynamicObstacles(obstacles = []) {
    this.dynamicGrid.fill(0);
    this.dynamicList = [];
    for (const ob of obstacles) {
      if (!ob.alive || !ob.blocking) continue;
      this.dynamicList.push(ob);
      const listId = this.dynamicList.length; // 1-based
      const rad = (ob.blockRadius || ob.radius || 1.1) + 0.35;
      const minG = this.worldToGrid(ob.x - rad, ob.z - rad);
      const maxG = this.worldToGrid(ob.x + rad, ob.z + rad);
      for (let gz = minG.gz; gz <= maxG.gz; gz++) {
        for (let gx = minG.gx; gx <= maxG.gx; gx++) {
          const { x, z } = this.gridToWorld(gx, gz);
          if (Math.hypot(x - ob.x, z - ob.z) <= rad) {
            this.dynamicGrid[this.idx(gx, gz)] = listId;
          }
        }
      }
    }
  }

  isWalkableCell(gx, gz, allowDynamic = false) {
    if (gx < 0 || gz < 0 || gx >= this.gridSize || gz >= this.gridSize) return false;
    const i = this.idx(gx, gz);
    if (this.staticGrid[i] !== 0) return false;
    if (!allowDynamic && this.dynamicGrid[i] !== 0) return false;
    return true;
  }

  findNearestWalkableCell(startGx, startGz, maxRing = 7, allowDynamic = false, preferX = 0, preferZ = 0) {
    if (this.isWalkableCell(startGx, startGz, allowDynamic)) {
      return { gx: startGx, gz: startGz };
    }
    let best = null;
    let bestScore = Infinity;
    for (let r = 1; r <= maxRing; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = startGx + dx;
          const nz = startGz + dz;
          if (!this.isWalkableCell(nx, nz, allowDynamic)) continue;
          const w = this.gridToWorld(nx, nz);
          const distGoal = Math.hypot(w.x - preferX, w.z - preferZ);
          const score = r * 4 + distGoal * 0.15;
          if (score < bestScore) {
            bestScore = score;
            best = { gx: nx, gz: nz };
          }
        }
      }
      if (best) return best;
    }
    return { gx: startGx, gz: startGz };
  }

  findNearestWalkableWorld(wx, wz, preferX = 0, preferZ = 0) {
    const start = this.worldToGrid(wx, wz);
    const cell = this.findNearestWalkableCell(start.gx, start.gz, 8, false, preferX, preferZ);
    return this.gridToWorld(cell.gx, cell.gz);
  }

  hasLineOfSight(gx0, gz0, gx1, gz1, allowDynamic = false) {
    let x0 = gx0;
    let z0 = gz0;
    const dx = Math.abs(gx1 - gx0);
    const dz = Math.abs(gz1 - gz0);
    const sx = gx0 < gx1 ? 1 : -1;
    const sz = gz0 < gz1 ? 1 : -1;
    let err = dx - dz;

    while (true) {
      if (!this.isWalkableCell(x0, z0, allowDynamic)) return false;
      if (x0 === gx1 && z0 === gz1) break;
      const e2 = 2 * err;
      const prevX = x0;
      const prevZ = z0;
      if (e2 > -dz) {
        err -= dz;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        z0 += sz;
      }
      // Prevent corner clipping when stepping diagonally
      if (x0 !== prevX && z0 !== prevZ) {
        if (!this.isWalkableCell(x0, prevZ, allowDynamic) || !this.isWalkableCell(prevX, z0, allowDynamic)) {
          return false;
        }
      }
    }
    return true;
  }

  smoothCells(cells, allowDynamic = false) {
    if (cells.length <= 2) return cells;
    const out = [cells[0]];
    let anchor = 0;
    while (anchor < cells.length - 1) {
      let farthest = anchor + 1;
      for (let test = cells.length - 1; test > anchor + 1; test--) {
        if (this.hasLineOfSight(cells[anchor].gx, cells[anchor].gz, cells[test].gx, cells[test].gz, allowDynamic)) {
          farthest = test;
          break;
        }
      }
      out.push(cells[farthest]);
      anchor = farthest;
    }
    return out;
  }

  /**
   * Computes smoothed world waypoints from start to goal.
   * First tries routing purely around obstacles & barricades.
   * If barricades seal off all paths, computes shortest breach path & returns blockingObstacle.
   */
  findPath(startX, startZ, goalX, goalZ) {
    const around = this.runAStar(startX, startZ, goalX, goalZ, false, 2400);
    if (around.reachable) {
      return {
        waypoints: around.waypoints,
        reachable: true,
        blockingObstacle: null,
      };
    }

    // No open route exists -> allow traversing dynamic barricades at high weight so monster attacks the blocker
    if (this.dynamicList.length > 0) {
      const breach = this.runAStar(startX, startZ, goalX, goalZ, true, 2400);
      if (breach.waypoints.length > 0) {
        return {
          waypoints: breach.waypoints,
          reachable: false,
          blockingObstacle: breach.firstDynamicObstacle,
        };
      }
    }

    return {
      waypoints: [{ x: goalX, z: goalZ }],
      reachable: false,
      blockingObstacle: null,
    };
  }

  runAStar(startX, startZ, goalX, goalZ, traverseDynamic, maxIters) {
    const sgRaw = this.worldToGrid(startX, startZ);
    const ggRaw = this.worldToGrid(goalX, goalZ);

    const sg = this.findNearestWalkableCell(sgRaw.gx, sgRaw.gz, 6, traverseDynamic, goalX, goalZ);
    const gg = this.findNearestWalkableCell(ggRaw.gx, ggRaw.gz, 6, traverseDynamic, startX, startZ);

    const startIdx = this.idx(sg.gx, sg.gz);
    const goalIdx = this.idx(gg.gx, gg.gz);

    if (startIdx === goalIdx) {
      return { waypoints: [{ x: goalX, z: goalZ }], reachable: true, firstDynamicObstacle: null };
    }

    this.stampId += 1;
    if (this.stampId > 0xfffffff0) {
      this.visitStamp.fill(0);
      this.stampId = 1;
    }
    const stamp = this.stampId;
    const n = this.gridSize;

    // Simple binary min-heap on indices
    const heap = [startIdx];
    this.visitStamp[startIdx] = stamp;
    this.gScore[startIdx] = 0;
    this.fScore[startIdx] = this.heuristic(sg.gx, sg.gz, gg.gx, gg.gz);
    this.parent[startIdx] = -1;
    this.closed[startIdx] = 0;

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.4142],
      [1, -1, 1.4142],
      [-1, 1, 1.4142],
      [-1, -1, 1.4142],
    ];

    let found = false;
    let bestClosestIdx = startIdx;
    let bestClosestH = this.fScore[startIdx];
    let iters = 0;

    const pushHeap = (node) => {
      heap.push(node);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (this.fScore[heap[c]] >= this.fScore[heap[p]]) break;
        const tmp = heap[c];
        heap[c] = heap[p];
        heap[p] = tmp;
        c = p;
      }
    };

    const popHeap = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let c = 0;
        const len = heap.length;
        while (true) {
          let l = c * 2 + 1;
          let r = l + 1;
          let smallest = c;
          if (l < len && this.fScore[heap[l]] < this.fScore[heap[smallest]]) smallest = l;
          if (r < len && this.fScore[heap[r]] < this.fScore[heap[smallest]]) smallest = r;
          if (smallest === c) break;
          const tmp = heap[c];
          heap[c] = heap[smallest];
          heap[smallest] = tmp;
          c = smallest;
        }
      }
      return top;
    };

    while (heap.length > 0 && iters < maxIters) {
      iters += 1;
      const cur = popHeap();
      if (this.visitStamp[cur] === stamp && this.closed[cur] === 1) continue;
      this.closed[cur] = 1;

      if (cur === goalIdx) {
        found = true;
        break;
      }

      const cx = cur % n;
      const cz = (cur / n) | 0;
      const hCur = this.heuristic(cx, cz, gg.gx, gg.gz);
      if (hCur < bestClosestH) {
        bestClosestH = hCur;
        bestClosestIdx = cur;
      }

      const curG = this.gScore[cur];

      for (const [dx, dz, stepCost] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
        const nIdx = nz * n + nx;
        if (this.staticGrid[nIdx] !== 0) continue;

        const dynId = this.dynamicGrid[nIdx];
        if (!traverseDynamic && dynId !== 0) continue;

        // Disallow diagonal squeezing past blocked orthogonal corners
        if (dx !== 0 && dz !== 0) {
          const adj1 = this.idx(cx + dx, cz);
          const adj2 = this.idx(cx, cz + dz);
          if (this.staticGrid[adj1] !== 0 || this.staticGrid[adj2] !== 0) continue;
          if (!traverseDynamic && (this.dynamicGrid[adj1] !== 0 || this.dynamicGrid[adj2] !== 0)) continue;
        }

        const extraCost = dynId !== 0 ? 16.0 : 0;
        const tentG = curG + stepCost + extraCost;

        if (this.visitStamp[nIdx] !== stamp || tentG < this.gScore[nIdx]) {
          this.visitStamp[nIdx] = stamp;
          this.closed[nIdx] = 0;
          this.parent[nIdx] = cur;
          this.gScore[nIdx] = tentG;
          this.fScore[nIdx] = tentG + this.heuristic(nx, nz, gg.gx, gg.gz);
          pushHeap(nIdx);
        }
      }
    }

    const endNode = found ? goalIdx : bestClosestIdx;
    const revCells = [];
    let p = endNode;
    let guard = 0;
    while (p !== -1 && guard++ < n * 4) {
      revCells.push({ gx: p % n, gz: (p / n) | 0 });
      if (p === startIdx) break;
      p = this.parent[p];
    }
    revCells.reverse();

    let firstDynamicObstacle = null;
    if (traverseDynamic) {
      for (const c of revCells) {
        const did = this.dynamicGrid[this.idx(c.gx, c.gz)];
        if (did > 0) {
          firstDynamicObstacle = this.dynamicList[did - 1] || null;
          break;
        }
      }
    }

    const smoothed = this.smoothCells(revCells, traverseDynamic);
    const waypoints = smoothed.map((c) => this.gridToWorld(c.gx, c.gz));
    if (found && waypoints.length > 0) {
      waypoints[waypoints.length - 1] = { x: goalX, z: goalZ };
    }
    // Drop starting cell if we are already standing right on it
    if (waypoints.length > 1 && Math.hypot(waypoints[0].x - startX, waypoints[0].z - startZ) < 1.1) {
      waypoints.shift();
    }

    return {
      waypoints,
      reachable: found,
      firstDynamicObstacle,
    };
  }

  heuristic(ax, az, bx, bz) {
    const dx = Math.abs(ax - bx);
    const dz = Math.abs(az - bz);
    return dx + dz + (1.4142 - 2) * Math.min(dx, dz);
  }
}
