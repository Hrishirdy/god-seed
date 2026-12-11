import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

export class StartScene extends Phaser.Scene {
  constructor() {
    super('StartScene');
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    // Background atmosphere
    const bg = this.add.graphics();
    bg.fillStyle(0x1b1713, 1);
    bg.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle radial glow behind title seed
    bg.fillStyle(0x2e6f40, 0.14);
    bg.fillCircle(cx, cy - 110, 170);
    bg.fillStyle(0x6ab04c, 0.16);
    bg.fillCircle(cx, cy - 110, 95);

    // Tiny seed icon
    bg.fillStyle(GAME_CONFIG.COLORS.TREE_SEED, 1);
    bg.fillEllipse(cx, cy - 120, 28, 36);
    bg.lineStyle(2, 0x3e2723, 1);
    bg.strokeEllipse(cx, cy - 120, 28, 36);
    bg.fillStyle(0xa8d582, 1);
    bg.fillTriangle(cx - 5, cy - 134, cx + 5, cy - 134, cx, cy - 148);

    this.add
      .text(cx, cy - 58, 'GOD SEED', {
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#f4d35e',
        stroke: '#0d0b09',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, cy - 14, 'Small Beginnings — Nurture one tiny seed into the God Tree', {
        fontSize: '16px',
        color: '#d8cfb8',
      })
      .setOrigin(0.5);

    // Short instructions card
    const cardW = 540;
    const cardH = 156;
    const card = this.add.graphics();
    card.fillStyle(0x26201a, 0.92);
    card.fillRoundedRect(cx - cardW / 2, cy + 16, cardW, cardH, 10);
    card.lineStyle(2, 0x4d4033, 1);
    card.strokeRoundedRect(cx - cardW / 2, cy + 16, cardW, cardH, 10);

    const lines = [
      'WASD  — Move around the barren land',
      'E     — Collect water at the lake / Pour water on the tree',
      'SPACE / CLICK — Attack monsters & bosses',
      'TAB   — Open the Upgrade Shop',
    ];

    this.add
      .text(cx, cy + 36, 'CONTROLS', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f4d35e',
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, cy + 102, lines.join('\n'), {
        fontSize: '15px',
        color: '#ece4d0',
        lineSpacing: 8,
        align: 'left',
      })
      .setOrigin(0.5);

    // Start button
    const btnW = 220;
    const btnH = 52;
    const btnY = cy + 216;
    const btnContainer = this.add.container(cx, btnY);
    const btnBg = this.add.graphics();

    const drawBtn = (hover) => {
      btnBg.clear();
      btnBg.fillStyle(hover ? 0x5cb85c : 0x449d44, 1);
      btnBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 10);
      btnBg.lineStyle(2, 0xb8e994, 1);
      btnBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 10);
    };
    drawBtn(false);

    const btnText = this.add
      .text(0, 0, 'PLANT THE SEED', {
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    btnContainer.add([btnBg, btnText]);
    btnContainer.setSize(btnW, btnH);
    btnContainer.setInteractive({ useHandCursor: true });

    btnContainer.on('pointerover', () => drawBtn(true));
    btnContainer.on('pointerout', () => drawBtn(false));
    btnContainer.on('pointerdown', () => this.startGame());

    this.input.keyboard.once('keydown-ENTER', () => this.startGame());
    this.input.keyboard.once('keydown-SPACE', () => this.startGame());
  }

  startGame() {
    this.scene.start('GameScene');
    this.scene.launch('UIScene');
  }
}
