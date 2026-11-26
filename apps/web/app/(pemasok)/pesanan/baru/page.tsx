import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { CatatPesanan } from "@/components/app/CatatPesanan";

export const metadata: Metadata = { title: id.app.catat.judul, robots: { index: false } };

export default function Halaman() {
  return (
    <Suspense>
      <CatatPesanan />
    </Suspense>
  );
}
