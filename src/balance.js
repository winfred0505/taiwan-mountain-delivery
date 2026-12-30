/**
 * balance.js
 * 集中管理所有遊戲平衡、車輛操控、甩尾穩貨與貨物物理參數：
 * - 3 種預設駕駛模式：「A 原版」、「B 快跑」、「C 穩貨」
 * - 3 種貨斗擋板設定：「標準低擋板」、「拆除尾門」、「全平板」
 */

export const DRIVING_PRESETS = {
  A: {
    id: 'A',
    name: 'A 原版',
    desc: '平衡街機手感，甩尾穩貨效果明顯',
    vehicle: {
      maxSpeedKmh: 108,
      accel: 16.8,
      brakeForce: 28.0,
      turnRate: 1.85,
      steerResponse: 7.5,
      highSpeedSteerFade: 0.42,
      bodyRollFactor: 0.085,
    },
    drift: {
      minSpeedKmh: 28,
      maxSlipAngleDeg: 28,
      turnBoost: 1.38,
      speedRetain: 0.968,
      stabilizeFactor: 0.22,
      stabilizeDampingBoost: 3.5,
      entrySnapAssist: 0.38,
    },
    freight: {
      lateralForceScale: 1.18,
      longitudinalForceScale: 0.95,
      safeLateralG: 3.4,
    },
  },
  B: {
    id: 'B',
    name: 'B 快跑',
    desc: '高轉速狂飆山道！車速快、側傾刺激、更考驗甩尾時機',
    vehicle: {
      maxSpeedKmh: 136,
      accel: 22.8,
      brakeForce: 34.0,
      turnRate: 2.18,
      steerResponse: 9.2,
      highSpeedSteerFade: 0.34,
      bodyRollFactor: 0.115,
    },
    drift: {
      minSpeedKmh: 34,
      maxSlipAngleDeg: 35,
      turnBoost: 1.48,
      speedRetain: 0.982,
      stabilizeFactor: 0.29,
      stabilizeDampingBoost: 3.0,
      entrySnapAssist: 0.30,
    },
    freight: {
      lateralForceScale: 1.30,
      longitudinalForceScale: 1.15,
      safeLateralG: 3.1,
    },
  },
  C: {
    id: 'C',
    name: 'C 穩貨',
    desc: '穩健保貨調校，甩尾幾乎鎖死紙箱，適合挑戰滿箱三星',
    vehicle: {
      maxSpeedKmh: 96,
      accel: 14.5,
      brakeForce: 26.0,
      turnRate: 1.68,
      steerResponse: 6.8,
      highSpeedSteerFade: 0.48,
      bodyRollFactor: 0.065,
    },
    drift: {
      minSpeedKmh: 24,
      maxSlipAngleDeg: 24,
      turnBoost: 1.32,
      speedRetain: 0.96,
      stabilizeFactor: 0.10,
      stabilizeDampingBoost: 4.8,
      entrySnapAssist: 0.62,
    },
    freight: {
      lateralForceScale: 0.88,
      longitudinalForceScale: 0.65,
      safeLateralG: 4.2,
    },
  },
};

export const BED_CONFIGS = {
  standard: {
    id: 'standard',
    name: '標準低擋板',
    desc: '左右與尾門完整保護底層，適合標準送貨',
    hasSideWalls: true,
    hasTailgate: true,
    scoreMultiplier: 1.0,
  },
  no_tailgate: {
    id: 'no_tailgate',
    name: '拆除尾門',
    desc: '拆掉後門！大腳油門或上坡時紙箱會往後滑落（積分 ×1.2）',
    hasSideWalls: true,
    hasTailgate: false,
    scoreMultiplier: 1.2,
  },
  flatbed: {
    id: 'flatbed',
    name: '全平板',
    desc: '三面擋板全拆！連底層都無阻擋，極限考驗甩尾穩貨（積分 ×1.5）',
    hasSideWalls: false,
    hasTailgate: false,
    scoreMultiplier: 1.5,
  },
};

export const DEFAULT_BALANCE = {
  activePreset: 'A',
  activeBedConfig: 'standard',

  // === 關卡與賽道 ===
  stage: {
    id: 1,
    name: '第 1 關：台三線載紙箱',
    subtitle: '台 3 線山道直送・穩住蔬果箱！',
    timeLimitSec: 152, // 2 分 32 秒
    roadWidth: 11.6,
    guardrailOffset: 5.75,
    minCargoToPass: 1,
  },

  // === 積分與扣分 ===
  scoring: {
    perBoxValue: 500,        // 每箱基礎分數（12 箱 = 6,000 分）
    dropPenalty: 500,        // 掉 1 箱即時扣分
    driftBonusPerSec: 140,   // 甩尾穩貨中每秒加分
    timeBonusPerSec: 25,     // 完賽剩餘每秒加分
  },

  // === 藍色小發財車操控 (drive) ===
  vehicle: {
    maxSpeedKmh: 108,
    reverseMaxKmh: 28,
    accel: 16.8,
    brakeForce: 28.0,
    coastDecel: 6.2,
    offThrottleDrag: 0.014,
    steerResponse: 7.5,
    steerReturn: 9.5,
    turnRate: 1.85,
    highSpeedSteerFade: 0.42,
    guardrailBounce: 0.42,
    bodyRollFactor: 0.085,
    bodyPitchFactor: 0.0042, // 加減速車身抬頭/點頭懸吊感
  },

  // === 甩尾與穩貨保護 (drift) ===
  drift: {
    minSpeedKmh: 28,
    maxSlipAngleDeg: 28,
    slipBuildRate: 5.8,
    slipRecoverRate: 6.8,
    turnBoost: 1.38,
    speedRetain: 0.968,
    stabilizeFactor: 0.22,
    stabilizeDampingBoost: 3.5,
    entrySnapAssist: 0.38,
  },

  // === 貨斗與蔬果紙箱物理 (load_bed & freight) ===
  freight: {
    cols: 2,
    rows: 2,
    layers: 3,
    boxWidth: 0.62,
    boxHeight: 0.44,
    boxDepth: 0.82,
    boxGap: 0.045,
    layerLeverage: [0.95, 1.48, 2.05],
    lateralForceScale: 1.18,
    longitudinalForceScale: 0.95,
    safeLateralG: 3.4,
    safeRearG: 8.5,          // 無尾門時超過此縱向加速度會向後滑
    tiltStiffness: 11.5,
    tiltDamping: 4.8,
    slideSpeedScale: 0.28,
    maxTiltBeforeTipRad: 0.56,
    warningThreshold: 0.55,  // 危險度超過此值觸發晃動預警（音效＋畫面微震）
    guardrailImpactShock: 5.5,
    worldGravity: 22.0,
  },

  // === 攝影機設定 ===
  camera: {
    fov: 62,
    followSmooth: 8.5,
    lookSmooth: 10.5,
  },
};

export const BALANCE = structuredClone(DEFAULT_BALANCE);

export function applyDrivingPreset(presetId) {
  const preset = DRIVING_PRESETS[presetId];
  if (!preset) return;
  BALANCE.activePreset = presetId;
  Object.assign(BALANCE.vehicle, preset.vehicle);
  Object.assign(BALANCE.drift, preset.drift);
  Object.assign(BALANCE.freight, preset.freight);
}

export function applyBedConfig(bedId) {
  if (!BED_CONFIGS[bedId]) return;
  BALANCE.activeBedConfig = bedId;
}

export function getActiveBedConfig() {
  return BED_CONFIGS[BALANCE.activeBedConfig] || BED_CONFIGS.standard;
}

export function resetBalance() {
  const fresh = structuredClone(DEFAULT_BALANCE);
  BALANCE.activePreset = fresh.activePreset;
  BALANCE.activeBedConfig = fresh.activeBedConfig;
  ['stage', 'scoring', 'vehicle', 'drift', 'freight', 'camera'].forEach((section) => {
    Object.assign(BALANCE[section], fresh[section]);
  });
}
