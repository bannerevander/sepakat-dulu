import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { FormAkun } from "@/components/app/FormAkun";

export const metadata: Metadata = { title: id.app.akun.daftar, robots: { index: false } };

export default function Halaman() {
  return <FormAkun mode="daftar" />;
}
