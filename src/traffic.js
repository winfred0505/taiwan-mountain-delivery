/**
 * traffic.js
 * 台灣山道動態交通干擾模組（全程式化 Low-poly 幾何，零外部檔）：
 * - oncoming_car      : 對向來車（左線道迎面而來）
 * - wrong_way_sanbao  : 逆向的三寶（逆向開在玩家右線道還閃雙黃燈！）
 * - pilgrimage_bus    : 慢速進香專車（同向龜速大型彩繪遊覽車，擋住右線）
 * - sudden_brake_car  : 急煞車（玩家逼近時突然猛踩煞車亮紅尾燈）
 * - cyclist           : 單車族（靠右路肩騎公路車）
 * - street_racer_moto : 重機飆仔（壓車過彎高速呼嘯）
 */

import * as THREE from 'three';
import { ASSETS } from './assets.js';

function createBusSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 34px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('媽祖進香專車', 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化小客車（用於對向來車、逆向三寶、急煞車） */
function buildSedanMesh(colorHex, { isSanbao = false, isBrakeCar = false } = {}) {
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: colorHex, flatShading: true });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x93c5fd });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 3.85), bodyMat);
  base.position.y = 0.56;
  base.castShadow = true;
  grp.add(base);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 1.95), bodyMat);
  cabin.position.set(0, 1.12, -0.1);
  cabin.castShadow = true;
  grp.add(cabin);

  const winF = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.08), glassMat);
  winF.position.set(0, 1.12, 0.88);
  grp.add(winF);

  const winR = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.08), glassMat);
  winR.position.set(0, 1.12, -1.08);
  grp.add(winR);

  // 四顆輪胎
  const tireGeom = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
  tireGeom.rotateZ(Math.PI / 2);
  for (const x of [-0.82, 0.82]) {
    for (const z of [1.18, -1.18]) {
      const w = new THREE.Mesh(tireGeom, darkMat);
      w.position.set(x, 0.32, z);
      grp.add(w);
    }
  }

  // 頭燈
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  for (const x of [-0.6, 0.6]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), hlMat);
    hl.position.set(x, 0.62, 1.94);
    grp.add(hl);
  }

  // 煞車燈（急煞車時會爆亮）
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 0.3,
  });
  for (const x of [-0.6, 0.6]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), tailMat);
    tl.position.set(x, 0.64, -1.94);
    grp.add(tl);
  }

  // 逆向三寶車頂醒目警示燈條
  let hazardMat = null;
  if (isSanbao) {
    hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.28), hazardMat);
    sign.position.set(0, 1.54, 0);
    grp.add(sign);
  }

  // 急煞車專屬車頂「新手」黃牌
  if (isBrakeCar) {
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.22, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    tag.position.set(0, 1.54, -0.7);
    grp.add(tag);
  }

  return { mesh: grp, tailMat, hazardMat };
}

/** 程式化台灣「慢速進香專車」大型彩繪遊覽車 */
function buildPilgrimageBusMesh(busSignTex) {
  const grp = new THREE.Group();
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.55, 7.6), whiteMat);
  body.position.y = 1.68;
  body.castShadow = true;
  grp.add(body);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.62, 7.64), redMat);
  stripe.position.y = 1.15;
  grp.add(stripe);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(2.41, 0.92, 6.6), glassMat);
  windows.position.y = 2.18;
  grp.add(windows);

  // 車尾與兩側「媽祖進香專車」紅底金字橫幅
  const bannerMat = new THREE.MeshBasicMaterial({ map: busSignTex });
  const rearBanner = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.54), bannerMat);
  rearBanner.position.set(0, 2.45, -3.82);
  rearBanner.rotation.y = Math.PI;
  grp.add(rearBanner);

  // 車頂進香閃爍彩燈球
  const roofLight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.32), goldMat);
  roofLight.position.set(0, 3.08, -2.8);
  grp.add(roofLight);

  const tireGeom = new THREE.CylinderGeometry(0.45, 0.45, 0.28, 10);
  tireGeom.rotateZ(Math.PI / 2);
  for (const x of [-1.1, 1.1]) {
    for (const z of [2.4, -2.2]) {
      const w = new THREE.Mesh(tireGeom, darkMat);
      w.position.set(x, 0.45, z);
      grp.add(w);
    }
  }

  return { mesh: grp, roofLightMat: goldMat };
}

/** 程式化／Bob 精雕單車族（公路車＋亮色車衣騎士） */
function buildCyclistMesh(jerseyHex) {
  if (ASSETS.has('cyclist')) {
    const built = ASSETS.clone('cyclist', true);
    if (built) {
      built.mesh.traverse((obj) => {
        if (obj.isMesh && obj.name === 'jersey' && obj.material && obj.material.color) {
          obj.material.color.setHex(jerseyHex);
        }
      });
      return { mesh: built.mesh };
    }
  }
  const grp = new THREE.Group();
  const frameMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const jerseyMat = new THREE.MeshLambertMaterial({ color: jerseyHex });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });

  const wheelGeom = new THREE.TorusGeometry(0.32, 0.04, 6, 12);
  wheelGeom.rotateY(Math.PI / 2);
  const fw = new THREE.Mesh(wheelGeom, tireMat);
  fw.position.set(0, 0.34, 0.52);
  const rw = new THREE.Mesh(wheelGeom, tireMat);
  rw.position.set(0, 0.34, -0.52);
  grp.add(fw, rw);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.95), frameMat);
  frame.position.set(0, 0.58, 0);
  grp.add(frame);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.32), jerseyMat);
  torso.position.set(0, 1.12, -0.05);
  torso.rotation.x = 0.45;
  torso.castShadow = true;
  grp.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshLambertMaterial({ color: 0xef4444 }));
  helmet.position.set(0, 1.48, 0.14);
  grp.add(helmet);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skinMat);
  head.position.set(0, 1.42, 0.15);
  grp.add(head);

  return { mesh: grp };
}

/** 程式化／Bob 精雕重機飆仔 */
function buildRacerMotoMesh() {
  if (ASSETS.has('racer_moto')) {
    const built = ASSETS.clone('racer_moto', false);
    if (built) return { mesh: built.mesh };
  }
  const grp = new THREE.Group();
  const redMat = new THREE.MeshLambertMaterial({ color: 0xef4444 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 1.85), redMat);
  body.position.y = 0.62;
  body.castShadow = true;
  grp.add(body);

  const rider = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.46), darkMat);
  rider.position.set(0, 1.24, -0.1);
  rider.rotation.x = 0.45;
  grp.add(rider);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshLambertMaterial({ color: 0x22c55e }));
  helmet.position.set(0, 1.62, 0.15);
  grp.add(helmet);

  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), hlMat);
  hl.position.set(0, 0.78, 0.94);
  grp.add(hl);

  return { mesh: grp };
}

export class TrafficManager {
  constructor(scene, road) {
    this.scene = scene;
    this.road = road;
    this.group = new THREE.Group();
    this.group.name = 'TaiwanTraffic';
    scene.add(this.group);

    this.busSignTex = createBusSignTexture();
    this.entities = [];
    this.clock = 0;

    this.reset();
  }

  reset() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.entities = [];
    this.clock = 0;

    const totalLen = this.road.finishDistance;

    // 精心編排整條山道的動態交通干擾（錯開距離避免全部塞在同一點）
    const schedule = [
      { type: 'cyclist',          s: 115,  lat:  3.35, speed:  6.2, dir:  1, label: '路邊單車族',     hw: 0.55, hl: 0.95 },
      { type: 'oncoming_car',     s: 230,  lat: -2.65, speed: 15.0, dir: -1, label: '對向來車',       hw: 0.92, hl: 1.95 },
      { type: 'sudden_brake_car', s: 315,  lat:  2.35, speed: 14.5, dir:  1, label: '前方急煞車！',   hw: 0.92, hl: 1.95 },
      { type: 'wrong_way_sanbao', s: 470,  lat:  2.35, speed: 11.5, dir: -1, label: '逆向的三寶！',   hw: 0.95, hl: 1.95 },
      { type: 'pilgrimage_bus',   s: 560,  lat:  2.55, speed:  7.8, dir:  1, label: '慢速進香專車',   hw: 1.25, hl: 3.85 },
      { type: 'street_racer_moto',s: 710,  lat: -1.65, speed: 29.0, dir: -1, label: '重機飆仔！',     hw: 0.55, hl: 1.1  },
      { type: 'cyclist',          s: 810,  lat:  3.25, speed:  6.0, dir:  1, label: '雙人單車族',     hw: 0.65, hl: 1.0  },
      { type: 'sudden_brake_car', s: 925,  lat:  2.40, speed: 15.0, dir:  1, label: '前方急煞車！',   hw: 0.92, hl: 1.95 },
      { type: 'oncoming_car',     s: 1040, lat: -2.65, speed: 16.5, dir: -1, label: '對向來車',       hw: 0.92, hl: 1.95 },
      { type: 'wrong_way_sanbao', s: 1160, lat:  2.30, speed: 12.0, dir: -1, label: '逆向的三寶！',   hw: 0.95, hl: 1.95 },
      { type: 'street_racer_moto',s: 1260, lat: -1.35, speed: 31.0, dir: -1, label: '重機飆仔！',     hw: 0.55, hl: 1.1  },
      { type: 'pilgrimage_bus',   s: 1320, lat:  2.55, speed:  8.2, dir:  1, label: '慢速進香專車',   hw: 1.25, hl: 3.85 },
    ];

    const carColors = [0xe2e8f0, 0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b];

    schedule.forEach((cfg, idx) => {
      if (cfg.s > totalLen - 60) return;

      let built;
      if (cfg.type === 'pilgrimage_bus') {
        built = buildPilgrimageBusMesh(this.busSignTex);
      } else if (cfg.type === 'cyclist') {
        built = buildCyclistMesh(idx % 2 === 0 ? 0x22c55e : 0xf97316);
      } else if (cfg.type === 'street_racer_moto') {
        built = buildRacerMotoMesh();
      } else if (cfg.type === 'wrong_way_sanbao') {
        built = buildSedanMesh(0xffffff, { isSanbao: true });
      } else if (cfg.type === 'sudden_brake_car') {
        built = buildSedanMesh(0x64748b, { isBrakeCar: true });
      } else {
        built = buildSedanMesh(carColors[idx % carColors.length]);
      }

      this.group.add(built.mesh);
      const ent = {
        id: `tr_${idx}`,
        category: 'traffic',
        type: cfg.type,
        label: cfg.label,
        s: cfg.s,
        lateralOffset: cfg.lat,
        speed: cfg.speed,
        baseSpeed: cfg.speed,
        dir: cfg.dir,
        halfWidth: cfg.hw,
        halfLength: cfg.hl,
        mesh: built.mesh,
        tailMat: built.tailMat || null,
        hazardMat: built.hazardMat || null,
        roofLightMat: built.roofLightMat || null,
        brakingTriggered: false,
        motoWhooshTriggered: false,
        dodged: false,
        hit: false,
        worldPos: new THREE.Vector3(),
      };
      this._syncEntityTransform(ent);
      this.entities.push(ent);
    });
  }

  _syncEntityTransform(ent) {
    const t = THREE.MathUtils.clamp(ent.s / Math.max(1, this.road.totalLength), 0, 1);
    const frame = this.road.sampleRoadAt(t);

    ent.worldPos.copy(frame.position).addScaledVector(frame.right, ent.lateralOffset);
    ent.mesh.position.copy(ent.worldPos);

    const yaw = Math.atan2(frame.forward.x * ent.dir, frame.forward.z * ent.dir);
    ent.mesh.rotation.order = 'YXZ';
    ent.mesh.rotation.y = yaw;
    ent.mesh.rotation.x = -Math.asin(THREE.MathUtils.clamp(frame.forward.y * ent.dir, -0.4, 0.4));

    // 重機飆仔過彎帥氣壓車！
    if (ent.type === 'street_racer_moto') {
      ent.mesh.rotation.z = THREE.MathUtils.clamp(frame.curvature * 24 * ent.dir, -0.48, 0.48);
    }
  }

  update(dt, truck) {
    this.clock += dt;
    const events = {
      motoPass: false,
      suddenBrake: false,
    };

    const maxS = this.road.totalLength - 20;

    for (const ent of this.entities) {
      const distAhead = ent.s - truck.roadS;

      // 只有在玩家 260m 範圍內才啟動高速對向車，避免還沒開到就先跑光
      const shouldMove = ent.dir > 0 || (distAhead < 240 && distAhead > -80);

      if (shouldMove) {
        // 急煞車行為：當玩家逼近至 62m 內時突然猛踩煞車！
        if (ent.type === 'sudden_brake_car') {
          if (!ent.brakingTriggered && distAhead > 8 && distAhead < 62) {
            ent.brakingTriggered = true;
            events.suddenBrake = true;
          }
          if (ent.brakingTriggered) {
            ent.speed = Math.max(2.5, ent.speed - 22 * dt);
            if (ent.tailMat) {
              ent.tailMat.emissiveIntensity = 3.0;
              ent.tailMat.color.setHex(0xff2222);
            }
          }
        }

        // 重機飆仔接近玩家時觸發排氣管呼嘯聲
        if (ent.type === 'street_racer_moto' && !ent.motoWhooshTriggered && Math.abs(distAhead) < 42) {
          ent.motoWhooshTriggered = true;
          events.motoPass = true;
        }

        ent.s += ent.dir * ent.speed * dt;

        // 邊界循環或隱藏
        if (ent.s < 10 || ent.s > maxS) {
          ent.mesh.visible = false;
          continue;
        }
        ent.mesh.visible = true;
      }

      // 逆向三寶警示燈閃爍
      if (ent.hazardMat) {
        const blink = Math.floor(this.clock * 6) % 2 === 0;
        ent.hazardMat.color.setHex(blink ? 0xfacc15 : 0x78350f);
      }
      // 進香專車車頂彩燈閃爍
      if (ent.roofLightMat) {
        const blink = Math.floor(this.clock * 5) % 2 === 0;
        ent.roofLightMat.color.setHex(blink ? 0xfef08a : 0xef4444);
      }

      this._syncEntityTransform(ent);
    }

    return events;
  }

  getActiveEntities() {
    return this.entities.filter((e) => e.mesh.visible);
  }
}
