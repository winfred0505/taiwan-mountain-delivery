/**
 * scorecard.js
 * 一鍵匯出 16:9（1280×720）「台灣山道追焦成績單 PNG」：
 * 結合當下 3D 遊戲畫面截圖、追焦動態速度線、省道藍盾牌、星等、無碰撞印章與老闆嗆聲語錄。
 */

import { getLang, getStageText, getPresetText, getBedText } from './i18n.js';

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export function exportScorecardPNG({
  sourceCanvas,
  stage,
  presetId,
  bedId,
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
}) {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const isZh = getLang() === 'zh';
  const stageText = getStageText(stage.id);
  const presetText = getPresetText(presetId);
  const bedText = getBedText(bedId);

  // 1. 繪製 3D 遊戲實景畫面作為底圖
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);
  if (sourceCanvas) {
    try {
      ctx.drawImage(sourceCanvas, 0, 0, W, H);
    } catch {
      // 若 WebGL 無法擷取則保留深色底圖
    }
  }

  // 2. 追焦暗角與速度感漸層遮罩
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.38)');
  grad.addColorStop(1, 'rgba(9, 13, 22, 0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 斜向追焦動態速度線
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const y = 30 + i * 32;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(240 + (i % 4) * 70, y - 14);
    ctx.stroke();
  }

  // 外框邊條（相機追焦觀景窗風格）
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // 3. 左上角：台灣省道藍盾牌＋關卡標題
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.roundRect(54, 54, 118, 86, [12, 12, 34, 34]);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stage.shield, 113, 98);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 20px "Microsoft JhengHei", sans-serif';
  ctx.fillText(
    isZh ? 'TAIWAN MOUNTAIN DELIVERY // 台灣山道追焦成績單' : 'TAIWAN MOUNTAIN DELIVERY // TRACK SHOT SCORECARD',
    194,
    76
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px "Microsoft JhengHei", sans-serif';
  ctx.fillText(stageText.name, 194, 122);

  // 4. 右上角：大字星等與無碰撞印章
  ctx.textAlign = 'right';
  ctx.fillStyle = '#facc15';
  ctx.font = '900 58px sans-serif';
  const starStr = victory ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆';
  ctx.fillText(starStr, W - 58, 102);

  ctx.fillStyle = noCollision ? '#4ade80' : '#f87171';
  ctx.font = '800 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText(
    noCollision
      ? isZh
        ? '🛡 無碰撞完美駕駛'
        : '🛡 CLEAN DRIVE (NO COLLISION)'
      : isZh
      ? '⚡ 狂野山道完賽'
      : '⚡ WILD MOUNTAIN RUN',
    W - 58,
    150
  );

  // 5. 中間核心成績卡片（4 格數據）
  const cards = [
    { label: isZh ? '總積分' : 'SCORE', value: `${Math.round(score).toLocaleString()}`, color: '#fde047' },
    {
      label: isZh ? '送達貨物' : 'CARGO',
      value: stage.cargoType === 'soup_pots' ? `${cargoRemaining}%` : `${cargoRemaining} / ${cargoTotal}`,
      color: '#4ade80',
    },
    { label: isZh ? '完賽時間' : 'TIME', value: formatTime(timeElapsed), color: '#f8fafc' },
    { label: isZh ? '最高時速 / 連擊' : 'TOP SPD / COMBO', value: `${Math.round(maxSpeedKmh)} km/h・×${maxCombo}`, color: '#7dd3fc' },
  ];

  const cardY = 220;
  const cardW = 274;
  const cardH = 128;
  cards.forEach((c, i) => {
    const cx = 54 + i * (cardW + 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(cx, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 19px "Microsoft JhengHei", sans-serif';
    ctx.fillText(c.label, cx + 22, cardY + 36);

    ctx.fillStyle = c.color;
    ctx.font = '900 34px ui-monospace, monospace';
    ctx.fillText(c.value, cx + 22, cardY + 86);
  });

  // 6. 底部：老闆嗆聲語錄框 + 裝備標籤 + 追焦日期浮水印
  const boxY = 474;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(54, boxY, W - 108, 146, 18);
  ctx.fill();
  ctx.strokeStyle = victory ? '#38bdf8' : '#ef4444';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = victory ? '#7dd3fc' : '#f87171';
  ctx.font = '900 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText(isZh ? '📞 老闆來電嗆聲：' : '📞 BOSS COMMENT:', 82, boxY + 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`「${bossQuote}」`, 82, boxY + 96, W - 164);

  // 右下浮水印：模式＋貨斗＋時間戳
  const nowStr = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 18px ui-monospace, "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${presetText.name}  |  ${bedText.name}`, 58, H - 52);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#facc15';
  ctx.fillText(`SHOT ON ${stage.shield} • ${nowStr}`, W - 58, H - 52);

  // 觸發下載 PNG
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `taiwan-delivery-${stage.id}-scorecard.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return dataUrl;
}
