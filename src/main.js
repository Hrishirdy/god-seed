import { Game3D } from './game/Game3D.js';
import { Overlay2D } from './ui/Overlay2D.js';

const container = document.getElementById('game-container');
const overlayRoot = document.getElementById('ui-overlay');

const overlay = new Overlay2D(overlayRoot);
const game = new Game3D(container, overlay);
if (typeof window !== 'undefined') {
  window.__GOD_SEED__ = game;
}
