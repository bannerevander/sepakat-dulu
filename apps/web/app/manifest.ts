import type { MetadataRoute } from "next";
import id from "@/i18n/id.json";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: id.meta.nama,
    short_name: "Sepakat",
    description: id.meta.deskripsi,
    start_url: "/",
    display: "standalone",
    background_color: "#F5F6FA",
    theme_color: "#FFFFFF",
    lang: "id",
    icons: [
      { src: "/brand/pwa-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/pwa-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
