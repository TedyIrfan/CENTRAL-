import { prisma } from "@/lib/prisma";
import type { HistoryRow } from "@/lib/types";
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
          include: { item: { select: { id: true, name: true, unit: true } } },
        })
      : Promise.resolve([]),
    needOuts
      ? prisma.stockOut.findMany({
          where: range ? { occurredAt: range } : {},
          include: { item: { select: { id: true, name: true, unit: true } } },
        })
      : Promise.resolve([]),
    needMoves
      ? prisma.stockCategoryMove.findMany({
          where: range ? { movedAt: range } : {},
          include: { item: { select: { id: true, name: true, unit: true } } },
        })
      : Promise.resolve([]),
  ]);

  const rows: HistoryRow[] = [
    ...batches.map((b) => ({
      id: `b${b.id}`,
      type: "masuk" as const,
      at: b.receivedAt.toISOString(),
      itemId: b.item.id,
      itemName: b.item.name,
      unit: b.item.unit,
      qty: b.qtyIn,
      value: b.unitCost === null ? null : b.unitCost * b.qtyIn,
      label: originLabel(b.origin),
      party: b.party,
      pj: b.pj,
      note: b.note,
    })),
    ...outs.map((o) => ({
      id: `o${o.id}`,
      type: "keluar" as const,
      at: o.occurredAt.toISOString(),
      itemId: o.item.id,
      itemName: o.item.name,
      unit: o.item.unit,
      qty: o.qty,
      value: o.unitValue === null ? null : o.unitValue * o.qty,
      label: kindLabel(o.kind),
      party: o.party,
      pj: o.pj,
      note: o.note,
    })),
    ...moves.map((m) => ({
      id: `m${m.id}`,
      type: "pindah" as const,
      at: m.movedAt.toISOString(),
      itemId: m.item.id,
      itemName: m.item.name,
      unit: m.item.unit,
      qty: null,
      value: null,
      label: `${m.fromCategory} → ${m.toCategory}`,
      party: null,
      pj: null,
      note: m.note ?? "Pindah kategori",
    })),
  ];

  const filtered = p.search
    ? rows.filter((r) =>
        [r.itemName, r.label, r.party, r.pj, r.note]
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
