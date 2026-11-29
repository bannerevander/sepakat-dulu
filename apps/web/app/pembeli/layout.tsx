import { Suspense } from "react";
import { AppShell } from "@/components/app/AppShell";

// D-28: shell khusus akun pembeli (beranda, cari, pesanan, chat).
export default function LayoutPembeli({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <AppShell sisi="pembeli">{children}</AppShell>
    </Suspense>
  );
}
