import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";

export function identitasIp(h: Pick<Headers, "get">, diVercel: boolean): string {
  const ip = diVercel ? h.get("x-vercel-forwarded-for") : null;
  if (ip && isIP(ip) === 4) return ip;
  if (ip && isIP(ip) === 6 && !ip.includes("%")) return new URL("http://[" + ip + "]").hostname;
  // Tanpa proxy tepercaya, satu kuota bersama.
  return "bersama";
}

export interface PenyimpanLaju {
  // Atomik per kunci. Nilai yang sama hanya memakai satu slot bila variasi diisi.
  ambil(kunci: string, batas: number, jendelaMs: number, variasi?: number): Promise<boolean>;
}

type Slot = { sampai: number; variasi?: number };

// shortcut: kuota bergulir hanya berlaku dalam satu proses. Ganti dengan penyimpan
// bersama yang atomik saat T-DB-01 terintegrasi, sebelum menerima data nyata.
export class LajuMemori implements PenyimpanLaju {
  private readonly ember = new Map<string, Slot[]>();
  private readonly rahasia = randomBytes(32);
  private bersihkanLagi = 0;

  constructor(private readonly sekarang = Date.now, private readonly maksKunci = 10_000) {}

  async ambil(kunci: string, batas: number, jendelaMs: number, variasi?: number) {
    const waktu = this.sekarang();
    if (waktu >= this.bersihkanLagi) {
      for (const [id, slot] of this.ember) {
        if (slot.every((s) => s.sampai <= waktu)) this.ember.delete(id);
      }
      this.bersihkanLagi = waktu + 60_000;
    }
    // Tidak menyimpan IP atau kontak mentah dalam peta.
    const id = createHmac("sha256", this.rahasia).update(kunci).digest("hex");
    const lama = this.ember.get(id);
    if (!lama && this.ember.size >= this.maksKunci) return false;
    const aktif = lama?.filter((s) => s.sampai > waktu) ?? [];
    const sama = variasi === undefined ? undefined : aktif.find((s) => s.variasi === variasi);
    if (sama) sama.sampai = waktu + jendelaMs;
    else {
      if (aktif.length >= batas) return false;
      aktif.push({ sampai: waktu + jendelaMs, variasi });
    }
    this.ember.set(id, aktif);
    return true;
  }
}
