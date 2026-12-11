import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';

export class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONFIG;

    // Top HUD bar backdrop
    const hudBg = this.add.graphics();
    hudBg.fillStyle(0x161310, 0.86);
    hudBg.fillRect(0, 0, WIDTH, 58);
    hudBg.lineStyle(1, 0x45392e, 1);
    hudBg.lineBetween(0, 58, WIDTH, 58);

    // Player HP
    this.add.text(16, 10, 'PLAYER HP', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#cfd8dc',
    });
    this.playerBarBg = this.add.graphics();
    this.playerBarFill = this.add.graphics();
    this.playerHpText = this.add.text(162, 26, '100/100', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffffff',
    });

    // Tree HP
    this.add.text(236, 10, 'TREE HP', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#cfd8dc',
    });
    this.treeBarBg = this.add.graphics();
    this.treeBarFill = this.add.graphics();
    this.treeHpText = this.add.text(382, 26, '120/120', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffffff',
    });

    // Water carried & equipped weapon
    this.waterText = this.add.text(466, 12, 'Water: 0/1L (Spoon)', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#7fe7ff',
    });
    this.weaponText = this.add.text(655, 12, 'Weapon: Fist', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#f7b267',
    });

    // Coins & Aura
    this.coinsText = this.add.text(466, 35, 'Coins: 0', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ffd166',
    });
    this.auraText = this.add.text(580, 35, 'Fire Aura: 0', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ff7b54',
    });

    // Tree stage & water still needed (top right)
    this.stageText = this.add
      .text(WIDTH - 16, 11, 'Stage 1/5: Seed', {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#a8e6cf',
      })
      .setOrigin(1, 0);

    this.neededText = this.add
      .text(WIDTH - 16, 33, 'Water needed: 5L', {
        fontSize: '13px',
        color: '#e6dec8',
      })
      .setOrigin(1, 0);

    // Bottom subtle control reminder + clickable sound toggle
    this.add
      .text(
        WIDTH / 2 - 44,
        HEIGHT - 12,
        'WASD: Move   |   E: Collect / Pour Water   |   Space / Click: Attack   |   Tab: Shop',
        {
          fontSize: '12px',
          color: '#b8ae99',
        }
      )
      .setOrigin(0.5);

    this.soundText = this.add
      .text(WIDTH - 16, HEIGHT - 12, '[M] Sound: ON', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#a8e6cf',
      })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true });
    this.soundText.on('pointerdown', () => {
      this.scene.get('GameScene').toggleMute();
    });

    this.endOverlay = null;
    this.shopOverlay = null;

    // Boss health bar banner (hidden unless a stage boss is active)
    this.bossBanner = this.add.container(WIDTH / 2, 78).setDepth(40).setVisible(false);
    const bossCard = this.add.graphics();
    bossCard.fillStyle(0x1f120f, 0.9);
    bossCard.fillRoundedRect(-190, -16, 380, 38, 8);
    bossCard.lineStyle(1.5, 0xff7b54, 1);
    bossCard.strokeRoundedRect(-190, -16, 380, 38, 8);
    this.bossTitle = this.add
      .text(-178, -11, 'BOSS', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffb870',
      })
      .setOrigin(0, 0);
    this.bossHpValueText = this.add
      .text(178, -11, '0/0', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffeaa7',
      })
      .setOrigin(1, 0);
    this.bossBarBg = this.add.graphics();
    this.bossBarFill = this.add.graphics();
    this.bossBanner.add([
      bossCard,
      this.bossTitle,
      this.bossHpValueText,
      this.bossBarBg,
      this.bossBarFill,
    ]);

    const gameScene = this.scene.get('GameScene');
    gameScene.events.on('hud-update', this.updateHud, this);
    gameScene.events.on('game-end', this.showEndScreen, this);
    gameScene.events.on('shop-toggle', this.handleShopToggle, this);
    gameScene.events.on('shop-refresh', this.renderShopContents, this);

    if (gameScene.player && gameScene.tree) {
      gameScene.emitHudState();
    }

    this.events.once('shutdown', () => {
      gameScene.events.off('hud-update', this.updateHud, this);
      gameScene.events.off('game-end', this.showEndScreen, this);
      gameScene.events.off('shop-toggle', this.handleShopToggle, this);
      gameScene.events.off('shop-refresh', this.renderShopContents, this);
    });
  }

  drawBar(bgGfx, fillGfx, x, y, w, h, value, max, color) {
    const ratio = max > 0 ? Phaser.Math.Clamp(value / max, 0, 1) : 0;
    bgGfx.clear();
    bgGfx.fillStyle(GAME_CONFIG.COLORS.HP_BG, 1);
    bgGfx.fillRoundedRect(x, y, w, h, 4);
    bgGfx.lineStyle(1, 0x52463a, 1);
    bgGfx.strokeRoundedRect(x, y, w, h, 4);

    fillGfx.clear();
    if (ratio > 0) {
      fillGfx.fillStyle(color, 1);
      fillGfx.fillRoundedRect(x + 1, y + 1, Math.max(2, (w - 2) * ratio), h - 2, 3);
    }
  }

  updateHud(state) {
    this.drawBar(
      this.playerBarBg,
      this.playerBarFill,
      16,
      27,
      138,
      16,
      state.playerHp,
      state.playerMaxHp,
      GAME_CONFIG.COLORS.HP_PLAYER
    );
    this.playerHpText.setText(`${Math.ceil(state.playerHp)}/${state.playerMaxHp}`);

    this.drawBar(
      this.treeBarBg,
      this.treeBarFill,
      236,
      27,
      138,
      16,
      state.treeHp,
      state.treeMaxHp,
      GAME_CONFIG.COLORS.HP_TREE
    );
    this.treeHpText.setText(`${Math.ceil(state.treeHp)}/${state.treeMaxHp}`);

    this.waterText.setText(`Water: ${state.water}/${state.waterCapacity}L (${state.waterName})`);
    this.weaponText.setText(`Weapon: ${state.weaponName}`);
    this.coinsText.setText(`Coins: ${state.coins}`);
    this.auraText.setText(`Fire Aura: ${state.aura}`);

    this.stageText.setText(`Stage ${state.stageNumber}/5: ${state.stageName}`);
    if (this.soundText) {
      this.soundText.setText(state.muted ? '[M] Sound: OFF' : '[M] Sound: ON');
      this.soundText.setColor(state.muted ? '#b8ae99' : '#a8e6cf');
    }
    if (state.isMaxStage) {
      this.neededText.setText('God Tree Achieved!');
    } else if (state.bossLocked) {
      this.neededText.setText('Defeat the Boss to evolve!');
    } else {
      this.neededText.setText(`Water needed: ${state.waterNeeded}L`);
    }

    if (state.boss) {
      this.bossBanner.setVisible(true);
      this.bossTitle.setText(`BOSS: ${state.boss.name.toUpperCase()}`);
      this.bossHpValueText.setText(`${Math.ceil(state.boss.hp)}/${state.boss.maxHp}`);
      this.drawBar(
        this.bossBarBg,
        this.bossBarFill,
        -178,
        5,
        356,
        11,
        state.boss.hp,
        state.boss.maxHp,
        0xff6b35
      );
    } else {
      this.bossBanner.setVisible(false);
    }
  }

  handleShopToggle(isOpen, snapshot) {
    if (!isOpen) {
      if (this.shopOverlay) {
        this.shopOverlay.destroy();
        this.shopOverlay = null;
      }
      return;
    }

    this.renderShopContents(snapshot);
  }

  renderShopContents(snapshot) {
    if (this.shopOverlay) {
      this.shopOverlay.destroy();
      this.shopOverlay = null;
    }

    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2 + 12;
    const panelW = 700;
    const panelH = 420;
    const left = cx - panelW / 2;
    const top = cy - panelH / 2;

    const overlay = this.add.container(0, 0).setDepth(90);
    this.shopOverlay = overlay;

    // Dim backdrop (blocks stray clicks behind modal)
    const dim = this.add
      .rectangle(cx, HEIGHT / 2, WIDTH, HEIGHT, 0x0b0907, 0.72)
      .setInteractive();
    overlay.add(dim);

    const card = this.add.graphics();
    card.fillStyle(0x1f1a15, 0.97);
    card.fillRoundedRect(left, top, panelW, panelH, 12);
    card.lineStyle(2.5, 0xd4a373, 1);
    card.strokeRoundedRect(left, top, panelW, panelH, 12);
    // Header divider
    card.lineStyle(1, 0x45392e, 1);
    card.lineBetween(left + 20, top + 64, left + panelW - 20, top + 64);
    // Column divider
    card.lineBetween(cx, top + 78, cx, top + panelH - 54);
    overlay.add(card);

    overlay.add(
      this.add.text(left + 26, top + 18, 'UPGRADE SHOP', {
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f4d35e',
      })
    );

    overlay.add(
      this.add
        .text(left + panelW - 130, top + 24, `Coins: ${snapshot.coins}    |    Fire Aura: ${snapshot.aura}`, {
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f1ead8',
        })
        .setOrigin(1, 0)
    );

    // Close button
    const closeBtn = this.makeShopButton(
      left + panelW - 66,
      top + 32,
      92,
      32,
      'Close [Tab]',
      0x52463a,
      0x6e5e4e,
      true,
      () => this.scene.get('GameScene').toggleShop(false)
    );
    overlay.add(closeBtn);

    // Left Column: Water Vessels (Coins)
    overlay.add(
      this.add.text(left + 26, top + 78, 'WATER VESSELS (Coins)', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#7fe7ff',
      })
    );

    GAME_CONFIG.WATER_UPGRADES.forEach((item, idx) => {
      const rowY = top + 114 + idx * 82;
      this.addShopRow(overlay, {
        x: left + 24,
        y: rowY,
        w: 304,
        title: `${item.name} (${item.capacity}L)`,
        subtitle: item.description,
        status:
          idx === snapshot.waterUpgradeIndex
            ? 'EQUIPPED'
            : idx < snapshot.waterUpgradeIndex
              ? 'OWNED'
              : `${item.costCoins} Coins`,
        actionable: idx > snapshot.waterUpgradeIndex && snapshot.coins >= item.costCoins,
        isEquipped: idx === snapshot.waterUpgradeIndex,
        isOwned: idx < snapshot.waterUpgradeIndex,
        onClick: () => this.scene.get('GameScene').buyWaterUpgrade(idx),
      });
    });

    // Right Column: Weapons (Fire Aura)
    overlay.add(
      this.add.text(cx + 22, top + 78, 'WEAPONS (Fire Aura)', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ff9f43',
      })
    );

    const ownedSet = new Set(snapshot.ownedWeapons || ['fist']);
    GAME_CONFIG.WEAPON_UPGRADES.forEach((item, idx) => {
      const rowY = top + 114 + idx * 82;
      const isOwned = ownedSet.has(item.id);
      const isEquipped = idx === snapshot.weaponIndex;
      const canBuy = !isOwned && snapshot.aura >= item.costAura;
      const label = isEquipped
        ? 'EQUIPPED'
        : isOwned
          ? 'EQUIP'
          : `${item.costAura} Aura`;

      this.addShopRow(overlay, {
        x: cx + 22,
        y: rowY,
        w: 304,
        title: `${item.name} (${item.damage} DMG)`,
        subtitle: item.description,
        status: label,
        actionable: (isOwned && !isEquipped) || canBuy,
        isEquipped,
        isOwned,
        onClick: () => this.scene.get('GameScene').buyOrEquipWeapon(idx),
      });
    });

    // Footer tip
    overlay.add(
      this.add
        .text(
          cx,
          top + panelH - 24,
          'Defeat small monsters for Coins  •  Defeat Stage Bosses for Fire Aura',
          {
            fontSize: '13px',
            color: '#c9bfa8',
          }
        )
        .setOrigin(0.5)
    );
  }

  addShopRow(overlay, cfg) {
    const rowH = 68;
    const box = this.add.graphics();
    box.fillStyle(cfg.isEquipped ? 0x263529 : 0x2a231c, 1);
    box.fillRoundedRect(cfg.x, cfg.y, cfg.w, rowH, 8);
    box.lineStyle(1.5, cfg.isEquipped ? 0x6ab04c : 0x4d4033, 1);
    box.strokeRoundedRect(cfg.x, cfg.y, cfg.w, rowH, 8);
    overlay.add(box);

    overlay.add(
      this.add.text(cfg.x + 12, cfg.y + 12, cfg.title, {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f5efe0',
      })
    );
    overlay.add(
      this.add.text(cfg.x + 12, cfg.y + 36, cfg.subtitle, {
        fontSize: '12px',
        color: '#bdb39d',
      })
    );

    const baseColor = cfg.isEquipped
      ? 0x3b6e42
      : cfg.actionable
        ? 0x3f8f4d
        : 0x3d352e;
    const hoverColor = cfg.actionable ? 0x52ad62 : baseColor;

    const btn = this.makeShopButton(
      cfg.x + cfg.w - 54,
      cfg.y + rowH / 2,
      88,
      34,
      cfg.status,
      baseColor,
      hoverColor,
      cfg.actionable,
      cfg.onClick
    );
    overlay.add(btn);
  }

  makeShopButton(x, y, w, h, label, bgColor, hoverColor, enabled, onClick) {
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    const draw = (hover) => {
      bg.clear();
      bg.fillStyle(hover && enabled ? hoverColor : bgColor, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
      bg.lineStyle(1.5, enabled ? 0xcdeac0 : 0x5c5044, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
    };
    draw(false);

    const txt = this.add
      .text(0, 0, label, {
        fontSize: '12px',
        fontStyle: 'bold',
        color: enabled ? '#ffffff' : '#b8ae99',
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
    if (this.endOverlay) return;

    const { WIDTH, HEIGHT } = GAME_CONFIG;
    const cx = WIDTH / 2;
    const won = payload.won;

    const overlay = this.add.container(0, 0).setDepth(100);
    this.endOverlay = overlay;

    if (!won) {
      const dim = this.add.rectangle(cx, HEIGHT / 2, WIDTH, HEIGHT, 0x0d0a08, 0.68);
      overlay.add(dim);
    }

    const cardW = 460;
    const cardH = won ? 185 : 210;
    const cardY = won ? HEIGHT - 122 : HEIGHT / 2;

    const card = this.add.graphics();
    card.fillStyle(0x1e1915, 0.94);
    card.fillRoundedRect(cx - cardW / 2, cardY - cardH / 2, cardW, cardH, 12);
    card.lineStyle(2.5, won ? 0xf9ca24 : 0xe74c3c, 1);
    card.strokeRoundedRect(cx - cardW / 2, cardY - cardH / 2, cardW, cardH, 12);
    overlay.add(card);

    const title = this.add
      .text(cx, cardY - cardH / 2 + 34, won ? 'GOD TREE AWAKENED!' : 'GAME OVER', {
        fontSize: '30px',
        fontStyle: 'bold',
        color: won ? '#f9ca24' : '#ff6b6b',
      })
      .setOrigin(0.5);

    const bodyMsg = won
      ? `The barren land blooms green!\nGreat Wealth Received: +${payload.wealth} Coins  •  1 New Seed Dropped`
      : `${payload.reason}\nReached Stage ${payload.stageNumber}/5 (${payload.stageName})`;

    const body = this.add
      .text(cx, cardY - 4, bodyMsg, {
        fontSize: '15px',
        color: '#f1ead8',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    const btnW = 180;
    const btnH = 44;
    const btnY = cardY + cardH / 2 - 36;
    const btn = this.add.container(cx, btnY);
    const btnBg = this.add.graphics();
    const drawBtn = (hover) => {
      btnBg.clear();
      btnBg.fillStyle(hover ? 0x5cb85c : 0x449d44, 1);
      btnBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 8);
      btnBg.lineStyle(2, 0xb8e994, 1);
      btnBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 8);
    };
    drawBtn(false);

    const btnLabel = this.add
      .text(0, 0, won ? 'PLAY AGAIN' : 'RESTART', {
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    btn.add([btnBg, btnLabel]);
    btn.setSize(btnW, btnH);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => drawBtn(true));
    btn.on('pointerout', () => drawBtn(false));
    btn.on('pointerdown', () => {
      this.scene.get('GameScene').restartGame();
    });

    overlay.add([title, body, btn]);
  }
}
