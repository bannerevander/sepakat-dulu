import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { BadgeCheck, MapPin } from "lucide-react";
import id from "@/i18n/id.json";
import { HalamanTunggal } from "@/components/app/HalamanTunggal";
import { MintaPenawaran } from "@/components/app/MintaPenawaran";
import { GambarUsaha } from "@/components/app/GambarUsaha";
import { TombolChat } from "@/components/app/TombolChat";
import { profil } from "@/server/data/profil-publik";
import { teksDitepati } from "@/lib/cari/umum";
import { formatAngka } from "@/lib/format";

const t = id.app.bengkel;

const profilPermintaan = cache(async (slug: string) => {
  await connection();
  return profil(slug);
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = await profilPermintaan((await params).slug);
  return { title: b ? b.nama : id.app.galat["404Judul"] };
}

export default function HalamanBengkel({ params }: { params: Promise<{ slug: string }> }) {
  return <Suspense><ProfilBengkel params={params} /></Suspense>;
}

async function ProfilBengkel({ params }: { params: Promise<{ slug: string }> }) {
  // Server component: hanya kolom profil publik yang diteruskan ke browser (H-06).
  const b = await profilPermintaan((await params).slug);
  if (!b) notFound();
  return (
    <HalamanTunggal judul={id.meta.nama} sub={b.contoh ? id.app.cari.contohLabel : undefined} lebar akun kembali="/cari">
      <GambarUsaha slug={b.slug} foto={b.foto} sektor={b.sektor} nama={b.nama} className="rounded-[var(--radius-lg)] border border-line" />
      <div className="grid gap-2">
        <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy">{b.nama}</h1>
        <p className="flex items-center gap-1.5 text-[14px] text-muted">
          <MapPin className="size-4" aria-hidden />
          {b.kota} · {id.app.sektor[b.sektor]}
        </p>
        {b.alamat && (
          <p className="text-[14px] text-muted">
            <span className="font-semibold text-foreground">{t.alamat}:</span> {b.alamat}
          </p>
        )}
        <p className="text-[15px]">{b.deskripsi}</p>
        {!b.contoh && <TombolChat mulai={{ slug: b.slug }} label={id.app.ruangChat.chatPenjual} className="mt-2 justify-items-start" />}
      </div>
      <dl className="num grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[var(--radius-md)] border border-line bg-surface p-4">
          <dt className="text-[13px] text-muted">{id.app.cari.ditepati}</dt>
          <dd className="mt-1 flex items-center gap-1.5 font-bold">
            {b.ditepati && <BadgeCheck className="size-4 text-aman-icon" aria-hidden />}
            {teksDitepati(b.ditepati)}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-line bg-surface p-4">
          <dt className="text-[13px] text-muted">{t.produk}</dt>
          <dd className="mt-1 font-bold">{b.produk.map((p) => id.app.produk[p]).join(", ")}</dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-line bg-surface p-4">
          <dt className="text-[13px] text-muted">{t.minimum}</dt>
          <dd className="mt-1 font-bold">{formatAngka(b.minimum)} {id.app.satuan[b.produk[0]]}</dd>
        </div>
      </dl>
      {b.contoh ? (
        <p className="rounded-[var(--radius-lg)] border border-jingga-200 bg-accent-tint p-4 text-[15px] text-accent-fg">{id.app.cari.contohTidakMenerima}</p>
      ) : (
        <Suspense>
          <MintaPenawaran slug={b.slug} nama={b.nama} produk={b.produk} />
        </Suspense>
      )}
    </HalamanTunggal>
  );
}
