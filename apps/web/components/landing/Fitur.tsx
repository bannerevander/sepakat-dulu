import type { ReactNode } from "react";
import { ArrowRight, BadgeCheck, CircleCheck, CircleDashed, ClockPlus, Handshake, ReceiptText, ShieldCheck, Smartphone, Users } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Reveal } from "./Reveal";

const t = id.fitur;

// samping: kartu lebar menaruh ilustrasi di kanan teks (sm+) agar tidak menyisakan ruang kosong.
function Kartu({ ikon, nama, isi, className = "", children, delay = 0, samping = false }: { ikon: ReactNode; nama: string; isi: string; className?: string; children?: ReactNode; delay?: number; samping?: boolean }) {
  return (
    <Reveal delay={delay} className={className}>
      <article className={`group h-full overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface transition-[border-color,box-shadow] duration-300 hover:border-indigo-200 hover:shadow-[0_18px_40px_-28px_rgb(33_53_136/0.45)] ${samping ? "flex flex-col sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,340px)]" : "flex flex-col"}`}>
        <div className={`p-6 pb-0 ${samping ? "sm:pb-6" : ""}`}>
          <span className="grid size-10 place-items-center rounded-xl bg-tint text-primary">{ikon}</span>
          <h3 className="mt-4 text-[19px] font-bold tracking-[-0.01em]">{nama}</h3>
          <p className="mt-2 max-w-[32rem] text-[15px] leading-[1.6] text-muted">{isi}</p>
        </div>
        {children && <div className={`mt-auto p-6 pt-6 ${samping ? "sm:mt-0 sm:self-center sm:pl-0" : ""}`}>{children}</div>}
      </article>
    </Reveal>
  );
}

export function Fitur() {
  return (
    <section id="fitur" aria-labelledby="judul-fitur" className="scroll-mt-20 border-b border-line bg-background">
      <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-28">
        <Judul id="judul-fitur" eyebrow={t.eyebrow} judul={t.judul} />
        <div className="mt-12 grid gap-4 lg:grid-cols-6">
          <Kartu className="lg:col-span-4" ikon={<ClockPlus className="size-5" aria-hidden />} nama={t.item.lembur.nama} isi={t.item.lembur.isi}>
            <div className="rounded-2xl border border-line bg-background p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[13px]">
                <span className="font-semibold text-foreground">{t.item.lembur.meter}</span>
                <span className="num font-bold text-foreground">
                  2 <span className="font-medium text-muted">{t.item.lembur.batas}</span>
                </span>
              </div>
              <div aria-hidden className="mt-3 grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    style={{ transitionDelay: `${i * 35}ms` }}
                    className={`h-2.5 rounded-full transition-colors duration-300 ${
                      i < 2 ? "bg-primary" : "bg-line group-hover:bg-indigo-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </Kartu>

          <Kartu className="lg:col-span-2" delay={80} ikon={<Users className="size-5" aria-hidden />} nama={t.item.gerbang.nama} isi={t.item.gerbang.isi}>
            <div className="grid gap-2">
              <div className="relative h-9">
                <span className="absolute inset-0 flex items-center gap-2 rounded-lg bg-sunken px-3 text-[12px] font-medium text-[var(--status-ditahan-fg)] transition-opacity duration-300 group-hover:opacity-0">
                  <CircleDashed className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t.item.gerbang.alasan}</span>
                </span>
                <span className="absolute inset-0 flex items-center gap-2 rounded-lg border border-aman-line bg-aman-bg px-3 text-[12px] font-semibold text-aman opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <BadgeCheck className="size-4 shrink-0 text-aman-icon" aria-hidden />
                  {t.item.gerbang.sah}
                </span>
              </div>
              <span className="flex h-11 items-center justify-center rounded-xl bg-sunken text-[14px] font-semibold text-disabled transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-fg">
                {t.item.gerbang.tombol}
              </span>
            </div>
          </Kartu>

          <Kartu className="lg:col-span-2" delay={0} ikon={<Smartphone className="size-5" aria-hidden />} nama={t.item.pembeli.nama} isi={t.item.pembeli.isi}>
            <div className="mx-auto w-full max-w-[240px] rounded-[22px] border border-line-strong bg-background p-3 transition-transform duration-300 group-hover:-translate-y-1">
              <div className="rounded-xl border-2 border-primary bg-surface p-3">
                <div className="flex items-center justify-between">
                  <b className="text-[13px]">{t.item.pembeli.pilihan}</b>
                  <span className="inline-flex items-center gap-1 rounded-full border border-aman-line bg-aman-bg px-2 text-[11px] font-semibold leading-5 text-aman">
                    <ShieldCheck className="size-3 text-aman-icon" aria-hidden />
                    {t.item.pembeli.aman}
                  </span>
                </div>
                <p className="num mt-1.5 text-[12px] text-muted">{t.item.pembeli.jadwal}</p>
              </div>
              <span className="mt-2 flex h-9 items-center justify-center rounded-lg bg-primary text-[12px] font-semibold text-primary-fg">{t.item.pembeli.kirim}</span>
            </div>
          </Kartu>

          <Kartu className="lg:col-span-4" delay={80} samping ikon={<ReceiptText className="size-5" aria-hidden />} nama={t.item.bukti.nama} isi={t.item.bukti.isi}>
            <div className="w-full max-w-[360px] overflow-hidden rounded-2xl border-[1.5px] border-primary bg-surface shadow-[var(--shadow-cap)] transition-transform duration-300 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5">
              <div className="flex items-center gap-2 border-b border-aman-line bg-aman-bg px-4 py-2.5 text-[14px] font-bold text-aman">
                <ShieldCheck className="size-5 text-aman-icon" aria-hidden />
                {t.item.bukti.utuh}
              </div>
              <div className="num grid gap-2 px-4 py-3 text-[13px]">
                {t.item.bukti.baris.map(([w, j]) => (
                  <div key={w} className="flex justify-between"><span className="text-muted">{w}</span><b>{j}</b></div>
                ))}
                <div className="flex items-center justify-between"><span className="text-muted">{t.item.bukti.sidik}</span><span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">7F3A9C21</span></div>
                <div className="flex items-center gap-1.5 font-semibold text-aman"><CircleCheck className="size-4 text-aman-icon" aria-hidden />{t.item.bukti.periksa}</div>
              </div>
            </div>
          </Kartu>

          <Kartu className="lg:col-span-3" ikon={<Handshake className="size-5" aria-hidden />} nama={t.item.mitra.nama} isi={t.item.mitra.isi}>
            <div className="num flex flex-wrap items-center gap-2 text-[13px] font-semibold">
              <span className="rounded-full border border-line bg-background px-3 py-1.5">{t.item.mitra.anda}</span>
              <ArrowRight className="size-4 text-muted transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
              <span className="rounded-full border border-jingga-200 bg-accent-tint px-3 py-1.5 text-accent-fg">{t.item.mitra.mitra}</span>
            </div>
          </Kartu>

          <Kartu className="lg:col-span-3" delay={80} ikon={<ShieldCheck className="size-5" aria-hidden />} nama={t.item.lain.nama} isi={t.item.lain.isi}>
            <p className="num flex items-baseline gap-2">
              <span className="font-display text-[44px] leading-none tracking-[-0.03em] text-navy">100%</span>
              <span className="text-[13px] font-medium text-muted">{t.item.lain.label}</span>
            </p>
          </Kartu>
        </div>
      </div>
    </section>
  );
}
