import { Suspense } from "react";
import { AppShell } from "@/components/app/AppShell";

// AppShell membaca pathname; rute dinamis (/pesanan/[id]) baru diketahui saat diminta (Cache Components).
export default function LayoutPemasok({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
