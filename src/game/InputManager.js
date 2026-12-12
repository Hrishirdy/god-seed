import { WORLD_3D } from '../world/WorldConfig.js';

const SETTINGS_STORAGE_KEY = 'godseed_3d_settings';

/**
 * Pointer-lock & keyboard input manager for third-person 3D God Seed.
 * - Click canvas to lock mouse cursor; Esc releases lock and pauses.
 * - Moving mouse rotates camera yaw & pitch around hero (respects sensitivity & invert-Y).
 * - Numpad 4/6 & [ ] rotate camera yaw; Numpad 8/2 tilt camera pitch.
 * - ArrowUp/Down move forward/back relative to camera; ArrowLeft/Right strafe left/right.
 * - Prevents Arrows, Space, Tab from scrolling/focusing; clears all keys on blur.
 */
export class InputManager {
  constructor(canvasElement = null) {
    this.held = new Set();
    this.canvasElement = canvasElement;
    this.isPointerLocked = false;
    this.wasPointerLocked = false;
    this.isDraggingFallback = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.canLockChecker = () => true;

    const saved = this.loadSettings();
    this.sensitivity = saved.sensitivity;
    this.invertY = saved.invertY;

    this.camYaw = WORLD_3D.HERO_START.facing || Math.PI / 2;
    this.camPitch = WORLD_3D.CAMERA.PITCH_DEFAULT;

    this.listeners = {
      interact: [],
      attack: [],
      superPower: [],
      shop: [],
      map: [],
      mute: [],
      toggleBuild: [],
      rotateBuild: [],
      placeBuild: [],
      pause: [],
      pointerLockPause: [],
      weaponSlot: [],
      debugBalance: [],
    };

    this.onKeyDown = (e) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'Tab' ||
        code === 'F9'
      ) {
        e.preventDefault();
      }

      const wasDown = this.held.has(code);
      this.held.add(code);

      if (!wasDown) {
        if (code === 'KeyE') this.emit('interact');
        else if (code === 'Space') this.emit('attack');
        else if (code === 'KeyQ' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.emit('superPower');
        } else if (code === 'Tab') this.emit('shop');
        else if (code === 'KeyB') this.emit('toggleBuild');
        else if (code === 'KeyR') this.emit('rotateBuild');
        else if (code === 'KeyM') this.emit('map');
        else if (code === 'KeyN') this.emit('mute');
        else if (code === 'Escape') this.emit('pause');
        else if (code === 'F9') this.emit('debugBalance');
        else if (
          code === 'Digit1' ||
          code === 'Digit2' ||
          code === 'Digit3' ||
          code === 'Digit4' ||
          code === 'Digit5'
        ) {
          this.emit('weaponSlot', Number(code.slice(5)));
        }
      }
    };

    this.onKeyUp = (e) => {
      this.held.delete(e.code);
    };

    this.onMouseDown = (e) => {
      if (e.button !== 0) return;
      this.emit('placeBuild');
      if (this.canLockChecker() && !this.isPointerLocked && this.canvasElement?.requestPointerLock) {
        try {
          const maybePromise = this.canvasElement.requestPointerLock();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Graceful fallback in restricted iframes / headless browsers
        }
      }
      this.isDraggingFallback = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    this.onMouseMove = (e) => {
      let dx = 0;
      let dy = 0;
      if (this.isPointerLocked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (this.isDraggingFallback) {
        dx = e.clientX - this.lastPointerX;
        dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      } else {
        return;
      }

      const sens = this.sensitivity;
      const ySign = this.invertY ? -1 : 1;
      this.camYaw -= dx * 0.0028 * sens;
      this.wrapCamYaw();
      this.camPitch = Math.max(
        WORLD_3D.CAMERA.PITCH_MIN,
        Math.min(WORLD_3D.CAMERA.PITCH_MAX, this.camPitch + dy * 0.0024 * sens * ySign)
      );
    };

    this.onMouseUp = () => {
      this.isDraggingFallback = false;
    };

    this.onPointerLockChange = () => {
      const locked = Boolean(this.canvasElement && document.pointerLockElement === this.canvasElement);
      const exited = this.wasPointerLocked && !locked;
      this.isPointerLocked = locked;
      this.wasPointerLocked = locked;
      if (exited) {
        this.held.clear();
        this.emit('pointerLockPause');
      }
    };

    this.onPointerLockError = () => {
      this.isPointerLocked = false;
      this.wasPointerLocked = false;
    };

    this.clearAll = () => {
      this.held.clear();
      this.isDraggingFallback = false;
    };

    this.onVisibility = () => {
      if (document.hidden) {
        this.clearAll();
      }
    };

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearAll);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    document.addEventListener('visibilitychange', this.onVisibility);

    if (this.canvasElement) {
      this.canvasElement.addEventListener('mousedown', this.onMouseDown);
    }
  }

  loadSettings() {
    try {
      const raw = window.localStorage?.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          sensitivity: Math.max(0.2, Math.min(2.5, Number(parsed.sensitivity) || 1.0)),
          invertY: Boolean(parsed.invertY),
        };
      }
    } catch {
      // Ignore storage access restrictions
    }
    return { sensitivity: 1.0, invertY: false };
  }

  saveSettings() {
    try {
      window.localStorage?.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({ sensitivity: this.sensitivity, invertY: this.invertY })
      );
    } catch {
      // Ignore storage errors
    }
  }

  setSensitivity(val) {
    this.sensitivity = Math.max(0.2, Math.min(2.5, Number(val) || 1.0));
    this.saveSettings();
  }

  setInvertY(flag) {
    this.invertY = Boolean(flag);
    this.saveSettings();
  }

  setCanLockChecker(fn) {
    this.canLockChecker = fn || (() => true);
  }

  exitPointerLock() {
    this.isDraggingFallback = false;
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        this.wasPointerLocked = false; // explicit UI exit should not re-trigger pause loop
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.isPointerLocked = false;
  }

  wrapCamYaw() {
    while (this.camYaw > Math.PI) this.camYaw -= Math.PI * 2;
    while (this.camYaw < -Math.PI) this.camYaw += Math.PI * 2;
  }

  on(event, fn) {
    if (this.listeners[event]) {
      this.listeners[event].push(fn);
    }
  }

  emit(event, payload) {
    const list = this.listeners[event];
    if (!list) return;
    for (const fn of list) fn(payload);
  }

  /**
   * Keyboard camera rotation alternatives:
   * - Numpad4 / BracketLeft '['  => rotate camera left
   * - Numpad6 / BracketRight ']' => rotate camera right
   * - Numpad8 / Numpad2          => tilt camera up / down
   */
  updateKeyboardCamera(dt) {
    const yawLeft = this.held.has('Numpad4') || this.held.has('BracketLeft') ? 1 : 0;
    const yawRight = this.held.has('Numpad6') || this.held.has('BracketRight') ? 1 : 0;
    const tiltUp = this.held.has('Numpad8') ? 1 : 0;
    const tiltDown = this.held.has('Numpad2') ? 1 : 0;

    if (yawLeft || yawRight) {
      this.camYaw += (yawLeft - yawRight) * WORLD_3D.CAMERA.KB_YAW_SPEED * dt;
      this.wrapCamYaw();
    }
    if (tiltUp || tiltDown) {
      const pitchDelta = (tiltDown - tiltUp) * WORLD_3D.CAMERA.KB_PITCH_SPEED * dt;
      this.camPitch = Math.max(
        WORLD_3D.CAMERA.PITCH_MIN,
        Math.min(WORLD_3D.CAMERA.PITCH_MAX, this.camPitch + pitchDelta)
      );
    }
  }

  /**
   * Returns camera-relative movement vector in world XZ:
   * ArrowUp = forward along camera yaw, ArrowDown = back,
   * ArrowLeft = strafe left, ArrowRight = strafe right.
   */
  getCameraRelativeMoveVector(yaw = this.camYaw) {
    const fwd = (this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('ArrowDown') ? 1 : 0);
    const strafe = (this.held.has('ArrowRight') ? 1 : 0) - (this.held.has('ArrowLeft') ? 1 : 0);
    if (fwd === 0 && strafe === 0) return { x: 0, z: 0, moving: false };

    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz;
    const rz = fx;

    let vx = fx * fwd + rx * strafe;
    let vz = fz * fwd + rz * strafe;
    const len = Math.hypot(vx, vz);
    if (len > 0.0001) {
      vx /= len;
      vz /= len;
    }
    return { x: vx, z: vz, moving: true };
  }

  resetCameraAngles(yaw = WORLD_3D.HERO_START.facing || Math.PI / 2) {
    this.camYaw = yaw;
    this.wrapCamYaw();
    this.camPitch = WORLD_3D.CAMERA.PITCH_DEFAULT;
    this.isDraggingFallback = false;
  }

  isAttackHeld() {
    return this.held.has('Space');
  }

  dispose() {
    this.exitPointerLock();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearAll);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.canvasElement) {
      this.canvasElement.removeEventListener('mousedown', this.onMouseDown);
    }
    this.held.clear();
  }
}
