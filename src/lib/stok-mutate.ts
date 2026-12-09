import { FinanceFund } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { recordStockExpense, recordStockSale } from "@/lib/keuangan-stock";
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
  const unitCost = parseIntField(input.unitCost, errors, "unitCost", "Harga satuan", {
    min: 0,
    max: 1_000_000_000_000,
    optional: true,
  });
  const quality = parseIntField(input.quality, errors, "quality", "Kesehatan", { min: 0, max: 100, optional: true });
  const funding = parseEnum(input.funding, FUNDING, errors, "funding", "Sumber dana") ?? "KAS_CT";
  const origin = parseEnum(input.origin, ORIGINS, errors, "origin", "Asal barang") ?? "BELI";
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
  const kind = parseEnum(input.kind, OUT_KINDS as OutKind[], errors, "kind", "Jenis keluar") ?? "DISTRIBUSI";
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

  const willCreateSale = kind === "JUAL" && unitValue !== null && unitValue !== undefined && unitValue > 0;
  if (willCreateSale && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  const now = new Date();
  const when = occurredAt ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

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
      data: { itemId: item!.id, kind, qty: qty!, unitValue: unitValue ?? null, party, pj, occurredAt: when, note },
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

    return created;
  });

  return {
    out: { id: result.id, qty: result.qty, occurredAt: result.occurredAt.toISOString() },
    item: { id: item!.id, name: item!.name, unit: item!.unit },
    stock: await stockOf(item!.id),
  };
}
