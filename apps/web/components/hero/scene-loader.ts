import type { HeroSceneModule } from "./types";

// Memuat modul adegan 3D secara malas: three.js tidak masuk bundel awal halaman.
export const muatAdegan = (): Promise<HeroSceneModule | null> => import("./scene/hero-scene");
