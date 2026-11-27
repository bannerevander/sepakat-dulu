/**
 * Tujuan ?ke= setelah Masuk/Daftar: hanya jalur internal origin sendiri. Tolak karakter kontrol dan "\" (peramban
 * membuang tab/newline: "/\t/x" → "//x"), "//x", URL cacat, dan jalur yang setelah normalisasi titik menjadi "//x"
 * (mis. "/.//evil.com" → pathname "//evil.com", temuan R05-03; R03-01, R04-10).
 */
export function tujuanAman(ke: string, origin: string): string | null {
  if (!ke.startsWith("/") || ke.startsWith("//") || /[\u0000-\u001f\u007f\\]/.test(ke)) return null;
  try {
    const u = new URL(ke, origin);
    if (u.origin !== origin || u.pathname.startsWith("//")) return null;
    return u.pathname + u.search + u.hash;
  } catch {
    return null;
  }
}
