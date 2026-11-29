import Link from "next/link";
import id from "@/i18n/id.json";

const t = id.app.pengaturan;
const TAB = [
  ["produksi", "/pengaturan/produksi", t.tabProduksi],
  ["profil", "/pengaturan/profil", t.tabProfil],
  ["akun", "/pengaturan/akun", t.tabAkun],
] as const;

/** Satu halaman Pengaturan dengan dua tab: produksi (hari apes, lembur) dan profil publik. */
export function TabPengaturan({ aktif }: { aktif: "produksi" | "profil" | "akun" }) {
  return (
    <nav aria-label={id.app.nav.pengaturan} className="inline-grid w-full max-w-full auto-cols-fr grid-flow-col rounded-xl sm:w-fit bg-sunken p-1 text-[14px] font-semibold">
      {TAB.map(([k, href, teks]) => (
        <Link
          key={k}
          href={href}
          aria-current={aktif === k ? "page" : undefined}
          className={`grid min-h-10 place-items-center rounded-lg px-2 text-center sm:px-4 transition-[background-color,color,box-shadow] duration-200 ${aktif === k ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}
        >
          {teks}
        </Link>
      ))}
    </nav>
  );
}
