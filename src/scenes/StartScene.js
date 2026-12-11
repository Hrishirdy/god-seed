import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';
import { drawWoodPanel } from '../ui/woodPanel.js';

export class StartScene extends Phaser.Scene {
  constructor() {
    super('StartScene');
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONFIG;
    this.cameras.main.fadeIn(320, 16, 22, 18);
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    // Hand-painted twilight grove backdrop
    const bg = this.add.graphics();
    bg.fillStyle(0x1f2b22, 1);
    bg.fillRect(0, 0, WIDTH, HEIGHT);
    bg.fillStyle(0x2c4732, 0.55);
    bg.fillEllipse(cx, cy - 80, 680, 420);
    bg.fillStyle(0x4ca662, 0.16);
    bg.fillCircle(cx, 118, 175);

    // Corner decorative vines/trees
    this.add.image(110, 560, 'prop_edge_tree_green').setScale(1.15).setAlpha(0.7);
    this.add.image(WIDTH - 110, 560, 'prop_edge_tree_green').setScale(1.15).setAlpha(0.7);
    this.add.image(170, 595, 'prop_bush_green').setScale(0.95).setAlpha(0.8);
    this.add.image(WIDTH - 170, 595, 'prop_bush_green').setScale(0.95).setAlpha(0.8);

    // Floating golden motes in background
    for (let i = 0; i < 14; i++) {
      const mx = Phaser.Math.Between(60, WIDTH - 60);
      const my = Phaser.Math.Between(50, HEIGHT - 50);
      const mote = this.add.circle(mx, my, Phaser.Math.FloatBetween(2, 4), 0xffe478, 0.55);
      this.tweens.add({
        targets: mote,
        y: my - Phaser.Math.Between(18, 36),
        alpha: 0.15,
        duration: Phaser.Math.Between(1800, 3200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Animated glowing seed emblem
    const seedHalo = this.add.circle(cx, 108, 54, 0xb8f2b6, 0.22);
    const seedImg = this.add.image(cx, 110, 'tree_stage_1').setScale(0.92);
    this.tweens.add({
      targets: seedImg,
      y: 102,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: seedHalo,
      scale: 1.16,
      alpha: 0.34,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Title Banner
    const titleBanner = this.add.graphics();
    drawWoodPanel(titleBanner, cx - 230, 162, 460, 88, { radius: 14 });

    this.add
      .text(cx, 194, 'GOD SEED', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, 230, 'Small Beginnings • Nurture One Tiny Seed Into the God Tree', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '14px',
        color: ART_THEME.WOOD_UI.TEXT_CREAM,
      })
      .setOrigin(0.5);

    // Short 3-card visual tutorial strip
    const cards = [
      {
        title: '1. WATER [E]',
        desc: 'WASD to move.\nCollect at Lake, pour\non Seed with E.',
        icon: 'vessel_bucket',
        scale: 0.62,
      },
      {
        title: '2. DEFEND',
        desc: 'Space or Left Click\nto fight Mudlings,\nFangs & Bosses.',
        icon: 'weapon_katana',
        scale: 0.56,
      },
      {
        title: '3. GROW [TAB]',
        desc: 'Spend Coins & Fire\nAura in Shop. Evolve\nthrough 5 stages!',
        icon: 'icon_aura',
        scale: 0.78,
      },
    ];

    const cardW = 216;
    const cardH = 148;
    const gap = 22;
    const startX = cx - (cardW * 3 + gap * 2) / 2;
    const cardY = 276;

    cards.forEach((c, idx) => {
      const bx = startX + idx * (cardW + gap);
      const box = this.add.graphics();
      drawWoodPanel(box, bx, cardY, cardW, cardH, { radius: 10, leaves: idx === 0 || idx === 2 });

      const cardGroup = this.add.container(0, 14).setAlpha(0);
      const icon = this.add.image(bx + cardW / 2, cardY + 34, c.icon).setScale(c.scale);
      const title = this.add
        .text(bx + cardW / 2, cardY + 68, c.title, {
          fontFamily: ART_THEME.FONT_FAMILY,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#ffd166',
          stroke: ART_THEME.OUTLINE_HEX,
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      const desc = this.add
        .text(bx + cardW / 2, cardY + 109, c.desc, {
          fontFamily: ART_THEME.FONT_FAMILY,
          fontSize: '13px',
          color: ART_THEME.WOOD_UI.TEXT_CREAM,
          align: 'center',
          lineSpacing: 3,
        })
        .setOrigin(0.5);

      cardGroup.add([icon, title, desc]);
      this.tweens.add({
        targets: cardGroup,
        y: 0,
        alpha: 1,
        duration: 380,
        delay: 80 + idx * 90,
        ease: 'Cubic.easeOut',
      });
    });

    // Animated Start Button
    const btnW = 246;
    const btnH = 56;
    const btnY = 500;
    const btnContainer = this.add.container(cx, btnY);
    const btnBg = this.add.graphics();

    const drawBtn = (hover) => {
      btnBg.clear();
      btnBg.fillStyle(0x000000, 0.38);
      btnBg.fillRoundedRect(-btnW / 2 + 2, -btnH / 2 + 4, btnW, btnH, 12);
      btnBg.fillStyle(hover ? 0x62c370 : 0x4ca65a, 1);
      btnBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 12);
      btnBg.lineStyle(2, 0xc7f9cc, 0.85);
      btnBg.strokeRoundedRect(-btnW / 2 + 3, -btnH / 2 + 3, btnW - 6, btnH - 6, 9);
      btnBg.lineStyle(3.2, ART_THEME.OUTLINE_DARK, 1);
      btnBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 12);
    };
    drawBtn(false);

    const btnText = this.add
      .text(0, 0, 'PLANT THE SEED', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    btnContainer.add([btnBg, btnText]);
    btnContainer.setSize(btnW, btnH);
    btnContainer.setInteractive({ useHandCursor: true });

    this.tweens.add({
      targets: btnContainer,
      scale: 1.03,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    btnContainer.on('pointerover', () => drawBtn(true));
    btnContainer.on('pointerout', () => drawBtn(false));
    btnContainer.on('pointerdown', () => this.startGame());

    this.add
      .text(cx, 560, 'Press ENTER or SPACE to begin   •   [P] Pause   •   [M] Mute', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '13px',
        color: ART_THEME.WOOD_UI.TEXT_MUTED,
      })
      .setOrigin(0.5);

    this.input.keyboard.once('keydown-ENTER', () => this.startGame());
    this.input.keyboard.once('keydown-SPACE', () => this.startGame());
  }

  startGame() {
    this.scene.start('GameScene');
    this.scene.launch('UIScene');
  }
}
