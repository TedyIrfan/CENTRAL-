import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import type { StockCategory } from "@/lib/types";
import type { Fields } from "@/lib/stok-parse";

const MAX_LABEL = 60;
const PROTECTED_CODES = new Set(["SENJATA", "LAINNYA"]);

function validateLabel(raw: unknown, field = "label"): string {
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new ApiError(422, "Validasi gagal", { [field]: "Nama kategori wajib diisi" });
  }
  const label = raw.trim().replace(/\s+/g, " ");
  if (label.length < 2) {
    throw new ApiError(422, "Validasi gagal", { [field]: "Nama kategori minimal 2 karakter" });
  }
  if (label.length > MAX_LABEL) {
    throw new ApiError(422, "Validasi gagal", {
      [field]: `Nama kategori maksimal ${MAX_LABEL} karakter`,
    });
  }
  return label;
}

function toBaseCode(label: string): string {
  const slug = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return slug || "KATEGORI";
}

async function nextUniqueCode(label: string): Promise<string> {
  const base = toBaseCode(label);
  let candidate = base;
  let suffix = 2;
  while (await prisma.stockCategory.findUnique({ where: { code: candidate }, select: { id: true } })) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }
  return candidate;
}

async function assertLabelAvailable(label: string, exceptId?: number) {
  const existing = await prisma.stockCategory.findFirst({
    where: {
      label: { equals: label, mode: "insensitive" },
      ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, "Validasi gagal", { label: "Nama kategori sudah ada" });
  }
}

const withCount = { _count: { select: { items: true } } } as const;

function serialize(row: {
  id: number;
  code: string;
  label: string;
  hasDurab: boolean;
  sortOrder: number;
  _count: { items: number };
}): StockCategory {
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    hasDurab: row.hasDurab,
    sortOrder: row.sortOrder,
    itemCount: row._count.items,
  };
}

function parseHasDurab(raw: unknown): boolean | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === "boolean") return raw;
  if (raw === "true" || raw === "1" || raw === 1) return true;
  if (raw === "false" || raw === "0" || raw === 0) return false;
  throw new ApiError(422, "Validasi gagal", { hasDurab: "Pilihan durab tidak valid" });
}

export async function listCategories(): Promise<StockCategory[]> {
  const rows = await prisma.stockCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: withCount,
  });
  return rows.map(serialize);
}

export async function createCategory(input: Record<string, unknown>): Promise<StockCategory> {
  const label = validateLabel(input.label ?? input.name);
  const hasDurab = parseHasDurab(input.hasDurab) ?? false;
  await assertLabelAvailable(label);
  const code = await nextUniqueCode(label);
  const last = await prisma.stockCategory.aggregate({ _max: { sortOrder: true } });
  const row = await prisma.stockCategory.create({
    data: { code, label, hasDurab, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    include: withCount,
  });
  return serialize(row);
}

export async function updateCategory(id: number, input: Record<string, unknown>): Promise<StockCategory> {
  const current = await prisma.stockCategory.findUnique({ where: { id }, include: withCount });
  if (!current) throw new ApiError(404, "Kategori tidak ditemukan");
  const data: { label?: string; hasDurab?: boolean } = {};
  if ("label" in input || "name" in input) {
    const label = validateLabel(input.label ?? input.name);
    await assertLabelAvailable(label, id);
    data.label = label;
  }
  if ("hasDurab" in input) {
    const parsed = parseHasDurab(input.hasDurab);
    if (parsed !== undefined) {
      data.hasDurab = current.code === "SENJATA" ? true : parsed;
    }
  }
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "Tidak ada perubahan pada kategori");
  }
  const row = await prisma.stockCategory.update({
    where: { id },
    data,
    include: withCount,
  });
  return serialize(row);
}

export async function deleteCategory(id: number) {
  const current = await prisma.stockCategory.findUnique({ where: { id }, include: withCount });
  if (!current) throw new ApiError(404, "Kategori tidak ditemukan");
  if (PROTECTED_CODES.has(current.code)) {
    throw new ApiError(409, `Kategori bawaan "${current.label}" tidak bisa dihapus.`);
  }
  if (current._count.items > 0) {
    throw new ApiError(
      409,
      `Kategori "${current.label}" masih dipakai ${current._count.items} barang. Pindahkan barangnya dulu.`,
    );
  }
  await prisma.stockCategory.delete({ where: { id } });
  return { id, code: current.code, label: current.label };
}

/**
 * Cari categoryId dari input `categoryId` (angka) atau `category` (code / label).
 * Jika kosong pada pembuatan item baru, otomatis pakai kategori default `LAINNYA`.
 */
export async function resolveCategoryId(
  input: Record<string, unknown>,
  errors: Fields,
  opts: { allowDefault?: boolean } = {},
): Promise<number | undefined> {
  if ("categoryId" in input && input.categoryId !== undefined && input.categoryId !== null && input.categoryId !== "") {
    const rawId = typeof input.categoryId === "string" ? Number(input.categoryId) : input.categoryId;
    if (typeof rawId !== "number" || !Number.isInteger(rawId) || rawId <= 0) {
      errors.category = "Kategori tidak valid";
      return undefined;
    }
    const found = await prisma.stockCategory.findUnique({ where: { id: rawId }, select: { id: true } });
    if (!found) {
      errors.category = "Kategori tidak ditemukan";
      return undefined;
    }
    return found.id;
  }

  const rawCode = input.category;
  if (typeof rawCode === "string" && rawCode.trim() !== "") {
    const key = rawCode.trim();
    const found = await prisma.stockCategory.findFirst({
      where: {
        OR: [
          { code: { equals: key, mode: "insensitive" } },
          { label: { equals: key, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });
    if (!found) {
      errors.category = "Kategori tidak ditemukan";
      return undefined;
    }
    return found.id;
  }

  if (!opts.allowDefault) return undefined;

  const fallback =
    (await prisma.stockCategory.findUnique({ where: { code: "LAINNYA" }, select: { id: true } })) ??
    (await prisma.stockCategory.findFirst({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } }));
  if (!fallback) {
    errors.category = "Belum ada kategori di database";
    return undefined;
  }
  return fallback.id;
}
