/**
 * i18n.js
 * 繁體中文（zh）與英文（en）即時切換字典，包含介面、關卡、路況預警與老闆嗆聲台詞。
 */

import { getSavedLang, setSavedLang } from './storage.js';

let currentLang = getSavedLang();

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'zh';
  setSavedLang(currentLang);
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'zh' ? 'en' : 'zh');
}

export const TEXT = {
  zh: {
    gameTitle: '台灣山道送貨',
    menuBadge: '台灣 6 大經典公路・全程式化 3D 街機送貨',
    startBtn: '踩油門出發！(Enter)',
    presetTitle: '駕駛模式（A / B / C）',
    bedTitle: '貨斗擋板設定',
    timeLeft: '剩餘時間',
    scoreLabel: '送貨積分',
    cargoRisk: '貨物危險度',
    normalDrive: '一般行駛',
    driftProtectOn: '甩尾穩貨保護 ON',
    warnCargo: '⚠ 貨物快掉了！',
    warnChicken: '⚠ 雞群受驚！',
    warnSoup: '⚠ 熱湯快潑出來！',
    dodgeLeft: '⬅ 靠左閃',
    dodgeRight: '靠右閃 ➡',
    hazardPrefix: '⚠ 前方障礙：',
    hazardSub: '距離 {dist} m・請及早變換車道',
    distToFinish: '距離終點 {dist} m',
    viewPrefix: '視角：',
    gearSuffix: '檔',
    btnMenu: '🗺 切換關卡 (M)',
    btnTune: '⚙ 模式／貨斗／微調',
    btnMuteOn: '🔊 音效開',
    btnMuteOff: '🔇 音效關',
    btnTouch: '📱 觸控介面',
    btnLang: '🌐 EN',
    btnRestart: '再跑一次本關 (R)',
    btnResultMenu: '回主選單選關 (M)',
    btnExportPng: '📸 匯出追焦成績單 PNG',
    exportedPng: '✅ 已下載追焦成績單！',
    victoryBadge: '{shield} 送貨任務完成',
    victoryTitle: '抵達 {name} 終點！',
    failBadge: '送貨失敗',
    failTimeout: '超過關卡限時！',
    failEmpty: '{cargo} 全數損失！',
    statScore: '總積分',
    statCargo: '送達貨物',
    statTime: '使用時間',
    statSpeed: '最高時速',
    noCollisionBadge: '🛡 無碰撞完美駕駛',
    hadCollisionBadge: '💥 本趟有擦撞紀錄',
    newRecordBadge: '🏆 刷新個人最佳紀錄！',
    bossLabel: '老闆來電嗆聲',
    bestRecordLine: '最佳 {time}・貨 {cargo}',
    unplayedLine: '尚未通關・等你挑戰',
    autoThrottleOn: 'AUTO 油門 ON',
    autoThrottleOff: 'AUTO 油門 OFF',
    touchLeft: '◀ 左轉',
    touchRight: '右轉 ▶',
    touchBrake: '🛑 煞車',
    touchDrift: '⚡ 甩尾穩貨',
    presets: {
      A: { name: 'A 原版', desc: '平衡街機手感，甩尾穩貨效果明顯' },
      B: { name: 'B 快跑', desc: '高轉速狂飆山道！車速快、側傾刺激、更考驗甩尾時機' },
      C: { name: 'C 穩貨', desc: '穩健保貨調校，甩尾幾乎鎖死紙箱，適合挑戰滿箱三星' },
    },
    beds: {
      standard: { name: '標準低擋板', desc: '左右與尾門完整保護底層，適合標準送貨' },
      no_tailgate: { name: '拆除尾門', desc: '拆掉後門！大腳油門或上坡時貨物會往後滑落（積分 ×1.2）' },
      flatbed: { name: '全平板', desc: '三面擋板全拆！連底層都無阻擋，極限考驗甩尾穩貨（積分 ×1.5）' },
    },
    stages: {
      tai3: { name: '第 1 關：台三線載紙箱', short: '台三線・載紙箱', cargo: '蔬果紙箱', env: '晴朗山道・高低起伏與連續髮夾彎' },
      zhongheng: { name: '第 2 關：雷雨中的中橫', short: '雷雨中橫・瓦斯桶', cargo: '雙層瓦斯桶', env: '暴雨＋濕滑反光路面＋閃電與延遲雷聲' },
      suhua: { name: '第 3 關：蘇花夜路', short: '蘇花夜路・滿車活雞', cargo: '滿車活雞', env: '漆黑夜色＋隨車擺動頭燈＋反光貓眼石導標' },
      wuling: { name: '第 4 關：濃霧中的武嶺', short: '濃霧武嶺・流動廁所', cargo: '流動廁所', env: '白牆濃霧縮短能見度＋高山連續陡坡' },
      pinge: { name: '第 5 關：落山風中的屏鵝公路', short: '屏鵝公路・辦桌紅椅', cargo: '辦桌紅椅桌', env: '週期性落山風＋風速旗預警＋歪斜椰子樹' },
      beiyi: { name: '第 6 關：烈日下的北宜公路', short: '烈日北宜・辦桌湯鍋', cargo: '滾燙湯鍋', env: '高頻連續彎坡＋烈日熱浪＋對向重機呼嘯' },
    },
  },
  en: {
    gameTitle: 'Taiwan Mountain Delivery',
    menuBadge: '6 Iconic Taiwan Highways・Procedural 3D Arcade Racer',
    startBtn: 'Hit the Gas! (Enter)',
    presetTitle: 'Driving Mode (A / B / C)',
    bedTitle: 'Truck Bed Setup',
    timeLeft: 'TIME LEFT',
    scoreLabel: 'SCORE',
    cargoRisk: 'CARGO RISK',
    normalDrive: 'NORMAL',
    driftProtectOn: 'DRIFT STABILIZE ON',
    warnCargo: '⚠ CARGO SLIPPING!',
    warnChicken: '⚠ CHICKENS PANICKING!',
    warnSoup: '⚠ SOUP SPILLING!',
    dodgeLeft: '⬅ KEEP LEFT',
    dodgeRight: 'KEEP RIGHT ➡',
    hazardPrefix: '⚠ HAZARD: ',
    hazardSub: '{dist} m ahead・Change lane!',
    distToFinish: '{dist} m to finish',
    viewPrefix: 'Cam: ',
    gearSuffix: 'G',
    btnMenu: '🗺 Stages (M)',
    btnTune: '⚙ Mode / Bed / Tune',
    btnMuteOn: '🔊 Audio ON',
    btnMuteOff: '🔇 Audio OFF',
    btnTouch: '📱 Touch UI',
    btnLang: '🌐 中文',
    btnRestart: 'Retry Stage (R)',
    btnResultMenu: 'Stage Select (M)',
    btnExportPng: '📸 Export Track Shot PNG',
    exportedPng: '✅ Scorecard PNG Saved!',
    victoryBadge: '{shield} DELIVERY COMPLETE',
    victoryTitle: 'Reached {name} Finish!',
    failBadge: 'DELIVERY FAILED',
    failTimeout: 'Out of Time!',
    failEmpty: 'All {cargo} Lost!',
    statScore: 'TOTAL SCORE',
    statCargo: 'CARGO DELIVERED',
    statTime: 'TIME USED',
    statSpeed: 'TOP SPEED',
    noCollisionBadge: '🛡 Clean Drive (No Collision)',
    hadCollisionBadge: '💥 Collision Recorded',
    newRecordBadge: '🏆 New Personal Best!',
    bossLabel: 'BOSS CALLING',
    bestRecordLine: 'Best {time}・Cargo {cargo}',
    unplayedLine: 'Not cleared yet',
    autoThrottleOn: 'AUTO GAS ON',
    autoThrottleOff: 'AUTO GAS OFF',
    touchLeft: '◀ LEFT',
    touchRight: 'RIGHT ▶',
    touchBrake: '🛑 BRAKE',
    touchDrift: '⚡ DRIFT HOLD',
    presets: {
      A: { name: 'A Original', desc: 'Balanced arcade handling with strong drift stabilization' },
      B: { name: 'B Speed', desc: 'High RPM touge rush! Faster top speed & sharper body roll' },
      C: { name: 'C Stable', desc: 'Cargo-first tuning; drifting locks cargo tightly' },
    },
    beds: {
      standard: { name: 'Standard Bed', desc: 'Full low side walls & tailgate protecting bottom layer' },
      no_tailgate: { name: 'No Tailgate', desc: 'Rear gate removed! Steep climbs slide cargo back (×1.2)' },
      flatbed: { name: 'Flatbed', desc: 'All walls removed! Pure drift mastery challenge (×1.5)' },
    },
    stages: {
      tai3: { name: 'Stage 1: Prov. Hwy 3 Produce', short: 'Hwy 3 Produce', cargo: 'Produce Boxes', env: 'Sunny mountain bends & consecutive hairpins' },
      zhongheng: { name: 'Stage 2: Stormy Central Cross', short: 'Stormy Gas Tanks', cargo: 'Gas Cylinders', env: 'Heavy rain, slick road, lightning & delayed thunder' },
      suhua: { name: 'Stage 3: Suhua Night Run', short: 'Suhua Live Chickens', cargo: 'Live Chickens', env: 'Pitch-black night, swaying headlights & cat-eye reflectors' },
      wuling: { name: 'Stage 4: Foggy Wuling Pass', short: 'Foggy Porta-Potties', cargo: 'Porta-Potties', env: 'Dense whiteout fog & steep alpine slopes' },
      pinge: { name: 'Stage 5: Windy Pinge Coast', short: 'Windy Banquet Set', cargo: 'Red Chairs & Table', env: 'Katabatic wind gusts, bent palms & rolling table' },
      beiyi: { name: 'Stage 6: Scorching Beiyi Hwy', short: 'Beiyi Hot Soup', cargo: 'Hot Soup Pots', env: 'Bumpy curves, heat haze, slosh physics & superbikes' },
    },
  },
};

export function t(key, params = {}) {
  const dict = TEXT[currentLang] || TEXT.zh;
  let str = dict[key] ?? TEXT.zh[key] ?? key;
  Object.keys(params).forEach((k) => {
    str = str.replaceAll(`{${k}}`, String(params[k]));
  });
  return str;
}

export function getStageText(stageId) {
  const dict = TEXT[currentLang] || TEXT.zh;
  return dict.stages[stageId] || TEXT.zh.stages[stageId];
}

export function getPresetText(presetId) {
  const dict = TEXT[currentLang] || TEXT.zh;
  return dict.presets[presetId] || TEXT.zh.presets.A;
}

export function getBedText(bedId) {
  const dict = TEXT[currentLang] || TEXT.zh;
  return dict.beds[bedId] || TEXT.zh.beds.standard;
}

/** 依貨物種類與送達率回傳超台味「老闆嗆聲台詞」（支援中／英） */
export function getBossQuote(cargoType, { victory, cargoRatio, noCollision }) {
  const zh = currentLang === 'zh';
  const perfect = victory && cargoRatio >= 0.96;
  const good = victory && cargoRatio >= 0.6;

  const bank = {
    cardboard: {
      perfect: zh
        ? '水啦！12 箱蔬果一箱都沒掉，比我年輕時跑台三線還穩，月底加雞腿！'
        : 'Awesome! All 12 produce boxes intact—smoother than my prime on Hwy 3!',
      good: zh
        ? '勉強過關啦，掉了幾箱高麗菜算小事，下次髮夾彎空白鍵早點按！'
        : 'Passable run! Lost a few cabbages—hit Drift earlier next hairpin!',
      bad: zh
        ? '阿明喔！蔬果滾滿整條台三線，你是要我改行在路邊擺地攤喔？'
        : 'Hey! Veggies rolled all over Hwy 3—am I supposed to open a roadside stall now?!',
    },
    gas_tank: {
      perfect: zh
        ? '中橫雷雨還一支瓦斯桶都沒摔，心臟有夠大顆，瓦斯行接班人就是你！'
        : 'Not a single gas tank dropped in that Central Cross storm—nerves of steel!',
      good: zh
        ? '雖然炸了一兩支嚇死山友，好險還有送到，下次濕滑路面放慢一點啦！'
        : 'A couple blew up and scared the hikers, but at least you made it!',
      bad: zh
        ? '你把瓦斯桶當國慶煙火在放喔？！整條中橫差點被你炸平，薪水扣光！'
        : 'Are you launching gas tanks like fireworks?! You nearly blew up the mountain!',
    },
    chickens: {
      perfect: zh
        ? '十隻放山土雞一隻都沒飛走！蘇花夜路開這麼穩，雞都睡到打呼了！'
        : 'All 10 chickens stayed calm through Suhua night! They even fell asleep!',
      good: zh
        ? '半路飛走幾隻去逛太平洋了，還好剩下的夠早市賣，別再亂急煞啦！'
        : 'A few flew off toward the Pacific, but enough left for the morning market!',
      bad: zh
        ? '雞全部展翅變老鷹飛光了啦！明天菜市場你是要我去賣空氣喔？'
        : 'Every chicken turned into an eagle and flew away! What do I sell tomorrow, air?!',
    },
    porta_potty: {
      perfect: zh
        ? '四間流動廁所穩如泰山！裡面的阿伯說下次上武嶺還要指定搭你的車！'
        : 'Rock-solid! Even the uncle inside says he wants to book your truck again!',
      good: zh
        ? '阿伯雖然一路罵到終點，好歹廁所大部分保住了，下次過坡慢一點！'
        : 'The uncle yelled the whole climb, but most units survived!',
      bad: zh
        ? '阿伯連人帶廁所滾下武嶺山谷了啦！客訴電話打爆了你自己去接！'
        : 'The uncle and the porta-potties rolled down Wuling! You answer the complaints!',
    },
    banquet_set: {
      perfect: zh
        ? '落山風這麼狂還一疊紅椅都沒飛，辦桌總舖師給你十個讚！'
        : 'Not even katabatic gales could topple your banquet stack—master caterer approved!',
      good: zh
        ? '吹飛幾張紅椅小意思，大紅圓桌有保住就能開桌，記得抓準陣風空檔！'
        : 'Lost a few red chairs, but the big table survived—time those wind lulls!',
      bad: zh
        ? '大紅圓桌一路順風滾去墾丁大街了啦！今晚流水席賓客要坐柏油路喔？'
        : 'The giant red table rolled all the way to Kenting! Guests sitting on asphalt tonight?!',
    },
    soup_pots: {
      perfect: zh
        ? '北宜九彎十八拐佛跳牆幾乎一滴沒灑，根本是台灣發財車拓海附身！'
        : 'Barely spilled a drop of Buddha Jumps Over the Wall on Beiyi—true touge legend!',
      good: zh
        ? '潑了一點熱湯冒白煙，還好料都在鍋裡，下次急加減速收斂一點啦！'
        : 'A bit of steamy splash, but the good stuff is still in the pot!',
      bad: zh
        ? '滾燙佛跳牆潑到只剩鍋底焦巴啦！這四鍋辦桌熱湯算你薪水直接扣！'
        : 'You splashed all the hot soup dry! Taking four banquet pots out of your paycheck!',
    },
  };

  const entry = bank[cargoType] || bank.cardboard;
  let quote = perfect ? entry.perfect : good ? entry.good : entry.bad;
  if (perfect && noCollision) {
    quote += zh ? '（而且零碰撞，超猛！）' : ' (And ZERO collisions!)';
  }
  return quote;
}
