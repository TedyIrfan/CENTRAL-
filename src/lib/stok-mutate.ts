import { FinanceFund, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  recordStockExpense,
  recordStockSale,
  removeStockFinanceQty,
  syncStockExpense,
  syncStockSale,
} from "@/lib/keuangan-stock";
import {
  cleanupEmptyCraftingRuns,
  resyncItemCraftingCosts,
  syncStockOutToCrafting,
} from "@/lib/keuangan-crafting-sync";
import {
  FUNDING_OPTIONS,
  ORIGIN_OPTIONS,
  OUT_KIND_OPTIONS,
  type OutKind,
} from "@/lib/types";
import { fail, parseDate, parseEnum, parseIntField, parseText, type Fields } from "@/lib/stok-parse";
import { stockOf } from "@/lib/stok-read";

/* ------------------------------------------------------------------ */
/* Mutasi                                                              */
/* ------------------------------------------------------------------ */

const FUNDING = FUNDING_OPTIONS.map((o) => o.value);
const ORIGINS = ORIGIN_OPTIONS.map((o) => o.value);
const OUT_KINDS = OUT_KIND_OPTIONS.map((o) => o.value);
const TX_OPTS = { maxWait: 10000, timeout: 20000 };

async function requireItem(itemId: number | null | undefined, errors: Fields) {
  if (itemId === null || itemId === undefined) {
    errors.itemId = "Barang wajib dipilih";
    return null;
  }
  if (!Number.isInteger(itemId)) {
    errors.itemId = "Barang tidak valid";
    return null;
  }
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    include: { category: { select: { code: true } } },
  });
  if (!item) {
    errors.itemId = "Barang tidak ditemukan di katalog";
    return null;
  }
  return item;
}

export async function createBatch(input: Record<string, unknown>) {
  const errors: Fields = {};
  const itemId = parseIntField(input.itemId, errors, "itemId", "Barang", { min: 1, max: 2_147_483_647 });
  const qty = parseIntField(input.qty, errors, "qty", "Jumlah", { min: 1, max: 1_000_000_000 });
  const unitCost = parseIntField(input.unitCost, errors, "unitCost", "Harga modal", {
    min: 0,
    max: 1_000_000_000_000,
    optional: true,
  });
  const quality = parseIntField(input.quality, errors, "quality", "Durab", { min: 0, max: 100, optional: true });
  const funding = parseEnum(input.funding, FUNDING, errors, "funding", "Sumber dana") ?? "KAS_CT";
  const origin = parseEnum(input.origin, ORIGINS, errors, "origin", "Asal barang") ?? "BELI";
  const depositedBy = parseText(input.depositedBy, errors, "depositedBy", "Nama setor", 100) ?? null;
  const party = parseText(input.party, errors, "party", "Dari / pihak", 100) ?? null;
  const pj = parseText(input.pj, errors, "pj", "PJ", 100) ?? null;
  const note = parseText(input.note, errors, "note", "Catatan", 300) ?? null;
  const receivedAt = "date" in input ? parseDate(input.date, errors, "date", "Tanggal") : undefined;

  // Kantong keuangan dipilih manual; wajib bila transaksi ini akan jadi pengeluaran.
  const fundRaw = typeof input.fund === "string" ? input.fund.toUpperCase() : null;
  const fund =
    fundRaw && (Object.values(FinanceFund) as string[]).includes(fundRaw)
      ? (fundRaw as FinanceFund)
      : null;
  if (fundRaw && !fund) errors.fund = "Kantong keuangan tidak valid";

  const item = await requireItem(itemId ?? null, errors);

  const willCreateExpense =
    origin === "BELI" && funding !== "FREE" && unitCost !== null && unitCost !== undefined && unitCost > 0;
  if (willCreateExpense && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  const now = new Date();
  const when = receivedAt ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const created = await prisma.$transaction(async (tx) => {
    const batch = await tx.stockBatch.create({
      data: {
        itemId: item!.id,
        qtyIn: qty!,
        qtyLeft: qty!,
        unitCost: unitCost ?? null,
        quality: quality ?? null,
        funding,
        origin,
        depositedBy,
        party,
        pj,
        receivedAt: when,
        note,
      },
    });

    // Pembelian barang (bukan free/opname/setoran) otomatis jadi pengeluaran.
    if (origin === "BELI" && funding !== "FREE") {
      await recordStockExpense(tx, {
        fund: fund!,
        category: item!.category.code,
        itemName: item!.name,
        qty: qty!,
        unitPrice: unitCost ?? null,
        date: when,
        pj: pj ?? party,
        note,
        refId: batch.id,
      });
    }

    await resyncItemCraftingCosts(tx, item!.id);

    return batch;
  });

  return {
    batch: { id: created.id, qtyIn: created.qtyIn, receivedAt: created.receivedAt.toISOString() },
    item: { id: item!.id, name: item!.name, unit: item!.unit },
    stock: await stockOf(item!.id),
  };
}

export async function createOut(input: Record<string, unknown>) {
  const errors: Fields = {};
  const itemId = parseIntField(input.itemId, errors, "itemId", "Barang", { min: 1, max: 2_147_483_647 });
  const qty = parseIntField(input.qty, errors, "qty", "Jumlah", { min: 1, max: 1_000_000_000 });
  const unitValue = parseIntField(input.unitValue, errors, "unitValue", "Nilai satuan", {
    min: 0,
    max: 1_000_000_000_000,
    optional: true,
  });
  const quality = parseIntField(input.quality, errors, "quality", "Durab", {
    min: 0,
    max: 100,
    optional: true,
  });
  const kind = parseEnum(input.kind, OUT_KINDS as OutKind[], errors, "kind", "Jenis keluar") ?? "DISTRIBUSI";
  const craftingCategoryId = parseIntField(
    input.craftingCategoryId,
    errors,
    "craftingCategoryId",
    "Kategori crafting",
    { min: 1, max: 2_147_483_647, optional: true },
  );
  const craftingTitle = parseText(input.craftingTitle, errors, "craftingTitle", "Judul batch crafting", 120) ?? null;
  const party = parseText(input.party, errors, "party", "Untuk / pihak", 100) ?? null;
  const pj = parseText(input.pj, errors, "pj", "PJ", 100) ?? null;
  const note = parseText(input.note, errors, "note", "Catatan", 300) ?? null;
  const occurredAt = "date" in input ? parseDate(input.date, errors, "date", "Tanggal") : undefined;

  // Kantong keuangan dipilih manual; wajib bila penjualan ini punya harga.
  const fundRaw = typeof input.fund === "string" ? input.fund.toUpperCase() : null;
  const fund =
    fundRaw && (Object.values(FinanceFund) as string[]).includes(fundRaw)
      ? (fundRaw as FinanceFund)
      : null;
  if (fundRaw && !fund) errors.fund = "Kantong keuangan tidak valid";

  const item = await requireItem(itemId ?? null, errors);

  if (kind === "CRAFTING" && craftingCategoryId !== null && craftingCategoryId !== undefined) {
    const exists = await prisma.craftingCategory.findUnique({
      where: { id: craftingCategoryId },
      select: { id: true },
    });
    if (!exists) errors.craftingCategoryId = "Kategori crafting tidak ditemukan";
  }

  const willCreateSale = kind === "JUAL" && unitValue !== null && unitValue !== undefined && unitValue > 0;
  if (willCreateSale && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  const now = new Date();
  const when = occurredAt ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const finalCraftingCategoryId = kind === "CRAFTING" ? (craftingCategoryId ?? null) : null;
  const storedUnitValue = kind === "JUAL" || kind === "CRAFTING" ? (unitValue ?? null) : null;

  const result = await prisma.$transaction(async (tx) => {
    const batches = await tx.stockBatch.findMany({
      where: { itemId: item!.id, qtyLeft: { gt: 0 } },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      select: { id: true, qtyLeft: true },
    });
    const available = batches.reduce((n, b) => n + b.qtyLeft, 0);
    if (available < qty!) {
      throw new ApiError(422, `Stok ${item!.name} tinggal ${available} ${item!.unit}`, {
        qty: `Stok tersedia cuma ${available} ${item!.unit}`,
      });
    }

    let remaining = qty!;
    for (const batch of batches) {
      if (remaining === 0) break;
      const take = Math.min(batch.qtyLeft, remaining);
      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { qtyLeft: { decrement: take } },
      });
      remaining -= take;
    }

    const created = await tx.stockOut.create({
      data: {
        itemId: item!.id,
        kind,
        craftingCategoryId: finalCraftingCategoryId,
        qty: qty!,
        unitValue: storedUnitValue,
        quality: quality ?? null,
        party,
        pj,
        occurredAt: when,
        note,
      },
    });

    // Hanya penjualan yang punya harga yang masuk ke Keuangan.
    if (kind === "JUAL") {
      await recordStockSale(tx, {
        fund: fund!,
        category: item!.category.code,
        itemName: item!.name,
        qty: qty!,
        unitPrice: unitValue ?? null,
        date: when,
        pj: pj ?? party,
        note,
        party,
        refId: created.id,
      });
    }

    await syncStockOutToCrafting(tx, {
      stockOutId: created.id,
      itemId: item!.id,
      itemName: item!.name,
      kind,
      qty: qty!,
      date: when,
      craftingCategoryId: finalCraftingCategoryId,
      craftingTitle,
      overrideUnitPrice: kind === "CRAFTING" ? storedUnitValue : null,
    });

    return created;
  });

  return {
    out: { id: result.id, qty: result.qty, occurredAt: result.occurredAt.toISOString() },
    item: { id: item!.id, name: item!.name, unit: item!.unit },
    stock: await stockOf(item!.id),
  };
}

function parseFundField(raw: unknown, errors: Fields): FinanceFund | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const upper = typeof raw === "string" ? raw.toUpperCase() : "";
  if ((Object.values(FinanceFund) as string[]).includes(upper)) {
    return upper as FinanceFund;
  }
  errors.fund = "Kantong keuangan tidak valid";
  return null;
}

/**
 * Hitung ulang `qtyLeft` seluruh batch satu barang memakai urutan FIFO
 * (batch terlama dikonsumsi lebih dulu) agar selalu konsisten setelah edit/hapus.
 */
async function recalculateItemFifo(
  tx: Prisma.TransactionClient,
  itemId: number,
  unit: string,
  errorField?: string,
) {
  const [batches, outAgg] = await Promise.all([
    tx.stockBatch.findMany({
      where: { itemId },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      select: { id: true, qtyIn: true, qtyLeft: true },
    }),
    tx.stockOut.aggregate({ where: { itemId }, _sum: { qty: true } }),
  ]);

  const totalIn = batches.reduce((n, b) => n + b.qtyIn, 0);
  const totalOut = outAgg._sum.qty ?? 0;

  if (totalIn < totalOut) {
    const msg = `Total stok masuk (${totalIn} ${unit}) kurang dari total keluar (${totalOut} ${unit})`;
    throw new ApiError(422, msg, errorField ? { [errorField]: msg } : undefined);
  }

  let remainingOut = totalOut;
  for (const batch of batches) {
    const consumed = Math.min(batch.qtyIn, remainingOut);
    const nextLeft = batch.qtyIn - consumed;
    if (nextLeft !== batch.qtyLeft) {
      await tx.stockBatch.update({ where: { id: batch.id }, data: { qtyLeft: nextLeft } });
    }
    remainingOut -= consumed;
  }
}

export async function updateBatch(id: number, input: Record<string, unknown>) {
  const current = await prisma.stockBatch.findUnique({
    where: { id },
    include: { item: { include: { category: { select: { code: true } } } } },
  });
  if (!current) throw new ApiError(404, "Catatan barang masuk tidak ditemukan");

  const existingFinance = await prisma.financeEntry.findUnique({
    where: { source_refId: { source: "BERANGKAS_MASUK", refId: id } },
    select: { id: true, fund: true, qty: true, unitPrice: true, debit: true },
  });

  const errors: Fields = {};
  const nextQty =
    "qty" in input
      ? (parseIntField(input.qty, errors, "qty", "Jumlah", { min: 1, max: 1_000_000_000 }) ?? current.qtyIn)
      : current.qtyIn;
  const nextUnitCost =
    "unitCost" in input
      ? (parseIntField(input.unitCost, errors, "unitCost", "Harga modal", {
          min: 0,
          max: 1_000_000_000_000,
          optional: true,
        }) ?? null)
      : current.unitCost;
  const nextQuality =
    "quality" in input
      ? (parseIntField(input.quality, errors, "quality", "Durab", {
          min: 0,
          max: 100,
          optional: true,
        }) ?? null)
      : current.quality;
  const rawFunding =
    "funding" in input
      ? (parseEnum(input.funding, FUNDING, errors, "funding", "Sumber dana") ?? current.funding)
      : current.funding;
  const rawOrigin =
    "origin" in input
      ? (parseEnum(input.origin, ORIGINS, errors, "origin", "Asal barang") ?? current.origin)
      : current.origin;
  const nextDepositedBy =
    "depositedBy" in input
      ? (parseText(input.depositedBy, errors, "depositedBy", "Nama setor", 100) ?? null)
      : current.depositedBy;
  const nextParty =
    "party" in input ? (parseText(input.party, errors, "party", "Dari / pihak", 100) ?? null) : current.party;
  const nextPj =
    "pj" in input
      ? (parseText(input.pj, errors, "pj", "PJ", 100) ?? null)
      : "party" in input
        ? null
        : current.pj;
  const nextNote =
    "note" in input ? (parseText(input.note, errors, "note", "Catatan", 300) ?? null) : current.note;
  const nextDate =
    "date" in input ? (parseDate(input.date, errors, "date", "Tanggal") ?? current.receivedAt) : current.receivedAt;
  const nextFund = "fund" in input ? parseFundField(input.fund, errors) : (existingFinance?.fund ?? null);

  // Jika user mengisi harga modal + kantong keuangan pada batch stok awal (OPNAME/FREE)
  // lewat form edit (yang tidak mengirim origin/funding), promosikan ke BELI / KAS_CT agar
  // kantong dan catatan Keuangan benar-benar tersimpan.
  const promoteToPaid =
    "fund" in input &&
    nextFund !== null &&
    nextUnitCost !== null &&
    nextUnitCost > 0;
  const nextFunding =
    !("funding" in input) && rawFunding === "FREE" && promoteToPaid ? "KAS_CT" : rawFunding;
  const nextOrigin =
    !("origin" in input) && rawOrigin === "OPNAME" && promoteToPaid ? "BELI" : rawOrigin;

  if (current.item.trackMode === "SERIAL" && nextQty !== current.qtyIn) {
    errors.qty = "Jumlah senjata mengikuti daftar SN — ubah di halaman detail senjata";
  }

  const isExpenseBatch = (nextOrigin === "BELI" || Boolean(existingFinance)) && nextFunding !== "FREE";
  const willHaveExpense = isExpenseBatch && nextUnitCost !== null && nextUnitCost > 0;
  if (willHaveExpense && !nextFund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  const updated = await prisma.$transaction(async (tx) => {
    const batch = await tx.stockBatch.update({
      where: { id },
      data: {
        qtyIn: nextQty,
        unitCost: nextUnitCost,
        quality: nextQuality,
        funding: nextFunding,
        origin: nextOrigin,
        depositedBy: nextDepositedBy,
        party: nextParty,
        pj: nextPj,
        receivedAt: nextDate,
        note: nextNote,
      },
    });

    await recalculateItemFifo(tx, current.itemId, current.item.unit, "qty");
    await resyncItemCraftingCosts(tx, current.itemId);

    const isAggregatedFinance =
      existingFinance !== null &&
      existingFinance.qty !== null &&
      existingFinance.qty > current.qtyIn;

    if (isAggregatedFinance && isExpenseBatch && nextUnitCost !== null && nextUnitCost > 0 && nextFund) {
      const qtyDelta = nextQty - current.qtyIn;
      const nextFinQty = existingFinance.qty! + qtyDelta;
      const prevUnitPx = current.unitCost ?? existingFinance.unitPrice ?? 0;
      const nextDebit = Math.max(
        0,
        existingFinance.debit - current.qtyIn * prevUnitPx + nextQty * nextUnitCost,
      );
      if (nextFinQty <= 0 || nextDebit <= 0) {
        await tx.financeEntry.delete({ where: { id: existingFinance.id } });
      } else {
        await tx.financeEntry.update({
          where: { id: existingFinance.id },
          data: {
            fund: nextFund,
            qty: nextFinQty,
            unitPrice: nextUnitCost,
            debit: nextDebit,
            date: nextDate,
          },
        });
      }
    } else {
      await syncStockExpense(tx, {
        active: isExpenseBatch,
        fund: nextFund,
        category: current.item.category.code,
        itemName: current.item.name,
        qty: nextQty,
        unitPrice: nextUnitCost,
        date: nextDate,
        pj: nextPj ?? nextParty,
        note: nextNote,
        refId: id,
      });
    }

    if (current.item.trackMode === "SERIAL") {
      await tx.vaultItem.updateMany({
        where: { batchId: id },
        data: {
          unitCost: nextUnitCost,
          acquiredAt: nextDate,
          depositedBy: nextDepositedBy,
          enteredBy: nextParty,
          note: nextNote,
        },
      });
    }

    return batch;
  }, TX_OPTS);

  return {
    batch: { id: updated.id, qtyIn: updated.qtyIn, receivedAt: updated.receivedAt.toISOString() },
    item: { id: current.item.id, name: current.item.name, unit: current.item.unit },
    stock: await stockOf(current.itemId),
  };
}

export async function deleteBatch(id: number) {
  const current = await prisma.stockBatch.findUnique({
    where: { id },
    include: { item: { select: { id: true, name: true, unit: true, trackMode: true } } },
  });
  if (!current) throw new ApiError(404, "Catatan barang masuk tidak ditemukan");
  if (current.item.trackMode === "SERIAL") {
    throw new ApiError(422, "Hapus unit senjata dilakukan dari halaman detail senjata");
  }

  await prisma.$transaction(async (tx) => {
    await tx.stockBatch.delete({ where: { id } });
    await recalculateItemFifo(tx, current.itemId, current.item.unit);
    await resyncItemCraftingCosts(tx, current.itemId);
    await removeStockFinanceQty(tx, {
      source: "BERANGKAS_MASUK",
      refId: id,
      itemId: current.itemId,
      date: current.receivedAt,
      removedQty: current.qtyIn,
      unitPriceHint: current.unitCost,
      recordDeleted: true,
      oldRecordQty: current.qtyIn,
    });
  }, TX_OPTS);

  return {
    id,
    item: { id: current.item.id, name: current.item.name, unit: current.item.unit },
    stock: await stockOf(current.itemId),
  };
}

export async function updateOut(id: number, input: Record<string, unknown>) {
  const current = await prisma.stockOut.findUnique({
    where: { id },
    include: { item: { include: { category: { select: { code: true } } } } },
  });
  if (!current) throw new ApiError(404, "Catatan barang keluar tidak ditemukan");

  const existingFinance = await prisma.financeEntry.findUnique({
    where: { source_refId: { source: "BERANGKAS_JUAL", refId: id } },
    select: { fund: true },
  });

  const errors: Fields = {};
  const nextQty =
    "qty" in input
      ? (parseIntField(input.qty, errors, "qty", "Jumlah", { min: 1, max: 1_000_000_000 }) ?? current.qty)
      : current.qty;
  const nextKind =
    "kind" in input
      ? (parseEnum(input.kind, OUT_KINDS as OutKind[], errors, "kind", "Jenis keluar") ?? current.kind)
      : current.kind;
  const parsedCraftingCatId =
    "craftingCategoryId" in input
      ? parseIntField(input.craftingCategoryId, errors, "craftingCategoryId", "Kategori crafting", {
          min: 1,
          max: 2_147_483_647,
          optional: true,
        })
      : current.craftingCategoryId;
  const nextCraftingCategoryId = nextKind === "CRAFTING" ? (parsedCraftingCatId ?? null) : null;
  const craftingTitle =
    "craftingTitle" in input
      ? (parseText(input.craftingTitle, errors, "craftingTitle", "Judul batch crafting", 120) ?? null)
      : undefined;
  const rawUnitValue =
    "unitValue" in input
      ? (parseIntField(input.unitValue, errors, "unitValue", "Nilai satuan", {
          min: 0,
          max: 1_000_000_000_000,
          optional: true,
        }) ?? null)
      : current.unitValue;
  const nextUnitValue = nextKind === "JUAL" || nextKind === "CRAFTING" ? rawUnitValue : null;
  const nextQuality =
    "quality" in input
      ? (parseIntField(input.quality, errors, "quality", "Durab", {
          min: 0,
          max: 100,
          optional: true,
        }) ?? null)
      : current.quality;
  const nextParty =
    "party" in input ? (parseText(input.party, errors, "party", "Untuk / pihak", 100) ?? null) : current.party;
  const nextPj =
    "pj" in input ? (parseText(input.pj, errors, "pj", "PJ", 100) ?? null) : current.pj;
  const nextNote =
    "note" in input ? (parseText(input.note, errors, "note", "Catatan", 300) ?? null) : current.note;
  const nextDate =
    "date" in input ? (parseDate(input.date, errors, "date", "Tanggal") ?? current.occurredAt) : current.occurredAt;
  const nextFund = "fund" in input ? parseFundField(input.fund, errors) : (existingFinance?.fund ?? null);

  if (current.item.trackMode === "SERIAL" && nextQty !== current.qty) {
    errors.qty = "Jumlah senjata mengikuti daftar SN — ubah di halaman detail senjata";
  }

  if (nextKind === "CRAFTING" && nextCraftingCategoryId !== null) {
    const exists = await prisma.craftingCategory.findUnique({
      where: { id: nextCraftingCategoryId },
      select: { id: true },
    });
    if (!exists) errors.craftingCategoryId = "Kategori crafting tidak ditemukan";
  }

  const willHaveSale = nextKind === "JUAL" && nextUnitValue !== null && nextUnitValue > 0;
  if (willHaveSale && !nextFund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  const updated = await prisma.$transaction(async (tx) => {
    const out = await tx.stockOut.update({
      where: { id },
      data: {
        qty: nextQty,
        kind: nextKind,
        craftingCategoryId: nextCraftingCategoryId,
        unitValue: nextUnitValue,
        quality: nextQuality,
        party: nextParty,
        pj: nextPj,
        occurredAt: nextDate,
        note: nextNote,
      },
    });

    await recalculateItemFifo(tx, current.itemId, current.item.unit, "qty");

    await syncStockSale(tx, {
      active: nextKind === "JUAL",
      fund: nextFund,
      category: current.item.category.code,
      itemName: current.item.name,
      qty: nextQty,
      unitPrice: nextUnitValue,
      date: nextDate,
      pj: nextPj ?? nextParty,
      note: nextNote,
      refId: id,
    });

    await syncStockOutToCrafting(tx, {
      stockOutId: id,
      itemId: current.itemId,
      itemName: current.item.name,
      kind: nextKind,
      qty: nextQty,
      date: nextDate,
      craftingCategoryId: nextCraftingCategoryId,
      craftingTitle,
      overrideUnitPrice: nextKind === "CRAFTING" ? nextUnitValue : null,
    });
    await resyncItemCraftingCosts(tx, current.itemId);

    if (current.item.trackMode === "SERIAL") {
      await tx.vaultItem.updateMany({
        where: { outId: id },
        data: {
          salePrice: nextUnitValue,
          leftAt: nextDate,
          holder: nextParty,
          releasedBy: nextPj,
          note: nextNote,
        },
      });
    }

    return out;
  }, TX_OPTS);

  return {
    out: { id: updated.id, qty: updated.qty, occurredAt: updated.occurredAt.toISOString() },
    item: { id: current.item.id, name: current.item.name, unit: current.item.unit },
    stock: await stockOf(current.itemId),
  };
}

export async function deleteOut(id: number) {
  const current = await prisma.stockOut.findUnique({
    where: { id },
    include: { item: { select: { id: true, name: true, unit: true, trackMode: true } } },
  });
  if (!current) throw new ApiError(404, "Catatan barang keluar tidak ditemukan");
  if (current.item.trackMode === "SERIAL") {
    throw new ApiError(422, "Hapus transaksi keluar senjata dilakukan dari halaman detail senjata");
  }

  await prisma.$transaction(async (tx) => {
    const prevCosts = await tx.craftingCost.findMany({
      where: { stockOutId: id },
      select: { runId: true },
    });
    await tx.stockOut.delete({ where: { id } });
    await recalculateItemFifo(tx, current.itemId, current.item.unit);
    await removeStockFinanceQty(tx, {
      source: "BERANGKAS_JUAL",
      refId: id,
      itemId: current.itemId,
      date: current.occurredAt,
      removedQty: current.qty,
      unitPriceHint: current.unitValue,
      recordDeleted: true,
      oldRecordQty: current.qty,
    });
    await cleanupEmptyCraftingRuns(
      tx,
      prevCosts.map((c) => c.runId),
    );
    await resyncItemCraftingCosts(tx, current.itemId);
  }, TX_OPTS);

  return {
    id,
    item: { id: current.item.id, name: current.item.name, unit: current.item.unit },
    stock: await stockOf(current.itemId),
  };
}
