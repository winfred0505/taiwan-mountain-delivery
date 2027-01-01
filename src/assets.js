/**
 * assets.js
 * 載入並快取由 Sculta / Bob 四引擎精雕匯出的全部 16 組水密 PBR `.glb` 英雄與場景資產。
 * 支援獨立克隆（供角色／車輛／貨物）以及多子網格 GPU InstancedMesh 批次渲染（供數百棵樹木與護欄立柱維持 60 FPS）。
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const MODEL_PATHS = {
  // 主角與專屬貨物
  kei_truck_cab: './models/kei_truck_cab.glb',
  gas_tank: './models/gas_tank.glb',
  soup_pot: './models/soup_pot.glb',
  red_chair: './models/red_chair.glb',
  chicken: './models/chicken.glb',
  // 5 組道路人物
  granny_shopper: './models/granny_shopper.glb',
  couple_selfie: './models/couple_selfie.glb',
  tricycle_kid: './models/tricycle_kid.glb',
  cyclist: './models/cyclist.glb',
  racer_moto: './models/racer_moto.glb',
  // 6 組場景設施與植物
  guardrail_post: './models/guardrail_post.glb',
  chevron_sign: './models/chevron_sign.glb',
  convex_mirror: './models/convex_mirror.glb',
  utility_pole: './models/utility_pole.glb',
  pine_tree: './models/pine_tree.glb',
  palm_tree: './models/palm_tree.glb',
  tung_tree: './models/tung_tree.glb',
  acacia_tree: './models/acacia_tree.glb',
  casuarina_tree: './models/casuarina_tree.glb',
  bush_cluster: './models/bush_cluster.glb',
  grass_clump: './models/grass_clump.glb',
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
                root.updateMatrixWorld(true);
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
              () => resolve()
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

  /**
   * 將多子網格 GLB 轉換為極速 GPU InstancedMesh 群組（數百棵樹或立柱僅耗極少 draw calls）
   * @param {string} key 模型鍵名
   * @param {THREE.Matrix4[]} matrices 每個實例的世界變換矩陣陣列
   * @param {boolean} castShadow 是否投射陰影（大量背景樹建議關閉以保 60 FPS）
   * @param {object} [options] 進階選項：{ colors?: THREE.Color[], colorTargetNames?: string[], onMaterial?: (mat, meshName) => void }
   */
  createInstancedGroup(key, matrices, castShadow = false, options = null) {
    const src = this.models[key];
    if (!src || !matrices || matrices.length === 0) return null;

    src.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    const group = new THREE.Group();
    const tempMat = new THREE.Matrix4();

    src.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const localMat = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
      let mat = obj.material;
      if (options && (options.onMaterial || options.colors)) {
        mat = Array.isArray(mat) ? mat.map((m) => m.clone()) : mat.clone();
        if (options.onMaterial) {
          if (Array.isArray(mat)) mat.forEach((m) => options.onMaterial(m, obj.name || ''));
          else options.onMaterial(mat, obj.name || '');
        }
      }
      const inst = new THREE.InstancedMesh(obj.geometry, mat, matrices.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = true;

      for (let i = 0; i < matrices.length; i++) {
        tempMat.multiplyMatrices(matrices[i], localMat);
        inst.setMatrixAt(i, tempMat);
      }
      inst.instanceMatrix.needsUpdate = true;

      if (options && options.colors && options.colors.length === matrices.length) {
        const meshName = (obj.name || '').toLowerCase();
        const shouldColor =
          !options.colorTargetNames ||
          options.colorTargetNames.some((n) => meshName.includes(n.toLowerCase()));
        if (shouldColor) {
          for (let i = 0; i < matrices.length; i++) {
            inst.setColorAt(i, options.colors[i]);
          }
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        }
      }

      group.add(inst);
    });

    return group;
  }
}

export const ASSETS = new AssetLibrary();
