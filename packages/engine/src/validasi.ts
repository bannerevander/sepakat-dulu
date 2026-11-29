// Validasi input ketat di batas mesin (AT-09, INV-1, INV-10, §8.2–§8.4).
import { nilaiSlotLokal, parseTanggalLokal } from "./kalender";
import {
  GalatValidasiMesin,
  type HasilValidasi,
  type InfoGalatMesin,
  type InputHitungSiap,
  type InputMesin,
  type JenisHari,
  type KebijakanLembur,
  type ProfilYurisdiksi,
  type TawaranMitraInput,
} from "./tipe";

const JENIS_HARI_SAH: ReadonlySet<JenisHari> = new Set([
  "kerja",
  "libur",
  "istirahat",
  "tidak_diketahui",
]);

function periksaBilanganBulatNonNegatif(
  nilai: number,
  field: string,
  galat: InfoGalatMesin[],
): boolean {
  if (typeof nilai !== "number" || !Number.isFinite(nilai) || !Number.isInteger(nilai)) {
    galat.push({
      kode: "JUMLAH_PECAHAN",
      field,
      pesan: `${field} harus berupa bilangan bulat.`,
    });
    return false;
  }
  if (nilai < 0) {
    galat.push({
      kode: "JUMLAH_NEGATIF",
      field,
      pesan: `${field} tidak boleh bernilai negatif (${nilai}).`,
      detail: { nilai },
    });
    return false;
  }
  return true;
}

function validasiDasarKalenderDanTahap(
  input: InputHitungSiap,
  galat: InfoGalatMesin[],
): void {
  const H = input.hari.length;
  if (H === 0) {
    galat.push({
      kode: "HORIZON_KOSONG",
      field: "hari",
      pesan: "Daftar hari kerja tidak boleh kosong.",
    });
  } else if (H > 31) {
    galat.push({
      kode: "HORIZON_TERLALU_PANJANG",
      field: "hari",
      pesan: `Horizon maksimal 31 hari, diterima ${H}.`,
      detail: { panjang: H, maks: 31 },
    });
  }

  let prevEpoch = -Infinity;
  for (let d = 0; d < H; d++) {
    const parsed = parseTanggalLokal(input.hari[d]);
    if (!parsed) {
      galat.push({
        kode: "TANGGAL_TIDAK_VALID",
        field: `hari[${d}]`,
        pesan: `Tanggal "${input.hari[d]}" tidak berformat YYYY-MM-DD yang valid.`,
        detail: { nilai: String(input.hari[d]) },
      });
    } else {
      if (parsed.hariEpoch <= prevEpoch) {
        galat.push({
          kode: "TANGGAL_TIDAK_URUT",
          field: `hari[${d}]`,
          pesan: `Tanggal pada indeks ${d} (${input.hari[d]}) harus lebih besar dari hari sebelumnya.`,
        });
      }
      prevEpoch = parsed.hariEpoch;
    }
  }

  if (input.jenisHari !== undefined) {
    if (input.jenisHari.length !== H) {
      galat.push({
        kode: "JENIS_HARI_TIDAK_COCOK",
        field: "jenisHari",
        pesan: `Panjang jenisHari (${input.jenisHari.length}) harus sama dengan panjang hari (${H}).`,
      });
    } else {
      for (let d = 0; d < H; d++) {
        if (!JENIS_HARI_SAH.has(input.jenisHari[d])) {
          galat.push({
            kode: "JENIS_HARI_TIDAK_COCOK",
            field: `jenisHari[${d}]`,
            pesan: `Jenis hari "${String(input.jenisHari[d])}" tidak dikenali.`,
          });
        }
      }
    }
  }

  const S = input.tahap.length;
  if (S < 1 || S > 5) {
    galat.push({
      kode: "TAHAP_TIDAK_VALID",
      field: "tahap",
      pesan: `Jumlah tahap harus 1 sampai 5, diterima ${S}.`,
      detail: { jumlah: S },
    });
  } else {
    const kunciTerlihat = new Set<string>();
    for (let s = 0; s < S; s++) {
      const t = input.tahap[s];
      if (!t.kunci || t.kunci.trim().length === 0) {
        galat.push({
          kode: "TAHAP_TIDAK_VALID",
          field: `tahap[${s}].kunci`,
          pesan: `Kunci tahap indeks ${s} tidak boleh kosong.`,
        });
      } else if (kunciTerlihat.has(t.kunci)) {
        galat.push({
          kode: "TAHAP_DUPLIKAT",
          field: `tahap[${s}].kunci`,
          pesan: `Kunci tahap "${t.kunci}" duplikat.`,
          detail: { kunci: t.kunci },
        });
      } else {
        kunciTerlihat.add(t.kunci);
      }

      if (t.lagHari !== 0 && t.lagHari !== 1) {
        galat.push({
          kode: "LAG_TIDAK_VALID",
          field: `tahap[${s}].lagHari`,
          pesan: `lagHari tahap "${t.kunci}" harus 0 atau 1.`,
        });
      }
    }

    if (input.tahap[0].lagHari !== 0) {
      galat.push({
        kode: "LAG_TAHAP_PERTAMA_BUKAN_NOL",
        field: "tahap[0].lagHari",
        pesan: "Tahap pertama wajib memiliki lagHari = 0 (§8.3).",
      });
    }
  }

  // Validasi matriks bebas (boleh null untuk tidak_diketahui; boleh negatif karena benturan lama)
  if (input.bebas.length !== S) {
    galat.push({
      kode: "DIMENSI_BEBAS_TIDAK_COCOK",
      field: "bebas",
      pesan: `Jumlah baris bebas (${input.bebas.length}) harus sama dengan jumlah tahap (${S}).`,
    });
  } else {
    for (let s = 0; s < S; s++) {
      const baris = input.bebas[s];
      if (!Array.isArray(baris) || baris.length !== H) {
        galat.push({
          kode: "DIMENSI_BEBAS_TIDAK_COCOK",
          field: `bebas[${s}]`,
          pesan: `Panjang bebas[${s}] harus sama dengan jumlah hari (${H}).`,
        });
      } else {
        for (let d = 0; d < H; d++) {
          const val = baris[d];
          if (val !== null && (typeof val !== "number" || !Number.isFinite(val) || !Number.isInteger(val))) {
            galat.push({
              kode: "JUMLAH_PECAHAN",
              field: `bebas[${s}][${d}]`,
              pesan: `Kapasitas bebas[${s}][${d}] harus bilangan bulat atau null.`,
            });
          }
        }
      }
    }
  }

  if (input.ekstra !== undefined) {
    if (input.ekstra.length !== S) {
      galat.push({
        kode: "DIMENSI_EKSTRA_TIDAK_COCOK",
        field: "ekstra",
        pesan: `Jumlah baris ekstra (${input.ekstra.length}) harus sama dengan jumlah tahap (${S}).`,
      });
    } else {
      for (let s = 0; s < S; s++) {
        const baris = input.ekstra[s];
        if (!Array.isArray(baris) || baris.length !== H) {
          galat.push({
            kode: "DIMENSI_EKSTRA_TIDAK_COCOK",
            field: `ekstra[${s}]`,
            pesan: `Panjang ekstra[${s}] harus sama dengan jumlah hari (${H}).`,
          });
        } else {
          for (let d = 0; d < H; d++) {
            periksaBilanganBulatNonNegatif(baris[d], `ekstra[${s}][${d}]`, galat);
          }
        }
      }
    }
  }

  const sisaValid = periksaBilanganBulatNonNegatif(input.sisaSerah, "sisaSerah", galat);
  const stokValid = periksaBilanganBulatNonNegatif(input.stokJadi, "stokJadi", galat);
  if (sisaValid && stokValid && input.stokJadi > input.sisaSerah) {
    galat.push({
      kode: "STOK_MELEBIHI_SISA_SERAH",
      field: "stokJadi",
      pesan: `Stok jadi (${input.stokJadi}) tidak boleh melebihi sisa serah (${input.sisaSerah}).`,
      detail: { stokJadi: input.stokJadi, sisaSerah: input.sisaSerah },
    });
  }

  if (
    typeof input.mulaiProduksi !== "number" ||
    !Number.isInteger(input.mulaiProduksi) ||
    input.mulaiProduksi < 0 ||
    (H > 0 && input.mulaiProduksi >= H)
  ) {
    galat.push({
      kode: "MULAI_PRODUKSI_TIDAK_VALID",
      field: "mulaiProduksi",
      pesan: `Indeks mulaiProduksi (${input.mulaiProduksi}) di luar rentang 0..${Math.max(0, H - 1)}.`,
    });
  }
}

function validasiKebijakanLembur(
  kebijakan: KebijakanLembur,
  indeks: number,
  H: number,
  galat: InfoGalatMesin[],
): void {
  const prefiks = `tuasL4.kebijakan[${indeks}]`;
  if (!kebijakan.kunciTahap || kebijakan.kunciTahap.trim().length === 0) {
    galat.push({
      kode: "KEBIJAKAN_LEMBUR_TIDAK_VALID",
      field: `${prefiks}.kunciTahap`,
      pesan: "kunciTahap kebijakan lembur tidak boleh kosong.",
    });
  }
  if (
    typeof kebijakan.unitPerJam !== "number" ||
    !Number.isFinite(kebijakan.unitPerJam) ||
    kebijakan.unitPerJam < 0
  ) {
    galat.push({
      kode: "KEBIJAKAN_LEMBUR_TIDAK_VALID",
      field: `${prefiks}.unitPerJam`,
      pesan: `unitPerJam (${kebijakan.unitPerJam}) harus angka >= 0.`,
    });
  }
  periksaBilanganBulatNonNegatif(kebijakan.jamPerHari, `${prefiks}.jamPerHari`, galat);
  periksaBilanganBulatNonNegatif(kebijakan.jamPerMinggu, `${prefiks}.jamPerMinggu`, galat);
  periksaBilanganBulatNonNegatif(kebijakan.tarifJamPertama, `${prefiks}.tarifJamPertama`, galat);
  periksaBilanganBulatNonNegatif(
    kebijakan.tarifJamBerikutnya,
    `${prefiks}.tarifJamBerikutnya`,
    galat,
  );

  const cekArrayJam = (arr: number[] | undefined, nama: string, wajib: boolean): void => {
    if (arr === undefined) {
      if (wajib) {
        galat.push({
          kode: "KEBIJAKAN_LEMBUR_TIDAK_VALID",
          field: `${prefiks}.${nama}`,
          pesan: `${nama} wajib diisi.`,
        });
      }
      return;
    }
    if (arr.length !== H) {
      galat.push({
        kode: "KEBIJAKAN_LEMBUR_TIDAK_VALID",
        field: `${prefiks}.${nama}`,
        pesan: `Panjang ${nama} (${arr.length}) harus sama dengan jumlah hari (${H}).`,
      });
      return;
    }
    for (let d = 0; d < H; d++) {
      periksaBilanganBulatNonNegatif(arr[d], `${prefiks}.${nama}[${d}]`, galat);
    }
  };

  cekArrayJam(kebijakan.sisaJamHari, "sisaJamHari", true);
  cekArrayJam(kebijakan.sisaJamMinggu, "sisaJamMinggu", true);
  cekArrayJam(kebijakan.jamTerpakaiHari, "jamTerpakaiHari", false);
  cekArrayJam(kebijakan.sisaJamBulan, "sisaJamBulan", false);
  cekArrayJam(kebijakan.sisaJamKuartal, "sisaJamKuartal", false);
  cekArrayJam(kebijakan.sisaJamTahun, "sisaJamTahun", false);
}

function validasiProfilYurisdiksi(
  profil: ProfilYurisdiksi,
  galat: InfoGalatMesin[],
): void {
  const cekBatas = (nilai: number | null, nama: string): void => {
    if (nilai === null) return;
    if (!Number.isInteger(nilai) || nilai < 0) {
      galat.push({
        kode: "PROFIL_YURISDIKSI_TIDAK_VALID",
        field: `profilYurisdiksi.batasLembur.${nama}`,
        pesan: `Batas lembur yurisdiksi ${nama} harus bilangan bulat >= 0 atau null.`,
      });
    }
  };
  cekBatas(profil.batasLembur.hari, "hari");
  cekBatas(profil.batasLembur.minggu, "minggu");
  cekBatas(profil.batasLembur.bulan, "bulan");
  cekBatas(profil.batasLembur.kuartal, "kuartal");
  cekBatas(profil.batasLembur.tahun, "tahun");
}

function validasiTawaranMitra(
  tawaran: TawaranMitraInput,
  indeks: number,
  galat: InfoGalatMesin[],
): void {
  const prefiks = `tawaranMitra[${indeks}]`;
  if (!tawaran || typeof tawaran !== "object") {
    galat.push({
      kode: "TAWARAN_MITRA_TIDAK_VALID",
      field: prefiks,
      pesan: `${prefiks} harus berupa objek tawaran mitra yang valid.`,
    });
    return;
  }
  if (typeof tawaran.id !== "string" || tawaran.id.trim().length === 0) {
    galat.push({
      kode: "TAWARAN_MITRA_TIDAK_VALID",
      field: `${prefiks}.id`,
      pesan: `${prefiks}.id tidak boleh kosong.`,
    });
  }
  if (typeof tawaran.nama !== "string" || tawaran.nama.trim().length === 0) {
    galat.push({
      kode: "TAWARAN_MITRA_TIDAK_VALID",
      field: `${prefiks}.nama`,
      pesan: `${prefiks}.nama tidak boleh kosong.`,
    });
  }
  periksaBilanganBulatNonNegatif(tawaran.jumlah, `${prefiks}.jumlah`, galat);
  if (!parseTanggalLokal(tawaran.tanggalSiap)) {
    galat.push({
      kode: "TANGGAL_TIDAK_VALID",
      field: `${prefiks}.tanggalSiap`,
      pesan: `Tanggal siap mitra "${String(tawaran.tanggalSiap)}" tidak berformat YYYY-MM-DD yang valid.`,
    });
  }
  if (
    tawaran.batasSiap !== "sebelum_produksi" &&
    tawaran.batasSiap !== "setelah_produksi"
  ) {
    galat.push({
      kode: "TAWARAN_MITRA_TIDAK_VALID",
      field: `${prefiks}.batasSiap`,
      pesan: `${prefiks}.batasSiap harus "sebelum_produksi" atau "setelah_produksi".`,
    });
  }
  periksaBilanganBulatNonNegatif(
    tawaran.hargaPerUnit,
    `${prefiks}.hargaPerUnit`,
    galat,
  );
}

/** Menghitung sisa serah = jumlahTotal - jumlahTerserah dengan validasi ketat (FR-ORD-01, AT-07). */
export function hitungSisaSerah(
  jumlahTotal: number,
  jumlahTerserah: number,
): number {
  const galat: InfoGalatMesin[] = [];
  const totalValid = periksaBilanganBulatNonNegatif(jumlahTotal, "jumlahTotal", galat);
  const terserahValid = periksaBilanganBulatNonNegatif(
    jumlahTerserah,
    "jumlahTerserah",
    galat,
  );
  if (totalValid && terserahValid && jumlahTerserah > jumlahTotal) {
    galat.push({
      kode: "STOK_MELEBIHI_SISA_SERAH",
      field: "jumlahTerserah",
      pesan: `Jumlah sudah diserahkan (${jumlahTerserah}) tidak boleh melebihi jumlah total (${jumlahTotal}).`,
      detail: { jumlahTerserah, jumlahTotal },
    });
  }
  if (galat.length > 0) {
    throw new GalatValidasiMesin(galat);
  }
  return jumlahTotal - jumlahTerserah;
}

/** Validasi non-throwing untuk input `hitungSiap`. */
export function validasiInputHitungSiap(input: InputHitungSiap): HasilValidasi {
  const galat: InfoGalatMesin[] = [];
  validasiDasarKalenderDanTahap(input, galat);
  return galat.length === 0 ? { valid: true } : { valid: false, galat };
}

/** Validasi non-throwing untuk input lengkap `ujiJanji` dan `cariJalanAman` (AT-09, INV-1, INV-10). */
export function validasiInputMesin(input: InputMesin): HasilValidasi {
  const galat: InfoGalatMesin[] = [];
  const H = input.hari.length;

  if (!parseTanggalLokal(input.hariIni)) {
    galat.push({
      kode: "TANGGAL_TIDAK_VALID",
      field: "hariIni",
      pesan: `Tanggal hariIni "${String(input.hariIni)}" tidak berformat YYYY-MM-DD yang valid.`,
    });
  }

  validasiDasarKalenderDanTahap(input, galat);

  // Batch b >= 1
  if (
    typeof input.kelipatanBatch !== "number" ||
    !Number.isInteger(input.kelipatanBatch) ||
    input.kelipatanBatch < 1
  ) {
    galat.push({
      kode: "BATCH_TIDAK_VALID",
      field: "kelipatanBatch",
      pesan: `Kelipatan batch harus bilangan bulat >= 1, diterima ${input.kelipatanBatch}.`,
    });
  }

  // Gamma = 1 (MVP)
  if (input.gamma !== 1) {
    galat.push({
      kode: "GAMMA_TIDAK_VALID",
      field: "gamma",
      pesan: `Gamma MVP harus bernilai 1, diterima ${String(input.gamma)}.`,
    });
  }

  // Delta >= 0 integer
  for (const [kunci, nilai] of Object.entries(input.delta)) {
    periksaBilanganBulatNonNegatif(nilai, `delta.${kunci}`, galat);
  }

  // Minimum wajib
  if (input.minimumWajib !== null) {
    const minValid = periksaBilanganBulatNonNegatif(
      input.minimumWajib,
      "minimumWajib",
      galat,
    );
    if (
      minValid &&
      Number.isInteger(input.sisaSerah) &&
      input.minimumWajib > input.sisaSerah
    ) {
      galat.push({
        kode: "MINIMUM_WAJIB_TIDAK_VALID",
        field: "minimumWajib",
        pesan: `Minimum wajib (${input.minimumWajib}) tidak boleh melebihi sisa serah (${input.sisaSerah}).`,
        detail: { minimumWajib: input.minimumWajib, sisaSerah: input.sisaSerah },
      });
    }
  }

  // Tenggat (1..2)
  const M = input.tenggat.length;
  if (M === 0) {
    galat.push({
      kode: "TENGGAT_KOSONG",
      field: "tenggat",
      pesan: "Minimal harus ada 1 tenggat.",
    });
  } else if (M > 2) {
    galat.push({
      kode: "TENGGAT_TERLALU_BANYAK",
      field: "tenggat",
      pesan: `MVP mendukung maksimal 2 tenggat, diterima ${M}.`,
      detail: { jumlah: M, maks: 2 },
    });
  } else {
    let totalTenggat = 0;
    let semuaTenggatValid = true;
    const slotTerlihat = new Set<number>();

    for (let i = 0; i < M; i++) {
      const t = input.tenggat[i];
      if (!Number.isInteger(t.hari) || t.hari < 0 || (H > 0 && t.hari >= H)) {
        galat.push({
          kode: "TENGGAT_HARI_TIDAK_VALID",
          field: `tenggat[${i}].hari`,
          pesan: `Hari tenggat[${i}] (${t.hari}) di luar horizon 0..${Math.max(0, H - 1)}.`,
        });
        semuaTenggatValid = false;
      }
      if (t.batas !== "sebelum_produksi" && t.batas !== "setelah_produksi") {
        galat.push({
          kode: "TENGGAT_HARI_TIDAK_VALID",
          field: `tenggat[${i}].batas`,
          pesan: `Batas tenggat[${i}] harus "sebelum_produksi" atau "setelah_produksi".`,
        });
        semuaTenggatValid = false;
      }
      const jumlahValid = periksaBilanganBulatNonNegatif(
        t.jumlah,
        `tenggat[${i}].jumlah`,
        galat,
      );
      if (jumlahValid && t.jumlah === 0) {
        galat.push({
          kode: "TENGGAT_JUMLAH_TIDAK_POSITIF",
          field: `tenggat[${i}].jumlah`,
          pesan: `Jumlah tenggat[${i}] harus lebih besar dari 0.`,
        });
        semuaTenggatValid = false;
      } else if (!jumlahValid) {
        semuaTenggatValid = false;
      } else {
        totalTenggat += t.jumlah;
      }

      if (semuaTenggatValid) {
        const slot = nilaiSlotLokal(t.hari, t.batas);
        if (slotTerlihat.has(slot)) {
          galat.push({
            kode: "TENGGAT_SLOT_SAMA",
            field: `tenggat[${i}]`,
            pesan: "Dua tenggat tidak boleh berada pada hari dan slot yang sama.",
          });
        }
        slotTerlihat.add(slot);
      }
    }

    if (semuaTenggatValid && Number.isInteger(input.sisaSerah) && input.sisaSerah >= 0) {
      if (totalTenggat !== input.sisaSerah) {
        galat.push({
          kode: "TOTAL_TENGGAT_TIDAK_COCOK",
          field: "tenggat",
          pesan: `Jumlah seluruh tenggat (${totalTenggat}) harus sama dengan sisa serah (${input.sisaSerah}).`,
          detail: { totalTenggat, sisaSerah: input.sisaSerah },
        });
      }

      // AT-09 & INV-10: semua tenggat KECUALI terakhir (setelah diurutkan slot) wajib kelipatan batch
      if (Number.isInteger(input.kelipatanBatch) && input.kelipatanBatch >= 1) {
        const terurut = input.tenggat
          .map((t, idx) => ({ t, idx }))
          .sort(
            (a, b) =>
              nilaiSlotLokal(a.t.hari, a.t.batas) -
              nilaiSlotLokal(b.t.hari, b.t.batas),
          );
        for (let k = 0; k < terurut.length - 1; k++) {
          const item = terurut[k];
          if (item.t.jumlah % input.kelipatanBatch !== 0) {
            galat.push({
              kode: "TENGGAT_BUKAN_KELIPATAN_BATCH",
              field: `tenggat[${item.idx}].jumlah`,
              pesan: `Jumlah tenggat sebelum terakhir (${item.t.jumlah}) harus kelipatan batch (${input.kelipatanBatch}).`,
              detail: {
                jumlah: item.t.jumlah,
                kelipatanBatch: input.kelipatanBatch,
              },
            });
          }
        }
      }
    }
  }

  // Profil yurisdiksi opsional
  if (input.profilYurisdiksi !== undefined) {
    validasiProfilYurisdiksi(input.profilYurisdiksi, galat);
  }

  // Tawaran mitra opsional (FR-NET-00, §8.5 L6)
  if (input.tawaranMitra !== undefined) {
    if (!Array.isArray(input.tawaranMitra)) {
      galat.push({
        kode: "TAWARAN_MITRA_TIDAK_VALID",
        field: "tawaranMitra",
        pesan: "tawaranMitra harus berupa daftar tawaran.",
      });
    } else {
      for (let i = 0; i < input.tawaranMitra.length; i++) {
        validasiTawaranMitra(input.tawaranMitra[i], i, galat);
      }
    }
  }

  // Konfigurasi tuas
  for (let i = 0; i < input.tuasDiizinkan.length; i++) {
    const tuas = input.tuasDiizinkan[i];
    switch (tuas.kode) {
      case "L1":
        if (tuas.biayaSerahKedua !== undefined) {
          periksaBilanganBulatNonNegatif(
            tuas.biayaSerahKedua,
            `tuasDiizinkan[${i}].biayaSerahKedua`,
            galat,
          );
        }
        if (tuas.tenggatKedua !== undefined) {
          if (
            !Number.isInteger(tuas.tenggatKedua.hari) ||
            tuas.tenggatKedua.hari < 0 ||
            (H > 0 && tuas.tenggatKedua.hari >= H)
          ) {
            galat.push({
              kode: "TUAS_TIDAK_VALID",
              field: `tuasDiizinkan[${i}].tenggatKedua.hari`,
              pesan: "Hari tenggatKedua untuk L1 berada di luar horizon.",
            });
          }
        }
        break;
      case "L2":
        if (
          tuas.batasTanggalPalingAwal !== undefined &&
          !parseTanggalLokal(tuas.batasTanggalPalingAwal)
        ) {
          galat.push({
            kode: "TANGGAL_TIDAK_VALID",
            field: `tuasDiizinkan[${i}].batasTanggalPalingAwal`,
            pesan: "batasTanggalPalingAwal untuk L2 tidak berformat YYYY-MM-DD.",
          });
        }
        break;
      case "L3":
        if (
          !Number.isInteger(tuas.indeksTenggat) ||
          tuas.indeksTenggat < 0 ||
          (M > 0 && tuas.indeksTenggat >= M)
        ) {
          galat.push({
            kode: "TUAS_TIDAK_VALID",
            field: `tuasDiizinkan[${i}].indeksTenggat`,
            pesan: `indeksTenggat L3 (${tuas.indeksTenggat}) di luar rentang tenggat.`,
          });
        }
        if (
          tuas.maksSlot !== undefined &&
          (!Number.isInteger(tuas.maksSlot) || tuas.maksSlot < 1)
        ) {
          galat.push({
            kode: "TUAS_TIDAK_VALID",
            field: `tuasDiizinkan[${i}].maksSlot`,
            pesan: "maksSlot untuk L3 harus bilangan bulat >= 1.",
          });
        }
        break;
      case "L4":
        for (let k = 0; k < tuas.kebijakan.length; k++) {
          validasiKebijakanLembur(tuas.kebijakan[k], k, H, galat);
        }
        break;
    }
  }

  return galat.length === 0 ? { valid: true } : { valid: false, galat };
}

export function pastikanValidInputHitungSiap(input: InputHitungSiap): void {
  const hasil = validasiInputHitungSiap(input);
  if (!hasil.valid) {
    throw new GalatValidasiMesin(hasil.galat);
  }
}

export function pastikanValidInputMesin(input: InputMesin): void {
  const hasil = validasiInputMesin(input);
  if (!hasil.valid) {
    throw new GalatValidasiMesin(hasil.galat);
  }
}
