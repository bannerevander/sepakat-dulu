import * as THREE from 'three';
import { RADIUS_STOPWATCH, ReferensiAdegan, WARNA } from './geometri';

export type FaseHero = 'uji' | 'apes' | 'cari' | 'kunci' | 'diam';

export const DURASI_LOOP = 9.0;
const AKHIR_UJI = 1.2;
const AKHIR_APES = 2.6;
const AKHIR_CARI = 4.2;
const AKHIR_KUNCI = 5.4;

const WARNA_INDIGO = new THREE.Color(WARNA.indigo);
const WARNA_JINGGA = new THREE.Color(WARNA.jingga);
const WARNA_PUTIH = new THREE.Color(WARNA.putih);
const WARNA_STRIP = new THREE.Color(WARNA.stripHari);
const WARNA_PETIR = new THREE.Color(WARNA.petir);
const WARNA_RAWAN_UBIN = new THREE.Color(WARNA.rawanUbin);

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function fasePadaWaktu(waktuLoop: number): FaseHero {
  const t = ((waktuLoop % DURASI_LOOP) + DURASI_LOOP) % DURASI_LOOP;
  if (t < AKHIR_UJI) return 'uji';
  if (t < AKHIR_APES) return 'apes';
  if (t < AKHIR_CARI) return 'cari';
  if (t < AKHIR_KUNCI) return 'kunci';
  return 'diam';
}

export function terapkanTimeline(
  ref: ReferensiAdegan,
  waktuLoop: number,
  waktuTotal: number,
  hoverFlash: number,
  reducedMotion: boolean,
): void {
  const R = RADIUS_STOPWATCH;
  const ubinKam = ref.ubinHari[3];
  const ubinJum = ref.ubinHari[4];

  if (reducedMotion) {
    // Keadaan akhir 'kunci': tenang, jadwal sudah aman (paket sudah mendarat di Jum), tanpa gerak
    ref.stopwatchGroup.position.set(0, 0.24, 0);
    ref.stopwatchGroup.rotation.set(0, 0, 0);
    ref.mahkotaGroup.position.y = ref.mahkotaYDasar;
    ref.centangGroup.scale.setScalar(1);
    ref.centangGroup.position.z = ref.centangZDasar;

    for (let i = 0; i < 12; i++) {
      ref.takikMaterials[i].color.copy(WARNA_INDIGO);
      ref.takikMaterials[i].emissiveIntensity = 0;
      ref.takikMeshes[i].scale.setScalar(1);
    }

    for (const p of ref.percikan) {
      p.mesh.position.copy(p.posisiDasar);
      p.mesh.scale.setScalar(1);
    }

    for (const u of ref.ubinHari) {
      u.grup.position.copy(u.posisiDasar);
      u.grup.rotation.set(0.06, u.rotasiYDasar, 0);
      u.materialBadan.color.copy(WARNA_PUTIH);
      u.materialStrip.color.copy(WARNA_STRIP);
      u.materialStrip.emissiveIntensity = 0;
    }

    ref.paketHilangKam.visible = false;
    ref.paketGeser.visible = true;
    ref.paketGeser.position.copy(ref.paketGeserTujuanWorld);
    ref.paketGeser.rotation.set(0.06, ubinJum.rotasiYDasar, 0);
    ref.paketGeser.scale.setScalar(1);

    ref.petirMesh.visible = false;
    ref.cincinDampak.visible = false;
    ref.kilatLight.intensity = 0;

    for (const pm of ref.paketMelayang) {
      pm.mesh.position.copy(pm.posisiDasar);
      pm.mesh.rotation.copy(pm.rotasiDasar);
    }
    return;
  }

  const t = ((waktuLoop % DURASI_LOOP) + DURASI_LOOP) % DURASI_LOOP;

  // ── 1. Gerak ambient halus stopwatch (selalu aktif pelan) ────────────────
  const napasY = Math.sin(waktuTotal * 1.35) * 0.032;
  const ayunZ = Math.sin(waktuTotal * 0.9) * 0.018;
  let stopwatchDorongZ = 0;

  // ── 2. Intensitas nyala 12 takik (uji + kunci + hover) ───────────────────
  let kunciTakikNyala = 0;
  let percikanDorong = 0;
  let centangSkala = 1;
  let centangDorongZ = 0;

  if (t >= AKHIR_CARI && t < AKHIR_KUNCI) {
    const lk = t - AKHIR_CARI; // 0..1.2s
    // Centang "tercap": naik cepat ke 1.25 lalu mendarat dengan sedikit pantulan ke 1.0
    if (lk < 0.14) {
      const k = easeOutCubic(lk / 0.14);
      centangSkala = 1 + 0.25 * k;
      centangDorongZ = 0.08 * R * k;
    } else if (lk < 0.58) {
      const p = (lk - 0.14) / 0.44;
      // Redaman harmonik ringan agar terasa seperti stempel mantap, bukan karet berlebih
      const redam = Math.exp(-5.5 * p) * Math.cos(p * Math.PI * 2.5);
      centangSkala = 1 + 0.25 * redam;
      centangDorongZ = 0.08 * R * Math.max(0, 1 - p * 2.2);
      // Pantulan bobot lembut pada badan stopwatch tepat saat cap jatuh
      const hentak = Math.sin(clamp01(p * 2.6) * Math.PI) * Math.exp(-3.2 * p);
      stopwatchDorongZ = -0.045 * R * hentak;
    }

    // Semua takik menyala jingga sekejap saat cap terkunci
    if (lk >= 0.12 && lk <= 0.82) {
      const p = (lk - 0.12) / 0.7;
      kunciTakikNyala = Math.sin(p * Math.PI);
    }

    // Dua percikan jingga ikut mekar lembut sekali
    if (lk >= 0.14 && lk <= 0.72) {
      const p = (lk - 0.14) / 0.58;
      percikanDorong = Math.sin(p * Math.PI) * (1 - p * 0.3);
    }
  }

  for (let i = 0; i < 12; i++) {
    let ujiNyala = 0;
    if (t < AKHIR_UJI) {
      const mulai = i * 0.07; // jeda 70 ms per takik searah jarum jam
      const dt = t - mulai;
      if (dt >= 0 && dt < 0.38) {
        ujiNyala = dt < 0.08 ? easeOutCubic(dt / 0.08) : 1 - easeOutCubic((dt - 0.08) / 0.3);
      }
    }

    const totalNyala = Math.max(ujiNyala, kunciTakikNyala, hoverFlash);
    // Transisi cepat lewat kurva tajam menghindari campuran tengah biru+jingga yang cenderung merah muda
    const warnaAktif = smoothstep(0.08, 0.32, totalNyala);
    ref.takikMaterials[i].color.copy(WARNA_INDIGO).lerp(WARNA_JINGGA, warnaAktif);
    ref.takikMaterials[i].emissiveIntensity = totalNyala * 0.72;
    ref.takikMeshes[i].scale.set(1 + totalNyala * 0.18, 1 + totalNyala * 0.22, 1 + totalNyala * 0.18);
  }

  ref.stopwatchGroup.position.set(0, 0.24 + napasY, stopwatchDorongZ);
  ref.stopwatchGroup.rotation.set(0, 0, ayunZ);
  ref.centangGroup.scale.setScalar(centangSkala);
  ref.centangGroup.position.z = ref.centangZDasar + centangDorongZ;

  for (const p of ref.percikan) {
    const dorong = percikanDorong * R * 0.075;
    p.mesh.position.set(
      p.posisiDasar.x + p.arahRadial.x * dorong,
      p.posisiDasar.y + p.arahRadial.y * dorong,
      p.posisiDasar.z,
    );
    const s = 1 + percikanDorong * 0.12;
    p.mesh.scale.setScalar(s);
  }

  // ── 3. Ubin Kam (Rawan di 'apes', kembali tenang di 'kunci') ─────────────
  let kamRawan = 0;
  let kamTurun = 0;
  let kamGetarZ = 0;
  let kamKilatEmisif = 0;

  if (t >= AKHIR_UJI && t < AKHIR_APES) {
    const la = t - AKHIR_UJI; // 0..1.4s
    const sambar = smoothstep(0.18, 0.32, la);
    kamRawan = sambar;
    kamTurun = sambar * 0.12;
    if (la >= 0.2 && la < 0.52) {
      const p = (la - 0.2) / 0.32;
      kamGetarZ = Math.sin(p * Math.PI * 3) * (1 - p) * 0.055;
      kamKilatEmisif = Math.sin(p * Math.PI) * 0.7;
    }
  } else if (t >= AKHIR_APES && t < AKHIR_CARI) {
    const lc = t - AKHIR_APES; // 0..1.6s
    // Tetap kuning-oker saat paket diambil, mulai mereda menjelang mendarat di Jum
    const reda = smoothstep(1.05, 1.55, lc);
    kamRawan = 1 - reda * 0.35;
    kamTurun = 0.12 * (1 - reda * 0.35);
  } else if (t >= AKHIR_CARI && t < AKHIR_KUNCI) {
    const lk = t - AKHIR_CARI; // 0..1.2s
    const pulih = easeOutCubic(lk / 0.55);
    kamRawan = 0.65 * (1 - pulih);
    kamTurun = 0.12 * 0.65 * (1 - pulih);
  }

  // Ubin Jum sedikit membal saat paket mendarat di fase 'cari'
  let jumTekan = 0;
  if (t >= AKHIR_APES && t < AKHIR_CARI) {
    const lc = t - AKHIR_APES;
    if (lc >= 1.1 && lc < 1.52) {
      const p = (lc - 1.1) / 0.42;
      jumTekan = Math.sin(p * Math.PI) * (1 - p * 0.4) * 0.05;
    }
  }

  for (let i = 0; i < 5; i++) {
    const u = ref.ubinHari[i];
    if (i === 3) {
      u.grup.position.set(u.posisiDasar.x, u.posisiDasar.y - kamTurun, u.posisiDasar.z);
      u.grup.rotation.set(0.06, u.rotasiYDasar, kamGetarZ);
      u.materialBadan.color.copy(WARNA_PUTIH).lerp(WARNA_RAWAN_UBIN, kamRawan);
      u.materialStrip.color.copy(WARNA_STRIP).lerp(WARNA_PETIR, kamRawan);
      u.materialStrip.emissiveIntensity = kamKilatEmisif;
    } else if (i === 4) {
      u.grup.position.set(u.posisiDasar.x, u.posisiDasar.y - jumTekan, u.posisiDasar.z);
      u.grup.rotation.set(0.06, u.rotasiYDasar, 0);
      u.materialBadan.color.copy(WARNA_PUTIH);
      u.materialStrip.color.copy(WARNA_STRIP);
      u.materialStrip.emissiveIntensity = 0;
    } else {
      u.grup.position.copy(u.posisiDasar);
      u.grup.rotation.set(0.06, u.rotasiYDasar, 0);
      u.materialBadan.color.copy(WARNA_PUTIH);
      u.materialStrip.color.copy(WARNA_STRIP);
      u.materialStrip.emissiveIntensity = 0;
    }
  }

  // ── 4. Petir "hari apes" & kubus teratas di Kam yang mengecil hilang ─────
  if (t >= AKHIR_UJI && t < AKHIR_APES) {
    const la = t - AKHIR_UJI; // 0..1.4s
    if (la < 1.32) {
      ref.petirMesh.visible = true;
      if (la < 0.22) {
        const k = easeInCubic(la / 0.22);
        ref.petirMesh.position.set(
          ref.petirPosisiDasar.x,
          ref.petirPosisiDasar.y + (1 - k) * 1.25,
          ref.petirPosisiDasar.z,
        );
        ref.petirMesh.scale.setScalar(0.55 + 0.5 * k);
        ref.petirMaterial.emissiveIntensity = 0.4 + k * 0.9;
      } else if (la < 0.88) {
        const p = (la - 0.22) / 0.66;
        ref.petirMesh.position.set(
          ref.petirPosisiDasar.x,
          ref.petirPosisiDasar.y - 0.08 + Math.sin(p * Math.PI * 2) * 0.03,
          ref.petirPosisiDasar.z,
        );
        ref.petirMesh.scale.setScalar(1.05 - p * 0.08);
        ref.petirMaterial.emissiveIntensity = 1.3 * Math.exp(-4.5 * p) + 0.22;
      } else {
        const k = easeInCubic((la - 0.88) / 0.44);
        ref.petirMesh.position.set(
          ref.petirPosisiDasar.x,
          ref.petirPosisiDasar.y - 0.08 + k * 0.35,
          ref.petirPosisiDasar.z,
        );
        ref.petirMesh.scale.setScalar(Math.max(0.001, 0.97 * (1 - k)));
        ref.petirMaterial.emissiveIntensity = 0.22 * (1 - k);
      }
    } else {
      ref.petirMesh.visible = false;
    }

    // Kilat singkat tepat saat sambaran
    if (la >= 0.19 && la < 0.48) {
      const f = (la - 0.19) / 0.29;
      ref.kilatLight.intensity = Math.sin(f * Math.PI) * 3.2;
    } else {
      ref.kilatLight.intensity = 0;
    }

    // Cincin dampak di atas ubin Kam
    if (la >= 0.22 && la < 0.66) {
      const r = (la - 0.22) / 0.44;
      ref.cincinDampak.visible = true;
      ref.cincinDampak.position.y = ubinKam.grup.position.y + 0.1;
      ref.cincinDampak.scale.setScalar(0.55 + easeOutCubic(r) * 1.45);
      ref.cincinDampakMaterial.opacity = (1 - r) * 0.72;
    } else {
      ref.cincinDampak.visible = false;
      ref.cincinDampakMaterial.opacity = 0;
    }
  } else {
    ref.petirMesh.visible = false;
    ref.cincinDampak.visible = false;
    ref.kilatLight.intensity = 0;
  }

  // Kubus ke-4 di Kam mengecil hilang pada fase 'apes', tumbuh kembali halus menjelang akhir 'diam'
  if (t < AKHIR_UJI + 0.24) {
    ref.paketHilangKam.visible = true;
    ref.paketHilangKam.scale.setScalar(1);
    ref.paketHilangKam.position.y = ref.paketHilangKamYDasar;
  } else if (t < AKHIR_UJI + 0.72) {
    const p = (t - (AKHIR_UJI + 0.24)) / 0.48;
    const s = Math.max(0.001, 1 - easeInCubic(p));
    ref.paketHilangKam.visible = true;
    ref.paketHilangKam.scale.set(s * (1 + Math.sin(p * Math.PI) * 0.15), s, s);
    ref.paketHilangKam.position.y = ref.paketHilangKamYDasar - (1 - s) * 0.06;
  } else if (t >= 8.35) {
    // Kembalikan mulus sebelum loop berulang di t = 9.0
    const p = easeOutCubic((t - 8.35) / 0.55);
    ref.paketHilangKam.visible = p > 0.01;
    ref.paketHilangKam.scale.setScalar(Math.max(0.001, p));
    ref.paketHilangKam.position.y = ref.paketHilangKamYDasar;
  } else {
    ref.paketHilangKam.visible = false;
  }

  // ── 5. Paket melompat melengkung dari Kam ke Jum di fase 'cari' ──────────
  if (t < AKHIR_APES) {
    // Masih berada di atas tumpukan ubin Kam (mengikuti turunnya ubin Kam saat apes)
    ref.paketGeser.visible = true;
    ref.paketGeser.position.set(
      ref.paketGeserAsalWorld.x,
      ref.paketGeserAsalWorld.y - kamTurun,
      ref.paketGeserAsalWorld.z,
    );
    ref.paketGeser.rotation.set(0.06, ubinKam.rotasiYDasar, kamGetarZ);
    ref.paketGeser.scale.setScalar(1);
  } else if (t < AKHIR_CARI) {
    const lc = t - AKHIR_APES; // 0..1.6s
    ref.paketGeser.visible = true;

    if (lc < 0.14) {
      // Antisipasi squash singkat sebelum melompat
      const p = lc / 0.14;
      const sq = Math.sin(p * Math.PI);
      ref.paketGeser.position.set(
        ref.paketGeserAsalWorld.x,
        ref.paketGeserAsalWorld.y - kamTurun - sq * 0.018,
        ref.paketGeserAsalWorld.z,
      );
      ref.paketGeser.rotation.set(0.06, ubinKam.rotasiYDasar, 0);
      ref.paketGeser.scale.set(1 + sq * 0.1, 1 - sq * 0.14, 1 + sq * 0.1);
    } else if (lc < 1.12) {
      // Lintasan parabola halus dari Kam menuju puncak tumpukan Jum
      const u = easeInOutCubic((lc - 0.14) / 0.98);
      const asalY = ref.paketGeserAsalWorld.y - kamTurun;
      const x = THREE.MathUtils.lerp(ref.paketGeserAsalWorld.x, ref.paketGeserTujuanWorld.x, u);
      const z =
        THREE.MathUtils.lerp(ref.paketGeserAsalWorld.z, ref.paketGeserTujuanWorld.z, u) +
        Math.sin(u * Math.PI) * 0.24;
      const y =
        THREE.MathUtils.lerp(asalY, ref.paketGeserTujuanWorld.y, u) + Math.sin(u * Math.PI) * 0.54;
      ref.paketGeser.position.set(x, y, z);

      // Putaran elegan selama terbang di udara
      const rotY = THREE.MathUtils.lerp(ubinKam.rotasiYDasar, ubinJum.rotasiYDasar, u);
      ref.paketGeser.rotation.set(
        0.06 + Math.sin(u * Math.PI) * 0.22,
        rotY + Math.sin(u * Math.PI) * 0.45,
        -Math.sin(u * Math.PI) * 0.28,
      );
      // Sedikit stretch di tengah lompatan
      const stretch = Math.sin(u * Math.PI) * 0.09;
      ref.paketGeser.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    } else {
      // Mendarat di Jum dengan squash kecil lalu tenang
      const p = clamp01((lc - 1.12) / 0.44);
      const squash = Math.sin(p * Math.PI * 1.5) * Math.exp(-3.8 * p);
      ref.paketGeser.position.set(
        ref.paketGeserTujuanWorld.x,
        ref.paketGeserTujuanWorld.y - jumTekan - Math.max(0, squash) * 0.022,
        ref.paketGeserTujuanWorld.z,
      );
      ref.paketGeser.rotation.set(0.06, ubinJum.rotasiYDasar, 0);
      ref.paketGeser.scale.set(1 + squash * 0.18, 1 - squash * 0.24, 1 + squash * 0.18);
    }
  } else if (t < 8.15) {
    // Diam mantap di puncak ubin Jum sepanjang 'kunci' dan sebagian besar 'diam'
    ref.paketGeser.visible = true;
    ref.paketGeser.position.copy(ref.paketGeserTujuanWorld);
    ref.paketGeser.rotation.set(0.06, ubinJum.rotasiYDasar, 0);
    ref.paketGeser.scale.setScalar(1);
  } else {
    // Transisi reset halus di akhir 'diam' (8.15..9.0s) agar loop ke 'uji' tanpa lompatan
    const p = clamp01((t - 8.15) / 0.75);
    if (p < 0.45) {
      const k = easeInCubic(p / 0.45);
      const s = Math.max(0.001, 1 - k);
      ref.paketGeser.visible = true;
      ref.paketGeser.position.copy(ref.paketGeserTujuanWorld);
      ref.paketGeser.rotation.set(0.06, ubinJum.rotasiYDasar, 0);
      ref.paketGeser.scale.setScalar(s);
    } else {
      const k = easeOutCubic((p - 0.45) / 0.55);
      ref.paketGeser.visible = k > 0.01;
      ref.paketGeser.position.copy(ref.paketGeserAsalWorld);
      ref.paketGeser.rotation.set(0.06, ubinKam.rotasiYDasar, 0);
      ref.paketGeser.scale.setScalar(Math.max(0.001, k));
    }
  }
}
