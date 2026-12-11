/**
 * Keyboard input manager for 3D God Seed.
 * Prevents Arrow keys, Space, and Tab from scrolling or moving browser focus,
 * and clears all held keys when the window loses focus or visibility.
 */
export class InputManager {
  constructor() {
    this.held = new Set();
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

    this.clearAll = () => {
      this.held.clear();
    };

    this.onVisibility = () => {
      if (document.hidden) {
        this.held.clear();
      }
    };

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearAll);
    document.addEventListener('visibilitychange', this.onVisibility);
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
   * Returns normalized { x, z } movement vector.
   * ArrowUp is always -Z (away from camera).
   */
  getMoveVector() {
    let x = 0;
    let z = 0;
    if (this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('ArrowRight')) x += 1;
    if (this.held.has('ArrowUp')) z -= 1;
    if (this.held.has('ArrowDown')) z += 1;

    if (x !== 0 && z !== 0) {
      const inv = 1 / Math.SQRT2;
      x *= inv;
      z *= inv;
    }
    return { x, z };
  }

  isAttackHeld() {
    return this.held.has('Space');
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearAll);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.held.clear();
  }
}
