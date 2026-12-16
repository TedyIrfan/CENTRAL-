import { Prisma, WeaponStatus, type FinanceFund, type VaultItem as VaultRow } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { STATUSES, fail, type Fields } from "@/lib/berangkas-parse";
import { serialize } from "@/lib/berangkas-serialize";
import { findLinkedBatch, findLinkedOut } from "@/lib/berangkas-sync";

// ---------- query ----------

export type VaultListParams = {
  search?: string;
  status?: string;
  name?: string;
  itemId?: number;
  page: number;
  pageSize: number;
};

export function parseVaultListParams(sp: URLSearchParams): VaultListParams {
  const errors: Fields = {};
  const result: VaultListParams = { page: 1, pageSize: 20 };

  const search = sp.get("search");
  if (search?.trim()) result.search = search.trim();

  const name = sp.get("name");
  if (name?.trim()) result.name = name.trim();

  const itemId = sp.get("itemId");
  if (itemId) {
    if (!/^\d+$/.test(itemId)) errors.itemId = "itemId tidak valid";
    else result.itemId = Number(itemId);
  }

  const status = sp.get("status");
  if (status) {
    if (!STATUSES.includes(status)) errors.status = `status harus salah satu dari: ${STATUSES.join(", ")}`;
    else result.status = status;
  }

  const page = sp.get("page");
  if (page) {
    if (!/^\d+$/.test(page) || Number(page) < 1 || Number(page) > 1_000_000) errors.page = "page tidak valid";
    else result.page = Number(page);
  }

  const pageSize = sp.get("pageSize");
  if (pageSize) {
    if (!/^\d+$/.test(pageSize) || Number(pageSize) < 1 || Number(pageSize) > 100) {
      errors.pageSize = "pageSize harus 1-100";
    } else result.pageSize = Number(pageSize);
  }

  if (Object.keys(errors).length) fail(errors);
  return result;
}

function buildWhere(p: Pick<VaultListParams, "search" | "status" | "name" | "itemId">) {
  const where: Prisma.VaultItemWhereInput = {};
  if (p.status) where.status = p.status as WeaponStatus;
  if (p.itemId) where.itemId = p.itemId;
  if (p.name) where.name = { contains: p.name, mode: "insensitive" };
  if (p.search) {
    where.OR = [
      { name: { contains: p.search, mode: "insensitive" } },
      { serialNumber: { contains: p.search, mode: "insensitive" } },
      { holder: { contains: p.search, mode: "insensitive" } },
      { depositedBy: { contains: p.search, mode: "insensitive" } },
      { enteredBy: { contains: p.search, mode: "insensitive" } },
      { releasedBy: { contains: p.search, mode: "insensitive" } },
      { note: { contains: p.search, mode: "insensitive" } },
    ];
  }
  return where;
}

async function serializeWithFunds(rows: VaultRow[]) {
  if (rows.length === 0) return [];

  const resolvedBatch = new Map<number, number>();
  const resolvedOut = new Map<number, number>();

  for (const r of rows) {
    if (r.batchId !== null) {
      resolvedBatch.set(r.id, r.batchId);
    } else if (r.itemId !== null && r.unitCost !== null && r.unitCost > 0) {
      const b = await findLinkedBatch(prisma, r);
      if (b) resolvedBatch.set(r.id, b.id);
    }

    if (r.outId !== null) {
      resolvedOut.set(r.id, r.outId);
    } else if (r.itemId !== null && r.status === "TERJUAL" && r.salePrice !== null && r.salePrice > 0) {
      const o = await findLinkedOut(prisma, r);
      if (o) resolvedOut.set(r.id, o.id);
    }
  }

  const batchIds = [...new Set(resolvedBatch.values())];
  const outIds = [...new Set(resolvedOut.values())];

  const [inFin, outFin] = await Promise.all([
    batchIds.length
      ? prisma.financeEntry.findMany({
          where: { source: "BERANGKAS_MASUK", refId: { in: batchIds } },
          select: { refId: true, fund: true },
        })
      : Promise.resolve([]),
    outIds.length
      ? prisma.financeEntry.findMany({
          where: { source: "BERANGKAS_JUAL", refId: { in: outIds } },
          select: { refId: true, fund: true },
        })
      : Promise.resolve([]),
  ]);

  const inFundByBatch = new Map<number, FinanceFund>(inFin.map((f) => [f.refId!, f.fund]));
  const outFundByOut = new Map<number, FinanceFund>(outFin.map((f) => [f.refId!, f.fund]));

  return rows.map((r) => {
    const bId = resolvedBatch.get(r.id);
    const oId = resolvedOut.get(r.id);
    return serialize(r, {
      fund: bId !== undefined ? (inFundByBatch.get(bId) ?? null) : null,
      saleFund: oId !== undefined ? (outFundByOut.get(oId) ?? null) : null,
    });
  });
}

export async function listVault(p: VaultListParams) {
  const where = buildWhere(p);
  const [total, rows] = await Promise.all([
    prisma.vaultItem.count({ where }),
    prisma.vaultItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (p.page - 1) * p.pageSize,
      take: p.pageSize,
    }),
  ]);
  return {
    data: await serializeWithFunds(rows),
    meta: { page: p.page, pageSize: p.pageSize, total, totalPages: Math.ceil(total / p.pageSize) },
  };
}

export async function vaultStats(itemId?: number) {
  const grouped = await prisma.vaultItem.groupBy({
    by: ["status"],
    where: itemId ? { itemId } : {},
    _count: { _all: true },
  });
  const counts = Object.fromEntries(Object.values(WeaponStatus).map((s) => [s, 0])) as Record<WeaponStatus, number>;
  for (const g of grouped) counts[g.status] = g._count._all;
  return {
    total: grouped.reduce((n, g) => n + g._count._all, 0),
    tersedia: counts.TERSEDIA,
    dialokasikan: counts.DIALOKASIKAN,
    dipinjam: counts.DIPINJAM,
    jaminan: counts.JAMINAN,
    terjual: counts.TERJUAL,
    hilang: counts.HILANG,
    dilooting: counts.DILOOTING,
    rusak: counts.RUSAK,
  };
}

export async function weaponInfo(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: { category: { select: { id: true, code: true, label: true, hasDurab: true } } },
  });
  if (!item) throw new ApiError(404, "Senjata tidak ditemukan");

  const [opening, incoming, outgoing, left] = await Promise.all([
    prisma.stockBatch.aggregate({
      where: { itemId: id, origin: "OPNAME" },
      _sum: { qtyIn: true },
    }),
    prisma.stockBatch.aggregate({
      where: { itemId: id, origin: { not: "OPNAME" } },
      _sum: { qtyIn: true },
    }),
    prisma.stockOut.aggregate({ where: { itemId: id }, _sum: { qty: true } }),
    prisma.stockBatch.aggregate({ where: { itemId: id }, _sum: { qtyLeft: true } }),
  ]);

  return {
    item: {
      id: item.id,
      name: item.name,
      category: item.category.code,
      categoryId: item.categoryId,
      categoryLabel: item.category.label,
      categoryHasDurab: item.category.hasDurab,
      trackMode: item.trackMode,
      unit: item.unit,
      minStock: item.minStock,
      note: item.note,
      active: item.active,
    },
    stats: await vaultStats(id),
    ledger: {
      awal: opening._sum.qtyIn ?? 0,
      masuk: incoming._sum.qtyIn ?? 0,
      keluar: outgoing._sum.qty ?? 0,
      akhir: left._sum.qtyLeft ?? 0,
    },
  };
}

export async function vaultNames() {
  const rows = await prisma.vaultItem.findMany({
    distinct: ["name"],
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((r) => r.name);
}

export async function getVault(id: number) {
  const row = await prisma.vaultItem.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "Barang Berangkas tidak ditemukan");
  const [serialized] = await serializeWithFunds([row]);
  return serialized;
}
