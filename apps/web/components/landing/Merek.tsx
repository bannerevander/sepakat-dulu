import Image from "next/image";

// Logo kecil + wordmark teks hidup (design.md §3.2): "Sepakat" navy, "Dulu" indigo.
export function Merek({ terang = false }: { terang?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image src="/brand/logo-kecil.png" alt="" width={32} height={32} className="size-8" priority />
      <span className={`font-display text-[19px] leading-none tracking-[-0.02em] ${terang ? "text-white" : "text-navy"}`}>
        Sepakat <span className={terang ? "text-jingga-300" : "text-primary"}>Dulu</span>
      </span>
    </span>
  );
}
