import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const gltfLoader = new GLTFLoader();
const modelCache = new Map();

function loadRawGltf(url) {
  if (!modelCache.has(url)) {
    const promise = new Promise((resolve, reject) => {
      gltfLoader.load(url, resolve, undefined, reject);
    });
    modelCache.set(url, promise);
  }
  return modelCache.get(url);
}

/**
 * Loads a cached CC0 GLB model, clones skinned rigs safely with SkeletonUtils,
 * normalizes its pivot to ground y = 0 at the requested height, and wires an
 * AnimationMixer controller. Returns null cleanly on failure so callers keep
 * their code-built 3D fallback shapes.
 */
export async function loadNormalizedModel(url, { targetHeight = 1.6, tintColor = null } = {}) {
  try {
    const gltf = await loadRawGltf(url);
    const root = SkeletonUtils.clone(gltf.scene);

    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const safeHeight = Math.max(0.01, size.y);
    const scale = targetHeight / safeHeight;

    const wrapper = new THREE.Group();
    root.scale.setScalar(scale);
    root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    wrapper.add(root);

    const meshes = [];
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = obj.material.clone();
          if (tintColor !== null && obj.material.color) {
            obj.material.color.lerp(new THREE.Color(tintColor), 0.55);
          }
          obj.userData.baseEmissive = obj.material.emissive
            ? obj.material.emissive.clone()
            : new THREE.Color(0x000000);
        }
        meshes.push(obj);
      }
    });

    const mixer = gltf.animations && gltf.animations.length > 0 ? new THREE.AnimationMixer(root) : null;
    const actions = new Map();
    if (mixer) {
      for (const clip of gltf.animations) {
        actions.set(clip.name, mixer.clipAction(clip));
      }
    }

    let currentAction = null;
    let currentKey = '';

    const findClipAction = (candidates) => {
      for (const needle of candidates) {
        const lower = needle.toLowerCase();
        for (const [name, action] of actions.entries()) {
          if (name.toLowerCase() === lower || name.toLowerCase().endsWith(`|${lower}`)) {
            return { name, action };
          }
        }
        for (const [name, action] of actions.entries()) {
          if (name.toLowerCase().includes(lower)) {
            return { name, action };
          }
        }
      }
      return null;
    };

    const controller = {
      wrapper,
      meshes,
      sizeY: targetHeight,
      hasAnimations: Boolean(mixer && actions.size > 0),
      play(candidates, { once = false, timeScale = 1 } = {}) {
        if (!mixer || actions.size === 0) return;
        const list = Array.isArray(candidates) ? candidates : [candidates];
        const found = findClipAction(list);
        if (!found) return;
        if (currentKey === found.name && !once) {
          found.action.timeScale = timeScale;
          return;
        }
        const next = found.action;
        next.reset();
        next.timeScale = timeScale;
        next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
        next.clampWhenFinished = once;
        if (currentAction && currentAction !== next) {
          next.crossFadeFrom(currentAction, 0.14, true);
        }
        next.play();
        currentAction = next;
        currentKey = found.name;
      },
      update(dt) {
        if (mixer) mixer.update(dt);
      },
      setHitFlash(active, flashHex = 0xffffff) {
        for (const mesh of meshes) {
          if (!mesh.material?.emissive) continue;
          if (active) {
            mesh.material.emissive.setHex(flashHex);
            mesh.material.emissiveIntensity = 0.72;
          } else {
            mesh.material.emissive.copy(mesh.userData.baseEmissive || new THREE.Color(0x000000));
            mesh.material.emissiveIntensity = 0;
          }
        }
      },
    };

    if (controller.hasAnimations) {
      controller.play(['Idle', 'MonsterArmature|Idle', 'Frog_Idle', 'Spider_Idle']);
    }

    return controller;
  } catch {
    return null;
  }
}
