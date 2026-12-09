import { OUT_KIND_OPTIONS } from "@/lib/types";

// Tipe ini mencerminkan respons GET /api/stok/item/[id] dan aman dipakai di client.

export type Batch = {
  id: number;
  qtyIn: number;
  qtyLeft: number;
  unitCost: number | null;
  quality: number | null;
  funding: string;
  origin: string;
  party: string | null;
  pj: string | null;
  receivedAt: string;
  note: string | null;
};

export type Out = {
  id: number;
  kind: string;
  qty: number;
  unitValue: number | null;
  party: string | null;
  pj: string | null;
  occurredAt: string;
  note: string | null;
};

export type RiwayatStatus = "stored" | "partial" | "out";

export type RiwayatRow = {
  key: string;
  receivedAt: string | null;
  leftAt: string | null;
  pj: string | null;
  enteredBy: string | null;
  buyer: string | null;
  status: RiwayatStatus;
  kindLabel: string | null;
  qty: number;
  qtyLeft: number | null;
  note: string | null;
  sortAt: string;
};

const outKindLabel = (kind: string) =>
  OUT_KIND_OPTIONS.find((k) => k.value === kind)?.label ?? kind;

/**
 * Gabungkan batch masuk dengan barang keluar yang mengonsumsinya, supaya satu
 * batch tampil sebagai satu baris (Tgl masuk + Tgl keluar) — bukan dua baris
 * transaksi terpisah. Alokasi mengikuti FIFO yang sama dengan createOut()
 * (batch paling lama dipakai lebih dulu), dibatasi qtyIn - qtyLeft per batch.
 */
export function buildRiwayat(batches: Batch[], outs: Out[]): RiwayatRow[] {
  const batchAsc = [...batches].sort(
    (a, b) => a.receivedAt.localeCompare(b.receivedAt) || a.id - b.id,
  );
  const outAsc = [...outs].sort(
    (a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id - b.id,
  );
  const pending = outAsc.map((out) => ({ out, rem: out.qty }));
  let oi = 0;
  const rows: RiwayatRow[] = [];

  for (const b of batchAsc) {
    let capacity = Math.max(0, b.qtyIn - b.qtyLeft);
    const linked: Out[] = [];
    while (capacity > 0 && oi < pending.length) {
      const cur = pending[oi];
      if (cur.rem <= 0) {
        oi += 1;
        continue;
      }
      const take = Math.min(capacity, cur.rem);
      linked.push(cur.out);
      capacity -= take;
      cur.rem -= take;
      if (cur.rem === 0) oi += 1;
    }

    const lastOut = linked.length ? linked[linked.length - 1] : null;
    const full = b.qtyLeft <= 0;
    const partial = !full && b.qtyLeft < b.qtyIn;
    const inPj = b.pj ?? b.party;
    const outPj = lastOut ? (lastOut.pj ?? lastOut.party) : null;
    // Pembeli selalu dari sisi keluar; PJ = pengeluar kalau baris sudah keluar.
    const buyer = lastOut ? lastOut.party : null;
    const notes = [
      ...new Set([b.note, ...linked.map((o) => o.note)].filter((n): n is string => Boolean(n))),
    ];

    rows.push({
      key: `b${b.id}`,
      receivedAt: b.receivedAt,
      leftAt: lastOut?.occurredAt ?? null,
      pj: lastOut ? (outPj ?? inPj) : inPj,
      enteredBy: inPj,
      buyer,
      status: full ? "out" : partial ? "partial" : "stored",
      kindLabel: lastOut ? outKindLabel(lastOut.kind) : null,
      qty: b.qtyIn,
      qtyLeft: partial ? b.qtyLeft : null,
      note: notes.length ? notes.join(" · ") : null,
      sortAt: lastOut?.occurredAt ?? b.receivedAt,
    });
  }

  // Barang keluar yang tidak bisa dipetakan ke batch mana pun tetap ditampilkan
  // supaya tidak ada transaksi yang hilang dari riwayat.
  for (let i = oi; i < pending.length; i += 1) {
    const { out, rem } = pending[i];
    if (rem <= 0) continue;
    rows.push({
      key: `o${out.id}`,
      receivedAt: null,
      leftAt: out.occurredAt,
      pj: out.pj ?? out.party,
      enteredBy: null,
      buyer: out.party,
      status: "out",
      kindLabel: outKindLabel(out.kind),
      qty: rem,
      qtyLeft: null,
      note: out.note,
      sortAt: out.occurredAt,
    });
  }

  return rows.sort((a, b) => b.sortAt.localeCompare(a.sortAt) || b.qty - a.qty);
}
