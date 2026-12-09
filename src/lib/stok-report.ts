import { prisma } from "@/lib/prisma";
import {
  type DailyReport,
  type HistoryRow,
  type MonthlyReport,
  type ReportGroup,
  type WeekDay,
  type WeeklyReport,
} from "@/lib/types";
import {
  kindLabel,
  originLabel,
  parseDay,
  parseMonth,
} from "@/lib/stok-parse";

/* ------------------------------------------------------------------ */
/* Laporan                                                             */
/* ------------------------------------------------------------------ */

const emptyTotals = () => ({ awal: 0, masuk: 0, keluar: 0, akhir: 0, nilai: 0 });

/** Bulan transaksi terakhir — dipakai sebagai default laporan. */
export async function latestMonth(): Promise<string> {
  const [b, o] = await Promise.all([
    prisma.stockBatch.findFirst({ orderBy: { receivedAt: "desc" }, select: { receivedAt: true } }),
    prisma.stockOut.findFirst({ orderBy: { occurredAt: "desc" }, select: { occurredAt: true } }),
  ]);
  const times = [b?.receivedAt, o?.occurredAt].filter((d): d is Date => Boolean(d));
  const latest = times.length ? new Date(Math.max(...times.map((d) => d.getTime()))) : new Date();
  return latest.toISOString().slice(0, 7);
}

/** Tanggal transaksi terakhir — dipakai sebagai default laporan harian. */
export async function latestDay(): Promise<string> {
  const month = await latestMonth();
  const [b, o] = await Promise.all([
    prisma.stockBatch.findFirst({
      where: { receivedAt: { gte: new Date(`${month}-01T00:00:00.000Z`) } },
      orderBy: { receivedAt: "desc" },
      select: { receivedAt: true },
    }),
    prisma.stockOut.findFirst({
      where: { occurredAt: { gte: new Date(`${month}-01T00:00:00.000Z`) } },
      orderBy: { occurredAt: "desc" },
      select: { occurredAt: true },
    }),
  ]);
  const times = [b?.receivedAt, o?.occurredAt].filter((d): d is Date => Boolean(d));
  const latest = times.length ? new Date(Math.max(...times.map((d) => d.getTime()))) : new Date();
  return latest.toISOString().slice(0, 10);
}

export async function monthlyReport(raw: string | null): Promise<MonthlyReport> {
  const { start, end, label } = parseMonth(raw ?? (await latestMonth()));
  const items = await prisma.item.findMany({
    orderBy: [{ category: { sortOrder: "asc" } }, { categoryId: "asc" }, { name: "asc" }],
    include: {
      category: { select: { code: true, label: true, sortOrder: true } },
      batches: true,
      outs: true,
    },
  });

  const groups = new Map<string, ReportGroup>();
  const totals = emptyTotals();

  for (const item of items) {
    let awal = 0;
    let masuk = 0;
    let keluar = 0;
    let costQty = 0;
    let costSum = 0;

    for (const b of item.batches) {
      if (b.receivedAt >= end) continue;
      if (b.unitCost !== null) {
        costQty += b.qtyIn;
        costSum += b.qtyIn * b.unitCost;
      }
      // Batch "saldo awal" (opname) adalah stok yang sudah ada sebelum periode,
      // jadi masuk ke kolom awal — bukan dihitung sebagai barang masuk bulan ini.
      if (b.origin === "OPNAME" || b.receivedAt < start) awal += b.qtyIn;
      else masuk += b.qtyIn;
    }
    for (const o of item.outs) {
      if (o.occurredAt < start) awal -= o.qty;
      else if (o.occurredAt < end) keluar += o.qty;
    }

    const akhir = awal + masuk - keluar;
    if (awal === 0 && masuk === 0 && keluar === 0 && akhir === 0) continue;

    const avgCost = costQty > 0 ? Math.round(costSum / costQty) : 0;
    const nilai = akhir > 0 ? akhir * avgCost : 0;
    const row = { itemId: item.id, name: item.name, unit: item.unit, awal, masuk, keluar, akhir, nilai };

    const key = item.category.code;
    if (!groups.has(key)) {
      groups.set(key, {
        category: item.category.code,
        categoryLabel: item.category.label,
        rows: [],
        totals: emptyTotals(),
      });
    }
    const group = groups.get(key)!;
    group.rows.push(row);
    group.totals.awal += awal;
    group.totals.masuk += masuk;
    group.totals.keluar += keluar;
    group.totals.akhir += akhir;
    group.totals.nilai += nilai;

    totals.awal += awal;
    totals.masuk += masuk;
    totals.keluar += keluar;
    totals.akhir += akhir;
    totals.nilai += nilai;
  }

  return { month: label, groups: [...groups.values()], totals };
}

export async function weeklyReport(raw: string | null): Promise<WeeklyReport> {
  const key = raw ?? (await latestDay());
  const day = parseDay(key);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  // Minggu dihitung Senin–Minggu.
  const start = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000);
  const end = new Date(start.getTime() + 7 * 86_400_000);

  const [batches, outs] = await Promise.all([
    prisma.stockBatch.findMany({
      where: { receivedAt: { gte: start, lt: end } },
      include: { item: { select: { id: true, name: true, unit: true } } },
    }),
    prisma.stockOut.findMany({
      where: { occurredAt: { gte: start, lt: end } },
      include: { item: { select: { id: true, name: true, unit: true } } },
    }),
  ]);

  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => ({
    date: iso(new Date(start.getTime() + i * 86_400_000)),
    masukQty: 0,
    keluarQty: 0,
    masukValue: 0,
    keluarValue: 0,
    tx: 0,
  }));
  const dayIndex = (d: Date) => Math.floor((d.getTime() - start.getTime()) / 86_400_000);

  const itemMap = new Map<number, { itemId: number; name: string; unit: string; masuk: number; keluar: number }>();
  const itemRow = (id: number, name: string, unit: string) => {
    if (!itemMap.has(id)) itemMap.set(id, { itemId: id, name, unit, masuk: 0, keluar: 0 });
    return itemMap.get(id)!;
  };

  for (const b of batches) {
    const d = days[dayIndex(b.receivedAt)];
    if (d) {
      d.masukQty += b.qtyIn;
      d.masukValue += (b.unitCost ?? 0) * b.qtyIn;
      d.tx += 1;
    }
    itemRow(b.item.id, b.item.name, b.item.unit).masuk += b.qtyIn;
  }
  for (const o of outs) {
    const d = days[dayIndex(o.occurredAt)];
    if (d) {
      d.keluarQty += o.qty;
      d.keluarValue += (o.unitValue ?? 0) * o.qty;
      d.tx += 1;
    }
    itemRow(o.item.id, o.item.name, o.item.unit).keluar += o.qty;
  }

  const totals = days.reduce(
    (n, d) => ({
      masukQty: n.masukQty + d.masukQty,
      keluarQty: n.keluarQty + d.keluarQty,
      masukValue: n.masukValue + d.masukValue,
      keluarValue: n.keluarValue + d.keluarValue,
      tx: n.tx + d.tx,
    }),
    { masukQty: 0, keluarQty: 0, masukValue: 0, keluarValue: 0, tx: 0 },
  );

  const items = [...itemMap.values()].sort((a, b) => b.masuk + b.keluar - (a.masuk + a.keluar));
  return { start: iso(start), end: iso(new Date(end.getTime() - 86_400_000)), days, totals, items };
}

export async function dailyReport(raw: string | null): Promise<DailyReport> {
  const key = raw ?? (await latestDay());
  const day = parseDay(key);
  const end = new Date(day.getTime() + 86_400_000);

  const [batches, outs] = await Promise.all([
    prisma.stockBatch.findMany({
      where: { receivedAt: { gte: day, lt: end } },
      include: { item: { select: { id: true, name: true, unit: true } } },
      orderBy: { receivedAt: "asc" },
    }),
    prisma.stockOut.findMany({
      where: { occurredAt: { gte: day, lt: end } },
      include: { item: { select: { id: true, name: true, unit: true } } },
      orderBy: { occurredAt: "asc" },
    }),
  ]);

  const masuk: HistoryRow[] = batches.map((b) => ({
    id: `b${b.id}`,
    type: "masuk",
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
  }));

  const keluar: HistoryRow[] = outs.map((o) => ({
    id: `o${o.id}`,
    type: "keluar",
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
  }));

  return {
    date: key,
    masuk,
    keluar,
    totals: {
      masukQty: masuk.reduce((n, r) => n + (r.qty ?? 0), 0),
      keluarQty: keluar.reduce((n, r) => n + (r.qty ?? 0), 0),
      masukValue: masuk.reduce((n, r) => n + (r.value ?? 0), 0),
      keluarValue: keluar.reduce((n, r) => n + (r.value ?? 0), 0),
    },
  };
}
