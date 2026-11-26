// Motif "Detak": 12 takik stopwatch (design.md §8.1). Dipakai sebagai spinner tunggu dan cincin segel.
export function Detak({ ukuran = 20, berputar = false, className = "" }: { ukuran?: number; berputar?: boolean; className?: string }) {
  return (
    <svg viewBox="-62 -62 124 124" width={ukuran} height={ukuran} aria-hidden className={`${berputar ? "detak-putar" : ""} ${className}`}>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return (
          <line
            key={i}
            style={{ ["--i" as string]: i }}
            x1={(Math.sin(a) * 34).toFixed(1)}
            y1={(-Math.cos(a) * 34).toFixed(1)}
            x2={(Math.sin(a) * 54).toFixed(1)}
            y2={(-Math.cos(a) * 54).toFixed(1)}
            stroke="currentColor"
            strokeWidth="11"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
