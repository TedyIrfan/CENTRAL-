import { prisma } from "@/lib/prisma";
import { craftingOutKindLabel, type HistoryRow } from "@/lib/types";
import { kindLabel, originLabel, parseDay } from "@/lib/stok-parse";

/* ------------------------------------------------------------------ */
/* Riwayat                                                             */
/* ------------------------------------------------------------------ */

export type HistoryParams = {
  page: number;
  pageSize: number;
  type?: "masuk" | "keluar" | "pindah";
  search?: string;
  from?: Date;
  to?: Date;
};

export function parseHistoryParams(sp: URLSearchParams): HistoryParams {
  const result: HistoryParams = { page: 1, pageSize: 25 };
  const page = sp.get("page");
  if (page && /^\d+$/.test(page) && Number(page) >= 1 && Number(page) <= 100_000) result.page = Number(page);
  const pageSize = sp.get("pageSize");
  if (pageSize && /^\d+$/.test(pageSize) && Number(pageSize) >= 1 && Number(pageSize) <= 100) {
    result.pageSize = Number(pageSize);
  }
  const type = sp.get("type");
  if (type === "masuk" || type === "keluar" || type === "pindah") result.type = type;
  const search = sp.get("search");
  if (search?.trim()) result.search = search.trim().toLowerCase();
  const from = sp.get("from");
  if (from) result.from = parseDay(from);
  const to = sp.get("to");
  if (to) result.to = new Date(parseDay(to).getTime() + 86_400_000);
  return result;
}

export async function listHistory(p: HistoryParams) {
  const range = p.from || p.to ? { gte: p.from, lt: p.to } : undefined;
  const needBatches = !p.type || p.type === "masuk";
  const needOuts = !p.type || p.type === "keluar";
  const needMoves = !p.type || p.type === "pindah";

  const [batches, outs, moves] = await Promise.all([
    needBatches
      ? prisma.stockBatch.findMany({
          where: range ? { receivedAt: range } : {},
          include: {
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
                trackMode: true,
                category: { select: { code: true, label: true, hasDurab: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    needOuts
      ? prisma.stockOut.findMany({
          where: range ? { occurredAt: range } : {},
          include: {
            craftingCategory: { select: { id: true, name: true } },
            craftingCosts: {
              select: { run: { select: { title: true } } },
              orderBy: { id: "asc" },
              take: 1,
            },
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
                trackMode: true,
                category: { select: { code: true, label: true, hasDurab: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    needMoves
      ? prisma.stockCategoryMove.findMany({
          where: range ? { movedAt: range } : {},
          include: {
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
                trackMode: true,
                category: { select: { code: true, label: true, hasDurab: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const batchIds = batches.map((b) => b.id);
  const outIds = outs.map((o) => o.id);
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

  const rows: HistoryRow[] = [
    ...batches.map((b) => ({
      id: `b${b.id}`,
      rawId: b.id,
      type: "masuk" as const,
      at: b.receivedAt.toISOString(),
      itemId: b.item.id,
      itemName: b.item.name,
      category: b.item.category.code,
      categoryLabel: b.item.category.label,
      categoryHasDurab: b.item.category.hasDurab,
      unit: b.item.unit,
      trackMode: b.item.trackMode,
      qty: b.qtyIn,
      quality: b.quality,
      unitPrice: b.unitCost,
      value: b.unitCost === null ? null : b.unitCost * b.qtyIn,
      fund: inFundById.get(b.id) ?? null,
      kind: null,
      label: originLabel(b.origin),
      depositedBy: b.depositedBy,
      party: b.party,
      pj: b.pj,
      note: b.note,
    })),
    ...outs.map((o) => ({
      id: `o${o.id}`,
      rawId: o.id,
      type: "keluar" as const,
      at: o.occurredAt.toISOString(),
      itemId: o.item.id,
      itemName: o.item.name,
      category: o.item.category.code,
      categoryLabel: o.item.category.label,
      categoryHasDurab: o.item.category.hasDurab,
      unit: o.item.unit,
      trackMode: o.item.trackMode,
      qty: o.qty,
      quality: o.quality,
      unitPrice: o.unitValue,
      value: o.unitValue === null ? null : o.unitValue * o.qty,
      fund: outFundById.get(o.id) ?? null,
      kind: o.kind,
      craftingCategoryId: o.craftingCategoryId ?? null,
      craftingCategoryName: o.craftingCategory?.name ?? null,
      craftingRunTitle: o.craftingCosts[0]?.run.title ?? null,
      label:
        o.kind === "CRAFTING" && o.craftingCategory
          ? craftingOutKindLabel(o.craftingCategory.name)
          : kindLabel(o.kind),
      depositedBy: null,
      party: o.party,
      pj: o.pj,
      note: o.note,
    })),
    ...moves.map((m) => ({
      id: `m${m.id}`,
      rawId: m.id,
      type: "pindah" as const,
      at: m.movedAt.toISOString(),
      itemId: m.item.id,
      itemName: m.item.name,
      category: m.item.category.code,
      categoryLabel: m.item.category.label,
      categoryHasDurab: m.item.category.hasDurab,
      unit: m.item.unit,
      trackMode: m.item.trackMode,
      qty: null,
      quality: null,
      unitPrice: null,
      value: null,
      fund: null,
      kind: null,
      label: `${m.fromCategory} → ${m.toCategory}`,
      depositedBy: null,
      party: null,
      pj: null,
      note: m.note ?? "Pindah kategori",
    })),
  ];

  const filtered = p.search
    ? rows.filter((r) =>
        [r.itemName, r.categoryLabel, r.label, r.depositedBy, r.party, r.pj, r.note]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(p.search!)),
      )
    : rows;

  filtered.sort((a, b) => (a.at === b.at ? b.id.localeCompare(a.id) : a.at < b.at ? 1 : -1));

  const total = filtered.length;
  const start = (p.page - 1) * p.pageSize;
  return {
    data: filtered.slice(start, start + p.pageSize),
    meta: { page: p.page, pageSize: p.pageSize, total, totalPages: Math.ceil(total / p.pageSize) },
  };
}
