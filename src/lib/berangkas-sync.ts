import type { FinanceFund, OutKind, Prisma, StockBatch, StockOut, VaultItem, WeaponStatus } from "@prisma/client";
import {
  deleteStockFinance,
  recordStockExpense,
  recordStockSale,
  syncStockExpense,
  syncStockSale,
} from "@/lib/keuangan-stock";
import { fail } from "@/lib/berangkas-parse";

export const OUT_WEAPON_STATUSES = new Set<WeaponStatus>([
  "TERJUAL",
  "DIPINJAM",
  "JAMINAN",
  "HILANG",
  "DILOOTING",
  "RUSAK",
]);

export function statusToOutKind(status: WeaponStatus): OutKind {
  if (status === "TERJUAL") return "JUAL";
  if (status === "DIPINJAM" || status === "JAMINAN") return "WD";
  if (status === "HILANG") return "HILANG";
  if (status === "DILOOTING") return "DILOOTING";
  if (status === "RUSAK") return "RUSAK";
  return "DISTRIBUSI";
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function dayKey(d: Date | null | undefined): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

function sameDay(a: Date | null | undefined, b: Date | null | undefined): boolean {
  return dayKey(a) === dayKey(b);
}

function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = a?.trim().toLowerCase() ?? "";
  const y = b?.trim().toLowerCase() ?? "";
  return x !== "" && x === y;
}

/** Hitung ulang qtyLeft semua batch satu barang memakai urutan FIFO secara aman. */
export async function recalculateItemFifoSafe(tx: Prisma.TransactionClient, itemId: number) {
  const [batches, outAgg] = await Promise.all([
    tx.stockBatch.findMany({
      where: { itemId },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      select: { id: true, qtyIn: true, qtyLeft: true },
    }),
    tx.stockOut.aggregate({ where: { itemId }, _sum: { qty: true } }),
  ]);

  let remainingOut = outAgg._sum.qty ?? 0;
  for (const batch of batches) {
    const consumed = Math.min(batch.qtyIn, Math.max(0, remainingOut));
    const nextLeft = batch.qtyIn - consumed;
    if (nextLeft !== batch.qtyLeft) {
      await tx.stockBatch.update({ where: { id: batch.id }, data: { qtyLeft: nextLeft } });
    }
    remainingOut -= consumed;
  }
}

/** Temukan StockBatch yang terhubung dengan unit SN (langsung via batchId atau cocokkan data lama). */
export async function findLinkedBatch(
  tx: Prisma.TransactionClient,
  unit: Pick<VaultItem, "batchId" | "itemId" | "acquiredAt" | "unitCost" | "enteredBy" | "createdAt">,
): Promise<StockBatch | null> {
  if (unit.batchId !== null) {
    return tx.stockBatch.findUnique({ where: { id: unit.batchId } });
  }
  if (unit.itemId === null) return null;

  const candidates = await tx.stockBatch.findMany({
    where: { itemId: unit.itemId },
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
  });
  if (candidates.length === 0) return null;

  let best: StockBatch | null = null;
  let bestScore = 0;
  for (const b of candidates) {
    let score = 0;
    const diffMs = Math.abs(b.createdAt.getTime() - unit.createdAt.getTime());
    if (diffMs <= 5000) score += 10;
    if (unit.acquiredAt && sameDay(b.receivedAt, unit.acquiredAt)) score += 8;
    if (unit.unitCost !== null && b.unitCost === unit.unitCost) score += 6;
    if (sameText(b.party, unit.enteredBy) || sameText(b.pj, unit.enteredBy)) score += 4;
    if (unit.unitCost !== null && unit.unitCost > 0 && b.origin === "BELI") score += 2;
    if (unit.unitCost === null && b.origin === "OPNAME") score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }

  if (best && bestScore >= 6) return best;
  if (candidates.length === 1 && unit.acquiredAt === null) return candidates[0];
  return null;
}

/** Temukan StockOut yang terhubung dengan unit SN (langsung via outId atau cocokkan data lama). */
export async function findLinkedOut(
  tx: Prisma.TransactionClient,
  unit: Pick<VaultItem, "outId" | "itemId" | "status" | "leftAt" | "salePrice" | "holder" | "releasedBy">,
): Promise<StockOut | null> {
  if (unit.outId !== null) {
    return tx.stockOut.findUnique({ where: { id: unit.outId } });
  }
  if (unit.itemId === null || !OUT_WEAPON_STATUSES.has(unit.status)) return null;

  const candidates = await tx.stockOut.findMany({
    where: { itemId: unit.itemId },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
  });
  if (candidates.length === 0) return null;

  const expectedKind = statusToOutKind(unit.status);
  let best: StockOut | null = null;
  let bestScore = 0;
  for (const o of candidates) {
    let score = 0;
    if (unit.leftAt && sameDay(o.occurredAt, unit.leftAt)) score += 8;
    if (o.kind === expectedKind) score += 5;
    if (unit.salePrice !== null && o.unitValue === unit.salePrice) score += 5;
    if (sameText(o.party, unit.holder)) score += 4;
    if (sameText(o.pj, unit.releasedBy)) score += 4;
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }

  return best && bestScore >= 8 ? best : null;
}

/** Kurangi 1 unit dari catatan Keuangan yang tertaut ke batch/stock-out, atau hapus bila habis. */
async function shrinkFinanceEntry(
  tx: Prisma.TransactionClient,
  source: "BERANGKAS_MASUK" | "BERANGKAS_JUAL",
  refId: number,
  oldQty: number,
  newQty: number,
  unitPriceHint: number | null,
) {
  if (newQty <= 0) {
    await deleteStockFinance(tx, source, refId);
    return;
  }

  const existing = await tx.financeEntry.findUnique({
    where: { source_refId: { source, refId } },
  });
  if (!existing) return;

  let nextFinQty: number;
  let nextAmount: number;
  if (existing.qty === oldQty) {
    nextFinQty = newQty;
    const unitPx = existing.unitPrice ?? unitPriceHint ?? 0;
    nextAmount = nextFinQty * unitPx;
  } else {
    nextFinQty = (existing.qty ?? oldQty) - 1;
    const unitPx = unitPriceHint ?? existing.unitPrice ?? 0;
    const prevAmount = source === "BERANGKAS_MASUK" ? existing.debit : existing.credit;
    nextAmount = Math.max(0, prevAmount - unitPx);
  }

  if (nextFinQty <= 0 || nextAmount <= 0) {
    await tx.financeEntry.delete({ where: { id: existing.id } });
    return;
  }

  await tx.financeEntry.update({
    where: { id: existing.id },
    data: {
      qty: nextFinQty,
      debit: source === "BERANGKAS_MASUK" ? nextAmount : 0,
      credit: source === "BERANGKAS_JUAL" ? nextAmount : 0,
    },
  });
}

async function removeOneFromBatch(
  tx: Prisma.TransactionClient,
  batch: StockBatch,
  unitCostHint: number | null,
) {
  if (batch.qtyIn <= 1) {
    await tx.stockBatch.delete({ where: { id: batch.id } });
    await deleteStockFinance(tx, "BERANGKAS_MASUK", batch.id);
    return;
  }
  const nextQty = batch.qtyIn - 1;
  await tx.stockBatch.update({ where: { id: batch.id }, data: { qtyIn: nextQty } });
  await shrinkFinanceEntry(
    tx,
    "BERANGKAS_MASUK",
    batch.id,
    batch.qtyIn,
    nextQty,
    unitCostHint ?? batch.unitCost,
  );
}

async function removeOneFromOut(
  tx: Prisma.TransactionClient,
  out: StockOut,
  salePriceHint: number | null,
) {
  if (out.qty <= 1) {
    await tx.stockOut.delete({ where: { id: out.id } });
    await deleteStockFinance(tx, "BERANGKAS_JUAL", out.id);
    return;
  }
  const nextQty = out.qty - 1;
  await tx.stockOut.update({ where: { id: out.id }, data: { qty: nextQty } });
  await shrinkFinanceEntry(
    tx,
    "BERANGKAS_JUAL",
    out.id,
    out.qty,
    nextQty,
    salePriceHint ?? out.unitValue,
  );
}

/** Sinkronkan stok & Keuangan saat 1 unit SN dihapus. */
export async function syncVaultDelete(tx: Prisma.TransactionClient, unit: VaultItem) {
  const linkedOut = await findLinkedOut(tx, unit);
  if (linkedOut) {
    await removeOneFromOut(tx, linkedOut, unit.salePrice);
  }

  const linkedBatch = await findLinkedBatch(tx, unit);
  if (linkedBatch) {
    await removeOneFromBatch(tx, linkedBatch, unit.unitCost);
  }

  if (unit.itemId !== null) {
    await recalculateItemFifoSafe(tx, unit.itemId);
  }
}

export type VaultSyncFunds = {
  fund?: FinanceFund | null;
  fundProvided?: boolean;
  saleFund?: FinanceFund | null;
  saleFundProvided?: boolean;
};

/** Sinkronkan stok & Keuangan saat 1 unit SN diedit (harga modal, harga jual, status, kantong, tanggal, PJ). */
export async function syncVaultUpdate(
  tx: Prisma.TransactionClient,
  prev: VaultItem,
  next: VaultItem,
  opts: VaultSyncFunds,
) {
  if (next.itemId === null) return;
  const item = await tx.item.findUnique({
    where: { id: next.itemId },
    include: { category: { select: { code: true } } },
  });
  if (!item) return;

  const category = item.category.code;
  let needFifo = false;

  // ---------- 1. Bagian Masuk (Harga modal → Pengeluaran) ----------
  const inChanged =
    prev.unitCost !== next.unitCost ||
    !sameDay(prev.acquiredAt, next.acquiredAt) ||
    prev.enteredBy !== next.enteredBy ||
    prev.note !== next.note ||
    Boolean(opts.fundProvided);

  if (inChanged) {
    const batch = await findLinkedBatch(tx, prev);
    const existingFin = batch
      ? await tx.financeEntry.findUnique({
          where: { source_refId: { source: "BERANGKAS_MASUK", refId: batch.id } },
          select: { fund: true },
        })
      : null;
    const effectiveFund = opts.fundProvided ? (opts.fund ?? null) : (existingFin?.fund ?? null);
    const costOrFundChanged =
      prev.unitCost !== next.unitCost || (opts.fundProvided && effectiveFund !== existingFin?.fund);

    if (next.unitCost !== null && next.unitCost > 0 && !effectiveFund && (costOrFundChanged || !batch)) {
      fail({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
    }

    if (batch) {
      const when = next.acquiredAt ?? batch.receivedAt;
      if (batch.qtyIn === 1) {
        const nextOrigin =
          batch.origin === "OPNAME" && next.unitCost !== null && next.unitCost > 0 && effectiveFund
            ? "BELI"
            : batch.origin;
        await tx.stockBatch.update({
          where: { id: batch.id },
          data: {
            unitCost: next.unitCost,
            receivedAt: when,
            party: next.enteredBy,
            note: next.note,
            origin: nextOrigin,
          },
        });
        if (next.batchId !== batch.id) {
          await tx.vaultItem.update({ where: { id: next.id }, data: { batchId: batch.id } });
        }
        await syncStockExpense(tx, {
          active:
            batch.funding !== "FREE" &&
            next.unitCost !== null &&
            next.unitCost > 0 &&
            Boolean(effectiveFund),
          fund: effectiveFund,
          category,
          itemName: item.name,
          qty: 1,
          unitPrice: next.unitCost,
          date: when,
          pj: next.enteredBy,
          note: next.note,
          refId: batch.id,
        });
      } else if (
        prev.unitCost !== next.unitCost ||
        !sameDay(prev.acquiredAt, next.acquiredAt) ||
        (opts.fundProvided && effectiveFund !== existingFin?.fund)
      ) {
        // Pisahkan 1 unit ini ke batch tersendiri agar perubahan harga/kantong tidak merusak SN lain.
        await removeOneFromBatch(tx, batch, prev.unitCost);
        const splitBatch = await tx.stockBatch.create({
          data: {
            itemId: item.id,
            qtyIn: 1,
            qtyLeft: 1,
            unitCost: next.unitCost,
            origin: "BELI",
            funding: batch.funding,
            party: next.enteredBy,
            receivedAt: when,
            note: next.note,
          },
        });
        await tx.vaultItem.update({ where: { id: next.id }, data: { batchId: splitBatch.id } });
        await syncStockExpense(tx, {
          active:
            batch.funding !== "FREE" &&
            next.unitCost !== null &&
            next.unitCost > 0 &&
            Boolean(effectiveFund),
          fund: effectiveFund,
          category,
          itemName: item.name,
          qty: 1,
          unitPrice: next.unitCost,
          date: when,
          pj: next.enteredBy,
          note: next.note,
          refId: splitBatch.id,
        });
        needFifo = true;
      }
    } else if (next.unitCost !== null && next.unitCost > 0 && effectiveFund) {
      const when = next.acquiredAt ?? todayUtc();
      const createdBatch = await tx.stockBatch.create({
        data: {
          itemId: item.id,
          qtyIn: 1,
          qtyLeft: 1,
          unitCost: next.unitCost,
          origin: "BELI",
          funding: "KAS_CT",
          party: next.enteredBy,
          receivedAt: when,
          note: next.note,
        },
      });
      await tx.vaultItem.update({ where: { id: next.id }, data: { batchId: createdBatch.id } });
      await recordStockExpense(tx, {
        fund: effectiveFund,
        category,
        itemName: item.name,
        qty: 1,
        unitPrice: next.unitCost,
        date: when,
        pj: next.enteredBy,
        note: next.note,
        refId: createdBatch.id,
      });
      needFifo = true;
    }
  }

  // ---------- 2. Bagian Keluar (Status / Harga terjual → Penjualan) ----------
  const wasOut = OUT_WEAPON_STATUSES.has(prev.status);
  const isOut = OUT_WEAPON_STATUSES.has(next.status);
  const outChanged =
    prev.status !== next.status ||
    prev.salePrice !== next.salePrice ||
    !sameDay(prev.leftAt, next.leftAt) ||
    prev.holder !== next.holder ||
    prev.releasedBy !== next.releasedBy ||
    prev.note !== next.note ||
    Boolean(opts.saleFundProvided);

  if (outChanged) {
    const linkedOut = wasOut || prev.outId !== null ? await findLinkedOut(tx, prev) : null;
    const existingSaleFin = linkedOut
      ? await tx.financeEntry.findUnique({
          where: { source_refId: { source: "BERANGKAS_JUAL", refId: linkedOut.id } },
          select: { fund: true },
        })
      : null;
    const effectiveSaleFund = opts.saleFundProvided
      ? (opts.saleFund ?? null)
      : (existingSaleFin?.fund ?? null);
    const saleRelevantChange =
      prev.status !== next.status ||
      prev.salePrice !== next.salePrice ||
      (opts.saleFundProvided && effectiveSaleFund !== existingSaleFin?.fund);

    if (
      next.status === "TERJUAL" &&
      next.salePrice !== null &&
      next.salePrice > 0 &&
      !effectiveSaleFund &&
      saleRelevantChange
    ) {
      fail({ saleFund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
    }

    if (wasOut && !isOut) {
      if (linkedOut) {
        await removeOneFromOut(tx, linkedOut, prev.salePrice);
      }
      await tx.vaultItem.update({ where: { id: next.id }, data: { outId: null } });
      needFifo = true;
    } else if (!wasOut && isOut) {
      const when = next.leftAt ?? todayUtc();
      const createdOut = await tx.stockOut.create({
        data: {
          itemId: item.id,
          kind: statusToOutKind(next.status),
          qty: 1,
          unitValue: next.status === "TERJUAL" ? next.salePrice : null,
          party: next.holder,
          pj: next.releasedBy,
          occurredAt: when,
          note: next.note,
        },
      });
      await tx.vaultItem.update({
        where: { id: next.id },
        data: { outId: createdOut.id, ...(next.leftAt ? {} : { leftAt: when }) },
      });
      if (next.status === "TERJUAL" && next.salePrice !== null && next.salePrice > 0 && effectiveSaleFund) {
        await recordStockSale(tx, {
          fund: effectiveSaleFund,
          category,
          itemName: item.name,
          qty: 1,
          unitPrice: next.salePrice,
          date: when,
          pj: next.releasedBy ?? next.holder,
          note: next.note,
          party: next.holder,
          refId: createdOut.id,
        });
      }
      needFifo = true;
    } else if (wasOut && isOut) {
      if (linkedOut) {
        const when = next.leftAt ?? linkedOut.occurredAt;
        if (linkedOut.qty === 1) {
          await tx.stockOut.update({
            where: { id: linkedOut.id },
            data: {
              kind: statusToOutKind(next.status),
              unitValue: next.status === "TERJUAL" ? next.salePrice : null,
              party: next.holder,
              pj: next.releasedBy,
              occurredAt: when,
              note: next.note,
            },
          });
          if (next.outId !== linkedOut.id) {
            await tx.vaultItem.update({ where: { id: next.id }, data: { outId: linkedOut.id } });
          }
          await syncStockSale(tx, {
            active: next.status === "TERJUAL",
            fund: effectiveSaleFund,
            category,
            itemName: item.name,
            qty: 1,
            unitPrice: next.status === "TERJUAL" ? next.salePrice : null,
            date: when,
            pj: next.releasedBy ?? next.holder,
            note: next.note,
            refId: linkedOut.id,
          });
        } else if (
          prev.status !== next.status ||
          prev.salePrice !== next.salePrice ||
          !sameDay(prev.leftAt, next.leftAt) ||
          (opts.saleFundProvided && effectiveSaleFund !== existingSaleFin?.fund)
        ) {
          await removeOneFromOut(tx, linkedOut, prev.salePrice);
          const splitOut = await tx.stockOut.create({
            data: {
              itemId: item.id,
              kind: statusToOutKind(next.status),
              qty: 1,
              unitValue: next.status === "TERJUAL" ? next.salePrice : null,
              party: next.holder,
              pj: next.releasedBy,
              occurredAt: when,
              note: next.note,
            },
          });
          await tx.vaultItem.update({ where: { id: next.id }, data: { outId: splitOut.id } });
          await syncStockSale(tx, {
            active: next.status === "TERJUAL",
            fund: effectiveSaleFund,
            category,
            itemName: item.name,
            qty: 1,
            unitPrice: next.status === "TERJUAL" ? next.salePrice : null,
            date: when,
            pj: next.releasedBy ?? next.holder,
            note: next.note,
            refId: splitOut.id,
          });
          needFifo = true;
        }
      } else if (
        next.status === "TERJUAL" &&
        next.salePrice !== null &&
        next.salePrice > 0 &&
        effectiveSaleFund
      ) {
        const when = next.leftAt ?? todayUtc();
        const createdOut = await tx.stockOut.create({
          data: {
            itemId: item.id,
            kind: "JUAL",
            qty: 1,
            unitValue: next.salePrice,
            party: next.holder,
            pj: next.releasedBy,
            occurredAt: when,
            note: next.note,
          },
        });
        await tx.vaultItem.update({ where: { id: next.id }, data: { outId: createdOut.id } });
        await recordStockSale(tx, {
          fund: effectiveSaleFund,
          category,
          itemName: item.name,
          qty: 1,
          unitPrice: next.salePrice,
          date: when,
          pj: next.releasedBy ?? next.holder,
          note: next.note,
          party: next.holder,
          refId: createdOut.id,
        });
        needFifo = true;
      }
    }
  }

  if (needFifo) {
    await recalculateItemFifoSafe(tx, item.id);
  }
}
