import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** QR hitam di atas putih (FR-DEMO-04, FR-PROOF-03). Digambar sebagai SVG; zona diam 4 modul agar mudah dipindai. */
export function KodeQR({ teks, label, ukuran = 200, className = "" }: { teks: string; label: string; ukuran?: number; className?: string }) {
  const { n, d } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(teks);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { n, d };
  }, [teks]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n + 8} ${n + 8}`} width={ukuran} height={ukuran} shapeRendering="crispEdges" className={`rounded-lg bg-white ${className}`}>
      <rect width={n + 8} height={n + 8} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
