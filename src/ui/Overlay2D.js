import { GAME_CONFIG } from '../config.js';
import { WORLD_3D } from '../world/WorldConfig.js';

const VESSEL_ICONS = {
  spoon: '/assets/hero/vessel_spoon.svg',
  glass: '/assets/hero/vessel_glass.svg',
  bucket: '/assets/hero/vessel_bucket.svg',
  barrel: '/assets/hero/vessel_barrel.svg',
  tank: '/assets/hero/vessel_tank.svg',
};

const WEAPON_ICONS = {
  fist: '/assets/ui/icon_fist.svg',
  katana: '/assets/hero/weapon_katana.svg',
  spear: '/assets/hero/weapon_spear.svg',
  gun: '/assets/hero/weapon_gun.svg',
  staff: '/assets/hero/weapon_staff.svg',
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
              <button id="btn-hud-map" class="mini-btn" type="button">Map [M]</button>
              <button id="btn-hud-mute" class="mini-btn" type="button">AUDIO [N]</button>
              <button id="btn-hud-pause" class="mini-btn" type="button">Pause</button>
            </div>
          </div>
        </div>

        <div id="hud-buffs" class="buff-stack"></div>

        <div id="tps-compass" class="tps-compass">
          <div class="compass-center-mark"></div>
          <span id="compass-c-n" class="compass-cardinal">N</span>
          <span id="compass-c-e" class="compass-cardinal">E</span>
          <span id="compass-c-s" class="compass-cardinal">S</span>
          <span id="compass-c-w" class="compass-cardinal">W</span>
          <div id="compass-tree" class="compass-marker tree">🌳 0m</div>
          <div id="compass-lake" class="compass-marker lake">💧 0m</div>
          <div id="compass-portal" class="compass-marker portal hidden">⚠️ 0m</div>
        </div>

        <div id="portal-warnings" class="portal-warnings"></div>

        <div id="tps-crosshair" class="tps-crosshair">
          <div class="ch-tick ch-top"></div>
          <div class="ch-tick ch-bot"></div>
          <div class="ch-tick ch-left"></div>
          <div class="ch-tick ch-right"></div>
          <div class="ch-dot"></div>
        </div>

        <div id="minimap-wrap" class="minimap-wrap" title="Click or press M for Full Map">
          <canvas id="minimap-canvas" width="132" height="132"></canvas>
          <span class="minimap-n">N</span>
          <span class="minimap-m-tag">MAP [M]</span>
        </div>

        <div id="boss-banner" class="boss-banner hidden">
          <div class="bar-row">
            <span id="boss-name-txt" class="label gold">LAKE GUARDIAN</span>
            <span id="boss-hp-txt" class="val">120/120</span>
          </div>
          <div class="bar-track thin"><div id="boss-hp-fill" class="boss-bar-fill"></div></div>
        </div>

        <div id="pointer-hint" class="pointer-hint">Click screen to lock mouse • Numpad 4/6/8/2 or [ ] to orbit</div>

        <div id="hud-prompt" class="prompt-pill hidden">Press E — Collect Water</div>
        <div id="hud-toast" class="toast-pill hidden"></div>

        <div id="cinematic-banner" class="cinematic-banner hidden">
          <div id="cinematic-title" class="cinematic-title"></div>
          <div id="cinematic-sub" class="cinematic-sub"></div>
        </div>

        <div id="tutorial-card" class="tutorial-card hidden">
          <div class="tutorial-head">
            <span>🌱 FIRST STEPS</span>
            <button id="btn-tutorial-close" class="mini-btn" type="button" style="padding:1px 6px;">OK</button>
          </div>
          <div class="tutorial-list">
            1. Turn/walk to blue Lake, press <b>E</b> to fill water.<br />
            2. Walk to the Seed &amp; press <b>E</b> to pour.<br />
            3. Attack monsters with <b>Space</b> &amp; Nova <b>Q</b>.<br />
            4. Press <b>Tab</b> for Shop upgrades!
          </div>
        </div>

        <div id="balance-panel" class="balance-panel hidden"></div>

        <div class="hud-bottom">
          <div class="wood-card bot-card" style="display:flex;align-items:center;gap:8px;min-width:215px;">
            <img id="hud-vessel-img" src="/assets/hero/vessel_spoon.svg" width="24" height="24" alt="" />
            <div style="flex:1;">
              <div class="label water" id="hud-water-carried" style="font-size:12px;">Water: 0/1L (Spoon)</div>
              <div class="bar-track thin" style="margin-top:3px;"><div id="hud-carried-fill" class="bar-fill water-fill"></div></div>
            </div>
          </div>

          <div id="build-bar" class="build-bar hidden">
            <div id="build-slots" class="build-slots"></div>
            <div class="build-subhint">Click / Space: Place • R: Rotate • 1-5: Select Trap • B / Esc: Exit Build</div>
          </div>

          <div class="bot-hints">
            Arrows: Move &nbsp;•&nbsp; Click: Look &nbsp;•&nbsp; Space: Attack &nbsp;•&nbsp; E: Water &nbsp;•&nbsp; B: Build Traps &nbsp;•&nbsp; Tab: Shop &nbsp;•&nbsp; M: Map
          </div>

          <div class="wood-card bot-card right bot-right-col">
            <div class="bot-right-row">
              <div id="hud-weapon-slots" class="weapon-slots"></div>
              <img id="hud-weapon-img" src="/assets/ui/icon_fist.svg" width="20" height="20" alt="" />
              <span class="label gold" id="hud-weapon" style="font-size:12px;white-space:nowrap;">Fist</span>
            </div>
            <div class="bot-right-row" style="width:100%;justify-content:space-between;">
              <button id="btn-super" class="super-btn" style="padding:5px 9px;font-size:11px;" type="button">⚡ SUPER [Q]</button>
              <button id="btn-hud-build" class="mini-btn" style="background:#b87d2e;padding:5px 9px;" type="button">Build [B]</button>
              <button id="btn-hud-shop" class="mini-btn" style="background:#4ca65a;padding:5px 9px;" type="button">Shop [Tab]</button>
            </div>
          </div>
        </div>
      </div>

      <div id="start-screen" class="modal-backdrop">
        <div class="wood-modal start-modal">
          <div class="badge-seed">🌱 3D EDITION</div>
          <h1>GOD SEED</h1>
          <p class="subtitle">Small Beginnings — Nurture One Tiny Seed Into the Glowing God Tree</p>

          <div class="controls-grid">
            <div class="ctrl-item"><strong>Arrow Keys</strong><span>Up/Down = Walk, Left/Right = Strafe</span></div>
            <div class="ctrl-item"><strong>Mouse / [ ] / Num</strong><span>Click canvas to lock • Numpad 4/6/8/2 orbit</span></div>
            <div class="ctrl-item"><strong>Space</strong><span>Attack / Shoot crosshair</span></div>
            <div class="ctrl-item"><strong>E</strong><span>Water / Repair Tree Defences</span></div>
            <div class="ctrl-item"><strong>B / R</strong><span>Build Mode &amp; Rotate Trap</span></div>
            <div class="ctrl-item"><strong>Tab / M / Esc</strong><span>Shop &nbsp;•&nbsp; Full Map &nbsp;•&nbsp; Pause</span></div>
          </div>

          <div class="settings-box">
            <div class="settings-row">
              <span>Mouse Sensitivity (<strong id="start-sens-val">1.0x</strong>)</span>
              <input id="start-sens-slider" type="range" min="0.2" max="2.5" step="0.1" value="1.0" />
            </div>
            <div class="settings-row">
              <label for="start-invert-y" style="cursor:pointer;">Invert Mouse Y-Axis</label>
              <input id="start-invert-y" type="checkbox" />
            </div>
          </div>

          <div class="diff-row">
            <button id="diff-easy" class="diff-btn" type="button">Easy</button>
            <button id="diff-normal" class="diff-btn active" type="button">Normal</button>
            <button id="diff-hard" class="diff-btn" type="button">Hard</button>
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
            <div>
              <div class="shop-col-title trap">TRAPS &amp; DEFENCES (Coins)</div>
              <div id="shop-trap-list"></div>
            </div>
          </div>
        </div>
      </div>

      <div id="pause-screen" class="modal-backdrop hidden">
        <div class="wood-modal pause-modal">
          <h2>PAUSED</h2>
          <div class="settings-box">
            <div class="settings-row">
              <span>Sensitivity (<strong id="pause-sens-val">1.0x</strong>)</span>
              <input id="pause-sens-slider" type="range" min="0.2" max="2.5" step="0.1" value="1.0" />
            </div>
            <div class="settings-row">
              <label for="pause-invert-y" style="cursor:pointer;">Invert Y</label>
              <input id="pause-invert-y" type="checkbox" />
            </div>
          </div>
          <div class="modal-actions">
            <button id="btn-resume" class="wood-btn primary" type="button">RESUME [Esc]</button>
            <button id="btn-pause-shop" class="wood-btn" style="background:#8f5b34;" type="button">OPEN SHOP [Tab]</button>
            <button id="btn-restart" class="wood-btn danger" type="button">RESTART RUN</button>
          </div>
        </div>
      </div>

      <div id="end-screen" class="modal-backdrop hidden">
        <div class="wood-modal start-modal" style="width:470px;">
          <h2 id="end-title">GAME OVER</h2>
          <p id="end-body" class="subtitle"></p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button id="btn-end-restart" class="wood-btn primary" type="button">RESTART</button>
            <button id="btn-end-endless" class="wood-btn hidden" style="background:#b87d2e;" type="button">KEEP EXPLORING</button>
          </div>
        </div>
      </div>

      <div id="fullmap-screen" class="modal-backdrop hidden">
        <div class="wood-modal fullmap-modal">
          <div class="shop-header" style="margin-bottom:10px;padding-bottom:8px;">
            <h2 style="font-size:22px;">ISLAND WORLD MAP</h2>
            <button id="btn-fullmap-close" class="mini-btn" type="button">Close [M / Esc]</button>
          </div>
          <canvas id="fullmap-canvas" class="fullmap-canvas" width="460" height="460"></canvas>
          <div class="fullmap-legend">
            <span>🌳 Sacred Tree</span>
            <span>💧 Lake &amp; Pond</span>
            <span>⚠️ Active Portal</span>
            <span>🔺 You &amp; View</span>
            <span>👾 Monsters</span>
          </div>
        </div>
      </div>

      <div id="buff-choice-screen" class="modal-backdrop hidden">
        <div class="wood-modal buff-choice-modal">
          <div class="badge-seed" id="buff-choice-boss">BOSS VANQUISHED!</div>
          <h2 style="margin-bottom:6px;">CHOOSE YOUR BLESSING</h2>
          <p class="subtitle" style="margin-bottom:8px;">Pick one buff reward (Boss also dropped Fire Aura):</p>
          <div class="buff-choice-grid">
            <button id="btn-buff-heart" class="choice-card heart" type="button">
              <span class="choice-icon">🍏</span>
              <span class="choice-title" style="color:#52d17c;">Heart Fruit</span>
              <span class="choice-desc">Restores 25% of Max Health immediately</span>
              <span class="choice-key">Press [1] or Click</span>
            </button>
            <button id="btn-buff-rage" class="choice-card rage" type="button">
              <span class="choice-icon">🔥</span>
              <span class="choice-title" style="color:#ff6b81;">Rage Orb</span>
              <span class="choice-desc">Double weapon &amp; Nova damage for 15s</span>
              <span class="choice-key">Press [2] or Click</span>
            </button>
            <button id="btn-buff-swift" class="choice-card swift" type="button">
              <span class="choice-icon">💨</span>
              <span class="choice-title" style="color:#4cc9f0;">Swift Wind</span>
              <span class="choice-desc">+30% move speed &amp; faster water carry for 15s</span>
              <span class="choice-key">Press [3] or Click</span>
            </button>
          </div>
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
    this.buffChoiceScreen = this.root.querySelector('#buff-choice-screen');
    this.buffChoiceBossEl = this.root.querySelector('#buff-choice-boss');
    this.buffsStackEl = this.root.querySelector('#hud-buffs');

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
    this.weaponSlotsEl = this.root.querySelector('#hud-weapon-slots');
    this.superBtn = this.root.querySelector('#btn-super');
    this.bossBanner = this.root.querySelector('#boss-banner');
    this.bossNameTxt = this.root.querySelector('#boss-name-txt');
    this.bossHpTxt = this.root.querySelector('#boss-hp-txt');
    this.bossHpFill = this.root.querySelector('#boss-hp-fill');
    this.shopCoinsEl = this.root.querySelector('#shop-coins');
    this.shopAuraEl = this.root.querySelector('#shop-aura');
    this.shopWaterList = this.root.querySelector('#shop-water-list');
    this.shopWeaponList = this.root.querySelector('#shop-weapon-list');
    this.shopTrapList = this.root.querySelector('#shop-trap-list');
    this.buildBarEl = this.root.querySelector('#build-bar');
    this.buildSlotsEl = this.root.querySelector('#build-slots');
    this.buildBtn = this.root.querySelector('#btn-hud-build');
    this.endTitle = this.root.querySelector('#end-title');
    this.endBody = this.root.querySelector('#end-body');
    this.endRestartBtn = this.root.querySelector('#btn-end-restart');
    this.endEndlessBtn = this.root.querySelector('#btn-end-endless');
    this.promptEl = this.root.querySelector('#hud-prompt');
    this.toastEl = this.root.querySelector('#hud-toast');
    this.cinematicEl = this.root.querySelector('#cinematic-banner');
    this.cinematicTitleEl = this.root.querySelector('#cinematic-title');
    this.cinematicSubEl = this.root.querySelector('#cinematic-sub');
    this.tutorialCardEl = this.root.querySelector('#tutorial-card');
    this.pointerHintEl = this.root.querySelector('#pointer-hint');
    this.startSensSlider = this.root.querySelector('#start-sens-slider');
    this.startSensVal = this.root.querySelector('#start-sens-val');
    this.startInvertY = this.root.querySelector('#start-invert-y');
    this.pauseSensSlider = this.root.querySelector('#pause-sens-slider');
    this.pauseSensVal = this.root.querySelector('#pause-sens-val');
    this.pauseInvertY = this.root.querySelector('#pause-invert-y');
    this.balancePanelEl = this.root.querySelector('#balance-panel');
    this.diffBtns = {
      easy: this.root.querySelector('#diff-easy'),
      normal: this.root.querySelector('#diff-normal'),
      hard: this.root.querySelector('#diff-hard'),
    };
    this.compassTreeEl = this.root.querySelector('#compass-tree');
    this.compassLakeEl = this.root.querySelector('#compass-lake');
    this.compassPortalEl = this.root.querySelector('#compass-portal');
    this.compassCardinals = {
      n: this.root.querySelector('#compass-c-n'),
      e: this.root.querySelector('#compass-c-e'),
      s: this.root.querySelector('#compass-c-s'),
      w: this.root.querySelector('#compass-c-w'),
    };
    this.portalWarningsEl = this.root.querySelector('#portal-warnings');
    this.crosshairEl = this.root.querySelector('#tps-crosshair');
    this.minimapWrapEl = this.root.querySelector('#minimap-wrap');
    this.minimapCanvas = this.root.querySelector('#minimap-canvas');
    this.minimapCtx = this.minimapCanvas?.getContext('2d') || null;
    this.fullMapScreen = this.root.querySelector('#fullmap-screen');
    this.fullMapCanvas = this.root.querySelector('#fullmap-canvas');
    this.fullMapCtx = this.fullMapCanvas?.getContext('2d') || null;
    this.mapBtn = this.root.querySelector('#btn-hud-map');
    this.toastTimer = null;
    this.cinematicTimer = null;
    this.tutorialTimer = null;
    this.crosshairTimer = null;
  }

  bindButtons() {
    this.root.querySelector('#btn-start').addEventListener('click', () => this.callbacks.onStart?.());
    this.root.querySelector('#btn-hud-pause').addEventListener('click', () => this.callbacks.onPause?.());
    this.buildBtn?.addEventListener('click', () => this.callbacks.onToggleBuild?.());
    this.root.querySelector('#btn-hud-shop').addEventListener('click', () => this.callbacks.onToggleShop?.());
    this.root.querySelector('#btn-shop-close').addEventListener('click', () => this.callbacks.onToggleShop?.(false));
    this.mapBtn?.addEventListener('click', () => this.callbacks.onToggleMap?.());
    this.minimapWrapEl?.addEventListener('click', () => this.callbacks.onToggleMap?.());
    this.root.querySelector('#btn-fullmap-close')?.addEventListener('click', () => this.callbacks.onToggleMap?.(false));
    this.muteBtn.addEventListener('click', () => this.callbacks.onToggleMute?.());
    this.superBtn.addEventListener('click', () => this.callbacks.onSuperPower?.());
    this.root.querySelector('#btn-resume').addEventListener('click', () => this.callbacks.onResume?.());
    this.root.querySelector('#btn-pause-shop').addEventListener('click', () => this.callbacks.onToggleShop?.(true));
    this.root.querySelector('#btn-restart').addEventListener('click', () => this.callbacks.onRestart?.());
    this.endRestartBtn.addEventListener('click', () => this.callbacks.onRestart?.());
    this.endEndlessBtn?.addEventListener('click', () => this.callbacks.onContinueEndless?.());
    this.root.querySelector('#btn-buff-heart').addEventListener('click', () => this.callbacks.onChooseBuff?.('heart'));
    this.root.querySelector('#btn-buff-rage').addEventListener('click', () => this.callbacks.onChooseBuff?.('rage'));
    this.root.querySelector('#btn-buff-swift').addEventListener('click', () => this.callbacks.onChooseBuff?.('swift'));
    this.root.querySelector('#btn-tutorial-close').addEventListener('click', () => this.hideTutorial());

    const bindSens = (slider) => {
      slider?.addEventListener('input', () => {
        const val = Number(slider.value);
        this.syncSettings(val, this.pauseInvertY?.checked || false);
        this.callbacks.onSetSensitivity?.(val);
      });
    };
    const bindInv = (chk) => {
      chk?.addEventListener('change', () => {
        const flag = Boolean(chk.checked);
        this.syncSettings(Number(this.pauseSensSlider?.value || 1.0), flag);
        this.callbacks.onSetInvertY?.(flag);
      });
    };
    bindSens(this.startSensSlider);
    bindSens(this.pauseSensSlider);
    bindInv(this.startInvertY);
    bindInv(this.pauseInvertY);

    for (const key of ['easy', 'normal', 'hard']) {
      this.diffBtns[key]?.addEventListener('click', () => {
        this.setDifficultyUi(key);
        this.callbacks.onSetDifficulty?.(key);
      });
    }
  }

  setDifficultyUi(diffKey) {
    for (const [k, btn] of Object.entries(this.diffBtns)) {
      btn?.classList.toggle('active', k === diffKey);
    }
  }

  toggleBalancePanel(text) {
    if (!this.balancePanelEl) return;
    const willShow = this.balancePanelEl.classList.contains('hidden');
    if (willShow) {
      this.balancePanelEl.textContent = text;
      this.balancePanelEl.classList.remove('hidden');
    } else {
      this.balancePanelEl.classList.add('hidden');
    }
  }

  hideBalancePanel() {
    this.balancePanelEl?.classList.add('hidden');
  }

  syncSettings(sensitivity, invertY) {
    const s = Number(sensitivity || 1.0);
    const label = `${s.toFixed(1)}x`;
    if (this.startSensSlider) this.startSensSlider.value = `${s}`;
    if (this.pauseSensSlider) this.pauseSensSlider.value = `${s}`;
    if (this.startSensVal) this.startSensVal.textContent = label;
    if (this.pauseSensVal) this.pauseSensVal.textContent = label;
    if (this.startInvertY) this.startInvertY.checked = Boolean(invertY);
    if (this.pauseInvertY) this.pauseInvertY.checked = Boolean(invertY);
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

  showFullMap(nav) {
    if (!this.fullMapScreen) return;
    this.fullMapScreen.classList.remove('hidden');
    if (this.fullMapCtx && nav) {
      this.drawWorldMap(this.fullMapCtx, this.fullMapCanvas.width, this.fullMapCanvas.height, nav, true);
    }
  }

  hideFullMap() {
    this.fullMapScreen?.classList.add('hidden');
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
      card.className = `shop-card ${state === 'equipped' ? 'equipped' : state === 'locked' ? 'locked' : 'affordable'}`;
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
        card.addEventListener('mouseenter', () => this.callbacks.onShopHover?.());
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
      card.className = `shop-card ${state === 'equipped' ? 'equipped' : state === 'locked' ? 'locked' : 'affordable'}`;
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
        card.addEventListener('mouseenter', () => this.callbacks.onShopHover?.());
        card.querySelector('button').addEventListener('click', () => this.callbacks.onBuyWeapon?.(idx));
      }
      this.shopWeaponList.appendChild(card);
    });

    if (this.shopTrapList) {
      const TRAP_ICONS = {
        barricade: '🪵',
        spike: '🗡️',
        scarecrow: '🎃',
        mud: '🟤',
        firepot: '🔥',
      };
      this.shopTrapList.innerHTML = '';
      GAME_CONFIG.TRAPS.forEach((tr) => {
        const unlocked = !tr.requiresWeapon || ownedSet.has(tr.requiresWeapon);
        const stock = s.trapStock?.[tr.id] || 0;
        const placed = s.trapPlacedCounts?.[tr.id] || 0;
        const canBuy = unlocked && s.coins >= tr.costCoins && stock < tr.maxCount;
        const state = !unlocked ? 'locked' : canBuy ? 'buy' : stock > 0 ? 'equip' : 'locked';
        const label = !unlocked ? '🔒 STAFF' : canBuy ? 'BUY (+1)' : stock >= tr.maxCount ? 'MAX' : '🔒 COINS';

        const card = document.createElement('div');
        card.className = `shop-card ${state === 'locked' ? 'locked' : 'affordable'}`;
        card.innerHTML = `
          <div class="shop-icon-box" style="font-size:20px;">${TRAP_ICONS[tr.id] || '🛡️'}</div>
          <div class="shop-info">
            <div class="name">${tr.name} <span style="font-size:11px;color:#ffd166;">(${stock} held • ${placed}/${tr.maxCount})</span></div>
            <div class="desc">${tr.description}</div>
            <div class="cost">🪙 ${tr.costCoins} Coins</div>
          </div>
          <button class="shop-action-btn ${state}" ${canBuy ? '' : 'disabled'}>${label}</button>
        `;
        if (canBuy) {
          card.addEventListener('mouseenter', () => this.callbacks.onShopHover?.());
          card.querySelector('button').addEventListener('click', () => this.callbacks.onBuyTrap?.(tr.id));
        }
        this.shopTrapList.appendChild(card);
      });
    }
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

    const totalStages = GAME_CONFIG.TREE_STAGES.length;
    const hTxt = s.treeHeight ? ` (${s.treeHeight}m)` : '';
    this.stageTxt.textContent = `Stage ${s.stageNumber}/${totalStages} • ${s.stageName}${hTxt}`;

    if (this.buildBtn) {
      const totalHeld = Object.values(s.trapStock || {}).reduce((a, b) => a + b, 0);
      this.buildBtn.textContent = s.buildMode ? 'Building [B]' : `Build (${totalHeld}) [B]`;
      this.buildBtn.style.background = s.buildMode ? '#52d17c' : '#b87d2e';
    }

    if (this.buildBarEl && this.buildSlotsEl) {
      this.buildBarEl.classList.toggle('hidden', !s.buildMode);
      if (s.buildMode) {
        const TRAP_ICONS = { barricade: '🪵', spike: '🗡️', scarecrow: '🎃', mud: '🟤', firepot: '🔥' };
        this.buildSlotsEl.innerHTML = '';
        GAME_CONFIG.TRAPS.forEach((tr, idx) => {
          const stock = s.trapStock?.[tr.id] || 0;
          const active = idx === s.selectedTrapIndex;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `build-slot ${active ? 'active' : ''} ${stock <= 0 ? 'empty' : ''}`;
          btn.innerHTML = `<span>[${idx + 1}] ${TRAP_ICONS[tr.id] || ''} ${tr.name.split(' ')[0]}</span><span style="color:#ffd166;">x${stock}</span>`;
          btn.addEventListener('click', () => this.callbacks.onSelectTrapIndex?.(idx));
          this.buildSlotsEl.appendChild(btn);
        });
      }
    }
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
    this.muteBtn.textContent = s.muted ? 'MUTED [N]' : 'AUDIO [N]';
    if (this.pointerHintEl) {
      this.pointerHintEl.classList.toggle('hidden', Boolean(s.pointerLocked || s.boss));
    }

    const vCfg = GAME_CONFIG.WATER_UPGRADES[s.waterUpgradeIndex] || GAME_CONFIG.WATER_UPGRADES[0];
    const vKey = vCfg.id;
    if (VESSEL_ICONS[vKey]) this.vesselImg.src = VESSEL_ICONS[vKey];
    const spdPct = Math.round((vCfg.speedMult ?? 1) * 100);
    const weightNote = spdPct < 100 ? ` • ${spdPct}% Spd` : '';
    this.waterCarriedEl.textContent = `Water: ${s.water}/${s.waterCapacity}L (${s.waterName}${weightNote})`;
    this.carriedFill.style.width = `${Math.min(100, (s.water / Math.max(1, s.waterCapacity)) * 100)}%`;

    const wKey = (s.weaponName || '').toLowerCase();
    const wId = GAME_CONFIG.WEAPON_UPGRADES[s.weaponIndex]?.id || wKey;
    if (WEAPON_ICONS[wId]) this.weaponImg.src = WEAPON_ICONS[wId];
    this.weaponEl.textContent = s.weaponName;

    if (this.weaponSlotsEl) {
      const owned = new Set(s.ownedWeapons || ['fist']);
      this.weaponSlotsEl.innerHTML = '';
      GAME_CONFIG.WEAPON_UPGRADES.forEach((w, idx) => {
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.title = `${idx + 1}: ${w.name}`;
        slot.className = `w-slot ${idx === s.weaponIndex ? 'active' : owned.has(w.id) ? 'owned' : ''}`;
        slot.innerHTML = `<span class="w-slot-num">${idx + 1}</span><img src="${WEAPON_ICONS[w.id]}" alt="" />`;
        slot.addEventListener('click', () => this.callbacks.onSelectWeaponSlot?.(idx + 1));
        this.weaponSlotsEl.appendChild(slot);
      });
    }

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

    if (this.buffsStackEl) {
      const b = s.buffs || {};
      const cards = [];
      if (b.rage > 0) {
        const pct = Math.max(0, Math.min(100, (b.rage / Math.max(1, b.rageMax || 15)) * 100));
        cards.push(`
          <div class="buff-card rage">
            <div class="buff-card-top">
              <span class="b-name">🔥 Rage Orb (2x)</span>
              <span class="b-time">${b.rage.toFixed(1)}s</span>
            </div>
            <div class="buff-track"><div class="buff-fill rage" style="width:${pct}%"></div></div>
          </div>
        `);
      }
      if (b.swift > 0) {
        const pct = Math.max(0, Math.min(100, (b.swift / Math.max(1, b.swiftMax || 15)) * 100));
        cards.push(`
          <div class="buff-card swift">
            <div class="buff-card-top">
              <span class="b-name">💨 Swift Wind (+30%)</span>
              <span class="b-time">${b.swift.toFixed(1)}s</span>
            </div>
            <div class="buff-track"><div class="buff-fill swift" style="width:${pct}%"></div></div>
          </div>
        `);
      }
      this.buffsStackEl.innerHTML = cards.join('');
    }
  }

  showBuffChoice(bossName) {
    if (!this.buffChoiceScreen) return;
    this.buffChoiceBossEl.textContent = `⚔️ ${bossName.toUpperCase()} VANQUISHED!`;
    this.buffChoiceScreen.classList.remove('hidden');
  }

  hideBuffChoice() {
    if (!this.buffChoiceScreen) return;
    this.buffChoiceScreen.classList.add('hidden');
  }

  showCinematicBanner(kind, title, sub = '', durationMs = 2400) {
    if (!this.cinematicEl) return;
    this.cinematicEl.className = `cinematic-banner ${kind}`;
    this.cinematicTitleEl.textContent = title;
    this.cinematicSubEl.textContent = sub;
    if (this.cinematicTimer) clearTimeout(this.cinematicTimer);
    this.cinematicTimer = setTimeout(() => {
      this.cinematicEl.classList.add('hidden');
    }, durationMs);
  }

  hideCinematicBanner() {
    if (this.cinematicTimer) {
      clearTimeout(this.cinematicTimer);
      this.cinematicTimer = null;
    }
    this.cinematicEl?.classList.add('hidden');
  }

  showTutorial(durationMs = 9500) {
    if (!this.tutorialCardEl) return;
    this.tutorialCardEl.classList.remove('hidden');
    if (this.tutorialTimer) clearTimeout(this.tutorialTimer);
    this.tutorialTimer = setTimeout(() => this.hideTutorial(), durationMs);
  }

  hideTutorial() {
    if (!this.tutorialCardEl) return;
    this.tutorialCardEl.classList.add('hidden');
    if (this.tutorialTimer) {
      clearTimeout(this.tutorialTimer);
      this.tutorialTimer = null;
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

  hideToast() {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastEl?.classList.add('hidden');
  }

  pulseCrosshair() {
    if (!this.crosshairEl) return;
    this.crosshairEl.classList.add('pulse');
    if (this.crosshairTimer) clearTimeout(this.crosshairTimer);
    this.crosshairTimer = setTimeout(() => this.crosshairEl.classList.remove('pulse'), 110);
  }

  updateCompassAndMinimap(nav) {
    if (!nav) return;
    const normalizeDelta = (ang) => {
      let d = ang - nav.camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    const placeMarker = (el, icon, tx, tz) => {
      if (!el) return;
      const dx = tx - nav.heroX;
      const dz = tz - nav.heroZ;
      const dist = Math.round(Math.hypot(dx, dz));
      const bearing = Math.atan2(dx, dz);
      const delta = normalizeDelta(bearing);
      const clamped = Math.max(-1, Math.min(1, -delta / (Math.PI * 0.58)));
      const pct = 50 + clamped * 38;
      const prefix = clamped <= -0.96 ? '◀ ' : '';
      const suffix = clamped >= 0.96 ? ' ▶' : '';
      el.style.left = `${pct}%`;
      el.textContent = `${prefix}${icon} ${dist}m${suffix}`;
    };

    // Cardinal bearings (N = -Z -> bearing PI, E = +X -> PI/2, S = +Z -> 0, W = -X -> -PI/2)
    const cardinalBearings = { n: Math.PI, e: Math.PI / 2, s: 0, w: -Math.PI / 2 };
    for (const [k, b] of Object.entries(cardinalBearings)) {
      const el = this.compassCardinals?.[k];
      if (!el) continue;
      const d = normalizeDelta(b);
      const visible = Math.abs(d) <= Math.PI * 0.62;
      el.style.display = visible ? 'block' : 'none';
      if (visible) {
        const pct = 50 + (-d / (Math.PI * 0.58)) * 38;
        el.style.left = `${pct}%`;
      }
    }

    placeMarker(this.compassTreeEl, '🌳', nav.treeX, nav.treeZ);
    placeMarker(this.compassLakeEl, '💧', nav.lakeX, nav.lakeZ);

    const activePortals = nav.activePortals || [];
    if (this.compassPortalEl) {
      if (activePortals.length > 0) {
        this.compassPortalEl.classList.remove('hidden');
        // Show closest active portal on compass
        let closest = activePortals[0];
        let bestD = Infinity;
        for (const p of activePortals) {
          const d = Math.hypot(p.x - nav.heroX, p.z - nav.heroZ);
          if (d < bestD) { bestD = d; closest = p; }
        }
        placeMarker(this.compassPortalEl, '⚠️', closest.x, closest.z);
      } else {
        this.compassPortalEl.classList.add('hidden');
      }
    }

    // Directional HUD warning arrows for active wave portals
    if (this.portalWarningsEl) {
      if (activePortals.length === 0) {
        if (this.portalWarningsEl.childElementCount > 0) this.portalWarningsEl.innerHTML = '';
      } else {
        this.portalWarningsEl.innerHTML = activePortals
          .map((p) => {
            const dx = p.x - nav.heroX;
            const dz = p.z - nav.heroZ;
            const dist = Math.round(Math.hypot(dx, dz));
            const delta = normalizeDelta(Math.atan2(dx, dz));
            const dirArrow =
              Math.abs(delta) < 0.35
                ? '▲ AHEAD'
                : Math.abs(delta) > Math.PI * 0.72
                  ? '▼ BEHIND'
                  : delta < 0
                    ? '▶ RIGHT'
                    : '◀ LEFT';
            return `<span class="portal-warn-pill">⚠️ ${p.name} (${dist}m ${dirArrow})</span>`;
          })
          .join('');
      }
    }

    if (this.minimapCtx) {
      this.drawWorldMap(this.minimapCtx, this.minimapCanvas.width, this.minimapCanvas.height, nav, false);
    }
    if (this.fullMapCtx && this.fullMapScreen && !this.fullMapScreen.classList.contains('hidden')) {
      this.drawWorldMap(this.fullMapCtx, this.fullMapCanvas.width, this.fullMapCanvas.height, nav, true);
    }
  }

  drawWorldMap(ctx, w, h, nav, detailed = false) {
    const cx = w / 2;
    const cy = h / 2;
    const scale = (w * (detailed ? 0.44 : 0.45)) / nav.islandRadius;
    const activeIds = new Set((nav.activePortals || []).map((p) => p.id));

    ctx.clearRect(0, 0, w, h);

    // Island ground fill (North = -Z up, East = +X right)
    ctx.beginPath();
    ctx.arc(cx, cy, nav.islandRadius * scale, 0, Math.PI * 2);
    ctx.fillStyle = nav.stageNumber >= 3 ? '#2c5e36' : '#4a4138';
    ctx.fill();
    ctx.lineWidth = detailed ? 3 : 2;
    ctx.strokeStyle = '#7d6e5a';
    ctx.stroke();

    // Biome regions
    for (const z of WORLD_3D.ZONES) {
      ctx.beginPath();
      ctx.arc(cx + z.x * scale, cy + z.z * scale, z.radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = z.mapColor;
      ctx.fill();
    }

    // Coastal boundary rivers (N and S arcs)
    ctx.strokeStyle = '#2579a8';
    ctx.lineWidth = detailed ? 5 : 2.5;
    for (const [startA, endA] of [[-Math.PI * 0.62, -Math.PI * 0.38], [Math.PI * 0.38, Math.PI * 0.62]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 75.5 * scale, startA, endA);
      ctx.stroke();
    }

    // Main Lake + Second Crystal Pond
    const drawWater = (lx, lz, rx, rz) => {
      ctx.beginPath();
      ctx.ellipse(cx + lx * scale, cy + lz * scale, rx * scale, rz * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2579a8';
      ctx.fill();
    };
    drawWater(nav.lakeX, nav.lakeZ, nav.lakeRx, nav.lakeRz);
    drawWater(
      WORLD_3D.SECOND_POND.x,
      WORLD_3D.SECOND_POND.z,
      WORLD_3D.SECOND_POND.rx,
      WORLD_3D.SECOND_POND.rz
    );

    // Ruined Village stone walls
    ctx.fillStyle = '#a3988c';
    for (const b of nav.walls || []) {
      const bw = Math.max(2, b.halfW * 2 * scale);
      const bd = Math.max(2, b.halfD * 2 * scale);
      ctx.fillRect(cx + b.x * scale - bw / 2, cy + b.z * scale - bd / 2, bw, bd);
    }

    // Rocks & forest trees
    ctx.fillStyle = '#8b8378';
    for (const r of nav.rocks || []) {
      ctx.beginPath();
      ctx.arc(cx + r.x * scale, cy + r.z * scale, Math.max(detailed ? 2.5 : 1.4, r.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1f4f28';
    for (const t of nav.forestTrees || []) {
      ctx.beginPath();
      ctx.arc(cx + t.x * scale, cy + t.z * scale, Math.max(detailed ? 3.2 : 1.8, 1.3 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4 Edge Monster Portals + Active Warning Arrows
    for (const p of WORLD_3D.PORTALS) {
      const px = cx + p.x * scale;
      const py = cy + p.z * scale;
      const isAct = activeIds.has(p.id);
      if (isAct) {
        ctx.beginPath();
        ctx.arc(px, py, detailed ? 11 : 6.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 89, 94, 0.9)';
        ctx.lineWidth = detailed ? 2.2 : 1.5;
        ctx.stroke();

        // Warning arrow pointing inward from active portal toward Tree
        const angToCenter = Math.atan2(-p.z, -p.x);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angToCenter);
        ctx.beginPath();
        ctx.moveTo(detailed ? 15 : 9, 0);
        ctx.lineTo(detailed ? 7 : 4, detailed ? -4.5 : -2.8);
        ctx.lineTo(detailed ? 7 : 4, detailed ? 4.5 : 2.8);
        ctx.closePath();
        ctx.fillStyle = '#ff595e';
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(px, py, detailed ? 5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isAct ? '#ff595e' : '#9b5de5';
      ctx.fill();
    }

    // Full Map Zone Labels
    if (detailed) {
      ctx.font = 'bold 11px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 245, 220, 0.92)';
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.85)';
      ctx.lineWidth = 3;
      for (const z of WORLD_3D.ZONES) {
        const lx = cx + z.x * scale;
        const ly = cy + z.z * scale - (z.id === 'meadow' ? 14 : 0);
        ctx.strokeText(z.name, lx, ly);
        ctx.fillText(z.name, lx, ly);
      }
    }

    // Placed traps & barricades
    for (const tr of nav.traps || []) {
      const tx = cx + tr.x * scale;
      const ty = cy + tr.z * scale;
      ctx.fillStyle =
        tr.id === 'barricade' ? '#c88a4b' : tr.id === 'scarecrow' ? '#f4a261' : tr.id === 'firepot' ? '#ff6b35' : tr.id === 'mud' ? '#6d5541' : '#dfe6e9';
      const sz = detailed ? 4.5 : 2.5;
      ctx.fillRect(tx - sz / 2, ty - sz / 2, sz, sz);
    }

    // Center Tree beacon
    const trX = cx + nav.treeX * scale;
    const trY = cy + nav.treeZ * scale;
    ctx.beginPath();
    ctx.arc(trX, trY, detailed ? 7.5 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = nav.stageNumber >= GAME_CONFIG.TREE_STAGES.length ? '#ffd166' : '#6fd464';
    ctx.fill();
    ctx.strokeStyle = '#1b3b1f';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Pickups
    for (const p of nav.pickups || []) {
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy + p.z * scale, detailed ? 3.2 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle =
        p.type === 'aura' ? '#ff9f43' : p.type === 'fruit' || p.type === 'heart' ? '#52d17c' : p.type === 'rage' ? '#ff595e' : p.type === 'swift' ? '#4cc9f0' : '#ffd166';
      ctx.fill();
    }

    // Monsters & Boss
    for (const m of nav.monsters || []) {
      ctx.beginPath();
      ctx.arc(cx + m.x * scale, cy + m.z * scale, m.isBoss ? (detailed ? 7 : 4.2) : (detailed ? 4 : 2.3), 0, Math.PI * 2);
      ctx.fillStyle = m.isBoss ? '#ff3b3b' : '#f39c12';
      ctx.fill();
    }

    // Hero camera cone + directional arrow
    const hx = cx + nav.heroX * scale;
    const hy = cy + nav.heroZ * scale;
    const camCanvasAngle = Math.atan2(Math.cos(nav.camYaw), Math.sin(nav.camYaw));

    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(camCanvasAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, detailed ? 26 : 16, -0.45, 0.45);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 243, 161, 0.22)';
    ctx.fill();

    const heroCanvasAngle = Math.atan2(Math.cos(nav.heroFacing), Math.sin(nav.heroFacing));
    ctx.rotate(heroCanvasAngle - camCanvasAngle);
    ctx.beginPath();
    ctx.moveTo(detailed ? 8.5 : 5.8, 0);
    ctx.lineTo(detailed ? -5.5 : -3.8, detailed ? -4.8 : -3.2);
    ctx.lineTo(detailed ? -3 : -2, 0);
    ctx.lineTo(detailed ? -5.5 : -3.8, detailed ? 4.8 : 3.2);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  showEndScreen(won, msg) {
    this.endScreen.classList.toggle('end-win-bottom', won);
    this.endTitle.textContent = won ? 'GOD TREE AWAKENED!' : 'GAME OVER';
    this.endBody.textContent = msg;
    this.endRestartBtn.textContent = won ? 'PLAY AGAIN' : 'RESTART';
    if (this.endEndlessBtn) {
      this.endEndlessBtn.classList.toggle('hidden', !won);
    }
    this.endScreen.classList.remove('hidden');
  }

  hideEndScreen() {
    this.endScreen.classList.add('hidden');
    this.endScreen.classList.remove('end-win-bottom');
  }
}
