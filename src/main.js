/**
 * main.js
 * 遊戲主入口：整合 6 大台灣公路關卡、環境特效、升級版 Web Audio 音效系統
 * （引擎變速、輪胎尖叫、雨聲、延遲雷聲、瓦斯大爆炸、活雞受驚咯咯叫、阿伯罵人語音、
 * 落山風呼嘯＋帆布拍打、北宜滾湯滋滋聲與對向重機呼嘯都卜勒聲）。
 */

import * as THREE from 'three';
import { BALANCE, getActiveBedConfig } from './balance.js';
import { STAGES, getStageById } from './stages.js';
import { recordStageClear } from './storage.js';
import { ASSETS } from './assets.js';
import { MountainRoad } from './road.js';
import { StageEnvironment } from './environment.js';
import { TrafficManager } from './traffic.js';
import { RoadEventsManager } from './road_events.js';
import { KeiTruckDriver } from './drive.js';
import { LoadBed } from './load_bed.js';
import { FreightSystem } from './freight.js';
import { GameUI } from './ui.js';

class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.driftNoiseGain = null;
    this.driftScreechOsc = null;
    this.driftScreechGain = null;
    this.ambientNoiseGain = null;
    this.ambientFilter = null;
    this.warnCooldown = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // 1. 雙振盪器發財車引擎聲
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 110;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 300;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // 共用白噪音緩衝
    const bufSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = noiseBuf;

    // 2. 甩尾輪胎摩擦與尖叫
    const driftSrc = this.ctx.createBufferSource();
    driftSrc.buffer = noiseBuf;
    driftSrc.loop = true;

    this.driftBand = this.ctx.createBiquadFilter();
    this.driftBand.type = 'bandpass';
    this.driftBand.frequency.value = 1250;
    this.driftBand.Q.value = 2.8;

    this.driftNoiseGain = this.ctx.createGain();
    this.driftNoiseGain.gain.value = 0.0;
    driftSrc.connect(this.driftBand);
    this.driftBand.connect(this.driftNoiseGain);
    this.driftNoiseGain.connect(this.ctx.destination);
    driftSrc.start();

    this.driftScreechOsc = this.ctx.createOscillator();
    this.driftScreechOsc.type = 'sine';
    this.driftScreechOsc.frequency.value = 920;
    this.driftScreechGain = this.ctx.createGain();
    this.driftScreechGain.gain.value = 0.0;
    this.driftScreechOsc.connect(this.driftScreechGain);
    this.driftScreechGain.connect(this.ctx.destination);
    this.driftScreechOsc.start();

    // 3. 環境持續音（中橫暴雨聲 / 屏鵝落山風呼嘯聲）
    const ambSrc = this.ctx.createBufferSource();
    ambSrc.buffer = noiseBuf;
    ambSrc.loop = true;
    this.ambientFilter = this.ctx.createBiquadFilter();
    this.ambientFilter.type = 'bandpass';
    this.ambientFilter.frequency.value = 600;
    this.ambientFilter.Q.value = 1.2;
    this.ambientNoiseGain = this.ctx.createGain();
    this.ambientNoiseGain.gain.value = 0.0;
    ambSrc.connect(this.ambientFilter);
    this.ambientFilter.connect(this.ambientNoiseGain);
    this.ambientNoiseGain.connect(this.ctx.destination);
    ambSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.engineGain) {
      this.engineGain.gain.value = 0;
      this.driftNoiseGain.gain.value = 0;
      this.driftScreechGain.gain.value = 0;
      this.ambientNoiseGain.gain.value = 0;
    }
    return this.muted;
  }

  computeGearAndRpm(speedKmh) {
    const absSpd = Math.abs(speedKmh);
    const maxKmh = Math.max(80, BALANCE.vehicle.maxSpeedKmh);
    const ratio = Math.min(1, absSpd / maxKmh);
    let gear = 1;
    let rpm = 0;
    if (ratio < 0.24) {
      gear = 1;
      rpm = ratio / 0.24;
    } else if (ratio < 0.50) {
      gear = 2;
      rpm = 0.28 + ((ratio - 0.24) / 0.26) * 0.72;
    } else if (ratio < 0.76) {
      gear = 3;
      rpm = 0.34 + ((ratio - 0.50) / 0.26) * 0.66;
    } else {
      gear = 4;
      rpm = 0.40 + ((ratio - 0.76) / 0.24) * 0.60;
    }
    return { gear, rpm: Math.min(1, Math.max(0, rpm)) };
  }

  update(dt, speedKmh, isDrifting, driftIntensity, warningLevel, stage, windStrength, active) {
    const { gear, rpm } = this.computeGearAndRpm(speedKmh);

    if (!this.ctx || this.muted || !active) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.driftNoiseGain) this.driftNoiseGain.gain.value = 0;
      if (this.driftScreechGain) this.driftScreechGain.gain.value = 0;
      if (this.ambientNoiseGain) this.ambientNoiseGain.gain.value = 0;
      return gear;
    }

    const now = this.ctx.currentTime;
    const revBoost = isDrifting ? 1.15 : 1.0;
    const baseFreq = (52 + rpm * 135 + (gear - 1) * 14) * revBoost;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.045);
    this.engineFilter.frequency.setTargetAtTime(240 + rpm * 520, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.032 + rpm * 0.038, now, 0.05);

    const slipFactor = isDrifting && Math.abs(speedKmh) > 24 ? Math.max(0.35, driftIntensity) : 0;
    this.driftBand.frequency.setTargetAtTime(1050 + slipFactor * 750, now, 0.05);
    this.driftNoiseGain.gain.setTargetAtTime(slipFactor * 0.072, now, 0.04);
    this.driftScreechOsc.frequency.setTargetAtTime(780 + slipFactor * 420 + Math.abs(speedKmh) * 1.6, now, 0.05);
    this.driftScreechGain.gain.setTargetAtTime(slipFactor * 0.018, now, 0.05);

    // 關卡環境音：中橫暴雨聲 / 屏鵝落山風呼嘯＋帆布拍打感
    if (stage.features.rain) {
      this.ambientFilter.frequency.setTargetAtTime(1600, now, 0.1);
      this.ambientNoiseGain.gain.setTargetAtTime(0.048, now, 0.1);
    } else if (stage.features.gustWind) {
      const flap = Math.sin(now * 22) * 0.015 * windStrength;
      this.ambientFilter.frequency.setTargetAtTime(280 + windStrength * 620, now, 0.08);
      this.ambientNoiseGain.gain.setTargetAtTime(0.015 + windStrength * 0.085 + flap, now, 0.06);
    } else {
      this.ambientNoiseGain.gain.setTargetAtTime(0.0, now, 0.1);
    }

    if (warningLevel > 0.08) {
      this.warnCooldown -= dt;
      if (this.warnCooldown <= 0) {
        this._playCargoWarnTick(warningLevel);
        this.warnCooldown = 0.34 - warningLevel * 0.21;
      }
    } else {
      this.warnCooldown = 0;
    }

    return gear;
  }

  _playCargoWarnTick(level) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    const freq = 420 + level * 320;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.065);
    gain.gain.setValueAtTime(0.045 + level * 0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** 中橫：延遲轟隆雷聲 */
  playThunder() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 1.4);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 1.55);
  }

  /** 中橫：瓦斯桶爆炸震波巨響 */
  playGasExplosion() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(70, now + 0.85);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.95);
  }

  /** 蘇花：活雞受驚跳車「咯咯咯」 */
  playChickenCluck() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.09, 0.19].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(680 + i * 90, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1180, now + offset + 0.06);
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  /** 武嶺：流動廁所阿伯罵人語音提示 */
  speakUncleQuote(text) {
    if (this.muted) return;
    // 優先使用瀏覽器台灣中文語音合成
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW';
        u.rate = 1.25;
        u.pitch = 0.78;
        u.volume = 0.85;
        window.speechSynthesis.speak(u);
      } catch {
        // 忽略語音不支援
      }
    }
    // 同步補一段低沉語氣提示音，確保無語音包環境也有聽覺回饋
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.22);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** 北宜：對向重機呼嘯而過都卜勒排氣管音效 */
  playMotoWhoosh() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.75);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.85);
  }

  /** 北宜：滾湯四濺滋滋聲 */
  playSoupSplash() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.36);
  }

  playDropPenaltySound() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(220, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.2);
    thudGain.gain.setValueAtTime(0.18, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thud.connect(thudGain);
    thudGain.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.23);

    [390, 260].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.12);
    });
  }

  /** 閃避成功 Near Miss 連擊音效（隨連擊數音階升高！） */
  playNearMiss(combo = 1) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 587.33 * Math.pow(1.06, Math.min(combo - 1, 8)); // D5 起跳逐步升半音
    [baseFreq, baseFreq * 1.25, baseFreq * 1.5].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.11, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.18);
    });
  }

  /** 擦撞交通或路邊障礙：台灣雙音喇叭＋碰撞聲 */
  playHornCrash() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [415, 523].forEach((f) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });
    this.playGuardrailBump();
  }

  /** 落石區巨石砸地轟隆聲 */
  playRockfall() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 0.55);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.62);
  }

  playGuardrailBump() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.12);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playVictoryFanfare() {
    if (!this.ctx || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.12, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.32);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.34);
    });
  }
}

class MountainDeliveryGame {
  constructor() {
    this.viewport = document.getElementById('viewport-16x9');
    this.canvas = document.getElementById('game-canvas');

    this._initRendererAndScene();
    this._initInput();

    this.currentStage = STAGES[0];
    this.road = new MountainRoad(this.scene, this.currentStage);
    this.environment = new StageEnvironment(this.scene, this.hemiLight, this.sunLight);
    this.traffic = new TrafficManager(this.scene, this.road);
    this.roadEvents = new RoadEventsManager(this.scene, this.road);
    this.truck = new KeiTruckDriver(this.scene, this.road);
    this.loadBed = new LoadBed();
    this.freight = new FreightSystem(this.scene, this.road, this.truck, this.loadBed);
    this.audio = new ArcadeAudio();

    this.ui = new GameUI({
      onStart: () => this.startGame(),
      onRestart: () => this.restartGame(),
      onOpenMenu: () => this.openMainMenu(),
      onStageSelected: (stageId) => this.loadStage(stageId, false),
      onToggleMute: () => this.audio.toggleMute(),
      onBedConfigChanged: () => this._handleBedConfigChanged(),
      onPrepareScreenshot: () => this.renderer.render(this.scene, this.camera),
    });
    this.ui.setCameraLabel(this.truck.getCameraMode().label);

    this.gameState = 'ready';
    this.impactShake = 0;
    this.currentGear = 1;
    this.nearMissCombo = 0;
    this.maxCombo = 0;
    this.hadCollision = false;
    this.nearMissTimer = 0;
    this.nearMissDisplayTimer = 0;

    this.loadStage(STAGES[0].id, false);

    // 非同步預載全部 16 組 Sculta / Bob 四引擎精雕 GLB 模型，就緒後無縫升級車輛、貨物、人物與整條山道場景
    ASSETS.preloadAll().then(() => {
      this.truck.upgradeWithGLB();
      this.road.rebuild(this.currentStage);
      if (this.gameState === 'ready') {
        this.freight.reset(this.currentStage.cargoType);
        this.traffic.reset();
        this.roadEvents.reset();
      }
    });

    // 支援 ?demo=finish 快速預覽結算、老闆嗆聲、追焦 PNG 與本地存檔
    if (new URLSearchParams(window.location.search).get('demo') === 'finish') {
      this.timeElapsed = 74.3;
      this.timeRemaining = this.currentStage.timeLimitSec - this.timeElapsed;
      this.truck.maxSpeedReachedKmh = 106;
      this.maxCombo = 4;
      this._finishGame(true, 'finish');
    }

    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    this.fixedDt = 1 / 60;

    this._handleResize();
    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));
    requestAnimationFrame((t) => this._loop(t));
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(BALANCE.camera.fov, 16 / 9, 0.25, 700);

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(60, 120, 40);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  /** 載入指定關卡並重建山道、環境與專屬貨物 */
  loadStage(stageId, autoPlay = false) {
    this.currentStage = getStageById(stageId);
    this.road.rebuild(this.currentStage);
    this.traffic.reset();
    this.roadEvents.reset();
    this.truck.reset();
    this.environment.applyStage(this.currentStage, this.truck);
    this.freight.reset(this.currentStage.cargoType);
    this.ui.applyStageUI(this.currentStage);

    this.timeRemaining = this.currentStage.timeLimitSec;
    this.timeElapsed = 0;
    this.score = this._computeInitialScore();
    this.impactShake = 0;
    this.nearMissCombo = 0;
    this.maxCombo = 0;
    this.hadCollision = false;
    this.nearMissTimer = 0;
    this.nearMissDisplayTimer = 0;

    this.truck.updateCamera(this.camera, 1, 0);
    if (autoPlay) {
      this.ui.hideOverlays();
      this.gameState = 'playing';
    }
  }

  _computeInitialScore() {
    const mult = getActiveBedConfig().scoreMultiplier;
    if (this.currentStage.cargoType === 'soup_pots') {
      return Math.round(6000 * mult);
    }
    return Math.round(this.freight.totalCount * BALANCE.scoring.perBoxValue * mult);
  }

  _handleBedConfigChanged() {
    this.truck.applyBedVisualConfig();
    if (this.gameState === 'ready') {
      this.score = this._computeInitialScore();
    }
  }

  _initInput() {
    this.keys = new Set();

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.repeat) return;

      if (e.code === 'KeyC') {
        const mode = this.truck.cycleCameraMode();
        this.ui.setCameraLabel(mode.label);
      } else if (e.code === 'KeyR' && this.gameState !== 'ready') {
        this.restartGame();
      } else if (e.code === 'KeyM') {
        this.openMainMenu();
      } else if (e.code === 'Digit1') {
        this.ui.selectPreset('A');
      } else if (e.code === 'Digit2') {
        this.ui.selectPreset('B');
      } else if (e.code === 'Digit3') {
        this.ui.selectPreset('C');
      } else if (e.code === 'Enter' && this.gameState === 'ready') {
        this.startGame();
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  _readInput() {
    const ts = this.ui ? this.ui.touchState : null;
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kbDrift = this.keys.has('Space');

    const touchBrake = ts && ts.enabled && ts.brake ? 1 : 0;
    const touchAutoGas = ts && ts.enabled && ts.autoThrottle && !touchBrake ? 1 : 0;
    const touchLeft = ts && ts.enabled && ts.left ? 1 : 0;
    const touchRight = ts && ts.enabled && ts.right ? 1 : 0;
    const touchDrift = Boolean(ts && ts.enabled && ts.drift);

    return {
      throttle: Math.max(kbThrottle, touchAutoGas),
      brake: Math.max(kbBrake, touchBrake),
      steer: Math.max(kbRight, touchRight) - Math.max(kbLeft, touchLeft),
      drift: kbDrift || touchDrift,
    };
  }

  _handleResize() {
    const rect = this.viewport.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  openMainMenu() {
    this.gameState = 'ready';
    this.ui.showMainMenu();
  }

  startGame() {
    this.audio.init();
    this.score = this._computeInitialScore();
    this.truck.applyBedVisualConfig();
    this.ui.hideOverlays();
    this.gameState = 'playing';
  }

  restartGame() {
    this.audio.init();
    this.loadStage(this.currentStage.id, true);
  }

  _finishGame(victory, reason) {
    this.gameState = 'finished';
    const mult = getActiveBedConfig().scoreMultiplier;
    const ratio = this.freight.remainingCount / Math.max(1, this.freight.totalCount);
    const stars = victory ? (ratio >= 0.92 ? 3 : ratio >= 0.6 ? 2 : 1) : 0;
    const noCollision = !this.hadCollision;
    let isNewBest = false;

    if (victory) {
      this.score += Math.round(this.timeRemaining * BALANCE.scoring.timeBonusPerSec * mult);
      this.audio.playVictoryFanfare();
      const saveRes = recordStageClear(this.currentStage.id, {
        timeSec: this.timeElapsed,
        cargoRemaining: this.freight.remainingCount,
        score: this.score,
        stars,
        noCollision,
      });
      isNewBest = saveRes.isNewBestScore || saveRes.isNewBestTime;
    }

    this.ui.showResult({
      victory,
      reason,
      stage: this.currentStage,
      score: this.score,
      stars,
      cargoRemaining: this.freight.remainingCount,
      cargoTotal: this.freight.totalCount,
      timeElapsed: this.timeElapsed,
      maxSpeedKmh: this.truck.maxSpeedReachedKmh,
      noCollision,
      maxCombo: this.maxCombo,
      isNewBest,
    });
  }

  _stepPhysics(dt) {
    if (this.gameState !== 'playing') return;

    const input = this._readInput();
    this.truck.update(dt, input, {
      gripFactor: this.currentStage.gripFactor,
      windStrength: this.environment.windStrength,
      windDirection: this.environment.windDirection,
    });

    // 更新交通干擾與路邊事件
    const trafficEvents = this.traffic.update(dt, this.truck);
    const roadEvTriggers = this.roadEvents.update(dt, this.truck);
    if (trafficEvents.motoPass) this.audio.playMotoWhoosh();
    if (roadEvTriggers.rockfallCrash) this.audio.playRockfall();

    // 碰撞與 Near Miss（閃避成功連擊）判定
    this._checkHazardsAndNearMiss(dt);

    const freightEvents = this.freight.update(dt, {
      windStrength: this.environment.windStrength,
      windDirection: this.environment.windDirection,
    });

    const mult = getActiveBedConfig().scoreMultiplier;

    if (this.truck.isDrifting && Math.abs(this.truck.speed * 3.6) > 32) {
      this.score += BALANCE.scoring.driftBonusPerSec * mult * dt;
    }

    // 1. 中橫瓦斯桶落地大爆炸＋連鎖震波
    if (freightEvents.explosion) {
      this.impactShake = 1.6;
      this.audio.playGasExplosion();
      this.ui.showDropPenalty(
        Math.round(800 * mult),
        '💥 瓦斯桶落地爆炸！震波猛烈搖晃剩餘鋼瓶！'
      );
      this.score = Math.max(0, this.score - Math.round(800 * mult));
    }

    // 2. 蘇花活雞拍翅逃逸
    if (freightEvents.chickenEscape) {
      this.audio.playChickenCluck();
      const pen = Math.round(BALANCE.scoring.dropPenalty * mult);
      this.score = Math.max(0, this.score - pen);
      this.ui.showDropPenalty(pen, `🐔 活雞受驚拍翅跳車逃跑！扣除 ${pen} 分`);
    } else if (this.freight.droppedThisFrame > 0 && !freightEvents.explosion) {
      const pen = Math.round(this.freight.droppedThisFrame * BALANCE.scoring.dropPenalty * mult);
      this.score = Math.max(0, this.score - pen);
      this.impactShake = Math.min(1.2, this.impactShake + 0.85);
      this.audio.playDropPenaltySound();
      this.ui.showDropPenalty(
        pen,
        `${this.currentStage.cargoLabel}掉落 ×${this.freight.droppedThisFrame}！扣除 ${pen} 分`
      );
    }

    // 3. 武嶺流動廁所阿伯罵人氣泡＋語音
    if (freightEvents.uncleQuote) {
      this.ui.showUncleBubble(freightEvents.uncleQuote.text, freightEvents.uncleQuote.worldPos);
      this.audio.speakUncleQuote(freightEvents.uncleQuote.text);
    }

    // 4. 北宜滾湯四濺扣分與白煙
    if (freightEvents.soupSplashPenalty > 0) {
      const pen = Math.round(freightEvents.soupSplashPenalty * mult);
      this.score = Math.max(0, this.score - pen);
      this.audio.playSoupSplash();
      this.ui.showDropPenalty(pen, `🍲 滾燙佛跳牆四濺冒白煙！扣除 ${pen} 分`);
    }

    if (this.truck.hitGuardrailThisFrame) {
      this.hadCollision = true;
      this.impactShake = Math.min(1.0, this.impactShake + 0.45);
      this.audio.playGuardrailBump();
    }

    this.impactShake = Math.max(0, this.impactShake - dt * 2.6);

    if (this.nearMissTimer > 0) {
      this.nearMissTimer -= dt;
      if (this.nearMissTimer <= 0) {
        this.nearMissCombo = 0;
      }
    }
    if (this.nearMissDisplayTimer > 0) {
      this.nearMissDisplayTimer -= dt;
    }

    this.timeElapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    const failThreshold = this.currentStage.cargoType === 'soup_pots' ? 5 : 0;
    if (this.truck.roadS >= this.road.finishDistance) {
      this._finishGame(this.freight.remainingCount > failThreshold, 'finish');
    } else if (this.freight.remainingCount <= failThreshold) {
      this._finishGame(false, 'empty');
    } else if (this.timeRemaining <= 0) {
      this._finishGame(false, 'timeout');
    }
  }

  /** 統一檢查所有交通車輛與路邊障礙的碰撞與 Near Miss 閃避連擊 */
  _checkHazardsAndNearMiss(dt) {
    // 5 種干擾改為「增加運送時間」（秒數依阻擋程度區分）
    const TIME_DELAY_MAP = {
      pilgrimage_bus: 12,    // 慢速進香專車：被龐大車隊擋住最拖時間 (+12s)
      oncoming_car: 8,       // 對向來車：會車被迫減速讓道 (+8s)
      tricycle_kid: 6,       // 騎三輪車的小孩：禮讓小朋友慢行 (+6s)
      cyclist: 5,            // 單車族：等對向淨空再超車 (+5s)
      street_racer_moto: 4,  // 重機飆仔：被壓車逼車嚇到收油門 (+4s)
    };

    const allHazards = [
      ...this.traffic.getActiveEntities(),
      ...this.roadEvents.getActiveEntities(),
    ];
    const truckHalfW = 0.88;
    const truckHalfL = 1.9;
    const speedKmh = Math.abs(this.truck.speed * 3.6);
    const mult = getActiveBedConfig().scoreMultiplier;

    for (const h of allHazards) {
      const ds = this.truck.roadS - h.s; // > 0 代表玩家已超過目標
      const absDs = Math.abs(ds);
      const dLat = this.truck.lateralOffset - h.lateralOffset;
      const absDLat = Math.abs(dLat);

      const collideL = h.halfLength + truckHalfL;
      const collideW = h.halfWidth + truckHalfW;

      // 1. 碰撞 / 受阻判定
      if (!h.hit && absDs < collideL && absDLat < collideW) {
        h.hit = true;
        this.hadCollision = true;
        this.nearMissCombo = 0;
        this.nearMissTimer = 0;
        this.nearMissDisplayTimer = 0;

        const delaySec = TIME_DELAY_MAP[h.type];
        if (delaySec) {
          // 改為「增加運送時間」（剩餘時間減少、耗時增加，且不重摔貨物）
          this.timeRemaining = Math.max(0, this.timeRemaining - delaySec);
          this.timeElapsed += delaySec;
          this.truck.speed *= 0.68;
          this.impactShake = 0.45;
          this.audio.playHornCrash();
          this.ui.showTimeDelay(delaySec, h.label);
        } else {
          const pushSign = dLat >= 0 ? -1 : 1;
          this.truck.guardrailShock += pushSign * 5.2;
          this.truck.speed *= 0.54;
          this.impactShake = 0.95;
          this.audio.playHornCrash();

          const pen = Math.round(400 * mult);
          this.score = Math.max(0, this.score - pen);
          this.ui.showDropPenalty(pen, `💥 擦撞「${h.label}」！扣除 ${pen} 分（連擊中斷）`);
        }
        continue;
      }

      // 2. Near Miss（高速驚險閃避成功）判定
      if (!h.hit && !h.dodged && speedKmh >= 32 && ds > 0.6 && ds < 13.0) {
        const clearance = absDLat - collideW;
        if (clearance >= 0.04 && clearance <= 3.35) {
          h.dodged = true;
          this.nearMissCombo = Math.min(8, this.nearMissCombo + 1);
          if (this.nearMissCombo > this.maxCombo) this.maxCombo = this.nearMissCombo;
          this.nearMissTimer = 7.0;
          this.nearMissDisplayTimer = 2.4;

          const bonus = Math.round(250 * this.nearMissCombo * mult);
          this.score += bonus;
          this.audio.playNearMiss(this.nearMissCombo);
          this.ui.showNearMiss(this.nearMissCombo, h.label, bonus);
        }
      }
    }
  }

  /** 掃描前方 8m ~ 115m 最接近的干擾障礙，回傳「靠左閃 / 靠右閃」HUD 預警 */
  _findUpcomingHazard() {
    const allHazards = [
      ...this.traffic.getActiveEntities(),
      ...this.roadEvents.getActiveEntities(),
    ];

    let best = null;
    let bestDist = Infinity;

    for (const h of allHazards) {
      if (h.hit) continue;
      const distAhead = h.s - this.truck.roadS;
      if (distAhead < 6 || distAhead > 115) continue;

      if (distAhead < bestDist) {
        bestDist = distAhead;
        best = h;
      }
    }

    if (!best) return null;

    // 障礙在右側 (lateralOffset >= 0) → 靠左閃；障礙在左側 (< 0) → 靠右閃
    const dodgeDir = best.lateralOffset >= 0 ? 'left' : 'right';
    return {
      label: best.label,
      distance: Math.round(bestDist),
      dodgeDir,
    };
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    this.accumulator += rawDt;
    while (this.accumulator >= this.fixedDt) {
      this._stepPhysics(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }

    // 環境特效與事件更新
    const envEvents = this.environment.update(
      rawDt,
      this.truck,
      this.road,
      this.gameState === 'playing'
    );
    if (envEvents.thunder) this.audio.playThunder();
    if (envEvents.motoPass) this.audio.playMotoWhoosh();

    this.sunLight.position.set(
      this.truck.position.x + 55,
      this.truck.position.y + 95,
      this.truck.position.z + 35
    );
    this.sunLight.target.position.copy(this.truck.position);
    this.sunLight.target.updateMatrixWorld();

    const warnShake = this.gameState === 'playing' ? this.freight.warningLevel * 0.42 : 0;
    const totalShake = Math.max(warnShake, this.impactShake);
    this.truck.updateCamera(this.camera, rawDt, totalShake);

    this.currentGear = this.audio.update(
      rawDt,
      this.truck.speed * 3.6,
      this.truck.isDrifting,
      this.truck.driftIntensity,
      this.freight.warningLevel,
      this.currentStage,
      this.environment.windStrength,
      this.gameState === 'playing'
    );

    const upcomingTurn = this.road.getUpcomingTurn(this.truck.roadS);
    const upcomingHazard = this.gameState === 'playing' ? this._findUpcomingHazard() : null;
    this.ui.updateHUD(
      {
        stage: this.currentStage,
        timeRemaining: this.timeRemaining,
        progress: this.truck.roadS / this.road.finishDistance,
        distanceToFinish: this.road.finishDistance - this.truck.roadS,
        speedKmh: this.truck.speed * 3.6,
        gear: this.currentGear,
        score: this.score,
        cargoRemaining: this.freight.remainingCount,
        cargoTotal: this.freight.totalCount,
        layerCounts: this.freight.getLayerCounts(),
        isDrifting: this.truck.isDrifting,
        instabilityRatio: this.freight.instabilityRatio,
        warningLevel: this.freight.warningLevel,
        lightningFlash: this.environment.lightningFlash,
        steamObscure: this.freight.steamObscure,
        windState: this.environment.windState,
        windTimer: this.environment.windTimer,
        windStrength: this.environment.windStrength,
        windDirection: this.environment.windDirection,
        upcomingTurn,
        upcomingHazard,
        nearMissTimer: this.nearMissTimer,
        nearMissDisplayTimer: this.nearMissDisplayTimer,
      },
      rawDt,
      this.camera
    );

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__GAME__ = new MountainDeliveryGame();
});
