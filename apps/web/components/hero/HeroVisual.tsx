"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  CircleCheck,
  CloudLightning,
  Hourglass,
  Lock,
  Pause,
  Play,
  ReceiptText,
  Route,
  ShieldCheck,
  TriangleExclamationPoint,
} from "lucide-react";
import id from "@/i18n/id.json";
import { LOGO_SVG } from "./logo-svg";
import { muatAdegan } from "./scene-loader";
import type { FaseHero, HeroSceneHandle } from "./types";

const t = id.hero;
// Jadwal sama dengan adegan 3D; dipakai bila adegan tidak tersedia (tanpa WebGL) agar kartu tetap bercerita.
const JADWAL: [number, FaseHero][] = [
  [0, "uji"],
  [1200, "apes"],
  [2600, "cari"],
  [4200, "kunci"],
  [5400, "diam"],
];
const SIKLUS = 9000;

const GAYA_FASE: Record<FaseHero, { teks: string; ikon: typeof Hourglass; kelas: string }> = {
  uji: { teks: t.fase.uji, ikon: Hourglass, kelas: "bg-tint text-tint-fg border-indigo-200" },
  apes: { teks: t.fase.apes, ikon: TriangleExclamationPoint, kelas: "bg-rawan-bg text-rawan border-rawan-line" },
  cari: { teks: t.fase.cari, ikon: Route, kelas: "bg-tint text-tint-fg border-indigo-200" },
  kunci: { teks: t.fase.kunci, ikon: Lock, kelas: "bg-aman-bg text-aman border-aman-line" },
  diam: { teks: t.fase.kunci, ikon: Lock, kelas: "bg-aman-bg text-aman border-aman-line" },
};

const MQ = "(prefers-reduced-motion: reduce)";
const langganan = (cb: () => void) => {
  const mq = window.matchMedia(MQ);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
// Server merender keadaan tanpa gerak; klien mengikuti preferensi sistem.
const useReducedMotion = () =>
  useSyncExternalStore(langganan, () => window.matchMedia(MQ).matches, () => false);

export function HeroVisual() {
  const wadah = useRef<HTMLDivElement>(null);
  const kanvas = useRef<HTMLCanvasElement>(null);
  const adegan = useRef<HeroSceneHandle | null>(null);
  const rm = useReducedMotion();
  const [fase, setFase] = useState<FaseHero>("kunci");
  const [mode3d, setMode3d] = useState(false);
  const [jeda, setJeda] = useState(false);
  const [terlihat, setTerlihat] = useState(true);
  const [putaran, setPutaran] = useState(0);
  const berjalan = !rm && !jeda && terlihat;

  // Adegan 3D: dimuat setelah halaman tampil, gagal dengan anggun ke logo vektor.
  useEffect(() => {
    let batal = false;
    const c = kanvas.current;
    if (!c) return;
    // Label hari digambar di kanvas, jadi tunggu font siap dulu.
    Promise.all([muatAdegan(), document.fonts.ready])
      .then(([mod]) => {
        if (batal || !mod) return;
        try {
          const fontFamily = getComputedStyle(document.body).fontFamily;
          const h = mod.createHeroScene(c, { reducedMotion: rm, fontFamily, onFase: setFase });
          const r = c.getBoundingClientRect();
          h.resize(r.width, r.height);
          adegan.current = h;
          setMode3d(true);
        } catch {
          setMode3d(false);
        }
      })
      .catch(() => setMode3d(false));
    return () => {
      batal = true;
      adegan.current?.dispose();
      adegan.current = null;
    };
  }, [rm]);

  // Fase cadangan berbasis waktu bila tidak ada adegan 3D.
  useEffect(() => {
    if (mode3d || !berjalan) return;
    const mulai = performance.now();
    let raf = 0;
    const tik = () => {
      const t0 = (performance.now() - mulai) % SIKLUS;
      let f: FaseHero = "uji";
      for (const [ms, nama] of JADWAL) if (t0 >= ms) f = nama;
      setFase((lama) => (lama === f ? lama : f));
      raf = requestAnimationFrame(tik);
    };
    raf = requestAnimationFrame(tik);
    return () => cancelAnimationFrame(raf);
  }, [mode3d, berjalan, rm, putaran]);

  // Hentikan saat keluar layar atau tab tersembunyi (hemat baterai HP).
  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setTerlihat(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    const vis = () => setTerlihat(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  useEffect(() => {
    const h = adegan.current;
    if (!h) return;
    if (berjalan) h.play();
    else h.pause();
  }, [berjalan, mode3d]);

  useEffect(() => {
    const c = kanvas.current;
    if (!c || !mode3d) return;
    const ro = new ResizeObserver(([e]) => adegan.current?.resize(e.contentRect.width, e.contentRect.height));
    ro.observe(c);
    return () => ro.disconnect();
  }, [mode3d]);

  const gerak = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (rm || e.pointerType === "touch") return;
      const r = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      e.currentTarget.style.setProperty("--px", x.toFixed(3));
      e.currentTarget.style.setProperty("--py", y.toFixed(3));
      adegan.current?.setPointer(x, y);
    },
    [rm],
  );
  const keluar = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--px", "0");
    e.currentTarget.style.setProperty("--py", "0");
    adegan.current?.setPointer(0, 0);
  }, []);

  const ulangi = () => {
    if (rm) return;
    if (adegan.current) adegan.current.trigger();
    else setPutaran((p) => p + 1);
    setJeda(false);
  };

  const faseTampil: FaseHero = rm ? "kunci" : fase;
  const g = GAYA_FASE[faseTampil];
  const Ikon = g.ikon;
  const sudahKunci = faseTampil === "kunci" || faseTampil === "diam";

  return (
    <div
      ref={wadah}
      onPointerMove={gerak}
      onPointerLeave={keluar}
      className="hero-visual relative order-first mx-auto w-full max-w-[620px] lg:order-none lg:aspect-square"
    >
      <p className="sr-only">{t.deskripsiVisual}</p>

      {/* HP: pola "visual di atas" (gaya Duolingo/Revolut) — adegan tampil pertama, satu pil status melayang
          menggantikan kartu-kartu. sm+: kartu melayang di sekitar adegan seperti semula. */}
      <div className="relative mx-auto aspect-[5/4] w-full max-w-[380px] md:max-w-[480px] lg:absolute lg:inset-0 lg:aspect-auto lg:max-w-none">

      {/* lantai lembut di bawah objek */}
      {!mode3d && (
        <div aria-hidden className="absolute inset-x-[12%] bottom-[6%] h-[12%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(33_53_136/0.16),transparent)]" />
      )}

      <canvas
        ref={kanvas}
        aria-hidden
        className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${mode3d ? "opacity-100" : "opacity-0"}`}
      />

      {!mode3d && (
        <button
          type="button"
          onClick={ulangi}
          aria-label={t.putar}
          className={`logo-hero absolute left-1/2 top-[45%] w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
            rm ? "" : "play"
          } fase-${faseTampil}`}
          dangerouslySetInnerHTML={{ __html: LOGO_SVG }}
        />
      )}

      {!rm && (
        <button
          type="button"
          onClick={() => setJeda((j) => !j)}
          aria-pressed={jeda}
          aria-label={jeda ? t.putar : t.jeda}
          className="absolute right-0 top-[4%] grid size-11 place-items-center rounded-full border border-line bg-surface/90 text-muted shadow-sm transition-colors hover:text-foreground lg:right-[2%] lg:top-[22%]"
        >
          {jeda ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </button>
      )}

      <span aria-hidden className="absolute left-0 top-[4%] rounded-md border border-jingga-200 bg-accent-tint px-1.5 text-[11px] font-semibold leading-[18px] text-accent-fg lg:hidden">
        {id.umum.dataSimulasi}
      </span>
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex justify-center lg:hidden">
        <div
          key={faseTampil === "diam" ? "kunci" : faseTampil}
          className={`anim-ganti inline-flex max-w-[94%] items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-semibold shadow-[var(--shadow-float)] ${g.kelas}`}
        >
          <Ikon className="size-4 shrink-0" aria-hidden />
          <span className="num truncate">{g.teks}</span>
        </div>
      </div>
      </div>

      {/* Kartu cerita: mengikuti fase adegan, bergeser sedikit mengikuti kursor */}
      <div aria-hidden className={`kartu-parallax pointer-events-none absolute hidden w-[min(270px,48%)] lg:block [--dx:16px] [--dy:12px] left-0 top-[2%] ${mode3d ? "lg:left-[-3%] lg:top-[4%]" : "lg:left-[-2%] lg:top-[60%]"}`}>
        <div className="anim-naik rounded-[18px] border border-line bg-surface/95 p-3.5 shadow-[var(--shadow-float)] [animation-delay:450ms]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-foreground">
              <CloudLightning className="size-4 text-primary" aria-hidden />
              {t.kartuUji}
            </span>
            <span className="rounded-md border border-jingga-200 bg-accent-tint px-1.5 text-[11px] font-semibold leading-[18px] text-accent-fg">
              {id.umum.dataSimulasi}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-muted">{t.kartuUjiPesanan}</p>
          <div
            key={faseTampil === "diam" ? "kunci" : faseTampil}
            className={`anim-ganti mt-2.5 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[13px] font-semibold ${g.kelas}`}
          >
            <Ikon className="size-4 shrink-0" aria-hidden />
            <span className="num">{g.teks}</span>
          </div>
        </div>
      </div>

      <div aria-hidden className="kartu-parallax pointer-events-none absolute right-[0%] top-[9%] hidden lg:block [--dx:-22px] [--dy:-14px]">
        <div className="anim-naik flex items-center gap-2 rounded-full border border-line bg-surface/95 py-1.5 pl-2 pr-3 text-[12px] font-semibold shadow-[var(--shadow-float)] [animation-delay:650ms]">
          <ShieldCheck className="size-4 text-aman-icon" aria-hidden />
          <span className="text-muted">{t.kartuLain}</span>
          <span className="num text-foreground">100%</span>
        </div>
      </div>

      <div
        aria-hidden
        className={`kartu-parallax pointer-events-none absolute hidden w-[min(240px,42%)] lg:block transition-[opacity,translate] bottom-[-7%] right-[4%] ${mode3d ? "" : "lg:bottom-[4%] lg:right-[-2%]"} duration-500 ease-[var(--ease-emphasized)] [--dx:-12px] [--dy:10px] ${
          sudahKunci ? "opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <div className="overflow-hidden rounded-[16px] border-[1.5px] border-primary bg-surface shadow-[var(--shadow-cap)]">
          <div className="flex items-center gap-2 border-b border-aman-line bg-aman-bg px-3 py-2 text-[13px] font-bold text-aman">
            <ReceiptText className="size-4" aria-hidden />
            {t.kartuBukti}
          </div>
          <div className="grid gap-1.5 px-3 py-2.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-muted">{t.kartuBuktiSidik}</span>
              <span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">7F3A9C21</span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-aman">
              <CircleCheck className="size-3.5 text-aman-icon" aria-hidden />
              {t.kartuBuktiUtuh}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
