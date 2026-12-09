import type { FinanceFund, FinanceKind } from "@prisma/client";

/** Ubah baris FinanceEntry Prisma menjadi bentuk JSON untuk API/client. */
export function serializeFinanceEntry(e: {
  id: number;
  fund: FinanceFund;
  kind: FinanceKind;
  date: Date;
  dateLabel: string | null;
  groupName: string | null;
  itemName: string;
  qty: number | null;
  qtyText: string | null;
  unitPrice: number | null;
  debit: number;
  credit: number;
  pj: string | null;
  note: string | null;
  source: string;
  refId: number | null;
}) {
  return {
    id: e.id,
    fund: e.fund,
    kind: e.kind,
    date: e.date.toISOString().slice(0, 10),
    dateLabel: e.dateLabel,
    groupName: e.groupName,
    itemName: e.itemName,
    qty: e.qty,
    qtyText: e.qtyText,
    unitPrice: e.unitPrice,
    debit: e.debit,
    credit: e.credit,
    pj: e.pj,
    note: e.note,
    source: e.source,
    refId: e.refId,
  };
}
