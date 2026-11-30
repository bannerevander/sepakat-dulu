import "server-only";
import nodemailer from "nodemailer";

// D-32: email dikirim lewat Gmail milik proyek dengan "sandi aplikasi" Google. Keduanya hanya di variabel
// lingkungan (Vercel, Sensitive), tidak pernah di repo atau log. Spasi/baris baru dari salin-tempel dibuang (R09-03).
const pengaturan = () => ({ user: process.env.EMAIL_PENGIRIM?.trim() ?? "", pass: process.env.EMAIL_SANDI_APLIKASI?.replace(/\s/g, "") ?? "" });
export const emailSiap = () => {
  const { user, pass } = pengaturan();
  return !!user && !!pass;
};

export async function kirimEmail(ke: string, subjek: string, teks: string) {
  const { user, pass } = pengaturan();
  if (!user || !pass) throw new Error("EMAIL_BELUM_DIATUR");
  // R09-01: satu penerima saja; alamat tanpa koma/titik koma/sudut agar tidak dipecah jadi beberapa penerima.
  if (/[\r\n,;<>"\s]/.test(ke) || /[\r\n]/.test(subjek)) throw new Error("EMAIL_TIDAK_SAH");
  // R09-03: batas waktu pendek agar fungsi serverless tidak tertahan bila SMTP lambat.
  const kirim = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 10_000,
    dnsTimeout: 5_000,
  });
  // Teks biasa saja (tanpa HTML): tidak ada isi dari pengguna yang perlu di-escape.
  await kirim.sendMail({ from: { name: "Sepakat Dulu", address: user }, to: { name: "", address: ke }, subject: subjek, text: teks });
}
