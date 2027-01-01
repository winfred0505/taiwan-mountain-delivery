/**
 * road.js
 * 支援 6 大台灣公路關卡的程式化山道生成器：
 * - 依關卡風格生成不同彎道與高低起伏（台三線、中橫峭壁、蘇花海岸夜路、武嶺高山陡坡、屏鵝海線、北宜高頻連續彎坡）
 * - 濕滑反光路面（中橫）、發光貓眼石導標（蘇花）、被吹歪的椰子樹與芒草（屏鵝）、專屬終點拱門
 * - 嚴格防穿模設計（路面正面朝上、地形自路面外緣銜接、樹木距離路面安全檢查）
 */

import * as THREE from 'three';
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

function createAsphaltTexture(tintHex = '#363b42', wet = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    ctx.fillStyle =
      i % 2 === 0
        ? wet
          ? 'rgba(191,219,254,0.09)'
          : 'rgba(255,255,255,0.045)'
        : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 2, wet ? 8 : 3);
  }

  // 濕滑積水反光條紋
  if (wet) {
    ctx.fillStyle = 'rgba(147, 197, 253, 0.14)';
    ctx.fillRect(72, 0, 54, 512);
    ctx.fillRect(384, 0, 62, 512);
  }

  ctx.fillStyle = wet ? '#2c3543' : '#474d56';
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(512 - 34, 0, 34, 512);

  ctx.fillStyle = '#f0f3f7';
  ctx.fillRect(36, 0, 12, 512);
  ctx.fillRect(512 - 48, 0, 12, 512);

  ctx.fillStyle = '#f4b41a';
  ctx.fillRect(256 - 11, 0, 7, 512);
  ctx.fillRect(256 + 4, 0, 7, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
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

    this.rebuild(initialStage);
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
    this._buildRoadsideProps();
    this._buildTreesAndScenery();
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
    const tex = createAsphaltTexture(this.stage.asphaltTint, isWet);

    const mat = isWet
      ? new THREE.MeshStandardMaterial({
          map: tex,
          roughness: this.stage.asphaltRoughness ?? 0.22,
          metalness: 0.48,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshLambertMaterial({
          map: tex,
          side: THREE.DoubleSide,
        });

    const roadMesh = new THREE.Mesh(geom, mat);
    roadMesh.receiveShadow = true;
    roadMesh.name = 'AsphaltRoad';
    this.group.add(roadMesh);

    // 路基水泥護坡
    const skirtPos = [];
    const skirtIdx = [];
    let vCount = 0;
    for (const side of [-1, 1]) {
      const baseV = vCount;
      for (let i = 0; i <= N; i++) {
        const s = this.samples[i];
        const top = s.position.clone().addScaledVector(s.right, side * (halfW + 0.05));
        const bot = top.clone().add(new THREE.Vector3(0, -1.8, 0));
        skirtPos.push(top.x, top.y, top.z, bot.x, bot.y, bot.z);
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
    skirtGeom.setIndex(skirtIdx);
    skirtGeom.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(
      skirtGeom,
      new THREE.MeshLambertMaterial({ color: this.stage.features.night ? 0x334155 : 0x7c858e })
    );
    this.group.add(skirtMesh);
  }

  _buildGuardrails() {
    const N = this.sampleCount;
    const railOffset = this.guardrailOffset;
    const railBottom = 0.42;
    const railTop = 0.84;

    const railPos = [];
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
    railGeom.setIndex(railIdx);
    railGeom.computeVertexNormals();

    const railMat = new THREE.MeshStandardMaterial({
      color: this.stage.features.night ? 0x64748b : 0xd0d7df,
      roughness: 0.48,
      metalness: 0.42,
    });
    const railMesh = new THREE.Mesh(railGeom, railMat);
    railMesh.receiveShadow = true;
    this.group.add(railMesh);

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
      const instGroup = ASSETS.createInstancedGroup('guardrail_post', matrices, false);
      if (instGroup) {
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

    const leftProfile = [
      { d: -(halfW - 0.05), h: -0.22 },
      { d: -(halfW + 5.5), h: 1.8 },
      { d: -(halfW + 16.0), h: 8.5 },
      { d: -(halfW + 36.0), h: 21.0 },
    ];
    const rightProfile = [
      { d: halfW - 0.05, h: -0.22 },
      { d: halfW + 5.5, h: -2.4 },
      { d: halfW + 18.0, h: -10.5 },
      { d: halfW + 42.0, h: -22.0 },
    ];

    const isCoastal = this.stage.id === 'pinge' || this.stage.id === 'suhua';
    const isAlpine = this.stage.id === 'wuling';

    const buildStrip = (profile, baseColorHex, flipWinding, oceanSide = false) => {
      const positions = [];
      const colors = [];
      const indices = [];
      const cols = profile.length;
      const rows = Math.floor(N / step);
      const baseColor = new THREE.Color(baseColorHex);
      const rockColor = new THREE.Color(isAlpine ? 0x64748b : 0x6d7569);
      const lushColor = new THREE.Color(oceanSide ? 0x0284c7 : isAlpine ? 0x4b5563 : 0x3f7d44);

      for (let r = 0; r <= rows; r++) {
        const sIdx = Math.min(r * step, N);
        const s = this.samples[sIdx];
        for (let c = 0; c < cols; c++) {
          const prof = profile[c];
          const noise =
            c === 0
              ? 0
              : Math.sin(s.s * 0.032 + c * 1.7) * 2.2 * c +
                Math.cos(s.s * 0.017 - c * 0.9) * 1.6 * c;

          const p = s.position
            .clone()
            .addScaledVector(s.right, prof.d)
            .add(new THREE.Vector3(0, prof.h + noise, 0));

          positions.push(p.x, p.y, p.z);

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
      geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geom.setIndex(indices);
      geom.computeVertexNormals();

      const mat = new THREE.MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    const leftBase = isAlpine ? 0x6b7280 : this.stage.features.night ? 0x1e293b : 0x4c8c4a;
    const rightBase = this.stage.features.night ? 0x0f172a : isCoastal ? 0x2f855a : 0x3b7340;
    buildStrip(leftProfile, leftBase, true, false);
    buildStrip(rightProfile, rightBase, false, this.stage.id === 'pinge');

    // 遠景山脈剪影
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
    const frontMat = new THREE.MeshBasicMaterial({ map: bannerTex });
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
}
