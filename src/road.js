/**
 * road.js
 * 支援 6 大台灣公路關卡的程式化山道生成器：
 * - 依關卡風格生成不同彎道與高低起伏（台三線、中橫峭壁、蘇花海岸夜路、武嶺高山陡坡、屏鵝海線、北宜高頻連續彎坡）
 * - 濕滑反光路面（中橫）、發光貓眼石導標（蘇花）、被吹歪的椰子樹與芒草（屏鵝）、專屬終點拱門
 * - 嚴格防穿模設計（路面正面朝上、地形自路面外緣銜接、樹木距離路面安全檢查）
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALANCE } from './balance.js';
import { STAGES } from './stages.js';
import { ASSETS } from './assets.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** 依關卡風格生成 3D 樣條控制點 */
function createControlPointsForStage(stage) {
  const base = [
    [0, 0, 0],
    [0, 0.2, -70],
    [4, 2.5, -145],
    [32, 6.2, -215],
    [78, 9.8, -260],
    [135, 13.0, -285],
    [182, 15.2, -330],
    [176, 17.5, -395],
    [130, 19.2, -445],
    [118, 21.0, -515],
    [155, 22.8, -568],
    [218, 24.0, -562],
    [262, 22.0, -515],
    [312, 18.5, -490],
    [372, 15.0, -522],
    [395, 12.2, -590],
    [365, 10.5, -662],
    [308, 9.2, -692],
    [266, 8.2, -746],
    [296, 6.5, -812],
    [358, 4.8, -856],
    [408, 3.0, -918],
    [418, 1.5, -995],
    [418, 1.0, -1085],
    [418, 1.0, -1140],
  ];

  const style = stage.roadStyle || 'standard';
  return base.map(([x, y, z], i) => {
    if (i <= 1 || i >= base.length - 2) {
      return new THREE.Vector3(x, y, z);
    }
    if (style === 'alpine') {
      // 武嶺：連續大陡坡與高山起伏
      const extraY = Math.sin(i * 0.72) * 5.2 + i * 1.05;
      return new THREE.Vector3(x * 0.96, y + extraY, z);
    }
    if (style === 'beiyi_bumps') {
      // 北宜公路：高頻率起伏的連續彎坡（考驗湯鍋 Slosh！）
      const bumpY = Math.sin(i * 1.45) * 4.4 + Math.cos(i * 0.9) * 2.5;
      const wiggleX = Math.sin(i * 1.1) * 16;
      return new THREE.Vector3(x + wiggleX, y * 0.8 + bumpY, z);
    }
    if (style === 'coastal_wind') {
      // 屏鵝公路：較開闊海線大彎、受風直道長
      return new THREE.Vector3(x * 0.72, y * 0.32, z * 1.04);
    }
    if (style === 'cliff') {
      // 中橫：陡峭山壁髮夾彎
      return new THREE.Vector3(x * 1.06, y * 1.18, z);
    }
    if (style === 'coastal') {
      // 蘇花夜路：懸崖蜿蜒起伏
      return new THREE.Vector3(x * 1.02, y * 0.85 + Math.sin(i * 0.8) * 2.2, z);
    }
    return new THREE.Vector3(x, y, z);
  });
}

/**
 * 程式化建立真實 PBR 柏油路面三件組貼圖（Color / Bump / Roughness，零外部圖檔）：
 * - 多尺度粗礫骨材石子顆粒（周邊柏油維持粗礫霧面，絕無塑膠感）
 * - 深淺不一的瀝青修補塊（Patchwork）與焦油接縫
 * - 零星細微裂縫與網狀分支裂紋
 * - 車輪常壓雙輪跡帶局部低粗糙度平滑微反光
 * - 日曬褪色＋車輪磨損斑駁邊緣的中央雙黃線與路肩白線
 */
function createAsphaltPBRMaps(tintHex = '#363b42', wet = false, isBeiyi = false) {
  const S = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = S;
  colCanvas.height = S;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = S;
  roughCanvas.height = S;
  const rctx = roughCanvas.getContext('2d');

  // 1. 基底：粗礫霧面柏油（Roughness 基底保持高霧面 0.90+，濕路則偏低）
  ctx.fillStyle = isBeiyi ? '#35393f' : tintHex;
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = wet ? '#585858' : '#eaeaea';
  rctx.fillRect(0, 0, S, S);

  // 2. 深淺不一的柏油修補塊（Patchwork，特別強化第 6 關北宜公路長途重修質感）
  const patches = isBeiyi
    ? [
        { x: 58, y: 24, w: 122, h: 92, col: '#252930', rough: '#bcbcbc' },
        { x: 298, y: 86, w: 150, h: 108, col: '#434851', rough: '#f0f0f0' },
        { x: 112, y: 230, w: 118, h: 132, col: '#292e36', rough: '#c4c4c4' },
        { x: 318, y: 290, w: 132, h: 98, col: '#22262c', rough: '#b0b0b0' },
        { x: 74, y: 398, w: 146, h: 86, col: '#40454e', rough: '#efefef' },
        { x: 268, y: 416, w: 112, h: 72, col: '#2a2e35', rough: '#c8c8c8' },
      ]
    : [
        { x: 80, y: 90, w: 120, h: 85, col: '#2c3138', rough: '#d2d2d2' },
        { x: 310, y: 280, w: 135, h: 95, col: '#3e444c', rough: '#e6e6e6' },
      ];

  patches.forEach((pt) => {
    ctx.fillStyle = pt.col;
    ctx.fillRect(pt.x, pt.y, pt.w, pt.h);
    rctx.fillStyle = wet ? '#4a4a4a' : pt.rough;
    rctx.fillRect(pt.x, pt.y, pt.w, pt.h);

    // 瀝青修補塊邊緣深黑焦油封縫線（tar seam）＋ 微凸接縫 Bump
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(pt.x, pt.y, pt.w, pt.h);
    bctx.strokeStyle = '#484848';
    bctx.lineWidth = 3;
    bctx.strokeRect(pt.x, pt.y, pt.w, pt.h);
  });

  // 3. 多尺度粗礫骨材石子顆粒（大中小 3 種粒徑寫入 Color / Bump / Roughness）
  const grainCount = isBeiyi ? 15000 : 9500;
  for (let i = 0; i < grainCount; i++) {
    const rx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
    const ry = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1);
    const px = rx * S;
    const py = ry * S;
    const sz = i % 9 === 0 ? 3.5 : i % 3 === 0 ? 2.2 : 1.4;
    const light = i % 2 === 0;

    if (light) {
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(218, 212, 200, 0.13)' // 微褐亮色碎石骨材
          : wet
          ? 'rgba(210, 225, 245, 0.09)'
          : 'rgba(255, 255, 255, 0.085)';
      bctx.fillStyle = i % 9 === 0 ? '#c8c8c8' : '#a8a8a8';
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      bctx.fillStyle = '#4c4c4c';
    }
    ctx.fillRect(px, py, sz, sz);
    bctx.fillRect(px, py, sz, sz);
  }

  // 4. 車輪常壓的兩條輪跡帶：柔和漸層平滑微反光（Roughness 局部明顯較低！）
  [108, 198, 314, 404].forEach((cx) => {
    const cg = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    cg.addColorStop(0, 'rgba(0,0,0,0)');
    cg.addColorStop(0.5, 'rgba(10,12,16,0.16)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 28, 0, 56, S);

    // 輪跡中心明顯降低 Roughness（平滑反光），外緣過渡回粗礫霧面
    const rg = rctx.createLinearGradient(cx - 30, 0, cx + 30, 0);
    rg.addColorStop(0, 'rgba(234,234,234,0)');
    rg.addColorStop(0.5, wet ? 'rgba(26,26,26,0.92)' : isBeiyi ? 'rgba(98,98,98,0.90)' : 'rgba(130,130,130,0.85)');
    rg.addColorStop(1, 'rgba(234,234,234,0)');
    rctx.fillStyle = rg;
    rctx.fillRect(cx - 30, 0, 60, S);
  });

  // 5. 濕滑路面水窪（中橫專屬）
  if (wet) {
    for (let p = 0; p < 6; p++) {
      const px = 85 + ((p * 73) % 340);
      const py = 50 + p * 82;
      const g = rctx.createRadialGradient(px, py, 8, px, py, 58);
      g.addColorStop(0, '#121212');
      g.addColorStop(1, 'rgba(90,90,90,0)');
      rctx.fillStyle = g;
      rctx.beginPath();
      rctx.arc(px, py, 58, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  // 6. 零星細微裂縫與分岔龜裂（鋸齒狀細縫＋深凹 Bump）
  const drawCrack = (startX, startY, steps, dirX, dirY, width) => {
    let x = startX;
    let y = startY;
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.78)';
    ctx.lineWidth = width;
    bctx.strokeStyle = '#141414';
    bctx.lineWidth = width + 1.4;
    rctx.strokeStyle = '#f5f5f5';
    rctx.lineWidth = width + 1.0;

    ctx.beginPath();
    bctx.beginPath();
    rctx.beginPath();
    ctx.moveTo(x, y);
    bctx.moveTo(x, y);
    rctx.moveTo(x, y);
    for (let s = 1; s <= steps; s++) {
      const jitter = Math.sin(s * 7.3 + startX) * 10;
      x += dirX * 15 + jitter;
      y += dirY * 15;
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
      rctx.lineTo(x, y);
    }
    ctx.stroke();
    bctx.stroke();
    rctx.stroke();
  };

  drawCrack(68, 40, 10, 0.45, 0.9, 2.0);
  drawCrack(118, 120, 6, 0.85, 0.4, 1.3);
  drawCrack(390, 210, 11, -0.55, 0.85, 2.1);
  drawCrack(335, 310, 6, -0.8, 0.35, 1.2);
  drawCrack(165, 340, 8, 0.3, 0.95, 1.8);
  drawCrack(440, 60, 7, -0.4, 0.88, 1.6);
  if (isBeiyi) {
    drawCrack(220, 160, 5, -0.7, 0.6, 1.1);
    drawCrack(286, 380, 6, 0.65, 0.75, 1.2);
    drawCrack(92, 430, 5, 0.5, 0.8, 1.1);
  }

  // 7. 左右路肩（帶灰塵感與邊緣髒污）
  ctx.fillStyle = wet ? '#2c3543' : '#4a5058';
  ctx.fillRect(0, 0, 34, S);
  ctx.fillRect(S - 34, 0, 34, S);
  // 路肩外緣沙土髒污漸層
  const dirtL = ctx.createLinearGradient(0, 0, 32, 0);
  dirtL.addColorStop(0, 'rgba(92, 82, 66, 0.55)');
  dirtL.addColorStop(1, 'rgba(92, 82, 66, 0)');
  ctx.fillStyle = dirtL;
  ctx.fillRect(0, 0, 32, S);
  const dirtR = ctx.createLinearGradient(S, 0, S - 32, 0);
  dirtR.addColorStop(0, 'rgba(92, 82, 66, 0.55)');
  dirtR.addColorStop(1, 'rgba(92, 82, 66, 0)');
  ctx.fillStyle = dirtR;
  ctx.fillRect(S - 32, 0, 32, S);

  // 8. 被車輪磨損、日曬褪色的斑駁中央雙黃線與路肩白線
  const drawWeatheredLine = (x, w, baseCol, fadedCol) => {
    for (let y = 0; y < S; y += 4) {
      const wear = Math.abs(Math.sin(y * 0.13 + x * 0.7) * Math.cos(y * 0.047));
      // 日曬深淺褪色變化
      ctx.fillStyle = wear > 0.45 ? fadedCol : baseCol;
      ctx.fillRect(x, y, w, 4);

      // 斑駁邊緣與車輪磨損剝落缺口
      if (isBeiyi || wear > 0.52) {
        ctx.fillStyle = 'rgba(48, 52, 58, 0.68)';
        const chipW = 1.5 + wear * 3.8;
        if (Math.sin(y * 1.7 + x) > 0.15) ctx.fillRect(x, y, chipW, 3);
        if (Math.cos(y * 2.1 + x) > 0.15) ctx.fillRect(x + w - chipW, y, chipW, 3);
        if (wear > 0.72) {
          // 中段局部被壓磨透出底層柏油
          ctx.fillRect(x + 1, y, w - 2, 3);
        }
      }
    }
  };

  drawWeatheredLine(36, 12, '#dfe5ec', '#bcc4ce');
  drawWeatheredLine(S - 48, 12, '#dfe5ec', '#bcc4ce');
  drawWeatheredLine(256 - 11, 7, '#dfab1e', '#b98b1a');
  drawWeatheredLine(256 + 4, 7, '#dfab1e', '#b98b1a');

  const makeTex = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: makeTex(colCanvas, true),
    bumpMap: makeTex(bumpCanvas, false),
    roughnessMap: makeTex(roughCanvas, false),
  };
}

/**
 * 程式化建立風化水泥 PBR 貼圖（供水泥護欄基座與路基護坡）：
 * 底部深褐風化水漬、垂直雨痕、微弱橫向刮擦痕與邊角髒污
 */
function createWeatheredConcretePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S;
  col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S;
  bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#8b9196';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // 水泥砂漿顆粒與氣孔
  for (let i = 0; i < 3200; i++) {
    const x = Math.abs((Math.sin(i * 19.3) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 47.1) * 43758.5) % 1) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#606060';
    bctx.fillRect(x, y, 2, 2);
  }

  // 底部風化水漬與青苔髒污漸層（y 越靠近底部越暗黃褐）
  const stain = ctx.createLinearGradient(0, S, 0, S * 0.35);
  stain.addColorStop(0.0, 'rgba(48, 44, 34, 0.72)');
  stain.addColorStop(0.45, 'rgba(66, 64, 50, 0.36)');
  stain.addColorStop(1.0, 'rgba(66, 64, 50, 0.0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 0, S, S);

  // 垂直雨水流漬痕跡
  for (let x = 14; x < S; x += 26) {
    const h = 75 + Math.abs(Math.sin(x) * 110);
    const g = ctx.createLinearGradient(x, 0, x, h);
    g.addColorStop(0, 'rgba(42, 40, 34, 0.38)');
    g.addColorStop(1, 'rgba(42, 40, 34, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 5 + (x % 4), h);
  }

  // 微弱橫向車輛刮擦痕（淺白＋暗黑擦痕）
  for (let s = 0; s < 5; s++) {
    const sy = 55 + s * 28;
    const sx = (s * 43) % 120;
    const len = 55 + (s % 3) * 35;
    ctx.strokeStyle = s % 2 === 0 ? 'rgba(230, 234, 238, 0.42)' : 'rgba(28, 30, 34, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy + 4);
    ctx.stroke();

    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 2.5;
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.lineTo(sx + len, sy + 4);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bumpMap };
}

/**
 * 程式化建立金屬波浪護欄微鏽與刮擦 PBR 貼圖
 */
function createWeatheredGuardrailPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S;
  col.height = S;
  const ctx = col.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S;
  rough.height = S;
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#cfd7df';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#5e5e5e'; // 鍍鋅金屬適度反光
  rctx.fillRect(0, 0, S, S);

  // 波浪壓紋明暗條紋
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, S * 0.38, S, S * 0.24);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, S * 0.14, S, S * 0.12);

  // 橫向刮擦痕（露出亮金屬）
  for (let i = 0; i < 6; i++) {
    const y = 32 + i * 36;
    ctx.strokeStyle = 'rgba(245, 248, 252, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo((i * 41) % 100, y);
    ctx.lineTo(((i * 41) % 100) + 90, y + 3);
    ctx.stroke();
    rctx.strokeStyle = '#242424';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.moveTo((i * 41) % 100, y);
    rctx.lineTo(((i * 41) % 100) + 90, y + 3);
    rctx.stroke();
  }

  // 邊緣氧化與微鏽斑點（拉高 Roughness 成霧面鏽斑）
  for (let i = 0; i < 16; i++) {
    const x = ((i * 53) % S);
    const y = i % 2 === 0 ? (i * 7) % 34 : S - 12 - ((i * 9) % 30);
    const rad = 6 + (i % 4) * 4;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, 'rgba(138, 72, 34, 0.62)');
    g.addColorStop(1, 'rgba(138, 72, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    rctx.fillStyle = '#e0e0e0';
    rctx.beginPath();
    rctx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, roughnessMap };
}

/**
 * 程式化建立凸面鏡橘色高反光烤漆＋邊緣微鏽 PBR 貼圖
 */
function createWeatheredOrangePaintPBRMaps() {
  const S = 128;
  const col = document.createElement('canvas');
  col.width = S;
  col.height = S;
  const ctx = col.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S;
  rough.height = S;
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#323232'; // 橘色烤漆高反光！
  rctx.fillRect(0, 0, S, S);

  // 邊緣氧化暗色與微鏽斑點
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(2, 2, S - 4, S - 4);
  rctx.strokeStyle = '#d8d8d8';
  rctx.lineWidth = 10;
  rctx.strokeRect(2, 2, S - 4, S - 4);

  for (let i = 0; i < 14; i++) {
    const x = i % 2 === 0 ? (i * 19) % 18 : S - ((i * 17) % 18);
    const y = (i * 29) % S;
    ctx.fillStyle = 'rgba(124, 45, 18, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y, 4 + (i % 3) * 2, 0, Math.PI * 2);
    ctx.fill();
    rctx.fillStyle = '#e5e5e5';
    rctx.beginPath();
    rctx.arc(x, y, 4 + (i % 3) * 2, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rough);
  return { map, roughnessMap };
}

/** 程式化產生山壁草岩微肌理細節貼圖 */
function createHillsideDetailTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 2400; i++) {
    const x = Math.abs((Math.sin(i * 31.7) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 63.1) * 43758.5) % 1) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,28,18,0.12)';
    ctx.fillRect(x, y, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生柔和體積光漸層貼圖（上亮下散、無硬切線） */
function createVolumetricBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(255, 245, 200, 0.92)');
  g.addColorStop(0.22, 'rgba(255, 236, 175, 0.48)');
  g.addColorStop(0.62, 'rgba(255, 224, 150, 0.14)');
  g.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生路燈柔和光暈 Sprite 貼圖（往旁微微暈開） */
function createGlowHaloTexture(innerRgba = 'rgba(255, 238, 170, 0.95)', outerRgba = 'rgba(251, 146, 60, 0.0)') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.35, 'rgba(253, 210, 110, 0.45)');
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(title, subtitle, bgColor = '#0b5394', accentColor = '#f4b41a') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillRect(0, 238, 1024, 18);

  const sq = 22;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111827';
      ctx.fillRect(14 + c * sq, 18 + r * sq, sq, sq);
      ctx.fillRect(1024 - 14 - (c + 1) * sq, 18 + r * sq, sq, sq);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 80px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
  ctx.fillText(title, 512, 108);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 38px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
  ctx.fillText(subtitle, 512, 186);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生北宜公路「黑黃斜紋彎道反光導標牌」PBR 貼圖（中央反光烤漆＋邊緣微鏽氧化） */
function createHazardStripePBRMaps() {
  const W = 128;
  const H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = W;
  rough.height = H;
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, W, H);
  // 中央烤漆／反光膜具高反光（低粗糙度）
  rctx.fillStyle = '#383838';
  rctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#111827';
  for (let y = -128; y < 256; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + 64);
    ctx.lineTo(W, y + 86);
    ctx.lineTo(0, y + 22);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // 金屬邊緣氧化暗斑與微鏽點（拉高邊緣粗糙度）
  for (let i = 0; i < 24; i++) {
    const onEdgeX = i % 2 === 0;
    const x = onEdgeX ? (i % 4 === 0 ? 4 + (i % 9) : W - 4 - (i % 9)) : (i * 17) % W;
    const y = onEdgeX ? (i * 23) % H : (i % 4 === 1 ? 4 + (i % 10) : H - 4 - (i % 10));
    const r = 4 + (i % 4) * 2.2;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(133, 62, 24, 0.78)');
    g.addColorStop(1, 'rgba(133, 62, 24, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    rctx.fillStyle = '#e5e5e5';
    rctx.beginPath();
    rctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rough);
  return { map, roughnessMap };
}

function createChevronTexture(direction) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  if (direction > 0) {
    ctx.moveTo(30, 16);
    ctx.lineTo(74, 16);
    ctx.lineTo(108, 64);
    ctx.lineTo(74, 112);
    ctx.lineTo(30, 112);
    ctx.lineTo(64, 64);
  } else {
    ctx.moveTo(98, 16);
    ctx.lineTo(54, 16);
    ctx.lineTo(20, 64);
    ctx.lineTo(54, 112);
    ctx.lineTo(98, 112);
    ctx.lineTo(64, 64);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生屏鵝公路「日曬乾燥偏灰白柏油＋路肩吹積淡黃細沙帶」PBR 三件組（零外部圖檔） */
function createPingeAsphaltPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 1. 基底：強日曬乾燥偏灰白柏油（絕非深黑塑膠感），全面維持高霧面粗糙度
  ctx.fillStyle = '#6c747e';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#ededed'; // 0.93 高霧面
  rctx.fillRect(0, 0, S, S);

  // 2. 日曬褪色深淺不一的乾燥區塊
  const patches = [
    { x: 96, y: 40, w: 120, h: 110, c: 'rgba(130, 138, 148, 0.35)' },
    { x: 270, y: 180, w: 135, h: 125, c: 'rgba(84, 92, 102, 0.32)' },
    { x: 110, y: 310, w: 140, h: 115, c: 'rgba(124, 132, 140, 0.32)' },
    { x: 285, y: 390, w: 110, h: 95, c: 'rgba(92, 98, 108, 0.30)' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }

  // 3. 16,000 顆粗礫石骨材顆粒（強化乾燥粗糙石粒感）
  for (let i = 0; i < 16000; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
    const y = Math.abs((Math.sin(i * 78.233) * 29341.1234) % 1) * S;
    const r = i % 9 === 0 ? 2.1 : 1.25;
    const v = 78 + (i % 68);
    const warm = i % 5 === 0 ? 9 : 0;
    ctx.fillStyle = `rgb(${v + warm}, ${v + Math.floor(warm * 0.7)}, ${v - 2})`;
    ctx.fillRect(x, y, r, r);

    const bv = 102 + (i % 56);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r);
  }

  // 4. 乾燥細裂縫（細碎分岔紋）
  ctx.strokeStyle = 'rgba(38, 43, 50, 0.68)';
  bctx.strokeStyle = '#2a2a2a';
  for (let c = 0; c < 11; c++) {
    let cx = 74 + ((c * 131) % (S - 148));
    let cy = (c * 61) % S;
    ctx.lineWidth = 1.0 + (c % 2) * 0.45;
    bctx.lineWidth = ctx.lineWidth + 0.6;
    ctx.beginPath(); bctx.beginPath();
    ctx.moveTo(cx, cy); bctx.moveTo(cx, cy);
    for (let k = 0; k < 6; k++) {
      cx += Math.sin(c * 4.3 + k * 2.1) * 16;
      cy += 11 + (k % 3) * 5;
      ctx.lineTo(cx, cy); bctx.lineTo(cx, cy);
    }
    ctx.stroke(); bctx.stroke();
  }

  // 5. 略微斑駁褪色的中央雙黃線與路肩白線
  const drawWeatheredLine = (xPos, w, baseCol) => {
    ctx.fillStyle = baseCol;
    ctx.fillRect(xPos, 0, w, S);
    for (let k = 0; k < 180; k++) {
      const gx = xPos - 1 + ((k * 13) % (w + 2));
      const gy = (k * 23 + xPos * 5) % S;
      ctx.fillStyle = k % 3 === 0 ? 'rgba(108, 116, 126, 0.65)' : 'rgba(138, 144, 152, 0.42)';
      ctx.fillRect(gx, gy, 2.5 + (k % 3), 2 + (k % 4));
    }
  };
  drawWeatheredLine(S * 0.5 - 12, 7, '#d8b74b');
  drawWeatheredLine(S * 0.5 + 5, 7, '#d8b74b');
  drawWeatheredLine(30, 10, '#dde3e8');
  drawWeatheredLine(S - 40, 10, '#dde3e8');

  // 6. 靠山側 (左) 與靠海側 (右) 路肩邊緣：強風吹積的淡黃色細沙帶（自然羽化＋斜向風吹沙紋）
  const leftSand = ctx.createLinearGradient(0, 0, 96, 0);
  leftSand.addColorStop(0.0, 'rgba(226, 210, 166, 0.96)');
  leftSand.addColorStop(0.42, 'rgba(218, 200, 154, 0.62)');
  leftSand.addColorStop(0.78, 'rgba(210, 192, 146, 0.18)');
  leftSand.addColorStop(1.0, 'rgba(210, 192, 146, 0.0)');
  ctx.fillStyle = leftSand;
  ctx.fillRect(0, 0, 96, S);

  const rightSand = ctx.createLinearGradient(S, 0, S - 104, 0);
  rightSand.addColorStop(0.0, 'rgba(230, 214, 170, 0.96)');
  rightSand.addColorStop(0.45, 'rgba(222, 204, 158, 0.66)');
  rightSand.addColorStop(0.80, 'rgba(212, 194, 148, 0.20)');
  rightSand.addColorStop(1.0, 'rgba(212, 194, 148, 0.0)');
  ctx.fillStyle = rightSand;
  ctx.fillRect(S - 104, 0, 104, S);

  // 斜向風吹細沙舌（由靠山側吹往靠海側）
  for (let i = 0; i < 42; i++) {
    const sy = (i * 19) % S;
    const isLeft = i % 2 === 0;
    const sx = isLeft ? 6 + (i % 18) : S - 82 - (i % 24);
    const len = 36 + (i % 4) * 14;
    ctx.strokeStyle = 'rgba(232, 218, 178, 0.34)';
    ctx.lineWidth = 3 + (i % 3) * 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy + 12);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(175, 175, 175, 0.35)';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.lineTo(sx + len, sy + 12);
    bctx.stroke();
  }
  // 細沙帶粗糙度最高（完全乾燥粉沙霧面）
  rctx.fillStyle = '#fafafa';
  rctx.fillRect(0, 0, 74, S);
  rctx.fillRect(S - 80, 0, 80, S);

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生屏鵝公路「粗糙多孔風化石質水泥」PBR 貼圖（用於混凝土護欄與消波塊） */
function createPorousCoastalConcretePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#b9bfc4';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, S, S);

  // 海鹽白化與潮濕苔灰斑塊
  for (let i = 0; i < 45; i++) {
    const x = (i * 47) % S;
    const y = (i * 67) % S;
    const r = 12 + (i % 5) * 8;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(235, 240, 244, 0.45)');
      g.addColorStop(1, 'rgba(235, 240, 244, 0)');
    } else {
      g.addColorStop(0, 'rgba(112, 120, 114, 0.34)');
      g.addColorStop(1, 'rgba(112, 120, 114, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // 底部海潮暗漬
  const tide = ctx.createLinearGradient(0, S, 0, S * 0.52);
  tide.addColorStop(0.0, 'rgba(72, 82, 74, 0.52)');
  tide.addColorStop(1.0, 'rgba(72, 82, 74, 0.0)');
  ctx.fillStyle = tide;
  ctx.fillRect(0, S * 0.52, S, S * 0.48);

  // 密集風化氣孔與石質坑洞（同時寫入 Color 與 Bump 呈現多孔石質）
  for (let i = 0; i < 2400; i++) {
    const x = Math.abs((Math.sin(i * 19.3) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 41.7) * 28411.3) % 1) * S;
    const isPore = i % 5 === 0;
    const rad = isPore ? 1.4 + (i % 3) * 0.7 : 1.0;
    ctx.fillStyle = isPore ? 'rgba(66, 70, 74, 0.65)' : 'rgba(225, 228, 232, 0.35)';
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();

    bctx.fillStyle = isPore ? '#242424' : '#b8b8b8';
    bctx.beginPath(); bctx.arc(x, y, rad, 0, Math.PI * 2); bctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** 程式化產生屏鵝公路「海風鹽蝕白斑＋橘褐色鐵鏽金屬」PBR 貼圖（未生鏽區保留局部銳利反光） */
function createSeaSaltRustMetalPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 未生鏽鍍鋅金屬基底（保留局部銳利金屬反光）
  ctx.fillStyle = '#a4b0bc';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#3a3a3a';
  rctx.fillRect(0, 0, S, S);

  // 接縫線（易積鹽水生鏽處）
  for (const sy of [64, 148, 214]) {
    ctx.fillStyle = 'rgba(72, 42, 24, 0.72)';
    ctx.fillRect(0, sy, S, 4);
    rctx.fillStyle = '#ededed';
    rctx.fillRect(0, sy - 4, S, 12);
  }

  // 海風鹽蝕白斑（粉白結晶、高霧面）
  for (let i = 0; i < 38; i++) {
    const x = (i * 53) % S;
    const y = (i * 37) % S;
    const r = 8 + (i % 5) * 4.5;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(241, 246, 250, 0.78)');
    g.addColorStop(1, 'rgba(241, 246, 250, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

    rctx.fillStyle = '#e8e8e8';
    rctx.beginPath(); rctx.arc(x, y, r * 0.85, 0, Math.PI * 2); rctx.fill();
  }

  // 橘褐色鐵鏽斑塊與垂流鏽痕（高霧面）
  for (let i = 0; i < 42; i++) {
    const x = (i * 41 + 17) % S;
    const y = (i * 61 + 11) % S;
    const rx = 5 + (i % 4) * 3.5;
    const ry = 8 + (i % 5) * 6;
    const g = ctx.createRadialGradient(x, y, 1, x, y, ry);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(154, 52, 18, 0.86)' : 'rgba(194, 65, 12, 0.78)');
    g.addColorStop(1, 'rgba(154, 52, 18, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();

    rctx.fillStyle = '#f2f2f2';
    rctx.beginPath(); rctx.ellipse(x, y, rx, ry * 0.9, 0, 0, Math.PI * 2); rctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

/** 程式化產生屏鵝公路「強風細碎波紋海面」PBR 貼圖（波峰低粗糙度銳利反光，絕非平整鏡面） */
function createCoastalOceanPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 基底以灰白為主，實際海色由幾何頂點色提供「深藍 → 青綠」漸層
  ctx.fillStyle = '#e8f4f8';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#8e8e8e'; // 波谷微霧
  rctx.fillRect(0, 0, S, S);

  // 繪製密集受強風吹拂的細碎波紋與銳利反光波峰
  for (let i = 0; i < 680; i++) {
    const x = Math.abs((Math.sin(i * 17.3) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 53.7) * 29137.1) % 1) * S;
    const w = 16 + (i % 6) * 9;
    const h = 2.2 + (i % 3) * 1.4;
    const isCrest = i % 3 === 0;

    // 顏色層：波峰微亮白沫光澤、波谷略暗
    ctx.fillStyle = isCrest ? 'rgba(255, 255, 255, 0.36)' : 'rgba(130, 175, 195, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h, 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Bump 層：細碎風浪高低起伏
    bctx.fillStyle = isCrest ? '#efefef' : '#3a3a3a';
    bctx.beginPath();
    bctx.ellipse(x, y, w * 0.5, h * 1.1, 0.14, 0, Math.PI * 2);
    bctx.fill();

    // Roughness 層：僅在波峰處壓低粗糙度保留銳利高光反光！
    if (isCrest) {
      rctx.fillStyle = '#181818';
      rctx.beginPath();
      rctx.ellipse(x, y, w * 0.42, h * 0.85, 0.14, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(36, 42);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(36, 42);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(36, 42);

  return { map, bumpMap, roughnessMap };
}

/** 程式化產生屏鵝公路「橘白相間強風警示標誌」PBR 貼圖（未生鏽區高反光＋邊緣海鹽白斑與鐵鏽） */
function createWindWarningSignPBRMaps() {
  const W = 128;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const r = document.createElement('canvas');
  r.width = W;
  r.height = H;
  const rctx = r.getContext('2d');

  // 未生鏽牌面保留銳利烤漆反光
  rctx.fillStyle = '#2c2c2c';
  rctx.fillRect(0, 0, W, H);

  // 上半部：白底橘紅框＋強風風向袋警示圖案
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // 下半部：醒目橘白相間斜紋反光帶
  ctx.fillStyle = '#f97316';
  for (let y = 104; y < H + 40; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y - 24);
    ctx.lineTo(W, y - 10);
    ctx.lineTo(0, y + 14);
    ctx.closePath();
    ctx.fill();
  }

  // 上方白色標誌底與橘紅警示三角框
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, 112);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 14);
  ctx.lineTo(W - 14, 98);
  ctx.lineTo(14, 98);
  ctx.closePath();
  ctx.stroke();

  // 三角框內畫橫吹風向袋
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(42, 46, 5, 42);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(47, 48);
  ctx.lineTo(86, 54);
  ctx.lineTo(84, 66);
  ctx.lineTo(47, 68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(58, 50, 7, 17);
  ctx.fillRect(72, 52, 6, 14);

  // 外框收邊
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);

  // 邊緣與螺絲孔海風鹽蝕白斑＋橘褐色鐵鏽（生鏽區高霧面）
  for (let i = 0; i < 24; i++) {
    const onEdge = i % 2 === 0;
    const x = onEdge ? (i % 4 === 0 ? 4 + (i % 10) : W - 4 - (i % 10)) : (i * 19) % W;
    const y = onEdge ? (i * 23) % H : (i % 4 === 1 ? 5 + (i % 10) : H - 5 - (i % 12));
    const rad = 4 + (i % 4) * 2.4;
    const isSalt = i % 3 === 0;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    if (isSalt) {
      g.addColorStop(0, 'rgba(241, 245, 249, 0.84)');
      g.addColorStop(1, 'rgba(241, 245, 249, 0)');
    } else {
      g.addColorStop(0, 'rgba(154, 52, 18, 0.85)');
      g.addColorStop(1, 'rgba(154, 52, 18, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();

    rctx.fillStyle = '#ededed';
    rctx.beginPath(); rctx.arc(x, y, rad * 0.9, 0, Math.PI * 2); rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(r);
  return { map, roughnessMap };
}

/** 程式化合併四腳立體消波塊（Tetrapod）幾何體：4 根正四面體角度截角圓錐腳 */
function createTetrapodGeometry() {
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.9428, -0.3333, 0),
    new THREE.Vector3(-0.4714, -0.3333, 0.8165),
    new THREE.Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const parts = dirs.map((dir) => {
    const leg = new THREE.CylinderGeometry(0.32, 0.52, 1.38, 6);
    leg.translate(0, 0.58, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    leg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    return leg;
  });
  const core = new THREE.SphereGeometry(0.56, 6, 5);
  parts.push(core);
  const nonIndexed = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const merged = mergeGeometries(nonIndexed, false);
  parts.forEach((p) => p.dispose());
  nonIndexed.forEach((p) => p.dispose());
  return merged;
}

/** 程式化建立「順著落山風 (+X 海側) 明顯飄壓」的椰子樹彎曲樹幹幾何體 */
function createWindBentPalmTrunkGeometry() {
  const segments = 6;
  const height = 7.4;
  const parts = [];
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const rBot = THREE.MathUtils.lerp(0.28, 0.13, t0);
    const rTop = THREE.MathUtils.lerp(0.28, 0.13, t1);
    const x1 = Math.pow(t1, 1.55) * 1.45; // 弧形自然往 +X（海側）彎曲
    const y1 = t1 * height;
    const dx = x1 - prevX;
    const dy = y1 - prevY;
    const segLen = Math.hypot(dx, dy) + 0.06;
    const g = new THREE.CylinderGeometry(rTop, rBot, segLen, 6);
    g.rotateZ(-Math.atan2(dx, dy));
    g.translate((prevX + x1) * 0.5, (prevY + y1) * 0.5, 0);
    parts.push(g);
    prevX = x1;
    prevY = y1;
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 程式化產生台三線「深灰黑粗礫＋淺色輪跡帶＋雙黃／白快慢分隔／路肩紅白標線」PBR 三件組 */
function createTai3AsphaltPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 1. 基底：深灰黑粗礫高霧面柏油（絕不打蠟或像剛下過雨）
  ctx.fillStyle = '#2a2f37';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#ededed'; // 0.93 高霧面
  rctx.fillRect(0, 0, S, S);

  // 2. 些許修補接縫
  ctx.strokeStyle = 'rgba(18, 20, 26, 0.72)';
  bctx.strokeStyle = '#3c3c3c';
  for (const [rx, ry, rw, rh] of [[78, 48, 128, 96], [286, 268, 134, 108]]) {
    ctx.fillStyle = 'rgba(34, 39, 46, 0.45)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.lineWidth = 2.6; ctx.strokeRect(rx, ry, rw, rh);
    bctx.lineWidth = 2.6; bctx.strokeRect(rx, ry, rw, rh);
  }

  // 3. 15,000 顆微細石礫顆粒
  for (let i = 0; i < 15000; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
    const y = Math.abs((Math.sin(i * 78.233) * 29341.1234) % 1) * S;
    const r = i % 8 === 0 ? 1.9 : 1.15;
    const v = 30 + (i % 44);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    ctx.fillRect(x, y, r, r);
    const bv = 104 + (i % 52);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r);
  }

  // 4. 雙車道自然壓出的「淺色輪跡帶」（僅輪跡帶適度壓低粗糙度至 ~0.49，承接黃昏低斜陽柔和拉長高光）
  for (const tx of [118, 198, 314, 394]) {
    const cg = ctx.createLinearGradient(tx - 26, 0, tx + 26, 0);
    cg.addColorStop(0.0, 'rgba(135, 142, 152, 0.0)');
    cg.addColorStop(0.5, 'rgba(135, 142, 152, 0.16)');
    cg.addColorStop(1.0, 'rgba(135, 142, 152, 0.0)');
    ctx.fillStyle = cg;
    ctx.fillRect(tx - 26, 0, 52, S);

    const rg = rctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    rg.addColorStop(0.0, 'rgba(122, 122, 122, 0.0)');
    rg.addColorStop(0.5, 'rgba(122, 122, 122, 0.85)');
    rg.addColorStop(1.0, 'rgba(122, 122, 122, 0.0)');
    rctx.fillStyle = rg;
    rctx.fillRect(tx - 24, 0, 48, S);
  }

  // 5. 鮮明但保有輕微磨損感的中央雙黃線、白色快慢車道分隔線與路肩紅白標線
  const drawWornLine = (xPos, w, hex) => {
    ctx.fillStyle = hex;
    ctx.fillRect(xPos, 0, w, S);
    for (let k = 0; k < 140; k++) {
      const gx = xPos + ((k * 11) % w);
      const gy = (k * 29 + xPos * 3) % S;
      ctx.fillStyle = 'rgba(42, 47, 55, 0.45)';
      ctx.fillRect(gx, gy, 2, 2 + (k % 3));
    }
  };
  // 中央雙黃線
  drawWornLine(S * 0.5 - 12, 7, '#f5c42e');
  drawWornLine(S * 0.5 + 5, 7, '#f5c42e');
  // 白色快慢車道分隔線
  drawWornLine(56, 7, '#e6ecf2');
  drawWornLine(S - 63, 7, '#e6ecf2');
  // 路肩紅白標線（交錯紅白段，台三線客庄聚落經典路肩標線）
  for (let y = 0; y < S; y += 64) {
    const segCol = (y / 64) % 2 === 0 ? '#dc2626' : '#e8edf2';
    ctx.fillStyle = segCol;
    ctx.fillRect(14, y, 10, 64);
    ctx.fillRect(S - 24, y, 10, 64);
    for (let k = 0; k < 16; k++) {
      ctx.fillStyle = 'rgba(42, 47, 55, 0.35)';
      ctx.fillRect(14 + (k % 9), y + (k * 11) % 62, 2, 2);
      ctx.fillRect(S - 24 + (k % 9), y + (k * 13) % 62, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生客庄「溫潤粗糙紅褐色紅磚＋牆角風化青苔與日曬褪色」高霧面 PBR 貼圖 */
function createHakkaRedBrickPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  // 淡灰風化水泥灰泥磚縫底
  ctx.fillStyle = '#aba49a';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#3c3c3c';
  bctx.fillRect(0, 0, S, S);

  const brickH = 20;
  const brickW = 48;
  const mortar = 3;
  const tones = ['#944232', '#86392b', '#a04d3a', '#7c3428', '#984a39'];

  for (let row = 0; row * brickH < S; row++) {
    const offsetX = (row % 2) * (brickW * 0.5);
    for (let cx = -brickW; cx < S + brickW; cx += brickW) {
      const idx = Math.abs(row * 7 + Math.floor(cx / brickW) * 13) % tones.length;
      ctx.fillStyle = tones[idx];
      ctx.fillRect(cx + offsetX + mortar, row * brickH + mortar, brickW - mortar * 2, brickH - mortar * 2);

      // 日曬褪色微暖泛白
      if ((row + cx) % 3 === 0) {
        ctx.fillStyle = 'rgba(218, 198, 178, 0.14)';
        ctx.fillRect(cx + offsetX + mortar, row * brickH + mortar, brickW - mortar * 2, brickH - mortar * 2);
      }

      bctx.fillStyle = '#b4b4b4';
      bctx.fillRect(cx + offsetX + mortar, row * brickH + mortar, brickW - mortar * 2, brickH - mortar * 2);
    }
  }

  // 牆角底部風化青苔與暗潮漬
  const baseMoss = ctx.createLinearGradient(0, S, 0, S * 0.60);
  baseMoss.addColorStop(0.0, 'rgba(54, 72, 42, 0.68)');
  baseMoss.addColorStop(0.5, 'rgba(66, 78, 48, 0.28)');
  baseMoss.addColorStop(1.0, 'rgba(66, 78, 48, 0.0)');
  ctx.fillStyle = baseMoss;
  ctx.fillRect(0, S * 0.60, S, S * 0.40);

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1); map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);
  return { map, bumpMap };
}

/** 程式化產生台三線「細微道路灰塵＋局部金屬反光」護欄 PBR 貼圖 */
function createDustyGuardrailMetalPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#cfd6de';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#484848'; // 上緣乾淨鍍鋅烤漆保留局部金屬反光
  rctx.fillRect(0, 0, S, S);

  // 波浪護欄橫向折線微陰影
  ctx.fillStyle = 'rgba(72, 82, 94, 0.22)';
  ctx.fillRect(0, S * 0.42, S, 18);

  // 下緣細微道路暖灰塵（拉高下緣粗糙度）
  const dust = ctx.createLinearGradient(0, S, 0, S * 0.35);
  dust.addColorStop(0.0, 'rgba(138, 128, 114, 0.52)');
  dust.addColorStop(1.0, 'rgba(138, 128, 114, 0.0)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, S * 0.35, S, S * 0.65);

  const rDust = rctx.createLinearGradient(0, S, 0, S * 0.35);
  rDust.addColorStop(0.0, 'rgba(225, 225, 225, 0.92)');
  rDust.addColorStop(1.0, 'rgba(225, 225, 225, 0.0)');
  rctx.fillStyle = rDust;
  rctx.fillRect(0, S * 0.35, S, S * 0.65);

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

/** 程式化產生台灣省道藍色「台3線」盾牌路標貼圖 */
function createTai3ShieldTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f3d7a';
  ctx.fillRect(0, 0, S, S);

  // 台灣省道藍色倒三角盾牌外框
  ctx.fillStyle = '#1d4ed8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(14, 16);
  ctx.lineTo(S - 14, 16);
  ctx.quadraticCurveTo(S - 10, 74, S * 0.5, S - 12);
  ctx.quadraticCurveTo(10, 74, 14, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Microsoft JhengHei", sans-serif';
  ctx.fillText('台', S * 0.5, 44);
  ctx.font = '900 50px "Microsoft JhengHei", sans-serif';
  ctx.fillText('3', S * 0.5, 84);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生台三線「黃底黑字測速照相警示牌」貼圖 */
function createSpeedCamSignTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, S - 10, S - 10);

  // 黑色照相機圖示
  ctx.fillStyle = '#111827';
  ctx.fillRect(28, 34, 72, 46);
  ctx.fillRect(46, 22, 36, 14);
  ctx.fillStyle = '#facc15';
  ctx.beginPath(); ctx.arc(64, 57, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(64, 57, 8, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText('測速照相', S * 0.5, 102);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生「區間測速起點 速限60」門架看板貼圖 */
function createGantrySignTexture() {
  const W = 512;
  const H = 96;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 40px "Microsoft JhengHei", sans-serif';
  ctx.fillText('台3線 區間測速  速限 60', W * 0.5, H * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化建立台三線「成簇竹林」多竿修長微彎竹叢幾何體 */
function createBambooClusterGeometry() {
  const parts = [];
  const culms = [
    { x: 0.0, z: 0.0, h: 6.4, leanX: 0.14, leanZ: 0.06 },
    { x: 0.42, z: 0.28, h: 5.6, leanX: -0.10, leanZ: 0.16 },
    { x: -0.38, z: 0.22, h: 5.9, leanX: -0.16, leanZ: -0.08 },
    { x: 0.22, z: -0.40, h: 4.9, leanX: 0.12, leanZ: -0.14 },
    { x: -0.28, z: -0.32, h: 5.2, leanX: 0.08, leanZ: 0.12 },
  ];
  for (const cm of culms) {
    const stalk = new THREE.CylinderGeometry(0.05, 0.085, cm.h, 5);
    stalk.translate(0, cm.h * 0.5, 0);
    stalk.rotateZ(cm.leanX);
    stalk.rotateX(cm.leanZ);
    stalk.translate(cm.x, 0, cm.z);
    parts.push(stalk);

    const tuft = new THREE.ConeGeometry(0.65, 1.45, 5);
    tuft.translate(cm.x - Math.sin(cm.leanX) * cm.h * 0.85, cm.h * 0.92, cm.z + Math.sin(cm.leanZ) * cm.h * 0.85);
    parts.push(tuft);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 程式化建立「順著落山風 (+X 海側) 單向吹散」的 7 片羽狀椰子樹冠幾何體 */
function createWindBentPalmCrownGeometry() {
  const parts = [];
  // 樹冠頂點對應彎曲樹幹末端 (1.45, 7.35, 0)
  const cx = 1.45;
  const cy = 7.35;
  const frondSpecs = [
    // 順風側（+X 海側）較長且明顯下垂飄揚
    { yaw: 0.0, pitch: 0.28, len: 3.25, wid: 0.68 },
    { yaw: 0.48, pitch: 0.22, len: 3.05, wid: 0.62 },
    { yaw: -0.48, pitch: 0.22, len: 3.05, wid: 0.62 },
    { yaw: 1.02, pitch: 0.12, len: 2.65, wid: 0.56 },
    { yaw: -1.02, pitch: 0.12, len: 2.65, wid: 0.56 },
    // 迎風側（-X 山側）被強風吹折往後翻捲
    { yaw: 0.25, pitch: -0.35, len: 2.35, wid: 0.54 },
    { yaw: -0.25, pitch: -0.32, len: 2.25, wid: 0.52 },
  ];

  for (const f of frondSpecs) {
    // 每片葉分成內段微拱＋外段順風下彎，呈現真實棕櫚葉剪影
    const inner = new THREE.BoxGeometry(f.len * 0.55, 0.08, f.wid);
    inner.translate(f.len * 0.275, 0.08, 0);
    inner.rotateZ(0.16 - f.pitch * 0.5);

    const outer = new THREE.BoxGeometry(f.len * 0.52, 0.06, f.wid * 0.72);
    outer.translate(f.len * 0.26, 0, 0);
    outer.rotateZ(-0.42 - f.pitch * 0.55);
    outer.translate(f.len * 0.50, 0.14 - f.pitch * 0.22, 0);

    const frond = mergeGeometries([inner, outer], false);
    inner.dispose();
    outer.dispose();
    frond.rotateY(f.yaw);
    frond.translate(cx, cy, 0);
    parts.push(frond);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}


/** 程式化建立台灣海濱「林投樹叢（Pandanus）」放射狀劍葉叢幾何體 */
function createPandanusGeometry() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const blade = new THREE.ConeGeometry(0.24, 1.55, 4);
    blade.translate(0, 0.72, 0);
    blade.rotateZ(0.62 + (i % 2) * 0.18);
    blade.rotateY(angle);
    parts.push(blade);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}


/** 程式化建立高海拔「玉山箭竹草叢」不規則低矮叢生幾何體 */
function createAlpineBambooTuftGeometry() {
  const specs = [
    { x: 0.0, y: 0.34, z: 0.0, rx: 0.72, ry: 0.42, rz: 0.68 },
    { x: 0.48, y: 0.24, z: 0.26, rx: 0.56, ry: 0.34, rz: 0.52 },
    { x: -0.44, y: 0.26, z: -0.22, rx: 0.58, ry: 0.36, rz: 0.54 },
    { x: 0.14, y: 0.22, z: -0.46, rx: 0.48, ry: 0.30, rz: 0.50 },
  ];
  const parts = specs.map((sp) => {
    const g = new THREE.DodecahedronGeometry(1.0, 0);
    g.scale(sp.rx, sp.ry, sp.rz);
    g.translate(sp.x, sp.y, sp.z);
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}


/** 程式化產生武嶺「濕冷深灰近黑粗礫柏油」PBR 三件組（高山熱脹冷縮龜裂＋修補＋均勻微濕霧面，絕非鏡面水窪） */
function createWulingDampAsphaltPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 1. 基底：深灰近黑冷冽柏油＋均勻微濕霧面粗糙度（中低霧面 0.52~0.60，絕不做鏡面水窪）
  ctx.fillStyle = '#232830';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#8c8c8c'; // ~0.55 中低霧面微反光
  rctx.fillRect(0, 0, S, S);

  // 2. 高山修補瀝青塊（冷灰與深黑焦油接縫）
  const patches = [
    { x: 64, y: 36, w: 118, h: 98, c: '#1a1e25', r: '#7a7a7a' },
    { x: 274, y: 144, w: 142, h: 112, c: '#2b3039', r: '#969696' },
    { x: 92, y: 304, w: 132, h: 116, c: '#1d2229', r: '#808080' },
    { x: 296, y: 372, w: 124, h: 96, c: '#292f37', r: '#909090' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.82)';
    ctx.lineWidth = 3.2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    bctx.strokeStyle = '#363636';
    bctx.lineWidth = 3.0;
    bctx.strokeRect(p.x, p.y, p.w, p.h);
    rctx.fillStyle = p.r;
    rctx.fillRect(p.x, p.y, p.w, p.h);
  }

  // 3. 16,000 顆粗礫石骨材顆粒（冷灰石礫感）
  for (let i = 0; i < 16000; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
    const y = Math.abs((Math.sin(i * 78.233) * 29341.1234) % 1) * S;
    const r = i % 9 === 0 ? 2.0 : 1.2;
    const v = 26 + (i % 44);
    ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 7})`;
    ctx.fillRect(x, y, r, r);

    const bv = 104 + (i % 52);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r);
  }

  // 4. 高山熱脹冷縮造成的網狀細微龜裂
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.85)';
  bctx.strokeStyle = '#202020';
  for (let c = 0; c < 18; c++) {
    let cx = 56 + ((c * 113) % (S - 112));
    let cy = (c * 49) % S;
    ctx.lineWidth = 1.0 + (c % 2) * 0.5;
    bctx.lineWidth = ctx.lineWidth + 0.7;
    ctx.beginPath(); bctx.beginPath();
    ctx.moveTo(cx, cy); bctx.moveTo(cx, cy);
    for (let k = 0; k < 7; k++) {
      cx += Math.sin(c * 3.9 + k * 2.4) * 18;
      cy += 9 + (k % 3) * 5;
      ctx.lineTo(cx, cy); bctx.lineTo(cx, cy);
    }
    ctx.stroke(); bctx.stroke();
  }

  // 5. 潮濕略顯斑駁的中央雙黃線與路肩白線
  const drawDampLine = (xPos, w, baseCol) => {
    ctx.fillStyle = baseCol;
    ctx.fillRect(xPos, 0, w, S);
    for (let k = 0; k < 180; k++) {
      const gx = xPos - 1 + ((k * 13) % (w + 2));
      const gy = (k * 23 + xPos * 5) % S;
      ctx.fillStyle = k % 3 === 0 ? 'rgba(34, 39, 48, 0.65)' : 'rgba(54, 62, 74, 0.45)';
      ctx.fillRect(gx, gy, 2.5 + (k % 3), 2 + (k % 4));
    }
    rctx.fillStyle = '#7e7e7e';
    rctx.fillRect(xPos, 0, w, S);
  };
  drawDampLine(S * 0.5 - 12, 7, '#c7a236');
  drawDampLine(S * 0.5 + 5, 7, '#c7a236');
  drawDampLine(28, 10, '#bcc6d0');
  drawDampLine(S - 38, 10, '#bcc6d0');

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生武嶺「層理裂縫＋冷灰石質＋暗綠苔蘚地衣」高山岩壁 PBR 貼圖 */
function createAlpineRockCliffPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  // 冷冽陰鬱灰岩基底
  ctx.fillStyle = '#5a6066';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // 斜向沉積層理岩脈
  for (let y = -30; y < S + 30; y += 14) {
    const shade = 74 + ((y * 17) % 34);
    ctx.strokeStyle = `rgba(${shade}, ${shade + 2}, ${shade + 6}, 0.55)`;
    ctx.lineWidth = 5 + (y % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y + 22);
    ctx.stroke();

    bctx.strokeStyle = y % 28 === 0 ? '#3a3a3a' : '#b2b2b2';
    bctx.lineWidth = 4;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(S, y + 22);
    bctx.stroke();
  }

  // 岩體深色節理裂縫
  ctx.strokeStyle = 'rgba(28, 32, 38, 0.78)';
  bctx.strokeStyle = '#181818';
  for (let i = 0; i < 16; i++) {
    let x = (i * 37) % S;
    let y = (i * 29) % S;
    ctx.lineWidth = 1.4 + (i % 2) * 0.8;
    bctx.lineWidth = 2.2;
    ctx.beginPath(); bctx.beginPath();
    ctx.moveTo(x, y); bctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += Math.sin(i * 3.1 + k * 2.2) * 18;
      y += 14 + (k % 3) * 6;
      ctx.lineTo(x, y); bctx.lineTo(x, y);
    }
    ctx.stroke(); bctx.stroke();
  }

  // 局部低飽和度暗綠苔蘚與地衣斑塊（絕無鮮綠）
  for (let i = 0; i < 34; i++) {
    const x = (i * 53 + 11) % S;
    const y = (i * 43 + 7) % S;
    const r = 8 + (i % 5) * 5;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(58, 72, 56, 0.62)' : 'rgba(72, 82, 66, 0.48)');
    g.addColorStop(1, 'rgba(58, 72, 56, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(14, 4);
  return { map, bumpMap };
}

/** 程式化產生武嶺「陰冷潮濕深色水痕水泥護欄」PBR 貼圖 */
function createDampAlpineConcretePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#6f7780';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, S, S);

  // 底部陰冷潮濕深色水漬
  const damp = ctx.createLinearGradient(0, S, 0, S * 0.35);
  damp.addColorStop(0.0, 'rgba(30, 36, 42, 0.72)');
  damp.addColorStop(0.55, 'rgba(46, 54, 60, 0.36)');
  damp.addColorStop(1.0, 'rgba(46, 54, 60, 0.0)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, S * 0.35, S, S * 0.65);

  // 濃霧結露垂流深色水痕與暗苔縫
  for (let i = 0; i < 48; i++) {
    const x = (i * 19) % S;
    const h = 50 + (i % 7) * 26;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(42, 54, 44, 0.34)' : 'rgba(34, 40, 48, 0.30)';
    ctx.fillRect(x, 0, 2 + (i % 4), h);
  }

  for (let i = 0; i < 1600; i++) {
    const x = Math.abs((Math.sin(i * 23.1) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 51.7) * 29111.3) % 1) * S;
    bctx.fillStyle = i % 2 === 0 ? '#525252' : '#ababab';
    bctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** 程式化產生武嶺高山「結露水氣與氧化邊緣」急彎警示牌 PBR 貼圖（反光黃貼紙保持高反光） */
function createWulingCurveSignPBRMaps() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');

  const r = document.createElement('canvas');
  r.width = S; r.height = S;
  const rctx = r.getContext('2d');

  // 中央反光黃貼紙區保持高反光（低粗糙度）
  rctx.fillStyle = '#242424';
  rctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);

  // 雙向急彎箭頭圖示
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(30, 102);
  ctx.lineTo(30, 62);
  ctx.lineTo(74, 34);
  ctx.lineTo(74, 18);
  ctx.lineTo(106, 44);
  ctx.lineTo(74, 70);
  ctx.lineTo(74, 54);
  ctx.lineTo(48, 72);
  ctx.lineTo(48, 102);
  ctx.closePath();
  ctx.fill();

  // 邊緣氧化暗斑與微水氣霧感（拉高邊緣粗糙度）
  for (let i = 0; i < 20; i++) {
    const onX = i % 2 === 0;
    const x = onX ? (i % 4 === 0 ? 4 + (i % 8) : S - 4 - (i % 8)) : (i * 17) % S;
    const y = onX ? (i * 23) % S : (i % 4 === 1 ? 4 + (i % 8) : S - 4 - (i % 8));
    const rad = 4 + (i % 3) * 2.5;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(203, 213, 225, 0.34)' : 'rgba(82, 58, 42, 0.58)';
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    rctx.fillStyle = '#d4d4d4';
    rctx.beginPath(); rctx.arc(x, y, rad, 0, Math.PI * 2); rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(r);
  return { map, roughnessMap };
}

/** 程式化產生蘇花夜路「深灰黑粗礫砂石車輪跡＋靠海夜露局部微濕」柏油 PBR 三件組 */
function createSuhuaNightAsphaltPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 1. 基底：深灰黑粗礫吸光柏油（高粗糙度 0.86，嚴禁整片發亮塑膠感！）
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, S, S);

  // 2. 零星修補瀝青塊
  const patches = [
    { x: 60, y: 30, w: 120, h: 102, c: '#151920' },
    { x: 278, y: 150, w: 138, h: 112, c: '#232933' },
    { x: 84, y: 312, w: 130, h: 110, c: '#171c23' },
    { x: 294, y: 378, w: 118, h: 98, c: '#212730' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.85)';
    ctx.lineWidth = 3.0;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 2.8;
    bctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // 3. 16,000 顆深灰粗礫石顆粒
  for (let i = 0; i < 16000; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
    const y = Math.abs((Math.sin(i * 78.233) * 29341.1234) % 1) * S;
    const r = i % 9 === 0 ? 2.0 : 1.2;
    const v = 20 + (i % 38);
    ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 7})`;
    ctx.fillRect(x, y, r, r);
    const bv = 102 + (i % 54);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r);
  }

  // 4. 長途砂石車壓出的重壓輪跡磨損帶＋極局部靠海夜露微濕反光（僅輪跡與局部微濕處降低粗糙度）
  for (const tx of [108, 198, 314, 404]) {
    const cg = ctx.createLinearGradient(tx - 32, 0, tx + 32, 0);
    cg.addColorStop(0.0, 'rgba(12, 15, 20, 0.0)');
    cg.addColorStop(0.5, 'rgba(12, 15, 20, 0.34)');
    cg.addColorStop(1.0, 'rgba(12, 15, 20, 0.0)');
    ctx.fillStyle = cg;
    ctx.fillRect(tx - 32, 0, 64, S);

    const rg = rctx.createLinearGradient(tx - 28, 0, tx + 28, 0);
    rg.addColorStop(0.0, 'rgba(92, 92, 92, 0.0)');
    rg.addColorStop(0.5, 'rgba(92, 92, 92, 0.85)');
    rg.addColorStop(1.0, 'rgba(92, 92, 92, 0.0)');
    rctx.fillStyle = rg;
    rctx.fillRect(tx - 28, 0, 56, S);
  }

  // 5. 極局部靠海夜露微濕斑塊（僅局部低粗糙度，保留大部分粗礫吸光面）
  for (let i = 0; i < 14; i++) {
    const dx = 65 + ((i * 83) % (S - 130));
    const dy = (i * 71) % S;
    const dr = 18 + (i % 4) * 10;
    const dg = rctx.createRadialGradient(dx, dy, 2, dx, dy, dr);
    dg.addColorStop(0, 'rgba(68, 68, 68, 0.72)');
    dg.addColorStop(1, 'rgba(68, 68, 68, 0.0)');
    rctx.fillStyle = dg;
    rctx.beginPath(); rctx.arc(dx, dy, dr, 0, Math.PI * 2); rctx.fill();
  }

  // 6. 高對比反光中央雙黃線與路肩白線（低粗糙度反光漆面）
  const drawNightLine = (xPos, w, colorHex) => {
    ctx.fillStyle = colorHex;
    ctx.fillRect(xPos, 0, w, S);
    rctx.fillStyle = '#323232';
    rctx.fillRect(xPos, 0, w, S);
  };
  drawNightLine(S * 0.5 - 12, 7, '#facc15');
  drawNightLine(S * 0.5 + 5, 7, '#facc15');
  drawNightLine(28, 10, '#f1f5f9');
  drawNightLine(S - 38, 10, '#f1f5f9');

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生蘇花斷崖「冷硬深灰大理石／頁岩」吸光 PBR 貼圖 */
function createSuhuaMarbleShalePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#242a34';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // 頁岩層理暗帶
  for (let y = -30; y < S + 30; y += 13) {
    const v = 28 + ((y * 19) % 24);
    ctx.strokeStyle = `rgba(${v}, ${v + 4}, ${v + 9}, 0.65)`;
    ctx.lineWidth = 4 + (y % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y + 26);
    ctx.stroke();

    bctx.strokeStyle = y % 26 === 0 ? '#303030' : '#b8b8b8';
    bctx.lineWidth = 4;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(S, y + 26);
    bctx.stroke();
  }

  // 蘇花／太魯閣代表性淡灰白大理石石英脈紋
  ctx.strokeStyle = 'rgba(130, 142, 156, 0.34)';
  for (let i = 0; i < 12; i++) {
    let x = (i * 43) % S;
    let y = (i * 23) % S;
    ctx.lineWidth = 1.1 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += 18 + Math.sin(i * 2.7 + k * 1.9) * 14;
      y += 14 + Math.cos(i * 3.1 + k * 2.1) * 10;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(12, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(12, 4);
  return { map, bumpMap };
}

/** 程式化產生蘇花公路「風化黑漬＋潮濕水痕＋車身擦撞痕跡」高吸光水泥 PBR 貼圖（護欄與明隧道立柱） */
function createSuhuaWeatheredConcretePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#6c737d';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // 明顯風化黑漬與底部潮濕深暗水痕
  const darkBase = ctx.createLinearGradient(0, S, 0, S * 0.25);
  darkBase.addColorStop(0.0, 'rgba(18, 22, 28, 0.82)');
  darkBase.addColorStop(0.5, 'rgba(34, 40, 48, 0.45)');
  darkBase.addColorStop(1.0, 'rgba(34, 40, 48, 0.0)');
  ctx.fillStyle = darkBase;
  ctx.fillRect(0, S * 0.25, S, S * 0.75);

  for (let i = 0; i < 42; i++) {
    const x = (i * 21) % S;
    const h = 60 + (i % 6) * 28;
    ctx.fillStyle = 'rgba(20, 24, 30, 0.38)';
    ctx.fillRect(x, 0, 2 + (i % 4), h);
  }

  // 橫向車身擦撞痕跡（深黑輪胎膠擦痕＋刮掉水泥表層的亮灰刮痕）
  for (let i = 0; i < 14; i++) {
    const y = 78 + (i % 5) * 20;
    const x = (i * 47) % (S - 70);
    const len = 36 + (i % 4) * 18;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(15, 17, 20, 0.78)' : 'rgba(190, 198, 206, 0.52)';
    ctx.lineWidth = 2.5 + (i % 3) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (i % 2 === 0 ? 3 : -2));
    ctx.stroke();

    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + len, y);
    bctx.stroke();
  }

  for (let i = 0; i < 1500; i++) {
    const x = Math.abs((Math.sin(i * 29.1) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 67.3) * 29111.3) % 1) * S;
    bctx.fillStyle = i % 2 === 0 ? '#505050' : '#a8a8a8';
    bctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** 程式化產生蘇花公路「斷崖掛網護坡（菱形防落石鋼絲網＋岩釘）」貼圖 */
function createSlopeWireMeshTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // 半透明深灰岩底＋菱形防落石鋼絲網格
  ctx.fillStyle = 'rgba(24, 30, 38, 0.42)';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.lineWidth = 2.2;
  const step = 28;
  for (let i = -S; i < S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }

  // 固定岩釘錨座（四角與中心）
  ctx.fillStyle = '#94a3b8';
  for (const [ax, ay] of [[32, 32], [224, 32], [128, 128], [32, 224], [224, 224]]) {
    ctx.fillRect(ax - 7, ay - 7, 14, 14);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生中橫「深炭黑暴雨濕柏油＋無縫週期 2D fBm Noise Roughness Map 局部積水窪」PBR 三件組 */
function createZhonghengStormAsphaltPBRMaps() {
  const S = 512;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  // 1. 逐像素建立深炭黑粗礫濕柏油＋真正無縫週期 2D fBm 雜訊積水窪（零圓點重複感、自然過渡邊緣！）
  const colImg = ctx.createImageData(S, S);
  const bumpImg = bctx.createImageData(S, S);
  const roughImg = rctx.createImageData(S, S);
  const cd = colImg.data;
  const bd = bumpImg.data;
  const rd = roughImg.data;

  const TAU = Math.PI * 2;
  for (let y = 0; y < S; y++) {
    const v = (y / S) * TAU;
    const sv1 = Math.sin(v);
    const cv1 = Math.cos(v);
    const sv2 = Math.sin(v * 2.0 + 0.7);
    const cv3 = Math.cos(v * 3.0 - 1.2);

    for (let x = 0; x < S; x++) {
      const u = (x / S) * TAU;
      // 週期性多頻域 fBm 雜訊場（沿車道方向略微拉長，模擬真實雨水沿坡度與輪跡積聚）
      const n1 = Math.sin(u * 2.0 + 0.4) * cv1 + Math.cos(u - 0.8) * sv1;
      const n2 = Math.sin(u * 3.0 - v * 2.0 + 1.3) * 0.55 + Math.cos(u * 2.0 + v * 3.0 - 0.5) * 0.45;
      const n3 = Math.sin(u * 5.0 + sv2 * 1.4) * 0.30 + Math.cos(u * 4.0 - cv3 * 1.2) * 0.25;
      const rawNoise = (n1 * 0.48 + n2 * 0.34 + n3 * 0.18) * 0.5 + 0.5;

      // 積水窪遮罩：0 = 濕潤粗礫柏油，1 = 平滑低粗糙度積水窪，中間自然羽化過渡
      const puddle = THREE.MathUtils.smoothstep(rawNoise, 0.52, 0.74);

      // 粗礫骨材高頻雜訊
      const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const gravel = (grain - 0.5) * 26 * (1.0 - puddle * 0.82);

      // 深炭黑基底（水窪處更深邃吸色，呈現濕潤暗鏡深潭感）
      const baseR = THREE.MathUtils.lerp(20, 10, puddle) + gravel;
      const baseG = THREE.MathUtils.lerp(24, 14, puddle) + gravel;
      const baseB = THREE.MathUtils.lerp(31, 21, puddle) + gravel;

      const idx = (y * S + x) * 4;
      cd[idx] = Math.max(4, Math.min(255, baseR));
      cd[idx + 1] = Math.max(6, Math.min(255, baseG));
      cd[idx + 2] = Math.max(10, Math.min(255, baseB));
      cd[idx + 3] = 255;

      // Bump：粗糙濕地保留石礫凹凸，積水窪內平滑如水面 (128)
      const bv = Math.max(0, Math.min(255, 128 + (grain - 0.5) * 86 * (1.0 - puddle * 0.94)));
      bd[idx] = bv; bd[idx + 1] = bv; bd[idx + 2] = bv; bd[idx + 3] = 255;

      // Noise Roughness Map：周圍濕柏油中低粗糙度 (~0.56 = 144)，積水窪核心極低粗糙度 (~0.06 = 16)
      const rv = Math.round(THREE.MathUtils.lerp(144, 16, puddle) + (grain - 0.5) * 14 * (1.0 - puddle));
      const rClamped = Math.max(10, Math.min(200, rv));
      rd[idx] = rClamped; rd[idx + 1] = rClamped; rd[idx + 2] = rClamped; rd[idx + 3] = 255;
    }
  }
  ctx.putImageData(colImg, 0, 0);
  bctx.putImageData(bumpImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);

  // 2. 零星細裂縫
  ctx.strokeStyle = 'rgba(5, 7, 11, 0.85)';
  for (let c = 0; c < 9; c++) {
    let cx = 64 + ((c * 127) % (S - 128));
    let cy = (c * 59) % S;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    for (let k = 0; k < 5; k++) {
      cx += Math.sin(c * 3.7 + k * 2.1) * 15;
      cy += 11 + (k % 3) * 5;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // 3. 雨中保持清晰辨識度的雙黃線與路肩白線（不被積水反光吞沒）
  const drawRainLine = (xPos, w, hex) => {
    ctx.fillStyle = hex;
    ctx.fillRect(xPos, 0, w, S);
    rctx.fillStyle = '#5c5c5c';
    rctx.fillRect(xPos, 0, w, S);
  };
  drawRainLine(S * 0.5 - 12, 7, '#eab308');
  drawRainLine(S * 0.5 + 5, 7, '#eab308');
  drawRainLine(28, 10, '#dce4ec');
  drawRainLine(S - 38, 10, '#dce4ec');

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生中橫「吸飽水深冷灰黑大理石／片岩＋垂直流下水漬」峭壁 PBR 貼圖 */
function createZhonghengWetGorgeRockPBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = S; rough.height = S;
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#9c9c9c'; // 濕透片岩中霧面
  rctx.fillRect(0, 0, S, S);

  // 太魯閣大理石／片岩斜層理
  for (let y = -30; y < S + 30; y += 12) {
    const v = 24 + ((y * 17) % 26);
    ctx.strokeStyle = `rgba(${v}, ${v + 5}, ${v + 10}, 0.62)`;
    ctx.lineWidth = 4 + (y % 4);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + 24); ctx.stroke();

    bctx.strokeStyle = y % 24 === 0 ? '#2e2e2e' : '#b4b4b4';
    bctx.lineWidth = 4;
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(S, y + 24); bctx.stroke();
  }

  // 垂直流下的深色雨水漬（同時於水痕處壓低粗糙度呈現濕潤微反光！）
  for (let i = 0; i < 34; i++) {
    const x = (i * 19) % S;
    const w = 3 + (i % 5) * 2;
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0.0, 'rgba(10, 14, 20, 0.68)');
    g.addColorStop(0.7, 'rgba(12, 16, 22, 0.42)');
    g.addColorStop(1.0, 'rgba(12, 16, 22, 0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, S);

    rctx.fillStyle = '#484848'; // 水流經過處較平滑微反光
    rctx.fillRect(x, 0, w, S);
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(12, 4); map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(12, 4);
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(12, 4);
  return { map, bumpMap, roughnessMap };
}

/** 程式化產生中橫「雨水沖刷黑痕＋青苔」舊式水泥護欄與明隧道 PBR 貼圖 */
function createZhonghengMossyWetConcretePBRMaps() {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S; col.height = S;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = S; bump.height = S;
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#58626b';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // 明顯的雨水沖刷黑痕
  for (let i = 0; i < 48; i++) {
    const x = (i * 17) % S;
    const h = 70 + (i % 6) * 32;
    ctx.fillStyle = 'rgba(18, 22, 26, 0.48)';
    ctx.fillRect(x, 0, 2 + (i % 4), h);
  }

  // 潮濕青苔斑塊（低飽和暗綠青苔，貼附於底緣與縫隙）
  for (let i = 0; i < 38; i++) {
    const x = (i * 47) % S;
    const y = S * 0.45 + ((i * 31) % (S * 0.55));
    const r = 10 + (i % 5) * 6;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(38, 62, 42, 0.72)' : 'rgba(48, 72, 46, 0.58)');
    g.addColorStop(1, 'rgba(38, 62, 42, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  for (let i = 0; i < 1500; i++) {
    const x = Math.abs((Math.sin(i * 29.1) * 43758.5) % 1) * S;
    const y = Math.abs((Math.sin(i * 67.3) * 29111.3) % 1) * S;
    bctx.fillStyle = i % 2 === 0 ? '#4e4e4e' : '#a8a8a8';
    bctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** 程式化建立中橫潮濕岩縫「蕨類叢」幾何體 */
function createCliffFernGeometry() {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const frond = new THREE.ConeGeometry(0.18, 1.05, 4);
    frond.translate(0, 0.50, 0);
    frond.rotateZ(0.85 + (i % 2) * 0.22);
    frond.rotateY(ang);
    parts.push(frond);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}


/** 程式化建立中橫岩壁「垂掛藤蔓」多條垂墜幾何體 */
function createHangingVineGeometry() {
  const parts = [];
  const strands = [
    { x: 0.0, z: 0.0, len: 2.8, r: 0.045 },
    { x: 0.26, z: 0.14, len: 2.1, r: 0.036 },
    { x: -0.22, z: -0.10, len: 2.4, r: 0.038 },
  ];
  for (const st of strands) {
    const g = new THREE.CylinderGeometry(st.r, st.r * 0.35, st.len, 5);
    g.translate(st.x, -st.len * 0.5, st.z);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}


export class MountainRoad {
  constructor(scene, initialStage = STAGES[0]) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'TaiwanMountainRoad';
    scene.add(this.group);

    this.roadWidth = BALANCE.stage.roadWidth;
    this.guardrailOffset = BALANCE.stage.guardrailOffset;
    this.sampleCount = 640;
    this.samples = [];
    this.finishT = 0.94;
    this.beiyiShaderUniforms = {
      uBeiyiTime: { value: 0 },
    };
    this.pingeWindUniforms = {
      uWindTime: { value: 0 },
      uWindStrength: { value: 0.2 },
    };
    this.pingeOceanMaps = null;
    this.suhuaTunnelRanges = [];
    this.suhuaSodiumLightPositions = [];
    this.suhuaOceanUniforms = { uNightTime: { value: 0 } };

    this.rebuild(initialStage);
  }

  /** 每幀更新動態環境著色器時間（第 6 關北宜斑駁樹影 / 第 5 關屏鵝強風植被擺動與海岸白浪） */
  update(dt, windStrength = 0.2) {
    if (!this.stage) return;
    if (this.stage.id === 'beiyi') {
      this.beiyiShaderUniforms.uBeiyiTime.value += dt;
    } else if (this.stage.id === 'suhua') {
      this.suhuaOceanUniforms.uNightTime.value += dt;
    } else if (this.stage.id === 'pinge') {
      this.pingeWindUniforms.uWindTime.value += dt;
      this.pingeWindUniforms.uWindStrength.value = THREE.MathUtils.lerp(
        this.pingeWindUniforms.uWindStrength.value,
        windStrength,
        Math.min(1, dt * 6)
      );
      // 讓強風海面波紋隨風緩慢滾動
      if (this.pingeOceanMaps) {
        const spd = 0.045 + windStrength * 0.085;
        this.pingeOceanMaps.map.offset.x -= spd * dt;
        this.pingeOceanMaps.map.offset.y += spd * 0.35 * dt;
        this.pingeOceanMaps.bumpMap.offset.copy(this.pingeOceanMaps.map.offset);
        this.pingeOceanMaps.roughnessMap.offset.copy(this.pingeOceanMaps.map.offset);
      }
    }
  }

  /**
   * 為第 5 關屏鵝公路植被注入輕量級 GPU 頂點強風擺動動畫：
   * 順著落山風 (+X 海側) 單向彎折，陣風來襲時樹冠明顯下壓並快速震顫！
   */
  _attachPingeWindSway(mat, opts = {}) {
    const {
      heightRef = 7.4,
      bendX = 1.0,
      pressY = 0.55,
      flutterFreq = 7.5,
      cacheId = 'palm',
    } = opts;
    const uniforms = this.pingeWindUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = uniforms.uWindTime;
      shader.uniforms.uWindStrength = uniforms.uWindStrength;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float g = uWindStrength;
            float hFrac = clamp(position.y / ${heightRef.toFixed(2)}, 0.0, 1.25);
            float hPow = hFrac * hFrac;
            float instPhase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.15;
            float basePush = (0.18 + g * 1.15) * hPow;
            float shudder = sin(uWindTime * (${flutterFreq.toFixed(1)} + g * 8.5) + instPhase + position.x * 0.75) * (0.09 + g * 0.34) * hFrac
                          + cos(uWindTime * (${(flutterFreq * 1.7).toFixed(1)} + g * 11.0) + instPhase * 1.4) * (0.04 + g * 0.16) * hPow;
            transformed.x += (basePush + shudder) * ${bendX.toFixed(2)};
            transformed.y -= (basePush * 0.52 + abs(shudder) * 0.28) * ${pressY.toFixed(2)};
          }`
        );
    };
    mat.customProgramCacheKey = () => `pinge_wind_${cacheId}`;
  }

  /** 為第 6 關柏油與護欄材質注入世界空間「隨風搖曳斑駁樹影」與暗部藍調天光補光 */
  _attachBeiyiDappledShadows(mat, strength = 0.68) {
    const uniforms = this.beiyiShaderUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBeiyiTime = uniforms.uBeiyiTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vDappleWorldPos;'
        )
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvDappleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uBeiyiTime;\nvarying vec3 vDappleWorldPos;'
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          {
            vec2 wp = vDappleWorldPos.xz;
            float bt = uBeiyiTime;
            vec2 sway = vec2(sin(bt * 1.18 + wp.y * 0.14), cos(bt * 0.94 + wp.x * 0.12)) * 0.36;
            vec2 sp = wp + sway;
            float z1 = sin(sp.x * 0.082 + sp.y * 0.068) * 0.5 + 0.5;
            float z2 = cos(sp.x * 0.054 - sp.y * 0.092 + 1.35) * 0.5 + 0.5;
            float canopyMask = smoothstep(0.28, 0.72, z1 * 0.58 + z2 * 0.42);
            float leafA = sin(sp.x * 0.86 + cos(sp.y * 0.74 + bt * 0.72)) * cos(sp.y * 0.90 - sin(sp.x * 0.66 - bt * 0.58));
            float leafB = sin((sp.x * 1.62 - sp.y * 1.38) + bt * 0.88) * cos((sp.x * 1.24 + sp.y * 1.52) - bt * 0.64);
            float dapple = smoothstep(-0.20, 0.44, leafA * 0.62 + leafB * 0.38);
            float shadeAmount = canopyMask * (1.0 - dapple) * ${strength.toFixed(2)};
            reflectedLight.directDiffuse *= (1.0 - shadeAmount);
            reflectedLight.directSpecular *= (1.0 - shadeAmount * 0.86);
            reflectedLight.indirectDiffuse += vec3(0.022, 0.044, 0.078) * shadeAmount;
          }`
        );
    };
    mat.customProgramCacheKey = () => `beiyi_dapple_${strength.toFixed(2)}`;
  }

  /** 切換關卡時重建整條山道與專屬景觀 */
  rebuild(stage) {
    this.stage = stage;

    // 清除舊場景物件
    while (this.group.children.length > 0) {
      const obj = this.group.children[0];
      this.group.remove(obj);
    }
    this.samples = [];

    const ctrlPts = createControlPointsForStage(stage);
    this.curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.5);
    this.totalLength = this.curve.getLength();
    this.finishDistance = this.totalLength * this.finishT;

    this._buildSamples();
    this._buildRoadSurface();
    this._buildGuardrails();
    this._buildTerrain();
    this._buildStartAndFinishGates();

    if (stage.id === 'beiyi') {
      // 第 6 關：北宜公路專屬高密度全 InstancedMesh 路側設施與山壁生態
      this._buildBeiyiRoadsideProps();
      this._buildBeiyiMountainFoliage();
    } else if (stage.id === 'pinge') {
      // 第 5 關：屏鵝公路專屬濱海高密度全 InstancedMesh 佈局
      this._buildPingeCoastalProps();
      this._buildPingeCoastalFoliage();
    } else if (stage.id === 'wuling') {
      // 第 4 關：武嶺高海拔專屬全 InstancedMesh 佈局（防撞軟管/反光貓眼石/低矮水泥護欄/玉山箭竹/碎石堆/武嶺牌樓與觀景台）
      this._buildWulingRoadsideProps();
      this._buildWulingAlpineScenery();
    } else if (stage.id === 'suhua') {
      // 第 3 關：蘇花夜路專屬濱海斷崖全 InstancedMesh 佈局
      this._buildSuhuaCoastalProps();
      this._buildSuhuaCliffScenery();
    } else if (stage.id === 'zhongheng') {
      // 第 2 關：雷雨中的中橫專屬峽谷全 InstancedMesh 佈局
      this._buildZhonghengGorgeProps();
      this._buildZhonghengGorgeScenery();
    } else if (stage.id === 'tai3') {
      // 第 1 關：台三線客庄丘陵專屬全 InstancedMesh 佈局（台3線盾牌/測速牌/區間測速門架/紅磚矮牆/伯公廟/茶園/竹林/油桐樹/紅磚瓦舍）
      this._buildTai3HakkaProps();
      this._buildTai3HakkaScenery();
    } else {
      this._buildRoadsideProps();
      this._buildTreesAndScenery();
    }
  }

  /**
   * 精確計算第 1 關（台三線）在兩側柔和起伏客庄淺山丘陵的地形高度
   * 與 _buildTerrain() 同步套用彎道內側 spanScale 收斂，確保茶園畦溝、竹林、油桐樹與伯公廟精準貼地不浮空！
   */
  _evalTai3SlopeY(sample, side, distFromEdge) {
    const halfW = this.roadWidth * 0.5;
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 6.2, h: 1.4 },
            { d: 17.5, h: 5.6 },
            { d: 38.0, h: 13.5 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 6.2, h: -1.1 },
            { d: 18.0, h: -4.6 },
            { d: 40.0, h: -9.5 },
          ];

    const isInnerSide = (side < 0 && sample.curvature < -0.002) || (side > 0 && sample.curvature > 0.002);
    const maxRadius = isInnerSide ? Math.max(4.5, 0.62 / Math.abs(sample.curvature) - halfW) : 45.0;
    const maxProfSpan = profile[profile.length - 1].d;
    const spanScale = Math.min(1.0, maxRadius / Math.max(1.0, maxProfSpan));

    const unscaledD = distFromEdge / Math.max(0.15, spanScale);
    const clamped = THREE.MathUtils.clamp(unscaledD, profile[0].d, maxProfSpan);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const p0 = profile[seg];
    const p1 = profile[seg + 1];
    const t = (clamped - p0.d) / Math.max(0.001, p1.d - p0.d);
    const cInterp = seg + t;
    const hInterp = THREE.MathUtils.lerp(p0.h, p1.h, t);
    const hScale = cInterp <= 0.05 ? 1.0 : spanScale;
    const noise =
      cInterp <= 0.05
        ? 0
        : (Math.sin(sample.s * 0.026 + cInterp * 1.4) * 1.4 * cInterp +
            Math.cos(sample.s * 0.015 - cInterp * 0.8) * 1.0 * cInterp) *
          spanScale;
    return sample.position.y + hInterp * hScale + noise;
  }

  /**
   * 精確計算第 2 關（中橫）在靠山側高聳垂直岩壁 (side=-1) 或靠溪谷側深邃溪谷 (side=+1) 的地形高度
   * 與 _buildTerrain() 同步套用彎道內側 spanScale 收斂，杜絕岩塊、碎石與蕨類浮空！
   */
  _evalZhonghengSlopeY(sample, side, distFromEdge) {
    const halfW = this.roadWidth * 0.5;
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 3.6, h: 8.8 },
            { d: 12.0, h: 22.5 },
            { d: 30.0, h: 38.0 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 4.0, h: -5.5 },
            { d: 12.5, h: -17.5 },
            { d: 24.0, h: -30.0 },
          ];

    const isInnerSide = (side < 0 && sample.curvature < -0.002) || (side > 0 && sample.curvature > 0.002);
    const maxRadius = isInnerSide ? Math.max(4.5, 0.62 / Math.abs(sample.curvature) - halfW) : 45.0;
    const maxProfSpan = profile[profile.length - 1].d;
    const spanScale = Math.min(1.0, maxRadius / Math.max(1.0, maxProfSpan));

    const unscaledD = distFromEdge / Math.max(0.15, spanScale);
    const clamped = THREE.MathUtils.clamp(unscaledD, profile[0].d, maxProfSpan);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const p0 = profile[seg];
    const p1 = profile[seg + 1];
    const t = (clamped - p0.d) / Math.max(0.001, p1.d - p0.d);
    const cInterp = seg + t;
    const hInterp = THREE.MathUtils.lerp(p0.h, p1.h, t);
    const hScale = cInterp <= 0.05 ? 1.0 : spanScale;
    const noise =
      cInterp <= 0.05
        ? 0
        : (Math.sin(sample.s * 0.042 + cInterp * 2.0) * 2.0 * cInterp +
            Math.cos(sample.s * 0.025 - cInterp * 1.3) * 1.5 * cInterp) *
          spanScale;
    return sample.position.y + hInterp * hScale + noise;
  }

  /**
   * 精確計算第 3 關（蘇花夜路）在靠山側陡峭斷崖 (side=-1) 或靠海側懸崖 (side=+1) 距離路面外緣 distFromEdge 處的地形高度
   * 與 _buildTerrain() 同步套用彎道內側 spanScale 收斂，杜絕岩塊、掛網與芒草浮空！
   */
  _evalSuhuaSlopeY(sample, side, distFromEdge) {
    const halfW = this.roadWidth * 0.5;
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 4.2, h: 6.5 },
            { d: 13.5, h: 18.5 },
            { d: 32.0, h: 34.0 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 4.5, h: -3.8 },
            { d: 14.0, h: -14.5 },
            { d: 26.0, h: -26.0 },
          ];

    const isInnerSide = (side < 0 && sample.curvature < -0.002) || (side > 0 && sample.curvature > 0.002);
    const maxRadius = isInnerSide ? Math.max(4.5, 0.62 / Math.abs(sample.curvature) - halfW) : 45.0;
    const maxProfSpan = profile[profile.length - 1].d;
    const spanScale = Math.min(1.0, maxRadius / Math.max(1.0, maxProfSpan));

    const unscaledD = distFromEdge / Math.max(0.15, spanScale);
    const clamped = THREE.MathUtils.clamp(unscaledD, profile[0].d, maxProfSpan);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const p0 = profile[seg];
    const p1 = profile[seg + 1];
    const t = (clamped - p0.d) / Math.max(0.001, p1.d - p0.d);
    const cInterp = seg + t;
    const hInterp = THREE.MathUtils.lerp(p0.h, p1.h, t);
    const hScale = cInterp <= 0.05 ? 1.0 : spanScale;
    const noise =
      cInterp <= 0.05
        ? 0
        : (Math.sin(sample.s * 0.038 + cInterp * 1.9) * 2.1 * cInterp +
            Math.cos(sample.s * 0.022 - cInterp * 1.2) * 1.5 * cInterp) *
          spanScale;
    return sample.position.y + hInterp * hScale + noise;
  }

  /**
   * 精確計算第 4 關（武嶺）在內側陡峭岩壁 (side=-1) 或外側高山箭竹坡 (side=+1) 距離路面外緣 distFromEdge 處的地形高度
   * 與 _buildTerrain() 採用完全相同的彎道內側 spanScale 收斂公式，杜絕急彎處碎石與箭竹浮空！
   */
  _evalWulingSlopeY(sample, side, distFromEdge) {
    const halfW = this.roadWidth * 0.5;
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 4.8, h: 4.6 },
            { d: 14.5, h: 14.5 },
            { d: 34.0, h: 28.0 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 5.5, h: -1.8 },
            { d: 17.5, h: -9.5 },
            { d: 38.0, h: -22.5 },
          ];

    const isInnerSide = (side < 0 && sample.curvature < -0.002) || (side > 0 && sample.curvature > 0.002);
    const maxRadius = isInnerSide ? Math.max(4.5, 0.62 / Math.abs(sample.curvature) - halfW) : 45.0;
    const maxProfSpan = profile[profile.length - 1].d;
    const spanScale = Math.min(1.0, maxRadius / Math.max(1.0, maxProfSpan));

    // 將實際水平距離反推回原始剖面座標，並同步套用 spanScale 到高度與雜訊
    const unscaledD = distFromEdge / Math.max(0.15, spanScale);
    const clamped = THREE.MathUtils.clamp(unscaledD, profile[0].d, maxProfSpan);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const p0 = profile[seg];
    const p1 = profile[seg + 1];
    const t = (clamped - p0.d) / Math.max(0.001, p1.d - p0.d);
    const cInterp = seg + t;
    const hInterp = THREE.MathUtils.lerp(p0.h, p1.h, t);
    const hScale = cInterp <= 0.05 ? 1.0 : spanScale;
    const noise =
      cInterp <= 0.05
        ? 0
        : (Math.sin(sample.s * 0.036 + cInterp * 1.8) * 1.9 * cInterp +
            Math.cos(sample.s * 0.021 - cInterp * 1.1) * 1.4 * cInterp) *
          spanScale;
    return sample.position.y + hInterp * hScale + noise;
  }

  /**
   * 精確計算第 5 關（屏鵝公路）在靠山側 (side=-1) 或靠海側 (side=+1) 距離路面外緣 distFromEdge 處的地形高度
   */
  _evalPingeSlopeY(sample, side, distFromEdge) {
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 6.5, h: 1.4 },
            { d: 17.5, h: 6.2 },
            { d: 38.0, h: 15.5 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 6.2, h: -0.58 },
            { d: 14.5, h: -2.85 },
            { d: 24.0, h: -4.65 },
          ];

    const clamped = THREE.MathUtils.clamp(distFromEdge, profile[0].d, profile[profile.length - 1].d);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const p0 = profile[seg];
    const p1 = profile[seg + 1];
    const t = (clamped - p0.d) / Math.max(0.001, p1.d - p0.d);
    const cInterp = seg + t;
    const hInterp = THREE.MathUtils.lerp(p0.h, p1.h, t);
    const noiseScale = side < 0 ? 1.0 : 0.32;
    const noise =
      cInterp <= 0.05
        ? 0
        : (Math.sin(sample.s * 0.028 + cInterp * 1.5) * 1.6 * cInterp +
            Math.cos(sample.s * 0.015 - cInterp * 0.85) * 1.1 * cInterp) *
          noiseScale;
    return sample.position.y + hInterp + noise;
  }

  /**
   * 精確計算指定取樣點在左側山壁 (side=-1) 或右側邊坡 (side=+1) 距離路面外緣 distFromEdge 處的地形高度
   * 與 _buildTerrain() 採用完全相同的橫斷面與起伏公式，保證樹木、灌木、芒草精準貼地不浮空！
   */
  _evalSlopeY(sample, side, distFromEdge) {
    const profile =
      side < 0
        ? [
            { d: -0.05, h: -0.22 },
            { d: 5.5, h: 1.8 },
            { d: 16.0, h: 8.5 },
            { d: 36.0, h: 21.0 },
          ]
        : [
            { d: -0.05, h: -0.22 },
            { d: 5.5, h: -2.4 },
            { d: 18.0, h: -10.5 },
            { d: 42.0, h: -22.0 },
          ];

    const clamped = THREE.MathUtils.clamp(distFromEdge, profile[0].d, profile[profile.length - 1].d);
    let seg = 0;
    for (let c = 0; c < profile.length - 1; c++) {
      if (clamped >= profile[c].d && clamped <= profile[c + 1].d) {
        seg = c;
        break;
      }
    }
    const a = profile[seg];
    const b = profile[seg + 1];
    const alpha = (clamped - a.d) / Math.max(0.001, b.d - a.d);

    const noiseAt = (c) =>
      c === 0
        ? 0
        : Math.sin(sample.s * 0.032 + c * 1.7) * 2.2 * c +
          Math.cos(sample.s * 0.017 - c * 0.9) * 1.6 * c;

    const hA = a.h + noiseAt(seg);
    const hB = b.h + noiseAt(seg + 1);
    return sample.position.y + THREE.MathUtils.lerp(hA, hB, alpha);
  }

  _buildSamples() {
    const N = this.sampleCount;
    let accumDist = 0;

    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const pos = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();

      const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP);
      if (right.lengthSq() < 1e-5) {
        right.set(1, 0, 0);
      } else {
        right.normalize();
      }
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

      if (i > 0) {
        accumDist += pos.distanceTo(this.samples[i - 1].position);
      }

      this.samples.push({
        t,
        s: accumDist,
        position: pos,
        forward: tangent,
        right,
        up,
        curvature: 0,
      });
    }

    for (let i = 1; i < N; i++) {
      const prev = this.samples[i - 1];
      const next = this.samples[i + 1];
      const ds = Math.max(0.01, next.s - prev.s);
      const crossY = prev.forward.x * next.forward.z - prev.forward.z * next.forward.x;
      const signedAngle = Math.asin(THREE.MathUtils.clamp(crossY, -1, 1));
      this.samples[i].curvature = signedAngle / ds;
    }
    this.samples[0].curvature = this.samples[1].curvature;
    this.samples[N].curvature = this.samples[N - 1].curvature;

    const smoothed = this.samples.map((s) => s.curvature);
    for (let i = 2; i < N - 2; i++) {
      smoothed[i] =
        (this.samples[i - 2].curvature +
          this.samples[i - 1].curvature * 2 +
          this.samples[i].curvature * 3 +
          this.samples[i + 1].curvature * 2 +
          this.samples[i + 2].curvature) / 9;
    }
    for (let i = 0; i <= N; i++) {
      this.samples[i].curvature = smoothed[i];
    }
  }

  sampleRoadAt(t) {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const f = clamped * this.sampleCount;
    const i0 = Math.min(Math.floor(f), this.sampleCount - 1);
    const i1 = i0 + 1;
    const alpha = f - i0;

    const a = this.samples[i0];
    const b = this.samples[i1];

    const position = new THREE.Vector3().lerpVectors(a.position, b.position, alpha);
    const forward = new THREE.Vector3().lerpVectors(a.forward, b.forward, alpha).normalize();
    const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();

    return {
      t: clamped,
      s: THREE.MathUtils.lerp(a.s, b.s, alpha),
      position,
      forward,
      right,
      up,
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, alpha),
    };
  }

  projectToRoad(worldPos, hintT = null) {
    const N = this.sampleCount;
    let startIdx = 0;
    let endIdx = N;

    if (hintT !== null) {
      const center = Math.round(THREE.MathUtils.clamp(hintT, 0, 1) * N);
      startIdx = Math.max(0, center - 24);
      endIdx = Math.min(N, center + 24);
    }

    let bestIdx = startIdx;
    let bestDistSq = Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const p = this.samples[i].position;
      const dx = worldPos.x - p.x;
      const dz = worldPos.z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const curr = this.samples[bestIdx];
    const toPos = new THREE.Vector3().subVectors(worldPos, curr.position);
    const along = toPos.dot(curr.forward);
    const segLen = this.totalLength / N;
    const fineT = THREE.MathUtils.clamp((bestIdx + along / segLen) / N, 0, 1);

    const frame = this.sampleRoadAt(fineT);
    const delta = new THREE.Vector3().subVectors(worldPos, frame.position);
    const lateralOffset = delta.dot(frame.right);

    return {
      ...frame,
      lateralOffset,
    };
  }

  getUpcomingTurn(currentS) {
    const lookMin = currentS + 32;
    const lookMax = Math.min(this.finishDistance, currentS + 125);
    let maxAbsCurv = 0;
    let signedCurv = 0;
    let turnDist = 0;

    for (let i = 0; i <= this.sampleCount; i++) {
      const smp = this.samples[i];
      if (smp.s < lookMin) continue;
      if (smp.s > lookMax) break;
      const absC = Math.abs(smp.curvature);
      if (absC > maxAbsCurv) {
        maxAbsCurv = absC;
        signedCurv = smp.curvature;
        turnDist = smp.s - currentS;
      }
    }

    if (maxAbsCurv < 0.0085) return null;

    const direction = signedCurv > 0 ? 'right' : 'left';
    let severity = 'moderate';
    let label = direction === 'right' ? '前方右彎' : '前方左彎';
    if (maxAbsCurv >= 0.017) {
      severity = 'hairpin';
      label = direction === 'right' ? '前方右髮夾彎！' : '前方左髮夾彎！';
    } else if (maxAbsCurv >= 0.0125) {
      severity = 'sharp';
      label = direction === 'right' ? '前方右急彎' : '前方左急彎';
    }

    return {
      direction,
      severity,
      label,
      distance: Math.round(turnDist),
      curvature: maxAbsCurv,
    };
  }

  _buildRoadSurface() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i];
      const leftPt = s.position.clone().addScaledVector(s.right, -halfW);
      const rightPt = s.position.clone().addScaledVector(s.right, halfW);

      positions.push(leftPt.x, leftPt.y, leftPt.z);
      positions.push(rightPt.x, rightPt.y, rightPt.z);

      normals.push(s.up.x, s.up.y, s.up.z);
      normals.push(s.up.x, s.up.y, s.up.z);

      const v = s.s / 12;
      uvs.push(0, v, 1, v);

      if (i < N) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);

    const isWet = Boolean(this.stage.features.wetRoad);
    const isBeiyi = this.stage.id === 'beiyi';
    const isPinge = this.stage.id === 'pinge';
    const isWuling = this.stage.id === 'wuling';
    const isSuhua = this.stage.id === 'suhua';
    const isZhongheng = this.stage.id === 'zhongheng';
    const isTai3 = this.stage.id === 'tai3';
    const pbrMaps = isTai3
      ? createTai3AsphaltPBRMaps()
      : isZhongheng
        ? createZhonghengStormAsphaltPBRMaps()
        : isSuhua
          ? createSuhuaNightAsphaltPBRMaps()
          : isWuling
            ? createWulingDampAsphaltPBRMaps()
            : isPinge
              ? createPingeAsphaltPBRMaps()
              : createAsphaltPBRMaps(this.stage.asphaltTint, isWet, isBeiyi);

    // 真實 Procedural PBR 柏油（台三線高霧面粗礫＋僅輪跡帶承接斜陽柔和長高光！）
    const mat = isZhongheng
      ? new THREE.MeshPhysicalMaterial({
          map: pbrMaps.map,
          bumpMap: pbrMaps.bumpMap,
          bumpScale: 0.09,
          roughnessMap: pbrMaps.roughnessMap,
          roughness: 1.0,
          metalness: 0.14,
          clearcoat: 0.42,
          clearcoatRoughnessMap: pbrMaps.roughnessMap,
          clearcoatRoughness: 0.55,
          envMapIntensity: 0.92,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({
          map: pbrMaps.map,
          bumpMap: pbrMaps.bumpMap,
          bumpScale: isTai3 ? 0.105 : isSuhua ? 0.12 : isWuling ? 0.115 : isPinge ? 0.12 : isBeiyi ? 0.11 : isWet ? 0.055 : 0.085,
          roughnessMap: pbrMaps.roughnessMap,
          roughness: isWet ? 0.85 : 1.0,
          metalness: isWet ? 0.32 : isTai3 ? 0.04 : isSuhua ? 0.05 : isWuling ? 0.08 : isPinge ? 0.02 : isBeiyi ? 0.08 : 0.06,
          envMapIntensity: isWet ? 1.45 : isTai3 ? 0.62 : isSuhua ? 0.58 : isWuling ? 0.62 : isPinge ? 0.36 : isBeiyi ? 0.92 : 0.65,
          side: THREE.DoubleSide,
        });
    if (isBeiyi) {
      this._attachBeiyiDappledShadows(mat, 0.66);
    }

    const roadMesh = new THREE.Mesh(geom, mat);
    roadMesh.receiveShadow = true;
    roadMesh.name = 'AsphaltRoad';
    this.group.add(roadMesh);

    // 路基風化水泥護坡（附 UV 以套用底部水漬與刮擦痕 PBR 貼圖）
    const skirtPos = [];
    const skirtUvs = [];
    const skirtIdx = [];
    let vCount = 0;
    for (const side of [-1, 1]) {
      const baseV = vCount;
      for (let i = 0; i <= N; i++) {
        const s = this.samples[i];
        const top = s.position.clone().addScaledVector(s.right, side * (halfW + 0.05));
        const bot = top.clone().add(new THREE.Vector3(0, -1.8, 0));
        skirtPos.push(top.x, top.y, top.z, bot.x, bot.y, bot.z);
        const u = s.s / 6.0;
        skirtUvs.push(u, 1, u, 0);
        if (i < N) {
          const a = baseV + i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          if (side > 0) {
            skirtIdx.push(a, b, c, b, d, c);
          } else {
            skirtIdx.push(a, c, b, b, c, d);
          }
        }
      }
      vCount += (N + 1) * 2;
    }
    const skirtGeom = new THREE.BufferGeometry();
    skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeom.setAttribute('uv', new THREE.Float32BufferAttribute(skirtUvs, 2));
    skirtGeom.setIndex(skirtIdx);
    skirtGeom.computeVertexNormals();

    const concretePBR = isBeiyi ? createWeatheredConcretePBRMaps() : null;
    const skirtMesh = new THREE.Mesh(
      skirtGeom,
      concretePBR
        ? new THREE.MeshStandardMaterial({
            map: concretePBR.map,
            bumpMap: concretePBR.bumpMap,
            bumpScale: 0.05,
            roughness: 0.92,
            metalness: 0.02,
          })
        : new THREE.MeshLambertMaterial({ color: this.stage.features.night ? 0x334155 : 0x7c858e })
    );
    this.group.add(skirtMesh);
  }

  _buildGuardrails() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const railBottom = 0.42;
    const railTop = 0.84;

    const isBeiyi = this.stage.id === 'beiyi';
    const isPinge = this.stage.id === 'pinge';
    const isWuling = this.stage.id === 'wuling';
    const isSuhua = this.stage.id === 'suhua';
    const isZhongheng = this.stage.id === 'zhongheng';

    // 第 2 關中橫：靠溪谷側低矮厚重舊式水泥護欄 (0.68m) ＋ 靠山側低矮排水溝路緣 (0.24m)
    if (isZhongheng) {
      const zPos = [];
      const zUvs = [];
      const zIdx = [];
      let vOff = 0;
      for (const side of [-1, 1]) {
        const pts =
          side > 0
            ? [
                [railOffset - 0.16, -0.10, 0.0],
                [railOffset - 0.14, 0.68, 0.42],
                [railOffset + 0.24, 0.68, 0.66],
                [railOffset + 0.28, -0.10, 1.0],
              ]
            : [
                [-(railOffset - 0.10), -0.08, 0.0],
                [-(railOffset - 0.08), 0.24, 0.48],
                [-(railOffset + 0.16), 0.24, 0.70],
                [-(railOffset + 0.18), -0.08, 1.0],
              ];
        const cols = pts.length;
        const base = vOff;
        for (let i = 0; i <= N; i++) {
          const s = this.samples[i];
          const u = s.s / 4.0;
          for (let c = 0; c < cols; c++) {
            const p = s.position
              .clone()
              .addScaledVector(s.right, pts[c][0])
              .addScaledVector(s.up, pts[c][1]);
            zPos.push(p.x, p.y, p.z);
            zUvs.push(u, pts[c][2]);
          }
          if (i < N) {
            for (let c = 0; c < cols - 1; c++) {
              const a = base + i * cols + c;
              const b = a + 1;
              const d = a + cols;
              const e = d + 1;
              if (side > 0) {
                zIdx.push(a, b, d, b, e, d);
              } else {
                zIdx.push(a, d, b, b, d, e);
              }
            }
          }
        }
        vOff += (N + 1) * cols;
      }
      const zGeom = new THREE.BufferGeometry();
      zGeom.setAttribute('position', new THREE.Float32BufferAttribute(zPos, 3));
      zGeom.setAttribute('uv', new THREE.Float32BufferAttribute(zUvs, 2));
      zGeom.setIndex(zIdx);
      zGeom.computeVertexNormals();
      const zMossPBR = createZhonghengMossyWetConcretePBRMaps();
      const zMat = new THREE.MeshStandardMaterial({
        map: zMossPBR.map,
        bumpMap: zMossPBR.bumpMap,
        bumpScale: 0.07,
        roughness: 0.78,
        metalness: 0.04,
      });
      const zMesh = new THREE.Mesh(zGeom, zMat);
      zMesh.receiveShadow = true;
      zMesh.castShadow = true;
      this.group.add(zMesh);
      return;
    }

    // 第 3 關蘇花夜路：靠海側厚重斷崖水泥護欄 (0.92m) ＋ 靠山側排水矮緣 (0.36m) ＋ 雙色貓眼石反光導標
    if (isSuhua) {
      const sPos = [];
      const sUvs = [];
      const sIdx = [];
      let vOff = 0;
      for (const side of [-1, 1]) {
        const hTop = side > 0 ? 0.92 : 0.36;
        const pts =
          side > 0
            ? [
                [railOffset - 0.16, -0.10, 0.0],
                [railOffset - 0.12, 0.32, 0.25],
                [railOffset - 0.06, hTop, 0.50],
                [railOffset + 0.24, hTop, 0.68],
                [railOffset + 0.32, -0.10, 1.0],
              ]
            : [
                [-(railOffset - 0.12), -0.08, 0.0],
                [-(railOffset - 0.08), hTop, 0.45],
                [-(railOffset + 0.18), hTop, 0.65],
                [-(railOffset + 0.22), -0.08, 1.0],
              ];
        const cols = pts.length;
        const base = vOff;
        for (let i = 0; i <= N; i++) {
          const s = this.samples[i];
          const u = s.s / 4.2;
          for (let c = 0; c < cols; c++) {
            const p = s.position
              .clone()
              .addScaledVector(s.right, pts[c][0])
              .addScaledVector(s.up, pts[c][1]);
            sPos.push(p.x, p.y, p.z);
            sUvs.push(u, pts[c][2]);
          }
          if (i < N) {
            for (let c = 0; c < cols - 1; c++) {
              const a = base + i * cols + c;
              const b = a + 1;
              const d = a + cols;
              const e = d + 1;
              if (side > 0) {
                sIdx.push(a, b, d, b, e, d);
              } else {
                sIdx.push(a, d, b, b, d, e);
              }
            }
          }
        }
        vOff += (N + 1) * cols;
      }
      const sGeom = new THREE.BufferGeometry();
      sGeom.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
      sGeom.setAttribute('uv', new THREE.Float32BufferAttribute(sUvs, 2));
      sGeom.setIndex(sIdx);
      sGeom.computeVertexNormals();
      const suhuaConcPBR = createSuhuaWeatheredConcretePBRMaps();
      const sMat = new THREE.MeshStandardMaterial({
        map: suhuaConcPBR.map,
        bumpMap: suhuaConcPBR.bumpMap,
        bumpScale: 0.075,
        roughness: 0.95,
        metalness: 0.02,
      });
      const sMesh = new THREE.Mesh(sGeom, sMat);
      sMesh.receiveShadow = true;
      sMesh.castShadow = true;
      this.group.add(sMesh);

      // 蘇花夜路雙側高反光微自發光貓眼石（護欄頂部／路緣固定間距，車燈掃過銳利跳亮）
      const catStep = 3;
      const catCount = Math.floor(N / catStep) * 2;
      const catInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.18, 0.14, 0.10),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 1.05,
          roughness: 0.12,
          metalness: 0.15,
        }),
        catCount
      );
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      let cIdx = 0;
      for (let i = 0; i < N; i += catStep) {
        const s = this.samples[i];
        const yaw = Math.atan2(s.forward.x, s.forward.z);
        for (const side of [-1, 1]) {
          if (cIdx >= catCount) break;
          dummy.position
            .copy(s.position)
            .addScaledVector(s.right, side * (railOffset - 0.02))
            .addScaledVector(s.up, side > 0 ? 0.96 : 0.40);
          dummy.rotation.set(0, yaw, 0);
          dummy.updateMatrix();
          catInst.setMatrixAt(cIdx, dummy.matrix);
          col.setHex(side < 0 ? 0xfef08a : 0xff4d4f);
          catInst.setColorAt(cIdx, col);
          cIdx++;
        }
      }
      catInst.instanceMatrix.needsUpdate = true;
      catInst.instanceColor.needsUpdate = true;
      this.group.add(catInst);
      return;
    }

    // 第 4 關武嶺：雙側低矮水泥護欄（外側 0.58m 實心水泥矮牆，內側 0.36m 排水矮緣）
    if (isWuling) {
      const wPos = [];
      const wUvs = [];
      const wIdx = [];
      let vOff = 0;
      for (const side of [-1, 1]) {
        const hTop = side > 0 ? 0.58 : 0.38;
        const pts = [
          [side * (railOffset - 0.14), -0.08, 0.0],
          [side * (railOffset - 0.10), hTop, 0.42],
          [side * (railOffset + 0.16), hTop, 0.62],
          [side * (railOffset + 0.20), -0.08, 1.0],
        ];
        const cols = pts.length;
        const base = vOff;
        for (let i = 0; i <= N; i++) {
          const s = this.samples[i];
          const u = s.s / 4.2;
          for (let c = 0; c < cols; c++) {
            const p = s.position
              .clone()
              .addScaledVector(s.right, pts[c][0])
              .addScaledVector(s.up, pts[c][1]);
            wPos.push(p.x, p.y, p.z);
            wUvs.push(u, pts[c][2]);
          }
          if (i < N) {
            for (let c = 0; c < cols - 1; c++) {
              const a = base + i * cols + c;
              const b = a + 1;
              const d = a + cols;
              const e = d + 1;
              if (side > 0) {
                wIdx.push(a, b, d, b, e, d);
              } else {
                wIdx.push(a, d, b, b, d, e);
              }
            }
          }
        }
        vOff += (N + 1) * cols;
      }
      const wGeom = new THREE.BufferGeometry();
      wGeom.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      wGeom.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
      wGeom.setIndex(wIdx);
      wGeom.computeVertexNormals();

      const wConcretePBR = createDampAlpineConcretePBRMaps();
      const wMat = new THREE.MeshStandardMaterial({
        map: wConcretePBR.map,
        bumpMap: wConcretePBR.bumpMap,
        bumpScale: 0.06,
        roughness: 0.84,
        metalness: 0.04,
      });
      const wMesh = new THREE.Mesh(wGeom, wMat);
      wMesh.receiveShadow = true;
      wMesh.castShadow = true;
      this.group.add(wMesh);
      return;
    }

    // 第 5 關屏鵝公路：靠海側採用粗糙多孔風化石質混凝土紐澤西護欄＋金屬接縫鹽蝕鏽件
    if (isPinge) {
      const jerseyPos = [];
      const jerseyUvs = [];
      const jerseyIdx = [];
      let vOff = 0;
      const secPts = [
        [railOffset - 0.16, -0.08, 0.0],
        [railOffset - 0.14, 0.24, 0.25],
        [railOffset - 0.06, 0.82, 0.50],
        [railOffset + 0.12, 0.82, 0.62],
        [railOffset + 0.22, 0.24, 0.85],
        [railOffset + 0.24, -0.08, 1.0],
      ];
      const cols = secPts.length;
      for (let i = 0; i <= N; i++) {
        const s = this.samples[i];
        const u = s.s / 4.5;
        for (let c = 0; c < cols; c++) {
          const p = s.position
            .clone()
            .addScaledVector(s.right, secPts[c][0])
            .addScaledVector(s.up, secPts[c][1]);
          jerseyPos.push(p.x, p.y, p.z);
          jerseyUvs.push(u, secPts[c][2]);
        }
        if (i < N) {
          for (let c = 0; c < cols - 1; c++) {
            const a = vOff + i * cols + c;
            const b = a + 1;
            const d = a + cols;
            const e = d + 1;
            jerseyIdx.push(a, b, d, b, e, d);
          }
        }
      }
      const jGeom = new THREE.BufferGeometry();
      jGeom.setAttribute('position', new THREE.Float32BufferAttribute(jerseyPos, 3));
      jGeom.setAttribute('uv', new THREE.Float32BufferAttribute(jerseyUvs, 2));
      jGeom.setIndex(jerseyIdx);
      jGeom.computeVertexNormals();

      const porousConcretePBR = createPorousCoastalConcretePBRMaps();
      const jMat = new THREE.MeshStandardMaterial({
        map: porousConcretePBR.map,
        bumpMap: porousConcretePBR.bumpMap,
        bumpScale: 0.075,
        roughness: 0.96,
        metalness: 0.02,
      });
      const jMesh = new THREE.Mesh(jGeom, jMat);
      jMesh.receiveShadow = true;
      jMesh.castShadow = true;
      this.group.add(jMesh);

      // 靠山側低矮風化水泥路緣
      const curbPos = [];
      const curbUvs = [];
      const curbIdx = [];
      for (let i = 0; i <= N; i++) {
        const s = this.samples[i];
        const u = s.s / 4.5;
        const p0 = s.position.clone().addScaledVector(s.right, -railOffset).addScaledVector(s.up, -0.08);
        const p1 = s.position.clone().addScaledVector(s.right, -railOffset).addScaledVector(s.up, 0.28);
        const p2 = s.position.clone().addScaledVector(s.right, -(railOffset + 0.24)).addScaledVector(s.up, 0.28);
        curbPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        curbUvs.push(u, 0, u, 0.5, u, 1);
        if (i < N) {
          const a = i * 3;
          curbIdx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
          curbIdx.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
        }
      }
      const cGeom = new THREE.BufferGeometry();
      cGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
      cGeom.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
      cGeom.setIndex(curbIdx);
      cGeom.computeVertexNormals();
      const cMesh = new THREE.Mesh(cGeom, jMat);
      cMesh.receiveShadow = true;
      this.group.add(cMesh);

      // 護欄接縫處海鹽鏽蝕金屬箍件＋頂端橘色反光導標（InstancedMesh）
      const reflStep = 6;
      const reflCount = Math.floor(N / reflStep);
      const saltRustPBR = createSeaSaltRustMetalPBRMaps();
      const jointInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.46, 0.88, 0.14),
        new THREE.MeshStandardMaterial({
          map: saltRustPBR.map,
          roughnessMap: saltRustPBR.roughnessMap,
          roughness: 1.0,
          metalness: 0.62,
          envMapIntensity: 1.1,
        }),
        reflCount
      );
      const reflInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
        reflCount
      );
      const dummy = new THREE.Object3D();
      let rIdx = 0;
      for (let i = 0; i < N && rIdx < reflCount; i += reflStep) {
        const s = this.samples[i];
        const yaw = Math.atan2(s.forward.x, s.forward.z);
        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, railOffset + 0.04)
          .addScaledVector(s.up, 0.39);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        jointInst.setMatrixAt(rIdx, dummy.matrix);

        dummy.position
          .copy(s.position)
          .addScaledVector(s.right, railOffset + 0.03)
          .addScaledVector(s.up, 0.89);
        dummy.updateMatrix();
        reflInst.setMatrixAt(rIdx++, dummy.matrix);
      }
      jointInst.instanceMatrix.needsUpdate = true;
      reflInst.instanceMatrix.needsUpdate = true;
      this.group.add(jointInst, reflInst);
      return;
    }

    const railPos = [];
    const railUvs = [];
    const railIdx = [];
    let vOffset = 0;

    for (const side of [-1, 1]) {
      const base = vOffset;
      for (let i = 0; i <= N; i++) {
        const s = this.samples[i];
        const pBot = s.position
          .clone()
          .addScaledVector(s.right, side * railOffset)
          .addScaledVector(s.up, railBottom);
        const pTop = s.position
          .clone()
          .addScaledVector(s.right, side * railOffset)
          .addScaledVector(s.up, railTop);

        railPos.push(pBot.x, pBot.y, pBot.z, pTop.x, pTop.y, pTop.z);
        const u = s.s / 4.5;
        railUvs.push(u, 0, u, 1);
        if (i < N) {
          const a = base + i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          railIdx.push(a, c, b, b, c, d);
          railIdx.push(a, b, c, b, d, c);
        }
      }
      vOffset += (N + 1) * 2;
    }

    const railGeom = new THREE.BufferGeometry();
    railGeom.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
    railGeom.setAttribute('uv', new THREE.Float32BufferAttribute(railUvs, 2));
    railGeom.setIndex(railIdx);
    railGeom.computeVertexNormals();

    const railPBR = isBeiyi
      ? createWeatheredGuardrailPBRMaps()
      : this.stage.id === 'tai3'
        ? createDustyGuardrailMetalPBRMaps()
        : null;
    const railMat = railPBR
      ? new THREE.MeshStandardMaterial({
          map: railPBR.map,
          roughnessMap: railPBR.roughnessMap,
          roughness: 1.0,
          metalness: 0.54,
          envMapIntensity: 1.05,
        })
      : new THREE.MeshStandardMaterial({
          color: this.stage.features.night ? 0x64748b : 0xd0d7df,
          roughness: 0.48,
          metalness: 0.42,
        });
    if (isBeiyi) {
      this._attachBeiyiDappledShadows(railMat, 0.50);
    }
    const railMesh = new THREE.Mesh(railGeom, railMat);
    railMesh.castShadow = isBeiyi;
    railMesh.receiveShadow = true;
    this.group.add(railMesh);

    // 北宜公路專屬：護欄底部風化水泥基座矮牆（帶底部水漬、刮擦痕與邊角髒污 PBR！）
    if (isBeiyi) {
      const curbPos = [];
      const curbUvs = [];
      const curbIdx = [];
      let cOff = 0;
      for (const side of [-1, 1]) {
        const base = cOff;
        for (let i = 0; i <= N; i++) {
          const s = this.samples[i];
          const pBot = s.position.clone().addScaledVector(s.right, side * (railOffset - 0.04)).addScaledVector(s.up, -0.05);
          const pTop = s.position.clone().addScaledVector(s.right, side * (railOffset - 0.04)).addScaledVector(s.up, 0.40);
          curbPos.push(pBot.x, pBot.y, pBot.z, pTop.x, pTop.y, pTop.z);
          const u = s.s / 5.0;
          curbUvs.push(u, 0, u, 1);
          if (i < N) {
            const a = base + i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            curbIdx.push(a, c, b, b, c, d, a, b, c, b, d, c);
          }
        }
        cOff += (N + 1) * 2;
      }
      const curbGeom = new THREE.BufferGeometry();
      curbGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
      curbGeom.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
      curbGeom.setIndex(curbIdx);
      curbGeom.computeVertexNormals();
      const curbPBR = createWeatheredConcretePBRMaps();
      const curbMat = new THREE.MeshStandardMaterial({
        map: curbPBR.map,
        bumpMap: curbPBR.bumpMap,
        bumpScale: 0.045,
        roughness: 0.92,
        metalness: 0.03,
      });
      this._attachBeiyiDappledShadows(curbMat, 0.56);
      const curbMesh = new THREE.Mesh(curbGeom, curbMat);
      curbMesh.castShadow = true;
      curbMesh.receiveShadow = true;
      this.group.add(curbMesh);
    }

    const postStep = this.stage.features.catEyes ? 3 : 4;
    const isCatEyes = Boolean(this.stage.features.catEyes);

    // 若已載入 Sculta H 型鍍鋅護欄立柱 GLB（且非蘇花夜路雙色貓眼石模式），以 GPU InstancedMesh 批次生成
    if (!isCatEyes && ASSETS.has('guardrail_post')) {
      const matrices = [];
      const dummy = new THREE.Object3D();
      for (let i = 0; i < N; i += postStep) {
        const s = this.samples[i];
        const yaw = Math.atan2(s.forward.x, s.forward.z);
        for (const side of [-1, 1]) {
          const p = s.position.clone().addScaledVector(s.right, side * (railOffset + 0.06));
          dummy.position.copy(p);
          dummy.rotation.set(0, yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2), 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());
        }
      }
      const instGroup = ASSETS.createInstancedGroup('guardrail_post', matrices, isBeiyi);
      if (instGroup) {
        if (isBeiyi) {
          instGroup.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
        }
        this.group.add(instGroup);
        return;
      }
    }

    const postCount = Math.floor(N / postStep) * 2;
    const postGeom = new THREE.BoxGeometry(0.14, 0.92, 0.14);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x6b7280 });
    const postInst = new THREE.InstancedMesh(postGeom, postMat, postCount);

    // 蘇花夜路使用超顯眼發光雙色貓眼石反光導標！
    const reflGeom = isCatEyes
      ? new THREE.BoxGeometry(0.24, 0.24, 0.14)
      : new THREE.BoxGeometry(0.16, 0.16, 0.08);
    const reflMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const reflInst = new THREE.InstancedMesh(reflGeom, reflMat, postCount);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    for (let i = 0; i < N; i += postStep) {
      const s = this.samples[i];
      const yaw = Math.atan2(s.forward.x, s.forward.z);
      for (const side of [-1, 1]) {
        if (idx >= postCount) break;
        const p = s.position
          .clone()
          .addScaledVector(s.right, side * (railOffset + 0.05))
          .addScaledVector(s.up, 0.45);
        dummy.position.copy(p);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(p).addScaledVector(s.up, 0.48);
        dummy.updateMatrix();
        reflInst.setMatrixAt(idx, dummy.matrix);

        if (isCatEyes) {
          // 蘇花貓眼石：左側金黃亮光、右側赤紅亮光
          color.setHex(side < 0 ? 0xfef08a : 0xff4d4f);
        } else {
          color.setHex(0xf97316);
        }
        reflInst.setColorAt(idx, color);
        idx++;
      }
    }
    postInst.instanceMatrix.needsUpdate = true;
    reflInst.instanceMatrix.needsUpdate = true;
    reflInst.instanceColor.needsUpdate = true;
    this.group.add(postInst, reflInst);
  }

  _buildTerrain() {
    const N = this.sampleCount;
    const step = 2;
    const halfW = this.roadWidth * 0.5;
    const isPinge = this.stage.id === 'pinge';
    const isWuling = this.stage.id === 'wuling';
    const isSuhua = this.stage.id === 'suhua';
    const isZhongheng = this.stage.id === 'zhongheng';
    const isTai3 = this.stage.id === 'tai3';

    const leftProfile = isTai3
      ? [
          { d: -(halfW - 0.05), h: -0.22 },
          { d: -(halfW + 6.2), h: 1.4 },
          { d: -(halfW + 17.5), h: 5.6 },
          { d: -(halfW + 38.0), h: 13.5 },
        ]
      : isZhongheng
      ? [
          { d: -(halfW - 0.05), h: -0.22 },
          { d: -(halfW + 3.6), h: 8.8 },
          { d: -(halfW + 12.0), h: 22.5 },
          { d: -(halfW + 30.0), h: 38.0 },
        ]
      : isSuhua
        ? [
            { d: -(halfW - 0.05), h: -0.22 },
            { d: -(halfW + 4.2), h: 6.5 },
            { d: -(halfW + 13.5), h: 18.5 },
            { d: -(halfW + 32.0), h: 34.0 },
          ]
        : isWuling
          ? [
              { d: -(halfW - 0.05), h: -0.22 },
              { d: -(halfW + 4.8), h: 4.6 },
              { d: -(halfW + 14.5), h: 14.5 },
              { d: -(halfW + 34.0), h: 28.0 },
            ]
          : isPinge
            ? [
                { d: -(halfW - 0.05), h: -0.22 },
                { d: -(halfW + 6.5), h: 1.4 },
                { d: -(halfW + 17.5), h: 6.2 },
                { d: -(halfW + 38.0), h: 15.5 },
              ]
            : [
                { d: -(halfW - 0.05), h: -0.22 },
                { d: -(halfW + 5.5), h: 1.8 },
                { d: -(halfW + 16.0), h: 8.5 },
                { d: -(halfW + 36.0), h: 21.0 },
              ];
    const rightProfile = isTai3
      ? [
          { d: halfW - 0.05, h: -0.22 },
          { d: halfW + 6.2, h: -1.1 },
          { d: halfW + 18.0, h: -4.6 },
          { d: halfW + 40.0, h: -9.5 },
        ]
      : isZhongheng
      ? [
          { d: halfW - 0.05, h: -0.22 },
          { d: halfW + 4.0, h: -5.5 },
          { d: halfW + 12.5, h: -17.5 },
          { d: halfW + 24.0, h: -30.0 },
        ]
      : isSuhua
        ? [
            { d: halfW - 0.05, h: -0.22 },
            { d: halfW + 4.5, h: -3.8 },
            { d: halfW + 14.0, h: -14.5 },
            { d: halfW + 26.0, h: -26.0 },
          ]
        : isWuling
          ? [
              { d: halfW - 0.05, h: -0.22 },
              { d: halfW + 5.5, h: -1.8 },
              { d: halfW + 17.5, h: -9.5 },
              { d: halfW + 38.0, h: -22.5 },
            ]
          : isPinge
            ? [
                { d: halfW - 0.05, h: -0.22 },
                { d: halfW + 6.2, h: -0.58 },
                { d: halfW + 14.5, h: -2.85 },
                { d: halfW + 24.0, h: -4.65 },
              ]
            : [
                { d: halfW - 0.05, h: -0.22 },
                { d: halfW + 5.5, h: -2.4 },
                { d: halfW + 18.0, h: -10.5 },
                { d: halfW + 42.0, h: -22.0 },
              ];

    const isCoastal = isPinge || isSuhua;
    const isAlpine = isWuling;

    const buildStrip = (profile, baseColorHex, flipWinding, oceanSide = false) => {
      const positions = [];
      const uvs = [];
      const colors = [];
      const indices = [];
      const cols = profile.length;
      const rows = Math.floor(N / step);
      const baseColor = new THREE.Color(baseColorHex);
      const rockColor = new THREE.Color(isPinge && oceanSide ? 0xd6c6a5 : isAlpine ? 0x52575e : 0x6d7569);
      const lushColor = new THREE.Color(
        isPinge && oceanSide ? 0xc2b28f : oceanSide ? 0x0284c7 : isAlpine ? 0x454e45 : 0x3f7d44
      );

      for (let r = 0; r <= rows; r++) {
        const sIdx = Math.min(r * step, N);
        const s = this.samples[sIdx];
        const sideSign = profile[0].d < 0 ? -1 : 1;
        // 若此側位於彎道內側，依曲率半徑動態收斂最大外擴寬度，數學上徹底杜絕山壁網格翻折切穿車道！
        const isInnerSide = (sideSign < 0 && s.curvature < -0.002) || (sideSign > 0 && s.curvature > 0.002);
        const maxRadius = isInnerSide ? Math.max(4.5, 0.62 / Math.abs(s.curvature) - halfW) : 45.0;
        const maxProfSpan = Math.abs(profile[cols - 1].d) - halfW;
        const spanScale = isPinge && oceanSide ? 1.0 : Math.min(1.0, maxRadius / Math.max(1.0, maxProfSpan));

        for (let c = 0; c < cols; c++) {
          const prof = profile[c];
          const extraD = c === 0 ? 0 : (Math.abs(prof.d) - halfW) * spanScale;
          const actualD = c === 0 ? prof.d : sideSign * (halfW + extraD);
          const noise =
            c === 0
              ? 0
              : isTai3
                ? (Math.sin(s.s * 0.026 + c * 1.4) * 1.4 * c +
                    Math.cos(s.s * 0.015 - c * 0.8) * 1.0 * c) *
                  spanScale
                : isZhongheng
                ? (Math.sin(s.s * 0.042 + c * 2.0) * 2.0 * c +
                    Math.cos(s.s * 0.025 - c * 1.3) * 1.5 * c) *
                  spanScale
                : isSuhua
                  ? (Math.sin(s.s * 0.038 + c * 1.9) * 2.1 * c +
                      Math.cos(s.s * 0.022 - c * 1.2) * 1.5 * c) *
                    spanScale
                  : isWuling
                    ? (Math.sin(s.s * 0.036 + c * 1.8) * 1.9 * c +
                        Math.cos(s.s * 0.021 - c * 1.1) * 1.4 * c) *
                      spanScale
                    : isPinge
                      ? (Math.sin(s.s * 0.028 + c * 1.5) * 1.6 * c +
                          Math.cos(s.s * 0.015 - c * 0.85) * 1.1 * c) *
                        (oceanSide ? 0.32 : 1.0) *
                        spanScale
                      : (Math.sin(s.s * 0.032 + c * 1.7) * 2.2 * c +
                          Math.cos(s.s * 0.017 - c * 0.9) * 1.6 * c) *
                        spanScale;

          const p = s.position
            .clone()
            .addScaledVector(s.right, actualD)
            .add(new THREE.Vector3(0, prof.h * (c === 0 ? 1 : spanScale) + noise, 0));

          // 雙重防切穿保護：若地形外擴頂點仍落入鄰近車道範圍，壓低至該路面下方
          if (c >= 1) {
            const safeSq = (halfW + 1.6) * (halfW + 1.6);
            const jStart = Math.max(0, sIdx - 85);
            const jEnd = Math.min(N, sIdx + 85);
            for (let j = jStart; j <= jEnd; j += 2) {
              if (j === sIdx) continue;
              const rp = this.samples[j].position;
              const dx = p.x - rp.x;
              const dz = p.z - rp.z;
              if (dx * dx + dz * dz < safeSq && p.y > rp.y - 0.65) {
                p.y = rp.y - 0.65;
              }
            }
          }

          positions.push(p.x, p.y, p.z);
          uvs.push(s.s / 24.0, c / Math.max(1, cols - 1));

          const col = baseColor.clone();
          if (c === 1) col.lerp(rockColor, 0.35);
          if (c >= 2) col.lerp(lushColor, oceanSide ? 0.72 : 0.45);
          colors.push(col.r, col.g, col.b);
        }

        if (r < rows) {
          for (let c = 0; c < cols - 1; c++) {
            const a = r * cols + c;
            const b = a + 1;
            const d = (r + 1) * cols + c;
            const e = d + 1;
            if (flipWinding) {
              indices.push(a, d, b, b, d, e);
            } else {
              indices.push(a, b, d, b, e, d);
            }
          }
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geom.setIndex(indices);
      geom.computeVertexNormals();

      const hillsideTex = this.stage.id === 'beiyi' || isTai3 ? createHillsideDetailTexture() : null;
      const alpineCliffPBR = isWuling ? createAlpineRockCliffPBRMaps() : null;
      const suhuaCliffPBR = isSuhua ? createSuhuaMarbleShalePBRMaps() : null;
      const zhonghengRockPBR = isZhongheng ? createZhonghengWetGorgeRockPBRMaps() : null;
      const mat = zhonghengRockPBR
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            map: zhonghengRockPBR.map,
            bumpMap: zhonghengRockPBR.bumpMap,
            bumpScale: 0.14,
            roughnessMap: zhonghengRockPBR.roughnessMap,
            roughness: 1.0,
            metalness: 0.05,
            envMapIntensity: 0.85,
            flatShading: true,
            side: THREE.DoubleSide,
          })
        : suhuaCliffPBR
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            map: suhuaCliffPBR.map,
            bumpMap: suhuaCliffPBR.bumpMap,
            bumpScale: 0.15,
            roughness: 0.96, // 高粗糙度吸光岩壁，絕非發亮黑色塑膠
            metalness: 0.02,
            flatShading: true,
            side: THREE.DoubleSide,
          })
        : alpineCliffPBR
          ? new THREE.MeshStandardMaterial({
              vertexColors: true,
              map: alpineCliffPBR.map,
              bumpMap: alpineCliffPBR.bumpMap,
              bumpScale: 0.14,
              roughness: 0.93,
              metalness: 0.03,
              flatShading: true,
              side: THREE.DoubleSide,
            })
          : hillsideTex
            ? new THREE.MeshStandardMaterial({
                vertexColors: true,
                map: hillsideTex,
                roughness: 0.94,
                metalness: 0.02,
                flatShading: true,
                side: THREE.DoubleSide,
              })
            : new THREE.MeshLambertMaterial({
                vertexColors: true,
                flatShading: true,
                side: THREE.DoubleSide,
              });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    const leftBase = isTai3 ? 0x4b6a3b : isZhongheng ? 0x353c45 : isWuling ? 0x625d56 : this.stage.features.night ? 0x1e293b : isPinge ? 0x5c9448 : 0x4c8c4a;
    const rightBase = isTai3 ? 0x436238 : isZhongheng ? 0x2b363e : this.stage.features.night ? 0x0f172a : isWuling ? 0x5a6550 : isPinge ? 0x9ca38c : isCoastal ? 0x2f855a : 0x3b7340;
    buildStrip(leftProfile, leftBase, true, false);
    buildStrip(rightProfile, rightBase, false, isPinge);

    // 第 5 關屏鵝公路：靠海側廣闊濱海海面（近岸青綠 → 遠海深藍漸層＋受強風吹拂細碎波紋與波峰銳利反光）
    if (isPinge) {
      const seaGeom = new THREE.PlaneGeometry(1600, 1800, 48, 36);
      seaGeom.rotateX(-Math.PI / 2);

      // 依離岸距離（+X 方向往外海）寫入青綠 → 湛藍 → 深海藍頂點漸層色
      const posAttr = seaGeom.attributes.position;
      const vColors = new Float32Array(posAttr.count * 3);
      const cShallow = new THREE.Color(0x14b8a6); // 近岸青綠
      const cMid = new THREE.Color(0x0284c7);     // 中海湛藍
      const cDeep = new THREE.Color(0x082f49);    // 遠洋深藍
      const tmpC = new THREE.Color();
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + 540; // 世界 X（公路約在 x=0..300，愈往 +X 愈外海）
        const t = THREE.MathUtils.clamp((wx - 80) / 520, 0, 1);
        if (t < 0.35) {
          tmpC.copy(cShallow).lerp(cMid, t / 0.35);
        } else {
          tmpC.copy(cMid).lerp(cDeep, (t - 0.35) / 0.65);
        }
        vColors[i * 3] = tmpC.r;
        vColors[i * 3 + 1] = tmpC.g;
        vColors[i * 3 + 2] = tmpC.b;
      }
      seaGeom.setAttribute('color', new THREE.BufferAttribute(vColors, 3));

      const oceanPBR = createCoastalOceanPBRMaps();
      this.pingeOceanMaps = oceanPBR;
      const seaMat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        map: oceanPBR.map,
        bumpMap: oceanPBR.bumpMap,
        bumpScale: 0.32,
        roughnessMap: oceanPBR.roughnessMap,
        roughness: 1.0, // 由 roughnessMap 控制：波谷微霧、波峰 0.09 銳利反光！
        metalness: 0.14,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.65,
      });
      const seaMesh = new THREE.Mesh(seaGeom, seaMat);
      seaMesh.position.set(540, -3.15, -560);
      seaMesh.name = 'PingeOceanSurface';
      this.group.add(seaMesh);

      // 海岸線與消波塊周邊「反覆拍打的白色浪花帶」（單一 ShaderMaterial 網格，零每幀配置）
      const surfPos = [];
      const surfUvs = [];
      const surfIdx = [];
      const surfStep = 2;
      const surfRows = Math.floor(N / surfStep);
      for (let r = 0; r <= surfRows; r++) {
        const sIdx = Math.min(r * surfStep, N);
        const s = this.samples[sIdx];
        const innerPt = s.position.clone().addScaledVector(s.right, halfW + 10.2);
        const outerPt = s.position.clone().addScaledVector(s.right, halfW + 30.5);
        innerPt.y = -3.05;
        outerPt.y = -3.07;
        surfPos.push(innerPt.x, innerPt.y, innerPt.z, outerPt.x, outerPt.y, outerPt.z);
        const v = s.s / 18.0;
        surfUvs.push(0, v, 1, v);
        if (r < surfRows) {
          const a = r * 2;
          surfIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const surfGeom = new THREE.BufferGeometry();
      surfGeom.setAttribute('position', new THREE.Float32BufferAttribute(surfPos, 3));
      surfGeom.setAttribute('uv', new THREE.Float32BufferAttribute(surfUvs, 2));
      surfGeom.setIndex(surfIdx);

      const surfMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uWindTime: this.pingeWindUniforms.uWindTime,
          uWindStrength: this.pingeWindUniforms.uWindStrength,
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uWindTime;
          uniform float uWindStrength;
          varying vec2 vUv;
          void main() {
            // vUv.x = 0 緊貼消波塊岸邊, vUv.x = 1 往外海
            float t = uWindTime;
            float along = vUv.y;
            float wobble = sin(along * 2.4 + t * 0.9) * 0.06 + cos(along * 5.1 - t * 1.3) * 0.035;

            // 兩道反覆往岸邊（vUv.x -> 0）湧進拍打的白浪線
            float wave1Pos = fract(-t * 0.28 + 0.15 * sin(along * 1.2));
            float wave2Pos = fract(-t * 0.28 + 0.52 + 0.12 * cos(along * 1.6));

            float d1 = abs(vUv.x - (wave1Pos * 0.85 + wobble));
            float d2 = abs(vUv.x - (wave2Pos * 0.85 - wobble));

            float crest1 = smoothstep(0.11, 0.015, d1) * (1.0 - wave1Pos * 0.55);
            float crest2 = smoothstep(0.095, 0.015, d2) * (1.0 - wave2Pos * 0.55);

            // 緊貼消波塊水際線的常駐碎白泡沫
            float shoreFoam = smoothstep(0.28, 0.02, vUv.x + wobble * 0.8) * (0.55 + 0.35 * sin(t * 2.6 + along * 3.8));
            // 細碎泡沫噪點紋理
            float lace = 0.65 + 0.35 * sin(along * 18.0 + vUv.x * 26.0 + t * 2.2) * cos(along * 11.0 - vUv.x * 19.0);

            float foam = clamp((crest1 + crest2 * 0.85 + shoreFoam * 0.9) * lace, 0.0, 1.0);
            float edgeFade = smoothstep(1.0, 0.72, vUv.x) * smoothstep(0.0, 0.04, vUv.x);
            float alpha = foam * edgeFade * (0.58 + uWindStrength * 0.24);
            if (alpha < 0.02) discard;
            gl_FragColor = vec4(0.95, 0.98, 1.0, alpha);
          }
        `,
      });
      const surfMesh = new THREE.Mesh(surfGeom, surfMat);
      surfMesh.renderOrder = 2;
      this.group.add(surfMesh);
    }

    // 第 3 關蘇花夜路：斷崖下方深邃太平洋夜海＋冷藍月光細碎波紋（讓玩家清楚意識到右側為深海懸崖）
    if (isSuhua) {
      const pacGeom = new THREE.PlaneGeometry(1800, 2000, 1, 1);
      pacGeom.rotateX(-Math.PI / 2);
      const pacMat = new THREE.ShaderMaterial({
        uniforms: {
          uNightTime: this.suhuaOceanUniforms.uNightTime,
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uNightTime;
          varying vec3 vWorldPos;
          void main() {
            vec2 p = vWorldPos.xz * 0.08;
            float t = uNightTime;
            float w1 = sin(p.x * 2.6 + t * 0.85 + cos(p.y * 1.9 - t * 0.6)) * 0.5 + 0.5;
            float w2 = cos(p.x * 5.2 - p.y * 3.8 + t * 1.35) * 0.5 + 0.5;
            float glint = pow(w1 * w2, 4.5);
            // 極深午夜藍底色＋冷藍銀白細碎月光波紋
            vec3 baseSea = vec3(0.025, 0.068, 0.125);
            vec3 moonGlint = vec3(0.45, 0.68, 0.92) * glint * 0.85;
            gl_FragColor = vec4(baseSea + moonGlint, 1.0);
          }
        `,
      });
      const pacMesh = new THREE.Mesh(pacGeom, pacMat);
      pacMesh.position.set(620, -18.5, -560);
      pacMesh.name = 'SuhuaPacificOcean';
      this.group.add(pacMesh);
    }

    // 第 2 關中橫：溪谷深處半透明灰藍雲霧層＋對岸高聳峽谷遠山剪影
    if (isZhongheng) {
      const gorgeMistGeom = new THREE.PlaneGeometry(1600, 1800, 1, 1);
      gorgeMistGeom.rotateX(-Math.PI / 2);
      const gorgeMistMat = new THREE.MeshBasicMaterial({
        color: 0x3b4d5e,
        transparent: true,
        opacity: 0.72,
      });
      const gorgeMistMesh = new THREE.Mesh(gorgeMistGeom, gorgeMistMat);
      gorgeMistMesh.position.set(500, -19.5, -560);
      this.group.add(gorgeMistMesh);
    }

    // 遠景山脈剪影（第 6 關北宜、第 5 關屏鵝與第 3 關蘇花各有專屬景觀）
    if (this.stage.id !== 'beiyi' && !isPinge && !isSuhua) {
      const mountainMat = new THREE.MeshLambertMaterial({
        color: this.stage.features.night ? 0x0f172a : isAlpine ? 0x94a3b8 : 0x5c7f7c,
        flatShading: true,
      });
      const peaks = [
        [180, -35, -140, 140, 110],
        [480, -40, -360, 180, 145],
        [620, -45, -720, 210, 160],
        [160, -40, -960, 175, 130],
        [-140, -35, -520, 165, 125],
        [560, -38, -1180, 190, 140],
      ];
      peaks.forEach(([x, y, z, r, h]) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mountainMat);
        cone.position.set(x, y + h * 0.45, z);
        cone.rotation.y = x * 0.01;
        this.group.add(cone);
      });
    }
  }

  _buildStartAndFinishGates() {
    const startFrame = this.sampleRoadAt(0.012);
    const lineGeom = new THREE.PlaneGeometry(this.roadWidth - 0.8, 2.2);
    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = 256;
    lineCanvas.height = 64;
    const lctx = lineCanvas.getContext('2d');
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 12; c++) {
        lctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#1f2937';
        lctx.fillRect(c * (256 / 12), r * 32, 256 / 12, 32);
      }
    }
    const checkTex = new THREE.CanvasTexture(lineCanvas);
    checkTex.colorSpace = THREE.SRGBColorSpace;
    const checkMat = new THREE.MeshBasicMaterial({
      map: checkTex,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const placeChecker = (frame) => {
      const m = new THREE.Mesh(lineGeom, checkMat);
      m.position.copy(frame.position).addScaledVector(frame.up, 0.03);
      const basis = new THREE.Matrix4().makeBasis(frame.right, frame.forward, frame.up);
      m.setRotationFromMatrix(basis);
      this.group.add(m);
    };
    placeChecker(startFrame);

    const fin = this.sampleRoadAt(this.finishT);
    placeChecker(fin);

    const archGroup = new THREE.Group();
    archGroup.position.copy(fin.position);
    archGroup.rotation.y = Math.atan2(fin.forward.x, fin.forward.z);

    const pillarMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const halfSpan = this.roadWidth * 0.5 + 0.65;

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 7.6, 0.75), pillarMat);
      pillar.position.set(side * halfSpan, 3.8, 0);
      pillar.castShadow = true;
      archGroup.add(pillar);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.8), whiteMat);
      stripe.position.set(side * halfSpan, 2.2, 0);
      archGroup.add(stripe);
    }

    const bannerTex = createBannerTexture(
      `${this.stage.shield} 終點站`,
      `${this.stage.shortName}・送貨成功！`
    );
    const bannerWidth = halfSpan * 2 + 1.2;
    const bannerGeom = new THREE.BoxGeometry(bannerWidth, 2.2, 0.55);
    const sideMat = new THREE.MeshLambertMaterial({ color: 0x0b5394 });
    // 使用受光照與低亮度限制的 MeshLambertMaterial，避免被夜間 Bloom 光暈過曝糊掉文字！
    const frontMat = new THREE.MeshLambertMaterial({
      map: bannerTex,
      emissive: 0x1e293b,
      emissiveMap: bannerTex,
      emissiveIntensity: this.stage.features.night ? 0.58 : 0.15,
    });
    const bannerMesh = new THREE.Mesh(bannerGeom, [
      sideMat, sideMat, sideMat, sideMat, frontMat, frontMat,
    ]);
    bannerMesh.position.set(0, 6.7, 0);
    archGroup.add(bannerMesh);

    this.group.add(archGroup);
  }

  _buildRoadsideProps() {
    const rightTex = createChevronTexture(1);
    const leftTex = createChevronTexture(-1);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
    const woodPoleMat = new THREE.MeshLambertMaterial({ color: 0x6b5b4b });
    const mirrorRimMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
    const mirrorFaceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.15 });

    const signGeom = new THREE.BoxGeometry(1.1, 1.1, 0.12);
    const signPoleGeom = new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6);

    const chevronMatrices = [];
    const poleMatrices = [];
    const mirrorMatrices = [];
    const dummy = new THREE.Object3D();

    for (let i = 15; i < this.sampleCount - 25; i += 7) {
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.0115) continue;

      const isRightTurn = s.curvature > 0;
      const outerSide = isRightTurn ? -1 : 1;
      const pos = s.position.clone().addScaledVector(s.right, outerSide * (this.guardrailOffset + 0.75));
      const yaw = Math.atan2(s.forward.x, s.forward.z);

      if (ASSETS.has('chevron_sign')) {
        dummy.position.copy(pos);
        // Sculta 箭頭預設朝右 >，左彎旋轉 180 度變 <
        dummy.rotation.set(0, yaw + (isRightTurn ? Math.PI : 0), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        chevronMatrices.push(dummy.matrix.clone());
        continue;
      }

      const holder = new THREE.Group();
      holder.position.copy(pos);
      holder.rotation.y = yaw;

      const pole = new THREE.Mesh(signPoleGeom, poleMat);
      pole.position.y = 1.05;
      holder.add(pole);

      const faceMat = new THREE.MeshBasicMaterial({ map: isRightTurn ? rightTex : leftTex });
      const backMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
      const sign = new THREE.Mesh(signGeom, [backMat, backMat, backMat, backMat, faceMat, faceMat]);
      sign.position.y = 2.05;
      holder.add(sign);

      this.group.add(holder);
    }

    if (chevronMatrices.length > 0) {
      const inst = ASSETS.createInstancedGroup('chevron_sign', chevronMatrices, false);
      if (inst) this.group.add(inst);
    }

    const utilityPoleGeom = new THREE.CylinderGeometry(0.14, 0.2, 8.2, 6);
    const crossArmGeom = new THREE.BoxGeometry(1.8, 0.14, 0.14);

    for (let i = 18; i < this.sampleCount - 20; i += 24) {
      const s = this.samples[i];
      const pos = s.position.clone().addScaledVector(s.right, -(this.guardrailOffset + 1.4));
      const yaw = Math.atan2(s.forward.x, s.forward.z);

      if (ASSETS.has('utility_pole')) {
        dummy.position.copy(pos);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        poleMatrices.push(dummy.matrix.clone());
      } else {
        const poleGrp = new THREE.Group();
        poleGrp.position.copy(pos);
        poleGrp.rotation.y = yaw;

        const pole = new THREE.Mesh(utilityPoleGeom, woodPoleMat);
        pole.position.y = 4.0;
        poleGrp.add(pole);

        const arm = new THREE.Mesh(crossArmGeom, poleMat);
        arm.position.y = 7.4;
        poleGrp.add(arm);

        this.group.add(poleGrp);
      }

      if (Math.abs(s.curvature) > 0.012) {
        const mSide = s.curvature > 0 ? -1 : 1;
        const mPos = s.position.clone().addScaledVector(s.right, mSide * (this.guardrailOffset + 0.65));

        if (ASSETS.has('convex_mirror')) {
          dummy.position.copy(mPos);
          dummy.rotation.set(0, yaw + Math.PI, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          mirrorMatrices.push(dummy.matrix.clone());
          continue;
        }

        const mGrp = new THREE.Group();
        mGrp.position.copy(mPos);
        mGrp.rotation.y = yaw;

        const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 6), mirrorRimMat);
        mPole.position.y = 1.5;
        mGrp.add(mPole);

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 12), mirrorRimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 2.85;
        mGrp.add(rim);

        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 12), mirrorFaceMat);
        glass.rotation.x = Math.PI / 2;
        glass.position.y = 2.85;
        mGrp.add(glass);

        this.group.add(mGrp);
      }
    }

    if (poleMatrices.length > 0) {
      const inst = ASSETS.createInstancedGroup('utility_pole', poleMatrices, false);
      if (inst) this.group.add(inst);
    }
    if (mirrorMatrices.length > 0) {
      const inst = ASSETS.createInstancedGroup('convex_mirror', mirrorMatrices, false);
      if (inst) this.group.add(inst);
    }

    // === 台灣山道路燈＋一束束體積光錐＋自發光霓虹光暈（天黑／雷雨／濃霧關卡啟用！）===
    const needsStreetLights =
      this.stage.features.night || this.stage.features.rain || this.stage.features.denseFog;
    if (needsStreetLights) {
      this._buildStreetLightVolumetricBeams();
    }
  }

  /**
   * 在電線桿加裝台灣山路懸臂路燈：
   * - 高發光燈頭（觸發 UnrealBloomPass 柔和霓虹光暈）
   * - 一束一束的柔和漸層體積光錐（AdditiveBlending）
   * - 燈頭光暈 Sprite（往旁邊微微暈開）
   */
  _buildStreetLightVolumetricBeams() {
    const isNight = Boolean(this.stage.features.night);
    const beamTex = createVolumetricBeamTexture();
    const haloTex = createGlowHaloTexture();

    const armMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 });
    // 高 emissiveIntensity 讓路燈在天黑場景觸發真實 Bloom 霓虹光暈！
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff7d6,
      emissive: isNight ? 0xffb347 : 0xfde68a,
      emissiveIntensity: isNight ? 2.8 : 1.7,
      roughness: 0.15,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: isNight ? 0xffd27d : 0xfef3c7,
      transparent: true,
      opacity: isNight ? 0.34 : 0.20,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: isNight ? 0xffc86b : 0xfef08a,
      transparent: true,
      opacity: isNight ? 0.78 : 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const armGeom = new THREE.BoxGeometry(2.6, 0.10, 0.10);
    const headGeom = new THREE.BoxGeometry(0.62, 0.16, 0.34);
    const bulbGeom = new THREE.BoxGeometry(0.46, 0.08, 0.24);
    // 開放底面錐體作為空氣中的體積光束
    const coneGeom = new THREE.ConeGeometry(3.4, 7.6, 16, 1, true);
    coneGeom.translate(0, -3.8, 0);

    for (let i = 18; i < this.sampleCount - 20; i += 24) {
      const s = this.samples[i];
      const basePos = s.position.clone().addScaledVector(s.right, -(this.guardrailOffset + 1.4));
      const yaw = Math.atan2(s.forward.x, s.forward.z);

      const lampGrp = new THREE.Group();
      lampGrp.position.copy(basePos);
      lampGrp.rotation.y = yaw;

      // 向道路內側（局部 -X 即道路右側方向）伸出的路燈懸臂
      const arm = new THREE.Mesh(armGeom, armMat);
      arm.position.set(-1.3, 7.45, 0);
      lampGrp.add(arm);

      const head = new THREE.Mesh(headGeom, armMat);
      head.position.set(-2.45, 7.40, 0);
      lampGrp.add(head);

      const bulb = new THREE.Mesh(bulbGeom, bulbMat);
      bulb.position.set(-2.45, 7.30, 0);
      lampGrp.add(bulb);

      // 一束垂向路面的立體體積光錐（微微斜向車道中央）
      const beam = new THREE.Mesh(coneGeom, beamMat);
      beam.position.set(-2.45, 7.26, 0);
      beam.rotation.z = -0.14;
      lampGrp.add(beam);

      // 燈頭旁微微暈開的光暈 Sprite
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(-2.45, 7.26, 0);
      halo.scale.set(2.8, 2.8, 1);
      lampGrp.add(halo);

      this.group.add(lampGrp);
    }
  }

  _buildTreesAndScenery() {
    const placements = [];
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    for (let i = 6; i < this.sampleCount - 6; i += 3) {
      const s = this.samples[i];
      for (let k = 0; k < 2; k++) {
        const seed = i * 17 + k * 53;
        const side = k === 0 ? -1 : 1;
        // 屏鵝公路右側為海岸坡，限制椰子樹種在緊鄰公路的海岸防風林草坡（絕不種到海面上）
        const isCoastSeaSide = this.stage.treeType === 'palm' && side > 0;
        const distFromEdge = isCoastSeaSide
          ? 2.2 + rand(seed) * 3.4
          : 2.8 + rand(seed) * 18.0;
        const offset = side * (halfW + distFromEdge);
        const slopeH = side < 0 ? distFromEdge * 0.45 : -distFromEdge * 0.42;
        const pos = s.position
          .clone()
          .addScaledVector(s.right, offset)
          .add(new THREE.Vector3(0, slopeH - 0.5, 0));

        let tooClose = false;
        for (let j = Math.max(0, i - 35); j <= Math.min(this.sampleCount, i + 35); j += 5) {
          const rp = this.samples[j].position;
          const dx = pos.x - rp.x;
          const dz = pos.z - rp.z;
          if (dx * dx + dz * dz < (halfW + 2.4) * (halfW + 2.4)) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        placements.push({
          pos,
          scale: 0.75 + rand(seed + 7) * 0.9,
          rotY: rand(seed + 13) * Math.PI * 2,
          tint: rand(seed + 29),
        });
      }
    }

    const count = placements.length;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 屏鵝公路專屬：被落山風吹歪的 Bob 弧形椰子樹＋路旁芒草剪影
    if (this.stage.treeType === 'palm') {
      if (ASSETS.has('palm_tree')) {
        const palmMats = [];
        const grassGeom = new THREE.ConeGeometry(0.55, 2.1, 4);
        const grassMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true });
        const grassInst = new THREE.InstancedMesh(grassGeom, grassMat, count);

        placements.forEach((t, idx) => {
          dummy.position.set(t.pos.x, t.pos.y - 0.1, t.pos.z);
          dummy.rotation.set(0, t.rotY * 0.25, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          palmMats.push(dummy.matrix.clone());

          dummy.position.set(t.pos.x - 1.2, t.pos.y + 0.9, t.pos.z + 0.8);
          dummy.rotation.set(0, t.rotY, -0.65);
          dummy.scale.setScalar(0.8 + t.tint * 0.6);
          dummy.updateMatrix();
          grassInst.setMatrixAt(idx, dummy.matrix);
        });
        grassInst.instanceMatrix.needsUpdate = true;
        const palmInst = ASSETS.createInstancedGroup('palm_tree', palmMats, false);
        if (palmInst) {
          this.group.add(palmInst, grassInst);
          return;
        }
      }

      const trunkGeom = new THREE.CylinderGeometry(0.16, 0.28, 5.2, 5);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8d6e63 });
      const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, count);

      const frondGeom = new THREE.ConeGeometry(2.6, 1.3, 6);
      const frondMat = new THREE.MeshLambertMaterial({ color: 0x2e7d32, flatShading: true });
      const frondInst = new THREE.InstancedMesh(frondGeom, frondMat, count);

      // 路旁被吹歪的銀白芒草
      const grassGeom = new THREE.ConeGeometry(0.55, 2.1, 4);
      const grassMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true });
      const grassInst = new THREE.InstancedMesh(grassGeom, grassMat, count);

      placements.forEach((t, idx) => {
        // 明顯被落山風吹歪 24 度！
        dummy.position.set(t.pos.x, t.pos.y + 2.4 * t.scale, t.pos.z);
        dummy.rotation.set(0.12, t.rotY, -0.42);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.pos.x + 1.05 * t.scale, t.pos.y + 4.8 * t.scale, t.pos.z);
        dummy.rotation.set(0.25, t.rotY, -0.52);
        dummy.updateMatrix();
        frondInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.pos.x - 1.2, t.pos.y + 0.9, t.pos.z + 0.8);
        dummy.rotation.set(0, t.rotY, -0.65);
        dummy.scale.setScalar(0.8 + t.tint * 0.6);
        dummy.updateMatrix();
        grassInst.setMatrixAt(idx, dummy.matrix);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      frondInst.instanceMatrix.needsUpdate = true;
      grassInst.instanceMatrix.needsUpdate = true;
      this.group.add(trunkInst, frondInst, grassInst);
      return;
    }

    // 一般／高山針葉樹：優先使用 Bob 4 層錯落高山杉木 GLB 進行 GPU Instancing！
    if (ASSETS.has('pine_tree')) {
      const treeMats = placements.map((t) => {
        dummy.position.set(t.pos.x, t.pos.y - 0.15, t.pos.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
      const pineInst = ASSETS.createInstancedGroup('pine_tree', treeMats, false);
      if (pineInst) {
        this.group.add(pineInst);
        return;
      }
    }

    // 一般／高山針葉樹與闊葉樹（fallback）
    const trunkGeom = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4f3a });
    const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, count);

    const crown1Geom = new THREE.ConeGeometry(1.85, 3.8, 6);
    const crown2Geom = new THREE.ConeGeometry(1.35, 3.0, 6);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const crown1Inst = new THREE.InstancedMesh(crown1Geom, crownMat, count);
    const crown2Inst = new THREE.InstancedMesh(crown2Geom, crownMat, count);

    const palette =
      this.stage.treeType === 'alpine'
        ? [0x334155, 0x475569, 0x3b5249, 0x52695e]
        : [0x2d6a4f, 0x3a7d44, 0x40916c, 0x52796f, 0x4f772d];

    placements.forEach((t, idx) => {
      dummy.position.set(t.pos.x, t.pos.y + 1.1 * t.scale, t.pos.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.pos.x, t.pos.y + 3.4 * t.scale, t.pos.z);
      dummy.updateMatrix();
      crown1Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.pos.x, t.pos.y + 5.1 * t.scale, t.pos.z);
      dummy.rotation.set(0, t.rotY + 0.5, 0);
      dummy.updateMatrix();
      crown2Inst.setMatrixAt(idx, dummy.matrix);

      color.setHex(palette[Math.floor(t.tint * palette.length)]);
      crown1Inst.setColorAt(idx, color);
      crown2Inst.setColorAt(idx, color.clone().offsetHSL(0, 0.03, 0.05));
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    crown1Inst.instanceMatrix.needsUpdate = true;
    crown2Inst.instanceMatrix.needsUpdate = true;
    crown1Inst.instanceColor.needsUpdate = true;
    crown2Inst.instanceColor.needsUpdate = true;

    this.group.add(trunkInst, crown1Inst, crown2Inst);
  }

  /**
   * === 第 6 關：北宜公路專屬外側彎道高密度設施（全 InstancedMesh）===
   * 1. 外側急彎加強雙層波浪防撞護欄＋加密 H 型立柱（精準貼合彎道曲率與坡度）
   * 2. 黑黃斜紋彎道反光導標牌（InstancedMesh，對齊坡度與切線不浮空、不穿插）
   * 3. 轉角凸面鏡（InstancedMesh，置於彎道曲率頂點）
   * 4. 間歇分布的台電水泥電線桿（InstancedMesh，錯開導標與凸面鏡）
   */
  _buildBeiyiRoadsideProps() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const occupied = new Set(); // 記錄「side:sampleIdx」避免導標牌／凸面鏡／電線桿互相穿插

    const isSlotFree = (side, idx, minGap = 3) => {
      for (let d = -minGap; d <= minGap; d++) {
        if (occupied.has(`${side}:${idx + d}`)) return false;
      }
      return true;
    };
    const markSlot = (side, idx) => occupied.add(`${side}:${idx}`);

    // 1. 外側急彎第二層加強防撞波浪鋼板（留出清晰 14cm 鏤空縫隙，視覺一眼辨識雙層護欄）
    const extraRailPos = [];
    const extraRailIdx = [];
    let vBase = 0;
    for (let i = 10; i < N - 14; i++) {
      const s0 = this.samples[i];
      const s1 = this.samples[i + 1];
      if (Math.abs(s0.curvature) < 0.0065) continue;
      const outerSide = s0.curvature > 0 ? -1 : 1;

      const p0Bot = s0.position.clone().addScaledVector(s0.right, outerSide * railOffset).addScaledVector(s0.up, 0.98);
      const p0Top = s0.position.clone().addScaledVector(s0.right, outerSide * railOffset).addScaledVector(s0.up, 1.28);
      const p1Bot = s1.position.clone().addScaledVector(s1.right, outerSide * railOffset).addScaledVector(s1.up, 0.98);
      const p1Top = s1.position.clone().addScaledVector(s1.right, outerSide * railOffset).addScaledVector(s1.up, 1.28);

      extraRailPos.push(
        p0Bot.x, p0Bot.y, p0Bot.z,
        p0Top.x, p0Top.y, p0Top.z,
        p1Bot.x, p1Bot.y, p1Bot.z,
        p1Top.x, p1Top.y, p1Top.z
      );
      extraRailIdx.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      extraRailIdx.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
      vBase += 4;
    }

    if (extraRailPos.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(extraRailPos, 3));
      g.setIndex(extraRailIdx);
      g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({
        color: 0xdbe2ea,
        roughness: 0.42,
        metalness: 0.48,
      });
      this._attachBeiyiDappledShadows(m, 0.48);
      const extraRailMesh = new THREE.Mesh(g, m);
      extraRailMesh.castShadow = true;
      extraRailMesh.receiveShadow = true;
      this.group.add(extraRailMesh);
    }

    // 2. 收集轉角凸面鏡（曲率局部極大值點）
    const mirrorMatrices = [];
    const stripeSignMatrices = [];
    const poleMatrices = [];
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();

    const makeAlignedMatrix = (pos, forward, right, up, flip180 = false) => {
      const f = flip180 ? forward.clone().negate() : forward.clone();
      const r = flip180 ? right.clone().negate() : right.clone();
      basisMat.makeBasis(r, up, f);
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    for (let i = 16; i < N - 24; i += 4) {
      const prev = Math.abs(this.samples[i - 3].curvature);
      const curr = Math.abs(this.samples[i].curvature);
      const next = Math.abs(this.samples[i + 3].curvature);
      if (curr >= 0.012 && curr >= prev && curr >= next) {
        const s = this.samples[i];
        const outerSide = s.curvature > 0 ? -1 : 1;
        if (!isSlotFree(outerSide, i, 5)) continue;
        markSlot(outerSide, i);

        // 精準接地於護欄外側路肩（下埋 0.08m 防止斜坡浮空）
        const pos = s.position
          .clone()
          .addScaledVector(s.right, outerSide * (railOffset + 0.62))
          .addScaledVector(s.up, -0.08);
        mirrorMatrices.push(makeAlignedMatrix(pos, s.forward, s.right, s.up, true));
      }
    }

    // 3. 外側彎道密集排列「黑黃斜紋彎道反光導標牌」（全 InstancedMesh）
    for (let i = 14; i < N - 20; i += 4) {
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.0085) continue;
      const outerSide = s.curvature > 0 ? -1 : 1;
      if (!isSlotFree(outerSide, i, 2)) continue;
      markSlot(outerSide, i);

      const pos = s.position
        .clone()
        .addScaledVector(s.right, outerSide * (railOffset + 0.34))
        .addScaledVector(s.up, -0.04);
      // 面向入彎車流且貼合當地道路坡度起伏
      stripeSignMatrices.push(makeAlignedMatrix(pos, s.forward, s.right, s.up, false));
    }

    // 4. 間歇分布的台電水泥電線桿（非等距自然間歇，錯開導標與凸面鏡）
    let nextPoleIdx = 18;
    while (nextPoleIdx < N - 22) {
      const s = this.samples[nextPoleIdx];
      // 優先放外側或靠山側，若被佔用則微調前後取樣點避免穿插
      const prefSide = Math.abs(s.curvature) >= 0.009 ? (s.curvature > 0 ? -1 : 1) : -1;
      let placed = false;
      for (const offset of [0, 2, -2, 4]) {
        const idx = nextPoleIdx + offset;
        if (idx <= 12 || idx >= N - 20) continue;
        if (!isSlotFree(prefSide, idx, 2)) continue;
        markSlot(prefSide, idx);
        const sp = this.samples[idx];
        const pos = sp.position
          .clone()
          .addScaledVector(sp.right, prefSide * (railOffset + 1.38))
          .add(new THREE.Vector3(0, -0.22, 0));
        dummy.position.copy(pos);
        dummy.rotation.set(0, Math.atan2(sp.forward.x, sp.forward.z), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        poleMatrices.push(dummy.matrix.clone());
        placed = true;
        break;
      }
      // 非等距間歇步進（18 ~ 28 個取樣點之間自然變化）
      const jitter = Math.floor(Math.abs(Math.sin(nextPoleIdx * 19.3) * 11));
      nextPoleIdx += (placed ? 18 : 14) + jitter;
    }

    // 批次建立全部外側彎道 InstancedMesh（升級微鏽氧化＋烤漆／鏡面高反光 PBR！）
    if (mirrorMatrices.length > 0) {
      const mInst = ASSETS.createInstancedGroup('convex_mirror', mirrorMatrices, true);
      if (mInst) {
        const orangePBR = createWeatheredOrangePaintPBRMaps();
        mInst.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mName = (obj.material.name || '').toLowerCase();
          if (mName.includes('mirror_chrome')) {
            obj.material = new THREE.MeshPhysicalMaterial({
              color: 0xeef5fc,
              metalness: 0.98,
              roughness: 0.04,
              clearcoat: 1.0,
              clearcoatRoughness: 0.03,
              envMapIntensity: 2.2,
            });
          } else if (mName.includes('mirror_orange')) {
            obj.material = new THREE.MeshPhysicalMaterial({
              map: orangePBR.map,
              roughnessMap: orangePBR.roughnessMap,
              roughness: 0.95,
              metalness: 0.14,
              clearcoat: 0.88,
              clearcoatRoughness: 0.14,
              envMapIntensity: 1.4,
            });
          }
        });
        this.group.add(mInst);
      }
    }

    if (stripeSignMatrices.length > 0) {
      const stripePBR = createHazardStripePBRMaps();
      const postGeom = new THREE.CylinderGeometry(0.048, 0.052, 2.05, 8);
      postGeom.translate(0, 1.025, 0);
      const postMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.72,
        roughness: 0.44,
        envMapIntensity: 1.1,
      });

      const boardGeom = new THREE.BoxGeometry(0.76, 1.12, 0.08);
      boardGeom.translate(0, 1.88, 0);
      const edgeMat = new THREE.MeshStandardMaterial({
        color: 0x4b3f36, // 金屬邊框微鏽氧化暗色
        metalness: 0.55,
        roughness: 0.68,
      });
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: stripePBR.map,
        roughnessMap: stripePBR.roughnessMap,
        roughness: 0.95,
        metalness: 0.18,
        clearcoat: 0.78,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.35,
      });

      const postInst = new THREE.InstancedMesh(postGeom, postMat, stripeSignMatrices.length);
      const boardInst = new THREE.InstancedMesh(
        boardGeom,
        [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
        stripeSignMatrices.length
      );

      stripeSignMatrices.forEach((mat4, idx) => {
        postInst.setMatrixAt(idx, mat4);
        boardInst.setMatrixAt(idx, mat4);
      });
      postInst.castShadow = true;
      postInst.receiveShadow = true;
      boardInst.castShadow = true;
      boardInst.receiveShadow = true;
      postInst.instanceMatrix.needsUpdate = true;
      boardInst.instanceMatrix.needsUpdate = true;
      this.group.add(postInst, boardInst);
    }

    if (poleMatrices.length > 0) {
      const pInst = ASSETS.createInstancedGroup('utility_pole', poleMatrices, true);
      if (pInst) {
        pInst.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        this.group.add(pInst);
      }
    }
  }

  /**
   * === 第 6 關：北宜公路內側山壁與邊坡大量自然生態（全 InstancedMesh）===
   * - 層次不一的台灣相思樹（圓傘狀多球團不規則闊葉樹冠，大小/高度/旋轉/間距全隨機）
   * - 低矮灌木叢（隨機群聚鋪滿坡腳與邊坡）
   * - 芒草叢（銀白/米金傾斜芒草簇沿山壁與路緣自然叢生）
   * - 遠處 3 層層疊雪山山脈／坪林山巒輪廓
   */
  _buildBeiyiMountainFoliage() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    // 檢查是否過於靠近任何一段彎道路面，避免穿插車道
    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 38);
      const end = Math.min(N, sampleIdx + 38);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const acaciaList = [];
    const shrubList = [];
    const grassList = [];

    // 非均勻隨機沿線散布：內側山壁 (side=-1) 與彎道內側超密集，絕不排成整齊行道樹！
    for (let i = 5; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 相思樹（每段隨機決定 1~2 棵，主攻山壁與兩側邊坡，嚴格貼地不浮空）
      const treeTries = rand(i * 31 + 3) < 0.72 ? 2 : 1;
      for (let k = 0; k < treeTries; k++) {
        const seed = i * 97 + k * 41;
        const side = rand(seed + 1) < 0.70 ? -1 : 1;
        const distFromEdge = 2.8 + Math.pow(rand(seed + 2), 0.9) * 14.5;
        const alongJitter = (rand(seed + 3) - 0.5) * 0.55;

        const basePos = s.position
          .clone()
          .addScaledVector(s.forward, alongJitter)
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        basePos.y = this._evalSlopeY(s, side, distFromEdge) - 0.65;

        if (!isClearOfRoad(basePos, i, halfW + 2.6)) continue;

        acaciaList.push({
          pos: basePos,
          scaleH: 0.72 + rand(seed + 4) * 0.88,
          scaleW: 0.78 + rand(seed + 5) * 0.80,
          rotY: rand(seed + 6) * Math.PI * 2,
          leanX: (rand(seed + 7) - 0.5) * 0.14,
          leanZ: (rand(seed + 8) - 0.5) * 0.14,
          tint: rand(seed + 9),
        });
      }

      // B. 低矮灌木叢（高密度填滿內側山壁坡腳與邊坡）
      if (rand(i * 53 + 11) < 0.86) {
        const cluster = 1 + Math.floor(rand(i * 53 + 12) * 2);
        for (let k = 0; k < cluster; k++) {
          const seed = i * 131 + k * 29;
          const side = rand(seed + 1) < 0.74 ? -1 : 1;
          const distFromEdge = 1.6 + rand(seed + 2) * 11.5;
          const alongJitter = (rand(seed + 3) - 0.5) * 0.5;

          const pos = s.position
            .clone()
            .addScaledVector(s.forward, alongJitter)
            .addScaledVector(s.right, side * (halfW + distFromEdge));
          pos.y = this._evalSlopeY(s, side, distFromEdge) - 0.34;

          if (!isClearOfRoad(pos, i, halfW + 1.55)) continue;

          shrubList.push({
            pos,
            sx: 0.75 + rand(seed + 4) * 1.25,
            sy: 0.48 + rand(seed + 5) * 0.78,
            sz: 0.75 + rand(seed + 6) * 1.25,
            rotY: rand(seed + 7) * Math.PI * 2,
            tint: rand(seed + 8),
          });
        }
      }

      // C. 芒草叢（緊貼山壁坡緣與護欄後方隨機叢生）
      if (rand(i * 71 + 19) < 0.82) {
        const seed = i * 173 + 5;
        const side = rand(seed + 1) < 0.68 ? -1 : 1;
        const distFromEdge = 1.15 + rand(seed + 2) * 5.6;
        const alongJitter = (rand(seed + 3) - 0.5) * 0.45;

        const pos = s.position
          .clone()
          .addScaledVector(s.forward, alongJitter)
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        pos.y = this._evalSlopeY(s, side, distFromEdge) - 0.24;

        if (!isClearOfRoad(pos, i, halfW + 1.1)) continue;

        grassList.push({
          pos,
          scaleH: 0.55 + rand(seed + 4) * 1.15,
          scaleW: 0.65 + rand(seed + 5) * 0.85,
          rotY: rand(seed + 6) * Math.PI * 2,
          lean: (rand(seed + 7) - 0.5) * 0.32,
          tint: rand(seed + 8),
        });
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. 建立相思樹 InstancedMesh（優先使用 Sculta 精雕平滑相思樹 GLB + 樹冠風動）
    if (acaciaList.length > 0 && ASSETS.has('acacia_tree')) {
      const beiyiUniforms = this.beiyiShaderUniforms;
      const acaciaMats = acaciaList.map((t) => {
        dummy.position.copy(t.pos);
        dummy.rotation.set(t.leanX, t.rotY, t.leanZ);
        dummy.scale.set(t.scaleW * 1.15, t.scaleH * 1.15, t.scaleW * 1.15);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
      const acaciaPalette = [0xdbe8d2, 0xe8f0d8, 0xf2f5d5, 0xc8dcc8, 0xf5f2d0, 0xd4e2cf];
      const acaciaColors = acaciaList.map((t) =>
        new THREE.Color(acaciaPalette[Math.floor(t.tint * acaciaPalette.length)])
      );
      const acaciaGroup = ASSETS.createInstancedGroup('acacia_tree', acaciaMats, true, {
        colors: acaciaColors,
        colorTargetNames: ['foliage'],
        onMaterial: (mat, meshName) => {
          if (meshName.toLowerCase().includes('foliage')) {
            mat.onBeforeCompile = (shader) => {
              shader.uniforms.uBeiyiTime = beiyiUniforms.uBeiyiTime;
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float uBeiyiTime;')
                .replace(
                  '#include <begin_vertex>',
                  `#include <begin_vertex>
                  float instPhase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
                  float swayAmt = max(0.0, position.y - 2.2) * 0.048;
                  transformed.x += sin(uBeiyiTime * 1.45 + instPhase) * swayAmt;
                  transformed.z += cos(uBeiyiTime * 1.15 + instPhase * 1.3) * swayAmt * 0.75;`
                );
            };
            mat.customProgramCacheKey = () => 'beiyi_acacia_glb_sway';
          }
        },
      });
      if (acaciaGroup) this.group.add(acaciaGroup);
    } else if (acaciaList.length > 0) {
      const cnt = acaciaList.length;
      const trunkGeom = new THREE.CylinderGeometry(0.16, 0.30, 3.2, 6);
      trunkGeom.translate(0, 1.6, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5d4636, flatShading: true });

      const crownGeom = new THREE.DodecahedronGeometry(1.75, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const beiyiUniforms = this.beiyiShaderUniforms;
      crownMat.onBeforeCompile = (shader) => {
        shader.uniforms.uBeiyiTime = beiyiUniforms.uBeiyiTime;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uBeiyiTime;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float instPhase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
            float swayAmt = (position.y + 1.8) * 0.045;
            transformed.x += sin(uBeiyiTime * 1.45 + instPhase) * swayAmt;
            transformed.z += cos(uBeiyiTime * 1.15 + instPhase * 1.3) * swayAmt * 0.75;`
          );
      };
      crownMat.customProgramCacheKey = () => 'beiyi_acacia_crown_sway';

      const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, cnt);
      const crownMainInst = new THREE.InstancedMesh(crownGeom, crownMat, cnt);
      const crownSubAInst = new THREE.InstancedMesh(crownGeom, crownMat, cnt);
      const crownSubBInst = new THREE.InstancedMesh(crownGeom, crownMat, cnt);

      // 台灣相思樹專屬多層次翠綠／橄欖綠／暖陽黃綠葉色
      const acaciaPalette = [0x3d6b35, 0x4b7f3a, 0x598f3f, 0x2f5e34, 0x659642, 0x476f3b];

      acaciaList.forEach((t, idx) => {
        // 樹幹
        dummy.position.copy(t.pos);
        dummy.rotation.set(t.leanX, t.rotY, t.leanZ);
        dummy.scale.set(t.scaleW * 0.9, t.scaleH, t.scaleW * 0.9);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        // 主傘狀樹冠（寬扁自然展開）
        dummy.position.set(t.pos.x, t.pos.y + 3.55 * t.scaleH, t.pos.z);
        dummy.rotation.set(0.08, t.rotY, -0.06);
        dummy.scale.set(t.scaleW * 1.35, t.scaleH * 0.72, t.scaleW * 1.25);
        dummy.updateMatrix();
        crownMainInst.setMatrixAt(idx, dummy.matrix);

        // 偏心側枝樹冠 A
        const cA = Math.cos(t.rotY);
        const sA = Math.sin(t.rotY);
        dummy.position.set(
          t.pos.x + cA * 1.15 * t.scaleW,
          t.pos.y + 3.05 * t.scaleH,
          t.pos.z + sA * 1.15 * t.scaleW
        );
        dummy.rotation.set(0.15, t.rotY + 1.2, 0.1);
        dummy.scale.set(t.scaleW * 0.95, t.scaleH * 0.58, t.scaleW * 0.92);
        dummy.updateMatrix();
        crownSubAInst.setMatrixAt(idx, dummy.matrix);

        // 偏心側枝樹冠 B
        dummy.position.set(
          t.pos.x - cA * 0.95 * t.scaleW,
          t.pos.y + 4.05 * t.scaleH,
          t.pos.z - sA * 0.95 * t.scaleW
        );
        dummy.rotation.set(-0.1, t.rotY + 2.4, 0.08);
        dummy.scale.set(t.scaleW * 0.82, t.scaleH * 0.54, t.scaleW * 0.86);
        dummy.updateMatrix();
        crownSubBInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(acaciaPalette[Math.floor(t.tint * acaciaPalette.length)]);
        crownMainInst.setColorAt(idx, color);
        crownSubAInst.setColorAt(idx, color.clone().offsetHSL(0.015, 0.03, -0.04));
        crownSubBInst.setColorAt(idx, color.clone().offsetHSL(-0.015, 0.04, 0.06));
      });

      [trunkInst, crownMainInst, crownSubAInst, crownSubBInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
      this.group.add(trunkInst, crownMainInst, crownSubAInst, crownSubBInst);
    }

    // 2. 建立低矮灌木叢 InstancedMesh（優先使用 Sculta 平滑有機灌木叢 GLB）
    if (shrubList.length > 0 && ASSETS.has('bush_cluster')) {
      const shrubPalette = [0x2d5a27, 0x3b6e2c, 0x487a32, 0x264d24, 0x568236];
      const shrubMats = [];
      const shrubColors = [];
      shrubList.forEach((sh) => {
        dummy.position.set(sh.pos.x, sh.pos.y - 0.18 * sh.sy, sh.pos.z);
        dummy.rotation.set(0, sh.rotY, 0);
        dummy.scale.set(sh.sx * 0.92, sh.sy * 0.95, sh.sz * 0.92);
        dummy.updateMatrix();
        shrubMats.push(dummy.matrix.clone());
        shrubColors.push(new THREE.Color(shrubPalette[Math.floor(sh.tint * shrubPalette.length)]));
      });
      const shrubGroup = ASSETS.createInstancedGroup('bush_cluster', shrubMats, false, {
        colors: shrubColors,
      });
      if (shrubGroup) this.group.add(shrubGroup);
    } else if (shrubList.length > 0) {
      const shrubGeom = new THREE.DodecahedronGeometry(0.95, 0);
      const shrubMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const shrubInst = new THREE.InstancedMesh(shrubGeom, shrubMat, shrubList.length);
      const shrubPalette = [0x2d5a27, 0x3b6e2c, 0x487a32, 0x264d24, 0x568236];

      shrubList.forEach((sh, idx) => {
        // 下半部扎根埋入斜坡內，杜絕陡坡露底浮空
        dummy.position.set(sh.pos.x, sh.pos.y + 0.12 * sh.sy, sh.pos.z);
        dummy.rotation.set(0, sh.rotY, 0);
        dummy.scale.set(sh.sx, sh.sy, sh.sz);
        dummy.updateMatrix();
        shrubInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(shrubPalette[Math.floor(sh.tint * shrubPalette.length)]);
        shrubInst.setColorAt(idx, color);
      });
      shrubInst.instanceMatrix.needsUpdate = true;
      shrubInst.instanceColor.needsUpdate = true;
      this.group.add(shrubInst);
    }

    // 3. 建立芒草叢 InstancedMesh（優先使用 Sculta 彎曲弧面芒草叢 GLB）
    if (grassList.length > 0 && ASSETS.has('grass_clump')) {
      const grassMats = grassList.map((g) => {
        dummy.position.copy(g.pos);
        dummy.rotation.set(g.lean * 0.5, g.rotY, g.lean);
        dummy.scale.set(g.scaleW * 1.15, g.scaleH * 1.08, g.scaleW * 1.15);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
      const grassGroup = ASSETS.createInstancedGroup('grass_clump', grassMats, false);
      if (grassGroup) this.group.add(grassGroup);
    } else if (grassList.length > 0) {
      const cnt = grassList.length;
      const baseGeom = new THREE.ConeGeometry(0.46, 1.05, 5);
      baseGeom.translate(0, 0.52, 0);
      const baseMat = new THREE.MeshLambertMaterial({ color: 0x6b8e4e, flatShading: true });

      const plumeGeom = new THREE.ConeGeometry(0.26, 1.25, 5);
      plumeGeom.translate(0, 1.25, 0);
      const plumeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });

      const baseInst = new THREE.InstancedMesh(baseGeom, baseMat, cnt);
      const plumeInst = new THREE.InstancedMesh(plumeGeom, plumeMat, cnt);
      const plumePalette = [0xfef3c7, 0xe7e5e4, 0xfde68a, 0xd6d3d1];

      grassList.forEach((g, idx) => {
        dummy.position.copy(g.pos);
        dummy.rotation.set(g.lean * 0.5, g.rotY, g.lean);
        dummy.scale.set(g.scaleW, g.scaleH, g.scaleW);
        dummy.updateMatrix();
        baseInst.setMatrixAt(idx, dummy.matrix);

        dummy.rotation.set(g.lean * 0.9, g.rotY + 0.6, g.lean * 1.4);
        dummy.scale.set(g.scaleW * 0.9, g.scaleH * 1.08, g.scaleW * 0.9);
        dummy.updateMatrix();
        plumeInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(plumePalette[Math.floor(g.tint * plumePalette.length)]);
        plumeInst.setColorAt(idx, color);
      });
      baseInst.instanceMatrix.needsUpdate = true;
      plumeInst.instanceMatrix.needsUpdate = true;
      plumeInst.instanceColor.needsUpdate = true;
      this.group.add(baseInst, plumeInst);
    }

    // 4. 遠處 3 層層疊山巒輪廓（單一 InstancedMesh，嚴格保證距離全線路面 > 山體半徑 + 55m，永不切穿車道！）
    const ridgeGeom = new THREE.ConeGeometry(1, 1, 7);
    const ridgeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const ridgeLayers = [
      { count: 14, radiusMin: 430, radiusMax: 520, rScale: [110, 155], hScale: [95, 145], hex: 0x4b745d },
      { count: 14, radiusMin: 560, radiusMax: 660, rScale: [145, 200], hScale: [140, 195], hex: 0x6d8e98 },
      { count: 14, radiusMin: 700, radiusMax: 810, rScale: [180, 240], hScale: [180, 250], hex: 0x9bb6c6 },
    ];

    const centerX = 210;
    const centerZ = -560;
    const placedRidges = [];

    ridgeLayers.forEach((layer, lNum) => {
      for (let k = 0; k < layer.count; k++) {
        const seed = lNum * 211 + k * 47;
        const angle = (k / layer.count) * Math.PI * 2 + rand(seed) * 0.28;
        const dist = THREE.MathUtils.lerp(layer.radiusMin, layer.radiusMax, rand(seed + 1));
        const rx = centerX + Math.cos(angle) * dist * 1.05;
        const rz = centerZ + Math.sin(angle) * dist * 1.38;
        const rad = THREE.MathUtils.lerp(layer.rScale[0], layer.rScale[1], rand(seed + 2));
        const h = THREE.MathUtils.lerp(layer.hScale[0], layer.hScale[1], rand(seed + 3));

        // 嚴格檢查：整座圓錐山體必須完全避開北宜公路全線（留足 55m 淨空）
        const safeDistSq = (rad + 55) * (rad + 55);
        let clear = true;
        for (let j = 0; j <= N; j += 12) {
          const rp = this.samples[j].position;
          const dx = rx - rp.x;
          const dz = rz - rp.z;
          if (dx * dx + dz * dz < safeDistSq) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;

        placedRidges.push({ rx, rz, rad, h, rotY: rand(seed + 4) * Math.PI, hex: layer.hex, seed });
      }
    });

    if (placedRidges.length > 0) {
      const ridgeInst = new THREE.InstancedMesh(ridgeGeom, ridgeMat, placedRidges.length);
      placedRidges.forEach((r, rIdx) => {
        dummy.position.set(r.rx, -42 + r.h * 0.44, r.rz);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(r.rad, r.h, r.rad * 0.92);
        dummy.updateMatrix();
        ridgeInst.setMatrixAt(rIdx, dummy.matrix);

        color.setHex(r.hex).offsetHSL((rand(r.seed + 7) - 0.5) * 0.03, 0, (rand(r.seed + 8) - 0.5) * 0.05);
        ridgeInst.setColorAt(rIdx, color);
      });
      ridgeInst.instanceMatrix.needsUpdate = true;
      ridgeInst.instanceColor.needsUpdate = true;
      this.group.add(ridgeInst);
    }
  }

  /**
   * === 第 5 關：屏鵝公路專屬濱海設施佈局（全 InstancedMesh）===
   * 1. 靠海側 (side = +1)：成排四腳立體消波塊（2 排交錯堆疊，精準貼合海岸堤坡與水際線）
   * 2. 靠山側 (side = -1)：間歇防風路燈、橘白相間強風警示標誌、路側鐵皮候車亭
   */
  _buildPingeCoastalProps() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const railOffset = this.guardrailOffset;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const occupiedMountain = new Set();
    const isSlotFree = (idx, minGap = 4) => {
      for (let d = -minGap; d <= minGap; d++) {
        if (occupiedMountain.has(idx + d)) return false;
      }
      return true;
    };
    const markSlot = (idx) => occupiedMountain.add(idx);

    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();
    const color = new THREE.Color();

    // 1. 靠海側成排消波塊（Tetrapods，雙排交錯貼合海岸坡腳與水際線）
    const tetrapodList = [];
    for (let i = 4; i < N - 6; i += 2) {
      const s = this.samples[i];
      for (const row of [0, 1]) {
        const seed = i * 59 + row * 23;
        if (row === 1 && rand(seed + 1) < 0.25) continue;
        const distFromEdge = (row === 0 ? 10.6 : 13.8) + (rand(seed + 2) - 0.5) * 1.4;
        const alongJitter = (rand(seed + 3) - 0.5) * 1.3;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, alongJitter)
          .addScaledVector(s.right, halfW + distFromEdge);

        const slopeY = this._evalPingeSlopeY(s, 1, distFromEdge);
        // 貼合海岸坡面與水際線 (-3.15)，讓下緣自然半埋入砂岸或海面不浮空
        pos.y = Math.max(-3.35, slopeY - 0.12) + (row === 0 ? 0.35 : 0.08);
        if (!isClearOfRoad(pos, i, halfW + 7.5)) continue;

        tetrapodList.push({
          pos,
          scale: 0.92 + rand(seed + 4) * 0.42,
          rotX: (rand(seed + 5) - 0.5) * 0.65,
          rotY: rand(seed + 6) * Math.PI * 2,
          rotZ: (rand(seed + 7) - 0.5) * 0.65,
          tint: rand(seed + 8),
        });
      }
    }

    if (tetrapodList.length > 0) {
      const tetraGeom = createTetrapodGeometry();
      const porousPBR = createPorousCoastalConcretePBRMaps();
      const tetraMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: porousPBR.map,
        bumpMap: porousPBR.bumpMap,
        bumpScale: 0.085,
        roughness: 0.96,
        metalness: 0.02,
        flatShading: true,
      });
      const tetraInst = new THREE.InstancedMesh(tetraGeom, tetraMat, tetrapodList.length);
      tetrapodList.forEach((t, idx) => {
        dummy.position.copy(t.pos);
        dummy.rotation.set(t.rotX, t.rotY, t.rotZ);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        tetraInst.setMatrixAt(idx, dummy.matrix);
        const shade = 0.62 + t.tint * 0.18;
        color.setRGB(shade, shade * 0.99, shade * 0.95);
        tetraInst.setColorAt(idx, color);
      });
      tetraInst.castShadow = true;
      tetraInst.receiveShadow = true;
      tetraInst.instanceMatrix.needsUpdate = true;
      tetraInst.instanceColor.needsUpdate = true;
      this.group.add(tetraInst);
    }

    // 2. 靠山側：路側鐵皮候車亭（每隔約 85–115 個取樣點，全 InstancedMesh）
    const shelterMatrices = [];
    for (let i = 58; i < N - 60; i += 96) {
      const idx = i + Math.floor(rand(i * 17) * 14);
      if (!isSlotFree(idx, 6)) continue;
      const s = this.samples[idx];
      const pos = s.position
        .clone()
        .addScaledVector(s.right, -(halfW + 2.55));
      pos.y = this._evalPingeSlopeY(s, -1, 2.55) - 0.18;
      if (!isClearOfRoad(pos, idx, halfW + 2.1)) continue;
      markSlot(idx);

      basisMat.makeBasis(s.right, s.up, s.forward);
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      shelterMatrices.push(dummy.matrix.clone());
    }

    if (shelterMatrices.length > 0) {
      const cnt = shelterMatrices.length;
      // 波浪鐵皮斜屋頂（微向靠山側排水）
      const roofGeom = new THREE.BoxGeometry(2.35, 0.14, 4.4);
      roofGeom.rotateZ(0.10);
      roofGeom.translate(0, 2.52, 0);
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.62, metalness: 0.35 });

      // 鍍鋅方管立柱＋背板擋風鐵皮
      const p1 = new THREE.BoxGeometry(0.12, 2.55, 0.12); p1.translate(-0.95, 1.25, -1.9);
      const p2 = new THREE.BoxGeometry(0.12, 2.55, 0.12); p2.translate(-0.95, 1.25, 1.9);
      const p3 = new THREE.BoxGeometry(0.12, 2.42, 0.12); p3.translate(0.92, 1.18, -1.9);
      const p4 = new THREE.BoxGeometry(0.12, 2.42, 0.12); p4.translate(0.92, 1.18, 1.9);
      const backWall = new THREE.BoxGeometry(0.10, 2.15, 3.85); backWall.translate(-0.95, 1.28, 0);
      const frameGeom = mergeGeometries([p1, p2, p3, p4, backWall], false);
      [p1, p2, p3, p4, backWall].forEach((g) => g.dispose());
      const shelterSaltPBR = createSeaSaltRustMetalPBRMaps();
      const frameMat = new THREE.MeshStandardMaterial({
        map: shelterSaltPBR.map,
        roughnessMap: shelterSaltPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.56,
        envMapIntensity: 1.05,
      });

      // 候車木頭／水泥長條板凳
      const benchGeom = new THREE.BoxGeometry(0.55, 0.44, 3.2);
      benchGeom.translate(-0.42, 0.28, 0);
      const benchMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, metalness: 0.05 });

      // 藍色圓形公車站牌（立於候車亭前側）
      const signPole = new THREE.CylinderGeometry(0.04, 0.04, 2.25, 6);
      signPole.translate(0.95, 1.12, 2.35);
      const signDisc = new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12);
      signDisc.rotateZ(Math.PI / 2);
      signDisc.translate(0.95, 2.18, 2.35);
      const busSignGeom = mergeGeometries([signPole, signDisc], false);
      signPole.dispose();
      signDisc.dispose();
      const busSignMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.3 });

      const roofInst = new THREE.InstancedMesh(roofGeom, roofMat, cnt);
      const frameInst = new THREE.InstancedMesh(frameGeom, frameMat, cnt);
      const benchInst = new THREE.InstancedMesh(benchGeom, benchMat, cnt);
      const busSignInst = new THREE.InstancedMesh(busSignGeom, busSignMat, cnt);

      shelterMatrices.forEach((m, idx) => {
        roofInst.setMatrixAt(idx, m);
        frameInst.setMatrixAt(idx, m);
        benchInst.setMatrixAt(idx, m);
        busSignInst.setMatrixAt(idx, m);
      });
      [roofInst, frameInst, benchInst, busSignInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
      });
      this.group.add(roofInst, frameInst, benchInst, busSignInst);
    }

    // 3. 靠山側：橘白相間強風警示標誌（全 InstancedMesh）
    const windSignMatrices = [];
    for (let i = 20; i < N - 22; i += 24) {
      const idx = i + Math.floor(rand(i * 37) * 8);
      if (idx >= N - 18 || !isSlotFree(idx, 3)) continue;
      markSlot(idx);
      const s = this.samples[idx];
      const pos = s.position
        .clone()
        .addScaledVector(s.right, -(railOffset + 0.72))
        .addScaledVector(s.up, -0.06);
      basisMat.makeBasis(s.right, s.up, s.forward);
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      windSignMatrices.push(dummy.matrix.clone());
    }

    if (windSignMatrices.length > 0) {
      const cnt = windSignMatrices.length;
      const saltMetalPBR = createSeaSaltRustMetalPBRMaps();
      const postGeom = new THREE.CylinderGeometry(0.05, 0.055, 2.35, 8);
      postGeom.translate(0, 1.175, 0);
      const postMat = new THREE.MeshStandardMaterial({
        map: saltMetalPBR.map,
        roughnessMap: saltMetalPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.62,
        envMapIntensity: 1.15,
      });

      const boardGeom = new THREE.BoxGeometry(0.86, 1.24, 0.07);
      boardGeom.translate(0, 2.15, 0);
      const signPBR = createWindWarningSignPBRMaps();
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85, metalness: 0.35 });
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: signPBR.map,
        roughnessMap: signPBR.roughnessMap,
        roughness: 0.95,
        metalness: 0.16,
        clearcoat: 0.78,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.35,
      });

      const postInst = new THREE.InstancedMesh(postGeom, postMat, cnt);
      const boardInst = new THREE.InstancedMesh(
        boardGeom,
        [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
        cnt
      );
      windSignMatrices.forEach((m, idx) => {
        postInst.setMatrixAt(idx, m);
        boardInst.setMatrixAt(idx, m);
      });
      postInst.castShadow = true;
      boardInst.castShadow = true;
      postInst.instanceMatrix.needsUpdate = true;
      boardInst.instanceMatrix.needsUpdate = true;
      this.group.add(postInst, boardInst);
    }

    // 4. 靠山側：間歇分布的防風路燈（矮壯抗風燈柱＋斜撐短臂，全 InstancedMesh）
    const lampMatrices = [];
    let nextLamp = 14;
    while (nextLamp < N - 18) {
      let placed = false;
      for (const off of [0, 3, -3]) {
        const idx = nextLamp + off;
        if (idx <= 8 || idx >= N - 16 || !isSlotFree(idx, 2)) continue;
        markSlot(idx);
        const s = this.samples[idx];
        const pos = s.position
          .clone()
          .addScaledVector(s.right, -(railOffset + 0.92))
          .addScaledVector(s.up, -0.10);
        basisMat.makeBasis(s.right, s.up, s.forward);
        dummy.position.copy(pos);
        dummy.quaternion.setFromRotationMatrix(basisMat);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lampMatrices.push(dummy.matrix.clone());
        placed = true;
        break;
      }
      nextLamp += (placed ? 18 : 14) + Math.floor(rand(nextLamp * 29) * 8);
    }

    if (lampMatrices.length > 0) {
      const cnt = lampMatrices.length;
      const pole = new THREE.CylinderGeometry(0.08, 0.13, 6.2, 8);
      pole.translate(0, 3.1, 0);
      const arm = new THREE.BoxGeometry(1.65, 0.10, 0.10);
      arm.rotateZ(0.14);
      arm.translate(0.78, 6.18, 0);
      const brace = new THREE.BoxGeometry(0.95, 0.06, 0.06);
      brace.rotateZ(0.62);
      brace.translate(0.40, 5.75, 0);
      const lampPoleGeom = mergeGeometries([pole, arm, brace], false);
      [pole, arm, brace].forEach((g) => g.dispose());
      const lampSaltPBR = createSeaSaltRustMetalPBRMaps();
      const lampPoleMat = new THREE.MeshStandardMaterial({
        map: lampSaltPBR.map,
        roughnessMap: lampSaltPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.64,
        envMapIntensity: 1.2,
      });

      const headGeom = new THREE.BoxGeometry(0.62, 0.14, 0.28);
      headGeom.translate(1.52, 6.24, 0);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.35 });

      const poleInst = new THREE.InstancedMesh(lampPoleGeom, lampPoleMat, cnt);
      const headInst = new THREE.InstancedMesh(headGeom, headMat, cnt);
      lampMatrices.forEach((m, idx) => {
        poleInst.setMatrixAt(idx, m);
        headInst.setMatrixAt(idx, m);
      });
      poleInst.castShadow = true;
      headInst.castShadow = true;
      poleInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      this.group.add(poleInst, headInst);
    }
  }

  /**
   * === 第 5 關：屏鵝公路專屬濱海植被（全 InstancedMesh）===
   * 1. 靠海側 (side = +1)：高聳但「整體一致朝海側 (+s.right) 明顯傾斜」的椰子樹（高度/傾角/間距全隨機）
   * 2. 靠海側防風林：木麻黃（低矮風傾防風樹叢）＋ 林投樹叢（放射狀劍葉簇）
   * 3. 靠山側 (side = -1)：連綿草坡上的低矮海濱灌木叢與順風芒草
   */
  _buildPingeCoastalFoliage() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const palmList = [];
    const casuarinaList = [];
    const pandanusList = [];
    const hillShrubList = [];

    // 非均勻隨機沿線配置（避免整齊行道樹）
    let nextPalm = 6;
    while (nextPalm < N - 8) {
      const s = this.samples[nextPalm];
      const seed = nextPalm * 73 + 11;
      const cluster = rand(seed) < 0.45 ? 2 : 1;
      for (let k = 0; k < cluster; k++) {
        const kSeed = seed + k * 31;
        const distFromEdge = 2.0 + rand(kSeed + 1) * 4.4;
        const alongJitter = (rand(kSeed + 2) - 0.5) * 2.4;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, alongJitter)
          .addScaledVector(s.right, halfW + distFromEdge);
        pos.y = this._evalPingeSlopeY(s, 1, distFromEdge) - 0.35;
        if (!isClearOfRoad(pos, nextPalm, halfW + 1.85)) continue;

        palmList.push({
          pos,
          right: s.right.clone(),
          up: s.up.clone(),
          forward: s.forward.clone(),
          scaleH: 0.78 + rand(kSeed + 3) * 0.68,
          scaleW: 0.85 + rand(kSeed + 4) * 0.35,
          // 嚴格一致順著落山風由山側往海側 (+s.right) 吹壓，傾角在 15° ~ 34° 自然隨機變化！
          leanAngle: THREE.MathUtils.degToRad(15 + rand(kSeed + 5) * 19),
          yawJitter: (rand(kSeed + 6) - 0.5) * 0.16,
          tint: rand(kSeed + 7),
        });
      }
      nextPalm += 4 + Math.floor(rand(seed + 9) * 5);
    }

    for (let i = 5; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 靠海側低矮防風林：木麻黃（Casuarina）
      if (rand(i * 41 + 3) < 0.58) {
        const seed = i * 89 + 7;
        const distFromEdge = 2.6 + rand(seed + 1) * 5.2;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.4)
          .addScaledVector(s.right, halfW + distFromEdge);
        pos.y = this._evalPingeSlopeY(s, 1, distFromEdge) - 0.30;
        if (isClearOfRoad(pos, i, halfW + 2.1)) {
          casuarinaList.push({
            pos,
            right: s.right.clone(),
            up: s.up.clone(),
            forward: s.forward.clone(),
            scaleH: 0.65 + rand(seed + 3) * 0.75,
            scaleW: 0.80 + rand(seed + 4) * 0.72,
            leanAngle: THREE.MathUtils.degToRad(12 + rand(seed + 5) * 14),
            tint: rand(seed + 6),
          });
        }
      }

      // B. 靠海側防風林下層：林投樹叢（Pandanus）
      if (rand(i * 67 + 13) < 0.72) {
        const seed = i * 113 + 5;
        const distFromEdge = 1.85 + rand(seed + 1) * 6.8;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.2)
          .addScaledVector(s.right, halfW + distFromEdge);
        pos.y = this._evalPingeSlopeY(s, 1, distFromEdge) - 0.18;
        if (isClearOfRoad(pos, i, halfW + 1.65)) {
          pandanusList.push({
            pos,
            scale: 0.72 + rand(seed + 3) * 0.78,
            rotY: rand(seed + 4) * Math.PI * 2,
            tint: rand(seed + 5),
          });
        }
      }

      // C. 靠山側連綿草坡：低矮海濱灌木叢（多層隨機分佈）
      if (rand(i * 53 + 19) < 0.86) {
        const count = 1 + Math.floor(rand(i * 53 + 20) * 2);
        for (let k = 0; k < count; k++) {
          const seed = i * 149 + k * 29;
          const distFromEdge = 2.6 + rand(seed + 1) * 14.5;
          const pos = s.position
            .clone()
            .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.6)
            .addScaledVector(s.right, -(halfW + distFromEdge));
          pos.y = this._evalPingeSlopeY(s, -1, distFromEdge) - 0.44;
          if (!isClearOfRoad(pos, i, halfW + 2.2)) continue;
          hillShrubList.push({
            pos,
            sx: 0.85 + rand(seed + 3) * 1.35,
            sy: 0.52 + rand(seed + 4) * 0.75,
            sz: 0.85 + rand(seed + 5) * 1.35,
            rotY: rand(seed + 6) * Math.PI * 2,
            tint: rand(seed + 7),
          });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();
    const leanMat = new THREE.Matrix4();
    const yawMat = new THREE.Matrix4();
    const finalQuat = new THREE.Quaternion();
    const color = new THREE.Color();

    // 1. 建立靠海側風傾椰子樹（全 InstancedMesh：樹幹 + 迎風羽狀樹冠 + 椰子果）
    if (palmList.length > 0) {
      const cnt = palmList.length;
      const trunkGeom = createWindBentPalmTrunkGeometry();
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b6b4a, flatShading: true });
      this._attachPingeWindSway(trunkMat, { heightRef: 7.4, bendX: 0.92, pressY: 0.48, flutterFreq: 5.2, cacheId: 'palm_trunk' });

      const crownGeom = createWindBentPalmCrownGeometry();
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      this._attachPingeWindSway(crownMat, { heightRef: 7.4, bendX: 1.38, pressY: 0.78, flutterFreq: 8.8, cacheId: 'palm_crown' });

      const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, cnt);
      const crownInst = new THREE.InstancedMesh(crownGeom, crownMat, cnt);
      const palmPalette = [0x3b8c3e, 0x4b9e44, 0x2f7a38, 0x56a646];

      palmList.forEach((p, idx) => {
        // 基準座標系：(X = +s.right 往海側, Y = s.up, Z = s.forward)
        // 繞局部 Z 軸旋轉 -leanAngle，使樹幹頂端精準往 +X（海側）一致傾斜！
        basisMat.makeBasis(p.right, p.up, p.forward);
        leanMat.makeRotationZ(-p.leanAngle);
        yawMat.makeRotationY(p.yawJitter);
        basisMat.multiply(yawMat).multiply(leanMat);
        finalQuat.setFromRotationMatrix(basisMat);

        dummy.position.copy(p.pos);
        dummy.quaternion.copy(finalQuat);
        dummy.scale.set(p.scaleW, p.scaleH, p.scaleW);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        crownInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(palmPalette[Math.floor(p.tint * palmPalette.length)]);
        crownInst.setColorAt(idx, color);
      });

      [trunkInst, crownInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
      this.group.add(trunkInst, crownInst);
    }

    // 2. 建立靠海側木麻黃防風林（優先使用 Sculta 順風有機木麻黃 GLB + GPU 風擺）
    if (casuarinaList.length > 0 && ASSETS.has('casuarina_tree')) {
      const casPalette = [0xd4ead8, 0xe2f2df, 0xc4dfd0, 0xebf5e2];
      const casMats = [];
      const casColors = [];
      casuarinaList.forEach((c) => {
        basisMat.makeBasis(c.right, c.up, c.forward.clone().negate());
        leanMat.makeRotationZ(-c.leanAngle * 0.55);
        basisMat.multiply(leanMat);
        finalQuat.setFromRotationMatrix(basisMat);

        dummy.position.copy(c.pos);
        dummy.quaternion.copy(finalQuat);
        dummy.scale.set(c.scaleW * 1.05, c.scaleH * 1.08, c.scaleW * 1.05);
        dummy.updateMatrix();
        casMats.push(dummy.matrix.clone());
        casColors.push(new THREE.Color(casPalette[Math.floor(c.tint * casPalette.length)]));
      });
      const casGroup = ASSETS.createInstancedGroup('casuarina_tree', casMats, true, {
        colors: casColors,
        colorTargetNames: ['foliage'],
        onMaterial: (mat, meshName) => {
          if (meshName.toLowerCase().includes('foliage')) {
            this._attachPingeWindSway(mat, {
              heightRef: 3.4,
              bendX: 0.72,
              pressY: 0.34,
              flutterFreq: 7.2,
              cacheId: 'casuarina_glb',
            });
          }
        },
      });
      if (casGroup) this.group.add(casGroup);
    } else if (casuarinaList.length > 0) {
      const cnt = casuarinaList.length;
      const tGeom = new THREE.CylinderGeometry(0.11, 0.22, 2.2, 5);
      tGeom.translate(0, 1.1, 0);
      const c1 = new THREE.DodecahedronGeometry(1.35, 0); c1.scale(1.25, 0.85, 1.1); c1.translate(0.35, 2.35, 0);
      const c2 = new THREE.DodecahedronGeometry(1.05, 0); c2.scale(1.15, 0.78, 1.0); c2.translate(0.75, 1.85, 0.45);
      const cGeom = mergeGeometries([c1, c2], false);
      c1.dispose(); c2.dispose();

      const casCrownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      this._attachPingeWindSway(casCrownMat, { heightRef: 3.2, bendX: 0.75, pressY: 0.36, flutterFreq: 7.2, cacheId: 'casuarina' });
      const tInst = new THREE.InstancedMesh(tGeom, new THREE.MeshLambertMaterial({ color: 0x5c4938, flatShading: true }), cnt);
      const cInst = new THREE.InstancedMesh(cGeom, casCrownMat, cnt);
      const casPalette = [0x355e43, 0x3f6b4b, 0x2d523a, 0x4b7754];

      casuarinaList.forEach((c, idx) => {
        basisMat.makeBasis(c.right, c.up, c.forward);
        leanMat.makeRotationZ(-c.leanAngle);
        basisMat.multiply(leanMat);
        finalQuat.setFromRotationMatrix(basisMat);

        dummy.position.copy(c.pos);
        dummy.quaternion.copy(finalQuat);
        dummy.scale.set(c.scaleW, c.scaleH, c.scaleW);
        dummy.updateMatrix();
        tInst.setMatrixAt(idx, dummy.matrix);
        cInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(casPalette[Math.floor(c.tint * casPalette.length)]);
        cInst.setColorAt(idx, color);
      });
      [tInst, cInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
      this.group.add(tInst, cInst);
    }

    // 3. 建立靠海側林投樹叢（InstancedMesh）
    if (pandanusList.length > 0) {
      const pGeom = createPandanusGeometry();
      const panMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      this._attachPingeWindSway(panMat, { heightRef: 1.5, bendX: 0.42, pressY: 0.22, flutterFreq: 9.5, cacheId: 'pandanus' });
      const pInst = new THREE.InstancedMesh(
        pGeom,
        panMat,
        pandanusList.length
      );
      const panPalette = [0x4d8a3f, 0x5c9b46, 0x3f7836, 0x6ea64b];
      pandanusList.forEach((p, idx) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        pInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(panPalette[Math.floor(p.tint * panPalette.length)]);
        pInst.setColorAt(idx, color);
      });
      pInst.castShadow = true;
      pInst.receiveShadow = true;
      pInst.instanceMatrix.needsUpdate = true;
      pInst.instanceColor.needsUpdate = true;
      this.group.add(pInst);
    }

    // 4. 建立靠山側草坡低矮灌木叢（優先使用 Sculta 平滑有機灌木叢 GLB + GPU 風擺）
    if (hillShrubList.length > 0 && ASSETS.has('bush_cluster')) {
      const hillPalette = [0x3d7335, 0x4c853b, 0x5b9442, 0x33632e, 0x6ca149];
      const hillMats = [];
      const hillColors = [];
      hillShrubList.forEach((sh) => {
        dummy.position.set(sh.pos.x, sh.pos.y - 0.16 * sh.sy, sh.pos.z);
        dummy.rotation.set(0, sh.rotY, 0);
        dummy.scale.set(sh.sx * 0.92, sh.sy * 0.95, sh.sz * 0.92);
        dummy.updateMatrix();
        hillMats.push(dummy.matrix.clone());
        hillColors.push(new THREE.Color(hillPalette[Math.floor(sh.tint * hillPalette.length)]));
      });
      const hillGroup = ASSETS.createInstancedGroup('bush_cluster', hillMats, true, {
        colors: hillColors,
        onMaterial: (mat) => {
          this._attachPingeWindSway(mat, {
            heightRef: 1.4,
            bendX: 0.32,
            pressY: 0.16,
            flutterFreq: 8.2,
            cacheId: 'hill_shrub_glb',
          });
        },
      });
      if (hillGroup) this.group.add(hillGroup);
    } else if (hillShrubList.length > 0) {
      const sGeom = new THREE.DodecahedronGeometry(0.95, 0);
      const hillMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      this._attachPingeWindSway(hillMat, { heightRef: 1.4, bendX: 0.32, pressY: 0.16, flutterFreq: 8.2, cacheId: 'hill_shrub' });
      const sInst = new THREE.InstancedMesh(
        sGeom,
        hillMat,
        hillShrubList.length
      );
      const hillPalette = [0x3d7335, 0x4c853b, 0x5b9442, 0x33632e, 0x6ca149];
      hillShrubList.forEach((sh, idx) => {
        dummy.position.set(sh.pos.x, sh.pos.y + 0.12 * sh.sy, sh.pos.z);
        dummy.rotation.set(0, sh.rotY, 0);
        dummy.scale.set(sh.sx, sh.sy, sh.sz);
        dummy.updateMatrix();
        sInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(hillPalette[Math.floor(sh.tint * hillPalette.length)]);
        sInst.setColorAt(idx, color);
      });
      sInst.castShadow = true;
      sInst.receiveShadow = true;
      sInst.instanceMatrix.needsUpdate = true;
      sInst.instanceColor.needsUpdate = true;
      this.group.add(sInst);
    }
  }

  /**
   * === 第 4 關：武嶺高海拔路側安全設施（全 InstancedMesh）===
   * 1. 彎道外側密集排列「橘紅／黃黑反光防撞軟管」（精準貼齊車道曲率與坡度）
   * 2. 每隔固定間距鑲嵌在路面雙側邊線的「反光貓眼石（Road Studs）」
   * 3. 高山急彎警示牌（錯開軟管避免穿插）
   */
  _buildWulingRoadsideProps() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const railOffset = this.guardrailOffset;
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();
    const color = new THREE.Color();

    const makeAligned = (pos, forward, right, up, flip180 = false) => {
      const f = flip180 ? forward.clone().negate() : forward.clone();
      const r = flip180 ? right.clone().negate() : right.clone();
      basisMat.makeBasis(r, up, f);
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    // 1. 路面雙側邊線「反光貓眼石（Road Studs）」：每 3 個取樣點固定間距鑲嵌於車道白線上
    const studMatrices = [];
    const studSides = [];
    for (let i = 4; i < N - 6; i += 3) {
      const s = this.samples[i];
      for (const side of [-1, 1]) {
        const pos = s.position
          .clone()
          .addScaledVector(s.right, side * (halfW - 0.42))
          .addScaledVector(s.up, 0.025);
        studMatrices.push(makeAligned(pos, s.forward, s.right, s.up, false));
        studSides.push(side);
      }
    }

    if (studMatrices.length > 0) {
      const cnt = studMatrices.length;
      const baseGeom = new THREE.BoxGeometry(0.18, 0.045, 0.16);
      baseGeom.translate(0, 0.015, 0);
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 });

      const lensGeom = new THREE.BoxGeometry(0.13, 0.036, 0.175);
      lensGeom.translate(0, 0.028, 0);
      // 微弱自發光反光貓眼石（配合 Selective Bloom 0.94 高門檻，僅於貓眼核心暈出極克制柔和光圈）
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffe4a0,
        emissiveIntensity: 1.45,
        roughness: 0.16,
        metalness: 0.1,
      });

      const baseInst = new THREE.InstancedMesh(baseGeom, baseMat, cnt);
      const lensInst = new THREE.InstancedMesh(lensGeom, lensMat, cnt);

      studMatrices.forEach((m, idx) => {
        baseInst.setMatrixAt(idx, m);
        lensInst.setMatrixAt(idx, m);
        // 靠山側琥珀黃、靠谷側亮白反光貓眼石
        color.setHex(studSides[idx] < 0 ? 0xfbbf24 : 0xf8fafc);
        lensInst.setColorAt(idx, color);
      });
      baseInst.instanceMatrix.needsUpdate = true;
      lensInst.instanceMatrix.needsUpdate = true;
      lensInst.instanceColor.needsUpdate = true;
      this.group.add(baseInst, lensInst);
    }

    // 2. 彎道外側密集排列「橘紅／黃黑反光防撞軟管」（Flexible Delineator Posts）
    const bollardMatrices = [];
    const bollardIsYellow = [];
    for (let i = 8; i < N - 12; i += 2) {
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.0055) continue;
      const outerSide = s.curvature > 0 ? -1 : 1;
      const pos = s.position
        .clone()
        .addScaledVector(s.right, outerSide * (railOffset - 0.34))
        .addScaledVector(s.up, 0.0);
      bollardMatrices.push(makeAligned(pos, s.forward, s.right, s.up, false));
      // 彎道處穿插橘紅與黃黑反光防撞軟管，高海拔濃霧辨識度極佳
      bollardIsYellow.push(Math.abs(s.curvature) >= 0.008 && i % 4 === 0);
    }

    if (bollardMatrices.length > 0) {
      const cnt = bollardMatrices.length;
      const bodyGeom = new THREE.CylinderGeometry(0.052, 0.062, 0.82, 8);
      bodyGeom.translate(0, 0.41, 0);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.08 });

      const baseDisk = new THREE.CylinderGeometry(0.11, 0.13, 0.055, 8);
      baseDisk.translate(0, 0.025, 0);
      const baseDiskMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });

      const band1 = new THREE.CylinderGeometry(0.056, 0.056, 0.11, 8);
      band1.translate(0, 0.62, 0);
      const band2 = new THREE.CylinderGeometry(0.058, 0.058, 0.09, 8);
      band2.translate(0, 0.42, 0);
      const bandGeom = mergeGeometries([band1, band2], false);
      band1.dispose();
      band2.dispose();
      const bandMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        emissive: 0xffedd5,
        emissiveIntensity: 0.55,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.5,
      });

      const bodyInst = new THREE.InstancedMesh(bodyGeom, bodyMat, cnt);
      const baseInst = new THREE.InstancedMesh(baseDisk, baseDiskMat, cnt);
      const bandInst = new THREE.InstancedMesh(bandGeom, bandMat, cnt);

      bollardMatrices.forEach((m, idx) => {
        bodyInst.setMatrixAt(idx, m);
        baseInst.setMatrixAt(idx, m);
        bandInst.setMatrixAt(idx, m);
        color.setHex(bollardIsYellow[idx] ? 0xeab308 : 0xea580c);
        bodyInst.setColorAt(idx, color);
      });
      [bodyInst, baseInst, bandInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
      this.group.add(bodyInst, baseInst, bandInst);
    }

    // 3. 高山彎道警示牌（立於急彎外側低矮水泥護欄外緣，InstancedMesh）
    const signMatrices = [];
    let lastSignIdx = -10;
    for (let i = 16; i < N - 20; i += 4) {
      if (i - lastSignIdx < 10) continue;
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.0085) continue;
      lastSignIdx = i;
      const outerSide = s.curvature > 0 ? -1 : 1;
      const pos = s.position
        .clone()
        .addScaledVector(s.right, outerSide * (railOffset + 0.42))
        .addScaledVector(s.up, -0.05);
      signMatrices.push(makeAligned(pos, s.forward, s.right, s.up, false));
    }

    if (signMatrices.length > 0) {
      const cnt = signMatrices.length;
      const postGeom = new THREE.CylinderGeometry(0.045, 0.05, 2.05, 8);
      postGeom.translate(0, 1.025, 0);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x626c76, roughness: 0.68, metalness: 0.48 });

      const boardGeom = new THREE.BoxGeometry(0.84, 0.84, 0.07);
      boardGeom.translate(0, 2.02, 0);
      const signPBR = createWulingCurveSignPBRMaps();
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0x3b3836, roughness: 0.78, metalness: 0.42 });
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: signPBR.map,
        emissive: 0xfde047,
        emissiveMap: signPBR.map,
        emissiveIntensity: 0.28,
        roughnessMap: signPBR.roughnessMap,
        roughness: 0.95,
        metalness: 0.14,
        clearcoat: 0.86,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.35,
      });

      const postInst = new THREE.InstancedMesh(postGeom, postMat, cnt);
      const boardInst = new THREE.InstancedMesh(
        boardGeom,
        [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
        cnt
      );
      signMatrices.forEach((m, idx) => {
        postInst.setMatrixAt(idx, m);
        boardInst.setMatrixAt(idx, m);
      });
      postInst.castShadow = true;
      boardInst.castShadow = true;
      postInst.instanceMatrix.needsUpdate = true;
      boardInst.instanceMatrix.needsUpdate = true;
      this.group.add(postInst, boardInst);
    }
  }

  /**
   * === 第 4 關：武嶺高海拔植被、碎石堆與遠方高點牌樓／觀景台剪影（全 InstancedMesh，零闊葉樹與椰子樹）===
   * 1. 玉山箭竹草叢（自然隨機大小、旋轉與分佈密度，鋪滿高山山坡）
   * 2. 零星碎石堆（散佈於陡峭灰褐岩壁坡腳與邊坡）
   * 3. 高點武嶺牌樓（台14甲 3275m）與木造觀景台剪影
   */
  _buildWulingAlpineScenery() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const bambooList = [];
    const rockList = [];

    for (let i = 4; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 玉山箭竹草叢（不規則叢聚鋪滿外側山坡與內側緩岩坡，避開過陡近垂直岩面以免懸空）
      const tuftCount = rand(i * 43 + 7) < 0.78 ? 2 : 1;
      for (let k = 0; k < tuftCount; k++) {
        const seed = i * 97 + k * 37;
        const side = rand(seed + 1) < 0.76 ? 1 : -1;
        const distFromEdge = (side > 0 ? 1.4 : 1.8) + Math.pow(rand(seed + 2), 0.9) * (side > 0 ? 15.0 : 5.5);
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 3) - 0.5) * 1.4)
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        pos.y = this._evalWulingSlopeY(s, side, distFromEdge) - 0.42;
        if (!isClearOfRoad(pos, i, halfW + 1.35)) continue;

        bambooList.push({
          pos,
          sx: 0.75 + rand(seed + 4) * 1.45,
          sy: 0.55 + rand(seed + 5) * 0.85,
          sz: 0.75 + rand(seed + 6) * 1.45,
          rotY: rand(seed + 7) * Math.PI * 2,
          tint: rand(seed + 8),
        });
      }

      // B. 零星高山碎石堆（主攻內側岩壁坡腳與外側坡肩，扎根深埋杜絕浮空）
      if (rand(i * 61 + 13) < 0.74) {
        const rocksHere = 1 + Math.floor(rand(i * 61 + 14) * 2);
        for (let k = 0; k < rocksHere; k++) {
          const seed = i * 131 + k * 29;
          const side = rand(seed + 1) < 0.62 ? -1 : 1;
          const distFromEdge = 1.2 + rand(seed + 2) * (side < 0 ? 4.2 : 7.5);
          const pos = s.position
            .clone()
            .addScaledVector(s.forward, (rand(seed + 3) - 0.5) * 1.4)
            .addScaledVector(s.right, side * (halfW + distFromEdge));
          pos.y = this._evalWulingSlopeY(s, side, distFromEdge) - 0.36;
          if (!isClearOfRoad(pos, i, halfW + 1.15)) continue;

          rockList.push({
            pos,
            sx: 0.45 + rand(seed + 4) * 1.15,
            sy: 0.35 + rand(seed + 5) * 0.85,
            sz: 0.45 + rand(seed + 6) * 1.10,
            rotX: rand(seed + 7) * Math.PI,
            rotY: rand(seed + 8) * Math.PI * 2,
            rotZ: rand(seed + 9) * Math.PI,
            tint: rand(seed + 10),
          });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. 玉山箭竹草叢 InstancedMesh
    if (bambooList.length > 0) {
      const bGeom = createAlpineBambooTuftGeometry();
      const bMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const bInst = new THREE.InstancedMesh(bGeom, bMat, bambooList.length);
      // 冷冽陰鬱高山玉山箭竹（壓低飽和度，絕無鮮綠）
      const bambooPalette = [0x444f3d, 0x4d5644, 0x555849, 0x3b4637, 0x5a5748];
      bambooList.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(bambooPalette[Math.floor(b.tint * bambooPalette.length)]);
        bInst.setColorAt(idx, color);
      });
      bInst.receiveShadow = true;
      bInst.instanceMatrix.needsUpdate = true;
      bInst.instanceColor.needsUpdate = true;
      this.group.add(bInst);
    }

    // 2. 零星碎石堆 InstancedMesh
    if (rockList.length > 0) {
      const rGeom = new THREE.DodecahedronGeometry(0.62, 0);
      const rMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.04, flatShading: true });
      const rInst = new THREE.InstancedMesh(rGeom, rMat, rockList.length);
      const rockPalette = [0x6b6760, 0x5c5e61, 0x76726a, 0x52555a, 0x68655e];
      rockList.forEach((r, idx) => {
        dummy.position.copy(r.pos);
        dummy.rotation.set(r.rotX, r.rotY, r.rotZ);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(rockPalette[Math.floor(r.tint * rockPalette.length)]);
        rInst.setColorAt(idx, color);
      });
      rInst.castShadow = true;
      rInst.receiveShadow = true;
      rInst.instanceMatrix.needsUpdate = true;
      rInst.instanceColor.needsUpdate = true;
      this.group.add(rInst);
    }

    // 3. 遠方高點「武嶺牌樓（3275m）」與「木造觀景台」剪影（置於高處山脊鞍部，不阻擋車道）
    const buildWulingLandmark = (tPos, side, distFromEdge, isArchway) => {
      const s = this.sampleRoadAt(tPos);
      const basePos = s.position
        .clone()
        .addScaledVector(s.right, side * (halfW + distFromEdge));
      basePos.y = this._evalWulingSlopeY(s, side, distFromEdge) - 0.35;

      const grp = new THREE.Group();
      grp.position.copy(basePos);
      grp.rotation.y = Math.atan2(s.forward.x, s.forward.z) + (side < 0 ? 0.35 : -0.35);

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.90, metalness: 0.04 });
      const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x3f464e, roughness: 0.85, metalness: 0.12 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95, metalness: 0.02 });

      if (isArchway) {
        // 武嶺經典木石牌樓＋觀景階梯剪影
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.4, 3.2), stoneMat);
        plinth.position.y = 0.7;
        grp.add(plinth);
        for (const px of [-2.4, 2.4]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), woodMat);
          pillar.position.set(px, 3.8, 0);
          grp.add(pillar);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.65, 0.52), woodMat);
        beam.position.set(0, 5.65, 0);
        grp.add(beam);
        const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.18), new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.88 }));
        plaque.position.set(0, 5.65, 0.28);
        grp.add(plaque);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.45, 4), darkRoofMat);
        roof.scale.set(1.25, 1, 0.55);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 6.75, 0);
        grp.add(roof);
      } else {
        // 木造高山觀景台剪影（架高木平台＋欄杆＋涼亭斜頂）
        const deck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.35, 5.0), woodMat);
        deck.position.y = 2.2;
        grp.add(deck);
        for (const [px, pz] of [[-2.8, -2.1], [2.8, -2.1], [-2.8, 2.1], [2.8, 2.1]]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), woodMat);
          leg.position.set(px, 1.5, pz);
          grp.add(leg);
        }
        const railFront = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 0.14), woodMat);
        railFront.position.set(0, 3.25, 2.4);
        const railBack = railFront.clone();
        railBack.position.z = -2.4;
        grp.add(railFront, railBack);

        const gazeboRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 4), darkRoofMat);
        gazeboRoof.rotation.y = Math.PI / 4;
        gazeboRoof.position.set(0, 5.2, 0);
        grp.add(gazeboRoof);
        for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.22), woodMat);
          post.position.set(px, 3.4, pz);
          grp.add(post);
        }
      }
      this.group.add(grp);
    };

    // 在高處山脊鞍部與終點高點配置武嶺牌樓與木造觀景台剪影
    buildWulingLandmark(0.14, -1, 7.8, true);
    buildWulingLandmark(0.46, 1, 8.2, false);
    buildWulingLandmark(0.88, -1, 7.5, true);
  }

  /**
   * === 第 3 關：蘇花夜路專屬斷崖設施與防落石「明隧道」（全 InstancedMesh）===
   * 1. 急彎路段穿插成排混凝土柱構成的「明隧道（防落石棚架）」
   * 2. 靠海側密集排列黃黑箭頭「彎道反光導標牌（Chevron Signs）」
   * 3. 靠海側反光防撞柱
   */
  _buildSuhuaCoastalProps() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();

    const makeAligned = (pos, forward, right, up, flip180 = false) => {
      const f = flip180 ? forward.clone().negate() : forward.clone();
      const r = flip180 ? right.clone().negate() : right.clone();
      basisMat.makeBasis(r, up, f);
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    // 1. 蘇花經典防落石「明隧道」區段（3 段急彎斷崖，供第三階段掛載橘黃鈉燈）
    this.suhuaTunnelRanges = [
      [42, 74],
      [192, 228],
      [376, 412],
    ];
    this.suhuaSodiumLightPositions = [];
    const sodiumLampMats = [];
    const inTunnel = (idx) =>
      this.suhuaTunnelRanges.some(([a, b]) => idx >= a - 2 && idx <= b + 2);

    const seaPillarMats = [];
    const mtnPillarMats = [];
    const beamMats = [];
    const roofPos = [];
    const roofUvs = [];
    const roofIdx = [];
    let roofVerts = 0;

    for (const [startIdx, endIdx] of this.suhuaTunnelRanges) {
      const sEnd = Math.min(endIdx, N - 10);
      // 連續斜向鋼筋混凝土防落石頂棚（由靠山側 6.3m 斜降往靠海側 5.0m 導引落石入海）
      const baseV = roofVerts;
      for (let i = startIdx; i <= sEnd; i++) {
        const s = this.samples[i];
        const pLeft = s.position.clone().addScaledVector(s.right, -(railOffset + 1.0)).addScaledVector(s.up, 6.25);
        const pRight = s.position.clone().addScaledVector(s.right, railOffset + 0.65).addScaledVector(s.up, 5.05);
        roofPos.push(pLeft.x, pLeft.y, pLeft.z, pRight.x, pRight.y, pRight.z);
        const u = s.s / 5.0;
        roofUvs.push(u, 0, u, 1);
        if (i < sEnd) {
          const k = baseV + (i - startIdx) * 2;
          roofIdx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
          roofIdx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      roofVerts += (sEnd - startIdx + 1) * 2;

      // 每 2 個取樣點立一組靠海側厚實混凝土方柱＋靠山側支撐柱＋頂部橫樑（嚴格置於護欄外側不侵入車道）
      for (let i = startIdx; i <= sEnd; i += 2) {
        const s = this.samples[i];
        const seaPos = s.position.clone().addScaledVector(s.right, railOffset + 0.14).addScaledVector(s.up, -0.05);
        seaPillarMats.push(makeAligned(seaPos, s.forward, s.right, s.up, false));

        const mtnPos = s.position.clone().addScaledVector(s.right, -(railOffset + 0.32)).addScaledVector(s.up, -0.05);
        mtnPillarMats.push(makeAligned(mtnPos, s.forward, s.right, s.up, false));

        const beamPos = s.position.clone().addScaledVector(s.up, 5.55);
        beamMats.push(makeAligned(beamPos, s.forward, s.right, s.up, false));

        // 每 6 個取樣點在明隧道頂部等距裝設橘黃低壓鈉燈燈具（並記錄位置供動態 PointLight 物件池使用）
        if ((i - startIdx) % 6 === 2) {
          const lampPos = s.position.clone().addScaledVector(s.up, 5.22);
          sodiumLampMats.push(makeAligned(lampPos, s.forward, s.right, s.up, false));
          this.suhuaSodiumLightPositions.push(lampPos.clone().addScaledVector(s.up, -0.35));
        }
      }
    }

    const tunnelConcPBR = createSuhuaWeatheredConcretePBRMaps();
    const tunnelConcreteMat = new THREE.MeshStandardMaterial({
      map: tunnelConcPBR.map,
      bumpMap: tunnelConcPBR.bumpMap,
      bumpScale: 0.075,
      roughness: 0.94, // 高粗糙度風化黑漬與擦撞痕混凝土
      metalness: 0.02,
    });

    if (roofPos.length > 0) {
      const rGeom = new THREE.BufferGeometry();
      rGeom.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3));
      rGeom.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
      rGeom.setIndex(roofIdx);
      rGeom.computeVertexNormals();
      const roofMesh = new THREE.Mesh(rGeom, tunnelConcreteMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      this.group.add(roofMesh);
    }

    if (seaPillarMats.length > 0) {
      const seaPillarGeom = new THREE.BoxGeometry(0.56, 5.25, 0.56);
      seaPillarGeom.translate(0, 2.62, 0);
      const mtnPillarGeom = new THREE.BoxGeometry(0.65, 6.35, 0.65);
      mtnPillarGeom.translate(0, 3.17, 0);
      const beamGeom = new THREE.BoxGeometry(railOffset * 2 + 1.1, 0.42, 0.52);
      beamGeom.rotateZ(-0.105);

      const seaPillarInst = new THREE.InstancedMesh(seaPillarGeom, tunnelConcreteMat, seaPillarMats.length);
      const mtnPillarInst = new THREE.InstancedMesh(mtnPillarGeom, tunnelConcreteMat, mtnPillarMats.length);
      const beamInst = new THREE.InstancedMesh(beamGeom, tunnelConcreteMat, beamMats.length);

      seaPillarMats.forEach((m, i) => seaPillarInst.setMatrixAt(i, m));
      mtnPillarMats.forEach((m, i) => mtnPillarInst.setMatrixAt(i, m));
      beamMats.forEach((m, i) => beamInst.setMatrixAt(i, m));

      [seaPillarInst, mtnPillarInst, beamInst].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
      });
      this.group.add(seaPillarInst, mtnPillarInst, beamInst);
    }

    // 明隧道頂部等距橘黃低壓鈉燈燈管（InstancedMesh）
    if (sodiumLampMats.length > 0) {
      const lampGeom = new THREE.BoxGeometry(0.42, 0.14, 1.35);
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0xff8c1a,
        emissiveIntensity: 1.85,
        roughness: 0.25,
      });
      const lampInst = new THREE.InstancedMesh(lampGeom, lampMat, sodiumLampMats.length);
      sodiumLampMats.forEach((m, idx) => lampInst.setMatrixAt(idx, m));
      lampInst.instanceMatrix.needsUpdate = true;
      this.group.add(lampInst);
    }

    // 2. 靠海側與急彎外側密集排列「黃黑箭頭彎道反光導標牌（Chevron Signs）」（InstancedMesh）
    const leftChevronMats = [];
    const rightChevronMats = [];
    for (let i = 10; i < N - 16; i += 4) {
      if (inTunnel(i)) continue;
      const s = this.samples[i];
      if (Math.abs(s.curvature) < 0.0062) continue;
      const outerSide = s.curvature > 0 ? -1 : 1;
      const pos = s.position
        .clone()
        .addScaledVector(s.right, outerSide * (railOffset + 0.36))
        .addScaledVector(s.up, -0.04);
      const mat4 = makeAligned(pos, s.forward, s.right, s.up, false);
      if (s.curvature > 0) {
        rightChevronMats.push(mat4);
      } else {
        leftChevronMats.push(mat4);
      }
    }

    const addChevronBatch = (mats, dir) => {
      if (mats.length === 0) return;
      const cnt = mats.length;
      const postGeom = new THREE.CylinderGeometry(0.045, 0.05, 1.95, 8);
      postGeom.translate(0, 0.975, 0);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.62, metalness: 0.55 });

      const boardGeom = new THREE.BoxGeometry(0.86, 0.86, 0.08);
      boardGeom.translate(0, 1.88, 0);
      const chevTex = createChevronTexture(dir);
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.35 });
      // 夜間高反光塗層＋微弱自發光：車燈掃過瞬間跳出銳利黃黑箭頭亮光
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: chevTex,
        emissive: 0xfacc15,
        emissiveMap: chevTex,
        emissiveIntensity: 0.48,
        roughness: 0.16,
        metalness: 0.12,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.5,
      });

      const postInst = new THREE.InstancedMesh(postGeom, postMat, cnt);
      const boardInst = new THREE.InstancedMesh(
        boardGeom,
        [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
        cnt
      );
      mats.forEach((m, idx) => {
        postInst.setMatrixAt(idx, m);
        boardInst.setMatrixAt(idx, m);
      });
      postInst.instanceMatrix.needsUpdate = true;
      boardInst.instanceMatrix.needsUpdate = true;
      this.group.add(postInst, boardInst);
    };
    addChevronBatch(leftChevronMats, -1);
    addChevronBatch(rightChevronMats, 1);

    // 3. 靠海側反光防撞柱（立於水泥護欄內側邊緣，避開明隧道，InstancedMesh）
    const reflPostMats = [];
    for (let i = 8; i < N - 12; i += 5) {
      if (inTunnel(i)) continue;
      const s = this.samples[i];
      const pos = s.position
        .clone()
        .addScaledVector(s.right, railOffset - 0.24)
        .addScaledVector(s.up, 0.0);
      reflPostMats.push(makeAligned(pos, s.forward, s.right, s.up, false));
    }

    if (reflPostMats.length > 0) {
      const cnt = reflPostMats.length;
      const bodyGeom = new THREE.CylinderGeometry(0.048, 0.056, 0.78, 8);
      bodyGeom.translate(0, 0.39, 0);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48, metalness: 0.1 });

      const collarGeom = new THREE.CylinderGeometry(0.052, 0.052, 0.14, 8);
      collarGeom.translate(0, 0.58, 0);
      const collarMat = new THREE.MeshPhysicalMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 0.62,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
      });

      const bodyInst = new THREE.InstancedMesh(bodyGeom, bodyMat, cnt);
      const collarInst = new THREE.InstancedMesh(collarGeom, collarMat, cnt);
      reflPostMats.forEach((m, idx) => {
        bodyInst.setMatrixAt(idx, m);
        collarInst.setMatrixAt(idx, m);
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      collarInst.instanceMatrix.needsUpdate = true;
      this.group.add(bodyInst, collarInst);
    }
  }

  /**
   * === 第 3 關：蘇花夜路斷崖岩塊、掛網護坡、碎落石與靠海野生芒草（全 InstancedMesh）===
   */
  _buildSuhuaCliffScenery() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const inTunnel = (idx) =>
      this.suhuaTunnelRanges.some(([a, b]) => idx >= a - 3 && idx <= b + 3);

    const cliffBlockList = [];
    const wireNetList = [];
    const debrisList = [];
    const grassList = [];

    for (let i = 4; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 靠山側凹凸隨機深色斷崖岩塊（深埋貼合岩壁，打破平整切面感且杜絕急彎脫離浮空）
      if (rand(i * 37 + 5) < 0.78) {
        const count = rand(i * 37 + 6) < 0.45 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const seed = i * 89 + k * 31;
          const distFromEdge = 2.4 + rand(seed + 1) * 4.8;
          const pos = s.position
            .clone()
            .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.4)
            .addScaledVector(s.right, -(halfW + distFromEdge));
          pos.y = this._evalSuhuaSlopeY(s, -1, distFromEdge) - 1.15;
          if (!isClearOfRoad(pos, i, halfW + 2.3)) continue;

          cliffBlockList.push({
            pos,
            sx: 1.3 + rand(seed + 3) * 2.2,
            sy: 1.4 + rand(seed + 4) * 2.4,
            sz: 1.2 + rand(seed + 5) * 2.0,
            rotX: (rand(seed + 6) - 0.5) * 0.9,
            rotY: rand(seed + 7) * Math.PI * 2,
            rotZ: (rand(seed + 8) - 0.5) * 0.9,
            tint: rand(seed + 9),
          });
        }
      }

      // B. 靠山側零星掛網護坡（鋼絲防落石網，貼靠岩壁後傾絕不切入鏡頭，避開明隧道）
      if (!inTunnel(i) && i % 9 === 0 && rand(i * 53 + 11) < 0.68) {
        const distFromEdge = 3.1;
        const pos = s.position
          .clone()
          .addScaledVector(s.right, -(halfW + distFromEdge));
        pos.y = this._evalSuhuaSlopeY(s, -1, distFromEdge) + 0.15;
        if (isClearOfRoad(pos, i, halfW + 2.6)) {
          wireNetList.push({
            pos,
            right: s.right.clone(),
            up: s.up.clone(),
            forward: s.forward.clone(),
            scaleX: 0.9 + rand(i * 53 + 12) * 0.55,
            scaleY: 0.85 + rand(i * 53 + 13) * 0.5,
          });
        }
      }

      // C. 靠山側坡腳零星碎落石塊（嚴格在車道白線外緣，絕不侵入車道）
      if (rand(i * 71 + 17) < 0.62) {
        const seed = i * 131 + 3;
        const distFromEdge = 1.25 + rand(seed + 1) * 2.4;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.4)
          .addScaledVector(s.right, -(halfW + distFromEdge));
        pos.y = this._evalSuhuaSlopeY(s, -1, distFromEdge) - 0.28;
        if (isClearOfRoad(pos, i, halfW + 1.15)) {
          debrisList.push({
            pos,
            sx: 0.32 + rand(seed + 3) * 0.68,
            sy: 0.24 + rand(seed + 4) * 0.52,
            sz: 0.32 + rand(seed + 5) * 0.65,
            rotX: rand(seed + 6) * Math.PI,
            rotY: rand(seed + 7) * Math.PI * 2,
            rotZ: rand(seed + 8) * Math.PI,
            tint: rand(seed + 9),
          });
        }
      }

      // D. 靠海側懸崖邊零星野生芒草叢（貼合護欄外側坡肩）
      if (!inTunnel(i) && rand(i * 83 + 19) < 0.52) {
        const seed = i * 157 + 7;
        const distFromEdge = 1.35 + rand(seed + 1) * 2.2;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.2)
          .addScaledVector(s.right, halfW + distFromEdge);
        pos.y = this._evalSuhuaSlopeY(s, 1, distFromEdge) - 0.22;
        if (isClearOfRoad(pos, i, halfW + 1.2)) {
          grassList.push({
            pos,
            scaleH: 0.65 + rand(seed + 3) * 0.95,
            scaleW: 0.72 + rand(seed + 4) * 0.75,
            rotY: rand(seed + 5) * Math.PI * 2,
            lean: (rand(seed + 6) - 0.5) * 0.28,
          });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();
    const color = new THREE.Color();

    // 1. 斷崖岩壁塊體 InstancedMesh
    if (cliffBlockList.length > 0) {
      const rockGeom = new THREE.DodecahedronGeometry(1.15, 0);
      const suhuaRockPBR = createSuhuaMarbleShalePBRMaps();
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: suhuaRockPBR.map,
        bumpMap: suhuaRockPBR.bumpMap,
        bumpScale: 0.14,
        roughness: 0.96,
        metalness: 0.02,
        flatShading: true,
      });
      const rockInst = new THREE.InstancedMesh(rockGeom, rockMat, cliffBlockList.length);
      const cliffPalette = [0x262d38, 0x2e3642, 0x1e2530, 0x363e4a];
      cliffBlockList.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(cliffPalette[Math.floor(b.tint * cliffPalette.length)]);
        rockInst.setColorAt(idx, color);
      });
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      rockInst.instanceMatrix.needsUpdate = true;
      rockInst.instanceColor.needsUpdate = true;
      this.group.add(rockInst);
    }

    // 2. 靠山側掛網護坡 InstancedMesh
    if (wireNetList.length > 0) {
      const netGeom = new THREE.PlaneGeometry(5.6, 4.4);
      const netMat = new THREE.MeshStandardMaterial({
        map: createSlopeWireMeshTexture(),
        transparent: true,
        roughness: 0.72,
        metalness: 0.55,
        side: THREE.DoubleSide,
      });
      const netInst = new THREE.InstancedMesh(netGeom, netMat, wireNetList.length);
      const tiltMat = new THREE.Matrix4().makeRotationY(Math.PI / 2);
      const slopeMat = new THREE.Matrix4().makeRotationX(0.46);
      wireNetList.forEach((n, idx) => {
        basisMat.makeBasis(n.right, n.up, n.forward);
        basisMat.multiply(tiltMat).multiply(slopeMat);
        dummy.position.copy(n.pos);
        dummy.quaternion.setFromRotationMatrix(basisMat);
        dummy.scale.set(n.scaleX, n.scaleY, 1);
        dummy.updateMatrix();
        netInst.setMatrixAt(idx, dummy.matrix);
      });
      netInst.instanceMatrix.needsUpdate = true;
      this.group.add(netInst);
    }

    // 3. 碎落石塊 InstancedMesh
    if (debrisList.length > 0) {
      const debGeom = new THREE.DodecahedronGeometry(0.58, 0);
      const debMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0.04,
        flatShading: true,
      });
      const debInst = new THREE.InstancedMesh(debGeom, debMat, debrisList.length);
      const debPalette = [0x3b424d, 0x2d333d, 0x484f59];
      debrisList.forEach((d, idx) => {
        dummy.position.copy(d.pos);
        dummy.rotation.set(d.rotX, d.rotY, d.rotZ);
        dummy.scale.set(d.sx, d.sy, d.sz);
        dummy.updateMatrix();
        debInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(debPalette[Math.floor(d.tint * debPalette.length)]);
        debInst.setColorAt(idx, color);
      });
      debInst.instanceMatrix.needsUpdate = true;
      debInst.instanceColor.needsUpdate = true;
      this.group.add(debInst);
    }

    // 4. 靠海側野生芒草叢 InstancedMesh（優先使用 Sculta 彎曲弧面芒草叢 GLB）
    if (grassList.length > 0 && ASSETS.has('grass_clump')) {
      const grassMats = grassList.map((g) => {
        dummy.position.copy(g.pos);
        dummy.rotation.set(g.lean * 0.4, g.rotY, g.lean);
        dummy.scale.set(g.scaleW * 1.05, g.scaleH * 1.0, g.scaleW * 1.05);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
      const grassGroup = ASSETS.createInstancedGroup('grass_clump', grassMats, false, {
        onMaterial: (mat, meshName) => {
          if (meshName.toLowerCase().includes('blade')) {
            mat.color.setHex(0x243429);
          } else {
            mat.color.setHex(0x94a3b8);
          }
        },
      });
      if (grassGroup) this.group.add(grassGroup);
    } else if (grassList.length > 0) {
      const cnt = grassList.length;
      const baseGeom = new THREE.ConeGeometry(0.42, 0.95, 5);
      baseGeom.translate(0, 0.47, 0);
      const plumeGeom = new THREE.ConeGeometry(0.24, 1.15, 5);
      plumeGeom.translate(0, 1.12, 0);

      const baseInst = new THREE.InstancedMesh(
        baseGeom,
        new THREE.MeshLambertMaterial({ color: 0x243429, flatShading: true }),
        cnt
      );
      const plumeInst = new THREE.InstancedMesh(
        plumeGeom,
        new THREE.MeshLambertMaterial({ color: 0x94a3b8, flatShading: true }),
        cnt
      );
      grassList.forEach((g, idx) => {
        dummy.position.copy(g.pos);
        dummy.rotation.set(g.lean * 0.4, g.rotY, g.lean);
        dummy.scale.set(g.scaleW, g.scaleH, g.scaleW);
        dummy.updateMatrix();
        baseInst.setMatrixAt(idx, dummy.matrix);
        plumeInst.setMatrixAt(idx, dummy.matrix);
      });
      baseInst.instanceMatrix.needsUpdate = true;
      plumeInst.instanceMatrix.needsUpdate = true;
      this.group.add(baseInst, plumeInst);
    }
  }

  /**
   * === 第 2 關：雷雨中的中橫峽谷設施（全 InstancedMesh）===
   * 1. 半鑿式岩洞（太魯閣燕子口風格內凹懸空岩頂）
   * 2. 混凝土防落石明隧道（彎道貼合）
   * 3. 紅色鋼結構峽谷小橋（慈母橋／長春橋風格，橫跨溪谷路段）
   * 4. 靠溪谷側黃黑警示反光柱
   */
  _buildZhonghengGorgeProps() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();

    const makeAligned = (pos, forward, right, up) => {
      // 嚴格採用右手座標系 (X=right, Y=up, Z=-forward)，確保 setFromRotationMatrix 不會因左手系翻轉偏斜！
      basisMat.makeBasis(right, up, forward.clone().negate());
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    this.zhonghengHalfTunnels = [
      [26, 48],
      [286, 310],
    ];
    this.zhonghengGalleries = [
      [134, 164],
      [414, 446],
    ];
    this.zhonghengBridges = [
      [78, 98],
      [226, 246],
    ];
    const inSpecial = (idx) =>
      this.zhonghengHalfTunnels.some(([a, b]) => idx >= a - 2 && idx <= b + 2) ||
      this.zhonghengGalleries.some(([a, b]) => idx >= a - 2 && idx <= b + 2) ||
      this.zhonghengBridges.some(([a, b]) => idx >= a - 2 && idx <= b + 2);

    // 1. 半鑿式岩洞（靠山側挑空粗糙岩頂，高度 5.5m~8.0m 寬裕淨空不碰車頂）
    const overhangMats = [];
    for (const [a, b] of this.zhonghengHalfTunnels) {
      const end = Math.min(b, N - 8);
      for (let i = a; i <= end; i += 2) {
        const s = this.samples[i];
        const pos = s.position
          .clone()
          .addScaledVector(s.right, -1.8)
          .addScaledVector(s.up, 6.9 + Math.sin(i * 1.7) * 0.45);
        basisMat.makeBasis(s.right, s.up, s.forward);
        dummy.position.copy(pos);
        dummy.quaternion.setFromRotationMatrix(basisMat);
        dummy.scale.set(1.25 + (i % 3) * 0.14, 0.88 + (i % 2) * 0.18, 1.35);
        dummy.updateMatrix();
        overhangMats.push(dummy.matrix.clone());
      }
    }
    if (overhangMats.length > 0) {
      const ohGeom = new THREE.DodecahedronGeometry(3.2, 0);
      ohGeom.scale(1.65, 0.55, 1.25);
      const ohRockPBR = createZhonghengWetGorgeRockPBRMaps();
      const ohMat = new THREE.MeshStandardMaterial({
        map: ohRockPBR.map,
        bumpMap: ohRockPBR.bumpMap,
        bumpScale: 0.12,
        roughnessMap: ohRockPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.05,
        flatShading: true,
      });
      const ohInst = new THREE.InstancedMesh(ohGeom, ohMat, overhangMats.length);
      overhangMats.forEach((m, i) => ohInst.setMatrixAt(i, m));
      ohInst.castShadow = true;
      ohInst.receiveShadow = true;
      ohInst.instanceMatrix.needsUpdate = true;
      this.group.add(ohInst);
    }

    // 2. 混凝土防落石明隧道（靠溪谷側成排立柱＋斜頂棚＋黃色警示燈）
    const gSeaPillars = [];
    const gMtnPillars = [];
    const gBeams = [];
    const gBeaconMats = [];
    const gRoofPos = [];
    const gRoofUvs = [];
    const gRoofIdx = [];
    let gRoofV = 0;

    for (const [startIdx, endIdx] of this.zhonghengGalleries) {
      const sEnd = Math.min(endIdx, N - 10);
      const baseV = gRoofV;
      for (let i = startIdx; i <= sEnd; i++) {
        const s = this.samples[i];
        const pL = s.position.clone().addScaledVector(s.right, -(railOffset + 1.0)).addScaledVector(s.up, 6.2);
        const pR = s.position.clone().addScaledVector(s.right, railOffset + 0.65).addScaledVector(s.up, 5.05);
        gRoofPos.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
        const u = s.s / 4.8;
        gRoofUvs.push(u, 0, u, 1);
        if (i < sEnd) {
          const k = baseV + (i - startIdx) * 2;
          gRoofIdx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      gRoofV += (sEnd - startIdx + 1) * 2;

      for (let i = startIdx; i <= sEnd; i += 2) {
        const s = this.samples[i];
        gSeaPillars.push(makeAligned(s.position.clone().addScaledVector(s.right, railOffset + 0.16).addScaledVector(s.up, -0.05), s.forward, s.right, s.up));
        gMtnPillars.push(makeAligned(s.position.clone().addScaledVector(s.right, -(railOffset + 0.30)).addScaledVector(s.up, -0.05), s.forward, s.right, s.up));
        gBeams.push(makeAligned(s.position.clone().addScaledVector(s.up, 5.52), s.forward, s.right, s.up));
        if ((i - startIdx) % 6 === 2) {
          gBeaconMats.push(makeAligned(s.position.clone().addScaledVector(s.up, 5.18), s.forward, s.right, s.up));
        }
      }
    }

    const galMossPBR = createZhonghengMossyWetConcretePBRMaps();
    const galMat = new THREE.MeshStandardMaterial({
      map: galMossPBR.map,
      bumpMap: galMossPBR.bumpMap,
      bumpScale: 0.07,
      roughness: 0.78,
      metalness: 0.04,
    });
    if (gRoofPos.length > 0) {
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(gRoofPos, 3));
      rg.setAttribute('uv', new THREE.Float32BufferAttribute(gRoofUvs, 2));
      rg.setIndex(gRoofIdx);
      rg.computeVertexNormals();
      const rMesh = new THREE.Mesh(rg, galMat);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      this.group.add(rMesh);
    }
    if (gSeaPillars.length > 0) {
      const spG = new THREE.BoxGeometry(0.54, 5.2, 0.54); spG.translate(0, 2.6, 0);
      const mpG = new THREE.BoxGeometry(0.62, 6.3, 0.62); mpG.translate(0, 3.15, 0);
      const bmG = new THREE.BoxGeometry(railOffset * 2 + 1.1, 0.40, 0.48); bmG.rotateZ(-0.10);
      const spInst = new THREE.InstancedMesh(spG, galMat, gSeaPillars.length);
      const mpInst = new THREE.InstancedMesh(mpG, galMat, gMtnPillars.length);
      const bmInst = new THREE.InstancedMesh(bmG, galMat, gBeams.length);
      gSeaPillars.forEach((m, i) => spInst.setMatrixAt(i, m));
      gMtnPillars.forEach((m, i) => mpInst.setMatrixAt(i, m));
      gBeams.forEach((m, i) => bmInst.setMatrixAt(i, m));
      [spInst, mpInst, bmInst].forEach((inst) => {
        inst.castShadow = true; inst.receiveShadow = true; inst.instanceMatrix.needsUpdate = true;
      });
      this.group.add(spInst, mpInst, bmInst);
    }
    if (gBeaconMats.length > 0) {
      const bcGeom = new THREE.BoxGeometry(0.38, 0.14, 1.1);
      const bcMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const bcInst = new THREE.InstancedMesh(bcGeom, bcMat, gBeaconMats.length);
      gBeaconMats.forEach((m, i) => bcInst.setMatrixAt(i, m));
      bcInst.instanceMatrix.needsUpdate = true;
      this.group.add(bcInst);
    }

    // 3. 紅色鋼結構峽谷小橋（雙側桁架紅鋼拱門，全 InstancedMesh）
    const bridgeFrameMats = [];
    for (const [startIdx, endIdx] of this.zhonghengBridges) {
      const sEnd = Math.min(endIdx, N - 10);
      for (let i = startIdx; i <= sEnd; i += 2) {
        const s = this.samples[i];
        bridgeFrameMats.push(makeAligned(s.position.clone().addScaledVector(s.up, -0.05), s.forward, s.right, s.up));
      }
    }
    if (bridgeFrameMats.length > 0) {
      const wHalf = railOffset + 0.30;
      const pL = new THREE.BoxGeometry(0.28, 5.8, 0.28); pL.translate(-wHalf, 2.9, 0);
      const pR = new THREE.BoxGeometry(0.28, 5.8, 0.28); pR.translate(wHalf, 2.9, 0);
      const topBar = new THREE.BoxGeometry(wHalf * 2 + 0.28, 0.30, 0.28); topBar.translate(0, 5.75, 0);
      const dL = new THREE.BoxGeometry(0.18, 2.1, 0.18); dL.rotateZ(-0.78); dL.translate(-wHalf + 0.72, 5.05, 0);
      const dR = new THREE.BoxGeometry(0.18, 2.1, 0.18); dR.rotateZ(0.78); dR.translate(wHalf - 0.72, 5.05, 0);
      const railL = new THREE.BoxGeometry(0.20, 0.18, 4.8); railL.translate(-wHalf, 1.35, 0);
      const railR = new THREE.BoxGeometry(0.20, 0.18, 4.8); railR.translate(wHalf, 1.35, 0);
      const frameGeom = mergeGeometries([pL, pR, topBar, dL, dR, railL, railR], false);
      [pL, pR, topBar, dL, dR, railL, railR].forEach((g) => g.dispose());

      const redSteelMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.48,
        metalness: 0.55,
      });
      const bInst = new THREE.InstancedMesh(frameGeom, redSteelMat, bridgeFrameMats.length);
      bridgeFrameMats.forEach((m, i) => bInst.setMatrixAt(i, m));
      bInst.castShadow = true;
      bInst.receiveShadow = true;
      bInst.instanceMatrix.needsUpdate = true;
      this.group.add(bInst);
    }

    // 4. 靠溪谷側「黃黑警示反光柱」（InstancedMesh）
    const bollardMats = [];
    for (let i = 6; i < N - 10; i += 4) {
      if (inSpecial(i)) continue;
      const s = this.samples[i];
      const pos = s.position.clone().addScaledVector(s.right, railOffset - 0.24);
      bollardMats.push(makeAligned(pos, s.forward, s.right, s.up));
    }
    if (bollardMats.length > 0) {
      const cnt = bollardMats.length;
      const bGeom = new THREE.CylinderGeometry(0.05, 0.058, 0.80, 8);
      bGeom.translate(0, 0.40, 0);
      const bMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.12 });

      const s1 = new THREE.CylinderGeometry(0.055, 0.055, 0.11, 8); s1.translate(0, 0.60, 0);
      const s2 = new THREE.CylinderGeometry(0.056, 0.056, 0.11, 8); s2.translate(0, 0.36, 0);
      const stripeGeom = mergeGeometries([s1, s2], false);
      s1.dispose(); s2.dispose();
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.1 });

      const bInst = new THREE.InstancedMesh(bGeom, bMat, cnt);
      const sInst = new THREE.InstancedMesh(stripeGeom, stripeMat, cnt);
      bollardMats.forEach((m, i) => {
        bInst.setMatrixAt(i, m);
        sInst.setMatrixAt(i, m);
      });
      bInst.instanceMatrix.needsUpdate = true;
      sInst.instanceMatrix.needsUpdate = true;
      this.group.add(bInst, sInst);
    }
  }

  /**
   * === 第 2 關：中橫高聳峽谷岩塊、排水溝碎落石、岩縫蕨類與垂掛藤蔓（全 InstancedMesh）===
   */
  _buildZhonghengGorgeScenery() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const cragList = [];
    const debrisList = [];
    const fernList = [];
    const vineList = [];

    for (let i = 4; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 靠山側高聳垂直凹凸岩塊（深埋貼合垂直岩壁，徹底杜絕脫離浮空）
      if (rand(i * 41 + 3) < 0.78) {
        const count = rand(i * 41 + 4) < 0.42 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const seed = i * 97 + k * 29;
          const distFromEdge = 2.5 + rand(seed + 1) * 3.4;
          const pos = s.position
            .clone()
            .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.2)
            .addScaledVector(s.right, -(halfW + distFromEdge));
          pos.y = this._evalZhonghengSlopeY(s, -1, distFromEdge) - 1.85;
          if (!isClearOfRoad(pos, i, halfW + 2.3)) continue;
          cragList.push({
            pos,
            sx: 1.3 + rand(seed + 3) * 2.1,
            sy: 1.6 + rand(seed + 4) * 2.8,
            sz: 1.2 + rand(seed + 5) * 1.9,
            rotX: (rand(seed + 6) - 0.5) * 0.8,
            rotY: rand(seed + 7) * Math.PI * 2,
            rotZ: (rand(seed + 8) - 0.5) * 0.8,
            tint: rand(seed + 9),
          });
        }
      }

      // B. 路肩排水溝旁零星碎落石（嚴格限制於排水溝與路肩外緣，絕不堵主車道）
      if (rand(i * 61 + 11) < 0.58) {
        const seed = i * 131 + 5;
        const distFromEdge = 1.05 + rand(seed + 1) * 1.45;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.3)
          .addScaledVector(s.right, -(halfW + distFromEdge));
        pos.y = this._evalZhonghengSlopeY(s, -1, distFromEdge) - 0.25;
        if (isClearOfRoad(pos, i, halfW + 0.98)) {
          debrisList.push({
            pos,
            sx: 0.26 + rand(seed + 3) * 0.52,
            sy: 0.20 + rand(seed + 4) * 0.42,
            sz: 0.26 + rand(seed + 5) * 0.48,
            rotX: rand(seed + 6) * Math.PI,
            rotY: rand(seed + 7) * Math.PI * 2,
            rotZ: rand(seed + 8) * Math.PI,
            tint: rand(seed + 9),
          });
        }
      }

      // C. 附著於潮濕岩縫上的蕨類叢
      if (rand(i * 73 + 17) < 0.65) {
        const seed = i * 149 + 7;
        const distFromEdge = 1.65 + rand(seed + 1) * 3.2;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 1.4)
          .addScaledVector(s.right, -(halfW + distFromEdge));
        pos.y = this._evalZhonghengSlopeY(s, -1, distFromEdge) - 0.28;
        if (isClearOfRoad(pos, i, halfW + 1.5)) {
          fernList.push({
            pos,
            scale: 0.65 + rand(seed + 3) * 0.95,
            rotY: rand(seed + 4) * Math.PI * 2,
            tint: rand(seed + 5),
          });
        }
      }

      // D. 岩壁高處垂掛藤蔓（位於高處岩縫，絕不垂入主車道）
      if (rand(i * 89 + 23) < 0.36) {
        const seed = i * 173 + 9;
        const distFromEdge = 2.0 + rand(seed + 1) * 2.2;
        const pos = s.position
          .clone()
          .addScaledVector(s.right, -(halfW + distFromEdge));
        pos.y = s.position.y + 5.6 + rand(seed + 2) * 3.4;
        if (isClearOfRoad(pos, i, halfW + 1.85)) {
          vineList.push({
            pos,
            scaleY: 0.8 + rand(seed + 3) * 0.85,
            rotY: rand(seed + 4) * Math.PI * 2,
          });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (cragList.length > 0) {
      const cragWetPBR = createZhonghengWetGorgeRockPBRMaps();
      const cInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1.15, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: cragWetPBR.map,
          bumpMap: cragWetPBR.bumpMap,
          bumpScale: 0.12,
          roughnessMap: cragWetPBR.roughnessMap,
          roughness: 1.0,
          metalness: 0.05,
          flatShading: true,
        }),
        cragList.length
      );
      const pal = [0x2b333e, 0x353e4a, 0x222933, 0x3d4652];
      cragList.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        cInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(pal[Math.floor(b.tint * pal.length)]);
        cInst.setColorAt(idx, color);
      });
      cInst.castShadow = true; cInst.receiveShadow = true;
      cInst.instanceMatrix.needsUpdate = true; cInst.instanceColor.needsUpdate = true;
      this.group.add(cInst);
    }

    if (debrisList.length > 0) {
      const dInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.04, flatShading: true }),
        debrisList.length
      );
      const pal = [0x424a54, 0x333a44, 0x4e5661];
      debrisList.forEach((d, idx) => {
        dummy.position.copy(d.pos);
        dummy.rotation.set(d.rotX, d.rotY, d.rotZ);
        dummy.scale.set(d.sx, d.sy, d.sz);
        dummy.updateMatrix();
        dInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(pal[Math.floor(d.tint * pal.length)]);
        dInst.setColorAt(idx, color);
      });
      dInst.instanceMatrix.needsUpdate = true; dInst.instanceColor.needsUpdate = true;
      this.group.add(dInst);
    }

    if (fernList.length > 0) {
      const fInst = new THREE.InstancedMesh(
        createCliffFernGeometry(),
        new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
        fernList.length
      );
      const pal = [0x223d28, 0x2b4a30, 0x1c3322, 0x315235];
      fernList.forEach((f, idx) => {
        dummy.position.copy(f.pos);
        dummy.rotation.set(0, f.rotY, -0.35);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(pal[Math.floor(f.tint * pal.length)]);
        fInst.setColorAt(idx, color);
      });
      fInst.instanceMatrix.needsUpdate = true; fInst.instanceColor.needsUpdate = true;
      this.group.add(fInst);
    }

    if (vineList.length > 0) {
      const vInst = new THREE.InstancedMesh(
        createHangingVineGeometry(),
        new THREE.MeshLambertMaterial({ color: 0x243f29, flatShading: true }),
        vineList.length
      );
      vineList.forEach((v, idx) => {
        dummy.position.copy(v.pos);
        dummy.rotation.set(0, v.rotY, 0);
        dummy.scale.set(1, v.scaleY, 1);
        dummy.updateMatrix();
        vInst.setMatrixAt(idx, dummy.matrix);
      });
      vInst.instanceMatrix.needsUpdate = true;
      this.group.add(vInst);
    }
  }

  /**
   * === 第 1 關：台三線客庄路側設施與標誌（全 InstancedMesh）===
   * 1. 藍色「台3線」省道盾牌路標
   * 2. 黃底黑字「測速照相」警示牌
   * 3. 區間測速門架（橫跨雙車道高淨空）
   * 4. 間歇出現的客庄紅磚矮牆與路邊小型伯公廟（土地公廟）
   */
  _buildTai3HakkaProps() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();

    // 嚴格採用右手座標系 (X=right, Y=up, Z=-forward)
    const makeAligned = (pos, forward, right, up) => {
      basisMat.makeBasis(right, up, forward.clone().negate());
      dummy.position.copy(pos);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    const occupied = new Set();
    const isSlotFree = (side, idx, gap = 4) => {
      for (let d = -gap; d <= gap; d++) {
        if (occupied.has(`${side}:${idx + d}`)) return false;
      }
      return true;
    };
    const markSlot = (side, idx) => occupied.add(`${side}:${idx}`);

    // 1. 區間測速門架（3 座橫跨公路，立柱嚴格置於雙側護欄外緣不侵入車道）
    const gantryIndices = [48, 224, 412];
    const gantryMats = [];
    for (const idx of gantryIndices) {
      if (idx >= N - 14) continue;
      markSlot(-1, idx);
      markSlot(1, idx);
      const s = this.samples[idx];
      gantryMats.push(makeAligned(s.position.clone().addScaledVector(s.up, -0.05), s.forward, s.right, s.up));
    }
    if (gantryMats.length > 0) {
      const cnt = gantryMats.length;
      const wHalf = railOffset + 0.48;
      const legL = new THREE.CylinderGeometry(0.16, 0.20, 6.2, 8); legL.translate(-wHalf, 3.1, 0);
      const legR = new THREE.CylinderGeometry(0.16, 0.20, 6.2, 8); legR.translate(wHalf, 3.1, 0);
      const topTruss = new THREE.BoxGeometry(wHalf * 2 + 0.4, 0.42, 0.34); topTruss.translate(0, 6.0, 0);
      const camL = new THREE.BoxGeometry(0.32, 0.26, 0.44); camL.translate(-2.4, 5.62, 0.16);
      const camR = new THREE.BoxGeometry(0.32, 0.26, 0.44); camR.translate(2.4, 5.62, 0.16);
      const gantryGeom = mergeGeometries([legL, legR, topTruss, camL, camR], false);
      [legL, legR, topTruss, camL, camR].forEach((g) => g.dispose());

      const gantryMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.62 });
      const gantryInst = new THREE.InstancedMesh(gantryGeom, gantryMat, cnt);

      const signBoardGeom = new THREE.BoxGeometry(5.6, 1.05, 0.10);
      signBoardGeom.translate(0, 6.18, 0.22);
      const gantrySignTex = createGantrySignTexture();
      const sEdge = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.6 });
      const sFace = new THREE.MeshStandardMaterial({ map: gantrySignTex, roughness: 0.35, metalness: 0.15 });
      const signInst = new THREE.InstancedMesh(signBoardGeom, [sEdge, sEdge, sEdge, sEdge, sFace, sFace], cnt);

      gantryMats.forEach((m, i) => {
        gantryInst.setMatrixAt(i, m);
        signInst.setMatrixAt(i, m);
      });
      gantryInst.castShadow = true; gantryInst.receiveShadow = true;
      gantryInst.instanceMatrix.needsUpdate = true;
      signInst.instanceMatrix.needsUpdate = true;
      this.group.add(gantryInst, signInst);
    }

    // 2. 路邊小型伯公廟（土地公廟，4 座立於寬敞路肩旁，全 InstancedMesh）
    const shrineIndices = [32, 148, 304, 466];
    const shrineMats = [];
    for (const idx of shrineIndices) {
      if (idx >= N - 16) continue;
      const side = idx % 2 === 0 ? -1 : 1;
      markSlot(side, idx);
      const s = this.samples[idx];
      const dist = 2.65;
      const pos = s.position.clone().addScaledVector(s.right, side * (this.roadWidth * 0.5 + dist));
      pos.y = this._evalTai3SlopeY(s, side, dist) - 0.15;
      shrineMats.push(makeAligned(pos, s.forward, s.right, s.up));
    }
    if (shrineMats.length > 0) {
      const cnt = shrineMats.length;
      const plinth = new THREE.BoxGeometry(2.6, 0.35, 2.4); plinth.translate(0, 0.175, 0);
      const body = new THREE.BoxGeometry(2.1, 1.85, 1.85); body.translate(0, 1.25, 0);
      const burner = new THREE.CylinderGeometry(0.24, 0.18, 0.55, 8); burner.translate(0, 0.62, 1.15);
      const bodyGeom = mergeGeometries([plinth, body, burner], false);
      [plinth, body, burner].forEach((g) => g.dispose());
      const hakkaBrickPBR = createHakkaRedBrickPBRMaps();
      const brickMat = new THREE.MeshStandardMaterial({
        map: hakkaBrickPBR.map,
        bumpMap: hakkaBrickPBR.bumpMap,
        bumpScale: 0.06,
        roughness: 0.95,
        metalness: 0.02,
      });

      const roofGeom = new THREE.ConeGeometry(2.15, 1.15, 4);
      roofGeom.scale(1.15, 1.0, 1.05);
      roofGeom.rotateY(Math.PI / 4);
      roofGeom.translate(0, 2.68, 0);
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82, metalness: 0.08 });

      const bodyInst = new THREE.InstancedMesh(bodyGeom, brickMat, cnt);
      const roofInst = new THREE.InstancedMesh(roofGeom, roofMat, cnt);
      shrineMats.forEach((m, i) => {
        bodyInst.setMatrixAt(i, m);
        roofInst.setMatrixAt(i, m);
      });
      [bodyInst, roofInst].forEach((inst) => {
        inst.castShadow = true; inst.receiveShadow = true; inst.instanceMatrix.needsUpdate = true;
      });
      this.group.add(bodyInst, roofInst);
    }

    // 3. 藍色「台3線」省道盾牌路標（間歇排列於右側與左側路肩，InstancedMesh）
    const shieldMats = [];
    for (let i = 12; i < N - 16; i += 22) {
      const side = (i / 22) % 2 === 0 ? 1 : -1;
      if (!isSlotFree(side, i, 3)) continue;
      markSlot(side, i);
      const s = this.samples[i];
      const pos = s.position.clone().addScaledVector(s.right, side * (railOffset + 0.52)).addScaledVector(s.up, -0.05);
      shieldMats.push(makeAligned(pos, s.forward, s.right, s.up));
    }
    if (shieldMats.length > 0) {
      const cnt = shieldMats.length;
      const postGeom = new THREE.CylinderGeometry(0.045, 0.05, 2.25, 8); postGeom.translate(0, 1.12, 0);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.50, metalness: 0.58 });
      const boardGeom = new THREE.BoxGeometry(0.76, 0.82, 0.06); boardGeom.translate(0, 2.15, 0);
      const sTex = createTai3ShieldTexture();
      const sEdge = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 });
      const sFace = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.34, metalness: 0.14 });
      const pInst = new THREE.InstancedMesh(postGeom, postMat, cnt);
      const bInst = new THREE.InstancedMesh(boardGeom, [sEdge, sEdge, sEdge, sEdge, sFace, sFace], cnt);
      shieldMats.forEach((m, i) => { pInst.setMatrixAt(i, m); bInst.setMatrixAt(i, m); });
      pInst.castShadow = true; bInst.castShadow = true;
      pInst.instanceMatrix.needsUpdate = true; bInst.instanceMatrix.needsUpdate = true;
      this.group.add(pInst, bInst);
    }

    // 4. 黃底黑字「測速照相警示牌」（醒目配置於加速路段，InstancedMesh）
    const speedCamMats = [];
    for (let i = 20; i < N - 20; i += 32) {
      const side = 1;
      if (!isSlotFree(side, i, 3)) continue;
      markSlot(side, i);
      const s = this.samples[i];
      const pos = s.position.clone().addScaledVector(s.right, side * (railOffset + 0.58)).addScaledVector(s.up, -0.05);
      speedCamMats.push(makeAligned(pos, s.forward, s.right, s.up));
    }
    if (speedCamMats.length > 0) {
      const cnt = speedCamMats.length;
      const postGeom = new THREE.CylinderGeometry(0.048, 0.052, 2.35, 8); postGeom.translate(0, 1.17, 0);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.52, metalness: 0.55 });
      const boardGeom = new THREE.BoxGeometry(0.90, 0.90, 0.07); boardGeom.translate(0, 2.25, 0);
      const camTex = createSpeedCamSignTexture();
      const cEdge = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
      const cFace = new THREE.MeshStandardMaterial({ map: camTex, roughness: 0.32, metalness: 0.12 });
      const pInst = new THREE.InstancedMesh(postGeom, postMat, cnt);
      const bInst = new THREE.InstancedMesh(boardGeom, [cEdge, cEdge, cEdge, cEdge, cFace, cFace], cnt);
      speedCamMats.forEach((m, i) => { pInst.setMatrixAt(i, m); bInst.setMatrixAt(i, m); });
      pInst.castShadow = true; bInst.castShadow = true;
      pInst.instanceMatrix.needsUpdate = true; bInst.instanceMatrix.needsUpdate = true;
      this.group.add(pInst, bInst);
    }

    // 5. 間歇出現的客庄紅磚矮牆（InstancedMesh）
    const wallMats = [];
    for (let i = 16; i < N - 20; i += 26) {
      const side = (i / 26) % 2 === 0 ? -1 : 1;
      if (!isSlotFree(side, i, 4)) continue;
      for (let k = 0; k < 3; k++) {
        const idx = i + k * 2;
        if (idx >= N - 14) break;
        markSlot(side, idx);
        const s = this.samples[idx];
        const dist = 1.65;
        const pos = s.position.clone().addScaledVector(s.right, side * (this.roadWidth * 0.5 + dist));
        pos.y = this._evalTai3SlopeY(s, side, dist) - 0.18;
        wallMats.push(makeAligned(pos, s.forward, s.right, s.up));
      }
    }
    if (wallMats.length > 0) {
      const wallGeom = new THREE.BoxGeometry(0.32, 1.15, 4.4);
      wallGeom.translate(0, 0.55, 0);
      const wallBrickPBR = createHakkaRedBrickPBRMaps();
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallBrickPBR.map,
        bumpMap: wallBrickPBR.bumpMap,
        bumpScale: 0.065,
        roughness: 0.95,
        metalness: 0.02,
      });
      const wallInst = new THREE.InstancedMesh(wallGeom, wallMat, wallMats.length);
      wallMats.forEach((m, i) => wallInst.setMatrixAt(i, m));
      wallInst.castShadow = true; wallInst.receiveShadow = true;
      wallInst.instanceMatrix.needsUpdate = true;
      this.group.add(wallInst);
    }
  }

  /**
   * === 第 1 關：台三線客庄丘陵農村地景（全 InstancedMesh）===
   * 1. 依山勢排列的階梯狀茶園灌木帶（貼合丘陵坡度起伏，非人工塑膠地毯）
   * 2. 成簇竹林（自然隨機高度／角度／間距）
   * 3. 盛開白色花冠的油桐樹（五月雪）
   * 4. 遠處山凹間散落的客庄紅磚瓦舍剪影
   */
  _buildTai3HakkaScenery() {
    const N = this.sampleCount;
    const halfW = this.roadWidth * 0.5;
    const rand = (seed) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    const isClearOfRoad = (pos, sampleIdx, minDist) => {
      const minSq = minDist * minDist;
      const start = Math.max(0, sampleIdx - 34);
      const end = Math.min(N, sampleIdx + 34);
      for (let j = start; j <= end; j += 4) {
        const rp = this.samples[j].position;
        const dx = pos.x - rp.x;
        const dz = pos.z - rp.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    };

    const teaList = [];
    const bambooList = [];
    const tungList = [];
    const houseList = [];

    for (let i = 4; i < N - 6; i++) {
      const s = this.samples[i];

      // A. 階梯狀茶園灌木帶（在緩坡區段沿等高線分 3 階梯排列，具自然空隙與高度起伏）
      if (i % 2 === 0 && Math.sin(i * 0.08) > -0.15) {
        const side = Math.sin(i * 0.045) >= 0 ? -1 : 1;
        for (const row of [0, 1, 2]) {
          const seed = i * 53 + row * 19;
          if (rand(seed) < 0.18) continue; // 自然田埂與空隙
          const distFromEdge = 4.2 + row * 3.1 + (rand(seed + 1) - 0.5) * 0.7;
          const pos = s.position
            .clone()
            .addScaledVector(s.forward, (rand(seed + 2) - 0.5) * 0.8)
            .addScaledVector(s.right, side * (halfW + distFromEdge));
          pos.y = this._evalTai3SlopeY(s, side, distFromEdge) - 0.28;
          if (!isClearOfRoad(pos, i, halfW + 3.2)) continue;
          teaList.push({
            pos,
            yaw: Math.atan2(s.forward.x, s.forward.z) + (rand(seed + 3) - 0.5) * 0.18,
            sx: 1.25 + rand(seed + 4) * 0.55,
            sy: 0.65 + rand(seed + 5) * 0.35,
            sz: 2.8 + rand(seed + 6) * 1.4,
            tint: rand(seed + 7),
          });
        }
      }

      // B. 成簇竹林（非均勻隨機散佈於兩側山坡）
      if (rand(i * 41 + 9) < 0.44) {
        const seed = i * 89 + 7;
        const side = rand(seed + 1) < 0.55 ? -1 : 1;
        const distFromEdge = 3.6 + rand(seed + 2) * 12.5;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 3) - 0.5) * 2.0)
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        pos.y = this._evalTai3SlopeY(s, side, distFromEdge) - 0.45;
        if (isClearOfRoad(pos, i, halfW + 3.0)) {
          bambooList.push({
            pos,
            scaleH: 0.78 + rand(seed + 4) * 0.65,
            scaleW: 0.85 + rand(seed + 5) * 0.45,
            rotY: rand(seed + 6) * Math.PI * 2,
            tint: rand(seed + 7),
          });
        }
      }

      // C. 盛開白色花冠的油桐樹（高度、旋轉與間距完全隨機變化）
      if (rand(i * 67 + 13) < 0.52) {
        const seed = i * 113 + 5;
        const side = rand(seed + 1) < 0.52 ? -1 : 1;
        const distFromEdge = 3.8 + rand(seed + 2) * 14.5;
        const pos = s.position
          .clone()
          .addScaledVector(s.forward, (rand(seed + 3) - 0.5) * 2.2)
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        pos.y = this._evalTai3SlopeY(s, side, distFromEdge) - 0.55;
        if (isClearOfRoad(pos, i, halfW + 3.2)) {
          tungList.push({
            pos,
            scaleH: 0.75 + rand(seed + 4) * 0.78,
            scaleW: 0.82 + rand(seed + 5) * 0.65,
            rotY: rand(seed + 6) * Math.PI * 2,
            tint: rand(seed + 7),
          });
        }
      }

      // D. 遠處山凹間散落的客庄紅磚瓦舍剪影
      if (i % 24 === 8 && rand(i * 91 + 3) < 0.75) {
        const seed = i * 151 + 11;
        const side = rand(seed + 1) < 0.5 ? -1 : 1;
        const distFromEdge = 17.5 + rand(seed + 2) * 14.0;
        const pos = s.position
          .clone()
          .addScaledVector(s.right, side * (halfW + distFromEdge));
        pos.y = this._evalTai3SlopeY(s, side, distFromEdge) - 0.45;
        if (isClearOfRoad(pos, i, halfW + 14.0)) {
          houseList.push({
            pos,
            rotY: Math.atan2(s.forward.x, s.forward.z) + (rand(seed + 3) - 0.5) * 1.4,
            scale: 0.85 + rand(seed + 4) * 0.45,
          });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. 階梯狀茶園灌木帶 InstancedMesh（優先使用 Sculta 平滑有機茶叢 GLB）
    if (teaList.length > 0 && ASSETS.has('bush_cluster')) {
      const teaPalette = [0x35532c, 0x466334, 0x587139, 0x2d4827, 0x677a3c];
      const teaMats = [];
      const teaColors = [];
      teaList.forEach((t) => {
        dummy.position.set(t.pos.x, t.pos.y - 0.14 * t.sy, t.pos.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.sx * 0.86, t.sy * 0.82, t.sz * 0.86);
        dummy.updateMatrix();
        teaMats.push(dummy.matrix.clone());
        teaColors.push(new THREE.Color(teaPalette[Math.floor(t.tint * teaPalette.length)]));
      });
      const teaGroup = ASSETS.createInstancedGroup('bush_cluster', teaMats, true, {
        colors: teaColors,
      });
      if (teaGroup) this.group.add(teaGroup);
    } else if (teaList.length > 0) {
      const tGeom = new THREE.DodecahedronGeometry(0.75, 0);
      const tMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0, flatShading: true });
      const tInst = new THREE.InstancedMesh(tGeom, tMat, teaList.length);
      // 層次豐富的深綠、橄欖綠與受光暖黃綠（絕無螢光塑膠綠）
      const teaPalette = [0x35532c, 0x466334, 0x587139, 0x2d4827, 0x677a3c];
      teaList.forEach((t, idx) => {
        dummy.position.set(t.pos.x, t.pos.y + 0.35 * t.sy, t.pos.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        tInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(teaPalette[Math.floor(t.tint * teaPalette.length)]);
        tInst.setColorAt(idx, color);
      });
      tInst.castShadow = true; tInst.receiveShadow = true;
      tInst.instanceMatrix.needsUpdate = true; tInst.instanceColor.needsUpdate = true;
      this.group.add(tInst);
    }

    // 2. 成簇竹林 InstancedMesh
    if (bambooList.length > 0) {
      const bGeom = createBambooClusterGeometry();
      const bMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const bInst = new THREE.InstancedMesh(bGeom, bMat, bambooList.length);
      const bamPalette = [0x4c7c3e, 0x5b8a45, 0x3f6b36, 0x67944b];
      bambooList.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.scaleW, b.scaleH, b.scaleW);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(bamPalette[Math.floor(b.tint * bamPalette.length)]);
        bInst.setColorAt(idx, color);
      });
      bInst.castShadow = true; bInst.receiveShadow = true;
      bInst.instanceMatrix.needsUpdate = true; bInst.instanceColor.needsUpdate = true;
      this.group.add(bInst);
    }

    // 3. 盛開白色花冠的油桐樹（優先使用 Sculta 精雕分岔平滑油桐樹 GLB）
    if (tungList.length > 0 && ASSETS.has('tung_tree')) {
      const tungPalette = [0xdbe8d4, 0xe8f2dc, 0xcfdfcb, 0xf2f4db];
      const tungMats = [];
      const tungColors = [];
      tungList.forEach((t) => {
        dummy.position.copy(t.pos);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scaleW * 1.12, t.scaleH * 1.12, t.scaleW * 1.12);
        dummy.updateMatrix();
        tungMats.push(dummy.matrix.clone());
        tungColors.push(new THREE.Color(tungPalette[Math.floor(t.tint * tungPalette.length)]));
      });
      const tungGroup = ASSETS.createInstancedGroup('tung_tree', tungMats, true, {
        colors: tungColors,
        colorTargetNames: ['foliage'],
      });
      if (tungGroup) this.group.add(tungGroup);
    } else if (tungList.length > 0) {
      const cnt = tungList.length;
      const trunkGeom = new THREE.CylinderGeometry(0.16, 0.28, 3.6, 6); trunkGeom.translate(0, 1.8, 0);
      const leafGeom = new THREE.DodecahedronGeometry(1.85, 0);
      const bloomGeom = new THREE.DodecahedronGeometry(1.65, 0);

      const trunkInst = new THREE.InstancedMesh(trunkGeom, new THREE.MeshLambertMaterial({ color: 0x5d4736, flatShading: true }), cnt);
      const leafInst = new THREE.InstancedMesh(leafGeom, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), cnt);
      const bloomInst = new THREE.InstancedMesh(bloomGeom, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), cnt);

      const leafPalette = [0x3c6b36, 0x4b7a3d, 0x335d30];
      const bloomPalette = [0xf8fafc, 0xfefce8, 0xf1f5f9, 0xfffbeb];

      tungList.forEach((t, idx) => {
        dummy.position.copy(t.pos);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scaleW, t.scaleH, t.scaleW);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.pos.x, t.pos.y + 3.7 * t.scaleH, t.pos.z);
        dummy.scale.set(t.scaleW * 1.25, t.scaleH * 0.72, t.scaleW * 1.2);
        dummy.updateMatrix();
        leafInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.pos.x + Math.cos(t.rotY) * 0.35, t.pos.y + 4.45 * t.scaleH, t.pos.z + Math.sin(t.rotY) * 0.35);
        dummy.scale.set(t.scaleW * 1.15, t.scaleH * 0.58, t.scaleW * 1.12);
        dummy.updateMatrix();
        bloomInst.setMatrixAt(idx, dummy.matrix);

        color.setHex(leafPalette[Math.floor(t.tint * leafPalette.length)]);
        leafInst.setColorAt(idx, color);
        color.setHex(bloomPalette[Math.floor(t.tint * bloomPalette.length)]);
        bloomInst.setColorAt(idx, color);
      });
      [trunkInst, leafInst, bloomInst].forEach((inst) => {
        inst.castShadow = true; inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
      this.group.add(trunkInst, leafInst, bloomInst);
    }

    // 4. 遠處山凹客庄紅磚瓦舍剪影 InstancedMesh
    if (houseList.length > 0) {
      const cnt = houseList.length;
      const hBodyGeom = new THREE.BoxGeometry(6.8, 3.4, 4.8); hBodyGeom.translate(0, 1.7, 0);
      const hRoofGeom = new THREE.ConeGeometry(5.2, 2.0, 4);
      hRoofGeom.scale(1.15, 1.0, 0.85);
      hRoofGeom.rotateY(Math.PI / 4);
      hRoofGeom.translate(0, 4.3, 0);

      const houseBrickPBR = createHakkaRedBrickPBRMaps();
      const bodyInst = new THREE.InstancedMesh(
        hBodyGeom,
        new THREE.MeshStandardMaterial({
          map: houseBrickPBR.map,
          bumpMap: houseBrickPBR.bumpMap,
          bumpScale: 0.055,
          roughness: 0.95,
          metalness: 0.02,
        }),
        cnt
      );
      const roofInst = new THREE.InstancedMesh(hRoofGeom, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 }), cnt);
      houseList.forEach((h, idx) => {
        dummy.position.copy(h.pos);
        dummy.rotation.set(0, h.rotY, 0);
        dummy.scale.setScalar(h.scale);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(idx, dummy.matrix);
        roofInst.setMatrixAt(idx, dummy.matrix);
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      roofInst.instanceMatrix.needsUpdate = true;
      this.group.add(bodyInst, roofInst);
    }
  }
}
