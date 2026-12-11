/**
 * Keyboard & optional mouse-drag input manager for third-person 3D God Seed.
 * ArrowUp/Down = forward/back, ArrowLeft/Right = turn hero yaw,
 * Space = attack, E = water, Q/Shift = super power, Tab = shop, Esc = pause.
 * Prevents Arrows, Space, and Tab from scrolling or shifting browser focus,
 * and clears stuck inputs on window blur / visibilitychange.
 */
export class InputManager {
  constructor(dragElement = null) {
    this.held = new Set();
    this.dragElement = dragElement;
    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.mouseYaw = 0;
    this.mousePitch = 0;

    this.listeners = {
      interact: [],
      attack: [],
      superPower: [],
      shop: [],
      pause: [],
    };

    this.onKeyDown = (e) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'Tab'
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
        else if (code === 'Escape') this.emit('pause');
      }
    };

    this.onKeyUp = (e) => {
      this.held.delete(e.code);
    };

    this.onPointerDown = (e) => {
      if (e.button !== 0) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    this.onPointerMove = (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.mouseYaw = Math.max(-1.6, Math.min(1.6, this.mouseYaw - dx * 0.006));
      this.mousePitch = Math.max(-0.22, Math.min(0.35, this.mousePitch + dy * 0.004));
    };

    this.onPointerUp = () => {
      this.isDragging = false;
    };

    this.clearAll = () => {
      this.held.clear();
      this.isDragging = false;
    };

    this.onVisibility = () => {
      if (document.hidden) {
        this.held.clear();
        this.isDragging = false;
      }
    };

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearAll);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('pointermove', this.onPointerMove);
    document.addEventListener('visibilitychange', this.onVisibility);

    if (this.dragElement) {
      this.dragElement.addEventListener('pointerdown', this.onPointerDown);
    }
  }

  on(event, fn) {
    if (this.listeners[event]) {
      this.listeners[event].push(fn);
    }
  }

  emit(event) {
    const list = this.listeners[event];
    if (!list) return;
    for (const fn of list) fn();
  }

  /**
   * Tank/TPS axes:
   * - forward: +1 (ArrowUp), -1 (ArrowDown)
   * - turn: +1 (ArrowLeft, turns hero counter-clockwise/+Y), -1 (ArrowRight)
   */
  getMoveAxes() {
    const forward = (this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('ArrowDown') ? 1 : 0);
    const turn = (this.held.has('ArrowLeft') ? 1 : 0) - (this.held.has('ArrowRight') ? 1 : 0);
    return { forward, turn };
  }

  updateMouseLook(dt) {
    // Gently recenter temporary mouse look when not actively dragging
    if (!this.isDragging) {
      const turnInput = this.held.has('ArrowLeft') || this.held.has('ArrowRight');
      const recenterRate = turnInput ? 5.5 : 1.8;
      this.mouseYaw *= Math.exp(-recenterRate * dt);
      if (Math.abs(this.mouseYaw) < 0.003) this.mouseYaw = 0;
    }
  }

  resetMouseLook() {
    this.mouseYaw = 0;
    this.mousePitch = 0;
    this.isDragging = false;
  }

  isAttackHeld() {
    return this.held.has('Space');
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearAll);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.dragElement) {
      this.dragElement.removeEventListener('pointerdown', this.onPointerDown);
    }
    this.held.clear();
  }
}
