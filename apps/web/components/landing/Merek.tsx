import Image from "next/image";

// Logo lengkap + wordmark teks hidup (design.md §3.2): "Sepakat" navy, "Dulu" indigo.
// ringkasHp: di layar < 360 px (atau HP dengan huruf besar) hanya ikon, agar nav tidak bertabrakan.
export function Merek({ terang = false, ringkasHp = false }: { terang?: boolean; ringkasHp?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image src="/brand/logo.png" alt="" width={36} height={36} className="size-9" priority />
      <span className={`${ringkasHp ? "max-[359px]:sr-only " : ""}whitespace-nowrap font-display text-[19px] leading-none tracking-[-0.02em] ${terang ? "text-white" : "text-navy"}`}>
        Sepakat <span className={terang ? "text-jingga-300" : "text-primary"}>Dulu</span>
      </span>
    </span>
  );
}
