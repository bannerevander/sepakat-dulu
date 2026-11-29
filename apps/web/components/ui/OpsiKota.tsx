import { KOTA_PER_PROVINSI } from "@/lib/cari/umum";

/** Pilihan kota se-Indonesia untuk <select>, dikelompokkan per provinsi. */
export function OpsiKota() {
  return Object.entries(KOTA_PER_PROVINSI).map(([provinsi, kota]) => (
    <optgroup key={provinsi} label={provinsi}>
      {kota.map((k) => <option key={k} value={k}>{k}</option>)}
    </optgroup>
  ));
}
