"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import id from "@/i18n/id.json";
import { IkonWhatsApp } from "@/components/ui/IkonWhatsApp";
import { apiPemasok } from "@/lib/api";
import type { HasilUndangan } from "@/server/pembeli/lembur";

const t = id.app.setuju;

/** FR-GATE-03 (P1): kepala produksi membagikan tautan persetujuan ke HP pekerja, lalu memakai jumlah yang setuju. */
export function UndanganLembur({ idPenawaran, kepala, pakai }: { idPenawaran: string; kepala: boolean; pakai: (n: number) => void }) {
  const [u, setU] = useState<HasilUndangan | null>(null);
  const [tautan, setTautan] = useState("");
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(() => apiPemasok<HasilUndangan>(`/api/penawaran/${idPenawaran}/undangan-lembur`).then(setU).catch(() => setKabar(t.gagal)), [idPenawaran]);
  useEffect(() => {
    muat();
  }, [muat]);

  // Satu permintaan pada satu waktu: klik ganda tidak boleh menampilkan token yang sudah ditimpa (R03-13).
  const terbitkan = async () => {
    if (sibuk) return;
    setSibuk(true);
    try {
      const r = await apiPemasok<{ token: string }>(`/api/penawaran/${idPenawaran}/undangan-lembur`, { method: "POST" });
      setTautan(`${window.location.origin}/setuju/${r.token}`);
      setKabar("");
      muat();
    } catch {
      setKabar(t.gagal);
    } finally {
      setSibuk(false);
    }
  };

  const pesan = tautan && t.pesanWa.replace("{url}", tautan);
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-surface p-3">
      <p className="flex items-center gap-2 font-semibold"><Users className="size-4" aria-hidden />{t.mintaJudul}</p>
      <p className="text-[12px] text-muted">{t.mintaKet}</p>
      {u?.ada && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="num rounded-full bg-aman-bg px-2.5 py-0.5 font-semibold text-aman">{t.hitungYa.replace("{n}", String(u.setuju))}</span>
          <span className="num rounded-full bg-sunken px-2.5 py-0.5 font-semibold">{t.hitungTidak.replace("{n}", String(u.tidak))}</span>
          <button type="button" onClick={muat} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 font-semibold text-primary hover:bg-tint">
            <RefreshCw className="size-3.5" aria-hidden />{t.perbarui}
          </button>
          {kepala && u.setuju > 0 && (
            <button type="button" onClick={() => pakai(u.setuju)} className="inline-flex h-9 items-center rounded-lg border border-line-strong px-2.5 font-semibold hover:bg-background">
              {t.pakai.replace("{n}", String(u.setuju))}
            </button>
          )}
        </div>
      )}
      {tautan ? (
        <a href={`https://wa.me/?text=${encodeURIComponent(pesan)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong font-semibold hover:bg-background">
          <IkonWhatsApp className="size-5" />{t.kirimWa}
        </a>
      ) : (
        <button type="button" onClick={terbitkan} aria-disabled={sibuk} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong font-semibold hover:bg-background">
          {u?.ada ? t.terbitUlang : t.terbit}
        </button>
      )}
      {tautan && <p className="break-all text-[12px] text-muted">{tautan}</p>}
      {kabar && <p role="alert" className="text-[12px] font-semibold text-kurang">{kabar}</p>}
    </div>
  );
}
