import { GAME_CONFIG } from '../config.js';

const VESSEL_ICONS = {
  spoon: '/assets/hero/vessel_spoon.svg',
  bucket: '/assets/hero/vessel_bucket.svg',
  tank: '/assets/hero/vessel_tank.svg',
};

const WEAPON_ICONS = {
  fist: '/assets/ui/icon_fist.svg',
  katana: '/assets/hero/weapon_katana.svg',
  gun: '/assets/hero/weapon_gun.svg',
};

/**
 * Clean 2D HTML/CSS HUD, Shop, Pause, Victory, Game Over & floating damage overlay
 * rendered over the Three.js 3D canvas.
 */
export class Overlay2D {
  constructor(root) {
    this.root = root;
    this.callbacks = {};
    this.render();
    this.cacheElements();
    this.bindButtons();
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks || {};
  }

  render() {
    this.root.innerHTML = `
      <div id="float-layer" class="float-layer"></div>

      <div id="hud-layer" class="hud-layer hidden">
        <div class="hud-top">
          <div class="wood-card hud-left">
            <div class="bar-row">
              <span class="label gold">❤️ HERO HP</span>
              <span id="hud-hero-hp-txt" class="val">100/100</span>
            </div>
            <div class="bar-track"><div id="hud-hero-hp-fill" class="bar-fill hp"></div></div>
            <div class="bar-row small-top">
              <span class="label cyan">⚡ STAMINA</span>
              <span id="hud-stamina-txt" class="val">100/100</span>
            </div>
            <div class="bar-track thin"><div id="hud-stamina-fill" class="bar-fill stam"></div></div>
          </div>

          <div class="wood-card hud-center">
            <div id="hud-stage-txt" class="stage-title">Stage 1/5 • Seed</div>
            <div class="center-bars">
              <div class="sub-bar">
                <div class="bar-row"><span class="label green">🌳 TREE</span><span id="hud-tree-hp-txt" class="val">120/120</span></div>
                <div class="bar-track"><div id="hud-tree-hp-fill" class="bar-fill tree"></div></div>
              </div>
              <div class="sub-bar">
                <div class="bar-row"><span class="label water">💧 WATER</span><span id="hud-water-prog-txt" class="val">0/5L</span></div>
                <div class="bar-track"><div id="hud-water-prog-fill" class="bar-fill water-fill"></div></div>
              </div>
            </div>
          </div>

          <div class="wood-card hud-right">
            <div class="currency-row">
              <span class="pill gold">🪙 <strong id="hud-coins">0</strong></span>
              <span class="pill fire">🔥 <strong id="hud-aura">0</strong></span>
              <button id="btn-hud-mute" class="mini-btn" type="button">SFX ON</button>
              <button id="btn-hud-pause" class="mini-btn" type="button">Pause</button>
            </div>
          </div>
        </div>

        <div id="boss-banner" class="boss-banner hidden">
          <div class="bar-row">
            <span id="boss-name-txt" class="label gold">LAKE GUARDIAN</span>
            <span id="boss-hp-txt" class="val">120/120</span>
          </div>
          <div class="bar-track thin"><div id="boss-hp-fill" class="boss-bar-fill"></div></div>
        </div>

        <div id="hud-prompt" class="prompt-pill hidden">Press E — Collect Water</div>
        <div id="hud-toast" class="toast-pill hidden"></div>

        <div class="hud-bottom">
          <div class="wood-card bot-card" style="display:flex;align-items:center;gap:8px;min-width:215px;">
            <img id="hud-vessel-img" src="/assets/hero/vessel_spoon.svg" width="24" height="24" alt="" />
            <div style="flex:1;">
              <div class="label water" id="hud-water-carried" style="font-size:12px;">Water: 0/1L (Spoon)</div>
              <div class="bar-track thin" style="margin-top:3px;"><div id="hud-carried-fill" class="bar-fill water-fill"></div></div>
            </div>
          </div>

          <div class="bot-hints">
            Arrows: Move &nbsp;•&nbsp; Space: Attack &nbsp;•&nbsp; E: Water &nbsp;•&nbsp; Q/Shift: Super &nbsp;•&nbsp; Tab: Shop &nbsp;•&nbsp; Esc: Pause
          </div>

          <div class="wood-card bot-card right" style="display:flex;align-items:center;gap:8px;">
            <button id="btn-super" class="super-btn" type="button">⚡ SUPER [Q]</button>
            <img id="hud-weapon-img" src="/assets/ui/icon_fist.svg" width="22" height="22" alt="" />
            <span class="label gold" id="hud-weapon">Fist</span>
            <button id="btn-hud-shop" class="mini-btn" style="background:#4ca65a;" type="button">Shop [Tab]</button>
          </div>
        </div>
      </div>

      <div id="start-screen" class="modal-backdrop">
        <div class="wood-modal start-modal">
          <div class="badge-seed">🌱 3D EDITION</div>
          <h1>GOD SEED</h1>
          <p class="subtitle">Small Beginnings — Nurture One Tiny Seed Into the Glowing God Tree</p>

          <div class="controls-grid">
            <div class="ctrl-item"><strong>Arrow Keys</strong><span>Move (Up = away from camera)</span></div>
            <div class="ctrl-item"><strong>Space</strong><span>Attack (auto-aims nearby)</span></div>
            <div class="ctrl-item"><strong>E</strong><span>Fill at Lake / Pour on Tree</span></div>
            <div class="ctrl-item"><strong>Q / Shift</strong><span>Super Power (uses Stamina)</span></div>
            <div class="ctrl-item"><strong>Tab</strong><span>Open Upgrade Shop</span></div>
            <div class="ctrl-item"><strong>Esc / M</strong><span>Pause &nbsp;•&nbsp; Mute Sound</span></div>
          </div>

          <button id="btn-start" class="wood-btn primary" type="button">PLANT THE SEED</button>
          <p style="margin-top:12px;font-size:11px;color:#b8aa90;">
            3D Models: Quaternius (CC0) &amp; Procedural Three.js • Audio: Web Audio Synth
          </p>
        </div>
      </div>

      <div id="shop-screen" class="modal-backdrop hidden">
        <div class="wood-modal shop-modal">
          <div class="shop-header">
            <h2>UPGRADE SHOP</h2>
            <div class="shop-currencies">
              <span class="pill gold">🪙 <span id="shop-coins">0</span></span>
              <span class="pill fire">🔥 <span id="shop-aura">0</span></span>
              <button id="btn-shop-close" class="mini-btn" type="button">Close [Tab]</button>
            </div>
          </div>
          <div class="shop-cols">
            <div>
              <div class="shop-col-title water">WATER VESSELS (Coins)</div>
              <div id="shop-water-list"></div>
            </div>
            <div>
              <div class="shop-col-title weapon">WEAPONS (Fire Aura)</div>
              <div id="shop-weapon-list"></div>
            </div>
          </div>
        </div>
      </div>

      <div id="pause-screen" class="modal-backdrop hidden">
        <div class="wood-modal pause-modal">
          <h2>PAUSED</h2>
          <div class="modal-actions">
            <button id="btn-resume" class="wood-btn primary" type="button">RESUME [Esc]</button>
            <button id="btn-pause-shop" class="wood-btn" style="background:#8f5b34;" type="button">OPEN SHOP [Tab]</button>
            <button id="btn-restart" class="wood-btn danger" type="button">RESTART RUN</button>
          </div>
        </div>
      </div>

      <div id="end-screen" class="modal-backdrop hidden">
        <div class="wood-modal start-modal" style="width:450px;">
          <h2 id="end-title">GAME OVER</h2>
          <p id="end-body" class="subtitle"></p>
          <button id="btn-end-restart" class="wood-btn primary" type="button">RESTART</button>
        </div>
      </div>
    `;
  }

  cacheElements() {
    this.floatLayer = this.root.querySelector('#float-layer');
    this.hudLayer = this.root.querySelector('#hud-layer');
    this.startScreen = this.root.querySelector('#start-screen');
    this.shopScreen = this.root.querySelector('#shop-screen');
    this.pauseScreen = this.root.querySelector('#pause-screen');
    this.endScreen = this.root.querySelector('#end-screen');

    this.heroHpTxt = this.root.querySelector('#hud-hero-hp-txt');
    this.heroHpFill = this.root.querySelector('#hud-hero-hp-fill');
    this.staminaTxt = this.root.querySelector('#hud-stamina-txt');
    this.staminaFill = this.root.querySelector('#hud-stamina-fill');
    this.stageTxt = this.root.querySelector('#hud-stage-txt');
    this.treeHpTxt = this.root.querySelector('#hud-tree-hp-txt');
    this.treeHpFill = this.root.querySelector('#hud-tree-hp-fill');
    this.waterProgTxt = this.root.querySelector('#hud-water-prog-txt');
    this.waterProgFill = this.root.querySelector('#hud-water-prog-fill');
    this.coinsEl = this.root.querySelector('#hud-coins');
    this.auraEl = this.root.querySelector('#hud-aura');
    this.muteBtn = this.root.querySelector('#btn-hud-mute');
    this.vesselImg = this.root.querySelector('#hud-vessel-img');
    this.waterCarriedEl = this.root.querySelector('#hud-water-carried');
    this.carriedFill = this.root.querySelector('#hud-carried-fill');
    this.weaponImg = this.root.querySelector('#hud-weapon-img');
    this.weaponEl = this.root.querySelector('#hud-weapon');
    this.superBtn = this.root.querySelector('#btn-super');
    this.bossBanner = this.root.querySelector('#boss-banner');
    this.bossNameTxt = this.root.querySelector('#boss-name-txt');
    this.bossHpTxt = this.root.querySelector('#boss-hp-txt');
    this.bossHpFill = this.root.querySelector('#boss-hp-fill');
    this.shopCoinsEl = this.root.querySelector('#shop-coins');
    this.shopAuraEl = this.root.querySelector('#shop-aura');
    this.shopWaterList = this.root.querySelector('#shop-water-list');
    this.shopWeaponList = this.root.querySelector('#shop-weapon-list');
    this.endTitle = this.root.querySelector('#end-title');
    this.endBody = this.root.querySelector('#end-body');
    this.endRestartBtn = this.root.querySelector('#btn-end-restart');
    this.promptEl = this.root.querySelector('#hud-prompt');
    this.toastEl = this.root.querySelector('#hud-toast');
    this.toastTimer = null;
  }

  bindButtons() {
    this.root.querySelector('#btn-start').addEventListener('click', () => this.callbacks.onStart?.());
    this.root.querySelector('#btn-hud-pause').addEventListener('click', () => this.callbacks.onPause?.());
    this.root.querySelector('#btn-hud-shop').addEventListener('click', () => this.callbacks.onToggleShop?.());
    this.root.querySelector('#btn-shop-close').addEventListener('click', () => this.callbacks.onToggleShop?.(false));
    this.muteBtn.addEventListener('click', () => this.callbacks.onToggleMute?.());
    this.superBtn.addEventListener('click', () => this.callbacks.onSuperPower?.());
    this.root.querySelector('#btn-resume').addEventListener('click', () => this.callbacks.onResume?.());
    this.root.querySelector('#btn-pause-shop').addEventListener('click', () => this.callbacks.onToggleShop?.(true));
    this.root.querySelector('#btn-restart').addEventListener('click', () => this.callbacks.onRestart?.());
    this.endRestartBtn.addEventListener('click', () => this.callbacks.onRestart?.());
  }

  showStartScreen() {
    this.startScreen.classList.remove('hidden');
    this.hudLayer.classList.add('hidden');
  }

  hideStartScreen() {
    this.startScreen.classList.add('hidden');
  }

  showPauseScreen() {
    this.pauseScreen.classList.remove('hidden');
  }

  hidePauseScreen() {
    this.pauseScreen.classList.add('hidden');
  }

  showShop(snapshot) {
    this.renderShop(snapshot);
    this.shopScreen.classList.remove('hidden');
  }

  hideShop() {
    this.shopScreen.classList.add('hidden');
  }

  renderShop(s) {
    this.shopCoinsEl.textContent = `${s.coins}`;
    this.shopAuraEl.textContent = `${s.aura}`;

    this.shopWaterList.innerHTML = '';
    GAME_CONFIG.WATER_UPGRADES.forEach((item, idx) => {
      const isEquipped = idx === s.waterUpgradeIndex;
      const isOwned = idx < s.waterUpgradeIndex;
      const canBuy = idx > s.waterUpgradeIndex && s.coins >= item.costCoins;
      const state = isEquipped ? 'equipped' : isOwned ? 'owned' : canBuy ? 'buy' : 'locked';
      const label = isEquipped ? 'EQUIPPED' : isOwned ? 'OWNED' : canBuy ? 'BUY' : '🔒 LOCKED';

      const card = document.createElement('div');
      card.className = `shop-card ${state === 'equipped' ? 'equipped' : state === 'locked' ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="shop-icon-box"><img src="${VESSEL_ICONS[item.id]}" alt="" /></div>
        <div class="shop-info">
          <div class="name">${item.name} (${item.capacity}L)</div>
          <div class="desc">${item.description}</div>
          <div class="cost">${item.costCoins === 0 ? 'Starter' : `🪙 ${item.costCoins} Coins`}</div>
        </div>
        <button class="shop-action-btn ${state === 'owned' ? 'equipped' : state}" ${state === 'buy' ? '' : 'disabled'}>${label}</button>
      `;
      if (state === 'buy') {
        card.querySelector('button').addEventListener('click', () => this.callbacks.onBuyWater?.(idx));
      }
      this.shopWaterList.appendChild(card);
    });

    const ownedSet = new Set(s.ownedWeapons || ['fist']);
    this.shopWeaponList.innerHTML = '';
    GAME_CONFIG.WEAPON_UPGRADES.forEach((item, idx) => {
      const isOwned = ownedSet.has(item.id);
      const isEquipped = idx === s.weaponIndex;
      const canBuy = !isOwned && s.aura >= item.costAura;
      const state = isEquipped ? 'equipped' : isOwned ? 'equip' : canBuy ? 'buy' : 'locked';
      const label = isEquipped ? 'EQUIPPED' : isOwned ? 'EQUIP' : canBuy ? 'BUY' : '🔒 LOCKED';

      const card = document.createElement('div');
      card.className = `shop-card ${state === 'equipped' ? 'equipped' : state === 'locked' ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="shop-icon-box"><img src="${WEAPON_ICONS[item.id]}" alt="" /></div>
        <div class="shop-info">
          <div class="name">${item.name} (${item.damage} DMG)</div>
          <div class="desc">${item.description}</div>
          <div class="cost aura">${item.costAura === 0 ? 'Starter' : `🔥 ${item.costAura} Fire Aura`}</div>
        </div>
        <button class="shop-action-btn ${state}" ${state === 'buy' || state === 'equip' ? '' : 'disabled'}>${label}</button>
      `;
      if (state === 'buy' || state === 'equip') {
        card.querySelector('button').addEventListener('click', () => this.callbacks.onBuyWeapon?.(idx));
      }
      this.shopWeaponList.appendChild(card);
    });
  }

  showHud(visible) {
    this.hudLayer.classList.toggle('hidden', !visible);
  }

  updateHud(s) {
    const heroPct = Math.max(0, Math.min(100, (s.heroHp / Math.max(1, s.heroMaxHp)) * 100));
    this.heroHpTxt.textContent = `${Math.ceil(s.heroHp)}/${s.heroMaxHp}`;
    this.heroHpFill.style.width = `${heroPct}%`;

    const stamPct = Math.max(0, Math.min(100, (s.stamina / Math.max(1, s.maxStamina)) * 100));
    this.staminaTxt.textContent = `${Math.floor(s.stamina)}/${s.maxStamina}`;
    this.staminaFill.style.width = `${stamPct}%`;

    this.stageTxt.textContent = `Stage ${s.stageNumber}/5 • ${s.stageName}`;
    const treePct = Math.max(0, Math.min(100, (s.treeHp / Math.max(1, s.treeMaxHp)) * 100));
    this.treeHpTxt.textContent = `${Math.ceil(s.treeHp)}/${s.treeMaxHp}`;
    this.treeHpFill.style.width = `${treePct}%`;

    const waterPct = s.waterToNext > 0 ? (s.waterInStage / s.waterToNext) * 100 : 100;
    this.waterProgTxt.textContent = s.bossLocked
      ? 'Defeat Boss!'
      : s.waterToNext > 0
        ? `${s.waterInStage}/${s.waterToNext}L`
        : 'MAX';
    this.waterProgFill.style.width = `${Math.min(100, waterPct)}%`;

    this.coinsEl.textContent = `${s.coins}`;
    this.auraEl.textContent = `${s.aura}`;
    this.muteBtn.textContent = s.muted ? 'SFX OFF' : 'SFX ON';

    const vKey = s.waterName.toLowerCase();
    if (VESSEL_ICONS[vKey]) this.vesselImg.src = VESSEL_ICONS[vKey];
    this.waterCarriedEl.textContent = `Water: ${s.water}/${s.waterCapacity}L (${s.waterName})`;
    this.carriedFill.style.width = `${Math.min(100, (s.water / Math.max(1, s.waterCapacity)) * 100)}%`;

    const wKey = s.weaponName.toLowerCase();
    if (WEAPON_ICONS[wKey]) this.weaponImg.src = WEAPON_ICONS[wKey];
    this.weaponEl.textContent = s.weaponName;

    const ready = s.stamina >= (s.superCost || 75);
    this.superBtn.classList.toggle('ready', ready);
    this.superBtn.textContent = ready
      ? '⚡ SUPER [Q]'
      : `⚡ ${Math.floor((s.stamina / (s.superCost || 75)) * 100)}%`;

    if (s.boss) {
      this.bossBanner.classList.remove('hidden');
      this.bossNameTxt.textContent = s.boss.name.toUpperCase();
      this.bossHpTxt.textContent = `${Math.ceil(s.boss.hp)}/${s.boss.maxHp}`;
      this.bossHpFill.style.width = `${Math.max(0, (s.boss.hp / Math.max(1, s.boss.maxHp)) * 100)}%`;
    } else {
      this.bossBanner.classList.add('hidden');
    }
  }

  spawnDamageText(screenX, screenY, text, color = '#ffd166') {
    const el = document.createElement('div');
    el.className = 'dmg-float';
    el.textContent = text;
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;
    el.style.color = color;
    this.floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 780);
  }

  setPrompt(text) {
    if (!text) {
      this.promptEl.classList.add('hidden');
    } else {
      this.promptEl.textContent = text;
      this.promptEl.classList.remove('hidden');
    }
  }

  showToast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 1800);
  }

  showEndScreen(won, msg) {
    this.endScreen.classList.toggle('end-win-bottom', won);
    this.endTitle.textContent = won ? 'GOD TREE AWAKENED!' : 'GAME OVER';
    this.endBody.textContent = msg;
    this.endRestartBtn.textContent = won ? 'PLAY AGAIN' : 'RESTART';
    this.endScreen.classList.remove('hidden');
  }

  hideEndScreen() {
    this.endScreen.classList.add('hidden');
    this.endScreen.classList.remove('end-win-bottom');
  }
}
