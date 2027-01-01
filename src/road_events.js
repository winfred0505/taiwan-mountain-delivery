/**
 * road_events.js
 * 台灣山道特色路邊干擾與突發事件模組（全程式化 Low-poly 幾何，零外部檔）：
 * - granny_shopper : 路邊買菜阿嬤（推滿菜籃車慢行）
 * - couple_selfie  : 放閃的情侶（路邊牽手自拍＋頭頂飄粉紅愛心）
 * - tricycle_kid   : 騎三輪車的小孩（路邊左右蛇行）
 * - rockfall_zone  : 落石區（玩家逼近時巨石從山壁滾落砸向車道！）
 */

import * as THREE from 'three';
import { ASSETS } from './assets.js';

/** 程式化／Bob 精雕路邊買菜阿嬤＋菜籃推車 */
function buildGrannyMesh() {
  if (ASSETS.has('granny_shopper')) {
    const built = ASSETS.clone('granny_shopper', false);
    if (built) return { mesh: built.mesh };
  }
  const grp = new THREE.Group();
  const shirtMat = new THREE.MeshLambertMaterial({ color: 0xa855f7 }); // 花紫上衣
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const hatMat = new THREE.MeshLambertMaterial({ color: 0xfde047 });   // 遮陽帽/斗笠
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
  const cartMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const vegMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), pantsMat);
  legs.position.y = 0.28;
  grp.add(legs);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.3), shirtMat);
  body.position.y = 0.84;
  body.castShadow = true;
  grp.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), skinMat);
  head.position.y = 1.28;
  grp.add(head);

  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.16, 8), hatMat);
  hat.position.y = 1.44;
  grp.add(hat);

  // 裝滿青菜的買菜推車
  const cart = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), cartMat);
  cart.position.set(0, 0.42, 0.54);
  cart.castShadow = true;
  grp.add(cart);

  const veggies = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), vegMat);
  veggies.position.set(0, 0.72, 0.54);
  grp.add(veggies);

  return { mesh: grp };
}

/** 程式化／Bob 精雕放閃的情侶（牽手舉自拍棒＋頭頂浮動粉紅愛心） */
function buildCoupleMesh() {
  if (ASSETS.has('couple_selfie')) {
    const built = ASSETS.clone('couple_selfie', false);
    if (built) {
      let heart = null;
      built.mesh.traverse((obj) => {
        if (obj.name === 'heart') heart = obj;
      });
      return { mesh: built.mesh, heart };
    }
  }
  const grp = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
  const pinkMat = new THREE.MeshLambertMaterial({ color: 0xec4899 });
  const blueMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
  const heartMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

  // 男生
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.92, 0.28), blueMat);
  bBody.position.set(-0.26, 0.76, 0);
  bBody.castShadow = true;
  grp.add(bBody);
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), skinMat);
  bHead.position.set(-0.26, 1.38, 0);
  grp.add(bHead);

  // 女生
  const gBody = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.96, 6), pinkMat);
  gBody.position.set(0.24, 0.72, 0);
  gBody.castShadow = true;
  grp.add(gBody);
  const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), skinMat);
  gHead.position.set(0.24, 1.32, 0);
  grp.add(gHead);

  // 頭頂放閃愛心方塊
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), heartMat);
  heart.position.set(0, 1.92, 0);
  grp.add(heart);

  return { mesh: grp, heart };
}

/** 程式化／Bob 精雕騎三輪車的小孩 */
function buildTricycleKidMesh() {
  if (ASSETS.has('tricycle_kid')) {
    const built = ASSETS.clone('tricycle_kid', false);
    if (built) return { mesh: built.mesh };
  }
  const grp = new THREE.Group();
  const trikeMat = new THREE.MeshLambertMaterial({ color: 0xef4444 });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const shirtMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.72), trikeMat);
  frame.position.y = 0.28;
  grp.add(frame);

  const wGeom = new THREE.CylinderGeometry(0.18, 0.18, 0.1, 8);
  wGeom.rotateZ(Math.PI / 2);
  const fw = new THREE.Mesh(wGeom, tireMat);
  fw.position.set(0, 0.18, 0.34);
  const rlw = new THREE.Mesh(wGeom, tireMat);
  rlw.position.set(-0.26, 0.18, -0.26);
  const rrw = new THREE.Mesh(wGeom, tireMat);
  rrw.position.set(0.26, 0.18, -0.26);
  grp.add(fw, rlw, rrw);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.26), shirtMat);
  torso.position.set(0, 0.64, -0.05);
  torso.castShadow = true;
  grp.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), skinMat);
  head.position.set(0, 0.98, 0);
  grp.add(head);

  return { mesh: grp };
}

/** 程式化落石區（3 顆巨石＋注意落石黃牌） */
function buildRockfallMesh() {
  const grp = new THREE.Group();
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x78716c, flatShading: true });

  const rocks = [];
  const offsets = [
    { x: 0, z: 0, r: 0.72 },
    { x: -0.78, z: 0.65, r: 0.54 },
    { x: 0.68, z: -0.58, r: 0.58 },
  ];
  offsets.forEach((o) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), rockMat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.position.set(o.x, o.r * 0.85, o.z);
    grp.add(m);
    rocks.push({ mesh: m, basePos: m.position.clone(), radius: o.r });
  });

  // 落石警示小三角錐
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.65, 6),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  cone.position.set(0, 0.32, -1.55);
  grp.add(cone);

  return { mesh: grp, rocks };
}

export class RoadEventsManager {
  constructor(scene, road) {
    this.scene = scene;
    this.road = road;
    this.group = new THREE.Group();
    this.group.name = 'TaiwanRoadEvents';
    scene.add(this.group);

    this.events = [];
    this.clock = 0;

    this.reset();
  }

  reset() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.events = [];
    this.clock = 0;

    const totalLen = this.road.finishDistance;

    // 沿山道配置台灣經典路邊干擾與落石區
    const layout = [
      { type: 'granny_shopper', s: 175,  lat:  3.05, label: '路邊買菜阿嬤',   hw: 0.58, hl: 0.85 },
      { type: 'rockfall_zone',  s: 390,  lat:  2.20, label: '前方落石區！',   hw: 1.25, hl: 1.55 },
      { type: 'couple_selfie',  s: 635,  lat:  2.95, label: '放閃的情侶',     hw: 0.68, hl: 0.65 },
      { type: 'tricycle_kid',   s: 765,  lat:  2.65, label: '騎三輪車的小孩', hw: 0.55, hl: 0.72 },
      { type: 'rockfall_zone',  s: 985,  lat: -2.10, label: '左側落石區！',   hw: 1.25, hl: 1.55 },
      { type: 'granny_shopper', s: 1105, lat:  3.10, label: '路邊買菜阿嬤',   hw: 0.58, hl: 0.85 },
      { type: 'couple_selfie',  s: 1215, lat:  2.90, label: '放閃的情侶',     hw: 0.68, hl: 0.65 },
      { type: 'tricycle_kid',   s: 1380, lat:  2.60, label: '騎三輪車的小孩', hw: 0.55, hl: 0.72 },
    ];

    layout.forEach((cfg, idx) => {
      if (cfg.s > totalLen - 45) return;

      let built;
      if (cfg.type === 'granny_shopper') built = buildGrannyMesh();
      else if (cfg.type === 'couple_selfie') built = buildCoupleMesh();
      else if (cfg.type === 'tricycle_kid') built = buildTricycleKidMesh();
      else built = buildRockfallMesh();

      this.group.add(built.mesh);
      const ev = {
        id: `ev_${idx}`,
        category: 'event',
        type: cfg.type,
        label: cfg.label,
        s: cfg.s,
        baseLat: cfg.lat,
        lateralOffset: cfg.lat,
        halfWidth: cfg.hw,
        halfLength: cfg.hl,
        mesh: built.mesh,
        heart: built.heart || null,
        rocks: built.rocks || null,
        fallAnim: cfg.type === 'rockfall_zone' ? 0 : 1, // 0=尚未掉落, 1=已落定在路面
        fallTriggered: false,
        dodged: false,
        hit: false,
        worldPos: new THREE.Vector3(),
      };
      this._syncTransform(ev);
      this.events.push(ev);
    });
  }

  _syncTransform(ev) {
    const t = THREE.MathUtils.clamp(ev.s / Math.max(1, this.road.totalLength), 0, 1);
    const frame = this.road.sampleRoadAt(t);
    ev.worldPos.copy(frame.position).addScaledVector(frame.right, ev.lateralOffset);
    ev.mesh.position.copy(ev.worldPos);
    ev.mesh.rotation.y = Math.atan2(frame.forward.x, frame.forward.z);
  }

  update(dt, truck) {
    this.clock += dt;
    const triggers = {
      rockfallCrash: false,
    };

    for (const ev of this.events) {
      const distAhead = ev.s - truck.roadS;

      if (ev.type === 'granny_shopper') {
        // 阿嬤推菜籃車緩慢往前走
        if (distAhead < 140 && distAhead > -30) {
          ev.s += 1.25 * dt;
          ev.lateralOffset = ev.baseLat + Math.sin(this.clock * 1.4 + ev.s) * 0.28;
        }
      } else if (ev.type === 'couple_selfie' && ev.heart) {
        // 放閃情侶頭頂愛心上下跳動旋轉
        ev.heart.position.y = 1.92 + Math.sin(this.clock * 4.5) * 0.16;
        ev.heart.rotation.y += 2.6 * dt;
      } else if (ev.type === 'tricycle_kid') {
        // 騎三輪車小孩在路邊左右蛇行前進
        if (distAhead < 140 && distAhead > -30) {
          ev.s += 2.6 * dt;
          ev.lateralOffset = ev.baseLat + Math.sin(this.clock * 2.8) * 0.65;
        }
      } else if (ev.type === 'rockfall_zone' && ev.rocks) {
        // 玩家逼近 95m 時才現身並從山壁上方轟隆砸下路面（避免未觸發時懸浮空中！）
        if (!ev.fallTriggered && distAhead > 0 && distAhead < 95) {
          ev.fallTriggered = true;
          triggers.rockfallCrash = true;
        }
        if (ev.fallTriggered && ev.fallAnim < 1) {
          ev.fallAnim = Math.min(1, ev.fallAnim + dt * 2.4);
        }
        const dropHeight = (1 - ev.fallAnim) * (1 - ev.fallAnim) * 14.0;
        ev.rocks.forEach((r) => {
          r.mesh.visible = ev.fallTriggered;
          if (!ev.fallTriggered) return;
          r.mesh.position.y = r.basePos.y + dropHeight;
          if (ev.fallAnim < 1) {
            r.mesh.rotation.x += 5 * dt;
            r.mesh.rotation.z += 4 * dt;
          }
        });
      }

      this._syncTransform(ev);
    }

    return triggers;
  }

  getActiveEntities() {
    return this.events.filter((e) => e.mesh.visible);
  }
}
