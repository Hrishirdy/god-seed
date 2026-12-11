import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';
import { drawWoodPanel } from '../ui/woodPanel.js';

export class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const font = ART_THEME.FONT_FAMILY;

    // ------------------------------------------------------------------
    // TOP LEFT: Player Health (wood-and-leaf card)
    // ------------------------------------------------------------------
    const leftPanel = this.add.graphics().setDepth(10);
    drawWoodPanel(leftPanel, 12, 8, 232, 50, { radius: 10 });

    this.add.image(34, 33, 'icon_heart').setScale(0.58).setDepth(11);
    this.add
      .text(54, 15, 'HERO HP', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: ART_THEME.WOOD_UI.TEXT_GOLD,
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setDepth(11);

    this.playerHpText = this.add
      .text(230, 15, '100/100', {
        fontFamily: font,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(1, 0)
      .setDepth(11);

    this.playerBarBg = this.add.graphics().setDepth(11);
    this.playerBarFill = this.add.graphics().setDepth(12);

    // ------------------------------------------------------------------
    // TOP CENTER: Tree Health, Stage & Water Progress
    // ------------------------------------------------------------------
    const centerPanel = this.add.graphics().setDepth(10);
    drawWoodPanel(centerPanel, 256, 8, 512, 54, { radius: 10 });

    this.stageText = this.add
      .text(WIDTH / 2, 14, 'Stage 1/5 • Seed', {
        fontFamily: font,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#b8f2b6',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(11);

    // Tree HP sub-bar (left half of center panel)
    this.add
      .text(274, 34, 'TREE', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: ART_THEME.WOOD_UI.TEXT_CREAM,
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2,
      })
      .setDepth(11);
    this.treeBarBg = this.add.graphics().setDepth(11);
    this.treeBarFill = this.add.graphics().setDepth(12);
    this.treeHpText = this.add
      .text(406, 39, '120/120', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(0.5)
      .setDepth(13);

    // Water progress sub-bar (right half of center panel)
    this.add
      .text(514, 34, 'WATER', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#8cf0ff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2,
      })
      .setDepth(11);
    this.waterProgBg = this.add.graphics().setDepth(11);
    this.waterProgFill = this.add.graphics().setDepth(12);
    this.neededText = this.add
      .text(655, 39, '0/5L (5L left)', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(0.5)
      .setDepth(13);

    // ------------------------------------------------------------------
    // TOP RIGHT: Coins, Fire Aura & Mute Pill
    // ------------------------------------------------------------------
    const rightPanel = this.add.graphics().setDepth(10);
    drawWoodPanel(rightPanel, 780, 8, 232, 50, { radius: 10 });

    this.add.image(800, 33, 'icon_coin').setScale(0.58).setDepth(11);
    this.coinsText = this.add
      .text(816, 33, '0', {
        fontFamily: font,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(11);

    this.add.image(882, 33, 'icon_aura').setScale(0.58).setDepth(11);
    this.auraText = this.add
      .text(898, 33, '0', {
        fontFamily: font,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ff9f43',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(11);

    this.soundBtn = this.add
      .text(998, 33, 'SFX ON', {
        fontFamily: font,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#a8e6cf',
        backgroundColor: '#241a14',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(1, 0.5)
      .setDepth(12)
      .setInteractive({ useHandCursor: true });
    this.soundBtn.on('pointerdown', () => this.scene.get('GameScene').toggleMute());

    // ------------------------------------------------------------------
    // BOTTOM LEFT: Water Carried Card
    // ------------------------------------------------------------------
    const botLeftPanel = this.add.graphics().setDepth(10);
    drawWoodPanel(botLeftPanel, 12, HEIGHT - 54, 246, 46, { radius: 10, nails: false });

    this.vesselIcon = this.add.image(38, HEIGHT - 31, 'vessel_spoon').setScale(0.56).setDepth(11);
    this.waterText = this.add
      .text(64, HEIGHT - 45, 'Water: 0/1L (Spoon)', {
        fontFamily: font,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8cf0ff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setDepth(11);
    this.carriedBg = this.add.graphics().setDepth(11);
    this.carriedFill = this.add.graphics().setDepth(12);

    // ------------------------------------------------------------------
    // BOTTOM CENTER: Subtle Compact Controls + Pause Pill
    // ------------------------------------------------------------------
    this.add
      .text(WIDTH / 2 - 22, HEIGHT - 16, 'WASD Move  •  E Water  •  Space/Click Attack  •  [P] Pause', {
        fontFamily: font,
        fontSize: '12px',
        color: '#e6dec8',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    // ------------------------------------------------------------------
    // BOTTOM RIGHT: Weapon Card + [Tab] Shop Button
    // ------------------------------------------------------------------
    const botRightPanel = this.add.graphics().setDepth(10);
    drawWoodPanel(botRightPanel, WIDTH - 258, HEIGHT - 54, 246, 46, { radius: 10, nails: false });

    this.weaponIcon = this.add
      .image(WIDTH - 230, HEIGHT - 31, 'icon_fist')
      .setScale(0.62)
      .setDepth(11);
    this.weaponText = this.add
      .text(WIDTH - 202, HEIGHT - 31, 'Fist', {
        fontFamily: font,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(0, 0.5)
      .setDepth(11);

    const shopBtn = this.makeWoodButton(
      WIDTH - 64,
      HEIGHT - 31,
      86,
      30,
      'SHOP [Tab]',
      0x4ca65a,
      0x62c370,
      true,
      () => this.scene.get('GameScene').toggleShop()
    );
    shopBtn.setDepth(12);

    // ------------------------------------------------------------------
    // BOSS HEALTH BAR & WAVE WARNING BANNER
    // ------------------------------------------------------------------
    this.bossBanner = this.add.container(WIDTH / 2, 88).setDepth(40).setVisible(false);
    const bossBg = this.add.graphics();
    drawWoodPanel(bossBg, -210, -20, 420, 42, {
      radius: 10,
      bg: 0x3b1a14,
      inner: 0x54241b,
      highlight: 0xff8a5b,
      leaves: false,
      nails: false,
    });
    const bossIcon = this.add.image(-184, 1, 'boss_lake_guardian').setScale(0.24);
    this.bossTitle = this.add
      .text(-162, -13, 'BOSS', {
        fontFamily: font,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(0, 0);
    this.bossHpValueText = this.add
      .text(196, -13, '0/0', {
        fontFamily: font,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffeaa7',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
      .setOrigin(1, 0);
    this.bossBarBg = this.add.graphics();
    this.bossBarFill = this.add.graphics();
    this.bossBanner.add([
      bossBg,
      bossIcon,
      this.bossTitle,
      this.bossHpValueText,
      this.bossBarBg,
      this.bossBarFill,
    ]);

    this.waveWarningBanner = this.add.container(WIDTH / 2, 134).setDepth(45).setVisible(false);
    this.waveWarnBg = this.add.graphics();
    this.waveWarnText = this.add
      .text(0, 0, '', {
        fontFamily: font,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffeaa7',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.waveWarningBanner.add([this.waveWarnBg, this.waveWarnText]);

    this.endOverlay = null;
    this.shopOverlay = null;
    this.pauseOverlay = null;

    const gameScene = this.scene.get('GameScene');
    gameScene.events.on('hud-update', this.updateHud, this);
    gameScene.events.on('game-end', this.showEndScreen, this);
    gameScene.events.on('shop-toggle', this.handleShopToggle, this);
    gameScene.events.on('shop-refresh', this.renderShopContents, this);
    gameScene.events.on('pause-toggle', this.handlePauseToggle, this);
    gameScene.events.on('wave-warning', this.showWaveWarning, this);

    if (gameScene.player && gameScene.tree) {
      gameScene.emitHudState();
    }

    this.events.once('shutdown', () => {
      gameScene.events.off('hud-update', this.updateHud, this);
      gameScene.events.off('game-end', this.showEndScreen, this);
      gameScene.events.off('shop-toggle', this.handleShopToggle, this);
      gameScene.events.off('shop-refresh', this.renderShopContents, this);
      gameScene.events.off('pause-toggle', this.handlePauseToggle, this);
      gameScene.events.off('wave-warning', this.showWaveWarning, this);
    });
  }

  drawBar(bgGfx, fillGfx, x, y, w, h, value, max, color) {
    const ratio = max > 0 ? Phaser.Math.Clamp(value / max, 0, 1) : 0;
    bgGfx.clear();
    bgGfx.fillStyle(0x1f140e, 1);
    bgGfx.fillRoundedRect(x, y, w, h, 5);
    bgGfx.lineStyle(2, ART_THEME.OUTLINE_DARK, 1);
    bgGfx.strokeRoundedRect(x, y, w, h, 5);

    fillGfx.clear();
    if (ratio > 0) {
      fillGfx.fillStyle(color, 1);
      fillGfx.fillRoundedRect(x + 2, y + 2, Math.max(3, (w - 4) * ratio), h - 4, 3);
      // Soft top sheen
      fillGfx.fillStyle(0xffffff, 0.22);
      fillGfx.fillRoundedRect(x + 3, y + 3, Math.max(2, (w - 6) * ratio), Math.max(2, (h - 6) * 0.4), 2);
    }
  }

  updateHud(state) {
    // Top Left: Hero HP
    this.drawBar(
      this.playerBarBg,
      this.playerBarFill,
      54,
      33,
      176,
      16,
      state.playerHp,
      state.playerMaxHp,
      0x58c964
    );
    this.playerHpText.setText(`${Math.ceil(state.playerHp)}/${state.playerMaxHp}`);

    // Top Center: Tree HP, Stage & Water Progress
    this.stageText.setText(`Stage ${state.stageNumber}/5 • ${state.stageName}`);
    this.drawBar(
      this.treeBarBg,
      this.treeBarFill,
      314,
      32,
      184,
      15,
      state.treeHp,
      state.treeMaxHp,
      0x6fd448
    );
    this.treeHpText.setText(`${Math.ceil(state.treeHp)}/${state.treeMaxHp}`);

    const waterGoal = state.waterToNext || 1;
    const waterCurr = state.isMaxStage ? 1 : state.waterInStage ?? 0;
    this.drawBar(
      this.waterProgBg,
      this.waterProgFill,
      562,
      32,
      190,
      15,
      waterCurr,
      state.isMaxStage ? 1 : waterGoal,
      state.bossLocked ? 0xff7b54 : 0x4cc9f0
    );

    if (state.isMaxStage) {
      this.neededText.setText('God Tree Achieved!');
    } else if (state.bossLocked) {
      this.neededText.setText('Defeat Boss!');
    } else {
      this.neededText.setText(`${waterCurr}/${waterGoal}L (${state.waterNeeded}L left)`);
    }

    // Top Right: Coins, Fire Aura & Sound
    this.coinsText.setText(`${state.coins}`);
    this.auraText.setText(`${state.aura}`);
    this.soundBtn.setText(state.muted ? 'SFX OFF' : 'SFX ON');
    this.soundBtn.setColor(state.muted ? '#b8ae99' : '#a8e6cf');

    // Bottom Left: Water Carried
    const vesselKey =
      state.waterName === 'Tank'
        ? 'vessel_tank'
        : state.waterName === 'Bucket'
          ? 'vessel_bucket'
          : 'vessel_spoon';
    this.vesselIcon.setTexture(vesselKey);
    this.waterText.setText(`Water: ${state.water}/${state.waterCapacity}L (${state.waterName})`);
    this.drawBar(
      this.carriedBg,
      this.carriedFill,
      64,
      GAME_CONFIG.HEIGHT - 26,
      180,
      11,
      state.water,
      state.waterCapacity,
      0x4cc9f0
    );

    // Bottom Right: Equipped Weapon
    const weaponKey =
      state.weaponName === 'Gun'
        ? 'weapon_gun'
        : state.weaponName === 'Katana'
          ? 'weapon_katana'
          : 'icon_fist';
    this.weaponIcon
      .setTexture(weaponKey)
      .setScale(state.weaponName === 'Katana' ? 0.44 : state.weaponName === 'Gun' ? 0.54 : 0.62);
    this.weaponText.setText(state.weaponName);

    // Boss banner
    if (state.boss) {
      this.bossBanner.setVisible(true);
      this.bossTitle.setText(state.boss.name.toUpperCase());
      this.bossHpValueText.setText(`${Math.ceil(state.boss.hp)}/${state.boss.maxHp}`);
      this.drawBar(
        this.bossBarBg,
        this.bossBarFill,
        -162,
        4,
        358,
        11,
        state.boss.hp,
        state.boss.maxHp,
        0xff595e
      );
    } else {
      this.bossBanner.setVisible(false);
    }
  }

  showWaveWarning(message, accentColor = 0xffd166) {
    this.waveWarnText.setText(message);
    const w = Math.max(320, this.waveWarnText.width + 48);
    drawWoodPanel(this.waveWarnBg, -w / 2, -18, w, 36, {
      radius: 10,
      bg: 0x451f16,
      inner: 0x632e21,
      highlight: accentColor,
      leaves: false,
      nails: false,
    });

    this.tweens.killTweensOf(this.waveWarningBanner);
    this.waveWarningBanner.setVisible(true).setAlpha(0).setScale(0.92);
    this.tweens.add({
      targets: this.waveWarningBanner,
      alpha: 1,
      scale: 1,
      duration: 240,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(2200, () => {
          if (!this.waveWarningBanner.visible) return;
          this.tweens.add({
            targets: this.waveWarningBanner,
            alpha: 0,
            duration: 380,
            onComplete: () => this.waveWarningBanner.setVisible(false),
          });
        });
      },
    });
  }

  handlePauseToggle(isPaused) {
    if (!isPaused) {
      if (this.pauseOverlay) {
        this.pauseOverlay.destroy();
        this.pauseOverlay = null;
      }
      return;
    }
    if (this.pauseOverlay || this.endOverlay || this.shopOverlay) return;

    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;
    const overlay = this.add.container(0, 0).setDepth(95);
    this.pauseOverlay = overlay;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x0b0907, 0.68).setInteractive();
    overlay.add(dim);

    const cardW = 360;
    const cardH = 260;
    const modal = this.add.container(cx, cy).setScale(0.85).setAlpha(0);
    const panel = this.add.graphics();
    drawWoodPanel(panel, -cardW / 2, -cardH / 2, cardW, cardH, { radius: 14 });
    modal.add(panel);

    modal.add(
      this.add
        .text(0, -84, 'PAUSED', {
          fontFamily: ART_THEME.FONT_FAMILY,
          fontSize: '30px',
          fontStyle: 'bold',
          color: '#ffd166',
          stroke: ART_THEME.OUTLINE_HEX,
          strokeThickness: 4,
        })
        .setOrigin(0.5)
    );

    const resumeBtn = this.makeWoodButton(0, -18, 210, 44, 'RESUME [P]', 0x4ca65a, 0x62c370, true, () => {
      this.scene.get('GameScene').togglePause(false);
    });
    const shopBtn = this.makeWoodButton(0, 38, 210, 44, 'OPEN SHOP [Tab]', 0x8f5b34, 0xa86f44, true, () => {
      this.scene.get('GameScene').toggleShop(true);
    });
    const restartBtn = this.makeWoodButton(0, 94, 210, 40, 'RESTART RUN', 0x9e3b33, 0xb84a40, true, () => {
      this.scene.get('GameScene').restartGame();
    });

    modal.add([resumeBtn, shopBtn, restartBtn]);
    overlay.add(modal);

    this.tweens.add({
      targets: modal,
      scale: 1,
      alpha: 1,
      duration: 200,
      ease: 'Back.easeOut',
    });
  }

  handleShopToggle(isOpen, snapshot) {
    if (!isOpen) {
      if (this.shopOverlay) {
        this.shopOverlay.destroy();
        this.shopOverlay = null;
      }
      return;
    }
    this.renderShopContents(snapshot, true);
  }

  renderShopContents(snapshot, animate = false) {
    if (this.shopOverlay) {
      this.shopOverlay.destroy();
      this.shopOverlay = null;
    }

    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2 + 6;
    const panelW = 760;
    const panelH = 446;

    const overlay = this.add.container(0, 0).setDepth(90);
    this.shopOverlay = overlay;

    const dim = this.add.rectangle(cx, HEIGHT / 2, WIDTH, HEIGHT, 0x0b0907, 0.72).setInteractive();
    overlay.add(dim);

    const modal = this.add.container(cx, cy);
    if (animate) {
      modal.setScale(0.92).setAlpha(0);
    }
    overlay.add(modal);

    const bg = this.add.graphics();
    drawWoodPanel(bg, -panelW / 2, -panelH / 2, panelW, panelH, { radius: 14 });
    bg.lineStyle(2, 0x241a14, 0.75);
    bg.lineBetween(-panelW / 2 + 24, -panelH / 2 + 66, panelW / 2 - 24, -panelH / 2 + 66);
    bg.lineBetween(0, -panelH / 2 + 78, 0, panelH / 2 - 44);
    modal.add(bg);

    modal.add(
      this.add.text(-panelW / 2 + 28, -panelH / 2 + 20, 'UPGRADE SHOP', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 4,
      })
    );

    // Header currencies
    modal.add(this.add.image(66, -panelH / 2 + 34, 'icon_coin').setScale(0.62));
    modal.add(
      this.add
        .text(84, -panelH / 2 + 34, `${snapshot.coins}`, {
          fontFamily: fontOrDefault(),
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#ffd166',
          stroke: ART_THEME.OUTLINE_HEX,
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
    );

    modal.add(this.add.image(154, -panelH / 2 + 34, 'icon_aura').setScale(0.62));
    modal.add(
      this.add
        .text(172, -panelH / 2 + 34, `${snapshot.aura}`, {
          fontFamily: fontOrDefault(),
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#ff9f43',
          stroke: ART_THEME.OUTLINE_HEX,
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
    );

    const closeBtn = this.makeWoodButton(
      panelW / 2 - 72,
      -panelH / 2 + 34,
      98,
      34,
      'Close [Tab]',
      0x6b4730,
      0x855a3e,
      true,
      () => this.scene.get('GameScene').toggleShop(false)
    );
    modal.add(closeBtn);

    // Left Column: Water Vessels
    modal.add(
      this.add.text(-panelW / 2 + 28, -panelH / 2 + 80, 'WATER VESSELS (Coins)', {
        fontFamily: fontOrDefault(),
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#8cf0ff',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
    );

    const vesselIcons = { spoon: 'vessel_spoon', bucket: 'vessel_bucket', tank: 'vessel_tank' };
    GAME_CONFIG.WATER_UPGRADES.forEach((item, idx) => {
      const cardY = -panelH / 2 + 110 + idx * 96;
      const isEquipped = idx === snapshot.waterUpgradeIndex;
      const isOwned = idx < snapshot.waterUpgradeIndex;
      const canBuy = idx > snapshot.waterUpgradeIndex && snapshot.coins >= item.costCoins;
      const isLocked = !isEquipped && !isOwned && !canBuy;

      this.addShopItemCard(modal, {
        x: -panelW / 2 + 24,
        y: cardY,
        w: 334,
        iconKey: vesselIcons[item.id] || 'vessel_spoon',
        title: `${item.name} • ${item.capacity}L`,
        effect: item.description,
        costLabel: item.costCoins === 0 ? 'Starter' : `${item.costCoins} Coins`,
        costIcon: item.costCoins > 0 ? 'icon_coin' : null,
        state: isEquipped ? 'equipped' : isOwned ? 'owned' : canBuy ? 'buy' : 'locked',
        btnText: isEquipped ? 'EQUIPPED' : isOwned ? 'OWNED' : canBuy ? 'BUY' : 'LOCKED',
        isLocked,
        onClick: () => this.scene.get('GameScene').buyWaterUpgrade(idx),
      });
    });

    // Right Column: Weapons
    modal.add(
      this.add.text(24, -panelH / 2 + 80, 'WEAPONS (Fire Aura)', {
        fontFamily: fontOrDefault(),
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ff9f43',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2.5,
      })
    );

    const ownedSet = new Set(snapshot.ownedWeapons || ['fist']);
    const weaponIcons = { fist: 'icon_fist', katana: 'weapon_katana', gun: 'weapon_gun' };
    GAME_CONFIG.WEAPON_UPGRADES.forEach((item, idx) => {
      const cardY = -panelH / 2 + 110 + idx * 96;
      const isOwned = ownedSet.has(item.id);
      const isEquipped = idx === snapshot.weaponIndex;
      const canBuy = !isOwned && snapshot.aura >= item.costAura;
      const isLocked = !isOwned && !canBuy;

      this.addShopItemCard(modal, {
        x: 22,
        y: cardY,
        w: 334,
        iconKey: weaponIcons[item.id] || 'icon_fist',
        title: `${item.name} • ${item.damage} DMG`,
        effect: item.description,
        costLabel: item.costAura === 0 ? 'Starter' : `${item.costAura} Fire Aura`,
        costIcon: item.costAura > 0 ? 'icon_aura' : null,
        state: isEquipped ? 'equipped' : isOwned ? 'equip' : canBuy ? 'buy' : 'locked',
        btnText: isEquipped ? 'EQUIPPED' : isOwned ? 'EQUIP' : canBuy ? 'BUY' : 'LOCKED',
        isLocked,
        onClick: () => this.scene.get('GameScene').buyOrEquipWeapon(idx),
      });
    });

    modal.add(
      this.add
        .text(0, panelH / 2 - 22, 'Defeat Mudlings & Fangs for Coins  •  Defeat Lake Guardians for Fire Aura', {
          fontFamily: fontOrDefault(),
          fontSize: '12px',
          color: ART_THEME.WOOD_UI.TEXT_MUTED,
        })
        .setOrigin(0.5)
    );

    if (animate) {
      this.tweens.add({
        targets: modal,
        scale: 1,
        alpha: 1,
        duration: 180,
        ease: 'Back.easeOut',
      });
    }
  }

  addShopItemCard(modal, cfg) {
    const h = 84;
    const box = this.add.graphics();
    const isEquipped = cfg.state === 'equipped';
    const bgCol = isEquipped ? 0x2c4732 : cfg.isLocked ? 0x291e16 : 0x452f1e;
    const borderCol = isEquipped ? 0x62c370 : cfg.isLocked ? 0x3b2a1e : 0x7a5436;

    box.fillStyle(bgCol, 1);
    box.fillRoundedRect(cfg.x, cfg.y, cfg.w, h, 10);
    box.lineStyle(2.2, ART_THEME.OUTLINE_DARK, 1);
    box.strokeRoundedRect(cfg.x, cfg.y, cfg.w, h, 10);
    box.lineStyle(1.4, borderCol, 0.75);
    box.strokeRoundedRect(cfg.x + 2, cfg.y + 2, cfg.w - 4, h - 4, 8);

    // Icon slot frame
    box.fillStyle(0x261810, 0.9);
    box.fillRoundedRect(cfg.x + 10, cfg.y + 12, 60, 60, 8);
    box.lineStyle(2, ART_THEME.OUTLINE_DARK, 1);
    box.strokeRoundedRect(cfg.x + 10, cfg.y + 12, 60, 60, 8);
    modal.add(box);

    const iconScale = cfg.iconKey === 'weapon_katana' ? 0.62 : cfg.iconKey === 'weapon_gun' ? 0.72 : 0.76;
    const icon = this.add.image(cfg.x + 40, cfg.y + 42, cfg.iconKey).setScale(iconScale);
    if (cfg.isLocked) icon.setAlpha(0.55);
    modal.add(icon);

    if (cfg.isLocked) {
      modal.add(this.add.image(cfg.x + 58, cfg.y + 58, 'icon_lock').setScale(0.65));
    }

    modal.add(
      this.add.text(cfg.x + 80, cfg.y + 12, cfg.title, {
        fontFamily: fontOrDefault(),
        fontSize: '15px',
        fontStyle: 'bold',
        color: cfg.isLocked ? '#bdb09a' : '#f7efd8',
      })
    );

    modal.add(
      this.add.text(cfg.x + 80, cfg.y + 34, cfg.effect, {
        fontFamily: fontOrDefault(),
        fontSize: '12px',
        color: cfg.isLocked ? '#998b74' : '#d5c7ab',
      })
    );

    if (cfg.costIcon) {
      modal.add(this.add.image(cfg.x + 88, cfg.y + 62, cfg.costIcon).setScale(0.42));
    }
    modal.add(
      this.add.text(cfg.costIcon ? cfg.x + 100 : cfg.x + 80, cfg.y + 54, cfg.costLabel, {
        fontFamily: fontOrDefault(),
        fontSize: '12px',
        fontStyle: 'bold',
        color: cfg.costIcon === 'icon_aura' ? '#ff9f43' : '#ffd166',
      })
    );

    const actionable = cfg.state === 'buy' || cfg.state === 'equip';
    const btnBg =
      cfg.state === 'equipped'
        ? 0x3b6e42
        : cfg.state === 'buy'
          ? 0x4ca65a
          : cfg.state === 'equip'
            ? 0xb87d2e
            : 0x3d2e24;
    const btnHover = cfg.state === 'equip' ? 0xd4953f : 0x62c370;

    const btn = this.makeWoodButton(
      cfg.x + cfg.w - 50,
      cfg.y + h / 2,
      80,
      34,
      cfg.btnText,
      btnBg,
      btnHover,
      actionable,
      cfg.onClick
    );
    modal.add(btn);
  }

  makeWoodButton(x, y, w, h, label, bgColor, hoverColor, enabled, onClick) {
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    const draw = (hover) => {
      bg.clear();
      bg.fillStyle(hover && enabled ? hoverColor : bgColor, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      bg.lineStyle(1.5, enabled ? 0xffe8b6 : 0x5c4a3b, 0.7);
      bg.strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 6);
      bg.lineStyle(2.4, ART_THEME.OUTLINE_DARK, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    };
    draw(false);

    const txt = this.add
      .text(0, 0, label, {
        fontFamily: fontOrDefault(),
        fontSize: '12px',
        fontStyle: 'bold',
        color: enabled ? '#ffffff' : '#9c8e78',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    c.add([bg, txt]);
    c.setSize(w, h);
    if (enabled) {
      c.setInteractive({ useHandCursor: true });
      c.on('pointerover', () => draw(true));
      c.on('pointerout', () => draw(false));
      c.on('pointerdown', onClick);
    }
    return c;
  }

  showEndScreen(payload) {
    if (this.shopOverlay) {
      this.shopOverlay.destroy();
      this.shopOverlay = null;
    }
    if (this.pauseOverlay) {
      this.pauseOverlay.destroy();
      this.pauseOverlay = null;
    }
    if (this.endOverlay) return;

    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const won = payload.won;

    const overlay = this.add.container(0, 0).setDepth(100);
    this.endOverlay = overlay;

    if (!won) {
      const dim = this.add.rectangle(cx, HEIGHT / 2, WIDTH, HEIGHT, 0x0d0a08, 0.7);
      overlay.add(dim);
    }

    const cardW = 490;
    const cardH = won ? 196 : 226;
    const cardY = won ? HEIGHT - 134 : HEIGHT / 2;

    const modal = this.add.container(cx, cardY).setScale(0.84).setAlpha(0);
    const card = this.add.graphics();
    drawWoodPanel(card, -cardW / 2, -cardH / 2, cardW, cardH, {
      radius: 14,
      bg: won ? 0x2d4a2f : 0x45231b,
      inner: won ? 0x3b613e : 0x5c2f25,
      highlight: won ? 0xffd166 : 0xff7b54,
    });
    modal.add(card);

    const emblem = this.add
      .image(0, -cardH / 2 + 26, won ? 'tree_stage_1' : 'icon_heart')
      .setScale(won ? 0.42 : 0.72);
    if (!won) emblem.setTint(0x888078);
    modal.add(emblem);

    const title = this.add
      .text(0, -cardH / 2 + 64, won ? 'GOD TREE AWAKENED!' : 'GAME OVER', {
        fontFamily: fontOrDefault(),
        fontSize: '30px',
        fontStyle: 'bold',
        color: won ? '#ffd166' : '#ff857a',
        stroke: ART_THEME.OUTLINE_HEX,
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const bodyMsg = won
      ? `The barren land blooms green!\nGreat Wealth Received: +${payload.wealth} Coins  •  1 New Seed Dropped`
      : `${payload.reason}\nReached Stage ${payload.stageNumber}/5 (${payload.stageName})`;

    const body = this.add
      .text(0, 8, bodyMsg, {
        fontFamily: fontOrDefault(),
        fontSize: '15px',
        color: '#f7efd8',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    const btn = this.makeWoodButton(
      0,
      cardH / 2 - 36,
      196,
      44,
      won ? 'PLAY AGAIN' : 'RESTART',
      0x4ca65a,
      0x62c370,
      true,
      () => this.scene.get('GameScene').restartGame()
    );

    modal.add([title, body, btn]);
    overlay.add(modal);

    this.tweens.add({
      targets: modal,
      scale: 1,
      alpha: 1,
      duration: 280,
      ease: 'Back.easeOut',
    });
  }
}

function fontOrDefault() {
  return ART_THEME.FONT_FAMILY;
}
