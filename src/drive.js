/**
 * drive.js
 * 程式化建立台灣經典「藍色小發財車（Veryca 風格）」並實作街機駕駛物理：
 * - 3 種貨斗外觀即時切換（標準低擋板 / 拆除尾門 / 全平板）
 * - 空白鍵甩尾：濃厚輪胎煙霧粒子 + 穩貨氣流光條 + 車身懸吊側傾／俯仰動畫
 * - 護欄防穿模碰撞、三種視角切換與貨物預警攝影機微震
 */

import * as THREE from 'three';
import { BALANCE, getActiveBedConfig } from './balance.js';
import { ASSETS } from './assets.js';

function createLicensePlateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 44px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TWN-0303', 128, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class KeiTruckDriver {
  constructor(scene, road) {
    this.scene = scene;
    this.road = road;

    this.root = new THREE.Group();
    this.root.name = 'BlueKeiTruck';
    scene.add(this.root);

    // 車身視覺節點：負責甩尾橫擺角 (yaw)、過彎側傾 (roll) 與加減速俯仰 (pitch)
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    // 貨斗掛載節點（供 load_bed & freight 掛載紙箱）
    this.cargoAnchor = new THREE.Group();
    this.bodyGroup.add(this.cargoAnchor);

    this.wheels = [];
    this.frontWheelPivots = [];
    this.brakeLights = [];
    this.driftAuraMeshes = [];
    this.smokeParticles = [];
    this.sideWallMeshes = [];
    this.tailgateMesh = null;

    this._buildTruckMesh();
    this._buildDriftSmokePool();
    this.applyBedVisualConfig();

    this.cameraModes = [
      { id: 'chase', label: '追尾競速視角' },
      { id: 'cargo', label: '貨斗特寫視角' },
      { id: 'overhead', label: '高空鳥瞰視角' },
    ];
    this.cameraModeIndex = 0;
    this.camCurrentPos = new THREE.Vector3();
    this.camCurrentLook = new THREE.Vector3();
    this.shakePhase = 0;

    this.reset();
  }

  /** 程式化建立 Low-poly 台灣藍色小發財車（真實 PBR 清漆反光烤漆） */
  _buildTruckMesh() {
    const bluePaint = new THREE.MeshPhysicalMaterial({
      color: 0x1565c0,
      roughness: 0.22,
      metalness: 0.34,
      clearcoat: 0.95,
      clearcoatRoughness: 0.10,
      envMapIntensity: 1.45,
    });
    const darkBlueTrim = new THREE.MeshPhysicalMaterial({
      color: 0x0d47a1,
      roughness: 0.26,
      metalness: 0.30,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.3,
    });
    const bedFloorMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.78,
      metalness: 0.25,
    });
    const chassisMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.15,
      metalness: 0.65,
    });
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const turnSignalMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.3,
    });
    this.brakeLightMat = brakeMat;

    // 1. 底盤大樑
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 3.85), chassisMat);
    chassis.position.set(0, 0.42, 0.02);
    chassis.castShadow = true;
    this.bodyGroup.add(chassis);

    // 2. 駕駛室（先放入程式化群組，待 Sculta 精雕 GLB 載入後無縫替換）
    this.proceduralCabGroup = new THREE.Group();
    this.bodyGroup.add(this.proceduralCabGroup);
    this.glbCabMesh = null;

    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.74, 1.52), bluePaint);
    cabLower.position.set(0, 0.90, 1.20);
    cabLower.castShadow = true;
    cabLower.receiveShadow = true;
    this.proceduralCabGroup.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.72, 1.26), bluePaint);
    cabUpper.position.set(0, 1.60, 1.08);
    cabUpper.castShadow = true;
    this.proceduralCabGroup.add(cabUpper);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.62, 0.08), glassMat);
    windshield.position.set(0, 1.56, 1.72);
    windshield.rotation.x = -0.22;
    this.proceduralCabGroup.add(windshield);

    for (const side of [-1, 1]) {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.86), glassMat);
      sideWin.position.set(side * 0.79, 1.58, 1.12);
      this.proceduralCabGroup.add(sideWin);

      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), chassisMat);
      mirrorArm.position.set(side * 0.90, 1.46, 1.62);
      this.proceduralCabGroup.add(mirrorArm);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), chassisMat);
      mirror.position.set(side * 1.02, 1.48, 1.62);
      this.proceduralCabGroup.add(mirror);
    }

    const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.42, 0.06), glassMat);
    rearWin.position.set(0, 1.56, 0.44);
    this.proceduralCabGroup.add(rearWin);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.26, 0.22), chassisMat);
    bumper.position.set(0, 0.54, 1.98);
    this.proceduralCabGroup.add(bumper);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.06), chassisMat);
    grille.position.set(0, 0.88, 1.96);
    this.proceduralCabGroup.add(grille);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.06), headlightMat);
      hl.position.set(side * 0.62, 0.90, 1.96);
      this.proceduralCabGroup.add(hl);

      const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), turnSignalMat);
      blinker.position.set(side * 0.78, 0.76, 1.96);
      this.proceduralCabGroup.add(blinker);
    }

    const plateMat = new THREE.MeshBasicMaterial({ map: createLicensePlateTexture() });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.18), plateMat);
    frontPlate.position.set(0, 0.56, 2.10);
    this.bodyGroup.add(frontPlate);

    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.18), plateMat);
    rearPlate.position.set(0, 0.52, -1.96);
    rearPlate.rotation.y = Math.PI;
    this.bodyGroup.add(rearPlate);

    // 3. 貨斗底板與可拆式三面欄板
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 2.24), bedFloorMat);
    bedFloor.position.set(0, 0.66, -0.79);
    bedFloor.receiveShadow = true;
    bedFloor.castShadow = true;
    this.bodyGroup.add(bedFloor);

    const wallHeight = 0.38;
    const wallY = 0.72 + wallHeight * 0.5;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallHeight, 2.24), bluePaint);
    leftWall.position.set(0.80, wallY, -0.79);
    leftWall.castShadow = true;
    this.bodyGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallHeight, 2.24), bluePaint);
    rightWall.position.set(-0.80, wallY, -0.79);
    rightWall.castShadow = true;
    this.bodyGroup.add(rightWall);
    this.sideWallMeshes.push(leftWall, rightWall);

    const tailGate = new THREE.Mesh(new THREE.BoxGeometry(1.68, wallHeight, 0.08), darkBlueTrim);
    tailGate.position.set(0, wallY, -1.89);
    tailGate.castShadow = true;
    this.bodyGroup.add(tailGate);
    this.tailgateMesh = tailGate;

    // 鳥籠防護架（隨程式化車頭切換）
    const rackMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    for (const side of [-0.74, 0.74]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 0.06), rackMat);
      bar.position.set(side, 1.34, 0.34);
      this.proceduralCabGroup.add(bar);
    }
    const topRack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.06), rackMat);
    topRack.position.set(0, 1.94, 0.34);
    this.proceduralCabGroup.add(topRack);

    // 煞車尾燈
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), brakeMat);
      tl.position.set(side * 0.62, 0.54, -1.94);
      this.bodyGroup.add(tl);
      this.brakeLights.push(tl);
    }

    // 甩尾穩貨保護青藍光條（依貨斗底緣定位，全平板也能清楚看到）
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
    });
    this.driftAuraMat = auraMat;
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.26), auraMat);
      strip.position.set(side * 0.85, 0.74, -0.79);
      this.bodyGroup.add(strip);
      this.driftAuraMeshes.push(strip);
    }
    const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.06), auraMat);
    rearStrip.position.set(0, 0.74, -1.93);
    this.bodyGroup.add(rearStrip);
    this.driftAuraMeshes.push(rearStrip);

    // 4. 四個輪胎
    const tireGeom = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12);
    tireGeom.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
    const hubGeom = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8);
    hubGeom.rotateZ(Math.PI / 2);
    const hubMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });

    const wheelConfigs = [
      { x: 0.82, y: 0.35, z: 1.24, front: true },
      { x: -0.82, y: 0.35, z: 1.24, front: true },
      { x: 0.82, y: 0.35, z: -1.16, front: false },
      { x: -0.82, y: 0.35, z: -1.16, front: false },
    ];

    wheelConfigs.forEach((wc) => {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, wc.y, wc.z);

      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeom, tireMat);
      tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeom, hubMat);
      wheelGroup.add(tire, hub);
      pivot.add(wheelGroup);
      this.bodyGroup.add(pivot);

      this.wheels.push(wheelGroup);
      if (wc.front) {
        this.frontWheelPivots.push(pivot);
      }
    });
  }

  /** 載入 Sculta 精雕小發財車英雄車頭 GLB 後無縫升級為真實清漆反光車漆與發光頭燈 */
  upgradeWithGLB() {
    if (this.glbCabMesh || !ASSETS.has('kei_truck_cab')) return;
    const built = ASSETS.clone('kei_truck_cab', true);
    if (!built) return;
    this.glbCabMesh = built.mesh;

    // 將 GLB 內的車漆、玻璃、鍍鉻與頭燈升級為高反光 MeshPhysicalMaterial 與 HDR 發光頭燈
    this.glbCabMesh.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const matName = (obj.material.name || '').toLowerCase();
      if (matName.includes('veryca_blue')) {
        obj.material = new THREE.MeshPhysicalMaterial({
          color: 0x1565c0,
          metalness: 0.35,
          roughness: 0.20,
          clearcoat: 0.96,
          clearcoatRoughness: 0.08,
          envMapIntensity: 1.5,
        });
      } else if (matName.includes('tinted_glass')) {
        obj.material = new THREE.MeshPhysicalMaterial({
          color: 0x60a5fa,
          metalness: 0.18,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.8,
        });
      } else if (matName.includes('headlight')) {
        obj.material = new THREE.MeshStandardMaterial({
          color: 0xfffbeb,
          emissive: 0xfef08a,
          emissiveIntensity: 2.2,
          roughness: 0.1,
        });
      } else if (matName.includes('chrome')) {
        obj.material.metalness = 0.96;
        obj.material.roughness = 0.10;
        obj.material.envMapIntensity = 1.8;
      }
    });

    this.bodyGroup.add(this.glbCabMesh);
    this.proceduralCabGroup.visible = false;
  }

  /** 即時切換貨斗 3D 外觀（標準低擋板 / 拆除尾門 / 全平板） */
  applyBedVisualConfig() {
    const cfg = getActiveBedConfig();
    this.sideWallMeshes.forEach((m) => {
      m.visible = cfg.hasSideWalls;
    });
    if (this.tailgateMesh) {
      this.tailgateMesh.visible = cfg.hasTailgate;
    }
  }

  /** 建立升級版甩尾胎煙粒子池（48 顆濃白旋轉煙團＋偶發青藍穩貨流光） */
  _buildDriftSmokePool() {
    const geom = new THREE.DodecahedronGeometry(0.32, 0);
    for (let i = 0; i < 48; i++) {
      const isCyan = i % 6 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isCyan ? 0xbae6fd : 0xf1f5f9,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokeParticles.push({
        mesh,
        mat,
        life: 0,
        maxLife: isCyan ? 0.36 : 0.62,
        vel: new THREE.Vector3(),
        spin: (Math.random() - 0.5) * 6,
      });
    }
    this.smokeIndex = 0;
    this.smokeTimer = 0;
  }

  _spawnSmoke(worldPos, driftDir, speedRatio) {
    const p = this.smokeParticles[this.smokeIndex];
    this.smokeIndex = (this.smokeIndex + 1) % this.smokeParticles.length;
    p.life = p.maxLife;
    p.mesh.visible = true;
    p.mesh.position.copy(worldPos);
    p.mesh.scale.setScalar(0.5 + speedRatio * 0.35);
    p.vel.set(
      (Math.random() - 0.5) * 1.8 + driftDir * 1.1,
      1.2 + Math.random() * 1.1,
      (Math.random() - 0.5) * 1.8
    );
  }

  reset() {
    const start = this.road.sampleRoadAt(0.015);
    this.position = start.position.clone();
    this.heading = Math.atan2(start.forward.x, start.forward.z);
    this.roadT = start.t;
    this.roadS = start.s;
    this.lateralOffset = 0;
    this.roadSlopeSin = 0;

    this.speed = 0;
    this.steerAngle = 0;
    this.driftSlipRad = 0;
    this.isDrifting = false;
    this.driftDirection = 0;
    this.driftIntensity = 0;

    this.lateralG = 0;
    this.longitudinalG = 0;
    this.guardrailShock = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.suspensionDrop = 0;
    this.maxSpeedReachedKmh = 0;
    this.hitGuardrailThisFrame = false;

    this.applyBedVisualConfig();
    this._syncTransform(start, 0);

    this.smokeParticles.forEach((p) => {
      p.life = 0;
      p.mesh.visible = false;
    });

    this.snapCamera();
  }

  cycleCameraMode() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % this.cameraModes.length;
    return this.cameraModes[this.cameraModeIndex];
  }

  getCameraMode() {
    return this.cameraModes[this.cameraModeIndex];
  }

  update(dt, input, envMod = {}) {
    const vCfg = BALANCE.vehicle;
    const dCfg = BALANCE.drift;
    const grip = envMod.gripFactor ?? 1.0;
    const maxSpeedMs = vCfg.maxSpeedKmh / 3.6;
    const revMaxMs = vCfg.reverseMaxKmh / 3.6;
    const prevSpeed = this.speed;

    // 1. 轉向輸入平滑（濕滑路面略帶延遲滑感）
    const targetSteer = THREE.MathUtils.clamp(input.steer, -1, 1);
    const steerLerpRate = (Math.abs(targetSteer) > 0.05 ? vCfg.steerResponse : vCfg.steerReturn) * (0.65 + grip * 0.35);
    this.steerAngle = THREE.MathUtils.lerp(
      this.steerAngle,
      targetSteer,
      1 - Math.exp(-steerLerpRate * dt)
    );

    // 2. 甩尾狀態判定（濕滑路面較容易進入打滑）
    const speedKmh = this.speed * 3.6;
    const driftThreshold = dCfg.minSpeedKmh * (grip < 0.85 ? 0.82 : 1.0);
    const canDrift = input.drift && speedKmh >= driftThreshold;
    if (canDrift) {
      if (!this.isDrifting) {
        if (Math.abs(this.steerAngle) > 0.12) {
          this.driftDirection = Math.sign(this.steerAngle);
          this.isDrifting = true;
        } else if (Math.abs(input.steer) > 0.1) {
          this.driftDirection = Math.sign(input.steer);
          this.isDrifting = true;
        }
      } else if (Math.abs(input.steer) > 0.25 && Math.sign(input.steer) !== this.driftDirection) {
        this.driftDirection = THREE.MathUtils.lerp(this.driftDirection, Math.sign(input.steer), dt * 2.2);
      }
    } else {
      this.isDrifting = false;
      this.driftDirection = 0;
    }

    // 3. 油門 / 煞車 / 滑行速度更新
    if (input.throttle > 0) {
      const speedRatio = Math.max(0, this.speed / maxSpeedMs);
      const torqueCurve = 1.0 - 0.42 * speedRatio * speedRatio;
      this.speed += vCfg.accel * torqueCurve * input.throttle * dt;
    } else if (input.brake > 0) {
      if (this.speed > 0.5) {
        this.speed = Math.max(0, this.speed - vCfg.brakeForce * input.brake * dt);
      } else {
        this.speed = Math.max(-revMaxMs, this.speed - vCfg.accel * 0.65 * input.brake * dt);
      }
    } else {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - vCfg.coastDecel * dt);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + vCfg.coastDecel * 1.4 * dt);
      }
    }

    this.speed -= this.speed * Math.abs(this.speed) * vCfg.offThrottleDrag * dt;
    if (this.isDrifting) {
      this.speed *= Math.pow(dCfg.speedRetain, dt * 10);
    }
    this.speed = THREE.MathUtils.clamp(this.speed, -revMaxMs, maxSpeedMs);

    // 4. 航向角與過彎角速度
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 8.5, 0, 1);
    const highSpeedFade =
      1 - vCfg.highSpeedSteerFade * THREE.MathUtils.clamp(Math.abs(this.speed) / maxSpeedMs, 0, 1);
    const driftBoost = this.isDrifting ? dCfg.turnBoost : 1.0;
    const reverseSign = this.speed >= -0.05 ? 1 : -1;

    const yawRate =
      this.steerAngle * vCfg.turnRate * highSpeedFade * driftBoost * speedFactor * reverseSign;
    this.heading -= yawRate * dt;

    // 5. 甩尾視覺橫擺角
    const maxSlipRad = THREE.MathUtils.degToRad(dCfg.maxSlipAngleDeg);
    const targetSlip = this.isDrifting
      ? THREE.MathUtils.clamp(
          (this.driftDirection * 0.65 + this.steerAngle * 0.55) * maxSlipRad,
          -maxSlipRad,
          maxSlipRad
        )
      : 0;
    const slipRate = this.isDrifting ? dCfg.slipBuildRate : dCfg.slipRecoverRate;
    this.driftSlipRad = THREE.MathUtils.lerp(
      this.driftSlipRad,
      targetSlip,
      1 - Math.exp(-slipRate * dt)
    );
    this.driftIntensity = Math.min(1, Math.abs(this.driftSlipRad) / Math.max(0.15, maxSlipRad * 0.55));

    // 6. 世界位移與道路投影（含落山風對車身的輕微側推）
    const windPush = (envMod.windStrength || 0) * (envMod.windDirection || 1) * 1.45 * (this.speed > 5 ? 1 : 0);
    const leftX = Math.cos(this.heading);
    const leftZ = -Math.sin(this.heading);
    this.position.x += (Math.sin(this.heading) * this.speed + leftX * windPush) * dt;
    this.position.z += (Math.cos(this.heading) * this.speed + leftZ * windPush) * dt;

    const proj = this.road.projectToRoad(this.position, this.roadT);
    const truckHalfWidth = 0.92;
    const maxLateral = BALANCE.stage.guardrailOffset - truckHalfWidth - 0.16;

    this.hitGuardrailThisFrame = false;
    this.guardrailShock = 0;

    if (Math.abs(proj.lateralOffset) > maxLateral) {
      const side = Math.sign(proj.lateralOffset);
      const clampedLat = side * maxLateral;
      this.position.copy(proj.position).addScaledVector(proj.right, clampedLat);

      const roadYaw = Math.atan2(proj.forward.x, proj.forward.z);
      let yawDiff = roadYaw - this.heading;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.heading += yawDiff * 0.35;

      if (Math.abs(this.speed) > 4.5) {
        this.hitGuardrailThisFrame = true;
        this.guardrailShock =
          side * Math.min(1.5, Math.abs(this.speed) / 14) * BALANCE.freight.guardrailImpactShock;
      }
      this.speed *= 1 - vCfg.guardrailBounce * Math.min(1, dt * 10);
      this.lateralOffset = clampedLat;
    } else {
      this.position.y = proj.position.y;
      this.lateralOffset = proj.lateralOffset;
    }

    this.roadT = proj.t;
    this.roadS = proj.s;

    // 計算沿車頭方向的路面坡度 sin（上坡 > 0）
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const slopeAlign = fwdX * proj.forward.x + fwdZ * proj.forward.z;
    this.roadSlopeSin = THREE.MathUtils.clamp(proj.forward.y * slopeAlign, -0.45, 0.45);

    // 7. 輸出給貨斗的加速度
    this.lateralG = this.speed * yawRate;
    this.longitudinalG = (this.speed - prevSpeed) / Math.max(dt, 0.001);

    this._syncTransform(proj, dt, input.brake > 0);
    this._updateSmoke(dt);

    const curKmh = Math.abs(this.speed * 3.6);
    if (curKmh > this.maxSpeedReachedKmh) {
      this.maxSpeedReachedKmh = curKmh;
    }
  }

  _syncTransform(roadFrame, dt, isBraking = false) {
    this.root.position.copy(this.position);

    const roadPitch = -Math.asin(this.roadSlopeSin);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = this.heading;
    this.root.rotation.x = roadPitch;
    this.root.rotation.z = 0;

    // 動態車身側傾（roll）：一般過彎明顯向外傾；甩尾時車身略壓低且反傾穩住重心
    const effectiveRollG = this.isDrifting ? this.lateralG * 0.42 : this.lateralG * 1.15;
    const targetRoll = THREE.MathUtils.clamp(
      -effectiveRollG * BALANCE.vehicle.bodyRollFactor * 0.16,
      -0.22,
      0.22
    );
    this.bodyRoll = THREE.MathUtils.lerp(this.bodyRoll, targetRoll, dt ? 1 - Math.exp(-10 * dt) : 1);

    // 動態車身俯仰（pitch）：急加速車頭微抬、急煞車車頭微沉
    const targetPitch = THREE.MathUtils.clamp(
      -this.longitudinalG * (BALANCE.vehicle.bodyPitchFactor ?? 0.0042),
      -0.085,
      0.085
    );
    this.bodyPitch = THREE.MathUtils.lerp(this.bodyPitch, targetPitch, dt ? 1 - Math.exp(-9 * dt) : 1);

    // 甩尾時懸吊微壓低，增強貼地感
    const targetDrop = this.isDrifting ? -0.055 : 0;
    this.suspensionDrop = THREE.MathUtils.lerp(
      this.suspensionDrop,
      targetDrop,
      dt ? 1 - Math.exp(-10 * dt) : 1
    );

    this.bodyGroup.position.y = this.suspensionDrop;
    this.bodyGroup.rotation.order = 'YXZ';
    this.bodyGroup.rotation.y = -this.driftSlipRad;
    this.bodyGroup.rotation.z = this.bodyRoll;
    this.bodyGroup.rotation.x = this.bodyPitch;

    // 輪胎轉動與前輪轉向
    const wheelSpin = dt ? (this.speed * dt) / 0.35 : 0;
    this.wheels.forEach((w) => {
      w.rotation.x += wheelSpin;
    });
    const visualFrontSteer = -this.steerAngle * 0.44 + this.driftSlipRad * 0.62;
    this.frontWheelPivots.forEach((p) => {
      p.rotation.y = THREE.MathUtils.clamp(visualFrontSteer, -0.55, 0.55);
    });

    // 煞車燈與甩尾穩貨光條
    this.brakeLightMat.emissiveIntensity = isBraking ? 2.5 : 0.28;
    this.brakeLightMat.color.setHex(isBraking ? 0xef4444 : 0x991b1b);

    const targetAura = this.isDrifting ? 0.92 : 0.0;
    this.driftAuraMat.opacity = THREE.MathUtils.lerp(
      this.driftAuraMat.opacity,
      targetAura,
      dt ? 1 - Math.exp(-12 * dt) : 1
    );
  }

  _updateSmoke(dt) {
    // 甩尾中或急煞時從左右後輪持續噴出濃厚胎煙
    const speedRatio = THREE.MathUtils.clamp((this.speed * 3.6) / 100, 0, 1.3);
    if (this.isDrifting && this.speed > 6.5) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.028;
        this.bodyGroup.updateMatrixWorld();
        for (const side of [-0.82, 0.82]) {
          const rearWheelPos = new THREE.Vector3(side, 0.14, -1.24).applyMatrix4(
            this.bodyGroup.matrixWorld
          );
          this._spawnSmoke(rearWheelPos, this.driftDirection, speedRatio);
        }
      }
    }

    for (const p of this.smokeParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
      p.mesh.scale.setScalar(0.55 + (1 - ratio) * 1.9);
      p.mat.opacity = ratio * 0.62;
    }
  }

  snapCamera() {
    const { desiredPos, desiredLook } = this._computeCameraTargets();
    this.camCurrentPos.copy(desiredPos);
    this.camCurrentLook.copy(desiredLook);
  }

  _computeCameraTargets() {
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const right = new THREE.Vector3(-Math.cos(this.heading), 0, Math.sin(this.heading));
    const mode = this.cameraModes[this.cameraModeIndex].id;

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (mode === 'chase') {
      const speedExtra = THREE.MathUtils.clamp((this.speed * 3.6) / 110, 0, 1.3) * 1.35;
      desiredPos
        .copy(this.position)
        .addScaledVector(fwd, -(7.6 + speedExtra))
        .addScaledVector(right, -this.driftSlipRad * 1.8)
        .add(new THREE.Vector3(0, 3.65, 0));

      desiredLook
        .copy(this.position)
        .addScaledVector(fwd, 8.5)
        .add(new THREE.Vector3(0, 1.35, 0));
    } else if (mode === 'cargo') {
      desiredPos
        .copy(this.position)
        .addScaledVector(fwd, -4.6)
        .addScaledVector(right, 0.8)
        .add(new THREE.Vector3(0, 2.75, 0));

      desiredLook
        .copy(this.position)
        .addScaledVector(fwd, 3.0)
        .add(new THREE.Vector3(0, 1.45, 0));
    } else {
      desiredPos
        .copy(this.position)
        .addScaledVector(fwd, -11.5)
        .add(new THREE.Vector3(0, 11.8, 0));

      desiredLook
        .copy(this.position)
        .addScaledVector(fwd, 12.0)
        .add(new THREE.Vector3(0, 0.8, 0));
    }

    return { desiredPos, desiredLook };
  }

  /**
   * 平滑更新 Three.js 攝影機，並支援貨物快掉落時的畫面微震動與掉落衝擊震動
   */
  updateCamera(camera, dt, shakeIntensity = 0) {
    const { desiredPos, desiredLook } = this._computeCameraTargets();
    const posAlpha = 1 - Math.exp(-BALANCE.camera.followSmooth * dt);
    const lookAlpha = 1 - Math.exp(-BALANCE.camera.lookSmooth * dt);

    this.camCurrentPos.lerp(desiredPos, posAlpha);
    this.camCurrentLook.lerp(desiredLook, lookAlpha);

    camera.position.copy(this.camCurrentPos);

    if (shakeIntensity > 0.005) {
      this.shakePhase += dt * 52;
      const amp = shakeIntensity * 0.22;
      camera.position.x += Math.sin(this.shakePhase * 1.1) * amp;
      camera.position.y += Math.cos(this.shakePhase * 1.7) * amp * 0.85;
    }

    camera.lookAt(this.camCurrentLook);
  }
}
