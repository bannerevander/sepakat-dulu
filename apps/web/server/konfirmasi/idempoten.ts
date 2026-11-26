import type { HasilKonfirmasi, HasilRespons } from "../kontrak";
import { Galat, type Tx } from "./workspace";

export async function hasilLama<T extends HasilKonfirmasi | HasilRespons>(
  tx: Tx,
  ws: string,
  kunci: string,
  digest: string,
) {
  const [lama] =
    await tx`select digest_isi,hasil from kunci_idempoten where workspace_id=${ws} and kunci=${kunci}
    and dibuat_pada>clock_timestamp()-interval '24 hours'`;
  if (lama && lama.digest_isi !== digest)
    throw new Galat("KUNCI_BERBEDA_ISI", 409);
  return lama ? (lama.hasil as T) : null;
}
export async function simpanHasil(
  tx: Tx,
  ws: string,
  kunci: string,
  digest: string,
  hasil: HasilKonfirmasi | HasilRespons,
) {
  await tx`insert into kunci_idempoten(workspace_id,kunci,digest_isi,hasil)
    values(${ws},${kunci},${digest},${JSON.stringify(hasil)}::text::jsonb) on conflict(workspace_id,kunci)
    do update set digest_isi=excluded.digest_isi,hasil=excluded.hasil,dibuat_pada=clock_timestamp()`;
}
