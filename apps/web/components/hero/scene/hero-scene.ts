import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  bangunAdeganHero,
  PITCH_DASAR,
  RADIUS_STOPWATCH,
  WARNA,
  YAW_DASAR,
} from './geometri';
import { DURASI_LOOP, FaseHero, fasePadaWaktu, terapkanTimeline } from './timeline';

export type { FaseHero };

export interface OpsiHeroScene {
  reducedMotion: boolean;
  fontFamily?: string;
  onFase?: (f: FaseHero) => void;
}

export interface HeroSceneHandle {
  setPointer(x: number, y: number): void;
  trigger(): void;
  play(): void;
  pause(): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const JARAK_KAMERA_DASAR = 7.45;
const MAKS_PIXEL_RATIO = 1.75;
const MAKS_DELTA_DETIK = 0.05;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createHeroScene(
  canvas: HTMLCanvasElement,
  opsi: OpsiHeroScene,
): HeroSceneHandle {
  if (
    typeof WebGLRenderingContext === 'undefined' &&
    typeof WebGL2RenderingContext === 'undefined'
  ) {
    throw new Error('webgl-tidak-tersedia');
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    throw new Error('webgl-tidak-tersedia');
  }

  if (!renderer.getContext()) {
    renderer.dispose();
    throw new Error('webgl-tidak-tersedia');
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAKS_PIXEL_RATIO));
  // Neutral (Khronos PBR Neutral) menjaga warna merek tetap akurat; ACES membuat jingga logo pucat.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  // Lingkungan pantulan lembut (RoomEnvironment) tanpa post-processing
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const envTarget = pmrem.fromScene(envRoom, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.56;
  envRoom.dispose();
  pmrem.dispose();

  const lebarAwal = Math.max(1, canvas.clientWidth || canvas.width || 560);
  const tinggiAwal = Math.max(1, canvas.clientHeight || canvas.height || 480);

  const camera = new THREE.PerspectiveCamera(34, lebarAwal / tinggiAwal, 0.1, 40);
  const aturKamera = (lebar: number, tinggi: number): void => {
    const aspect = lebar / tinggi;
    camera.aspect = aspect;
    // Mundurkan kamera secara halus pada layar sempit agar 5 ubin dan percikan tidak terpotong
    const faktorSempit = aspect < 1.06 ? 1.06 / Math.max(aspect, 0.55) : 1;
    camera.position.set(0, 0.38, JARAK_KAMERA_DASAR * Math.min(faktorSempit, 1.52));
    camera.lookAt(0, -0.22, 0);
    camera.updateProjectionMatrix();
  };

  renderer.setSize(lebarAwal, tinggiAwal, false);
  aturKamera(lebarAwal, tinggiAwal);

  // Pencahayaan: hanya cahaya kunci kiri-atas yang memproduksi bayangan
  const keyLight = new THREE.DirectionalLight(new THREE.Color('#FFFFFF'), 1.5);
  keyLight.position.set(-3.8, 5.0, 3.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 4;
  keyLight.shadow.camera.left = -3.7;
  keyLight.shadow.camera.right = 3.7;
  keyLight.shadow.camera.top = 3.4;
  keyLight.shadow.camera.bottom = -3.4;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 15;
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(
    new THREE.Color(WARNA.putih),
    new THREE.Color(WARNA.tanahLangit),
    0.58,
  );
  scene.add(hemiLight);

  // Fill lembut dari kanan belakang agar sisi gelap cincin tetap berdimensi navy (tanpa bayangan)
  const rimLight = new THREE.DirectionalLight(new THREE.Color(WARNA.stripHari), 0.32);
  rimLight.position.set(3.2, 1.8, -3.5);
  scene.add(rimLight);

  const adegan = bangunAdeganHero({
    fontFamily: opsi.fontFamily ?? 'sans-serif',
    maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
  });
  scene.add(adegan.rootGroup);

  const reducedMotion = Boolean(opsi.reducedMotion);
  let disposed = false;
  let sedangJalan = false;
  let waktuSebelumnyaMs: number | null = null;
  let waktuLoop = 0;
  let waktuTotal = 0;
  let faseAktif: FaseHero | null = null;

  let targetPointerX = 0;
  let targetPointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;

  let sedangHover = false;
  let mahkotaTekan = 0;
  let hoverFlashSisa = 0;
  const DURASI_HOVER_FLASH = 0.24;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const laporFase = (faseBaru: FaseHero, paksa = false): void => {
    if (paksa || faseBaru !== faseAktif) {
      faseAktif = faseBaru;
      opsi.onFase?.(faseBaru);
    }
  };

  const cekKenaiStopwatch = (clientX: number, clientY: number): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(adegan.stopwatchHitTargets, false).length > 0;
  };

  const perbaruiInteraksi = (dt: number): void => {
    // Faktor lerp dibuat independen terhadap refresh rate (setara ~0.08/frame di 60 fps)
    const faktorLerp = 1 - Math.pow(1 - 0.08, Math.max(dt * 60, 0.001));
    smoothPointerX += (targetPointerX - smoothPointerX) * faktorLerp;
    smoothPointerY += (targetPointerY - smoothPointerY) * faktorLerp;

    adegan.rootGroup.rotation.y = YAW_DASAR + smoothPointerX * 0.35;
    adegan.rootGroup.rotation.x = PITCH_DASAR - smoothPointerY * 0.15;

    const targetTekan = sedangHover ? 1 : 0;
    const faktorTekan = 1 - Math.pow(1 - 0.18, Math.max(dt * 60, 0.001));
    mahkotaTekan += (targetTekan - mahkotaTekan) * faktorTekan;
    adegan.mahkotaGroup.position.y = adegan.mahkotaYDasar - mahkotaTekan * RADIUS_STOPWATCH * 0.055;

    if (hoverFlashSisa > 0) {
      hoverFlashSisa = Math.max(0, hoverFlashSisa - dt);
    }

    // Paket melayang: gerak ambient naik-turun + parallax lebih kuat sesuai kedalaman
    for (const pm of adegan.paketMelayang) {
      const bob = Math.sin(waktuTotal * pm.kecepatan + pm.fasa) * pm.amplitudo;
      pm.mesh.position.set(
        pm.posisiDasar.x + smoothPointerX * pm.kedalamanParallax,
        pm.posisiDasar.y + bob + smoothPointerY * pm.kedalamanParallax * 0.65,
        pm.posisiDasar.z,
      );
      pm.mesh.rotation.set(
        pm.rotasiDasar.x + Math.sin(waktuTotal * 0.55 + pm.fasa) * 0.1,
        pm.rotasiDasar.y + Math.cos(waktuTotal * 0.48 + pm.fasa) * 0.12,
        pm.rotasiDasar.z,
      );
    }
  };

  const renderBingkai = (dt: number): void => {
    const hoverFlash =
      hoverFlashSisa > 0 ? Math.sin((hoverFlashSisa / DURASI_HOVER_FLASH) * Math.PI) : 0;
    terapkanTimeline(adegan, waktuLoop, waktuTotal, hoverFlash, false);
    perbaruiInteraksi(dt);
    renderer.render(scene, camera);
  };

  const onFrame = (sekarangMs: number): void => {
    if (disposed || !sedangJalan) return;
    const dt =
      waktuSebelumnyaMs === null
        ? 0
        : Math.min(Math.max((sekarangMs - waktuSebelumnyaMs) / 1000, 0), MAKS_DELTA_DETIK);
    waktuSebelumnyaMs = sekarangMs;

    waktuTotal += dt;
    waktuLoop = (waktuLoop + dt) % DURASI_LOOP;

    laporFase(fasePadaWaktu(waktuLoop));
    renderBingkai(dt);
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (disposed || reducedMotion) return;
    const kena = cekKenaiStopwatch(e.clientX, e.clientY);
    if (kena && !sedangHover) {
      sedangHover = true;
      hoverFlashSisa = DURASI_HOVER_FLASH;
      canvas.style.cursor = 'pointer';
    } else if (!kena && sedangHover) {
      sedangHover = false;
      canvas.style.cursor = '';
    }
  };

  const onPointerLeave = (): void => {
    if (disposed || reducedMotion) return;
    if (sedangHover) {
      sedangHover = false;
      canvas.style.cursor = '';
    }
  };

  const onClick = (e: MouseEvent): void => {
    if (disposed || reducedMotion) return;
    if (cekKenaiStopwatch(e.clientX, e.clientY)) {
      handle.trigger();
    }
  };

  const onContextLost = (e: Event): void => {
    e.preventDefault();
    handle.pause();
  };

  if (!reducedMotion) {
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('click', onClick);
  }
  canvas.addEventListener('webglcontextlost', onContextLost);

  const handle: HeroSceneHandle = {
    setPointer(x: number, y: number): void {
      if (disposed || reducedMotion) return;
      targetPointerX = clamp(x, -1, 1);
      targetPointerY = clamp(y, -1, 1);
    },

    trigger(): void {
      if (disposed || reducedMotion) return;
      waktuLoop = 0;
      waktuSebelumnyaMs = null;
      laporFase('uji', true);
      if (!sedangJalan) {
        renderBingkai(0);
      }
    },

    play(): void {
      if (disposed || reducedMotion || sedangJalan) return;
      sedangJalan = true;
      waktuSebelumnyaMs = null;
      renderer.setAnimationLoop(onFrame);
    },

    pause(): void {
      if (disposed || !sedangJalan) return;
      sedangJalan = false;
      waktuSebelumnyaMs = null;
      renderer.setAnimationLoop(null);
    },

    resize(width: number, height: number): void {
      if (disposed || width <= 0 || height <= 0) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAKS_PIXEL_RATIO));
      renderer.setSize(width, height, false);
      aturKamera(width, height);
      if (reducedMotion || !sedangJalan) {
        renderer.render(scene, camera);
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      sedangJalan = false;
      renderer.setAnimationLoop(null);

      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.style.cursor = '';

      adegan.dispose();
      envTarget.dispose();
      scene.environment = null;
      renderer.dispose();
    },
  };

  if (reducedMotion) {
    // Render tepat satu bingkai statis keadaan akhir 'kunci', tanpa loop
    terapkanTimeline(adegan, 5.4, 0, 0, true);
    laporFase('kunci', true);
    renderer.render(scene, camera);
  } else {
    laporFase('uji', true);
    renderBingkai(0);
    handle.play();
  }

  return handle;
}
