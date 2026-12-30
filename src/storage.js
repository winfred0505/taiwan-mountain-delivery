/**
 * storage.js
 * 本地存檔系統（localStorage）：
 * - 記錄每一關的最佳時間、最高剩餘貨物、最高積分、最高星等與是否「無碰撞通關」
 * - 記錄使用者偏好語言（zh / en）與觸控模式開關
 */

const STORAGE_KEY = 'taiwan_mountain_delivery_save_v1';

const DEFAULT_SAVE = {
  lang: 'zh',
  stages: {}, // { [stageId]: { bestTimeSec, bestCargo, bestScore, bestStars, noCollision, clears } }
};

function loadRaw() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      lang: parsed.lang === 'en' ? 'en' : 'zh',
      stages: parsed.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

function writeRaw(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 忽略隱私模式或配額錯誤
  }
}

let cache = loadRaw();

export function getSavedLang() {
  return cache.lang || 'zh';
}

export function setSavedLang(lang) {
  cache.lang = lang === 'en' ? 'en' : 'zh';
  writeRaw(cache);
}

export function getStageRecord(stageId) {
  return cache.stages[stageId] || null;
}

export function getAllStageRecords() {
  return cache.stages;
}

/**
 * 過關時更新本地最佳存檔，並回傳哪些項目刷新紀錄
 */
export function recordStageClear(stageId, { timeSec, cargoRemaining, score, stars, noCollision }) {
  const prev = cache.stages[stageId] || null;
  const isNewBestTime = !prev || timeSec < prev.bestTimeSec;
  const isNewBestScore = !prev || score > prev.bestScore;

  const updated = {
    bestTimeSec: prev ? Math.min(prev.bestTimeSec, timeSec) : timeSec,
    bestCargo: prev ? Math.max(prev.bestCargo, cargoRemaining) : cargoRemaining,
    bestScore: prev ? Math.max(prev.bestScore, Math.round(score)) : Math.round(score),
    bestStars: prev ? Math.max(prev.bestStars, stars) : stars,
    noCollision: Boolean((prev && prev.noCollision) || noCollision),
    clears: (prev ? prev.clears : 0) + 1,
  };

  cache.stages[stageId] = updated;
  writeRaw(cache);

  return {
    record: updated,
    isNewBestTime,
    isNewBestScore,
  };
}
