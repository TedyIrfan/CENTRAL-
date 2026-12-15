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

/** Sinkronkan pengeluaran Keuangan untuk batch masuk (buat/ubah/hapus otomatis). */
export async function syncStockExpense(
  tx: Prisma.TransactionClient,
  args: Omit<StockFinanceArgs, "fund"> & { fund: FinanceFund | null; active: boolean },
) {
  if (!args.active || !args.unitPrice || args.unitPrice <= 0 || args.qty <= 0 || !args.fund) {
    await tx.financeEntry.deleteMany({
      where: { source: "BERANGKAS_MASUK", refId: args.refId },
    });
    return;
  }
  await tx.financeEntry.upsert({
    where: { source_refId: { source: "BERANGKAS_MASUK", refId: args.refId } },
    create: {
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
    update: {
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

/** Sinkronkan penjualan Keuangan untuk barang keluar (buat/ubah/hapus otomatis). */
export async function syncStockSale(
  tx: Prisma.TransactionClient,
  args: Omit<StockFinanceArgs, "fund"> & { fund: FinanceFund | null; active: boolean },
) {
  if (!args.active || !args.unitPrice || args.unitPrice <= 0 || args.qty <= 0 || !args.fund) {
    await tx.financeEntry.deleteMany({
      where: { source: "BERANGKAS_JUAL", refId: args.refId },
    });
    return;
  }
  await tx.financeEntry.upsert({
    where: { source_refId: { source: "BERANGKAS_JUAL", refId: args.refId } },
    create: {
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
    update: {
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
    },
  });
}

export async function deleteStockFinance(
  tx: Prisma.TransactionClient,
  source: "BERANGKAS_MASUK" | "BERANGKAS_JUAL",
  refId: number,
) {
  await tx.financeEntry.deleteMany({ where: { source, refId } });
}

function utcDayBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const end = new Date(start.getTime() + 86_400_000);
  return { start, end };
}

type AggregatedFinanceRemoveArgs = {
  source: "BERANGKAS_MASUK" | "BERANGKAS_JUAL";
  refId: number;
  itemId: number;
  date: Date;
  removedQty: number;
  unitPriceHint: number | null;
  /** true jika record `refId` sendiri ikut dihapus (bukan sekadar dikurangi qty-nya). */
  recordDeleted: boolean;
  /** Qty lama dari record `refId` sebelum dihapus/dikurangi. */
  oldRecordQty: number;
};

/**
 * Kurangi atau hapus catatan Keuangan terkait satu StockBatch / StockOut.
 * Menangani baik relasi 1:1 maupun data historis gabungan (beberapa batch/out di tanggal
 * yang sama menunjuk 1 baris FinanceEntry dengan qty gabungan).
 */
export async function removeStockFinanceQty(
  tx: Prisma.TransactionClient,
  args: AggregatedFinanceRemoveArgs,
) {
  const { source, refId, itemId, date, removedQty, unitPriceHint, recordDeleted, oldRecordQty } = args;
  if (removedQty <= 0) return;

  const isMasuk = source === "BERANGKAS_MASUK";
  const direct = await tx.financeEntry.findUnique({
    where: { source_refId: { source, refId } },
  });

  const findSiblingWithoutFinance = async (): Promise<number | null> => {
    const { start, end } = utcDayBounds(date);
    const siblings = isMasuk
      ? await tx.stockBatch.findMany({
          where: { itemId, id: { not: refId }, receivedAt: { gte: start, lt: end } },
          orderBy: { id: "asc" },
          select: { id: true },
        })
      : await tx.stockOut.findMany({
          where: { itemId, id: { not: refId }, kind: "JUAL", occurredAt: { gte: start, lt: end } },
          orderBy: { id: "asc" },
          select: { id: true },
        });
    if (siblings.length === 0) return null;
    const siblingIds = siblings.map((s) => s.id);
    const occupied = await tx.financeEntry.findMany({
      where: { source, refId: { in: siblingIds } },
      select: { refId: true },
    });
    const occupiedSet = new Set(occupied.map((o) => o.refId));
    return siblingIds.find((sid) => !occupiedSet.has(sid)) ?? null;
  };

  const applyShrink = async (
    entry: { id: number; qty: number | null; unitPrice: number | null; debit: number; credit: number },
    nextRefId?: number,
  ) => {
    const currentQty = entry.qty ?? oldRecordQty;
    const nextQty = currentQty - removedQty;
    const prevAmount = isMasuk ? entry.debit : entry.credit;
    const unitPx = unitPriceHint ?? entry.unitPrice ?? (currentQty > 0 ? Math.round(prevAmount / currentQty) : 0);
    const nextAmount =
      entry.unitPrice !== null && currentQty * entry.unitPrice === prevAmount
        ? nextQty * entry.unitPrice
        : Math.max(0, prevAmount - removedQty * unitPx);

    if (nextQty <= 0 || nextAmount <= 0) {
      await tx.financeEntry.delete({ where: { id: entry.id } });
      return;
    }

    await tx.financeEntry.update({
      where: { id: entry.id },
      data: {
        ...(nextRefId !== undefined ? { refId: nextRefId } : {}),
        qty: nextQty,
        debit: isMasuk ? nextAmount : 0,
        credit: isMasuk ? 0 : nextAmount,
      },
    });
  };

  if (direct) {
    const isAggregated = direct.qty !== null && direct.qty > oldRecordQty;
    if (recordDeleted) {
      if (isAggregated) {
        const nextRefId = await findSiblingWithoutFinance();
        if (nextRefId !== null) {
          await applyShrink(direct, nextRefId);
          return;
        }
      }
      await tx.financeEntry.delete({ where: { id: direct.id } });
      return;
    }
    await applyShrink(direct);
    return;
  }

  // Tidak ada FinanceEntry langsung pada refId ini — cek apakah tergabung di FinanceEntry
  // milik saudara (same item + same date) yang qty-nya lebih besar dari qty saudara tersebut.
  const { start, end } = utcDayBounds(date);
  const siblings = isMasuk
    ? await tx.stockBatch.findMany({
        where: { itemId, id: { not: refId }, receivedAt: { gte: start, lt: end } },
        select: { id: true, qtyIn: true },
      })
    : await tx.stockOut.findMany({
        where: { itemId, id: { not: refId }, kind: "JUAL", occurredAt: { gte: start, lt: end } },
        select: { id: true, qty: true },
      });
  if (siblings.length === 0) return;

  const qtyBySibling = new Map(
    siblings.map((s) => [s.id, "qtyIn" in s ? s.qtyIn : s.qty]),
  );
  const siblingEntries = await tx.financeEntry.findMany({
    where: { source, refId: { in: siblings.map((s) => s.id) } },
    orderBy: { id: "asc" },
  });

  const aggregatedEntry = siblingEntries.find((e) => {
    const sibQty = e.refId !== null ? (qtyBySibling.get(e.refId) ?? 0) : 0;
    return e.qty !== null && e.qty > sibQty;
  });

  if (aggregatedEntry) {
    await applyShrink(aggregatedEntry);
  }
}

/** Sinkronkan nama barang & kode kategori pada seluruh FinanceEntry yang terkait dengan item ini. */
export async function syncItemMetaToFinance(
  tx: Prisma.TransactionClient,
  args: { itemId: number; itemName: string; categoryCode: string },
) {
  const [batches, outs] = await Promise.all([
    tx.stockBatch.findMany({ where: { itemId: args.itemId }, select: { id: true } }),
    tx.stockOut.findMany({ where: { itemId: args.itemId }, select: { id: true } }),
  ]);
  const batchIds = batches.map((b) => b.id);
  const outIds = outs.map((o) => o.id);

  if (batchIds.length > 0) {
    await tx.financeEntry.updateMany({
      where: { source: "BERANGKAS_MASUK", refId: { in: batchIds } },
      data: { itemName: args.itemName, groupName: args.categoryCode },
    });
  }
  if (outIds.length > 0) {
    await tx.financeEntry.updateMany({
      where: { source: "BERANGKAS_JUAL", refId: { in: outIds } },
      data: { itemName: args.itemName, groupName: args.categoryCode },
    });
  }
}
