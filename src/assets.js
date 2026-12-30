/**
 * assets.js
 * 載入並快取由 Sculta / Bob 四引擎精雕匯出的水密 PBR `.glb` 英雄資產。
 * 遊戲啟動時背景載入（不阻塞首幀渲染），就緒後自動無縫升級小發財車與各關貨物模型。
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const MODEL_PATHS = {
  kei_truck_cab: './models/kei_truck_cab.glb',
  gas_tank: './models/gas_tank.glb',
  soup_pot: './models/soup_pot.glb',
  red_chair: './models/red_chair.glb',
  chicken: './models/chicken.glb',
};

class AssetLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    this.models = {};
    this.loaded = false;
  }

  /** 並行預載全部四引擎 GLB 資產 */
  async preloadAll() {
    const entries = Object.entries(MODEL_PATHS);
    await Promise.all(
      entries.map(
        ([key, url]) =>
          new Promise((resolve) => {
            this.loader.load(
              url,
              (gltf) => {
                const root = gltf.scene;
                root.traverse((obj) => {
                  if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                  }
                });
                this.models[key] = root;
                resolve();
              },
              undefined,
              () => {
                // 若單一模型載入失敗則優雅降級使用程式化幾何
                resolve();
              }
            );
          })
      )
    );
    this.loaded = true;
  }

  has(key) {
    return Boolean(this.models[key]);
  }

  /** 複製獨立實例（材質獨立克隆以支援個別預警紅光 emissive 動畫） */
  clone(key, cloneMaterials = true) {
    const src = this.models[key];
    if (!src) return null;
    const copy = src.clone(true);
    const warnMats = [];

    if (cloneMaterials) {
      copy.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map((m) => m.clone());
            obj.material.forEach((m) => {
              if (m.emissive) warnMats.push(m);
            });
          } else {
            obj.material = obj.material.clone();
            if (obj.material.emissive) warnMats.push(obj.material);
          }
        }
      });
    }

    return { mesh: copy, warnMats };
  }
}

export const ASSETS = new AssetLibrary();
