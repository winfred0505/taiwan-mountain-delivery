/**
 * load_bed.js
 * 定義藍色小發財車的貨斗幾何空間、三層紙箱槽位（2×2×3 = 12 箱）、
 * 以及 3 種貨斗擋板設定（標準低擋板 / 拆除尾門 / 全平板）對應的阻擋邊界。
 */

import { BALANCE, getActiveBedConfig } from './balance.js';

export class LoadBed {
  constructor() {
    // 對應 drive.js 中貨斗底板與欄板的精確局部座標（+Z車頭, -Z車尾, +X左, -X右）
    this.floorY = 0.725;
    this.innerHalfWidth = 0.75;
    this.wallTopY = 1.10;
    this.centerZ = -0.79;
    this.innerHalfLength = 1.04;
    this.rearEdgeZ = -1.89; // 貨斗尾端邊緣

    this.slots = [];
    this.rebuildSlots();
  }

  /** 依據 balance.js 的尺寸與層數建立 3 層紙箱槽位 */
  rebuildSlots() {
    const f = BALANCE.freight;
    this.slots = [];

    const totalW = f.cols * f.boxWidth + (f.cols - 1) * f.boxGap;
    const totalD = f.rows * f.boxDepth + (f.rows - 1) * f.boxGap;
    const startX = -totalW * 0.5 + f.boxWidth * 0.5;
    const startZ = this.centerZ - totalD * 0.5 + f.boxDepth * 0.5;

    let id = 0;
    for (let layer = 0; layer < f.layers; layer++) {
      const baseY = this.floorY + layer * (f.boxHeight + 0.008) + f.boxHeight * 0.5;
      for (let row = 0; row < f.rows; row++) {
        for (let col = 0; col < f.cols; col++) {
          const baseX = startX + col * (f.boxWidth + f.boxGap);
          const baseZ = startZ + row * (f.boxDepth + f.boxGap);
          this.slots.push({
            id: id++,
            col,
            row, // row 0 是後排（靠近尾門），row 1 是前排（靠近駕駛室）
            layer,
            baseX,
            baseY,
            baseZ,
            belowSlotId: layer === 0 ? -1 : (layer - 1) * (f.cols * f.rows) + row * f.cols + col,
            leverage: f.layerLeverage[layer] ?? (1 + layer * 0.5),
          });
        }
      }
    }
  }

  /** 判斷該層紙箱是否受左右低擋板阻擋（全平板時連底層都沒有阻擋！） */
  isBlockedBySideWall(layer) {
    const cfg = getActiveBedConfig();
    return cfg.hasSideWalls && layer === 0;
  }

  /** 判斷該層紙箱是否受後方尾門阻擋（拆除尾門或全平板時無尾門保護！） */
  isBlockedByTailgate(layer) {
    const cfg = getActiveBedConfig();
    return cfg.hasTailgate && layer === 0;
  }

  /** 取得紙箱重心到左右側翻落臨界點的橫向距離 */
  getDropEdgeX() {
    const cfg = getActiveBedConfig();
    return cfg.hasSideWalls
      ? this.innerHalfWidth + BALANCE.freight.boxWidth * 0.28
      : this.innerHalfWidth + BALANCE.freight.boxWidth * 0.12;
  }

  /** 取得紙箱重心從車尾滑落的臨界 Z 座標 */
  getRearDropEdgeZ() {
    return this.rearEdgeZ - BALANCE.freight.boxDepth * 0.18;
  }
}
