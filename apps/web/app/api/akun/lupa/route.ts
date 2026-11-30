import { after, type NextRequest } from "next/server";
import id from "@/i18n/id.json";
import { emailSiap, kirimEmail } from "@/server/akun/email";
import { buatTokenReset, mintaResetSkema, UMUR_TOKEN_MENIT } from "@/server/akun/reset-sandi";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();
const t = id.app.lupaSandi.email;
const JAM = 3600_000;

// D-32: minta tautan atur ulang kata sandi. Jawaban selalu sama, terdaftar atau tidak (email tidak bisa ditebak),
// dan email dikirim sesudah respons (after) supaya lama respons juga tidak membocorkannya.
export const POST = (req: NextRequest) =>
  jalankan(req, async () => {
    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (!(await laju.ambil("lupa-ip/" + ip, 10, JAM / 4))) throw new Galat("TERLALU_SERING", 429);
    if (!(await laju.ambil("lupa-ip-hari/" + ip, 30, 24 * JAM))) throw new Galat("TERLALU_SERING", 429);
    const { email } = mintaResetSkema.parse(await masukan(req));
    // Di Vercel tanpa pengaturan email: beri tahu, jangan diam-diam berpura-pura terkirim.
    if (!emailSiap() && process.env.VERCEL === "1") throw new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
    // R09-02: per email (terdaftar atau tidak, jadi bukan petunjuk) agar kotak masuk korban tidak dibanjiri,
    // dan pagar harian global di bawah batas kirim Gmail (~500/hari).
    if (!(await laju.ambil("lupa/" + email, 3, JAM / 4))) throw new Galat("TERLALU_SERING", 429);
    if (!(await laju.ambil("lupa-hari/" + email, 6, 24 * JAM))) throw new Galat("TERLALU_SERING", 429);
    if (!(await laju.ambil("lupa-global", 400, 24 * JAM))) throw new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
    const token = await buatTokenReset(db(), email);
    if (token && emailSiap()) {
      // Alamat dari pengaturan tetap, bukan dari header Host permintaan (tautan palsu). Token di # tidak ikut ke server/log.
      const dasar = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://sepakat-dulu.vercel.app").replace(/\/+$/, "");
      const tautan = `${dasar}/atur-ulang-sandi#${token}`;
      after(() =>
        kirimEmail(email, t.subjek, t.isi.replace("{tautan}", tautan).replace("{m}", String(UMUR_TOKEN_MENIT))).catch((e: { code?: string; responseCode?: number }) =>
          // R09-08: hanya kode galat; pesan nodemailer bisa memuat alamat email.
          console.error("Email atur ulang sandi gagal dikirim:", e?.code ?? "galat", e?.responseCode ?? ""),
        ),
      );
    }
    return { terkirim: true };
  });
