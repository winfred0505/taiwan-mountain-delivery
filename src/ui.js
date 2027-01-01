/**
 * ui.js
 * 管理 16:9 遊戲介面 HUD、6 關主選單本地存檔顯示、繁中／英文即時切換、
 * 老闆嗆聲結算＋追焦成績單 PNG 匯出，以及手機橫向觸控介面。
 */

import {
  BALANCE,
  applyDrivingPreset,
  applyBedConfig,
  getActiveBedConfig,
  resetBalance,
} from './balance.js';
import { STAGES } from './stages.js';
import { getStageRecord } from './storage.js';
import { t, toggleLang, getStageText, getPresetText, getBedText, getBossQuote } from './i18n.js';
import { exportScorecardPNG } from './scorecard.js';

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export class GameUI {
  constructor(callbacks) {
    this.callbacks = callbacks;

    this.el = {
      viewport: document.getElementById('viewport-16x9'),
      gameCanvas: document.getElementById('game-canvas'),
      lightningFlash: document.getElementById('lightning-flash'),
      fogVignette: document.getElementById('fog-vignette'),
      heatHaze: document.getElementById('heat-haze'),
      steamOverlay: document.getElementById('steam-overlay'),
      dangerVignette: document.getElementById('danger-vignette'),
      uncleBubble: document.getElementById('uncle-bubble'),
      uncleText: document.getElementById('uncle-text'),

      routeShield: document.getElementById('route-shield'),
      stageTitle: document.getElementById('stage-title'),
      progressBar: document.getElementById('progress-bar'),
      distanceText: document.getElementById('distance-text'),
      progressPct: document.getElementById('progress-pct'),
      timerValue: document.getElementById('timer-value'),
      hudPresetPill: document.getElementById('hud-preset-pill'),
      hudBedPill: document.getElementById('hud-bed-pill'),

      windWidget: document.getElementById('wind-widget'),
      windFlag: document.getElementById('wind-flag'),
      windStatus: document.getElementById('wind-status'),
      windTimer: document.getElementById('wind-timer'),
      windBarFill: document.getElementById('wind-bar-fill'),

      turnBanner: document.getElementById('turn-banner'),
      turnArrow: document.getElementById('turn-arrow'),
      turnLabel: document.getElementById('turn-label'),
      turnSub: document.getElementById('turn-sub'),
      hazardBanner: document.getElementById('hazard-banner'),
      hazardDirBadge: document.getElementById('hazard-dir-badge'),
      hazardTitle: document.getElementById('hazard-title'),
      hazardDist: document.getElementById('hazard-dist'),
      nearMissBanner: document.getElementById('nearmiss-banner'),
      nearMissTitle: document.getElementById('nearmiss-title'),
      nearMissSub: document.getElementById('nearmiss-sub'),
      nearMissBarFill: document.getElementById('nearmiss-bar-fill'),
      dropToast: document.getElementById('drop-toast'),
      scorePopup: document.getElementById('score-popup'),

      cargoPanel: document.getElementById('cargo-panel'),
      scoreValue: document.getElementById('score-value'),
      scoreMult: document.getElementById('score-mult'),
      cargoLabel: document.getElementById('cargo-label'),
      cargoCount: document.getElementById('cargo-count'),
      cargoLayers: document.getElementById('cargo-layers'),
      driftBadge: document.getElementById('drift-badge'),
      stabilityFill: document.getElementById('stability-fill'),

      gearBadge: document.getElementById('gear-badge'),
      speedValue: document.getElementById('speed-value'),
      speedBarFill: document.getElementById('speed-bar-fill'),
      cameraLabel: document.getElementById('camera-label'),

      startOverlay: document.getElementById('start-overlay'),
      menuBadge: document.getElementById('menu-badge'),
      menuTitle: document.getElementById('menu-title'),
      stageGrid: document.getElementById('stage-grid'),
      startPresetTitle: document.getElementById('start-preset-title'),
      startBedTitle: document.getElementById('start-bed-title'),
      btnStart: document.getElementById('btn-start'),
      btnMenuLang: document.getElementById('btn-menu-lang'),

      resultOverlay: document.getElementById('result-overlay'),
      resultBadge: document.getElementById('result-badge'),
      resultTitle: document.getElementById('result-title'),
      resultStars: document.getElementById('result-stars'),
      badgeCollision: document.getElementById('badge-collision'),
      badgeNewRecord: document.getElementById('badge-new-record'),
      lblStatScore: document.getElementById('lbl-stat-score'),
      lblStatCargo: document.getElementById('lbl-stat-cargo'),
      lblStatTime: document.getElementById('lbl-stat-time'),
      lblStatSpeed: document.getElementById('lbl-stat-speed'),
      statScore: document.getElementById('stat-score'),
      statCargo: document.getElementById('stat-cargo'),
      statTime: document.getElementById('stat-time'),
      statSpeed: document.getElementById('stat-speed'),
      bossLabel: document.getElementById('boss-label'),
      resultComment: document.getElementById('result-comment'),
      btnExportPng: document.getElementById('btn-export-png'),
      btnRestart: document.getElementById('btn-restart'),
      btnResultMenu: document.getElementById('btn-result-menu'),

      btnOpenMenu: document.getElementById('btn-open-menu'),
      btnToggleBalance: document.getElementById('btn-toggle-balance'),
      btnCloseBalance: document.getElementById('btn-close-balance'),
      btnResetBalance: document.getElementById('btn-reset-balance'),
      balanceDrawer: document.getElementById('balance-drawer'),
      btnToggleMute: document.getElementById('btn-toggle-mute'),
      btnToggleTouch: document.getElementById('btn-toggle-touch'),
      btnToggleLang: document.getElementById('btn-toggle-lang'),

      touchControls: document.getElementById('touch-controls'),
      btnAutoThrottle: document.getElementById('btn-auto-throttle'),
      touchLeftBtn: document.getElementById('touch-left-btn'),
      touchRightBtn: document.getElementById('touch-right-btn'),
      touchBrakeBtn: document.getElementById('touch-brake-btn'),
      touchDriftBtn: document.getElementById('touch-drift-btn'),

      presetDesc: document.getElementById('preset-desc'),
      bedDesc: document.getElementById('bed-desc'),
      startPresetDesc: document.getElementById('start-preset-desc'),
      startBedDesc: document.getElementById('start-bed-desc'),
    };

    this.activeStageId = STAGES[0].id;
    this.isMuted = false;
    this.lastResultPayload = null;
    this.toastTimer = 0;
    this.popupTimer = 0;
    this.flashTimer = 0;
    this.uncleTimer = 0;
    this.uncleWorldPos = null;

    // 手機橫向觸控狀態（自動偵測行動裝置，也支援桌面手動切換）
    const isTouchDevice = 'ontouchstart' in window && window.innerWidth <= 1024;
    this.touchState = {
      enabled: isTouchDevice,
      autoThrottle: true,
      left: false,
      right: false,
      brake: false,
      drift: false,
    };

    this._initCargoDots();
    this._bindButtons();
    this._bindTouchControls();
    this._bindPresetAndBedControls();
    this._bindBalanceSliders();
    this.refreshStageCards();
    this.applyLanguage();
    this._syncTouchUI();
  }

  _initCargoDots() {
    const perLayer = BALANCE.freight.cols * BALANCE.freight.rows;
    const rows = this.el.cargoLayers.querySelectorAll('.layer-row');
    rows.forEach((row) => {
      const dotsWrap = row.querySelector('.box-dots');
      dotsWrap.innerHTML = '';
      for (let i = 0; i < perLayer; i++) {
        const dot = document.createElement('span');
        dot.className = 'box-dot';
        dotsWrap.appendChild(dot);
      }
    });
  }

  /** 建立／刷新 6 張關卡卡片（附帶 localStorage 最佳時間、星等、剩餘貨物與無碰撞徽章） */
  refreshStageCards() {
    this.el.stageGrid.innerHTML = '';
    STAGES.forEach((st) => {
      const stTxt = getStageText(st.id);
      const rec = getStageRecord(st.id);

      let recHtml = `<div class="sc-record"><span>${t('unplayedLine')}</span><span></span></div>`;
      if (rec) {
        const starsStr = '★'.repeat(rec.bestStars) + '☆'.repeat(3 - rec.bestStars);
        const cargoDisp = st.cargoType === 'soup_pots' ? `${rec.bestCargo}%` : `${rec.bestCargo}`;
        recHtml = `
          <div class="sc-record">
            <span>${t('bestRecordLine', { time: formatTime(rec.bestTimeSec), cargo: cargoDisp })}</span>
            <span>
              <span class="sc-stars">${starsStr}</span>
              ${rec.noCollision ? '<span class="sc-clean"> 🛡</span>' : ''}
            </span>
          </div>
        `;
      }

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'stage-card' + (st.id === this.activeStageId ? ' active' : '');
      card.dataset.stageId = st.id;
      card.innerHTML = `
        <div class="sc-head">
          <span class="sc-shield">${st.shield}</span>
          <span class="sc-diff">${st.difficulty}</span>
        </div>
        <div class="sc-name">${stTxt.name}</div>
        <div class="sc-cargo">${stTxt.cargo}</div>
        <div class="sc-desc">${stTxt.env}</div>
        ${recHtml}
      `;
      card.addEventListener('click', () => this.selectStage(st.id));
      this.el.stageGrid.appendChild(card);
    });
  }

  selectStage(stageId) {
    this.activeStageId = stageId;
    this.el.stageGrid.querySelectorAll('.stage-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.stageId === stageId);
    });
    if (this.callbacks.onStageSelected) {
      this.callbacks.onStageSelected(stageId);
    }
  }

  _bindButtons() {
    this.el.btnStart.addEventListener('click', () => this.callbacks.onStart());
    this.el.btnRestart.addEventListener('click', () => this.callbacks.onRestart());
    this.el.btnOpenMenu.addEventListener('click', () => this.callbacks.onOpenMenu());
    this.el.btnResultMenu.addEventListener('click', () => this.callbacks.onOpenMenu());
    this.el.btnToggleBalance.addEventListener('click', () => {
      this.el.balanceDrawer.classList.toggle('hidden');
    });
    this.el.btnCloseBalance.addEventListener('click', () => {
      this.el.balanceDrawer.classList.add('hidden');
    });
    this.el.btnToggleMute.addEventListener('click', () => {
      this.isMuted = this.callbacks.onToggleMute();
      this.el.btnToggleMute.textContent = this.isMuted ? t('btnMuteOff') : t('btnMuteOn');
    });

    const handleLangToggle = () => {
      toggleLang();
      this.applyLanguage();
    };
    this.el.btnToggleLang.addEventListener('click', handleLangToggle);
    this.el.btnMenuLang.addEventListener('click', handleLangToggle);

    this.el.btnToggleTouch.addEventListener('click', () => {
      this.touchState.enabled = !this.touchState.enabled;
      this._syncTouchUI();
    });

    this.el.btnExportPng.addEventListener('click', () => {
      if (!this.lastResultPayload) return;
      if (this.callbacks.onPrepareScreenshot) {
        this.callbacks.onPrepareScreenshot();
      }
      exportScorecardPNG({
        sourceCanvas: this.el.gameCanvas,
        ...this.lastResultPayload,
      });
      this.el.btnExportPng.textContent = t('exportedPng');
      setTimeout(() => {
        this.el.btnExportPng.textContent = t('btnExportPng');
      }, 2200);
    });
  }

  /** 綁定手機橫向觸控按鍵（支援多點同時按轉向＋甩尾） */
  _bindTouchControls() {
    this.el.btnAutoThrottle.addEventListener('click', () => {
      this.touchState.autoThrottle = !this.touchState.autoThrottle;
      this._syncTouchUI();
    });

    const bindHold = (btn, key) => {
      const setPressed = (val) => {
        this.touchState[key] = val;
        btn.classList.toggle('pressed', val);
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setPressed(true);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => {
        btn.addEventListener(evt, () => setPressed(false));
      });
    };

    bindHold(this.el.touchLeftBtn, 'left');
    bindHold(this.el.touchRightBtn, 'right');
    bindHold(this.el.touchBrakeBtn, 'brake');
    bindHold(this.el.touchDriftBtn, 'drift');
  }

  _syncTouchUI() {
    this.el.touchControls.classList.toggle('hidden', !this.touchState.enabled);
    this.el.btnAutoThrottle.classList.toggle('active', this.touchState.autoThrottle);
    this.el.btnAutoThrottle.textContent = this.touchState.autoThrottle
      ? t('autoThrottleOn')
      : t('autoThrottleOff');
  }

  /** 即時切換全站繁體中文 / 英文文字 */
  applyLanguage() {
    this.el.menuBadge.textContent = t('menuBadge');
    this.el.menuTitle.textContent = t('gameTitle');
    this.el.btnStart.textContent = t('startBtn');
    this.el.startPresetTitle.textContent = t('presetTitle');
    this.el.startBedTitle.textContent = t('bedTitle');

    this.el.btnOpenMenu.textContent = t('btnMenu');
    this.el.btnToggleBalance.textContent = t('btnTune');
    this.el.btnToggleMute.textContent = this.isMuted ? t('btnMuteOff') : t('btnMuteOn');
    this.el.btnToggleTouch.textContent = t('btnTouch');
    this.el.btnToggleLang.textContent = t('btnLang');
    this.el.btnMenuLang.textContent = t('btnLang');

    this.el.btnRestart.textContent = t('btnRestart');
    this.el.btnResultMenu.textContent = t('btnResultMenu');
    this.el.btnExportPng.textContent = t('btnExportPng');
    this.el.lblStatScore.textContent = t('statScore');
    this.el.lblStatCargo.textContent = t('statCargo');
    this.el.lblStatTime.textContent = t('statTime');
    this.el.lblStatSpeed.textContent = t('statSpeed');
    this.el.bossLabel.textContent = `📞 ${t('bossLabel')}`;

    this.el.touchLeftBtn.textContent = t('touchLeft');
    this.el.touchRightBtn.textContent = t('touchRight');
    this.el.touchBrakeBtn.textContent = t('touchBrake');
    this.el.touchDriftBtn.textContent = t('touchDrift');

    // 更新模式與貨斗按鈕文字
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.textContent = getPresetText(btn.dataset.preset).name;
    });
    document.querySelectorAll('[data-bed]').forEach((btn) => {
      btn.textContent = getBedText(btn.dataset.bed).name;
    });

    this.refreshStageCards();
    this.syncPresetAndBedUI();
    this._syncTouchUI();

    const activeStage = STAGES.find((s) => s.id === this.activeStageId) || STAGES[0];
    this.applyStageUI(activeStage);
  }

  _bindPresetAndBedControls() {
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectPreset(btn.dataset.preset));
    });
    document.querySelectorAll('[data-bed]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectBedConfig(btn.dataset.bed));
    });
  }

  selectPreset(presetId) {
    applyDrivingPreset(presetId);
    this.syncPresetAndBedUI();
    this._syncSlidersFromBalance();
  }

  selectBedConfig(bedId) {
    applyBedConfig(bedId);
    this.syncPresetAndBedUI();
    if (this.callbacks.onBedConfigChanged) this.callbacks.onBedConfigChanged();
  }

  syncPresetAndBedUI() {
    const presetTxt = getPresetText(BALANCE.activePreset);
    const bedCfg = getActiveBedConfig();
    const bedTxt = getBedText(bedCfg.id);

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === BALANCE.activePreset);
    });
    document.querySelectorAll('[data-bed]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bed === bedCfg.id);
    });

    this.el.hudPresetPill.textContent = presetTxt.name;
    this.el.hudBedPill.textContent = bedTxt.name;
    this.el.scoreMult.textContent = `×${bedCfg.scoreMultiplier.toFixed(1)}`;
    this.el.presetDesc.textContent = presetTxt.desc;
    this.el.startPresetDesc.textContent = presetTxt.desc;
    this.el.bedDesc.textContent = bedTxt.desc;
    this.el.startBedDesc.textContent = bedTxt.desc;
  }

  _bindBalanceSliders() {
    this.sliderBindings = [
      { id: 'maxSpeedKmh', section: 'vehicle', key: 'maxSpeedKmh', digits: 0 },
      { id: 'turnRate', section: 'vehicle', key: 'turnRate', digits: 2 },
      { id: 'maxSlipAngleDeg', section: 'drift', key: 'maxSlipAngleDeg', digits: 0 },
      { id: 'stabilizeFactor', section: 'drift', key: 'stabilizeFactor', digits: 2 },
      { id: 'lateralForceScale', section: 'freight', key: 'lateralForceScale', digits: 2 },
    ];

    this.sliderBindings.forEach(({ id, section, key, digits }) => {
      const input = document.getElementById(`rng-${id}`);
      const label = document.getElementById(`val-${id}`);
      input.addEventListener('input', () => {
        const val = parseFloat(input.value);
        BALANCE[section][key] = val;
        label.textContent = val.toFixed(digits);
      });
    });

    this.el.btnResetBalance.addEventListener('click', () => {
      resetBalance();
      this.syncPresetAndBedUI();
      this._syncSlidersFromBalance();
      if (this.callbacks.onBedConfigChanged) this.callbacks.onBedConfigChanged();
    });

    this._syncSlidersFromBalance();
  }

  _syncSlidersFromBalance() {
    this.sliderBindings.forEach(({ id, section, key, digits }) => {
      const input = document.getElementById(`rng-${id}`);
      const label = document.getElementById(`val-${id}`);
      const val = BALANCE[section][key];
      input.value = String(val);
      label.textContent = Number(val).toFixed(digits);
    });
  }

  showMainMenu() {
    this.hideTransientFX();
    this.refreshStageCards();
    this.el.resultOverlay.classList.add('hidden');
    this.el.startOverlay.classList.remove('hidden');
  }

  hideOverlays() {
    this.el.startOverlay.classList.add('hidden');
    this.el.resultOverlay.classList.add('hidden');
    this.hideTransientFX();
  }

  hideTransientFX() {
    this.el.dropToast.classList.add('hidden');
    this.el.scorePopup.classList.add('hidden');
    this.el.uncleBubble.classList.add('hidden');
    this.el.hazardBanner.classList.add('hidden');
    this.el.nearMissBanner.classList.add('hidden');
    this.el.cargoPanel.classList.remove('penalty-flash');
    this.el.dangerVignette.style.opacity = '0';
    this.el.steamOverlay.style.opacity = '0';
    this.el.lightningFlash.style.opacity = '0';
    this.toastTimer = 0;
    this.popupTimer = 0;
    this.flashTimer = 0;
    this.uncleTimer = 0;
  }

  applyStageUI(stage) {
    const stTxt = getStageText(stage.id);
    this.el.routeShield.textContent = stage.shield;
    this.el.stageTitle.textContent = stTxt.name;
    this.el.cargoLabel.textContent = stTxt.cargo;
    this.el.cargoLayers.classList.toggle('hidden', stage.cargoType !== 'cardboard');
    this.el.fogVignette.style.opacity = stage.features.denseFog ? '1' : '0';
    this.el.heatHaze.style.opacity = stage.features.heatHaze ? '1' : '0';
    this.el.windWidget.classList.toggle('hidden', !stage.features.gustWind);
  }

  showDropPenalty(penaltyPoints, customMsg) {
    this.toastTimer = 2.0;
    this.popupTimer = 1.05;
    this.flashTimer = 0.45;
    this.el.dropToast.classList.remove('time-delay');
    this.el.dropToast.textContent = customMsg || `-${penaltyPoints}`;
    this.el.dropToast.classList.remove('hidden');
    this.el.scorePopup.textContent = `-${penaltyPoints}`;
    this.el.scorePopup.classList.remove('hidden');
    this.el.cargoPanel.classList.add('penalty-flash');
  }

  /** 遇上對向來車／進香專車／三輪車小孩／單車族／重機飆仔時顯示「增加運送時間」提示 */
  showTimeDelay(delaySec, targetLabel) {
    this.toastTimer = 2.2;
    this.popupTimer = 1.15;
    this.el.dropToast.classList.add('time-delay');
    this.el.dropToast.textContent = `⏱ 遇上「${targetLabel}」受阻！運送時間 +${delaySec} 秒`;
    this.el.dropToast.classList.remove('hidden');
    this.el.scorePopup.textContent = `-${delaySec}s`;
    this.el.scorePopup.classList.remove('hidden');
  }

  showUncleBubble(text, worldPos) {
    this.uncleTimer = 2.4;
    this.uncleWorldPos = worldPos.clone();
    this.el.uncleText.textContent = text;
    this.el.uncleBubble.classList.remove('hidden');
  }

  showNearMiss(combo, targetLabel, bonusPoints) {
    this.el.nearMissTitle.textContent =
      combo > 1 ? `⚡ NEAR MISS ×${combo}` : '⚡ NEAR MISS!';
    this.el.nearMissSub.textContent = `${targetLabel}  +${bonusPoints}`;
    this.el.nearMissBanner.classList.remove('hidden');
  }

  setCameraLabel(label) {
    this.el.cameraLabel.textContent = `${t('viewPrefix')}${label}`;
  }

  updateHUD(state, dt, camera) {
    const st = state.stage;
    this.el.timerValue.textContent = formatTime(state.timeRemaining);
    this.el.timerValue.classList.toggle('urgent', state.timeRemaining <= 20);

    const pct = Math.min(100, Math.max(0, Math.round(state.progress * 100)));
    this.el.progressBar.style.width = `${pct}%`;
    this.el.progressPct.textContent = `${pct}%`;
    this.el.distanceText.textContent = t('distToFinish', {
      dist: Math.max(0, Math.round(state.distanceToFinish)),
    });

    this.el.scoreValue.textContent = Math.max(0, Math.round(state.score)).toLocaleString();

    const kmh = Math.round(Math.abs(state.speedKmh));
    this.el.speedValue.textContent = String(kmh);
    this.el.gearBadge.textContent = state.speedKmh < -1 ? 'R' : `${state.gear}${t('gearSuffix')}`;
    this.el.speedBarFill.style.width = `${Math.min(100, (kmh / BALANCE.vehicle.maxSpeedKmh) * 100)}%`;

    if (st.cargoType === 'soup_pots') {
      this.el.cargoCount.textContent = `${state.cargoRemaining}%`;
    } else {
      this.el.cargoCount.textContent = `${state.cargoRemaining} / ${state.cargoTotal}`;
    }
    const cargoRatio = state.cargoRemaining / Math.max(1, state.cargoTotal);
    this.el.cargoCount.style.color =
      cargoRatio >= 0.75 ? '#4ade80' : cargoRatio >= 0.4 ? '#facc15' : '#f87171';

    if (state.layerCounts) {
      const rows = this.el.cargoLayers.querySelectorAll('.layer-row');
      rows.forEach((row) => {
        const layerIdx = Number(row.dataset.layer);
        const count = state.layerCounts[layerIdx] ?? 0;
        row.querySelectorAll('.box-dot').forEach((dot, i) => {
          dot.classList.toggle('lost', i >= count);
        });
      });
    }

    this.el.driftBadge.classList.remove('active', 'warning');
    if (state.isDrifting) {
      this.el.driftBadge.textContent = t('driftProtectOn');
      this.el.driftBadge.classList.add('active');
    } else if (state.warningLevel > 0.05) {
      this.el.driftBadge.textContent =
        st.cargoType === 'chickens'
          ? t('warnChicken')
          : st.cargoType === 'soup_pots'
          ? t('warnSoup')
          : t('warnCargo');
      this.el.driftBadge.classList.add('warning');
    } else {
      this.el.driftBadge.textContent = t('normalDrive');
    }

    const dangerPct = Math.round(Math.min(1, state.instabilityRatio) * 100);
    this.el.stabilityFill.style.width = `${dangerPct}%`;
    this.el.stabilityFill.style.backgroundColor = state.isDrifting
      ? '#38bdf8'
      : dangerPct > 65
      ? '#ef4444'
      : dangerPct > 38
      ? '#facc15'
      : '#22c55e';

    this.el.dangerVignette.style.opacity =
      state.warningLevel > 0.05 ? String((state.warningLevel * 0.65).toFixed(2)) : '0';
    this.el.lightningFlash.style.opacity = String((state.lightningFlash || 0).toFixed(2));
    this.el.steamOverlay.style.opacity = String((state.steamObscure || 0).toFixed(2));

    if (st.features.gustWind) {
      this.el.windWidget.classList.remove('warning', 'gust');
      const dirText = state.windDirection > 0 ? '←' : '→';
      if (state.windState === 'gust') {
        this.el.windWidget.classList.add('gust');
        this.el.windStatus.textContent = `GUST ${dirText}`;
        this.el.windTimer.textContent = `${state.windTimer.toFixed(1)}s`;
        this.el.windFlag.style.transform = `rotate(${state.windDirection * 32}deg)`;
        this.el.windBarFill.style.background = '#ef4444';
      } else if (state.windState === 'warning') {
        this.el.windWidget.classList.add('warning');
        this.el.windStatus.textContent = `⚠ WIND ${dirText}`;
        this.el.windTimer.textContent = `${state.windTimer.toFixed(1)}s`;
        this.el.windFlag.style.transform = `rotate(${state.windDirection * 18}deg)`;
        this.el.windBarFill.style.background = '#facc15';
      } else {
        this.el.windStatus.textContent = 'CALM';
        this.el.windTimer.textContent = `${state.windTimer.toFixed(1)}s`;
        this.el.windFlag.style.transform = 'rotate(0deg)';
        this.el.windBarFill.style.background = '#38bdf8';
      }
      this.el.windBarFill.style.width = `${Math.round(Math.min(1, state.windStrength) * 100)}%`;
    }

    if (this.uncleTimer > 0 && this.uncleWorldPos && camera) {
      this.uncleTimer -= dt;
      const proj = this.uncleWorldPos.clone().project(camera);
      const rect = this.el.viewport.getBoundingClientRect();
      const x = (proj.x * 0.5 + 0.5) * rect.width;
      const y = (-proj.y * 0.5 + 0.5) * rect.height;
      this.el.uncleBubble.style.left = `${Math.min(rect.width - 90, Math.max(90, x))}px`;
      this.el.uncleBubble.style.top = `${Math.min(rect.height - 60, Math.max(70, y))}px`;
      if (this.uncleTimer <= 0) this.el.uncleBubble.classList.add('hidden');
    }

    if (state.upcomingTurn) {
      const turn = state.upcomingTurn;
      this.el.turnBanner.classList.remove('hidden');
      this.el.turnBanner.classList.toggle('hairpin', turn.severity === 'hairpin');
      this.el.turnArrow.textContent = turn.direction === 'right' ? '↱' : '↰';
      this.el.turnLabel.textContent = turn.label;
      this.el.turnSub.textContent = `${turn.distance}m・[Space] Drift`;
    } else {
      this.el.turnBanner.classList.add('hidden');
    }

    if (state.upcomingHazard) {
      const h = state.upcomingHazard;
      this.el.hazardBanner.classList.remove('hidden');
      this.el.hazardDirBadge.classList.toggle('right', h.dodgeDir === 'right');
      this.el.hazardDirBadge.textContent = h.dodgeDir === 'right' ? t('dodgeRight') : t('dodgeLeft');
      this.el.hazardTitle.textContent = `${t('hazardPrefix')}${h.label}`;
      this.el.hazardDist.textContent = t('hazardSub', { dist: h.distance });
    } else {
      this.el.hazardBanner.classList.add('hidden');
    }

    if (state.nearMissTimer > 0) {
      const ratio = Math.min(1, state.nearMissTimer / 7.0);
      this.el.nearMissBarFill.style.width = `${Math.round(ratio * 100)}%`;
      if (state.nearMissDisplayTimer <= 0) this.el.nearMissBanner.classList.add('hidden');
    } else {
      this.el.nearMissBanner.classList.add('hidden');
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.dropToast.classList.add('hidden');
    }
    if (this.popupTimer > 0) {
      this.popupTimer -= dt;
      if (this.popupTimer <= 0) this.el.scorePopup.classList.add('hidden');
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.el.cargoPanel.classList.remove('penalty-flash');
    }
  }

  showResult({
    victory,
    reason,
    stage,
    score,
    stars,
    cargoRemaining,
    cargoTotal,
    timeElapsed,
    maxSpeedKmh,
    noCollision,
    maxCombo,
    isNewBest,
  }) {
    this.el.resultOverlay.classList.remove('hidden');
    this.hideTransientFX();

    const stTxt = getStageText(stage.id);
    const cargoRatio = cargoRemaining / Math.max(1, cargoTotal);
    const bossQuote = getBossQuote(stage.cargoType, { victory, cargoRatio, noCollision });

    // 保存結算快照供「匯出追焦成績單 PNG」使用
    this.lastResultPayload = {
      stage,
      presetId: BALANCE.activePreset,
      bedId: BALANCE.activeBedConfig,
      victory,
      stars,
      score,
      cargoRemaining,
      cargoTotal,
      timeElapsed,
      maxSpeedKmh,
      noCollision,
      maxCombo,
      bossQuote,
    };

    this.el.statScore.textContent = `${Math.max(0, Math.round(score)).toLocaleString()}`;
    this.el.statCargo.textContent =
      stage.cargoType === 'soup_pots'
        ? `${cargoRemaining}%`
        : `${cargoRemaining} / ${cargoTotal}`;
    this.el.statTime.textContent = formatTime(timeElapsed);
    this.el.statSpeed.textContent = `${Math.round(maxSpeedKmh)} km/h`;

    this.el.badgeCollision.textContent = noCollision
      ? t('noCollisionBadge')
      : t('hadCollisionBadge');
    this.el.badgeCollision.className = `res-pill ${noCollision ? 'clean' : 'dirty'}`;
    this.el.badgeNewRecord.classList.toggle('hidden', !(victory && isNewBest));
    this.el.badgeNewRecord.textContent = t('newRecordBadge');

    this.el.resultComment.textContent = `「${bossQuote}」`;
    this.el.btnExportPng.textContent = t('btnExportPng');

    if (victory) {
      this.el.resultBadge.textContent = t('victoryBadge', { shield: stage.shield });
      this.el.resultBadge.style.background = '#15803d';
      this.el.resultTitle.textContent = t('victoryTitle', { name: stTxt.short });
      this.el.resultStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    } else {
      this.el.resultBadge.textContent = t('failBadge');
      this.el.resultBadge.style.background = '#b91c1c';
      this.el.resultTitle.textContent =
        reason === 'timeout' ? t('failTimeout') : t('failEmpty', { cargo: stTxt.cargo });
      this.el.resultStars.textContent = '☆☆☆';
    }
  }
}
