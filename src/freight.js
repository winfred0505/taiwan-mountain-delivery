/**
 * freight.js
 * 6 大關卡專屬貨物程式化生成與物理引擎：
 * 1. cardboard   : 台三線三層蔬果紙箱（12 箱）
 * 2. gas_tank    : 雷雨中橫雙層瓦斯桶（8 支・落地爆炸＋範圍震波震飛剩餘鋼瓶）
 * 3. chickens    : 蘇花夜路滿車活雞（10 隻・獨立受驚判定，急煞或大晃動拍翅跳車）
 * 4. porta_potty : 濃霧武嶺四間流動廁所（4 間・超高重心＋晃動觸發「阿伯罵人」氣泡）
 * 5. banquet_set : 屏鵝落山風辦桌塑膠紅椅高塔＋大紅圓桌（9 件・強風吹飛＋大圓桌落地直立狂滾）
 * 6. soup_pots   : 烈日北宜無蓋不鏽鋼大湯鍋（4 口・液體 Slosh 慣性延遲＋濺湯扣分＋白煙遮視線）
 */

import * as THREE from 'three';
import { BALANCE } from './balance.js';
import { ASSETS } from './assets.js';

const FRUIT_LABELS = [
  { title: '台三線鮮果', sub: '高接梨', badgeColor: '#16a34a', tint: '#d4a373', fruitHex: 0xd9f99d },
  { title: '大湖草莓', sub: '產地直送', badgeColor: '#dc2626', tint: '#cfa06e', fruitHex: 0xef4444 },
  { title: '東勢柑橘', sub: '特選良品', badgeColor: '#ea580c', tint: '#d9ae7e', fruitHex: 0xf97316 },
  { title: '高山高麗菜', sub: '新鮮採收', badgeColor: '#15803d', tint: '#c99765', fruitHex: 0x4ade80 },
];

const UNCLE_QUOTES = [
  '開慢一點啦！',
  '是要震到什麼時候！',
  '我還沒上完欸！',
  '少年仔會不會開車啊！',
  '晃到快吐出來啦！',
  '方向盤握好啦！',
];

function createCardboardTextures(variant) {
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 256;
  sideCanvas.height = 192;
  const sctx = sideCanvas.getContext('2d');
  sctx.fillStyle = variant.tint;
  sctx.fillRect(0, 0, 256, 192);
  sctx.fillStyle = 'rgba(92, 58, 25, 0.08)';
  for (let y = 0; y < 192; y += 6) sctx.fillRect(0, y, 256, 2);
  sctx.strokeStyle = 'rgba(90, 56, 22, 0.35)';
  sctx.lineWidth = 6;
  sctx.strokeRect(4, 4, 248, 184);
  sctx.fillStyle = '#4a2e14';
  sctx.beginPath();
  sctx.roundRect(96, 18, 64, 16, 8);
  sctx.fill();
  sctx.fillStyle = variant.badgeColor;
  sctx.fillRect(22, 52, 212, 74);
  sctx.fillStyle = '#ffffff';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.font = '900 32px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
  sctx.fillText(variant.title, 128, 78);
  sctx.fillStyle = '#fef08a';
  sctx.font = '700 22px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
  sctx.fillText(variant.sub, 128, 112);
  sctx.fillStyle = '#5c3a19';
  sctx.font = '700 18px sans-serif';
  sctx.fillText('▲ 向上放置  小心搬運 ▲', 128, 158);

  const sideTex = new THREE.CanvasTexture(sideCanvas);
  sideTex.colorSpace = THREE.SRGBColorSpace;

  const topCanvas = document.createElement('canvas');
  topCanvas.width = 256;
  topCanvas.height = 256;
  const tctx = topCanvas.getContext('2d');
  tctx.fillStyle = variant.tint;
  tctx.fillRect(0, 0, 256, 256);
  tctx.fillStyle = 'rgba(70, 42, 16, 0.45)';
  tctx.fillRect(126, 0, 4, 256);
  tctx.fillStyle = 'rgba(245, 224, 180, 0.62)';
  tctx.fillRect(102, 0, 52, 256);
  tctx.strokeStyle = 'rgba(90, 56, 22, 0.3)';
  tctx.lineWidth = 6;
  tctx.strokeRect(4, 4, 248, 248);

  const topTex = new THREE.CanvasTexture(topCanvas);
  topTex.colorSpace = THREE.SRGBColorSpace;
  return { sideTex, topTex };
}

/** 程式化／Sculta 精雕雙層瓦斯桶 Mesh */
function createGasTankMesh() {
  if (ASSETS.has('gas_tank')) {
    const built = ASSETS.clone('gas_tank', true);
    if (built) {
      return { mesh: built.mesh, warnMats: built.warnMats, halfHeight: 0.39, halfWidth: 0.24 };
    }
  }
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.66, 12), bodyMat);
  cyl.castShadow = true;
  grp.add(cyl);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.246, 0.11, 12), yellowMat);
  stripe.position.y = 0.08;
  grp.add(stripe);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
  dome.position.y = 0.33;
  grp.add(dome);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 10, 1, true), redMat);
  collar.position.y = 0.54;
  grp.add(collar);

  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8), darkMat);
  valve.position.y = 0.54;
  grp.add(valve);

  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.08, 12), darkMat);
  baseRing.position.y = -0.35;
  grp.add(baseRing);

  return { mesh: grp, warnMats: [bodyMat, redMat], halfHeight: 0.39, halfWidth: 0.25 };
}

/** 程式化／Bob 精雕台灣土雞 Mesh（含可拍動雙翅） */
function createChickenMesh(index) {
  if (ASSETS.has('chicken')) {
    const built = ASSETS.clone('chicken', true);
    if (built) {
      const root = built.mesh;
      let leftWing = null;
      let rightWing = null;
      const isBrown = index % 3 === 0;
      root.traverse((obj) => {
        if (obj.name === 'wing_l') leftWing = obj;
        if (obj.name === 'wing_r') rightWing = obj;
        if (isBrown && obj.isMesh && obj.name && (obj.name === 'body' || obj.name === 'head' || obj.name.startsWith('wing'))) {
          if (obj.material && obj.material.color) obj.material.color.setHex(0xb45309);
        }
      });
      // 讓 Bob 模型底部緊貼槽位中心高度
      root.position.y = -0.20;
      const wrapper = new THREE.Group();
      wrapper.add(root);
      return { mesh: wrapper, warnMats: built.warnMats, leftWing, rightWing, halfHeight: 0.22, halfWidth: 0.2 };
    }
  }
  const grp = new THREE.Group();
  const isBrown = index % 3 === 0;
  const featherMat = new THREE.MeshLambertMaterial({
    color: isBrown ? 0xb45309 : 0xf8fafc,
    emissive: 0x000000,
    flatShading: true,
  });
  const combMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const beakMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.38), featherMat);
  body.position.y = 0.06;
  body.castShadow = true;
  grp.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.18), featherMat);
  head.position.set(0, 0.24, 0.16);
  grp.add(head);

  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.14), combMat);
  comb.position.set(0, 0.36, 0.16);
  grp.add(comb);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 4), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.22, 0.29);
  grp.add(beak);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.12), featherMat);
  tail.position.set(0, 0.18, -0.22);
  tail.rotation.x = -0.35;
  grp.add(tail);

  const wingGeom = new THREE.BoxGeometry(0.06, 0.16, 0.26);
  const leftWing = new THREE.Mesh(wingGeom, featherMat);
  leftWing.position.set(0.17, 0.08, -0.02);
  grp.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeom, featherMat);
  rightWing.position.set(-0.17, 0.08, -0.02);
  grp.add(rightWing);

  return { mesh: grp, warnMats: [featherMat], leftWing, rightWing, halfHeight: 0.22, halfWidth: 0.2 };
}

/** 程式化建立台灣經典藍白流動廁所 Mesh（體積龐大、重心極高） */
function createPortaPottyMesh() {
  const grp = new THREE.Group();
  const blueMat = new THREE.MeshLambertMaterial({ color: 0x0284c7, emissive: 0x000000 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, emissive: 0x000000 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.52, 0.84), blueMat);
  cabin.castShadow = true;
  grp.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.90), roofMat);
  roof.position.y = 0.81;
  grp.add(roof);

  // 門板邊框與把手
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.32, 0.04), new THREE.MeshLambertMaterial({ color: 0x0369a1 }));
  door.position.set(0, -0.04, -0.42);
  grp.add(door);

  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6), darkMat);
  vent.position.set(0.24, 0.98, 0.28);
  grp.add(vent);

  return { mesh: grp, warnMats: [blueMat, roofMat], halfHeight: 0.82, halfWidth: 0.36 };
}

/** 程式化／Sculta 精雕辦桌塑膠紅椅 */
function createRedChairMesh() {
  if (ASSETS.has('red_chair')) {
    const built = ASSETS.clone('red_chair', true);
    if (built) {
      return { mesh: built.mesh, warnMats: built.warnMats, halfHeight: 0.18, halfWidth: 0.20 };
    }
  }
  const grp = new THREE.Group();
  const redMat = new THREE.MeshLambertMaterial({ color: 0xe11d48, emissive: 0x000000 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), redMat);
  seat.position.y = 0.14;
  seat.castShadow = true;
  grp.add(seat);

  const legGeom = new THREE.BoxGeometry(0.045, 0.32, 0.045);
  for (const lx of [-0.15, 0.15]) {
    for (const lz of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(legGeom, redMat);
      leg.position.set(lx, -0.02, lz);
      grp.add(leg);
    }
  }
  return { mesh: grp, warnMats: [redMat], halfHeight: 0.18, halfWidth: 0.21 };
}

/** 程式化建立辦桌大紅圓桌 */
function createRedTableMesh() {
  const grp = new THREE.Group();
  const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626, emissive: 0x000000 });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xfef08a });
  const legMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });

  // 平放時是圓盤，落地後會立起狂滾！
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 16), redMat);
  top.castShadow = true;
  grp.add(top);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.03, 6, 18), rimMat);
  rim.rotation.x = Math.PI / 2;
  grp.add(rim);

  const legCross = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.08), legMat);
  legCross.position.y = -0.07;
  grp.add(legCross);

  return { mesh: grp, warnMats: [redMat], halfHeight: 0.12, halfWidth: 0.66, isRoundTable: true };
}

/** 程式化／Sculta 精雕無蓋不鏽鋼大湯鍋（保留動態傾斜熱湯液面） */
function createSoupPotMesh() {
  const grp = new THREE.Group();
  const soupMat = new THREE.MeshLambertMaterial({ color: 0xd97706, emissive: 0x7c2d12, emissiveIntensity: 0.35 });
  let warnMats = [];

  if (ASSETS.has('soup_pot')) {
    const built = ASSETS.clone('soup_pot', true);
    if (built) {
      grp.add(built.mesh);
      warnMats = built.warnMats;
    }
  } else {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.82,
      roughness: 0.22,
      emissive: 0x000000,
    });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35, side: THREE.BackSide });
    warnMats = [steelMat];

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.56, 16, 1, true), steelMat);
    wall.castShadow = true;
    grp.add(wall);
    const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.28, 0.54, 16, 1, true), innerMat);
    grp.add(innerWall);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.04, 16), steelMat);
    bottom.position.y = -0.27;
    grp.add(bottom);
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10, Math.PI), steelMat);
      handle.position.set(side * 0.32, 0.14, 0);
      handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      grp.add(handle);
    }
  }

  // 動態滾燙佛跳牆湯面樞紐
  const soupPivot = new THREE.Group();
  soupPivot.position.y = 0.18;
  const soupDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.282, 0.282, 0.04, 16), soupMat);
  soupPivot.add(soupDisc);

  const garnishColors = [0xfef08a, 0x92400e, 0x22c55e, 0xf97316];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.045, 0),
      new THREE.MeshLambertMaterial({ color: garnishColors[i] })
    );
    const a = (i / 4) * Math.PI * 2;
    g.position.set(Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13);
    soupPivot.add(g);
  }
  grp.add(soupPivot);

  return { mesh: grp, warnMats, soupPivot, halfHeight: 0.30, halfWidth: 0.32 };
}

export class FreightSystem {
  constructor(scene, road, truck, loadBed) {
    this.scene = scene;
    this.road = road;
    this.truck = truck;
    this.loadBed = loadBed;

    this.cargoType = 'cardboard';
    this.items = [];
    this.worldDroppedGroup = new THREE.Group();
    this.worldDroppedGroup.name = 'DroppedFreightGroup';
    scene.add(this.worldDroppedGroup);

    this.textureSets = FRUIT_LABELS.map((variant) => ({
      variant,
      ...createCardboardTextures(variant),
    }));
    this.boxGeom = new THREE.BoxGeometry(
      BALANCE.freight.boxWidth,
      BALANCE.freight.boxHeight,
      BALANCE.freight.boxDepth
    );

    // 爆散特效粒子（蔬果、火球碎屑、湯汁油花、蒸氣白煙）
    this.burstParticles = [];
    this._buildBurstPool();

    // 瓦斯桶爆炸震波環特效
    this.explosions = [];
    this._buildExplosionPool();

    this.totalCount = 12;
    this.remainingCount = 12;
    this.soupIntegrityPct = 100; // 北宜湯鍋專用完整度 (0..100%)
    this.steamObscure = 0;       // 北宜潑湯白煙遮擋強度 (0..1)
    this.instabilityRatio = 0;
    this.warningLevel = 0;
    this.droppedThisFrame = 0;
    this.jitterClock = 0;
    this.uncleCooldown = 0;
    this.splashCooldown = 0;

    this.reset('cardboard');
  }

  _buildBurstPool() {
    const geom = new THREE.DodecahedronGeometry(0.15, 0);
    for (let i = 0; i < 80; i++) {
      const mat = new THREE.MeshLambertMaterial({ color: 0xf97316, flatShading: true, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.burstParticles.push({
        mesh,
        mat,
        life: 0,
        maxLife: 1.15,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        isSteam: false,
      });
    }
    this.burstIndex = 0;
  }

  _buildExplosionPool() {
    for (let i = 0; i < 6; i++) {
      const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.9 });
      const fire = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 1), fireMat);
      fire.visible = false;
      this.scene.add(fire);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.1, 20), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.scene.add(ring);

      this.explosions.push({ fire, fireMat, ring, ringMat, life: 0, maxLife: 0.65 });
    }
    this.explosionIdx = 0;
  }

  _spawnBurst(worldPos, colors, count = 12, isSteam = false) {
    for (let i = 0; i < count; i++) {
      const p = this.burstParticles[this.burstIndex];
      this.burstIndex = (this.burstIndex + 1) % this.burstParticles.length;
      p.isSteam = isSteam;
      p.maxLife = isSteam ? 1.6 : 1.15;
      p.life = p.maxLife * (0.75 + Math.random() * 0.4);
      p.mesh.visible = true;
      p.mesh.position.copy(worldPos);
      p.mesh.scale.setScalar(isSteam ? 1.8 : 0.8 + Math.random() * 0.6);
      p.mat.color.setHex(colors[i % colors.length]);
      p.mat.opacity = isSteam ? 0.65 : 1.0;

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = isSteam ? 1.2 + Math.random() * 1.5 : 2.8 + Math.random() * 4.2;
      p.vel.set(
        Math.cos(angle) * spd,
        isSteam ? 2.4 + Math.random() * 2.2 : 3.2 + Math.random() * 3.8,
        Math.sin(angle) * spd
      );
      p.angVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    }
  }

  _triggerGasExplosion(worldPos) {
    const exp = this.explosions[this.explosionIdx];
    this.explosionIdx = (this.explosionIdx + 1) % this.explosions.length;
    exp.life = exp.maxLife;
    exp.fire.visible = true;
    exp.ring.visible = true;
    exp.fire.position.copy(worldPos).add(new THREE.Vector3(0, 0.4, 0));
    exp.ring.position.copy(worldPos).add(new THREE.Vector3(0, 0.2, 0));
    exp.fire.scale.setScalar(0.6);
    exp.ring.scale.setScalar(0.6);

    this._spawnBurst(worldPos, [0xff4500, 0xfacc15, 0xef4444, 0x334155], 18, false);

    // 範圍震波衝擊：猛烈震飛或劇烈晃動車上剩餘瓦斯桶，製造連鎖危機！
    for (const item of this.items) {
      if (item.state !== 'on_bed') continue;
      const dir = Math.random() > 0.5 ? 1 : -1;
      item.tiltRollVel += dir * (3.8 + item.slot.layer * 2.2);
      item.velX += -dir * (1.8 + item.slot.layer * 1.1);
    }
  }

  reset(cargoType = this.cargoType) {
    this.cargoType = cargoType;

    this.items.forEach((b) => {
      if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    });
    this.items = [];

    this.burstParticles.forEach((p) => {
      p.life = 0;
      p.mesh.visible = false;
    });
    this.explosions.forEach((e) => {
      e.life = 0;
      e.fire.visible = false;
      e.ring.visible = false;
    });

    this.loadBed.rebuildSlots();
    this.instabilityRatio = 0;
    this.warningLevel = 0;
    this.droppedThisFrame = 0;
    this.soupIntegrityPct = 100;
    this.steamObscure = 0;
    this.uncleCooldown = 0;
    this.splashCooldown = 0;

    if (cargoType === 'cardboard') this._spawnCardboards();
    else if (cargoType === 'gas_tank') this._spawnGasTanks();
    else if (cargoType === 'chickens') this._spawnChickens();
    else if (cargoType === 'porta_potty') this._spawnPortaPotties();
    else if (cargoType === 'banquet_set') this._spawnBanquetSet();
    else if (cargoType === 'soup_pots') this._spawnSoupPots();

    this.totalCount = cargoType === 'soup_pots' ? 100 : this.items.length;
    this.remainingCount = this.totalCount;
  }

  _addItem(config) {
    this.truck.cargoAnchor.add(config.mesh);
    const item = {
      id: this.items.length,
      state: 'on_bed',
      offsetX: 0,
      offsetZ: 0,
      velX: 0,
      velZ: 0,
      tiltRoll: 0,
      tiltRollVel: 0,
      tiltPitch: 0,
      danger: 0,
      panic: 0,        // 活雞受驚值
      flapPhase: Math.random() * 6,
      sloshX: 0,       // 湯鍋液體晃動
      sloshZ: 0,
      sloshVelX: 0,
      sloshVelZ: 0,
      soupLevel: 100,  // 單鍋湯量百分比
      exploded: false,
      rollingTable: false,
      worldPos: new THREE.Vector3(),
      worldVel: new THREE.Vector3(),
      worldAngVel: new THREE.Vector3(),
      fallTimer: 0,
      ...config,
    };
    this._applyLocalTransform(item);
    this.items.push(item);
  }

  _spawnCardboards() {
    this.loadBed.slots.forEach((slot) => {
      const texEntry = this.textureSets[(slot.layer + slot.col + slot.row) % this.textureSets.length];
      const sideMat = new THREE.MeshLambertMaterial({ map: texEntry.sideTex, emissive: 0x000000 });
      const topMat = new THREE.MeshLambertMaterial({ map: texEntry.topTex, emissive: 0x000000 });
      const mesh = new THREE.Mesh(this.boxGeom, [sideMat, sideMat, topMat, topMat, sideMat, sideMat]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this._addItem({
        slot,
        mesh,
        warnMats: [sideMat, topMat],
        burstColors: [texEntry.variant.fruitHex, 0xd4a373, 0xfef08a],
        halfHeight: BALANCE.freight.boxHeight * 0.5,
        halfWidth: BALANCE.freight.boxWidth * 0.5,
      });
    });
  }

  _spawnGasTanks() {
    const floorY = this.loadBed.floorY;
    const xs = [-0.34, 0.34];
    const zs = [-1.25, -0.35];
    let id = 0;
    for (let layer = 0; layer < 2; layer++) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const built = createGasTankMesh();
          const slot = {
            id: id++,
            col: c,
            row: r,
            layer,
            baseX: xs[c],
            baseY: floorY + 0.39 + layer * 0.78,
            baseZ: zs[r],
            belowSlotId: layer === 0 ? -1 : r * 2 + c,
            leverage: layer === 0 ? 1.15 : 1.95,
          };
          this._addItem({
            slot,
            ...built,
            burstColors: [0xff4500, 0xfacc15, 0x64748b],
          });
        }
      }
    }
  }

  _spawnChickens() {
    const floorY = this.loadBed.floorY;
    // 貨斗內 10 隻活雞（2 行 × 5 排交錯排列）
    let id = 0;
    for (let i = 0; i < 10; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const built = createChickenMesh(i);
      const slot = {
        id: id++,
        col,
        row,
        layer: 0,
        baseX: (col === 0 ? -0.36 : 0.36) + (Math.random() - 0.5) * 0.14,
        baseY: floorY + built.halfHeight,
        baseZ: -1.55 + row * 0.38,
        belowSlotId: -1,
        leverage: 1.0,
      };
      this._addItem({
        slot,
        ...built,
        burstColors: [0xffffff, 0xfef08a, 0xb45309],
      });
    }
  }

  _spawnPortaPotties() {
    const floorY = this.loadBed.floorY;
    const xs = [-0.38, 0.38];
    const zs = [-1.26, -0.32];
    let id = 0;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const built = createPortaPottyMesh();
        const slot = {
          id: id++,
          col: c,
          row: r,
          layer: 1, // 視為高重心物件，不受低擋板完全鎖死
          baseX: xs[c],
          baseY: floorY + built.halfHeight,
          baseZ: zs[r],
          belowSlotId: -1,
          leverage: 1.92, // 超高重心！
        };
        this._addItem({
          slot,
          ...built,
          burstColors: [0x0284c7, 0xf8fafc, 0x38bdf8],
        });
      }
    }
  }

  _spawnBanquetSet() {
    const floorY = this.loadBed.floorY;
    let id = 0;
    // 左右兩疊各 4 張辦桌塑膠紅椅高塔（共 8 張）
    for (let layer = 0; layer < 4; layer++) {
      for (let c = 0; c < 2; c++) {
        const built = createRedChairMesh();
        const slot = {
          id: id++,
          col: c,
          row: 1,
          layer,
          baseX: c === 0 ? -0.38 : 0.38,
          baseY: floorY + 0.18 + layer * 0.28,
          baseZ: -0.25,
          belowSlotId: layer === 0 ? -1 : (layer - 1) * 2 + c,
          leverage: 1.1 + layer * 0.45,
        };
        this._addItem({
          slot,
          ...built,
          burstColors: [0xe11d48, 0xfca5a5],
        });
      }
    }
    // 後方 1 張超大辦桌大紅圓桌
    const table = createRedTableMesh();
    this._addItem({
      slot: {
        id: id++,
        col: 0,
        row: 0,
        layer: 1,
        baseX: 0,
        baseY: floorY + 0.32,
        baseZ: -1.18,
        belowSlotId: -1,
        leverage: 1.65,
      },
      ...table,
      burstColors: [0xdc2626, 0xfef08a],
    });
  }

  _spawnSoupPots() {
    const floorY = this.loadBed.floorY;
    const xs = [-0.36, 0.36];
    const zs = [-1.24, -0.38];
    let id = 0;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const built = createSoupPotMesh();
        const slot = {
          id: id++,
          col: c,
          row: r,
          layer: 0,
          baseX: xs[c],
          baseY: floorY + built.halfHeight,
          baseZ: zs[r],
          belowSlotId: -1,
          leverage: 1.0,
        };
        this._addItem({
          slot,
          ...built,
          burstColors: [0xd97706, 0xfef08a, 0xf97316],
        });
      }
    }
  }

  _applyLocalTransform(item) {
    const s = item.slot;
    const liftFromTilt = Math.abs(Math.sin(item.tiltRoll)) * item.halfWidth * 0.65;
    let jx = 0;
    let jRoll = 0;
    const warnThr = BALANCE.freight.warningThreshold ?? 0.55;

    if (item.danger > warnThr) {
      const w = (item.danger - warnThr) / (1 - warnThr);
      jx = Math.sin(this.jitterClock * 38 + item.id * 2.1) * 0.032 * w;
      jRoll = Math.cos(this.jitterClock * 44 + item.id * 1.7) * 0.065 * w;
      const pulse = (Math.sin(this.jitterClock * 20) * 0.5 + 0.5) * w * 0.62;
      item.warnMats.forEach((m) => m.emissive && m.emissive.setRGB(pulse, pulse * 0.2, 0.02));
    } else {
      item.warnMats.forEach((m) => m.emissive && m.emissive.setRGB(0, 0, 0));
    }

    // 活雞拍動翅膀動畫
    if (this.cargoType === 'chickens' && item.leftWing) {
      const flapSpd = 8 + item.panic * 38;
      item.flapPhase += 0.016 * flapSpd;
      const flapAmp = 0.12 + item.panic * 0.95;
      item.leftWing.rotation.z = Math.abs(Math.sin(item.flapPhase)) * flapAmp;
      item.rightWing.rotation.z = -Math.abs(Math.sin(item.flapPhase)) * flapAmp;
    }

    // 湯鍋動態液面傾斜與高度
    if (this.cargoType === 'soup_pots' && item.soupPivot) {
      item.soupPivot.position.y = -0.18 + (item.soupLevel / 100) * 0.36;
      item.soupPivot.rotation.z = THREE.MathUtils.clamp(-item.sloshX * 0.45, -0.45, 0.45);
      item.soupPivot.rotation.x = THREE.MathUtils.clamp(item.sloshZ * 0.45, -0.45, 0.45);
      item.soupPivot.visible = item.soupLevel > 2;
    }

    item.mesh.position.set(
      s.baseX + item.offsetX + jx,
      s.baseY + liftFromTilt,
      s.baseZ + item.offsetZ
    );
    item.mesh.rotation.set(item.tiltPitch, 0, item.tiltRoll + jRoll);
  }

  _detachItemToWorld(item, lateralSign, { droppedFromRear = false, chickenFly = false, windGust = null } = {}) {
    if (item.state !== 'on_bed') return;
    item.state = chickenFly ? 'flying_chicken' : 'falling';
    this.droppedThisFrame++;
    item.warnMats.forEach((m) => m.emissive && m.emissive.setRGB(0, 0, 0));

    this.truck.cargoAnchor.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    item.mesh.getWorldPosition(worldPos);
    item.mesh.getWorldQuaternion(worldQuat);

    this.truck.cargoAnchor.remove(item.mesh);
    this.worldDroppedGroup.add(item.mesh);

    item.mesh.position.copy(worldPos);
    item.mesh.quaternion.copy(worldQuat);
    item.worldPos.copy(worldPos);

    this._spawnBurst(worldPos, item.burstColors, chickenFly ? 8 : 12, false);

    const fwd = new THREE.Vector3(Math.sin(this.truck.heading), 0, Math.cos(this.truck.heading));
    const truckLeft = new THREE.Vector3(Math.cos(this.truck.heading), 0, -Math.sin(this.truck.heading));

    if (chickenFly) {
      // 活雞展翅向上跳車飛逃！
      item.worldVel
        .copy(fwd)
        .multiplyScalar(this.truck.speed * 0.5)
        .addScaledVector(truckLeft, (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 3.0))
        .add(new THREE.Vector3(0, 8.2 + Math.random() * 3.0, 0));
      item.worldAngVel.set(0, (Math.random() - 0.5) * 4, 0);
    } else if (windGust) {
      // 落山風直接吹飛起飛！
      item.worldVel
        .copy(fwd)
        .multiplyScalar(this.truck.speed * 0.65)
        .addScaledVector(truckLeft, windGust.dir * (7.5 + Math.random() * 4.5))
        .add(new THREE.Vector3(0, 4.8 + item.slot.layer * 0.9, 0));
      item.worldAngVel.set(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 5,
        -windGust.dir * 6
      );
    } else if (droppedFromRear) {
      item.worldVel
        .copy(fwd)
        .multiplyScalar(Math.max(0, this.truck.speed * 0.35 - 3.2))
        .addScaledVector(truckLeft, (Math.random() - 0.5) * 1.6)
        .add(new THREE.Vector3(0, 1.8 + item.slot.layer * 0.4, 0));
      item.worldAngVel.set(-4.5, (Math.random() - 0.5) * 3, 0);
    } else {
      item.worldVel
        .copy(fwd)
        .multiplyScalar(this.truck.speed * 0.72)
        .addScaledVector(truckLeft, lateralSign * (3.6 + Math.abs(item.velX) * 1.4))
        .add(new THREE.Vector3(0, 2.2 + item.slot.layer * 0.55, 0));
      item.worldAngVel.set(
        (Math.random() - 0.5) * 5.2,
        (Math.random() - 0.5) * 4.5,
        -lateralSign * (4.4 + Math.random() * 2.5)
      );
    }
  }

  /**
   * 固定步長更新貨物物理，回傳各關卡專屬事件供 main / audio / ui 處理
   */
  update(dt, envState = {}) {
    const fCfg = BALANCE.freight;
    const dCfg = BALANCE.drift;
    this.droppedThisFrame = 0;
    this.jitterClock += dt;
    this.uncleCooldown = Math.max(0, this.uncleCooldown - dt);
    this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    this.steamObscure = Math.max(0, this.steamObscure - dt * 0.38);

    const events = {
      explosion: false,
      chickenEscape: false,
      uncleQuote: null, // { text, worldPos }
      soupSplashPenalty: 0,
    };

    const isDrifting = this.truck.isDrifting;
    const rawLatG = this.truck.lateralG;
    const effectiveLatG = isDrifting ? rawLatG * dCfg.stabilizeFactor : rawLatG;

    // 屏鵝落山風對貨物的額外側向風推力（車速越快受風越猛！）
    let windLateralAcc = 0;
    const windStrength = envState.windStrength || 0;
    const windDir = envState.windDirection || 1;
    if (this.cargoType === 'banquet_set' && windStrength > 0.3) {
      const speedKmh = Math.abs(this.truck.speed * 3.6);
      const speedFactor = THREE.MathUtils.clamp(speedKmh / 52, 0.25, 1.9);
      windLateralAcc = windDir * windStrength * 8.6 * speedFactor * (isDrifting ? 0.35 : 1.0);
    }

    const totalLatAcc = effectiveLatG * fCfg.lateralForceScale + this.truck.guardrailShock + windLateralAcc;
    const absLatAcc = Math.abs(totalLatAcc);

    const rearPullAcc =
      Math.max(0, this.truck.longitudinalG + this.truck.roadSlopeSin * 9.8) *
      (fCfg.longitudinalForceScale ?? 0.95) *
      (isDrifting ? 0.45 : 1.0);

    let onBedCount = 0;
    let maxDanger = 0;

    // === 特例 A：北宜烈日大湯鍋（液體 Slosh 慣性延遲物理） ===
    if (this.cargoType === 'soup_pots') {
      let totalSoup = 0;
      const latDrive =
        (effectiveLatG * fCfg.lateralForceScale * 0.78 + this.truck.guardrailShock * 1.15);
      const lonDrive =
        (this.truck.longitudinalG * 0.68 + this.truck.roadSlopeSin * 6.5) *
        (isDrifting ? 0.35 : 1.0);

      for (const pot of this.items) {
        // 二階慣性延遲振盪器（低阻尼讓湯汁急加減速或過彎時延遲反覆激盪！）
        const stiffness = 10.5;
        const damping = isDrifting ? 5.8 : 1.65;
        pot.sloshVelX += (latDrive - pot.sloshX * stiffness - pot.sloshVelX * damping) * dt;
        pot.sloshVelZ += (lonDrive - pot.sloshZ * stiffness - pot.sloshVelZ * damping) * dt;
        pot.sloshX += pot.sloshVelX * dt;
        pot.sloshZ += pot.sloshVelZ * dt;

        const sloshMag = Math.hypot(pot.sloshX, pot.sloshZ);
        pot.danger = THREE.MathUtils.clamp(sloshMag / 0.85, 0, 1);
        if (pot.danger > maxDanger) maxDanger = pot.danger;

        // 晃動過大時滾湯四濺！扣湯量、扣分並冒出白煙遮擋視野
        if (sloshMag > 0.76 && pot.soupLevel > 0) {
          const loss = (sloshMag - 0.70) * 26.0 * dt;
          pot.soupLevel = Math.max(0, pot.soupLevel - loss);
          this.steamObscure = Math.min(0.88, this.steamObscure + dt * 1.15);

          if (this.splashCooldown <= 0) {
            this.splashCooldown = 0.42;
            events.soupSplashPenalty += 120;
            this.truck.cargoAnchor.updateMatrixWorld(true);
            const wp = new THREE.Vector3();
            pot.mesh.getWorldPosition(wp);
            wp.y += 0.3;
            this._spawnBurst(wp, [0xd97706, 0xfef08a, 0xf97316], 8, false);
            this._spawnBurst(wp, [0xffffff, 0xf1f5f9], 8, true); // 滾燙白煙蒸氣！
          }
        }

        totalSoup += pot.soupLevel;
        this._applyLocalTransform(pot);
      }

      this.soupIntegrityPct = Math.round(totalSoup / this.items.length);
      this.remainingCount = this.soupIntegrityPct;
      this.instabilityRatio = THREE.MathUtils.lerp(this.instabilityRatio, maxDanger, 1 - Math.exp(-10 * dt));
      const warnThr = fCfg.warningThreshold ?? 0.55;
      this.warningLevel =
        maxDanger > warnThr ? THREE.MathUtils.clamp((maxDanger - warnThr) / (1 - warnThr), 0, 1) : 0;

      this._updateParticlesAndExplosions(dt, envState);
      return events;
    }

    // === 一般與其餘 4 關卡剛體貨物更新 ===
    for (const item of this.items) {
      if (item.state === 'on_bed') {
        // 下層消失則上層失去支撐滑落
        if (item.slot.belowSlotId >= 0) {
          const below = this.items[item.slot.belowSlotId];
          if (below && below.state !== 'on_bed') {
            this._detachItemToWorld(item, Math.sign(totalLatAcc || 1));
            continue;
          }
        }

        // === 特例 B：蘇花夜路滿車活雞受驚跳車判定 ===
        if (this.cargoType === 'chickens') {
          const hardBrake = Math.max(0, -this.truck.longitudinalG - 7.5);
          const shakeStress = Math.max(0, absLatAcc - 4.2) + hardBrake * 0.95 + Math.abs(this.truck.guardrailShock) * 0.6;
          if (shakeStress > 0.2 && !isDrifting) {
            item.panic = Math.min(1.05, item.panic + shakeStress * (0.09 + (item.id % 3) * 0.025) * dt);
          } else {
            item.panic = Math.max(0, item.panic - (isDrifting ? 0.55 : 0.24) * dt);
          }
          item.danger = item.panic;
          if (item.danger > maxDanger) maxDanger = item.danger;

          if (item.panic >= 1.0) {
            events.chickenEscape = true;
            this._detachItemToWorld(item, 1, { chickenFly: true });
            continue;
          }

          item.tiltRoll = THREE.MathUtils.lerp(item.tiltRoll, -Math.sign(totalLatAcc) * item.panic * 0.25, dt * 8);
          this._applyLocalTransform(item);
          onBedCount++;
          continue;
        }

        // === 標準／瓦斯桶／流動廁所／辦桌紅椅桌傾倒與滑落物理 ===
        const lev = item.slot.leverage;
        // 武嶺流動廁所額外受坡度與顛簸影響
        const slopeExtra =
          this.cargoType === 'porta_potty' ? Math.abs(this.truck.roadSlopeSin) * 14.0 : 0;

        const effectiveExcess = Math.max(0, absLatAcc * lev + slopeExtra * 0.25 - fCfg.safeLateralG);
        const forceSign = Math.sign(totalLatAcc || (item.slot.col === 0 ? -1 : 1));
        const damping = isDrifting ? fCfg.tiltDamping * dCfg.stabilizeDampingBoost : fCfg.tiltDamping;

        const tiltTorque = -forceSign * effectiveExcess * 0.42;
        const springTorque = -item.tiltRoll * fCfg.tiltStiffness;
        const dampTorque = -item.tiltRollVel * damping;

        item.tiltRollVel += (tiltTorque + springTorque + dampTorque) * dt;
        item.tiltRoll += item.tiltRollVel * dt;

        const blockedByWall = this.loadBed.isBlockedBySideWall(item.slot.layer);
        if (effectiveExcess > 0.25 && !isDrifting) {
          const slideAcc =
            forceSign * effectiveExcess * fCfg.slideSpeedScale * (blockedByWall ? 0.22 : 1.0);
          item.velX += slideAcc * dt;
        } else {
          const recenter = isDrifting ? dCfg.entrySnapAssist : 0.08;
          item.velX = THREE.MathUtils.lerp(item.velX, 0, 1 - Math.exp(-8.5 * dt));
          item.offsetX = THREE.MathUtils.lerp(item.offsetX, 0, 1 - Math.exp(-recenter * 4 * dt));
        }
        item.offsetX += item.velX * dt;

        if (blockedByWall) {
          const maxBaseSlide =
            this.loadBed.innerHalfWidth - item.halfWidth - Math.abs(item.slot.baseX);
          const clampLim = Math.max(0.03, maxBaseSlide);
          item.offsetX = THREE.MathUtils.clamp(item.offsetX, -clampLim, clampLim);
        }

        const blockedByTailgate = this.loadBed.isBlockedByTailgate(item.slot.layer);
        const canSlideRear = !blockedByTailgate && (item.slot.row === 0 || item.slot.layer >= 1);
        const rearExcess = Math.max(0, rearPullAcc * (0.85 + item.slot.layer * 0.25) - (fCfg.safeRearG ?? 8.5));
        if (canSlideRear && rearExcess > 0.2) {
          item.velZ -= rearExcess * 0.16 * dt;
        } else {
          item.velZ = THREE.MathUtils.lerp(item.velZ, 0, 1 - Math.exp(-7.5 * dt));
          item.offsetZ = THREE.MathUtils.lerp(item.offsetZ, 0, 1 - Math.exp(-(isDrifting ? 2.2 : 0.45) * dt));
        }
        item.offsetZ = Math.min(0.04, item.offsetZ + item.velZ * dt);

        const targetPitch = THREE.MathUtils.clamp(
          this.truck.longitudinalG * 0.0045 * lev,
          -0.12,
          0.12
        );
        item.tiltPitch = THREE.MathUtils.lerp(item.tiltPitch, targetPitch, 1 - Math.exp(-10 * dt));

        const tiltDanger = Math.abs(item.tiltRoll) / fCfg.maxTiltBeforeTipRad;
        const posXAbs = Math.abs(item.slot.baseX + item.offsetX);
        const edgeDanger = blockedByWall
          ? 0
          : Math.max(0, (posXAbs - 0.52) / Math.max(0.1, this.loadBed.getDropEdgeX() - 0.52));
        const posZ = item.slot.baseZ + item.offsetZ;
        const rearDropZ = this.loadBed.getRearDropEdgeZ();
        const rearDanger = canSlideRear
          ? Math.max(0, (item.slot.baseZ - posZ) / Math.max(0.15, item.slot.baseZ - rearDropZ))
          : 0;

        item.danger = Math.min(1, Math.max(tiltDanger, edgeDanger, rearDanger));
        if (item.danger > maxDanger) maxDanger = item.danger;

        // 武嶺流動廁所：晃動超標時阿伯破口大罵！
        if (this.cargoType === 'porta_potty' && item.danger > 0.42 && this.uncleCooldown <= 0) {
          this.uncleCooldown = 3.2;
          this.truck.cargoAnchor.updateMatrixWorld(true);
          const wp = new THREE.Vector3();
          item.mesh.getWorldPosition(wp);
          wp.y += 1.15;
          events.uncleQuote = {
            text: UNCLE_QUOTES[Math.floor(Math.random() * UNCLE_QUOTES.length)],
            worldPos: wp,
          };
        }

        const tippedOver = Math.abs(item.tiltRoll) >= fCfg.maxTiltBeforeTipRad;
        const slidOffSide = !blockedByWall && posXAbs >= this.loadBed.getDropEdgeX();
        const slidOffRear = canSlideRear && posZ <= rearDropZ;

        if (slidOffRear) {
          this._detachItemToWorld(item, (Math.random() - 0.5) * 0.8, { droppedFromRear: true });
          continue;
        }
        if (tippedOver || slidOffSide) {
          const dropSide =
            Math.abs(item.tiltRoll) > 0.05 ? -Math.sign(item.tiltRoll) : Math.sign(item.offsetX || 1);
          const windGust =
            this.cargoType === 'banquet_set' && windStrength > 0.45 ? { dir: windDir } : null;
          this._detachItemToWorld(item, dropSide, { windGust });
          continue;
        }

        this._applyLocalTransform(item);
        onBedCount++;
      } else if (item.state === 'flying_chicken') {
        // 蘇花逃逸活雞：持續拍翅往斜上方飛走！
        item.fallTimer += dt;
        item.worldVel.y += (-4.2 + Math.sin(this.jitterClock * 24) * 3.5) * dt;
        item.worldPos.addScaledVector(item.worldVel, dt);
        item.mesh.position.copy(item.worldPos);
        item.mesh.rotation.y += 1.8 * dt;
        if (item.leftWing) {
          item.flapPhase += dt * 45;
          item.leftWing.rotation.z = Math.abs(Math.sin(item.flapPhase)) * 1.1;
          item.rightWing.rotation.z = -Math.abs(Math.sin(item.flapPhase)) * 1.1;
        }
        if (item.fallTimer > 5.0) {
          item.mesh.visible = false;
          item.state = 'settled';
        }
      } else if (item.state === 'falling') {
        item.fallTimer += dt;
        item.worldVel.y -= fCfg.worldGravity * dt;
        item.worldPos.addScaledVector(item.worldVel, dt);

        const roadSample = this.road.projectToRoad(item.worldPos, this.truck.roadT);
        const groundY = roadSample.position.y + (item.isRoundTable ? 0.66 : item.halfHeight);

        if (item.worldPos.y < groundY) {
          item.worldPos.y = groundY;

          // 雷雨中橫瓦斯桶：落地瞬間爆炸並震飛車上其餘瓦斯桶！
          if (this.cargoType === 'gas_tank' && !item.exploded) {
            item.exploded = true;
            item.mesh.visible = false;
            item.state = 'settled';
            this._triggerGasExplosion(item.worldPos);
            events.explosion = true;
            continue;
          }

          // 屏鵝大紅圓桌：落地後直立起來順風沿路狂滾！
          if (item.isRoundTable && !item.rollingTable) {
            item.rollingTable = true;
            item.state = 'rolling_table';
            item.mesh.rotation.set(0, this.truck.heading, Math.PI / 2); // 桌面立起來！
            const fwd = roadSample.forward.clone();
            item.worldVel.copy(fwd).multiplyScalar(Math.max(12, this.truck.speed * 1.15));
            continue;
          }

          item.worldVel.y = Math.abs(item.worldVel.y) * 0.34;
          item.worldVel.x *= 0.72;
          item.worldVel.z *= 0.72;
          item.worldAngVel.multiplyScalar(0.65);

          if (item.worldVel.lengthSq() < 0.35 && item.fallTimer > 0.6) {
            item.state = 'settled';
          }
        }

        item.mesh.position.copy(item.worldPos);
        item.mesh.rotation.x += item.worldAngVel.x * dt;
        item.mesh.rotation.y += item.worldAngVel.y * dt;
        item.mesh.rotation.z += item.worldAngVel.z * dt;
      } else if (item.state === 'rolling_table') {
        // 大紅圓桌立起後順著公路與落山風一路狂滾！
        item.fallTimer += dt;
        const roadSample = this.road.projectToRoad(item.worldPos, this.truck.roadT);
        const speed = 16 + windStrength * 10;
        item.worldPos
          .addScaledVector(roadSample.forward, speed * dt)
          .addScaledVector(roadSample.right, -windDir * windStrength * 2.5 * dt);
        item.worldPos.y = roadSample.position.y + 0.66;

        item.mesh.position.copy(item.worldPos);
        item.mesh.rotation.x += (speed / 0.66) * dt;
        if (item.fallTimer > 8.0) {
          item.state = 'settled';
        }
      }
    }

    this._updateParticlesAndExplosions(dt, envState);

    this.remainingCount = onBedCount;
    this.instabilityRatio = THREE.MathUtils.lerp(
      this.instabilityRatio,
      maxDanger,
      1 - Math.exp(-12 * dt)
    );
    const warnThr = fCfg.warningThreshold ?? 0.55;
    this.warningLevel =
      maxDanger > warnThr ? THREE.MathUtils.clamp((maxDanger - warnThr) / (1 - warnThr), 0, 1) : 0;

    return events;
  }

  _updateParticlesAndExplosions(dt) {
    const grav = BALANCE.freight.worldGravity;
    for (const p of this.burstParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      if (p.isSteam) {
        p.vel.y *= 0.98;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.addScalar(dt * 1.4);
        p.mat.opacity = (p.life / p.maxLife) * 0.55;
      } else {
        p.vel.y -= grav * 0.85 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;
        p.mesh.scale.setScalar(Math.min(1, p.life / 0.35) * 0.9);
      }
    }

    for (const e of this.explosions) {
      if (e.life <= 0) continue;
      e.life -= dt;
      if (e.life <= 0) {
        e.fire.visible = false;
        e.ring.visible = false;
        continue;
      }
      const prog = 1 - e.life / e.maxLife;
      e.fire.scale.setScalar(0.8 + prog * 4.5);
      e.fireMat.opacity = (1 - prog) * 0.9;
      e.ring.scale.setScalar(0.8 + prog * 11.0);
      e.ringMat.opacity = (1 - prog) * 0.85;
    }
  }

  getLayerCounts() {
    if (this.cargoType === 'cardboard') {
      const counts = [0, 0, 0];
      for (const item of this.items) {
        if (item.state === 'on_bed') counts[item.slot.layer]++;
      }
      return counts;
    }
    return null;
  }
}
