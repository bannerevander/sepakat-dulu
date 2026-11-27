import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { db } from "@/server/db";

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

function slotBaru(lama: Slot[], waktu: number, batas: number, jendelaMs: number, variasi?: number) {
  const aktif = lama.filter((s) => s.sampai > waktu);
  const indeks = variasi === undefined ? -1 : aktif.findIndex((s) => s.variasi === variasi);
  const slot = { sampai: waktu + jendelaMs, variasi };
  if (indeks !== -1) aktif[indeks] = slot;
  else if (aktif.length < batas) aktif.push(slot);
  else return null;
  return aktif;
}

export function tandaLaju(tujuan: "kuota" | "kotak-masuk" | "sesi-demo" | "akun", isi: string): string {
  const rahasia = process.env.RATE_LIMIT_SECRET;
  if (!rahasia || Buffer.byteLength(rahasia) < 32) throw new Error("RATE_LIMIT_SECRET belum diatur");
  return createHmac("sha256", rahasia).update(tujuan + "\0" + isi).digest("hex");
}

export class LajuDb implements PenyimpanLaju {
  async ambil(kunci: string, batas: number, jendelaMs: number, variasi?: number) {
    const id = tandaLaju("kuota", kunci);
    return db().begin(async (sql) => {
      // Upsert mengunci kunci yang sama sejak pembacaan slot hingga transaksi selesai.
      const [{ slot, waktu }] = await sql<{ slot: Slot[]; waktu: number }[]>`
        insert into public.batas_laju as laju (kunci) values (${id})
        on conflict (kunci) do update set slot = laju.slot
        returning laju.slot, floor(extract(epoch from clock_timestamp()) * 1000)::double precision as waktu
      `;
      const aktif = slotBaru(slot, waktu, batas, jendelaMs, variasi);
      if (aktif) {
        const kedaluwarsa = new Date(Math.max(...aktif.map((s) => s.sampai)));
        await sql`
          update public.batas_laju
          set slot = ${sql.json(aktif)}, kedaluwarsa_pada = ${kedaluwarsa}
          where kunci = ${id}
        `;
      }
      // Batasi kerja per permintaan dan biarkan transaksi lain mengurus baris yang terkunci.
      await sql`
        delete from public.batas_laju where kunci in (
          select kunci from public.batas_laju
          where kedaluwarsa_pada <= statement_timestamp() and kunci <> ${id}
          order by kedaluwarsa_pada limit 100 for update skip locked
        )
      `;
      return aktif !== null;
    });
  }
}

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
    const aktif = slotBaru(lama ?? [], waktu, batas, jendelaMs, variasi);
    if (!aktif) return false;
    this.ember.set(id, aktif);
    return true;
  }
}
