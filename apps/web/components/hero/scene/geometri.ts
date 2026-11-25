import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const WARNA = {
  indigo: '#354AAC',
  navy: '#213588',
  jingga: '#FFB068',
  persik: '#FECC9E',
  putih: '#FFFFFF',
  stripHari: '#E4EBFF',
  teksHari: '#434958',
  petir: '#EFB229',
  rawanUbin: '#FFF3D4',
  tanahLangit: '#C6D5FF',
} as const;

export const RADIUS_STOPWATCH = 0.92;
export const YAW_DASAR = -0.314; // sekitar -18 derajat agar ketebalan 3D stopwatch terlihat
export const PITCH_DASAR = 0.05;

export interface UbinHariRef {
  grup: THREE.Group;
  posisiDasar: THREE.Vector3;
  rotasiYDasar: number;
  materialBadan: THREE.MeshPhysicalMaterial;
  materialStrip: THREE.MeshPhysicalMaterial;
  kubus: THREE.Mesh[];
  posisiKubusDasar: THREE.Vector3[];
}

export interface PaketMelayangRef {
  mesh: THREE.Mesh;
  posisiDasar: THREE.Vector3;
  rotasiDasar: THREE.Euler;
  kedalamanParallax: number;
  kecepatan: number;
  amplitudo: number;
  fasa: number;
}

export interface PercikanRef {
  mesh: THREE.Mesh;
  posisiDasar: THREE.Vector3;
  arahRadial: THREE.Vector2;
}

export interface ReferensiAdegan {
  rootGroup: THREE.Group;
  stopwatchGroup: THREE.Group;
  mahkotaGroup: THREE.Group;
  mahkotaYDasar: number;
  centangGroup: THREE.Group;
  centangZDasar: number;
  takikMeshes: THREE.Mesh[];
  takikMaterials: THREE.MeshPhysicalMaterial[];
  percikan: PercikanRef[];
  ubinHari: UbinHariRef[];
  paketGeser: THREE.Mesh;
  paketGeserAsalWorld: THREE.Vector3;
  paketGeserTujuanWorld: THREE.Vector3;
  paketHilangKam: THREE.Mesh;
  paketHilangKamYDasar: number;
  paketMelayang: PaketMelayangRef[];
  petirMesh: THREE.Mesh;
  petirMaterial: THREE.MeshPhysicalMaterial;
  petirPosisiDasar: THREE.Vector3;
  cincinDampak: THREE.Mesh;
  cincinDampakMaterial: THREE.MeshBasicMaterial;
  kilatLight: THREE.PointLight;
  stopwatchHitTargets: THREE.Object3D[];
  jumlahMesh: number;
  dispose: () => void;
}

interface KolektorAset {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

function lacakGeo<T extends THREE.BufferGeometry>(k: KolektorAset, g: T): T {
  k.geometries.push(g);
  return g;
}

function lacakMat<T extends THREE.Material>(k: KolektorAset, m: T): T {
  k.materials.push(m);
  return m;
}

function lacakTex<T extends THREE.Texture>(k: KolektorAset, t: T): T {
  k.textures.push(t);
  return t;
}

function potongGaris2D(
  p1: THREE.Vector2,
  d1: THREE.Vector2,
  p2: THREE.Vector2,
  d2: THREE.Vector2,
): THREE.Vector2 {
  const det = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(det) < 1e-6) {
    return p1.clone().add(p2).multiplyScalar(0.5);
  }
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const t = (dx * d2.y - dy * d2.x) / det;
  return new THREE.Vector2(p1.x + d1.x * t, p1.y + d1.y * t);
}

function buatCincinStopwatch(R: number): THREE.ExtrudeGeometry {
  const bentuk = new THREE.Shape();
  bentuk.absarc(0, 0, R, 0, Math.PI * 2, false);

  const lubang = new THREE.Path();
  lubang.absarc(0, 0, R * 0.89, 0, Math.PI * 2, true);
  bentuk.holes.push(lubang);

  const geo = new THREE.ExtrudeGeometry(bentuk, {
    depth: R * 0.18,
    bevelEnabled: true,
    bevelThickness: R * 0.02,
    bevelSize: R * 0.02,
    bevelSegments: 5,
    curveSegments: 64,
  });
  // Pusatkan Z supaya muka depan di +0.11R dan belakang di -0.11R
  geo.translate(0, 0, -R * 0.09);
  return geo;
}

function buatPilMahkota(R: number): THREE.ExtrudeGeometry {
  const lebar = R * 0.69;
  const tinggi = R * 0.25;
  const rad = tinggi * 0.5;
  const setengahLurus = Math.max(lebar * 0.5 - rad, 0.01);

  const bentuk = new THREE.Shape();
  bentuk.absarc(-setengahLurus, 0, rad, Math.PI * 0.5, Math.PI * 1.5, false);
  bentuk.lineTo(setengahLurus, -rad);
  bentuk.absarc(setengahLurus, 0, rad, -Math.PI * 0.5, Math.PI * 0.5, false);
  bentuk.closePath();

  const geo = new THREE.ExtrudeGeometry(bentuk, {
    depth: R * 0.14,
    bevelEnabled: true,
    bevelThickness: R * 0.032,
    bevelSize: R * 0.026,
    bevelSegments: 5,
    curveSegments: 24,
  });
  geo.translate(0, 0, -R * 0.07);
  return geo;
}

function buatShapeCentang(
  R: number,
  setengahTebal: number,
  perpanjanganUjung: number,
  pivot: THREE.Vector2,
): THREE.Shape {
  const a0 = new THREE.Vector2(-0.45 * R, 0.04 * R);
  const b = new THREE.Vector2(0.04 * R, -0.33 * R);
  const c0 = new THREE.Vector2(0.6 * R, 0.46 * R);

  const u1 = b.clone().sub(a0).normalize();
  const u2 = c0.clone().sub(b).normalize();

  const a = a0.clone().addScaledVector(u1, -perpanjanganUjung);
  const c = c0.clone().addScaledVector(u2, perpanjanganUjung);

  // Normal ke sisi dalam (atas) dan luar (bawah) V
  const n1In = new THREE.Vector2(-u1.y, u1.x);
  const n1Out = n1In.clone().negate();
  const n2In = new THREE.Vector2(-u2.y, u2.x);
  const n2Out = n2In.clone().negate();

  const aIn = a.clone().addScaledVector(n1In, setengahTebal);
  const aOut = a.clone().addScaledVector(n1Out, setengahTebal);
  const cIn = c.clone().addScaledVector(n2In, setengahTebal);
  const cOut = c.clone().addScaledVector(n2Out, setengahTebal);

  const sikuIn = potongGaris2D(aIn, u1, cIn, u2);
  const sikuOut = potongGaris2D(aOut, u1, cOut, u2);

  // Potong sedikit ujung siku bawah agar menyerupai siluet logo yang membulat rapi
  const bawahKiri = sikuOut.clone().addScaledVector(u1, -0.055 * R);
  const bawahKanan = sikuOut.clone().addScaledVector(u2, 0.055 * R);

  const p = (v: THREE.Vector2): [number, number] => [v.x - pivot.x, v.y - pivot.y];

  // Urutan CCW agar normal ekstrusi menghadap +Z
  const shape = new THREE.Shape();
  shape.moveTo(...p(aIn));
  shape.lineTo(...p(aOut));
  shape.lineTo(...p(bawahKiri));
  shape.quadraticCurveTo(...p(sikuOut), ...p(bawahKanan));
  shape.lineTo(...p(cOut));
  shape.lineTo(...p(cIn));
  shape.lineTo(...p(sikuIn));
  shape.closePath();
  return shape;
}

function buatPercikanGeometri(R: number): THREE.LatheGeometry {
  // Kapsul membulat penuh (ujung luar sedikit lebih penuh) menyerupai percikan jingga di logo
  const profil: THREE.Vector2[] = [];
  const panjang = R * 0.34;
  const rAtas = R * 0.068;
  const rBawah = R * 0.048;
  const yAtas = panjang * 0.5 - rAtas;
  const yBawah = -panjang * 0.5 + rBawah;

  // Tutup bawah membulat
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI * 0.5 + (i / 8) * Math.PI * 0.5;
    profil.push(new THREE.Vector2(Math.max(Math.cos(a) * rBawah, 0.0005), yBawah + Math.sin(a) * rBawah));
  }
  // Tutup atas membulat penuh
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 0.5;
    profil.push(new THREE.Vector2(Math.max(Math.cos(a) * rAtas, 0.0005), yAtas + Math.sin(a) * rAtas));
  }
  return new THREE.LatheGeometry(profil, 22);
}

function buatGeometriPetir(): THREE.ExtrudeGeometry {
  const s = 0.85;
  const bentuk = new THREE.Shape();
  bentuk.moveTo(0.08 * s, 0.44 * s);
  bentuk.lineTo(-0.22 * s, 0.01 * s);
  bentuk.lineTo(-0.02 * s, 0.01 * s);
  bentuk.lineTo(-0.14 * s, -0.44 * s);
  bentuk.lineTo(0.24 * s, -0.02 * s);
  bentuk.lineTo(0.04 * s, -0.02 * s);
  bentuk.closePath();

  const geo = new THREE.ExtrudeGeometry(bentuk, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.04);
  return geo;
}

function buatTeksturLabelHari(
  label: string,
  fontFamily: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = WARNA.putih;
    ctx.fillRect(0, 0, c.width, c.height);

    // Garis aksen halus di tepi atas label menyatu dengan strip ubin
    ctx.fillStyle = WARNA.stripHari;
    ctx.fillRect(0, 0, c.width, 16);

    ctx.fillStyle = WARNA.teksHari;
    ctx.font = `700 66px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, c.width / 2, c.height / 2 + 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function bangunAdeganHero(opsi: {
  fontFamily: string;
  maxAnisotropy: number;
}): ReferensiAdegan {
  const aset: KolektorAset = { geometries: [], materials: [], textures: [] };
  const R = RADIUS_STOPWATCH;

  const rootGroup = new THREE.Group();
  rootGroup.rotation.set(PITCH_DASAR, YAW_DASAR, 0);

  // Material utama bergaya plastik/clay premium sesuai spesifikasi
  const matIndigo = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.indigo),
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.8,
      clearcoatRoughness: 0.22,
    }),
  );

  const matNavy = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.navy),
      roughness: 0.34,
      metalness: 0.03,
      clearcoat: 0.72,
      clearcoatRoughness: 0.26,
    }),
  );

  const matWajah = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.putih),
      roughness: 0.55,
      metalness: 0.0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.45,
    }),
  );

  const matJingga = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.jingga),
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.38,
    }),
  );

  const matPersik = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.persik),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
    }),
  );

  const matPutihKilap = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.putih),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
    }),
  );

  // ── 1. Stopwatch merek (pusat) ────────────────────────────────────────────
  const stopwatchGroup = new THREE.Group();
  stopwatchGroup.position.set(0, 0.24, 0);
  rootGroup.add(stopwatchGroup);

  const stopwatchHitTargets: THREE.Object3D[] = [];

  const cincinMesh = new THREE.Mesh(lacakGeo(aset, buatCincinStopwatch(R)), matIndigo);
  cincinMesh.castShadow = true;
  cincinMesh.receiveShadow = true;
  stopwatchGroup.add(cincinMesh);
  stopwatchHitTargets.push(cincinMesh);

  // Tutup belakang navy agar saat diputar kursor punggung stopwatch tetap padat utuh
  const punggungGeo = lacakGeo(aset, new THREE.CylinderGeometry(R * 0.94, R * 0.94, R * 0.08, 48));
  punggungGeo.rotateX(Math.PI * 0.5);
  const punggungMesh = new THREE.Mesh(punggungGeo, matNavy);
  punggungMesh.position.z = -R * 0.075;
  punggungMesh.castShadow = true;
  stopwatchGroup.add(punggungMesh);

  const wajahGeo = lacakGeo(aset, new THREE.CylinderGeometry(R * 0.9, R * 0.9, R * 0.09, 56));
  wajahGeo.rotateX(Math.PI * 0.5);
  const wajahMesh = new THREE.Mesh(wajahGeo, matWajah);
  wajahMesh.position.z = R * 0.0;
  wajahMesh.receiveShadow = true;
  stopwatchGroup.add(wajahMesh);
  stopwatchHitTargets.push(wajahMesh);

  // Mahkota: pil lebar 0.69R, tinggi 0.25R di atas cincin + tangkai lebar 0.22R
  const mahkotaGroup = new THREE.Group();
  const mahkotaYDasar = 0;
  stopwatchGroup.add(mahkotaGroup);

  const tangkaiGeo = lacakGeo(
    aset,
    new RoundedBoxGeometry(R * 0.22, R * 0.22, R * 0.16, 3, R * 0.03),
  );
  const tangkaiMesh = new THREE.Mesh(tangkaiGeo, matIndigo);
  tangkaiMesh.position.set(0, R * 1.03, 0);
  tangkaiMesh.castShadow = true;
  tangkaiMesh.receiveShadow = true;
  mahkotaGroup.add(tangkaiMesh);
  stopwatchHitTargets.push(tangkaiMesh);

  const pilMesh = new THREE.Mesh(lacakGeo(aset, buatPilMahkota(R)), matIndigo);
  pilMesh.position.set(0, R * 1.21, 0);
  pilMesh.castShadow = true;
  pilMesh.receiveShadow = true;
  mahkotaGroup.add(pilMesh);
  stopwatchHitTargets.push(pilMesh);

  // 12 takik pada radius 0.705R..0.81R (tiap takik mesh & material terpisah agar bisa menyala)
  const takikGeo = lacakGeo(
    aset,
    new RoundedBoxGeometry(R * 0.032, R * 0.107, R * 0.026, 2, R * 0.008),
  );
  const rTakik = R * 0.7575;
  const takikMeshes: THREE.Mesh[] = [];
  const takikMaterials: THREE.MeshPhysicalMaterial[] = [];

  for (let i = 0; i < 12; i++) {
    const sudut = (i * Math.PI) / 6; // 0 = pukul 12, searah jarum jam
    const matTakik = lacakMat(
      aset,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(WARNA.indigo),
        emissive: new THREE.Color(WARNA.jingga),
        emissiveIntensity: 0,
        roughness: 0.32,
        clearcoat: 0.6,
      }),
    );
    const meshTakik = new THREE.Mesh(takikGeo, matTakik);
    meshTakik.position.set(Math.sin(sudut) * rTakik, Math.cos(sudut) * rTakik, R * 0.056);
    meshTakik.rotation.z = -sudut;
    stopwatchGroup.add(meshTakik);
    takikMeshes.push(meshTakik);
    takikMaterials.push(matTakik);
  }

  // Paket jingga isometrik di dalam stopwatch, satu sisi persik #FECC9E
  const paketWrapper = new THREE.Group();
  // Skala Z 0.44 menjaga profil kubus isometrik tetap tebal 3D tanpa tembus punggung stopwatch
  paketWrapper.position.set(0, -R * 0.02, R * 0.185);
  paketWrapper.scale.set(1, 1, 0.44);
  stopwatchGroup.add(paketWrapper);

  const paketGeo = lacakGeo(
    aset,
    new RoundedBoxGeometry(R * 0.62, R * 0.62, R * 0.62, 4, R * 0.05),
  );
  const vertsPerSide = paketGeo.attributes.position.count / 6;
  paketGeo.clearGroups();
  for (let s = 0; s < 6; s++) {
    // Sisi -X (indeks 1) menghadap kiri-depan pada rotasi isometrik, diberi warna persik
    paketGeo.addGroup(s * vertsPerSide, vertsPerSide, s === 1 ? 1 : 0);
  }
  const paketUtamaMesh = new THREE.Mesh(paketGeo, [matJingga, matPersik]);
  paketUtamaMesh.rotation.set(0.54, Math.PI * 0.25, 0);
  paketUtamaMesh.castShadow = true;
  paketUtamaMesh.receiveShadow = true;
  paketWrapper.add(paketUtamaMesh);
  stopwatchHitTargets.push(paketUtamaMesh);

  // Centang #354AAC diekstrusi (kedalaman ~0.12R) dengan tepi putih di belakangnya
  const pivotCentang = new THREE.Vector2(0.05 * R, -0.02 * R);
  const centangGroup = new THREE.Group();
  const centangZDasar = R * 0.425;
  centangGroup.position.set(pivotCentang.x, pivotCentang.y, centangZDasar);
  stopwatchGroup.add(centangGroup);

  const bentukTepiPutih = buatShapeCentang(R, R * 0.125, R * 0.042, pivotCentang);
  const geoTepiPutih = lacakGeo(
    aset,
    new THREE.ExtrudeGeometry(bentukTepiPutih, {
      depth: R * 0.058,
      bevelEnabled: true,
      bevelThickness: R * 0.01,
      bevelSize: R * 0.01,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  geoTepiPutih.translate(0, 0, -R * 0.042);
  const tepiPutihMesh = new THREE.Mesh(geoTepiPutih, matPutihKilap);
  tepiPutihMesh.castShadow = true;
  tepiPutihMesh.receiveShadow = true;
  centangGroup.add(tepiPutihMesh);

  const bentukCentang = buatShapeCentang(R, R * 0.085, 0, pivotCentang);
  const geoCentang = lacakGeo(
    aset,
    new THREE.ExtrudeGeometry(bentukCentang, {
      depth: R * 0.094,
      bevelEnabled: true,
      bevelThickness: R * 0.013,
      bevelSize: R * 0.011,
      bevelSegments: 4,
      curveSegments: 16,
    }),
  );
  // Kedalaman total ~0.12R, menempel rapat di depan lapisan tepi putih
  geoCentang.translate(0, 0, R * 0.008);
  const centangMesh = new THREE.Mesh(geoCentang, matIndigo);
  centangMesh.castShadow = true;
  centangMesh.receiveShadow = true;
  centangGroup.add(centangMesh);
  stopwatchHitTargets.push(centangMesh);

  // Dua percikan jingga di kanan atas luar cincin
  const percikanGeo = lacakGeo(aset, buatPercikanGeometri(R));
  const dataPercikan: Array<{ pos: [number, number, number]; rotZ: number; skala: number }> = [
    { pos: [R * 0.76, R * 1.09, R * 0.04], rotZ: -0.52, skala: 1.04 },
    { pos: [R * 0.96, R * 0.95, R * 0.04], rotZ: -1.04, skala: 0.96 },
  ];
  const percikan: PercikanRef[] = dataPercikan.map((d) => {
    const mesh = new THREE.Mesh(percikanGeo, matJingga);
    const pos = new THREE.Vector3(d.pos[0], d.pos[1], d.pos[2]);
    mesh.position.copy(pos);
    mesh.rotation.z = d.rotZ;
    mesh.scale.setScalar(d.skala);
    mesh.castShadow = true;
    stopwatchGroup.add(mesh);
    const arahRadial = new THREE.Vector2(pos.x, pos.y).normalize();
    return { mesh, posisiDasar: pos, arahRadial };
  });

  // ── 2. Lima ubin hari di depan-bawah stopwatch ───────────────────────────
  const labelHari = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'] as const;
  // Kapasitas awal: Kamis terpadat (4), Jumat longgar (2) agar alur Apes -> Cari terbaca
  const jumlahKubusAwal = [3, 3, 3, 4, 2] as const;

  const ubinGeo = lacakGeo(aset, new RoundedBoxGeometry(0.56, 0.17, 0.48, 3, 0.032));
  const stripGeo = lacakGeo(aset, new RoundedBoxGeometry(0.5, 0.028, 0.11, 2, 0.01));
  const labelGeo = lacakGeo(aset, new THREE.PlaneGeometry(0.47, 0.138));
  const kubusMiniGeo = lacakGeo(aset, new RoundedBoxGeometry(0.22, 0.118, 0.22, 3, 0.026));

  const ubinHari: UbinHariRef[] = [];
  const ubinParent = new THREE.Group();
  rootGroup.add(ubinParent);

  const kubusStepY = 0.126;
  const kubusBaseY = 0.085 + 0.06; // tepat di atas permukaan atas ubin (0.17/2 = 0.085)

  for (let i = 0; i < 5; i++) {
    const u = i - 2; // -2, -1, 0, +1, +2
    const x = u * 0.65;
    // Melengkung lembut menghadap kamera (pinggir sedikit maju)
    const z = 0.66 + u * u * 0.052;
    const y = -1.24;
    const rotY = -u * 0.14;

    const grup = new THREE.Group();
    const posisiDasar = new THREE.Vector3(x, y, z);
    grup.position.copy(posisiDasar);
    grup.rotation.set(0.06, rotY, 0);
    ubinParent.add(grup);

    const materialBadan = lacakMat(
      aset,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(WARNA.putih),
        roughness: 0.48,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.35,
      }),
    );

    const materialStrip = lacakMat(
      aset,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(WARNA.stripHari),
        emissive: new THREE.Color(WARNA.petir),
        emissiveIntensity: 0,
        roughness: 0.46,
        clearcoat: 0.22,
      }),
    );

    const badanMesh = new THREE.Mesh(ubinGeo, materialBadan);
    badanMesh.castShadow = true;
    badanMesh.receiveShadow = true;
    grup.add(badanMesh);

    const stripMesh = new THREE.Mesh(stripGeo, materialStrip);
    stripMesh.position.set(0, 0.09, 0.165);
    stripMesh.receiveShadow = true;
    grup.add(stripMesh);

    const tex = lacakTex(
      aset,
      buatTeksturLabelHari(labelHari[i], opsi.fontFamily, opsi.maxAnisotropy),
    );
    const matLabel = lacakMat(
      aset,
      new THREE.MeshBasicMaterial({
        map: tex,
      }),
    );
    const labelMesh = new THREE.Mesh(labelGeo, matLabel);
    labelMesh.position.set(0, -0.004, 0.242);
    grup.add(labelMesh);

    const kubus: THREE.Mesh[] = [];
    const posisiKubusDasar: THREE.Vector3[] = [];
    const nKubus = jumlahKubusAwal[i];
    for (let k = 0; k < nKubus; k++) {
      // Pastikan kubus yang melompat (Kam indeks 2) berwarna jingga agar mencolok saat terbang
      const pakaiJingga = (i === 3 && k === 2) || (i + k) % 2 === 0;
      const matK = pakaiJingga ? matJingga : matPersik;
      const meshK = new THREE.Mesh(kubusMiniGeo, matK);
      const posK = new THREE.Vector3(0, kubusBaseY + k * kubusStepY, -0.055);
      meshK.position.copy(posK);
      meshK.rotation.y = (k % 2 === 0 ? 1 : -1) * 0.055;
      meshK.castShadow = true;
      meshK.receiveShadow = true;
      grup.add(meshK);
      kubus.push(meshK);
      posisiKubusDasar.push(posK);
    }

    ubinHari.push({
      grup,
      posisiDasar,
      rotasiYDasar: rotY,
      materialBadan,
      materialStrip,
      kubus,
      posisiKubusDasar,
    });
  }

  // Kubus ke-4 di Kam (indeks 3) mengecil hilang saat hari apes;
  // kubus ke-3 di Kam (indeks 2) diangkat & dipindahkan melengkung ke puncak Jum saat fase 'cari'.
  const ubinKam = ubinHari[3];
  const ubinJum = ubinHari[4];
  const paketHilangKam = ubinKam.kubus[3];
  const paketHilangKamYDasar = ubinKam.posisiKubusDasar[3].y;

  // Pindahkan paketGeser ke ruang rootGroup agar lintasan parabola antar-ubin mudah & presisi
  const paketGeser = ubinKam.kubus[2];
  ubinKam.grup.remove(paketGeser);
  rootGroup.add(paketGeser);

  // Hitung koordinat lokal di ruang rootGroup untuk titik asal (slot 2 Kam) dan tujuan (slot 2 Jum)
  ubinParent.updateMatrixWorld(true);
  rootGroup.updateMatrixWorld(true);

  const hitungPosisiDiRoot = (ubin: UbinHariRef, slotIndex: number): THREE.Vector3 => {
    const lokal = new THREE.Vector3(0, kubusBaseY + slotIndex * kubusStepY, -0.055);
    const q = new THREE.Quaternion().setFromEuler(ubin.grup.rotation);
    return lokal.applyQuaternion(q).add(ubin.posisiDasar);
  };

  const paketGeserAsalWorld = hitungPosisiDiRoot(ubinKam, 2);
  const paketGeserTujuanWorld = hitungPosisiDiRoot(ubinJum, 2);
  paketGeser.position.copy(paketGeserAsalWorld);

  // ── 3. Lima paket kecil melayang deterministik ───────────────────────────
  // Jarak dan parallax diatur supaya tidak saling menabrak atau menyentuh cincin di sudut kursor ekstrem
  const paketMelayangGeo = lacakGeo(aset, new RoundedBoxGeometry(1, 1, 1, 3, 0.16));
  const konfigurasiMelayang: Array<{
    pos: [number, number, number];
    skala: number;
    rot: [number, number, number];
    mat: THREE.Material;
    parallax: number;
    kecepatan: number;
    amplitudo: number;
    fasa: number;
  }> = [
    {
      pos: [-1.82, 0.72, 0.42],
      skala: 0.25,
      rot: [0.52, 0.72, 0.18],
      mat: matJingga,
      parallax: 0.22,
      kecepatan: 1.05,
      amplitudo: 0.068,
      fasa: 0.2,
    },
    {
      pos: [-1.96, -0.22, -0.44],
      skala: 0.28,
      rot: [0.36, -0.62, 0.14],
      mat: matPutihKilap,
      parallax: -0.2,
      kecepatan: 0.88,
      amplitudo: 0.06,
      fasa: 1.5,
    },
    {
      pos: [1.82, 0.36, 0.4],
      skala: 0.24,
      rot: [0.44, -0.78, -0.18],
      mat: matPersik,
      parallax: 0.24,
      kecepatan: 1.15,
      amplitudo: 0.065,
      fasa: 2.7,
    },
    {
      pos: [1.88, -0.48, -0.42],
      skala: 0.27,
      rot: [0.58, 0.48, 0.12],
      mat: matIndigo,
      parallax: -0.2,
      kecepatan: 0.94,
      amplitudo: 0.058,
      fasa: 4.0,
    },
    {
      pos: [-1.18, 1.56, -0.54],
      skala: 0.2,
      rot: [0.42, 0.65, -0.22],
      mat: matIndigo,
      parallax: -0.2,
      kecepatan: 1.0,
      amplitudo: 0.058,
      fasa: 5.1,
    },
  ];

  const paketMelayang: PaketMelayangRef[] = konfigurasiMelayang.map((cfg) => {
    const mesh = new THREE.Mesh(paketMelayangGeo, cfg.mat);
    const posisiDasar = new THREE.Vector3(...cfg.pos);
    const rotasiDasar = new THREE.Euler(...cfg.rot);
    mesh.position.copy(posisiDasar);
    mesh.rotation.copy(rotasiDasar);
    mesh.scale.setScalar(cfg.skala);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    return {
      mesh,
      posisiDasar,
      rotasiDasar,
      kedalamanParallax: cfg.parallax,
      kecepatan: cfg.kecepatan,
      amplitudo: cfg.amplitudo,
      fasa: cfg.fasa,
    };
  });

  // ── 4. Petir "hari apes" (#EFB229) & kilat singkat di atas ubin Kam ──────
  const petirMaterial = lacakMat(
    aset,
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(WARNA.petir),
      emissive: new THREE.Color(WARNA.petir),
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    }),
  );

  const petirMesh = new THREE.Mesh(lacakGeo(aset, buatGeometriPetir()), petirMaterial);
  const petirPosisiDasar = new THREE.Vector3(
    ubinKam.posisiDasar.x,
    ubinKam.posisiDasar.y + 0.88,
    ubinKam.posisiDasar.z + 0.04,
  );
  petirMesh.position.copy(petirPosisiDasar);
  petirMesh.rotation.y = ubinKam.rotasiYDasar;
  petirMesh.visible = false;
  petirMesh.castShadow = true;
  rootGroup.add(petirMesh);

  const cincinDampakMaterial = lacakMat(
    aset,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(WARNA.petir),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const cincinDampakGeo = lacakGeo(aset, new THREE.RingGeometry(0.18, 0.25, 32));
  cincinDampakGeo.rotateX(-Math.PI * 0.5);
  const cincinDampak = new THREE.Mesh(cincinDampakGeo, cincinDampakMaterial);
  cincinDampak.position.set(
    ubinKam.posisiDasar.x,
    ubinKam.posisiDasar.y + 0.12,
    ubinKam.posisiDasar.z,
  );
  cincinDampak.visible = false;
  rootGroup.add(cincinDampak);

  // Cahaya titik lokal tanpa bayangan untuk efek kilat singkat saat petir menyambar Kam
  const kilatLight = new THREE.PointLight(new THREE.Color('#FFF1B8'), 0, 3.2, 2);
  kilatLight.position.set(
    ubinKam.posisiDasar.x,
    ubinKam.posisiDasar.y + 0.85,
    ubinKam.posisiDasar.z + 0.35,
  );
  rootGroup.add(kilatLight);

  // ── 5. Bidang ShadowMaterial transparan untuk bayangan lembut ────────────
  const bayanganGeo = lacakGeo(aset, new THREE.PlaneGeometry(8.5, 6.5));
  bayanganGeo.rotateX(-Math.PI * 0.5);
  const bayanganMat = lacakMat(
    aset,
    new THREE.ShadowMaterial({
      color: new THREE.Color(WARNA.navy),
      opacity: 0.12,
    }),
  );
  const bayanganMesh = new THREE.Mesh(bayanganGeo, bayanganMat);
  bayanganMesh.position.set(0, -1.52, 0.25);
  bayanganMesh.receiveShadow = true;
  rootGroup.add(bayanganMesh);

  let jumlahMesh = 0;
  rootGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      jumlahMesh += 1;
    }
  });

  const dispose = (): void => {
    for (const g of aset.geometries) g.dispose();
    for (const m of aset.materials) m.dispose();
    for (const t of aset.textures) t.dispose();
  };

  return {
    rootGroup,
    stopwatchGroup,
    mahkotaGroup,
    mahkotaYDasar,
    centangGroup,
    centangZDasar,
    takikMeshes,
    takikMaterials,
    percikan,
    ubinHari,
    paketGeser,
    paketGeserAsalWorld,
    paketGeserTujuanWorld,
    paketHilangKam,
    paketHilangKamYDasar,
    paketMelayang,
    petirMesh,
    petirMaterial,
    petirPosisiDasar,
    cincinDampak,
    cincinDampakMaterial,
    kilatLight,
    stopwatchHitTargets,
    jumlahMesh,
    dispose,
  };
}
