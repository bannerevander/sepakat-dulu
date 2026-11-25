import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import id from "@/i18n/id.json";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

// Satu berkas statis 21,7 KB (opsz 96, wght 800); hanya dipakai untuk judul besar (design.md §5.1).
const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-800-opsz96-latin.woff2",
  weight: "800",
  variable: "--font-bricolage",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://sepakat-dulu.vercel.app"),
  title: { default: id.meta.judul, template: `%s · ${id.meta.nama}` },
  description: id.meta.deskripsi,
  applicationName: id.meta.nama,
  openGraph: {
    title: id.meta.judul,
    description: id.meta.deskripsi,
    siteName: id.meta.nama,
    locale: "id_ID",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${bricolage.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
