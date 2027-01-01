/**
 * main.js
 * 遊戲主入口：整合 6 大台灣公路關卡、環境特效、升級版 Web Audio 音效系統
 * （引擎變速、輪胎尖叫、雨聲、延遲雷聲、瓦斯大爆炸、活雞受驚咯咯叫、阿伯罵人語音、
 * 落山風呼嘯＋帆布拍打、北宜滾湯滋滋聲與對向重機呼嘯都卜勒聲）。
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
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
      onPrepareScreenshot: () => this._renderFrame(),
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

    // 真實 PBR 環境反射貼圖（PMREM + RoomEnvironment，讓車漆、不鏽鋼與濕滑柏油真實反光！）
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    // 霓虹光暈後處理管線（UnrealBloomPass 高門檻 0.86：路燈與車燈微暈，告示牌文字銳利不糊！）
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.22, 0.45, 0.86);
    this.composer.addPass(this.bloomPass);

    // 第 6 關北宜專屬輕量整合後製（單一 ShaderPass 零額外通道負擔）：
    // 1. 遠方路面克制熱浪扭曲（Heat Haze）
    // 2. 電影冷暖對比調色（亮部暖金黃 / 樹蔭暗部與遠山清爽青藍，搭配 OutputPass ACESFilmicToneMapping 自然壓制高光）
    // 3. 鏡頭對向太陽時的極輕微鏡頭眩光（Lens Flare）
    // 4. 幾乎察覺不到的輕量四角暗角（維持盛夏透亮清澈，無髒灰濾鏡與底片顆粒）
    this.heatHazePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uStrength: { value: 0.0014 },
        uSunScreenPos: { value: new THREE.Vector2(0.5, 0.85) },
        uSunFlareIntensity: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uStrength;
        uniform vec2 uSunScreenPos;
        uniform float uSunFlareIntensity;
        varying vec2 vUv;

        void main() {
          // 1. 貼近遠方柏油路面上方的克制熱浪扭曲（近景與天頂皆為 0）
          float bandY = smoothstep(0.42, 0.54, vUv.y) * smoothstep(0.72, 0.57, vUv.y);
          float bandX = smoothstep(0.10, 0.34, vUv.x) * smoothstep(0.90, 0.66, vUv.x);
          float mask = bandY * bandX;

          float waveX = sin(vUv.y * 58.0 - uTime * 5.2 + sin(vUv.x * 24.0 + uTime * 1.9)) * 0.65
                      + cos(vUv.y * 92.0 - uTime * 7.4 + vUv.x * 18.0) * 0.35;
          float waveY = sin(vUv.x * 46.0 + uTime * 4.1 - vUv.y * 36.0) * 0.5;
          vec2 offset = vec2(waveX, waveY * 0.45) * uStrength * mask;

          vec4 tex = texture2D(tDiffuse, clamp(vUv + offset, 0.001, 0.999));
          vec3 col = tex.rgb;

          // 2. 盛夏透亮電影冷暖對比調色（線性 HDR 空間處理，交由後方 OutputPass 的 ACESFilmicToneMapping 自然滾降高光）
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float shadowW = smoothstep(0.38, 0.03, luma);
          float highlightW = smoothstep(0.28, 1.10, luma);

          // 樹蔭暗部與遠山偏向清爽青藍；陽光直射亮部與天空帶點暖金黃
          vec3 shadowTint = mix(vec3(1.0), vec3(0.92, 0.995, 1.09), shadowW);
          vec3 highlightTint = mix(vec3(1.0), vec3(1.075, 1.028, 0.935), highlightW);
          col *= shadowTint * highlightTint;
          col += vec3(0.0, 0.004, 0.009) * shadowW;

          // 極微幅提升色彩通透度（+6% 飽和度，保持清澈透亮不灰暗）
          float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(newLuma), col, 1.06);

          // 3. 鏡頭對向太陽時的極輕微鏡頭眩光（Lens Flare）
          if (uSunFlareIntensity > 0.002) {
            vec2 aspect = vec2(1.7778, 1.0);
            vec2 dSun = (vUv - uSunScreenPos) * aspect;
            float distSun = length(dSun);

            // 太陽方向柔和暖金光暈
            float sunHalo = exp(-distSun * 3.8) * 0.14 + exp(-distSun * 11.0) * 0.12;

            // 沿畫面中心與太陽連線的兩枚極淡折射光斑（Ghosting）
            vec2 axis = uSunScreenPos - vec2(0.5);
            vec2 g1Pos = vec2(0.5) - axis * 0.42;
            vec2 g2Pos = vec2(0.5) - axis * 0.85;
            float g1 = smoothstep(0.16, 0.02, length((vUv - g1Pos) * aspect)) * 0.045;
            float g2 = smoothstep(0.11, 0.015, length((vUv - g2Pos) * aspect)) * 0.032;

            vec3 flareCol = vec3(1.0, 0.91, 0.72) * sunHalo
                          + vec3(0.88, 0.96, 1.0) * g1
                          + vec3(1.0, 0.93, 0.78) * g2;
            col += flareCol * uSunFlareIntensity;
          }

          // 4. 幾乎察覺不到的輕量四角暗角（最大僅壓暗 10%，不影響中央通透感）
          float distCorner = length((vUv - 0.5) * vec2(1.16, 1.0));
          float vignette = 1.0 - smoothstep(0.60, 1.16, distCorner) * 0.10;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.heatHazePass.enabled = false;
    this.composer.addPass(this.heatHazePass);
    this._tmpSunDir = new THREE.Vector3();
    this._tmpCamFwd = new THREE.Vector3();
    this._tmpSunProj = new THREE.Vector3();

    // 第 5 關屏鵝公路專屬輕量電影調色與動態陣風暗角（與第 6 關互斥，僅於第 5 關啟用）：
    // - 陽光與路肩飛沙帶點乾爽暖沙金；海面與陰影暗部偏向清澈湛藍與青灰
    // - 交由後方 OutputPass 的 ACESFilmicToneMapping 自然壓制海面浪花與天空雲層高光
    // - 平時幾乎不可察覺的極輕微四角暗角，陣風增強時平滑微幅加深作為視覺壓迫輔助
    this.pingeGradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uWindStrength: { value: 0.18 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uWindStrength;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;

          // 冷暖對比：乾爽暖沙金亮部 vs 清澈湛藍與青灰陰影暗部（高能見度無底片髒感）
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float shadowW = smoothstep(0.42, 0.04, luma);
          float hiW = smoothstep(0.30, 1.05, luma);

          vec3 coolShadow = mix(vec3(1.0), vec3(0.91, 0.985, 1.095), shadowW);
          vec3 warmSandHi = mix(vec3(1.0), vec3(1.065, 1.025, 0.945), hiW);
          col *= coolShadow * warmSandHi;
          col += vec3(0.0, 0.004, 0.009) * shadowW;

          // 通透清爽的濱海色彩明快度（+7% 飽和度，完全無灰暗或顆粒）
          float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(luma2), col, 1.07);

          // 動態邊緣暗角：平時極輕微幾乎不可察覺 (0.06)，陣風增強時平滑增至 0.21 輔助風壓感
          float distCorner = length((vUv - 0.5) * vec2(1.18, 1.0));
          float vigStrength = mix(0.06, 0.21, smoothstep(0.25, 0.95, uWindStrength));
          float vignette = 1.0 - smoothstep(0.58, 1.16, distCorner) * vigStrength;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.pingeGradePass.enabled = false;
    this.composer.addPass(this.pingeGradePass);

    // 第 4 關武嶺濃霧專屬輕量電影調色與集中視線暗角（與第 5、6 關互斥，僅於第 4 關啟用）：
    // - 整體霧氣、天空與山壁暗部偏向高冷藍灰／青灰；唯獨暖黃霧燈、煞車尾燈與橘紅防撞桿保留鮮明暖色焦點
    // - 交由後方 OutputPass 執行 ACESFilmicToneMapping，搭配高門檻 Selective Bloom 讓燈光柔和暈開不糊成白團
    // - 四角輕微暗角集中駕駛視線於前方狹窄的能見度範圍內
    this.wulingGradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;

          // 偵測暖色視覺焦點（暖黃霧燈、紅色尾燈、橘紅防撞軟管、黃黑警示牌）
          float warmth = clamp((col.r - col.b) * 2.1, 0.0, 1.0);

          // 高冷藍灰與青灰氛圍（非暖色區域）：冷冽高山霧氣與岩壁暗部
          vec3 coldAlpine = col * vec3(0.91, 0.965, 1.07) + vec3(0.0, 0.003, 0.008);
          // 鮮明暖色焦點（霧燈／尾燈／橘紅軟管）：保留並微幅強化暖色對比
          vec3 warmFocal = col * vec3(1.10, 1.02, 0.90);

          col = mix(coldAlpine, warmFocal, warmth);

          // 四角輕微暗角（集中視線於前方 15–25m 狹窄安全能見度走廊，中央完全清晰通透）
          float distC = length((vUv - 0.5) * vec2(1.12, 1.0));
          float vignette = 1.0 - smoothstep(0.46, 1.10, distC) * 0.22;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.wulingGradePass.enabled = false;
    this.composer.addPass(this.wulingGradePass);

    // 第 3 關蘇花夜路專屬輕量電影調色與夜間隧道視野暗角（與第 4、5、6 關互斥，僅於第 3 關啟用）：
    // - 暗部、夜空與太平洋海面偏向深邃冷冽午夜藍綠色；車頭燈、隧道鈉燈與反光黃箭頭呈現溫暖鮮明琥珀暖色
    // - 配合高門檻克制 Selective Bloom（0.90）與 OutputPass ACESFilmicToneMapping，箭頭方向銳利不糊成光球
    // - 四角輕微暗角強化夜間行車的隧道視野壓迫感
    this.suhuaGradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;

          // 偵測溫暖燈光與黃箭頭／紅尾燈／橘黃鈉燈焦點
          float warmth = clamp((col.r - col.b) * 2.0, 0.0, 1.0);

          // 深邃冷冽午夜藍綠（夜空、斷崖暗部、太平洋海面）
          vec3 midnightTeal = col * vec3(0.84, 1.01, 1.12) + vec3(0.0, 0.004, 0.007);
          // 溫暖鮮明琥珀暖色（頭燈、隧道鈉燈、反光黃箭頭、紅尾燈）
          vec3 warmAmber = col * vec3(1.12, 1.03, 0.88);

          col = mix(midnightTeal, warmAmber, warmth);

          // 輕微四角暗角強化夜間行車隧道視野壓迫感（中央車道完全清晰）
          float distC = length((vUv - 0.5) * vec2(1.14, 1.0));
          float vignette = 1.0 - smoothstep(0.42, 1.08, distC) * 0.28;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.suhuaGradePass.enabled = false;
    this.composer.addPass(this.suhuaGradePass);

    // 第 2 關雷雨中橫專屬輕量暴風雨電影調色與峽谷四角暗角（與第 3、4、5、6 關互斥，僅於第 2 關啟用）：
    // - 天空、暴雨雲層與岩壁暗部偏向沉重冷冽深藍灰與青綠；車燈、紅尾燈與隧道黃燈保留溫暖琥珀黃與鮮紅焦點
    // - 配合高門檻克制 Selective Bloom（0.91）與 OutputPass ACESFilmicToneMapping，處理閃電與水窪高光絕不糊邊
    // - 四角輕微暗角強化狹窄峽谷冒雨行車的緊張沉浸感
    this.zhonghengGradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;

          // 偵測溫暖車燈、紅色尾燈、隧道黃色警示燈與紅鋼橋焦點
          float warmth = clamp((col.r - col.b) * 1.9, 0.0, 1.0);

          // 沉重冷冽深藍灰與青綠暴風雨色調
          vec3 stormCold = col * vec3(0.86, 0.985, 1.09);
          // 溫暖琥珀黃與鮮紅電影焦點
          vec3 warmBeacon = col * vec3(1.11, 1.02, 0.89);

          col = mix(stormCold, warmBeacon, warmth);

          // 狹窄峽谷冒雨行車輕微四角暗角（最大 0.24，中央車道與彎道邊界清晰不暗）
          float distC = length((vUv - 0.5) * vec2(1.14, 1.0));
          float vignette = 1.0 - smoothstep(0.45, 1.10, distC) * 0.24;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.zhonghengGradePass.enabled = false;
    this.composer.addPass(this.zhonghengGradePass);

    // 第 1 關台三線黃昏黃金時刻專屬輕量電影調色與極輕微暗角（與第 2–6 關互斥，僅於第 1 關啟用）：
    // - 受光面、天空與桐花瓣邊緣偏向溫暖通透琥珀金；山谷陰影、背光柏油與遠山輪廓偏向沉靜冷藍紫
    // - 交由後方 OutputPass 的 ACESFilmicToneMapping 柔和壓制夕陽與逆光輪跡高光，絕不染成混濁橘褐濾鏡
    // - 四角暗角保持極輕微 (0.10)，車道標線與彎道輪廓清晰銳利
    this.tai3GradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          vec3 col = tex.rgb;

          // 清澈通透冷暖對比：沉靜冷藍紫暗部 vs 溫暖通透琥珀金亮部（絕不混濁泛褐）
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float shadowW = smoothstep(0.40, 0.04, luma);
          float hiW = smoothstep(0.32, 1.05, luma);

          vec3 duskVioletShadow = mix(vec3(1.0), vec3(0.93, 0.955, 1.09), shadowW);
          vec3 goldenAmberHi = mix(vec3(1.0), vec3(1.065, 1.022, 0.94), hiW);
          col *= duskVioletShadow * goldenAmberHi;
          col += vec3(0.004, 0.002, 0.011) * shadowW;

          // 保持畫面清澈通透（+5% 鮮明度，零顆粒、標線銳利）
          float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(luma2), col, 1.05);

          // 極輕微四角暗角（最大僅 0.10）
          float distC = length((vUv - 0.5) * vec2(1.16, 1.0));
          float vignette = 1.0 - smoothstep(0.58, 1.18, distC) * 0.10;
          col *= vignette;

          gl_FragColor = vec4(max(col, 0.0), tex.a);
        }
      `,
    });
    this.tai3GradePass.enabled = false;
    this.composer.addPass(this.tai3GradePass);

    this.composer.addPass(new OutputPass());

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(60, 120, 40);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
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

    // 依關卡日夜與天氣動態調整 PBR 環境反射、曝光防護、硬邊陰影與 Emissive Bloom 光暈強度
    const isBeiyi = this.currentStage.id === 'beiyi';
    const isPinge = this.currentStage.id === 'pinge';
    const isWuling = this.currentStage.id === 'wuling';
    const isSuhua = this.currentStage.id === 'suhua';
    const isZhongheng = this.currentStage.id === 'zhongheng';
    const isTai3 = this.currentStage.id === 'tai3';
    if (this.bloomPass) {
      if (isSuhua || this.currentStage.features.night) {
        // 第 3 關蘇花夜路：高門檻克制 Selective Bloom（0.90），僅暈開頭燈／尾燈／鈉燈與反光導標，箭頭輪廓銳利不糊！
        this.bloomPass.strength = 0.32;
        this.bloomPass.radius = 0.36;
        this.bloomPass.threshold = 0.90;
        this.scene.environmentIntensity = 0.42;
        this.renderer.toneMappingExposure = 1.02;
      } else if (isZhongheng || this.currentStage.features.rain) {
        // 第 2 關雷雨中橫：高門檻克制 Selective Bloom（0.91），僅暈開頭燈／尾燈／隧道黃燈與水窪最強高光
        this.bloomPass.strength = 0.28;
        this.bloomPass.radius = 0.32;
        this.bloomPass.threshold = 0.91;
        this.scene.environmentIntensity = 0.72;
        this.renderer.toneMappingExposure = 0.98;
      } else if (isBeiyi) {
        // 第 6 關正午烈日：ACESFilmicToneMapping 自然壓制高光，透亮清澈絕不過曝死白
        this.bloomPass.strength = 0.11;
        this.bloomPass.radius = 0.28;
        this.bloomPass.threshold = 0.95;
        this.scene.environmentIntensity = 0.68;
        this.renderer.toneMappingExposure = 0.96;
      } else if (isPinge) {
        // 第 5 關屏鵝濱海強風晴空：ACESFilmicToneMapping 壓制海面浪花與天空雲層高光
        this.bloomPass.strength = 0.10;
        this.bloomPass.radius = 0.28;
        this.bloomPass.threshold = 0.95;
        this.scene.environmentIntensity = 0.74;
        this.renderer.toneMappingExposure = 0.97;
      } else if (isWuling) {
        // 第 4 關濃霧武嶺：高門檻 Selective Bloom（0.94）僅針對暖黃霧燈、尾燈與反光貓眼暈出柔和克制光圈
        this.bloomPass.strength = 0.24;
        this.bloomPass.radius = 0.34;
        this.bloomPass.threshold = 0.94;
        this.scene.environmentIntensity = 0.58;
        this.renderer.toneMappingExposure = 0.96;
      } else if (isTai3) {
        // 第 1 關台三線黃昏黃金時刻：極輕微高門檻 Selective Bloom（0.93），僅暈開夕陽邊緣與最強逆光輪跡反光
        this.bloomPass.strength = 0.18;
        this.bloomPass.radius = 0.32;
        this.bloomPass.threshold = 0.93;
        this.scene.environmentIntensity = 0.68;
        this.renderer.toneMappingExposure = 0.98;
      } else {
        this.bloomPass.strength = 0.16;
        this.bloomPass.radius = 0.35;
        this.bloomPass.threshold = 0.90;
        this.scene.environmentIntensity = 0.78;
        this.renderer.toneMappingExposure = 1.08;
      }
    }

    if (this.heatHazePass) {
      this.heatHazePass.enabled = Boolean(this.currentStage.features.heatHaze);
    }
    if (this.pingeGradePass) {
      this.pingeGradePass.enabled = isPinge;
    }
    if (this.wulingGradePass) {
      this.wulingGradePass.enabled = isWuling;
    }
    if (this.suhuaGradePass) {
      this.suhuaGradePass.enabled = isSuhua;
    }
    if (this.zhonghengGradePass) {
      this.zhonghengGradePass.enabled = isZhongheng;
    }
    if (this.tai3GradePass) {
      this.tai3GradePass.enabled = isTai3;
    }

    // 第 6 關與第 5 關收斂陰影視錐並壓低模糊半徑，呈現清晰俐落斜影／硬邊陰影
    const shadowHalf = isBeiyi ? 38 : isPinge ? 44 : 48;
    this.sunLight.shadow.camera.left = -shadowHalf;
    this.sunLight.shadow.camera.right = shadowHalf;
    this.sunLight.shadow.camera.top = shadowHalf;
    this.sunLight.shadow.camera.bottom = -shadowHalf;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.radius = isBeiyi ? 1.15 : isPinge ? 1.25 : 2.0;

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
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _renderFrame() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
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
    this.road.update(rawDt, this.environment.windStrength);
    if (this.heatHazePass && this.heatHazePass.enabled) {
      this.heatHazePass.uniforms.uTime.value += rawDt;
    }
    if (this.pingeGradePass && this.pingeGradePass.enabled) {
      this.pingeGradePass.uniforms.uWindStrength.value = THREE.MathUtils.lerp(
        this.pingeGradePass.uniforms.uWindStrength.value,
        this.environment.windStrength,
        Math.min(1, rawDt * 4)
      );
    }

    const envEvents = this.environment.update(
      rawDt,
      this.truck,
      this.road,
      this.gameState === 'playing'
    );
    if (envEvents.thunder) this.audio.playThunder();
    if (envEvents.motoPass) this.audio.playMotoWhoosh();

    if (this.currentStage.id === 'beiyi') {
      // 正午高角度盛夏烈日（約 70° 仰角，略偏山壁側橫掃過柏油路與護欄，投射清晰硬邊陰影）
      this.sunLight.position.set(
        this.truck.position.x - 34,
        this.truck.position.y + 116,
        this.truck.position.z - 24
      );
    } else if (this.currentStage.id === 'pinge') {
      // 南台灣晴朗略傾斜陽光（約 36° 斜射角度，讓靠海側椰子樹幹與紐澤西護欄在柏油路面拉出修長俐落斜影！）
      this.sunLight.position.set(
        this.truck.position.x + 76,
        this.truck.position.y + 58,
        this.truck.position.z - 32
      );
    } else if (this.currentStage.id === 'tai3') {
      // 台三線黃昏黃金時刻：接近山稜線的低角度夕陽（約 18° 低仰角），在寬闊柏油路面拉出修長戲劇化斜影！
      this.sunLight.position.set(
        this.truck.position.x - 105,
        this.truck.position.y + 38,
        this.truck.position.z - 62
      );
    } else {
      this.sunLight.position.set(
        this.truck.position.x + 55,
        this.truck.position.y + 95,
        this.truck.position.z + 35
      );
    }
    this.sunLight.target.position.copy(this.truck.position);
    this.sunLight.target.updateMatrixWorld();

    const warnShake = this.gameState === 'playing' ? this.freight.warningLevel * 0.42 : 0;
    const totalShake = Math.max(warnShake, this.impactShake);
    this.truck.updateCamera(this.camera, rawDt, totalShake);

    // 第 6 關北宜：依攝影機朝向與正午太陽夾角，平滑計算極輕微鏡頭眩光位置與強度
    if (this.heatHazePass && this.heatHazePass.enabled) {
      this._tmpSunDir.set(-34, 116, -24).normalize();
      this.camera.getWorldDirection(this._tmpCamFwd);
      const sunDot = this._tmpCamFwd.dot(this._tmpSunDir);
      const flareAmt = THREE.MathUtils.smoothstep(sunDot, 0.04, 0.58);
      this._tmpSunProj
        .copy(this.camera.position)
        .addScaledVector(this._tmpSunDir, 420)
        .project(this.camera);
      this.heatHazePass.uniforms.uSunScreenPos.value.set(
        this._tmpSunProj.x * 0.5 + 0.5,
        this._tmpSunProj.y * 0.5 + 0.5
      );
      this.heatHazePass.uniforms.uSunFlareIntensity.value = flareAmt;
    }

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

    this._renderFrame();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__GAME__ = new MountainDeliveryGame();
});
