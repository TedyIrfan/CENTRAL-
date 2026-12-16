import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { resolveCategoryId } from "@/lib/stok-categories";
import { syncItemMetaToFinance } from "@/lib/keuangan-stock";
import {
  fail,
  parseDate,
  parseIntField,
  parseName,
  parseText,
  parseTrackMode,
  parseUnit,
  type Fields,
} from "@/lib/stok-parse";

/* ------------------------------------------------------------------ */
/* Katalog                                                             */
/* ------------------------------------------------------------------ */

export async function listCatalog(search?: string) {
  const items = await prisma.item.findMany({
    where: search ? { name: { contains: search, mode: "insensitive" } } : {},
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      category: { select: { id: true, code: true, label: true, hasDurab: true } },
      batches: { select: { qtyLeft: true } },
      _count: { select: { batches: true, outs: true } },
    },
  });
  return items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category.code,
    categoryId: i.categoryId,
    categoryLabel: i.category.label,
    categoryHasDurab: i.category.hasDurab,
    unit: i.unit,
    trackMode: i.trackMode,
    minStock: i.minStock,
    note: i.note,
    active: i.active,
    stock: i.batches.reduce((n, b) => n + b.qtyLeft, 0),
    txCount: i._count.batches + i._count.outs,
  }));
}

export async function createItem(input: Record<string, unknown>) {
  const errors: Fields = {};
  const name = parseName(input.name, errors);
  const categoryId = await resolveCategoryId(input, errors, { allowDefault: true });
  const unit = parseUnit(input.unit, errors) ?? "PCS";
  const explicitTrackMode = parseTrackMode(input.trackMode, errors);
  const minStock = parseIntField(input.minStock, errors, "minStock", "Stok minimum", { min: 0, max: 1_000_000_000, optional: true }) ?? 0;
  const note = parseText(input.note, errors, "note", "Catatan", 300) ?? null;

  // Stok awal: boleh langsung diisi saat barang ditambahkan, jadi tidak tampil 0.
  const openingQty = parseIntField(input.openingQty, errors, "openingQty", "Stok awal", {
    min: 0,
    max: 1_000_000_000,
    optional: true,
  }) ?? 0;
  const openingCost = parseIntField(input.openingCost, errors, "openingCost", "Harga modal", {
    min: 0,
    max: 1_000_000_000_000,
    optional: true,
  });
  const openingDate = "openingDate" in input && input.openingDate
    ? parseDate(input.openingDate, errors, "openingDate", "Tanggal stok awal")
    : undefined;

  if (Object.keys(errors).length) fail(errors);

  const existing = await prisma.item.findFirst({
    where: { name: { equals: name!, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    fail({
      name: "Nama barang sudah ada. Tambah stoknya lewat halaman barang → Barang masuk.",
    });
  }

  const category = await prisma.stockCategory.findUnique({
    where: { id: categoryId! },
    select: { code: true },
  });
  const trackMode = explicitTrackMode ?? (category?.code === "SENJATA" ? "SERIAL" : "QTY");

  const now = new Date();
  const receivedAt =
    openingDate ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.item.create({
      data: { name: name!, categoryId: categoryId!, unit, trackMode, minStock, note },
    });
    if (openingQty > 0) {
      await tx.stockBatch.create({
        data: {
          itemId: item.id,
          qtyIn: openingQty,
          qtyLeft: openingQty,
          unitCost: openingCost ?? null,
          origin: "OPNAME",
          funding: "KAS_CT",
          receivedAt,
          note: "Stok awal",
        },
      });
    }
    return item;
  });

  return { id: created.id, name: created.name, stock: openingQty };
}

export async function updateItem(id: number, input: Record<string, unknown>) {
  const current = await prisma.item.findUnique({
    where: { id },
    include: { category: { select: { id: true, code: true, label: true } } },
  });
  if (!current) throw new ApiError(404, "Barang tidak ditemukan");

  const errors: Fields = {};
  const data: Prisma.ItemUncheckedUpdateInput = {};
  if ("name" in input) data.name = parseName(input.name, errors);
  if ("categoryId" in input || "category" in input) {
    const resolved = await resolveCategoryId(input, errors);
    if (resolved !== undefined) data.categoryId = resolved;
  }
  if ("unit" in input) data.unit = parseUnit(input.unit, errors);
  if ("trackMode" in input) data.trackMode = parseTrackMode(input.trackMode, errors);
  if ("minStock" in input) {
    data.minStock = parseIntField(input.minStock, errors, "minStock", "Stok minimum", {
      min: 0,
      max: 1_000_000_000,
      optional: true,
    }) ?? 0;
  }
  if ("note" in input) data.note = parseText(input.note, errors, "note", "Catatan", 300);
  if ("active" in input) data.active = input.active !== false;
  if (Object.keys(errors).length) fail(errors);
  if (Object.keys(data).length === 0) throw new ApiError(400, "Tidak ada field yang diubah");

  if (typeof data.name === "string") {
    const dup = await prisma.item.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" }, id: { not: id } },
      select: { id: true },
    });
    if (dup) fail({ name: "Nama barang sudah ada di katalog" });
  }

  const nextCategoryId =
    typeof data.categoryId === "number" && data.categoryId !== current.categoryId
      ? data.categoryId
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.item.update({ where: { id }, data });
    let nextCategoryCode = current.category.code;
    if (nextCategoryId !== null) {
      const nextCat = await tx.stockCategory.findUnique({
        where: { id: nextCategoryId },
        select: { code: true, label: true },
      });
      if (nextCat) {
        nextCategoryCode = nextCat.code;
        await tx.stockCategoryMove.create({
          data: {
            itemId: id,
            fromCategory: current.category.label,
            toCategory: nextCat.label,
          },
        });
      }
    }
    const nameChanged = item.name !== current.name;
    if (nameChanged) {
      await tx.vaultItem.updateMany({ where: { itemId: id }, data: { name: item.name } });
    }
    if (nameChanged || nextCategoryId !== null) {
      await syncItemMetaToFinance(tx, {
        itemId: id,
        itemName: item.name,
        categoryCode: nextCategoryCode,
      });
    }
    return item;
  });

  return { id: updated.id, name: updated.name };
}

export async function itemDeleteSummary(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: {
      batches: { select: { id: true } },
      outs: { select: { id: true } },
      _count: { select: { units: true } },
    },
  });
  if (!item) throw new ApiError(404, "Barang tidak ditemukan");

  const batchIds = item.batches.map((b) => b.id);
  const outIds = item.outs.map((o) => o.id);
  const [finIn, finOut] = await Promise.all([
    batchIds.length
      ? prisma.financeEntry.count({
          where: { source: "BERANGKAS_MASUK", refId: { in: batchIds } },
        })
      : 0,
    outIds.length
      ? prisma.financeEntry.count({
          where: { source: "BERANGKAS_JUAL", refId: { in: outIds } },
        })
      : 0,
  ]);

  return {
    id: item.id,
    name: item.name,
    trackMode: item.trackMode,
    counts: {
      batches: batchIds.length,
      outs: outIds.length,
      units: item._count.units,
      financeEntries: finIn + finOut,
    },
  };
}

/**
 * Hapus 1 jenis barang beserta seluruh riwayat stok, unit SN, dan catatan Keuangan
 * (BERANGKAS_MASUK & BERANGKAS_JUAL) yang terkait dalam satu transaksi.
 */
export async function deleteItem(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: {
      batches: { select: { id: true } },
      outs: { select: { id: true } },
    },
  });
  if (!item) throw new ApiError(404, "Barang tidak ditemukan");

  const batchIds = item.batches.map((b) => b.id);
  const outIds = item.outs.map((o) => o.id);

  const deleted = await prisma.$transaction(async (tx) => {
    const [delFinIn, delFinOut] = await Promise.all([
      batchIds.length
        ? tx.financeEntry.deleteMany({
            where: { source: "BERANGKAS_MASUK", refId: { in: batchIds } },
          })
        : { count: 0 },
      outIds.length
        ? tx.financeEntry.deleteMany({
            where: { source: "BERANGKAS_JUAL", refId: { in: outIds } },
          })
        : { count: 0 },
    ]);

    const delUnits = await tx.vaultItem.deleteMany({ where: { itemId: id } });
    const delOuts = await tx.stockOut.deleteMany({ where: { itemId: id } });
    const delBatches = await tx.stockBatch.deleteMany({ where: { itemId: id } });
    await tx.item.delete({ where: { id } });

    return {
      batches: delBatches.count,
      outs: delOuts.count,
      units: delUnits.count,
      financeEntries: delFinIn.count + delFinOut.count,
    };
  }, { maxWait: 10000, timeout: 20000 });

  return { id, name: item.name, deleted };
}
