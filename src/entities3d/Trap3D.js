import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

/**
 * Shared 3D geometry builder used by both placed Trap3D objects and the Build Mode ghost preview.
 */
export function buildTrapVisual(typeId, ghost = false) {
  const grp = new THREE.Group();
  const makeMat = (hex, opts = {}) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: opts.roughness ?? 0.85,
      flatShading: true,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: ghost || Boolean(opts.transparent),
      opacity: ghost ? 0.55 : (opts.opacity ?? 1),
      depthWrite: ghost ? false : (opts.depthWrite ?? true),
    });

  if (typeId === 'barricade') {
    const matWood = makeMat(0x8c5a32);
    const matDark = makeMat(0x54361d);
    for (const sx of [-0.65, 0, 0.65]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.45, 6), matWood);
      stake.position.set(sx, 0.68, 0);
      stake.rotation.x = 0.28;
      stake.castShadow = !ghost;
      grp.add(stake);

      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), matDark);
      brace.position.set(sx, 0.52, -0.22);
      brace.rotation.x = -0.35;
      grp.add(brace);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.22), matDark);
    rail.position.set(0, 0.68, 0.04);
    rail.castShadow = !ghost;
    grp.add(rail);
  } else if (typeId === 'spike') {
    const matBase = makeMat(0x4a3b2c);
    const matSteel = makeMat(0xcfd8dc, { roughness: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 2.1), matBase);
    base.position.y = 0.05;
    base.receiveShadow = !ghost;
    grp.add(base);

    const spikes = [];
    for (const [sx, sz] of [
      [-0.55, -0.55],
      [0.55, -0.55],
      [0, 0],
      [-0.55, 0.55],
      [0.55, 0.55],
    ]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 5), matSteel);
      sp.position.set(sx, 0.38, sz);
      sp.castShadow = !ghost;
      grp.add(sp);
      spikes.push(sp);
    }
    grp.userData.spikes = spikes;
  } else if (typeId === 'scarecrow') {
    const matPost = makeMat(0x5c3c22);
    const matStraw = makeMat(0xe0a94d);
    const matShirt = makeMat(0xc45133);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.9, 6), matPost);
    post.position.y = 0.95;
    post.castShadow = !ghost;
    grp.add(post);

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.12), matPost);
    crossbar.position.y = 1.45;
    grp.add(crossbar);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 7), matShirt);
    body.position.y = 1.24;
    body.castShadow = !ghost;
    grp.add(body);

    const head = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      makeMat(0xf4a261, { emissive: 0x7a3a10, emissiveIntensity: 0.35 })
    );
    head.position.y = 1.84;
    head.castShadow = !ghost;
    grp.add(head);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.32, 7), matStraw);
    hat.position.y = 2.15;
    grp.add(hat);
  } else if (typeId === 'mud') {
    const matMire = makeMat(0x4f3b2b, { roughness: 0.95, transparent: true, opacity: ghost ? 0.5 : 0.88 });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.35, 22), matMire);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.03;
    disc.receiveShadow = !ghost;
    grp.add(disc);

    const matRim = makeMat(0x3a2b1e);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.4, 22), matRim);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    grp.add(ring);

    const bubbles = [];
    for (const [bx, bz, r] of [
      [-0.75, -0.45, 0.18],
      [0.85, 0.35, 0.22],
      [0.15, -0.95, 0.15],
    ]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 6), matMire);
      b.position.set(bx, 0.05, bz);
      grp.add(b);
      bubbles.push(b);
    }
    grp.userData.bubbles = bubbles;
  } else if (typeId === 'firepot') {
    const matPot = makeMat(0x5c4b43);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.42, 0.65, 10), matPot);
    pot.position.y = 0.32;
    pot.castShadow = !ghost;
    grp.add(pot);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.48, 1.66, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff6b35,
        transparent: true,
        opacity: ghost ? 0.4 : 0.35,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    grp.add(ring);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.82, 7),
      makeMat(0xff7b29, { emissive: 0xff4500, emissiveIntensity: 0.9 })
    );
    flame.position.y = 0.88;
    grp.add(flame);
    grp.userData.flame = flame;
  }

  return grp;
}

/**
 * Runtime entity for player-placed tactical obstacles & traps.
 */
export class Trap3D {
  constructor(scene, x, z, rotationY, typeId) {
    const cfg = GAME_CONFIG.TRAPS.find((t) => t.id === typeId) || GAME_CONFIG.TRAPS[0];
    this.scene = scene;
    this.id = cfg.id;
    this.name = cfg.name;
    this.cfg = cfg;
    this.x = x;
    this.z = z;
    this.rotationY = rotationY;
    this.radius = cfg.radius;
    this.blockRadius = cfg.blockRadius || cfg.radius;
    this.blocking = Boolean(cfg.blocking);
    this.maxHp = cfg.maxHp;
    this.hp = cfg.maxHp;
    this.alive = true;

    this.cooldown = 0;
    this.triggerFlash = 0;
    this.hitFlashTimer = 0;
    this.animTime = Math.random() * 5;

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    this.visual = buildTrapVisual(cfg.id, false);
    this.visual.rotation.y = rotationY;
    this.group.add(this.visual);

    // Floating HP bar
    this.hpGroup = new THREE.Group();
    this.hpGroup.position.y = cfg.id === 'scarecrow' ? 2.55 : cfg.id === 'barricade' ? 1.65 : 1.15;
    this.hpGroup.visible = false;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.DoubleSide })
    );
    this.hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xffb703, side: THREE.DoubleSide })
    );
    this.hpFill.position.z = 0.01;
    this.hpGroup.add(bg, this.hpFill);
    this.group.add(this.hpGroup);

    scene.add(this.group);
  }

  takeDamage(amount) {
    if (!this.alive || amount <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.12;
    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpGroup.visible = this.hp < this.maxHp && this.hp > 0;
    this.hpFill.scale.x = Math.max(0.01, ratio);
    this.hpFill.position.x = -(1 - ratio) * 0.51;
    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  update(dt, cameraPos) {
    if (!this.alive) return;
    this.animTime += dt;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.triggerFlash > 0) this.triggerFlash = Math.max(0, this.triggerFlash - dt);

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const flash = this.hitFlashTimer > 0;
      this.visual.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive && this.id !== 'firepot') {
          o.material.emissive.setHex(flash ? 0xff7b54 : 0x000000);
          o.material.emissiveIntensity = flash ? 0.65 : 0;
        }
      });
    }

    if (this.hpGroup.visible && cameraPos) {
      this.hpGroup.lookAt(cameraPos);
    }

    if (this.visual.userData.spikes) {
      const pop = this.triggerFlash > 0 ? 1.35 : 1.0;
      for (const sp of this.visual.userData.spikes) {
        sp.scale.y = pop;
      }
    }
    if (this.visual.userData.bubbles) {
      this.visual.userData.bubbles.forEach((b, i) => {
        b.position.y = 0.05 + Math.abs(Math.sin(this.animTime * 2.4 + i * 1.7)) * 0.06;
      });
    }
    if (this.visual.userData.flame) {
      const s = 0.88 + Math.sin(this.animTime * 11) * 0.16;
      this.visual.userData.flame.scale.set(s, 0.9 + Math.cos(this.animTime * 14) * 0.18, s);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
