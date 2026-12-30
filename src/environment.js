/**
 * environment.js
 * 管理各關卡專屬的 3D 環境特效與事件狀態機：
 * - 雷雨中橫：斜降 3D 雨滴粒子、間歇閃電白光與延遲雷聲排程
 * - 蘇花夜路：隨車頭俯仰擺動的雙束頭燈 SpotLight + 立體光錐
 * - 濃霧武嶺：近距離飄移霧團粒子
 * - 落山風屏鵝：週期性強陣風狀態機（平靜 → 倒數預警 → 陣風吹襲）＋高速斜向風切線粒子
 * - 烈日北宜：偶發對向車道呼嘯而過的 Low-poly 重機（觸發都卜勒排氣管音效）
 */

import * as THREE from 'three';

export class StageEnvironment {
  constructor(scene, hemiLight, sunLight) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.sunLight = sunLight;

    this.group = new THREE.Group();
    this.group.name = 'StageEnvironmentEffects';
    scene.add(this.group);

    this.stage = null;
    this.headlightGroup = null;
    this.rainMesh = null;
    this.windStreaks = [];
    this.fogPuffs = [];
    this.motoGroup = null;

    // 執行期狀態輸出給 main / drive / freight / ui
    this.lightningFlash = 0; // 0..1 畫面瞬間白光
    this.pendingThunderTimers = [];
    this.nextLightningIn = 4.5;

    // 落山風狀態機
    this.windState = 'calm'; // 'calm' | 'warning' | 'gust'
    this.windTimer = 5.5;
    this.windStrength = 0;   // 0..1 實際風力強度
    this.windDirection = 1;  // +1 往左側(+X)吹, -1 往右側(-X)吹

    // 北宜對向重機狀態
    this.motoActive = false;
    this.motoT = 0;
    this.nextMotoIn = 7.0;
    this.motoPassTriggered = false;
  }

  /** 依關卡重建環境光照、霧氣與專屬特效 */
  applyStage(stage, truck) {
    this.stage = stage;
    this.clearEffects(truck);

    // 1. 套用天空、霧氣與太陽光
    this.scene.background = new THREE.Color(stage.skyColor);
    this.scene.fog = new THREE.Fog(stage.fogColor, stage.fogNear, stage.fogFar);
    this.hemiLight.intensity = stage.ambientIntensity;
    this.sunLight.color.setHex(stage.sunColor);
    this.sunLight.intensity = stage.sunIntensity;

    // 重置狀態
    this.lightningFlash = 0;
    this.pendingThunderTimers = [];
    this.nextLightningIn = 3.5 + Math.random() * 3.0;

    this.windState = 'calm';
    this.windTimer = 4.5;
    this.windStrength = 0;
    this.windDirection = 1;

    this.motoActive = false;
    this.nextMotoIn = 6.5;

    // 2. 依關卡功能建立專屬 3D 特效
    if (stage.features.rain) {
      this._buildRainSystem();
    }
    if (stage.features.headlights && truck) {
      this._buildHeadlights(truck);
    }
    if (stage.features.denseFog) {
      this._buildFogPuffs();
    }
    if (stage.features.gustWind) {
      this._buildWindStreaks();
    }
    if (stage.features.oncomingMoto) {
      this._buildOncomingMoto();
    }
  }

  clearEffects(truck) {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
    }
    if (this.headlightGroup && truck) {
      truck.bodyGroup.remove(this.headlightGroup);
      this.headlightGroup = null;
    }
    this.rainMesh = null;
    this.windStreaks = [];
    this.fogPuffs = [];
    this.motoGroup = null;
  }

  /** 中橫：3D 雨滴線條粒子 */
  _buildRainSystem() {
    const count = 420;
    const positions = new Float32Array(count * 6);
    this.rainDrops = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 46;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 56;
      this.rainDrops.push({ x: rx, y: ry, z: rz, speed: 24 + Math.random() * 10 });
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.55,
    });
    this.rainMesh = new THREE.LineSegments(geom, mat);
    this.rainMesh.frustumCulled = false;
    this.group.add(this.rainMesh);
  }

  /** 蘇花夜路：掛在車身前的雙束頭燈 SpotLight + 立體光錐 */
  _buildHeadlights(truck) {
    const grp = new THREE.Group();
    grp.name = 'TruckHeadlights';

    const coneGeom = new THREE.ConeGeometry(3.4, 24, 14, 1, true);
    coneGeom.translate(0, -12, 0);
    coneGeom.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const side of [-0.62, 0.62]) {
      const spot = new THREE.SpotLight(0xfffbeb, 65, 78, Math.PI / 4.2, 0.55, 1.3);
      spot.position.set(side, 0.92, 1.98);
      const target = new THREE.Object3D();
      target.position.set(side * 1.4, -0.8, 28);
      grp.add(target);
      spot.target = target;
      grp.add(spot);

      const cone = new THREE.Mesh(coneGeom, coneMat);
      cone.position.set(side, 0.92, 2.0);
      grp.add(cone);
    }

    // 柔和近車補光，讓貨斗活雞在夜色中依然清楚可見
    const bedLight = new THREE.PointLight(0xfef9c3, 4.5, 9);
    bedLight.position.set(0, 2.6, -0.8);
    grp.add(bedLight);

    truck.bodyGroup.add(grp);
    this.headlightGroup = grp;
  }

  /** 武嶺濃霧：近距離飄移的低多邊形半透明霧團 */
  _buildFogPuffs() {
    const geom = new THREE.DodecahedronGeometry(4.2, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(geom, mat);
      m.scale.set(2.2, 0.8, 1.6);
      this.group.add(m);
      this.fogPuffs.push({
        mesh: m,
        ox: (Math.random() - 0.5) * 40,
        oy: 1.5 + Math.random() * 6,
        oz: 12 + Math.random() * 58,
        drift: 1.5 + Math.random() * 2.5,
      });
    }
  }

  /** 屏鵝落山風：斜向高速風切白線 */
  _buildWindStreaks() {
    const geom = new THREE.BoxGeometry(3.8, 0.06, 0.06);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(geom, mat);
      m.visible = false;
      this.group.add(m);
      this.windStreaks.push({
        mesh: m,
        ox: (Math.random() - 0.5) * 38,
        oy: 0.6 + Math.random() * 9,
        oz: (Math.random() - 0.5) * 45,
        speed: 32 + Math.random() * 22,
      });
    }
  }

  /** 北宜公路：對向呼嘯而過的 Low-poly 紅白重機 */
  _buildOncomingMoto() {
    const grp = new THREE.Group();
    const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 1.75), redMat);
    body.position.y = 0.65;
    grp.add(body);

    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.42), darkMat);
    rider.position.set(0, 1.25, -0.1);
    rider.rotation.x = 0.35;
    grp.add(rider);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), redMat);
    helmet.position.set(0, 1.66, 0.12);
    grp.add(helmet);

    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), visorMat);
    headlight.position.set(0, 0.85, 0.9);
    grp.add(headlight);

    grp.visible = false;
    this.group.add(grp);
    this.motoGroup = grp;
  }

  /**
   * 每幀更新環境特效並回傳音效觸發事件
   */
  update(dt, truck, road, isPlaying) {
    const events = {
      thunder: false,
      motoPass: false,
      gustStart: false,
    };
    if (!this.stage) return events;

    // 1. 中橫雨滴與閃電雷聲
    if (this.stage.features.rain && this.rainMesh) {
      const posArr = this.rainMesh.geometry.attributes.position.array;
      const cx = truck.position.x;
      const cy = truck.position.y;
      const cz = truck.position.z;

      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * dt;
        d.x -= 3.5 * dt;
        if (d.y < -1) {
          d.y = 22 + Math.random() * 4;
          d.x = (Math.random() - 0.5) * 46;
          d.z = (Math.random() - 0.5) * 56;
        }
        const wx = cx + d.x;
        const wy = cy + d.y;
        const wz = cz + d.z;
        const base = i * 6;
        posArr[base] = wx;
        posArr[base + 1] = wy;
        posArr[base + 2] = wz;
        posArr[base + 3] = wx - 0.14;
        posArr[base + 4] = wy - 1.05;
        posArr[base + 5] = wz;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
    }

    if (this.stage.features.lightning) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      this.sunLight.intensity = this.stage.sunIntensity + this.lightningFlash * 3.5;

      if (isPlaying) {
        this.nextLightningIn -= dt;
        if (this.nextLightningIn <= 0) {
          this.lightningFlash = 1.0;
          this.nextLightningIn = 5.5 + Math.random() * 6.5;
          // 延遲 0.35~0.95 秒觸發雷聲（光速快於音速！）
          this.pendingThunderTimers.push(0.35 + Math.random() * 0.6);
        }
      }

      for (let i = this.pendingThunderTimers.length - 1; i >= 0; i--) {
        this.pendingThunderTimers[i] -= dt;
        if (this.pendingThunderTimers[i] <= 0) {
          events.thunder = true;
          this.pendingThunderTimers.splice(i, 1);
        }
      }
    }

    // 2. 武嶺飄移霧團
    if (this.stage.features.denseFog && this.fogPuffs.length > 0) {
      const fwd = new THREE.Vector3(Math.sin(truck.heading), 0, Math.cos(truck.heading));
      const right = new THREE.Vector3(-Math.cos(truck.heading), 0, Math.sin(truck.heading));
      for (const p of this.fogPuffs) {
        p.ox += p.drift * dt;
        if (p.ox > 22) p.ox = -22;
        p.mesh.position
          .copy(truck.position)
          .addScaledVector(fwd, p.oz)
          .addScaledVector(right, p.ox)
          .add(new THREE.Vector3(0, p.oy, 0));
      }
    }

    // 3. 屏鵝落山風週期性強陣風狀態機
    if (this.stage.features.gustWind) {
      if (isPlaying) {
        this.windTimer -= dt;
        if (this.windState === 'calm') {
          this.windStrength = THREE.MathUtils.lerp(this.windStrength, 0.12, dt * 3);
          if (this.windTimer <= 0) {
            this.windState = 'warning';
            this.windTimer = 2.6; // 陣風來襲前 2.6 秒預警倒數！
            this.windDirection = Math.random() > 0.35 ? 1 : -1;
          }
        } else if (this.windState === 'warning') {
          this.windStrength = THREE.MathUtils.lerp(this.windStrength, 0.28, dt * 3);
          if (this.windTimer <= 0) {
            this.windState = 'gust';
            this.windTimer = 3.8; // 強陣風持續 3.8 秒
            events.gustStart = true;
          }
        } else if (this.windState === 'gust') {
          this.windStrength = THREE.MathUtils.lerp(this.windStrength, 1.0, dt * 5);
          if (this.windTimer <= 0) {
            this.windState = 'calm';
            this.windTimer = 5.2 + Math.random() * 2.5;
          }
        }
      } else {
        this.windStrength = 0.15;
      }

      // 更新斜向高速風切粒子
      const showStreaks = this.windStrength > 0.22;
      const right = new THREE.Vector3(-Math.cos(truck.heading), 0, Math.sin(truck.heading));
      const fwd = new THREE.Vector3(Math.sin(truck.heading), 0, Math.cos(truck.heading));
      for (const s of this.windStreaks) {
        s.mesh.visible = showStreaks;
        if (!showStreaks) continue;
        s.ox += this.windDirection * s.speed * (0.4 + this.windStrength) * dt;
        if (Math.abs(s.ox) > 22) {
          s.ox = -this.windDirection * 22;
          s.oy = 0.6 + Math.random() * 9;
          s.oz = (Math.random() - 0.5) * 42;
        }
        s.mesh.position
          .copy(truck.position)
          .addScaledVector(right, -s.ox)
          .addScaledVector(fwd, s.oz)
          .add(new THREE.Vector3(0, s.oy, 0));
        s.mesh.rotation.y = truck.heading;
      }
    }

    // 4. 北宜公路：對向呼嘯而過的重機
    if (this.stage.features.oncomingMoto && this.motoGroup && isPlaying) {
      if (!this.motoActive) {
        this.nextMotoIn -= dt;
        if (this.nextMotoIn <= 0 && truck.roadT < 0.85) {
          this.motoActive = true;
          this.motoPassTriggered = false;
          this.motoT = Math.min(0.95, truck.roadT + 0.11);
          this.motoGroup.visible = true;
        }
      } else {
        // 重機以約 135 km/h 從對向車道迎面呼嘯而來
        const motoSpeedT = (38 / Math.max(1, road.totalLength)) * dt;
        this.motoT -= motoSpeedT;
        const f = road.sampleRoadAt(Math.max(0, this.motoT));
        // 靠對向（左側 -2.6m）車道行駛
        this.motoGroup.position
          .copy(f.position)
          .addScaledVector(f.right, -2.6);
        this.motoGroup.rotation.y = Math.atan2(-f.forward.x, -f.forward.z);

        // 接近玩家時觸發都卜勒排氣管轟鳴音效
        const dist = this.motoGroup.position.distanceTo(truck.position);
        if (!this.motoPassTriggered && dist < 42) {
          this.motoPassTriggered = true;
          events.motoPass = true;
        }

        if (this.motoT < Math.max(0, truck.roadT - 0.04)) {
          this.motoActive = false;
          this.motoGroup.visible = false;
          this.nextMotoIn = 8.0 + Math.random() * 6.0;
        }
      }
    }

    return events;
  }
}
