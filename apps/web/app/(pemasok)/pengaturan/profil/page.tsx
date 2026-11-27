import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { ProfilPublikSaya } from "@/components/app/ProfilPublikSaya";

export const metadata: Metadata = { title: `${id.app.nav.pengaturan} · ${id.app.profilPublik.judul}`, robots: { index: false } };

export default function Halaman() {
  return <ProfilPublikSaya />;
}
