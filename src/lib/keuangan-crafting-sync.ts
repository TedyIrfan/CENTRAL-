import type { OutKind, Prisma } from "@prisma/client";
import { formatTanggal } from "@/lib/format";
import { craftingCategoryDisplayName } from "@/lib/types";

export type CostSlice = {
  qty: number;
  unitPrice: number;
  amount: number;
};

function utcDayBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const end = new Date(start.getTime() + 86_400_000);
  return { start, end };
}

/**
 * Hitung HPP FIFO per StockOut untuk satu item berdasarkan urutan `StockBatch` (masuk)
 * dan `StockOut` (keluar). Jika 1 keluar memotong beberapa batch dengan harga berbeda,
 * hasilnya dipecah per harga modal batch masing-masing.
 */
export async function computeFifoSlicesForItem(
  tx: Prisma.TransactionClient,
  itemId: number,
): Promise<Map<number, CostSlice[]>> {
  const [batches, outs] = await Promise.all([
    tx.stockBatch.findMany({
      where: { itemId },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      select: { id: true, qtyIn: true, unitCost: true },
    }),
    tx.stockOut.findMany({
      where: { itemId },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      select: { id: true, qty: true },
    }),
  ]);

  const result = new Map<number, CostSlice[]>();
  let batchIdx = 0;
  let batchRem = batches[0]?.qtyIn ?? 0;

  for (const out of outs) {
    let remaining = out.qty;
    const byPrice = new Map<number, number>();

    while (remaining > 0 && batchIdx < batches.length) {
      if (batchRem <= 0) {
        batchIdx += 1;
        batchRem = batches[batchIdx]?.qtyIn ?? 0;
        continue;
      }
      const take = Math.min(batchRem, remaining);
      const unitPrice = batches[batchIdx].unitCost ?? 0;
      byPrice.set(unitPrice, (byPrice.get(unitPrice) ?? 0) + take);
      batchRem -= take;
      remaining -= take;
    }

    if (remaining > 0) {
      byPrice.set(0, (byPrice.get(0) ?? 0) + remaining);
    }

    const slices: CostSlice[] = Array.from(byPrice.entries()).map(([unitPrice, qty]) => ({
      qty,
      unitPrice,
      amount: qty * unitPrice,
    }));
    result.set(out.id, slices);
  }

  return result;
}

/** Hapus CraftingRun yang sudah kosong (tidak punya bahan dan total jual 0). */
export async function cleanupEmptyCraftingRuns(
  tx: Prisma.TransactionClient,
  runIds: number[],
) {
  const uniqueIds = [...new Set(runIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (uniqueIds.length === 0) return;

  const candidates = await tx.craftingRun.findMany({
    where: { id: { in: uniqueIds }, saleTotal: 0 },
    select: { id: true, _count: { select: { costs: true } } },
  });
  const emptyIds = candidates.filter((c) => c._count.costs === 0).map((c) => c.id);
  if (emptyIds.length > 0) {
    await tx.craftingRun.deleteMany({ where: { id: { in: emptyIds } } });
  }
}

/**
 * Sinkronkan 1 catatan keluar Berangkas ke tabel Crafting Keuangan (CraftingRun + CraftingCost).
 * Jika jenis bukan CRAFTING atau kategori tidak dipilih, catatan CraftingCost terkait dihapus.
 */
export async function syncStockOutToCrafting(
  tx: Prisma.TransactionClient,
  args: {
    stockOutId: number;
    itemId: number;
    itemName: string;
    kind: OutKind;
    qty: number;
    date: Date;
    craftingCategoryId: number | null;
    craftingTitle?: string | null;
    overrideUnitPrice?: number | null;
  },
) {
  const prevCosts = await tx.craftingCost.findMany({
    where: { stockOutId: args.stockOutId },
    select: { runId: true },
  });
  const prevRunIds = [...new Set(prevCosts.map((c) => c.runId))];

  await tx.craftingCost.deleteMany({ where: { stockOutId: args.stockOutId } });

  let targetRunId: number | null = null;

  if (args.kind === "CRAFTING" && args.craftingCategoryId !== null) {
    const category = await tx.craftingCategory.findUnique({
      where: { id: args.craftingCategoryId },
      select: { id: true, name: true },
    });

    if (category) {
      const slices =
        args.overrideUnitPrice !== null &&
        args.overrideUnitPrice !== undefined &&
        args.overrideUnitPrice > 0
          ? [
              {
                qty: args.qty,
                unitPrice: args.overrideUnitPrice,
                amount: args.qty * args.overrideUnitPrice,
              },
            ]
          : ((await computeFifoSlicesForItem(tx, args.itemId)).get(args.stockOutId) ?? [
              { qty: args.qty, unitPrice: 0, amount: 0 },
            ]);

      const { start, end } = utcDayBounds(args.date);
      const cleanTitle = args.craftingTitle?.trim().replace(/\s+/g, " ") || null;

      let run: { id: number } | null = null;

      if (cleanTitle) {
        run = await tx.craftingRun.findFirst({
          where: {
            categoryId: category.id,
            date: { gte: start, lt: end },
            title: { equals: cleanTitle, mode: "insensitive" },
          },
          orderBy: { id: "desc" },
          select: { id: true },
        });
        if (!run) {
          run = await tx.craftingRun.create({
            data: {
              fund: "UANG_PUTIH",
              categoryId: category.id,
              title: cleanTitle,
              date: start,
            },
            select: { id: true },
          });
        }
      } else {
        if (prevRunIds.length > 0) {
          run = await tx.craftingRun.findFirst({
            where: {
              id: prevRunIds[0],
              categoryId: category.id,
              date: { gte: start, lt: end },
            },
            select: { id: true },
          });
        }
        if (!run) {
          run = await tx.craftingRun.findFirst({
            where: {
              categoryId: category.id,
              date: { gte: start, lt: end },
            },
            orderBy: { id: "desc" },
            select: { id: true },
          });
        }
        if (!run) {
          const fallbackTitle = `CRAFTING ${craftingCategoryDisplayName(category.name).toUpperCase()} (${formatTanggal(start.toISOString())})`;
          run = await tx.craftingRun.create({
            data: {
              fund: "UANG_PUTIH",
              categoryId: category.id,
              title: fallbackTitle,
              date: start,
            },
            select: { id: true },
          });
        }
      }

      targetRunId = run.id;

      await tx.craftingCost.createMany({
        data: slices.map((s) => ({
          runId: run.id,
          stockOutId: args.stockOutId,
          itemName: args.itemName,
          qty: s.qty,
          unitPrice: s.unitPrice,
          amount: s.amount,
        })),
      });
    }
  }

  await cleanupEmptyCraftingRuns(
    tx,
    prevRunIds.filter((rid) => rid !== targetRunId),
  );
}

/**
 * Hitung ulang HPP CraftingCost otomatis untuk semua transaksi keluar CRAFTING
 * milik satu item (misal saat batch masuk diedit/dihapus atau urutan FIFO berubah).
 */
export async function resyncItemCraftingCosts(
  tx: Prisma.TransactionClient,
  itemId: number,
) {
  const outs = await tx.stockOut.findMany({
    where: {
      itemId,
      kind: "CRAFTING",
      craftingCategoryId: { not: null },
    },
    select: {
      id: true,
      qty: true,
      unitValue: true,
      item: { select: { name: true } },
      craftingCosts: {
        select: { id: true, runId: true },
        orderBy: { id: "asc" },
      },
    },
  });

  const outsWithCosts = outs.filter((o) => o.craftingCosts.length > 0);
  if (outsWithCosts.length === 0) return;

  const sliceMap = await computeFifoSlicesForItem(tx, itemId);

  for (const out of outsWithCosts) {
    if (out.unitValue !== null && out.unitValue > 0) continue;
    const runId = out.craftingCosts[0].runId;
    const slices = sliceMap.get(out.id) ?? [{ qty: out.qty, unitPrice: 0, amount: 0 }];
    await tx.craftingCost.deleteMany({ where: { stockOutId: out.id } });
    await tx.craftingCost.createMany({
      data: slices.map((s) => ({
        runId,
        stockOutId: out.id,
        itemName: out.item.name,
        qty: s.qty,
        unitPrice: s.unitPrice,
        amount: s.amount,
      })),
    });
  }
}
