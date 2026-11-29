import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { connection } from "next/server";
import { Suspense } from "react";
import { DasborPembeli } from "@/components/app/DasborPembeli";
import { semuaProfil } from "@/server/data/profil-publik";

export const metadata: Metadata = { title: id.app.nav.berandaPembeli, robots: { index: false } };

export default function HalamanPembeli() {
  return (
    <Suspense>
      <Isi />
    </Suspense>
  );
}

// Rekomendasi bengkel (D-27): profil publik saja (H-06).
async function Isi() {
  await connection();
  return <DasborPembeli rekomendasi={(await semuaProfil()).slice(0, 3)} />;
}
