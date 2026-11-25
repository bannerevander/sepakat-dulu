// Kontrak modul adegan 3D (tugas T-FE-02). Wajib sama dengan components/hero/scene/hero-scene.ts.
export type FaseHero = "uji" | "apes" | "cari" | "kunci" | "diam";

export interface OpsiHeroScene {
  reducedMotion: boolean;
  fontFamily?: string;
  onFase?: (f: FaseHero) => void;
}

export interface HeroSceneHandle {
  setPointer(x: number, y: number): void;
  trigger(): void;
  play(): void;
  pause(): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export interface HeroSceneModule {
  createHeroScene(canvas: HTMLCanvasElement, opsi: OpsiHeroScene): HeroSceneHandle;
}
