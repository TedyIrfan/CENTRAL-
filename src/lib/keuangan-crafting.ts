import { FinanceFund } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  fail,
  parseDate,
  parseFund,
  parseOptionalInt,
  parseText,
  type Fields,
} from "@/lib/keuangan-parse";

type CostValues = { itemName: string; qty: number; unitPrice: number; amount: number };

function costValues(input: unknown, index: number): CostValues {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    fail({ costs: `Biaya #${index + 1} tidak valid` });
  }
  const row = input as Record<string, unknown>;
  const itemName = parseText(row.itemName, 120);
  const qty = parseOptionalInt(row.qty);
  const unitPrice = parseOptionalInt(row.unitPrice);
  const amount = parseOptionalInt(row.amount);
  const errors: Fields = {};
  if (!itemName) errors.costs = `Nama bahan #${index + 1} wajib diisi`;
  if (qty === undefined || qty === null || qty <= 0) errors.costs = `Qty bahan #${index + 1} harus > 0`;
  if (unitPrice === undefined || unitPrice === null) errors.costs = `Harga bahan #${index + 1} tidak valid`;
  if (Object.keys(errors).length) fail(errors);
  const q = qty as number;
  const p = unitPrice as number;
  return {
    itemName: itemName as string,
    qty: q,
    unitPrice: p,
    amount: amount ?? q * p,
  };
}

function craftingValues(
  input: Record<string, unknown>,
  existing?: {
    fund: FinanceFund;
    categoryId: number | null;
    title: string;
    date: Date;
    saleTotal: number;
    note: string | null;
  },
) {
  const errors: Fields = {};
  const fund = input.fund !== undefined || !existing ? parseFund(input.fund, errors) : existing.fund;
  const date = input.date !== undefined || !existing ? parseDate(input.date, errors) : existing.date;
  const titleRaw = input.title !== undefined || !existing ? parseText(input.title, 120) : existing.title;
  if (!titleRaw) errors.title = "Judul crafting wajib diisi";
  const saleTotalRaw = input.saleTotal !== undefined ? parseOptionalInt(input.saleTotal) : (existing?.saleTotal ?? 0);
  if (saleTotalRaw === undefined) errors.saleTotal = "Total jual tidak valid";
  const note =
    input.note !== undefined ? (parseText(input.note, 300) ?? null) : (existing?.note ?? null);

  let categoryId: number | null = existing?.categoryId ?? null;
  if (input.categoryId !== undefined) {
    if (input.categoryId === null || input.categoryId === "") {
      categoryId = null;
    } else {
      const parsedCat = parseOptionalInt(input.categoryId, 2_147_483_647);
      if (!parsedCat || parsedCat <= 0) {
        errors.categoryId = "Kategori crafting tidak valid";
      } else {
        categoryId = parsedCat;
      }
    }
  }

  const rawCosts = input.costs;
  if (rawCosts !== undefined && !Array.isArray(rawCosts)) {
    errors.costs = "Daftar biaya tidak valid";
  }
  if (Object.keys(errors).length) fail(errors);

  const costs = Array.isArray(rawCosts) ? rawCosts.map(costValues) : [];
  return {
    fund: fund as FinanceFund,
    categoryId,
    title: titleRaw as string,
    date: date as Date,
    saleTotal: saleTotalRaw ?? 0,
    note,
    costs,
  };
}

async function ensureCraftingCategoryExists(categoryId: number | null) {
  if (categoryId === null) return;
  const cat = await prisma.craftingCategory.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });
  if (!cat) fail({ categoryId: "Kategori crafting tidak ditemukan" });
}

export async function createCraftingRun(input: Record<string, unknown>) {
  const values = craftingValues(input);
  await ensureCraftingCategoryExists(values.categoryId);
  const row = await prisma.craftingRun.create({
    data: {
      fund: values.fund,
      categoryId: values.categoryId,
      title: values.title,
      date: values.date,
      saleTotal: values.saleTotal,
      note: values.note,
      costs: { create: values.costs },
    },
    include: {
      category: { select: { id: true, name: true } },
      costs: { orderBy: { id: "asc" } },
    },
  });
  const expenseTotal = row.costs.reduce((n, c) => n + c.amount, 0);
  return {
    id: row.id,
    fund: row.fund,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    title: row.title,
    date: row.date.toISOString().slice(0, 10),
    saleTotal: row.saleTotal,
    expenseTotal,
    laba: row.saleTotal - expenseTotal,
    note: row.note,
    costs: row.costs,
  };
}

export async function updateCraftingRun(id: number, input: Record<string, unknown>) {
  const existing = await prisma.craftingRun.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Crafting tidak ditemukan");
  const values = craftingValues(input, existing);
  await ensureCraftingCategoryExists(values.categoryId);

  await prisma.$transaction(async (tx) => {
    await tx.craftingRun.update({
      where: { id },
      data: {
        fund: values.fund,
        categoryId: values.categoryId,
        title: values.title,
        date: values.date,
        saleTotal: values.saleTotal,
        note: values.note,
      },
    });
    if (Array.isArray(input.costs)) {
      // Hanya kelola baris biaya manual — baris dari Berangkas (stockOutId != null) tetap dikunci & disinkron dari Berangkas.
      await tx.craftingCost.deleteMany({ where: { runId: id, stockOutId: null } });
      if (values.costs.length) {
        await tx.craftingCost.createMany({
          data: values.costs.map((c) => ({ ...c, runId: id })),
        });
      }
    }
  });

  const row = await prisma.craftingRun.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true } },
      costs: { orderBy: { id: "asc" } },
    },
  });
  if (!row) throw new ApiError(404, "Crafting tidak ditemukan");
  const expenseTotal = row.costs.reduce((n, c) => n + c.amount, 0);
  return {
    id: row.id,
    fund: row.fund,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    title: row.title,
    date: row.date.toISOString().slice(0, 10),
    saleTotal: row.saleTotal,
    expenseTotal,
    laba: row.saleTotal - expenseTotal,
    note: row.note,
    costs: row.costs,
  };
}

export async function deleteCraftingRun(id: number) {
  const linkedCount = await prisma.craftingCost.count({
    where: { runId: id, stockOutId: { not: null } },
  });
  if (linkedCount > 0) {
    throw new ApiError(
      422,
      "Batch ini berisi bahan otomatis dari Berangkas — hapus catatan keluarnya di Berangkas terlebih dahulu",
    );
  }
  const row = await prisma.craftingRun.delete({ where: { id } });
  return { id: row.id, title: row.title };
}
