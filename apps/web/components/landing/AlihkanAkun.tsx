"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAkun } from "@/lib/akun";

/** Halaman depan hanya untuk pengunjung yang belum masuk; akun yang sudah masuk langsung ke dashboard-nya. */
export function AlihkanAkun() {
  const akun = useAkun();
  const router = useRouter();
  useEffect(() => {
    if (akun.status === "pembeli") router.replace("/pembeli");
    if (akun.status === "ada") router.replace("/beranda");
  }, [akun.status, router]);
  return null;
}
