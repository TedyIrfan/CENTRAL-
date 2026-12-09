import type { FinanceFund, Prisma } from "@prisma/client";

type StockFinanceArgs = {
  /** Kantong dipilih manual di form Berangkas — tidak ditentukan dari kategori. */
  fund: FinanceFund;
  category: string | null;
  itemName: string;
  qty: number;
  unitPrice: number | null;
  date: Date;
  pj?: string | null;
  note: string | null;
  refId: number;
};

function cleanText(text: string | null | undefined, max: number): string | null {
  const trimmed = text?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Barang masuk → PENGELUARAN. Dipanggil di dalam transaksi yang sama. */
export async function recordStockExpense(tx: Prisma.TransactionClient, args: StockFinanceArgs) {
  if (!args.unitPrice || args.unitPrice <= 0 || args.qty <= 0) return;
  await tx.financeEntry.create({
    data: {
      fund: args.fund,
      kind: "PENGELUARAN",
      date: args.date,
      groupName: args.category ?? "STOK",
      itemName: args.itemName,
      qty: args.qty,
      unitPrice: args.unitPrice,
      debit: args.qty * args.unitPrice,
      credit: 0,
      pj: cleanText(args.pj, 80),
      note: cleanText(args.note, 300),
      source: "BERANGKAS_MASUK",
      refId: args.refId,
    },
  });
}

/** Barang keluar (jual) → PENJUALAN. Hanya dipanggil bila harga jual diisi. */
export async function recordStockSale(
  tx: Prisma.TransactionClient,
  args: StockFinanceArgs & { party?: string | null },
) {
  if (!args.unitPrice || args.unitPrice <= 0 || args.qty <= 0) return;
  await tx.financeEntry.create({
    data: {
      fund: args.fund,
      kind: "PENJUALAN",
      date: args.date,
      groupName: args.category ?? "STOK",
      itemName: args.itemName,
      qty: args.qty,
      unitPrice: args.unitPrice,
      debit: 0,
      credit: args.qty * args.unitPrice,
      pj: cleanText(args.pj, 80),
      note: cleanText(args.note, 300),
      source: "BERANGKAS_JUAL",
      refId: args.refId,
    },
  });
}
