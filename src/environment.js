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

/** 程式化產生柔和體積光漸層貼圖（車燈端明亮 → 遠端與邊緣平滑羽化消失） */
function createHeadlightBeamTexture(warmFog = false) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (warmFog) {
    // 武嶺暖黃色霧燈體積光（柔和半透明、絕不過曝蓋掉路面細節）
    g.addColorStop(0.0, 'rgba(255, 214, 118, 0.88)');
    g.addColorStop(0.22, 'rgba(255, 206, 102, 0.50)');
    g.addColorStop(0.58, 'rgba(255, 198, 92, 0.16)');
    g.addColorStop(1.0, 'rgba(255, 190, 80, 0.0)');
  } else {
    g.addColorStop(0.0, 'rgba(255, 250, 215, 0.95)');
    g.addColorStop(0.18, 'rgba(255, 244, 190, 0.55)');
    g.addColorStop(0.55, 'rgba(255, 236, 165, 0.16)');
    g.addColorStop(1.0, 'rgba(255, 230, 150, 0.0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生武嶺「極柔邊流動雲霧片」漸層貼圖（四邊完全透明羽化，絕無矩形硬邊） */
function createSoftMistTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // 疊加多團柔和雲霧核心，確保外圍 22% 範圍完全歸零不露矩形邊界
  const puffs = [
    { x: 128, y: 128, r: 96, a: 0.42 },
    { x: 96, y: 122, r: 72, a: 0.30 },
    { x: 162, y: 132, r: 74, a: 0.30 },
    { x: 124, y: 108, r: 64, a: 0.24 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0.0, `rgba(220, 230, 240, ${p.a})`);
    g.addColorStop(0.52, `rgba(212, 224, 236, ${p.a * 0.45})`);
    g.addColorStop(1.0, 'rgba(212, 224, 236, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生黃昏「丁達爾體積光束（Volumetric Sunbeam）」柔和羽化貼圖 */
function createSunbeamShaftTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);

  const gY = ctx.createLinearGradient(0, 0, 0, 256);
  gY.addColorStop(0.0, 'rgba(255, 210, 130, 0.0)');
  gY.addColorStop(0.22, 'rgba(255, 212, 138, 0.72)');
  gY.addColorStop(0.68, 'rgba(255, 198, 118, 0.32)');
  gY.addColorStop(1.0, 'rgba(255, 190, 110, 0.0)');
  ctx.fillStyle = gY;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const gX = ctx.createLinearGradient(0, 0, 128, 0);
  gX.addColorStop(0.0, 'rgba(0,0,0,0)');
  gX.addColorStop(0.32, 'rgba(0,0,0,1)');
  gX.addColorStop(0.68, 'rgba(0,0,0,1)');
  gX.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = gX;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生白色「油桐花瓣」柔邊貼圖 */
function createTungBlossomTexture() {
  const S = 32;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 14);
  g.addColorStop(0.0, 'rgba(255, 252, 240, 1.0)');
  g.addColorStop(0.6, 'rgba(255, 245, 224, 0.88)');
  g.addColorStop(1.0, 'rgba(255, 238, 210, 0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(16, 16, 12, 8, 0.3, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生細長流線型風切線條貼圖（頭尾平滑羽化、低透明度不遮擋視線） */
function createWindStreakTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  g.addColorStop(0.28, 'rgba(248, 252, 255, 0.65)');
  g.addColorStop(0.62, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 4, 128, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式化產生低空滾動細沙粒子柔邊圓點貼圖 */
function createDustParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0.0, 'rgba(242, 228, 190, 0.92)');
  g.addColorStop(0.5, 'rgba(232, 214, 168, 0.45)');
  g.addColorStop(1.0, 'rgba(220, 200, 152, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
    this.windStreakInst = null;
    this.windStreakMat = null;
    this.dustPoints = null;
    this.dustParticles = [];
    this.dustMat = null;
    this.pingeSeaHazeDome = null;
    this.suhuaNightDome = null;
    this.suhuaSodiumLights = [];
    this.zhonghengStormDome = null;
    this.zhonghengMistPlanes = [];
    this.tai3GoldenDome = null;
    this.tai3Sunbeams = [];
    this.tai3BlossomInst = null;
    this.tai3Blossoms = [];
    this.fogPuffs = [];
    this.motoGroup = null;
    this.beiyiHazeDome = null;
    this.beiyiMirageRibbons = [];
    this.beiyiHeatTime = 0;

    // 預配置重複使用暫存向量／物件（避免每幀動態建立新物件造成 GC 掉幀）
    this._tmpRight = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpDummy = new THREE.Object3D();

    // 執行期狀態輸出給 main / drive / freight / ui
    this.lightningFlash = 0; // 0..0.16 嚴格上限，絕不閃成刺眼全白
    this.lightningSeqTime = -1; // >=0 代表正在播放 0.1~0.2s 雙閃雷電波形
    this.distantFlash = 0; // 遠處暴風雲間微弱雷光
    this.nextDistantFlashIn = 2.4;
    this.pendingThunderTimers = [];
    this.nextLightningIn = 4.2;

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

    // 1. 套用天空、霧氣（武嶺採指數型濃霧 FogExp2）與太陽光
    this.scene.background = new THREE.Color(stage.skyColor);
    if (stage.fogExpDensity) {
      this.scene.fog = new THREE.FogExp2(stage.fogColor, stage.fogExpDensity);
    } else {
      this.scene.fog = new THREE.Fog(stage.fogColor, stage.fogNear, stage.fogFar);
    }
    this.hemiLight.color.setHex(stage.hemiSkyColor || 0xdbeafe);
    this.hemiLight.groundColor.setHex(stage.hemiGroundColor || 0x3f6212);
    this.hemiLight.intensity = stage.ambientIntensity;
    this.sunLight.color.setHex(stage.sunColor);
    this.sunLight.intensity = stage.sunIntensity;

    // 重置狀態
    this.lightningFlash = 0;
    this.lightningSeqTime = -1;
    this.distantFlash = 0;
    this.nextDistantFlashIn = 2.0 + Math.random() * 2.0;
    this.pendingThunderTimers = [];
    this.nextLightningIn = 3.2 + Math.random() * 2.8;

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
    // 蘇花夜路、雷雨中橫、濃霧武嶺皆開啟車頭體積光束（強度依能見度區分）
    if ((stage.features.headlights || stage.features.rain || stage.features.denseFog) && truck) {
      this._buildHeadlights(truck, stage);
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
    if (stage.features.heatHaze) {
      this._buildBeiyiHeatMirage();
    }
    if (stage.features.night) {
      this._buildSuhuaNightAtmosphere();
    }
    if (stage.features.goldenHour) {
      this._buildTai3GoldenHour();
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
    this.windStreakInst = null;
    this.windStreakMat = null;
    this.dustPoints = null;
    this.dustParticles = [];
    this.dustMat = null;
    this.pingeSeaHazeDome = null;
    this.suhuaNightDome = null;
    this.suhuaSodiumLights = [];
    this.zhonghengStormDome = null;
    this.zhonghengMistPlanes = [];
    this.tai3GoldenDome = null;
    this.tai3Sunbeams = [];
    this.tai3BlossomInst = null;
    this.tai3Blossoms = [];
    this.fogPuffs = [];
    this.motoGroup = null;
    this.beiyiHazeDome = null;
    this.beiyiMirageRibbons = [];
    this.beiyiHeatTime = 0;
  }

  /**
   * 中橫暴雨：
   * 1. 細長低透明「斜打暴雨雨絲」固定物件池（340 條，不遮擋前方車道視線）
   * 2. 峽谷深處與近地灰藍色「低空水霧」柔邊霧片（10 層固定池）
   * 3. 陰沉厚重暴風雲層天穹（含雲間遠處雷光與雙閃雷電雲層照亮）
   */
  _buildRainSystem() {
    const count = 340;
    const positions = new Float32Array(count * 6);
    this.rainDrops = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 24;
      const rz = -4 + Math.random() * 52;
      this.rainDrops.push({ x: rx, y: ry, z: rz, speed: 30 + Math.random() * 12 });
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xc8d8e8,
      transparent: true,
      opacity: 0.30, // 低透明度細長雨絲，絕不形成白色雜訊遮擋視線
      depthWrite: false,
    });
    this.rainMesh = new THREE.LineSegments(geom, mat);
    this.rainMesh.frustumCulled = false;
    this.group.add(this.rainMesh);

    // 2. 峽谷深處與近地潮濕灰藍低空水霧（固定 10 層極柔邊霧片）
    const mistTex = createSoftMistTexture();
    const mistGeom = new THREE.PlaneGeometry(26, 8.5);
    this.zhonghengMistPlanes = [];
    for (let i = 0; i < 10; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: 0x52687e,
        transparent: true,
        opacity: 0.10 + (i % 3) * 0.025,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(mistGeom, mMat);
      m.renderOrder = 3;
      this.group.add(m);
      this.zhonghengMistPlanes.push({
        mesh: m,
        ox: (Math.random() - 0.5) * 42 + 6,
        oy: 0.6 + Math.random() * 3.8,
        oz: 22 + (i / 10) * 48,
        drift: 1.0 + Math.random() * 1.4,
      });
    }

    // 3. 陰沉厚重暴風雲層天穹（雷電亮起時冷藍白雲間輝光短暫照亮雲腹）
    const domeGeom = new THREE.SphereGeometry(540, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uCloudFlash: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uCloudFlash;
        uniform float uTime;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(vec3(0.14, 0.20, 0.27), vec3(0.08, 0.11, 0.16), smoothstep(0.0, 0.55, h));
          // 厚重暴風積雨雲層次
          vec2 uv = d.xz / (h + 0.18);
          float c1 = sin(uv.x * 1.4 + uTime * 0.04) * cos(uv.y * 1.2 - uTime * 0.03);
          float c2 = sin(uv.x * 3.1 - uv.y * 2.2) * 0.5;
          float clouds = smoothstep(-0.35, 0.65, c1 * 0.65 + c2 * 0.35);
          col = mix(col, vec3(0.20, 0.27, 0.35), clouds * 0.45 * smoothstep(0.04, 0.35, h));
          // 遠處雲間雷光與雙閃雷電照亮雲層（嚴格限幅不刺眼全白）
          float flashMask = smoothstep(0.05, 0.45, h) * (0.45 + 0.55 * clouds);
          col += vec3(0.42, 0.56, 0.78) * uCloudFlash * flashMask;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.zhonghengStormDome = new THREE.Mesh(domeGeom, domeMat);
    this.zhonghengStormDome.frustumCulled = false;
    this.group.add(this.zhonghengStormDome);
  }

  /**
   * 掛在車身前的雙束真實體積光頭燈（SpotLight + 內外雙層柔和羽化漸層體積光錐）：
   * 在蘇花夜路呈現銳利長光柱，在雷雨中橫與濃霧武嶺呈現穿透雨霧的柔和車燈光束。
   */
  _buildHeadlights(truck, stage) {
    const grp = new THREE.Group();
    grp.name = 'TruckHeadlights';
    const isNight = Boolean(stage.features.night);
    const isDenseFog = Boolean(stage.features.denseFog);
    const beamTex = createHeadlightBeamTexture(isDenseFog);

    // 外層寬散射體積光束（蘇花夜路 30–50m 清晰照明；中橫暴雨雨霧中清楚呈現光束形狀）
    const isRain = Boolean(stage.features.rain);
    const outerConeGeom = new THREE.ConeGeometry(
      isNight ? 4.2 : isRain ? 3.2 : isDenseFog ? 2.65 : 2.9,
      isNight ? 36 : isRain ? 25 : isDenseFog ? 21 : 19,
      18,
      1,
      true
    );
    outerConeGeom.translate(0, isNight ? -18 : isRain ? -12.5 : isDenseFog ? -10.5 : -9.5, 0);
    outerConeGeom.rotateX(-Math.PI / 2);
    const outerBeamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: isDenseFog ? 0xffcf6e : isNight ? 0xfff0cc : 0xfff6d6,
      transparent: true,
      opacity: isNight ? 0.18 : isRain ? 0.18 : isDenseFog ? 0.16 : 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 內層核心體積光束
    const innerConeGeom = new THREE.ConeGeometry(
      isNight ? 1.85 : isRain ? 1.45 : isDenseFog ? 1.15 : 1.25,
      isNight ? 26 : isRain ? 18 : isDenseFog ? 15.5 : 14,
      14,
      1,
      true
    );
    innerConeGeom.translate(0, isNight ? -13 : isRain ? -9 : isDenseFog ? -7.75 : -7, 0);
    innerConeGeom.rotateX(-Math.PI / 2);
    const innerBeamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: isDenseFog ? 0xffe49e : isNight ? 0xfff8e6 : 0xffffff,
      transparent: true,
      opacity: isNight ? 0.24 : isRain ? 0.23 : isDenseFog ? 0.21 : 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const side of [-0.60, 0.60]) {
      if (isNight || isRain || isDenseFog) {
        const spot = new THREE.SpotLight(
          isDenseFog ? 0xffd275 : isNight ? 0xfff2d6 : 0xfff4d6,
          isNight ? 78 : isRain ? 54 : isDenseFog ? 44 : 36,
          isNight ? 94 : isRain ? 64 : isDenseFog ? 48 : 52,
          isNight ? Math.PI / 4.8 : Math.PI / 4.2,
          isDenseFog ? 0.72 : isNight ? 0.58 : 0.56,
          isNight ? 1.12 : 1.20
        );
        spot.position.set(side, isDenseFog ? 0.76 : 0.92, 1.98);
        // 蘇花夜路於主頭燈開啟即時動態陰影，在護欄、明隧道立柱與岩壁投射移動銳利長影！
        if (isNight && side > 0) {
          spot.castShadow = true;
          spot.shadow.mapSize.set(1024, 1024);
          spot.shadow.camera.near = 2.0;
          spot.shadow.camera.far = 68;
          spot.shadow.bias = -0.0005;
          spot.shadow.radius = 1.4;
        }
        const target = new THREE.Object3D();
        target.position.set(side * 1.15, isDenseFog ? -0.95 : isNight ? -0.65 : -0.75, isNight ? 36 : isDenseFog ? 22 : 28);
        grp.add(target);
        spot.target = target;
        grp.add(spot);
      }

      const outerCone = new THREE.Mesh(outerConeGeom, outerBeamMat);
      outerCone.position.set(side, isDenseFog ? 0.76 : 0.92, 2.02);
      outerCone.rotation.x = isDenseFog ? 0.065 : 0.04;
      grp.add(outerCone);

      const innerCone = new THREE.Mesh(innerConeGeom, innerBeamMat);
      innerCone.position.set(side, isDenseFog ? 0.76 : 0.92, 2.02);
      innerCone.rotation.x = isDenseFog ? 0.065 : 0.04;
      grp.add(innerCone);
    }

    if (isNight) {
      // 柔和近車補光，讓貨斗活雞與烤漆反光在夜色中依然清楚
      const bedLight = new THREE.PointLight(0xfef9c3, 4.5, 9);
      bedLight.position.set(0, 2.6, -0.8);
      grp.add(bedLight);
    }

    truck.bodyGroup.add(grp);
    this.headlightGroup = grp;
  }

  /** 武嶺雙層濃霧：柔邊低透明「流動雲霧片（Drifting Mist Planes）」，完全無矩形硬邊、絕不遮蔽車前 15–25m 安全視距 */
  _buildFogPuffs() {
    const mistTex = createSoftMistTexture();
    const geom = new THREE.PlaneGeometry(24, 9.5);
    const count = 14;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: 0xdce6f0,
        transparent: true,
        opacity: 0.11 + (i % 3) * 0.03,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geom, mat);
      m.renderOrder = 3;
      this.group.add(m);
      this.fogPuffs.push({
        mesh: m,
        ox: (Math.random() - 0.5) * 44,
        oy: 1.2 + Math.random() * 5.0,
        // 嚴格配置於前方 24m ~ 68m 鞍部與山谷上方，保留車前 15–25m 清晰安全視距！
        oz: 24 + (i / count) * 44 + Math.random() * 4,
        drift: 1.3 + Math.random() * 2.1,
      });
    }
  }

  /**
   * 屏鵝落山風（固定上限物件池 + InstancedMesh，每幀零動態建立物件）：
   * 1. 低透明細長流線型白色風切線條（36 條 InstancedMesh，由山側橫切車道吹向海側）
   * 2. 貼地滾動的低空細沙粒子（160 顆 Points 物件池，貼近柏油路面低空掠過）
   * 3. 遠方海天交界海鹽薄霧天穹（Sea Spray Haze）
   */
  _buildWindStreaks() {
    const streakCount = 36;
    const streakGeom = new THREE.PlaneGeometry(5.2, 0.055);
    this.windStreakMat = new THREE.MeshBasicMaterial({
      map: createWindStreakTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.windStreakInst = new THREE.InstancedMesh(streakGeom, this.windStreakMat, streakCount);
    this.windStreakInst.frustumCulled = false;
    this.group.add(this.windStreakInst);

    this.windStreaks = [];
    for (let i = 0; i < streakCount; i++) {
      this.windStreaks.push({
        ox: (Math.random() - 0.5) * 34,
        oy: 0.45 + Math.random() * 5.2,
        oz: -4 + Math.random() * 44,
        speed: 26 + Math.random() * 18,
        scaleX: 0.75 + Math.random() * 0.75,
      });
    }

    const dustCount = 160;
    const dustPos = new Float32Array(dustCount * 3);
    this.dustParticles = [];
    for (let i = 0; i < dustCount; i++) {
      this.dustParticles.push({
        ox: (Math.random() - 0.5) * 28,
        oy: 0.08 + Math.random() * 0.72,
        oz: -2 + Math.random() * 38,
        speed: 14 + Math.random() * 14,
        bouncePhase: Math.random() * Math.PI * 2,
      });
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: createDustParticleTexture(),
      color: 0xe8dab2,
      size: 0.42,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeom, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);

    const domeGeom = new THREE.SphereGeometry(540, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x38a3e0) },
        uMidColor: { value: new THREE.Color(0x8fd2f2) },
        uSeaHazeColor: { value: new THREE.Color(0xd6edf7) },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uMidColor;
        uniform vec3 uSeaHazeColor;
        varying vec3 vLocalDir;
        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uSeaHazeColor, uMidColor, smoothstep(0.0, 0.22, h));
          col = mix(col, uZenithColor, smoothstep(0.16, 0.68, h));

          // 南台灣晴空受強風拉長的輕薄白雲層（交由 ACESFilmicToneMapping 保留雲層立體細節）
          if (h > 0.05) {
            vec2 skyUv = dir.xz / (h + 0.16);
            float c1 = sin(skyUv.x * 1.35 + cos(skyUv.y * 0.95)) * cos(skyUv.y * 1.25 - sin(skyUv.x * 0.75));
            float c2 = sin(skyUv.x * 2.9 - skyUv.y * 1.6) * cos(skyUv.y * 2.4 + skyUv.x * 1.4);
            float cloud = smoothstep(0.24, 0.78, c1 * 0.65 + c2 * 0.35);
            float cloudFade = smoothstep(0.06, 0.22, h) * smoothstep(0.85, 0.38, h);
            vec3 cloudCol = mix(vec3(0.84, 0.91, 0.96), vec3(0.99, 0.97, 0.92), smoothstep(0.30, 0.75, c1 * 0.5 + 0.5));
            col = mix(col, cloudCol, cloud * cloudFade * 0.58);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.pingeSeaHazeDome = new THREE.Mesh(domeGeom, domeMat);
    this.pingeSeaHazeDome.frustumCulled = false;
    this.group.add(this.pingeSeaHazeDome);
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
   * 第 3 關蘇花夜路：極深藏青夜空天穹（冷藍月光勾勒峭壁頂部剪影）＋ 明隧道 3 盞動態橘黃低壓鈉燈物件池
   */
  _buildSuhuaNightAtmosphere() {
    const domeGeom = new THREE.SphereGeometry(540, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x040916) },
        uHorizon: { value: new THREE.Color(0x0e203a) },
        uMoonDir: { value: new THREE.Vector3(0.65, 0.42, -0.58).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uMoonDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.48, h));
          float moonGlow = pow(max(dot(d, uMoonDir), 0.0), 14.0);
          col += vec3(0.14, 0.24, 0.38) * moonGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.suhuaNightDome = new THREE.Mesh(domeGeom, domeMat);
    this.suhuaNightDome.frustumCulled = false;
    this.group.add(this.suhuaNightDome);

    this.suhuaSodiumLights = [];
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xff8c1a, 0, 28, 1.5);
      pl.visible = false;
      this.group.add(pl);
      this.suhuaSodiumLights.push(pl);
    }
  }

  /**
   * 第 1 關台三線：黃昏黃金時刻大氣氛圍
   * 1. 暖琥珀金 → 蜜桃粉 → 高空深藍紫漸層天穹（含山稜線低角度夕陽柔光）
   * 2. 穿過油桐樹縫的柔和暖金丁達爾體積光束（Volumetric Sunbeams）
   * 3. 固定上限 48 片輕柔旋落白色油桐花瓣（InstancedMesh 物件池，零每幀建立）
   */
  _buildTai3GoldenHour() {
    const domeGeom = new THREE.SphereGeometry(540, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uHorizonGold: { value: new THREE.Color(0xf2b576) },
        uMidPeach: { value: new THREE.Color(0xd599a8) },
        uZenithViolet: { value: new THREE.Color(0x3a4d84) },
        uSunDir: { value: new THREE.Vector3(-105, 38, -62).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizonGold;
        uniform vec3 uMidPeach;
        uniform vec3 uZenithViolet;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizonGold, uMidPeach, smoothstep(0.0, 0.22, h));
          col = mix(col, uZenithViolet, smoothstep(0.16, 0.65, h));
          float sunAmt = max(dot(d, uSunDir), 0.0);
          col += vec3(0.45, 0.26, 0.08) * pow(sunAmt, 5.0);
          col += vec3(0.55, 0.40, 0.16) * pow(sunAmt, 42.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.tai3GoldenDome = new THREE.Mesh(domeGeom, domeMat);
    this.tai3GoldenDome.frustumCulled = false;
    this.group.add(this.tai3GoldenDome);

    const beamTex = createSunbeamShaftTexture();
    const beamGeom = new THREE.PlaneGeometry(13, 32);
    this.tai3Sunbeams = [];
    for (let i = 0; i < 6; i++) {
      const bMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xffd28a,
        transparent: true,
        opacity: 0.085 + (i % 2) * 0.025,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(beamGeom, bMat);
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.tai3Sunbeams.push({
        mesh,
        ox: -7.5 + (i % 3) * 4.5,
        oy: 7.5 + (i % 2) * 2.5,
        oz: 24 + i * 16,
      });
    }

    const blossomCount = 48;
    const petalGeom = new THREE.PlaneGeometry(0.16, 0.16);
    const petalMat = new THREE.MeshBasicMaterial({
      map: createTungBlossomTexture(),
      color: 0xfff8e6,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.tai3BlossomInst = new THREE.InstancedMesh(petalGeom, petalMat, blossomCount);
    this.tai3BlossomInst.frustumCulled = false;
    this.group.add(this.tai3BlossomInst);

    this.tai3Blossoms = [];
    for (let i = 0; i < blossomCount; i++) {
      this.tai3Blossoms.push({
        ox: (Math.random() - 0.5) * 24,
        oy: 0.6 + Math.random() * 8.5,
        oz: 2 + Math.random() * 34,
        fallSpeed: 0.55 + Math.random() * 0.55,
        swayPhase: Math.random() * Math.PI * 2,
        rotSpeed: 1.1 + Math.random() * 1.4,
      });
    }
  }

  /**
   * 第 6 關：北宜正午高溫大氣層與遠方路面熱浪反光眩光（Inferior Mirage + Atmospheric Haze）
   * 1. 漸層天穹：高空清爽盛夏藍 → 地平線淡藍白色高溫薄霧（避免天空死白過曝）
   * 2. 遠方貼地路面反光眩光帶：緊貼前方 44m~104m 柏油路面上方，隨距離漸顯且微幅波動
   */
  _buildBeiyiHeatMirage() {
    // 1. 淡藍白空氣透視天穹（不參與霧氣裁切，提供柔和天際過渡）
    const domeGeom = new THREE.SphereGeometry(520, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x69a5dc) },
        uMidColor: { value: new THREE.Color(0xa6cee9) },
        uHorizonColor: { value: new THREE.Color(0xd5e7f2) },
        uSunDir: { value: new THREE.Vector3(-34, 116, -24).normalize() },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vLocalDir;
        void main() {
          float h = clamp(vLocalDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenithColor, smoothstep(0.18, 0.72, h));
          // 太陽方向帶點通透暖金黃光輝，其餘天際維持清爽青藍薄霧
          float sunAmt = max(dot(normalize(vLocalDir), uSunDir), 0.0);
          col += vec3(0.14, 0.10, 0.03) * pow(sunAmt, 3.0);
          col += vec3(0.16, 0.13, 0.05) * pow(sunAmt, 16.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.beiyiHazeDome = new THREE.Mesh(domeGeom, domeMat);
    this.beiyiHazeDome.frustumCulled = false;
    this.group.add(this.beiyiHazeDome);

    // 2. 貼近遠方柏油路面上方的「熱浪反光眩光帶」（Road Mirage Glare）
    const ribbonGeom = new THREE.PlaneGeometry(7.8, 13.5, 1, 1);
    ribbonGeom.rotateX(-Math.PI / 2);

    const distances = [44, 62, 82, 104];
    this.beiyiMirageRibbons = distances.map((distAhead, idx) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: idx * 1.7 },
          uOpacity: { value: 0.16 + idx * 0.035 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uPhase;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float edgeX = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
            float edgeY = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.70, vUv.y);
            float w1 = sin(vUv.x * 16.0 + uTime * 3.2 + uPhase + sin(vUv.y * 9.0 - uTime * 2.1)) * 0.5 + 0.5;
            float w2 = cos(vUv.y * 22.0 - uTime * 4.4 + uPhase) * 0.5 + 0.5;
            float shimmer = 0.55 + 0.45 * (w1 * 0.65 + w2 * 0.35);
            vec3 glareCol = mix(vec3(0.76, 0.87, 0.96), vec3(0.96, 0.93, 0.85), w1 * 0.45);
            float alpha = edgeX * edgeY * shimmer * uOpacity;
            gl_FragColor = vec4(glareCol, alpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(ribbonGeom, mat);
      mesh.renderOrder = 2;
      this.group.add(mesh);
      return { mesh, mat, distAhead };
    });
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

    // 1. 中橫斜打暴雨雨絲物件池、峽谷低空水霧與「雙閃雷電」狀態機
    if (this.stage.features.rain && this.rainMesh) {
      const posArr = this.rainMesh.geometry.attributes.position.array;
      const cx = truck.position.x;
      const cy = truck.position.y;
      const cz = truck.position.z;

      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * dt;
        d.x -= 6.8 * dt; // 略微傾斜的高速暴雨雨絲
        if (d.y < -1) {
          d.y = 22 + Math.random() * 4;
          d.x = (Math.random() - 0.5) * 44;
          d.z = -4 + Math.random() * 52;
        }
        const wx = cx + d.x;
        const wy = cy + d.y;
        const wz = cz + d.z;
        const base = i * 6;
        posArr[base] = wx;
        posArr[base + 1] = wy;
        posArr[base + 2] = wz;
        posArr[base + 3] = wx - 0.34;
        posArr[base + 4] = wy - 1.48;
        posArr[base + 5] = wz;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;

      // 更新峽谷灰藍低空水霧（零每幀物件建立）
      if (this.zhonghengMistPlanes.length > 0) {
        this._tmpFwd.set(Math.sin(truck.heading), 0, Math.cos(truck.heading));
        this._tmpRight.set(-Math.cos(truck.heading), 0, Math.sin(truck.heading));
        for (const p of this.zhonghengMistPlanes) {
          p.ox += p.drift * dt;
          if (p.ox > 28) p.ox = -22;
          p.mesh.position
            .copy(truck.position)
            .addScaledVector(this._tmpFwd, p.oz)
            .addScaledVector(this._tmpRight, p.ox);
          p.mesh.position.y += p.oy;
          p.mesh.rotation.y = truck.heading;
        }
      }
      if (this.zhonghengStormDome) {
        this.zhonghengStormDome.position.copy(truck.position);
        this.zhonghengStormDome.material.uniforms.uTime.value += dt;
      }
    }

    if (this.stage.features.lightning) {
      // 遠處雲間週期性微弱雷光
      this.distantFlash = Math.max(0, this.distantFlash - dt * 2.8);
      this.nextDistantFlashIn -= dt;
      if (this.nextDistantFlashIn <= 0) {
        this.distantFlash = 0.28 + Math.random() * 0.16;
        this.nextDistantFlashIn = 2.6 + Math.random() * 3.2;
      }

      // 雙閃雷電波形（約 0.1~0.2 秒快速明暗兩段閃爍，隨即回落黑暗）
      let strikeFlash = 0;
      if (this.lightningSeqTime >= 0) {
        this.lightningSeqTime += dt;
        const lt = this.lightningSeqTime;
        if (lt < 0.08) {
          strikeFlash = (lt / 0.08) * 0.78;
        } else if (lt < 0.14) {
          strikeFlash = 0.78 - ((lt - 0.08) / 0.06) * 0.62;
        } else if (lt < 0.21) {
          strikeFlash = 0.16 + ((lt - 0.14) / 0.07) * 0.84;
        } else if (lt < 0.40) {
          strikeFlash = 1.0 - (lt - 0.21) / 0.19;
        } else {
          this.lightningSeqTime = -1;
          strikeFlash = 0;
        }
      }

      // 嚴格設上限（Clamped）：僅短暫以冷藍白平行光照亮峽谷剪影，絕不刺眼全白！
      const clampedLight = Math.min(1.0, Math.max(strikeFlash, this.distantFlash * 0.5));
      this.sunLight.intensity = Math.min(2.25, this.stage.sunIntensity + clampedLight * 1.60);
      this.sunLight.color.setHex(clampedLight > 0.25 ? 0xbcd8ff : this.stage.sunColor);
      // 傳給 CSS 閃白遮罩的上限嚴格壓在 <= 0.16，防止視覺疲勞
      this.lightningFlash = Math.min(0.16, strikeFlash * 0.16);

      if (this.zhonghengStormDome) {
        this.zhonghengStormDome.material.uniforms.uCloudFlash.value = Math.min(0.85, Math.max(strikeFlash * 0.85, this.distantFlash));
      }

      if (isPlaying) {
        this.nextLightningIn -= dt;
        if (this.nextLightningIn <= 0 && this.lightningSeqTime < 0) {
          this.lightningSeqTime = 0;
          this.nextLightningIn = 5.2 + Math.random() * 5.8;
          this.pendingThunderTimers.push(0.35 + Math.random() * 0.55);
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

    // 2. 武嶺流動雲霧片（緩慢橫向翻越鞍部，始終面向視角且零每幀物件分配）
    if (this.stage.features.denseFog && this.fogPuffs.length > 0) {
      this._tmpFwd.set(Math.sin(truck.heading), 0, Math.cos(truck.heading));
      this._tmpRight.set(-Math.cos(truck.heading), 0, Math.sin(truck.heading));
      for (const p of this.fogPuffs) {
        p.ox += p.drift * dt;
        if (p.ox > 26) p.ox = -26;
        p.mesh.position
          .copy(truck.position)
          .addScaledVector(this._tmpFwd, p.oz)
          .addScaledVector(this._tmpRight, p.ox);
        p.mesh.position.y += p.oy;
        p.mesh.rotation.y = truck.heading;
      }
    }

    // 3. 屏鵝落山風週期性強陣風狀態機（統一由靠山側吹往靠海側）
    if (this.stage.features.gustWind) {
      this.windDirection = 1;
      if (isPlaying) {
        this.windTimer -= dt;
        if (this.windState === 'calm') {
          this.windStrength = THREE.MathUtils.lerp(this.windStrength, 0.18, dt * 3);
          if (this.windTimer <= 0) {
            this.windState = 'warning';
            this.windTimer = 2.6;
          }
        } else if (this.windState === 'warning') {
          this.windStrength = THREE.MathUtils.lerp(this.windStrength, 0.34, dt * 3);
          if (this.windTimer <= 0) {
            this.windState = 'gust';
            this.windTimer = 3.8;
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
        this.windStrength = 0.22;
      }

      if (this.pingeSeaHazeDome) {
        this.pingeSeaHazeDome.position.copy(truck.position);
      }

      const roadFrame = road ? road.sampleRoadAt(truck.roadT) : null;
      if (roadFrame) {
        this._tmpRight.copy(roadFrame.right);
        this._tmpFwd.copy(roadFrame.forward);
      } else {
        this._tmpRight.set(-Math.cos(truck.heading), 0, Math.sin(truck.heading));
        this._tmpFwd.set(Math.sin(truck.heading), 0, Math.cos(truck.heading));
      }
      const roadYaw = Math.atan2(this._tmpFwd.x, this._tmpFwd.z);

      // A. 更新低透明細長流線型風切線條（InstancedMesh）
      if (this.windStreakInst && this.windStreakMat) {
        this.windStreakMat.opacity = 0.13 + this.windStrength * 0.21;
        const speedMult = 0.55 + this.windStrength * 1.15;
        const dummy = this._tmpDummy;
        for (let i = 0; i < this.windStreaks.length; i++) {
          const s = this.windStreaks[i];
          s.ox += s.speed * speedMult * dt;
          if (s.ox > 17) {
            s.ox = -17;
            s.oy = 0.45 + Math.random() * 5.2;
            s.oz = -4 + Math.random() * 44;
          }
          dummy.position
            .copy(truck.position)
            .addScaledVector(this._tmpRight, s.ox)
            .addScaledVector(this._tmpFwd, s.oz);
          dummy.position.y += s.oy;
          dummy.rotation.set(0, roadYaw, -0.05);
          dummy.scale.set(s.scaleX * (0.85 + this.windStrength * 0.55), 1, 1);
          dummy.updateMatrix();
          this.windStreakInst.setMatrixAt(i, dummy.matrix);
        }
        this.windStreakInst.instanceMatrix.needsUpdate = true;
      }

      // B. 更新貼地滾動低空細沙粒子（固定 160 顆 Points 物件池）
      if (this.dustPoints && this.dustMat) {
        this.dustMat.opacity = 0.24 + this.windStrength * 0.26;
        const posArr = this.dustPoints.geometry.attributes.position.array;
        const speedMult = 0.55 + this.windStrength * 1.25;
        const tNow = performance.now() * 0.005;
        for (let i = 0; i < this.dustParticles.length; i++) {
          const p = this.dustParticles[i];
          p.ox += p.speed * speedMult * dt;
          if (p.ox > 14) {
            p.ox = -14;
            p.oy = 0.08 + Math.random() * 0.68;
            p.oz = -2 + Math.random() * 38;
          }
          const hop = Math.abs(Math.sin(tNow + p.bouncePhase)) * (0.12 + this.windStrength * 0.22);
          const wx = truck.position.x + this._tmpRight.x * p.ox + this._tmpFwd.x * p.oz;
          const wy = truck.position.y + p.oy + hop;
          const wz = truck.position.z + this._tmpRight.z * p.ox + this._tmpFwd.z * p.oz;
          const base = i * 3;
          posArr[base] = wx;
          posArr[base + 1] = wy;
          posArr[base + 2] = wz;
        }
        this.dustPoints.geometry.attributes.position.needsUpdate = true;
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

    // 5. 北宜公路：更新淡藍白高溫天穹與貼近遠方路面的熱浪反光眩光帶
    if (this.stage.features.heatHaze) {
      this.beiyiHeatTime += dt;
      if (this.beiyiHazeDome) {
        this.beiyiHazeDome.position.copy(truck.position);
      }
      if (this.beiyiMirageRibbons.length > 0 && road) {
        const totalLen = Math.max(1, road.totalLength);
        const basisMat = new THREE.Matrix4();
        for (const r of this.beiyiMirageRibbons) {
          const targetS = truck.roadS + r.distAhead;
          if (targetS >= road.finishDistance) {
            r.mesh.visible = false;
            continue;
          }
          r.mesh.visible = true;
          const f = road.sampleRoadAt(targetS / totalLen);
          r.mesh.position.copy(f.position).addScaledVector(f.up, 0.14);
          basisMat.makeBasis(f.right, f.up, f.forward);
          r.mesh.quaternion.setFromRotationMatrix(basisMat);
          r.mat.uniforms.uTime.value = this.beiyiHeatTime;
        }
      }
    }

    // 6. 蘇花夜路：更新藏青夜空天穹與明隧道最近 3 盞橘黃低壓鈉燈（強烈進出明暗節奏）
    if (this.stage.features.night) {
      if (this.suhuaNightDome) {
        this.suhuaNightDome.position.copy(truck.position);
      }
      if (this.suhuaSodiumLights.length > 0 && road && road.suhuaSodiumLightPositions && road.suhuaSodiumLightPositions.length > 0) {
        const lamps = road.suhuaSodiumLightPositions;
        const bestIdx = [-1, -1, -1];
        const bestDistSq = [Infinity, Infinity, Infinity];
        const tx = truck.position.x;
        const tz = truck.position.z;
        for (let i = 0; i < lamps.length; i++) {
          const lp = lamps[i];
          const dx = lp.x - tx;
          const dz = lp.z - tz;
          const dSq = dx * dx + dz * dz;
          if (dSq > 3600) continue;
          if (dSq < bestDistSq[0]) {
            bestDistSq[2] = bestDistSq[1]; bestIdx[2] = bestIdx[1];
            bestDistSq[1] = bestDistSq[0]; bestIdx[1] = bestIdx[0];
            bestDistSq[0] = dSq; bestIdx[0] = i;
          } else if (dSq < bestDistSq[1]) {
            bestDistSq[2] = bestDistSq[1]; bestIdx[2] = bestIdx[1];
            bestDistSq[1] = dSq; bestIdx[1] = i;
          } else if (dSq < bestDistSq[2]) {
            bestDistSq[2] = dSq; bestIdx[2] = i;
          }
        }
        for (let k = 0; k < this.suhuaSodiumLights.length; k++) {
          const pl = this.suhuaSodiumLights[k];
          if (bestIdx[k] >= 0) {
            pl.position.copy(lamps[bestIdx[k]]);
            pl.intensity = 34;
            pl.visible = true;
          } else {
            pl.intensity = 0;
            pl.visible = false;
          }
        }
      }
    }

    // 7. 台三線黃昏黃金時刻：更新漸層天穹、柔和丁達爾體積光與 48 片旋落油桐花瓣物件池
    if (this.stage.features.goldenHour) {
      if (this.tai3GoldenDome) {
        this.tai3GoldenDome.position.copy(truck.position);
      }
      this._tmpFwd.set(Math.sin(truck.heading), 0, Math.cos(truck.heading));
      this._tmpRight.set(-Math.cos(truck.heading), 0, Math.sin(truck.heading));

      for (const b of this.tai3Sunbeams) {
        b.mesh.position
          .copy(truck.position)
          .addScaledVector(this._tmpFwd, b.oz)
          .addScaledVector(this._tmpRight, b.ox);
        b.mesh.position.y += b.oy;
        b.mesh.rotation.set(0.08, truck.heading, -0.58);
      }

      if (this.tai3BlossomInst && this.tai3Blossoms.length > 0) {
        const dummy = this._tmpDummy;
        const tNow = performance.now() * 0.001;
        for (let i = 0; i < this.tai3Blossoms.length; i++) {
          const p = this.tai3Blossoms[i];
          p.oy -= p.fallSpeed * dt;
          p.ox += Math.sin(tNow * 1.3 + p.swayPhase) * 0.85 * dt;
          if (p.oy < 0.25) {
            p.oy = 7.5 + Math.random() * 2.5;
            p.ox = (Math.random() - 0.5) * 24;
            p.oz = 2 + Math.random() * 34;
          }
          dummy.position
            .copy(truck.position)
            .addScaledVector(this._tmpFwd, p.oz)
            .addScaledVector(this._tmpRight, p.ox);
          dummy.position.y += p.oy;
          dummy.rotation.set(
            tNow * p.rotSpeed + p.swayPhase,
            tNow * p.rotSpeed * 0.8,
            Math.sin(tNow * 1.8 + p.swayPhase) * 0.9
          );
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          this.tai3BlossomInst.setMatrixAt(i, dummy.matrix);
        }
        this.tai3BlossomInst.instanceMatrix.needsUpdate = true;
      }
    }

    return events;
  }
}
