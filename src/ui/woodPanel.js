import { ART_THEME } from './theme.js';

/**
 * Draws a hand-painted wood-and-leaf fantasy UI panel onto a Phaser Graphics object.
 */
export function drawWoodPanel(g, x, y, w, h, opts = {}) {
  const {
    radius = 10,
    bg = ART_THEME.WOOD_UI.PANEL_BG,
    inner = ART_THEME.WOOD_UI.PANEL_INNER,
    border = ART_THEME.WOOD_UI.PANEL_BORDER,
    highlight = ART_THEME.WOOD_UI.PANEL_HIGHLIGHT,
    leaves = true,
    nails = true,
  } = opts;

  g.clear();

  // Outer drop shadow
  g.fillStyle(0x000000, 0.36);
  g.fillRoundedRect(x + 2, y + 4, w, h, radius);

  // Outer wood frame
  g.fillStyle(bg, 0.96);
  g.fillRoundedRect(x, y, w, h, radius);

  // Inner carved wood plank
  if (w > 16 && h > 16) {
    g.fillStyle(inner, 0.94);
    g.fillRoundedRect(x + 4, y + 4, w - 8, h - 8, Math.max(4, radius - 3));
  }

  // Subtle horizontal woodgrain lines
  g.lineStyle(1.4, bg, 0.45);
  const grainRows = Math.min(4, Math.max(1, Math.floor(h / 32)));
  for (let i = 1; i <= grainRows; i++) {
    const gy = y + (h / (grainRows + 1)) * i;
    g.beginPath();
    g.moveTo(x + 12, gy);
    g.lineTo(x + w - 12, gy);
    g.strokePath();
  }

  // Top bevel rim highlight
  g.lineStyle(2, highlight, 0.65);
  g.beginPath();
  g.moveTo(x + radius, y + 3);
  g.lineTo(x + w - radius, y + 3);
  g.strokePath();

  // Bold dark cartoon outline
  g.lineStyle(3, border, 1);
  g.strokeRoundedRect(x, y, w, h, radius);

  // Brass corner rivets
  if (nails && w >= 90 && h >= 40) {
    const pad = 9;
    const rivets = [
      [x + pad, y + pad],
      [x + w - pad, y + pad],
      [x + pad, y + h - pad],
      [x + w - pad, y + h - pad],
    ];
    for (const [rx, ry] of rivets) {
      g.fillStyle(0xd9a441, 1);
      g.fillCircle(rx, ry, 2.8);
      g.lineStyle(1.2, border, 1);
      g.strokeCircle(rx, ry, 2.8);
    }
  }

  // Hand-painted leaf accents on top-left and bottom-right corners
  if (leaves && w >= 120) {
    drawLeafSprig(g, x + 6, y + 2, -0.35);
    drawLeafSprig(g, x + w - 6, y + h - 2, 2.75);
  }
}

function drawLeafSprig(g, cx, cy, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const lx = cx + cos * 8;
  const ly = cy + sin * 8;
  g.fillStyle(ART_THEME.WOOD_UI.LEAF_ACCENT, 1);
  g.fillEllipse(lx, ly, 14, 8);
  g.lineStyle(2, ART_THEME.WOOD_UI.PANEL_BORDER, 1);
  g.strokeEllipse(lx, ly, 14, 8);
  g.fillStyle(ART_THEME.WOOD_UI.LEAF_DARK, 0.9);
  g.fillCircle(cx, cy, 3.2);
}
