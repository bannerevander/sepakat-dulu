import type { ReactNode } from "react";
import { Reveal } from "./Reveal";

export function Judul({ id, eyebrow, judul, sub, tengah = false, gelap = false }: { id: string; eyebrow: string; judul: string; sub?: ReactNode; tengah?: boolean; gelap?: boolean }) {
  return (
    <Reveal className={tengah ? "mx-auto max-w-[44rem] text-center" : "max-w-[44rem]"}>
      <p className={`text-[13px] font-bold tracking-[0.08em] uppercase ${gelap ? "text-jingga-300" : "text-primary"}`}>{eyebrow}</p>
      <h2 id={id} className={`mt-3 font-display text-[clamp(2rem,4.4vw,3.25rem)] leading-[1.02] tracking-[-0.035em] text-balance ${gelap ? "text-white" : "text-navy"}`}>
        {judul}
      </h2>
      {sub && <p className={`mt-4 text-[17px] leading-[1.65] ${gelap ? "text-indigo-200" : "text-muted"}`}>{sub}</p>}
    </Reveal>
  );
}
