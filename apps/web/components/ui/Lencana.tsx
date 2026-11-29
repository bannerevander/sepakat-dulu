import { Inbox, CircleDashed, Hourglass, Lock, MailCheck, OctagonX, CirclePause, ShieldCheck, TriangleExclamationPoint, FlaskConical } from "lucide-react";
import id from "@/i18n/id.json";

export type KunciStatus = keyof typeof id.app.status;

// Status selalu ikon + teks + warna (design.md §4.4, NFR-A-03).
const GAYA: Record<KunciStatus, { ikon: typeof ShieldCheck; kelas: string }> = {
  aman: { ikon: ShieldCheck, kelas: "border-aman-line bg-aman-bg text-aman [&_svg]:text-aman-icon" },
  rapuh: { ikon: TriangleExclamationPoint, kelas: "border-rawan-line bg-rawan-bg text-rawan [&_svg]:text-rawan-icon" },
  tidak_layak: { ikon: OctagonX, kelas: "border-kurang-line bg-kurang-bg text-kurang [&_svg]:text-kurang-icon" },
  ditahan: { ikon: CirclePause, kelas: "border-line-strong bg-sunken text-[var(--status-ditahan-fg)]" },
  perkiraan: { ikon: CircleDashed, kelas: "border-dashed border-[var(--netral-400)] bg-surface text-muted" },
  menungguPembeli: { ikon: Hourglass, kelas: "border-indigo-200 bg-tint text-tint-fg [&_svg]:text-primary" },
  diterima: { ikon: MailCheck, kelas: "border-indigo-200 bg-tint text-tint-fg [&_svg]:text-primary" },
  terkunci: { ikon: Lock, kelas: "border-transparent bg-navy text-white [&_svg]:text-jingga-300" },
  permintaan: { ikon: Inbox, kelas: "border-jingga-200 bg-accent-tint text-accent-fg [&_svg]:text-accent-fg" },
  belumDiuji: { ikon: FlaskConical, kelas: "border-line bg-surface text-muted" },
};

/** Lencana dengan teks khusus (mis. status dari sisi pembeli) memakai ikon & warna status yang sama. */
export function LencanaTeks({ status, teks, className = "" }: { status: KunciStatus; teks: string; className?: string }) {
  const g = GAYA[status];
  const Ikon = g.ikon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-2 pr-2.5 text-[13px] font-semibold leading-5 ${g.kelas} ${className}`}>
      <Ikon className="size-4 shrink-0" aria-hidden />
      {teks}
    </span>
  );
}

export function Lencana({ status, className = "" }: { status: KunciStatus; className?: string }) {
  const g = GAYA[status];
  const Ikon = g.ikon;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-0.5 pl-2 pr-2.5 text-[13px] font-semibold leading-5 ${g.kelas} ${className}`}>
      <Ikon className="size-4" aria-hidden />
      {id.app.status[status]}
    </span>
  );
}
