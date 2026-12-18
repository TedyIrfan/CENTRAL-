import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  type StockRow,
  type StockStatus,
  type StockStats,
} from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Baca stok                                                           */
/* ------------------------------------------------------------------ */

const itemInclude = {
  category: { select: { id: true, code: true, label: true, hasDurab: true } },
  batches: {
    select: { qtyIn: true, qtyLeft: true, unitCost: true, quality: true, depositedBy: true, receivedAt: true },
  },
  outs: { select: { qty: true, occurredAt: true } },
} satisfies Prisma.ItemInclude;

type ItemWithLedger = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

export function statusOf(stock: number): StockStatus {
  return stock <= 0 ? "HABIS" : "TERSEDIA";
}

function toStockRow(
  item: ItemWithLedger,
  units: StockRow["units"] = null,
  ledger: StockRow["ledger"] = null,
): StockRow {
  const stock = item.batches.reduce((n, b) => n + b.qtyLeft, 0);
  const value = item.batches.reduce((n, b) => n + (b.unitCost ?? 0) * b.qtyLeft, 0);
  const qualityBatches = [...item.batches]
    .filter((b) => b.quality !== null)
    .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
  const latestQuality =
    qualityBatches.find((b) => b.qtyLeft > 0)?.quality ?? qualityBatches[0]?.quality ?? null;
  const depositorBatches = [...item.batches]
    .filter((b) => b.depositedBy && b.depositedBy.trim() !== "")
    .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
  const latestDepositor = depositorBatches[0]?.depositedBy ?? null;
  const times = [
    ...item.batches.map((b) => b.receivedAt.getTime()),
    ...item.outs.map((o) => o.occurredAt.getTime()),
  ];
  return {
    id: item.id,
    name: item.name,
    category: item.category.code,
    categoryId: item.categoryId,
    categoryLabel: item.category.label,
    categoryHasDurab: item.category.hasDurab,
    unit: item.unit,
    trackMode: item.trackMode,
    minStock: item.minStock,
    note: item.note,
    active: item.active,
    stock,
    value,
    batchCount: item.batches.length,
    latestQuality,
    latestDepositor,
    lastAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    units,
    ledger,
  };
}

const emptyUnitCounts = (): NonNullable<StockRow["units"]> => ({
  total: 0,
  withSn: 0,
  tersedia: 0,
  dialokasikan: 0,
  dipinjam: 0,
  jaminan: 0,
  terjual: 0,
  hilang: 0,
  dilooting: 0,
  rusak: 0,
});

export type StockListParams = { search?: string; category?: string };

export function parseStockParams(sp: URLSearchParams): StockListParams {
  const result: StockListParams = {};
  const search = sp.get("search");
  if (search?.trim()) result.search = search.trim();
  const category = sp.get("category");
  if (category?.trim()) result.category = category.trim();
  return result;
}

export async function listStock(p: StockListParams) {
  const q = p.search;
  const items = await prisma.item.findMany({
    where: {
      ...(p.category ? { category: { code: { equals: p.category, mode: "insensitive" } } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { note: { contains: q, mode: "insensitive" } },
              { category: { label: { contains: q, mode: "insensitive" } } },
              { category: { code: { contains: q, mode: "insensitive" } } },
              {
                units: {
                  some: {
                    OR: [
                      { serialNumber: { contains: q, mode: "insensitive" } },
                      { holder: { contains: q, mode: "insensitive" } },
                      { depositedBy: { contains: q, mode: "insensitive" } },
                      { enteredBy: { contains: q, mode: "insensitive" } },
                      { releasedBy: { contains: q, mode: "insensitive" } },
                      { note: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
              {
                batches: {
                  some: {
                    OR: [
                      { depositedBy: { contains: q, mode: "insensitive" } },
                      { party: { contains: q, mode: "insensitive" } },
                      { pj: { contains: q, mode: "insensitive" } },
                      { note: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
              {
                outs: {
                  some: {
                    OR: [
                      { party: { contains: q, mode: "insensitive" } },
                      { pj: { contains: q, mode: "insensitive" } },
                      { note: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },
    // Barang yang baru ditambahkan tampil paling atas.
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: itemInclude,
  });

  // Senjata: stok sebenarnya ada di unit SN, jadi sekalian dihitung per status.
  const serialIds = items.filter((i) => i.trackMode === "SERIAL").map((i) => i.id);
  const unitsById = new Map<number, NonNullable<StockRow["units"]>>();
  if (serialIds.length > 0) {
    for (const id of serialIds) unitsById.set(id, emptyUnitCounts());
    const grouped = await prisma.vaultItem.groupBy({
      by: ["itemId", "status"],
      where: { itemId: { in: serialIds } },
      _count: { _all: true },
    });
    for (const g of grouped) {
      if (g.itemId === null) continue;
      const counts = unitsById.get(g.itemId);
      if (!counts) continue;
      counts.total += g._count._all;
      counts[g.status.toLowerCase() as keyof typeof counts] = g._count._all;
    }
    const withSn = await prisma.vaultItem.groupBy({
      by: ["itemId"],
      where: { itemId: { in: serialIds }, serialNumber: { not: null } },
      _count: { _all: true },
    });
    for (const g of withSn) {
      const counts = g.itemId !== null ? unitsById.get(g.itemId) : undefined;
      if (counts) counts.withSn = g._count._all;
    }
  }

  const ledgerById = new Map<number, NonNullable<StockRow["ledger"]>>();
  if (serialIds.length > 0) {
    for (const id of serialIds) ledgerById.set(id, { awal: 0, masuk: 0, keluar: 0, akhir: 0 });
    const [opening, incoming, outgoing, left] = await Promise.all([
      prisma.stockBatch.groupBy({
        by: ["itemId"],
        where: { itemId: { in: serialIds }, origin: "OPNAME" },
        _sum: { qtyIn: true },
      }),
      prisma.stockBatch.groupBy({
        by: ["itemId"],
        where: { itemId: { in: serialIds }, origin: { not: "OPNAME" } },
        _sum: { qtyIn: true },
      }),
      prisma.stockOut.groupBy({
        by: ["itemId"],
        where: { itemId: { in: serialIds } },
        _sum: { qty: true },
      }),
      prisma.stockBatch.groupBy({
        by: ["itemId"],
        where: { itemId: { in: serialIds } },
        _sum: { qtyLeft: true },
      }),
    ]);
    for (const g of opening) {
      const l = g.itemId !== null ? ledgerById.get(g.itemId) : undefined;
      if (l) l.awal = g._sum.qtyIn ?? 0;
    }
    for (const g of incoming) {
      const l = g.itemId !== null ? ledgerById.get(g.itemId) : undefined;
      if (l) l.masuk = g._sum.qtyIn ?? 0;
    }
    for (const g of outgoing) {
      const l = g.itemId !== null ? ledgerById.get(g.itemId) : undefined;
      if (l) l.keluar = g._sum.qty ?? 0;
    }
    for (const g of left) {
      const l = g.itemId !== null ? ledgerById.get(g.itemId) : undefined;
      if (l) l.akhir = g._sum.qtyLeft ?? 0;
    }
  }

  return items.map((item) =>
    toStockRow(
      item,
      item.trackMode === "SERIAL" ? (unitsById.get(item.id) ?? emptyUnitCounts()) : null,
      item.trackMode === "SERIAL" ? (ledgerById.get(item.id) ?? null) : null,
    ),
  );
}

export async function stockStats(): Promise<StockStats> {
  const rows = await listStock({});
  return {
    items: rows.length,
    value: rows.reduce((n, r) => n + r.value, 0),
    low: rows.filter((r) => r.trackMode !== "SERIAL" && r.stock > 0 && r.stock <= r.minStock).length,
    empty: rows.filter((r) => r.trackMode !== "SERIAL" && r.stock <= 0).length,
  };
}

/** Daftar ringkas untuk dropdown form. */
export async function itemOptions() {
  const rows = await listStock({});
  return rows
    .filter((r) => r.active)
    .map((r) => ({
      id: r.id,
      name: r.name,
      unit: r.unit,
      category: r.category,
      categoryId: r.categoryId,
      categoryLabel: r.categoryLabel,
      categoryHasDurab: r.categoryHasDurab,
      trackMode: r.trackMode,
      stock: r.stock,
    }));
}

export async function stockOf(itemId: number) {
  const agg = await prisma.stockBatch.aggregate({ where: { itemId }, _sum: { qtyLeft: true } });
  return agg._sum.qtyLeft ?? 0;
}

export async function itemDetail(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, code: true, label: true, hasDurab: true } },
      batches: { orderBy: [{ receivedAt: "desc" }, { id: "desc" }], take: 100 },
      outs: {
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        take: 100,
        include: {
          craftingCategory: { select: { id: true, name: true } },
          craftingCosts: {
            select: { run: { select: { title: true } } },
            orderBy: { id: "asc" },
            take: 1,
          },
        },
      },
    },
  });
  if (!item) throw new ApiError(404, "Barang tidak ditemukan");

  const batchIds = item.batches.map((b) => b.id);
  const outIds = item.outs.map((o) => o.id);
  const [inFinances, outFinances] = await Promise.all([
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
  const inFundById = new Map(inFinances.map((f) => [f.refId!, f.fund]));
  const outFundById = new Map(outFinances.map((f) => [f.refId!, f.fund]));

  const stock = item.batches.reduce((n, b) => n + b.qtyLeft, 0);
  const value = item.batches.reduce((n, b) => n + (b.unitCost ?? 0) * b.qtyLeft, 0);
  return {
    item: toStockRow({ ...item, outs: item.outs }),
    stock,
    value,
    batches: item.batches.map((b) => ({
      id: b.id,
      qtyIn: b.qtyIn,
      qtyLeft: b.qtyLeft,
      unitCost: b.unitCost,
      fund: inFundById.get(b.id) ?? null,
      quality: b.quality,
      funding: b.funding,
      origin: b.origin,
      depositedBy: b.depositedBy,
      party: b.party,
      pj: b.pj,
      receivedAt: b.receivedAt.toISOString(),
      note: b.note,
    })),
    outs: item.outs.map((o) => ({
      id: o.id,
      kind: o.kind,
      craftingCategoryId: o.craftingCategoryId ?? null,
      craftingCategoryName: o.craftingCategory?.name ?? null,
      craftingRunTitle: o.craftingCosts[0]?.run.title ?? null,
      qty: o.qty,
      unitValue: o.unitValue,
      quality: o.quality,
      fund: outFundById.get(o.id) ?? null,
      party: o.party,
      pj: o.pj,
      occurredAt: o.occurredAt.toISOString(),
      note: o.note,
    })),
  };
}
