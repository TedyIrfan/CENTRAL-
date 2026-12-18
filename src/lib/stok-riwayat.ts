import {
  ORIGIN_OPTIONS,
  OUT_KIND_OPTIONS,
  craftingOutKindLabel,
  type FinanceFund,
  type OutKind,
} from "@/lib/types";

// Tipe ini mencerminkan respons GET /api/stok/item/[id] dan aman dipakai di client.

export type Batch = {
  id: number;
  qtyIn: number;
  qtyLeft: number;
  unitCost: number | null;
  fund: FinanceFund | null;
  quality: number | null;
  funding: string;
  origin: string;
  depositedBy: string | null;
  party: string | null;
  pj: string | null;
  receivedAt: string;
  note: string | null;
};

export type Out = {
  id: number;
  kind: OutKind;
  craftingCategoryId?: number | null;
  craftingCategoryName?: string | null;
  craftingRunTitle?: string | null;
  qty: number;
  unitValue: number | null;
  quality: number | null;
  fund: FinanceFund | null;
  party: string | null;
  pj: string | null;
  occurredAt: string;
  note: string | null;
};

export type ItemTxRow =
  | {
      key: string;
      mode: "masuk";
      id: number;
      date: string;
      qty: number;
      qtyLeft: number;
      quality: number | null;
      unitPrice: number | null;
      totalValue: number | null;
      fund: FinanceFund | null;
      label: string;
      depositedBy: string | null;
      pj: string | null;
      buyer: null;
      note: string | null;
      batch: Batch;
    }
  | {
      key: string;
      mode: "keluar";
      id: number;
      date: string;
      qty: number;
      qtyLeft: null;
      quality: number | null;
      unitPrice: number | null;
      totalValue: number | null;
      fund: FinanceFund | null;
      label: string;
      depositedBy: null;
      pj: string | null;
      buyer: string | null;
      note: string | null;
      out: Out;
    };

const originLabel = (origin: string) =>
  ORIGIN_OPTIONS.find((o) => o.value === origin)?.label ?? origin;

const outKindLabel = (kind: string) =>
  OUT_KIND_OPTIONS.find((k) => k.value === kind)?.label ?? kind;

/**
 * Daftar transaksi satu barang (satu baris per barang masuk / barang keluar)
 * supaya setiap catatan masuk maupun keluar terlihat jelas dan bisa diedit/dihapus.
 */
export function buildRiwayat(batches: Batch[], outs: Out[]): ItemTxRow[] {
  const rows: ItemTxRow[] = [
    ...batches.map((b): ItemTxRow => ({
      key: `b${b.id}`,
      mode: "masuk",
      id: b.id,
      date: b.receivedAt,
      qty: b.qtyIn,
      qtyLeft: b.qtyLeft,
      quality: b.quality,
      unitPrice: b.unitCost,
      totalValue: b.unitCost === null ? null : b.unitCost * b.qtyIn,
      fund: b.fund,
      label: originLabel(b.origin),
      depositedBy: b.depositedBy,
      pj: b.pj ?? b.party,
      buyer: null,
      note: b.note,
      batch: b,
    })),
    ...outs.map((o): ItemTxRow => ({
      key: `o${o.id}`,
      mode: "keluar",
      id: o.id,
      date: o.occurredAt,
      qty: o.qty,
      qtyLeft: null,
      quality: o.quality,
      unitPrice: o.unitValue,
      totalValue: o.unitValue === null ? null : o.unitValue * o.qty,
      fund: o.fund,
      label:
        o.kind === "CRAFTING" && o.craftingCategoryName
          ? craftingOutKindLabel(o.craftingCategoryName)
          : outKindLabel(o.kind),
      depositedBy: null,
      pj: o.pj ?? o.party,
      buyer: o.party,
      note: o.note,
      out: o,
    })),
  ];

  return rows.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return b.id - a.id;
  });
}
