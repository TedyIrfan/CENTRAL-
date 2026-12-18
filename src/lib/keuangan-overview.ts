import { FinanceFund } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FUNDS } from "@/lib/keuangan-parse";
import { serializeFinanceEntry } from "@/lib/keuangan-serialize";
import type { FinanceDaySummary, FinancePeriod } from "@/lib/types";

export type FundSummary = {
  pengeluaran: number;
  penjualan: number;
  labaKotor: number;
  kasMasuk: number;
  kasKeluar: number;
  kas: number;
  hutang: number;
  labaBersih: number;
};

export type FinanceOverviewQuery = {
  period?: string | null;
  month?: string | null;
  date?: string | null;
  week?: string | null;
};

const DAY_MS = 86_400_000;

const emptySummary = (): FundSummary => ({
  pengeluaran: 0,
  penjualan: 0,
  labaKotor: 0,
  kasMasuk: 0,
  kasKeluar: 0,
  kas: 0,
  hutang: 0,
  labaBersih: 0,
});

function finishSummary(s: FundSummary): FundSummary {
  s.labaKotor = s.penjualan - s.pengeluaran;
  s.kas = s.kasMasuk - s.kasKeluar;
  s.labaBersih = s.labaKotor + s.kas - s.hutang;
  return s;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseIsoDay(raw: string | null | undefined): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

async function latestActivityDate(): Promise<Date | null> {
  const [entry, run] = await Promise.all([
    prisma.financeEntry.findFirst({ orderBy: { date: "desc" }, select: { date: true } }),
    prisma.craftingRun.findFirst({ orderBy: { date: "desc" }, select: { date: true } }),
  ]);
  const dates = [entry?.date, run?.date].filter((d): d is Date => Boolean(d));
  if (dates.length === 0) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

function normalizePeriod(raw?: string | null, hasDate?: boolean, hasWeek?: boolean): FinancePeriod {
  if (raw === "harian" || raw === "mingguan" || raw === "bulanan") return raw;
  if (hasWeek) return "mingguan";
  if (hasDate) return "harian";
  return "bulanan";
}

async function resolveRange(query: FinanceOverviewQuery) {
  const period = normalizePeriod(query.period, Boolean(query.date), Boolean(query.week));
  const fallbackDate = (await latestActivityDate()) ?? new Date();

  if (period === "harian") {
    const picked = parseIsoDay(query.date) ?? new Date(Date.UTC(
      fallbackDate.getUTCFullYear(),
      fallbackDate.getUTCMonth(),
      fallbackDate.getUTCDate(),
    ));
    const start = picked;
    const end = new Date(start.getTime() + DAY_MS);
    const iso = toIsoDate(start);
    return {
      period,
      month: iso.slice(0, 7),
      date: iso,
      rangeStart: iso,
      rangeEnd: iso,
      start,
      end,
    };
  }

  if (period === "mingguan") {
    const picked = parseIsoDay(query.week ?? query.date) ?? new Date(Date.UTC(
      fallbackDate.getUTCFullYear(),
      fallbackDate.getUTCMonth(),
      fallbackDate.getUTCDate(),
    ));
    // Minggu dihitung Senin–Minggu (sama dengan Laporan Stok).
    const start = new Date(picked.getTime() - ((picked.getUTCDay() + 6) % 7) * DAY_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    const inclusiveEnd = new Date(end.getTime() - DAY_MS);
    const anchorIso = toIsoDate(picked);
    return {
      period,
      month: anchorIso.slice(0, 7),
      date: anchorIso,
      rangeStart: toIsoDate(start),
      rangeEnd: toIsoDate(inclusiveEnd),
      start,
      end,
    };
  }

  let month = query.month && /^\d{4}-\d{2}$/.test(query.month) ? query.month : null;
  if (!month) month = toIsoDate(fallbackDate).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  const inclusiveEnd = new Date(end.getTime() - DAY_MS);
  const anchorIso =
    toIsoDate(fallbackDate).slice(0, 7) === month ? toIsoDate(fallbackDate) : toIsoDate(start);

  return {
    period,
    month,
    date: anchorIso,
    rangeStart: toIsoDate(start),
    rangeEnd: toIsoDate(inclusiveEnd),
    start,
    end,
  };
}

export async function financeOverview(input?: string | null | FinanceOverviewQuery) {
  const query: FinanceOverviewQuery =
    typeof input === "string" || input === null || input === undefined
      ? { period: "bulanan", month: input ?? null }
      : input;

  const { period, month, date, rangeStart, rangeEnd, start, end } = await resolveRange(query);

  const [entries, runs, craftingCategories] = await Promise.all([
    prisma.financeEntry.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
    }),
    prisma.craftingRun.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: {
        category: { select: { id: true, name: true } },
        costs: {
          orderBy: { id: "asc" },
          include: {
            stockOut: {
              select: {
                item: { select: { id: true, trackMode: true } },
              },
            },
          },
        },
      },
    }),
    prisma.craftingCategory.findMany({
      select: { id: true, name: true, sortOrder: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
  ]);

  const byFund = new Map<FinanceFund, FundSummary>(
    FUNDS.map((f) => [f as FinanceFund, emptySummary()]),
  );

  const byDay = new Map<string, { txCount: number; summary: FundSummary }>();
  if (period === "mingguan") {
    for (let i = 0; i < 7; i++) {
      const iso = toIsoDate(new Date(start.getTime() + i * DAY_MS));
      byDay.set(iso, { txCount: 0, summary: emptySummary() });
    }
  }

  for (const e of entries) {
    const s = byFund.get(e.fund);
    if (s) {
      if (e.kind === "PENGELUARAN") s.pengeluaran += e.debit;
      else if (e.kind === "PENJUALAN") s.penjualan += e.credit;
      else if (e.kind === "KAS") {
        s.kasMasuk += e.credit;
        s.kasKeluar += e.debit;
      } else if (e.kind === "HUTANG") {
        s.hutang += e.debit;
      }
    }

    const dayIso = toIsoDate(e.date);
    let dayBucket = byDay.get(dayIso);
    if (!dayBucket) {
      dayBucket = { txCount: 0, summary: emptySummary() };
      byDay.set(dayIso, dayBucket);
    }
    dayBucket.txCount += 1;
    if (e.kind === "PENGELUARAN") dayBucket.summary.pengeluaran += e.debit;
    else if (e.kind === "PENJUALAN") dayBucket.summary.penjualan += e.credit;
    else if (e.kind === "KAS") {
      dayBucket.summary.kasMasuk += e.credit;
      dayBucket.summary.kasKeluar += e.debit;
    } else if (e.kind === "HUTANG") {
      dayBucket.summary.hutang += e.debit;
    }
  }

  const summary = Object.fromEntries(
    FUNDS.map((f) => [f, finishSummary(byFund.get(f as FinanceFund)!)]),
  ) as Record<FinanceFund, FundSummary>;

  const total = emptySummary();
  for (const f of FUNDS) {
    const s = summary[f as FinanceFund];
    total.pengeluaran += s.pengeluaran;
    total.penjualan += s.penjualan;
    total.kasMasuk += s.kasMasuk;
    total.kasKeluar += s.kasKeluar;
    total.hutang += s.hutang;
  }
  finishSummary(total);

  const days: FinanceDaySummary[] = Array.from(byDay.entries())
    .sort(([a], [b]) => (period === "mingguan" ? a.localeCompare(b) : b.localeCompare(a)))
    .map(([iso, bucket]) => {
      const s = finishSummary(bucket.summary);
      return {
        date: iso,
        txCount: bucket.txCount,
        pengeluaran: s.pengeluaran,
        penjualan: s.penjualan,
        kas: s.kas,
        hutang: s.hutang,
        labaBersih: s.labaBersih,
      };
    });

  // Hubungkan transaksi BERANGKAS_MASUK / BERANGKAS_JUAL ke halaman barang/senjata terkait di Berangkas.
  const batchRefIds = entries
    .filter((e) => e.source === "BERANGKAS_MASUK" && e.refId !== null)
    .map((e) => e.refId as number);
  const outRefIds = entries
    .filter((e) => e.source === "BERANGKAS_JUAL" && e.refId !== null)
    .map((e) => e.refId as number);

  const [linkedBatches, linkedOuts] = await Promise.all([
    batchRefIds.length
      ? prisma.stockBatch.findMany({
          where: { id: { in: batchRefIds } },
          select: { id: true, item: { select: { id: true, trackMode: true } } },
        })
      : [],
    outRefIds.length
      ? prisma.stockOut.findMany({
          where: { id: { in: outRefIds } },
          select: { id: true, item: { select: { id: true, trackMode: true } } },
        })
      : [],
  ]);

  const itemHref = (item: { id: number; trackMode: string }) =>
    item.trackMode === "SERIAL" ? `/berangkas/senjata/${item.id}` : `/berangkas/item/${item.id}`;
  const batchHrefMap = new Map(linkedBatches.map((b) => [b.id, itemHref(b.item)]));
  const outHrefMap = new Map(linkedOuts.map((o) => [o.id, itemHref(o.item)]));

  // Jika mode bulanan dan ada transaksi, gunakan tanggal transaksi terakhir di bulan tsb sebagai anchor date.
  const latestInPeriod = entries[0]?.date ? toIsoDate(entries[0].date) : date;

  return {
    period,
    month,
    date: period === "bulanan" ? latestInPeriod : date,
    rangeStart,
    rangeEnd,
    summary,
    total,
    days,
    entries: entries.map((e) => ({
      ...serializeFinanceEntry(e),
      berangkasHref:
        e.source === "BERANGKAS_MASUK" && e.refId !== null
          ? (batchHrefMap.get(e.refId) ?? null)
          : e.source === "BERANGKAS_JUAL" && e.refId !== null
            ? (outHrefMap.get(e.refId) ?? null)
            : null,
    })),
    craftingCategories: craftingCategories.map((category) => category.name),
    craftingCategoryList: craftingCategories,
    crafting: runs.map((r) => {
      const expenseTotal = r.costs.reduce((n, c) => n + c.amount, 0);
      return {
        id: r.id,
        fund: r.fund,
        categoryId: r.categoryId,
        categoryName: r.category?.name ?? null,
        title: r.title,
        date: r.date.toISOString().slice(0, 10),
        saleTotal: r.saleTotal,
        expenseTotal,
        laba: r.saleTotal - expenseTotal,
        note: r.note,
        costs: r.costs.map((c) => ({
          id: c.id,
          stockOutId: c.stockOutId,
          berangkasHref: c.stockOut?.item ? itemHref(c.stockOut.item) : null,
          itemName: c.itemName,
          qty: c.qty,
          unitPrice: c.unitPrice,
          amount: c.amount,
        })),
      };
    }),
  };
}
