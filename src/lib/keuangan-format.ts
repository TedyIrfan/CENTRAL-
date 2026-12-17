import {
  FINANCE_FUND_OPTIONS,
  FINANCE_KIND_OPTIONS,
  type FinanceEntry,
  type FinanceFund,
  type FinanceKind,
  type FinanceOverview,
  type FinancePeriod,
} from "@/lib/types";
import { formatBulan, formatHari, formatTanggal } from "@/lib/format";

// Helper tampilan keuangan yang aman dipakai di client (tanpa Prisma).

export function financeOverviewPath(period: FinancePeriod, value?: string) {
  const params = new URLSearchParams({ period });
  if (value) {
    const key = { harian: "date", mingguan: "week", bulanan: "month" }[period];
    params.set(key, value);
  }
  return `/api/keuangan?${params}`;
}

export function formatPeriodLabel(data: FinanceOverview): string {
  if (data.period === "harian") return formatHari(data.date);
  if (data.period === "mingguan") {
    return `${formatTanggal(data.rangeStart)} – ${formatTanggal(data.rangeEnd)}`;
  }
  return formatBulan(data.month);
}

export type FinanceFilters = { fundFilter: string; kindFilter: string; search: string };

export function filterFinanceEntries(
  entries: FinanceEntry[],
  { fundFilter, kindFilter, search }: FinanceFilters,
) {
  const q = search.trim().toLowerCase();
  return entries.filter((e) => {
    if (fundFilter && e.fund !== fundFilter) return false;
    const zero = e.debit === 0 && e.credit === 0;
    if (kindFilter === "PENGELUARAN") {
      if (!(e.debit > 0 || (zero && (e.kind === "PENGELUARAN" || e.kind === "HUTANG")))) return false;
    } else if (kindFilter === "PEMASUKAN") {
      if (!(e.credit > 0 || (zero && (e.kind === "PENJUALAN" || e.kind === "KAS")))) return false;
    }
    if (!q) return true;
    return [e.itemName, e.groupName, e.pj, formatEntryNote(e), e.dateLabel]
      .some((s) => s?.toLowerCase().includes(q));
  });
}

export function fundLabel(fund: FinanceFund) {
  return FINANCE_FUND_OPTIONS.find((o) => o.value === fund)?.label ?? fund;
}

export function kindLabel(kind: FinanceKind) {
  return FINANCE_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? kind;
}

export function fundClass(fund: FinanceFund) {
  return fund === "UANG_MERAH" ? "text-bad" : "text-ink";
}

export function kindClass(kind: FinanceKind) {
  return FINANCE_KIND_OPTIONS.find((o) => o.value === kind)?.textClass ?? "text-ink-2";
}

/** Hijau untuk positif, merah untuk negatif, netral untuk nol. */
export function tone(value: number) {
  return value < 0 ? "text-bad" : value > 0 ? "text-ok" : "text-ink";
}

/** Label tanggal mentah hanya ditampilkan kalau berisi rentang/beberapa tanggal. */
export function showDateLabel(label: string | null) {
  if (!label) return false;
  return !/^\d{1,2}\s+[A-Z]+\s+\d{2,4}$/.test(label.toUpperCase());
}

/** Catatan transaksi: hanya tampilkan catatan asli user (bersihkan label otomatis lama). */
export function formatEntryNote(entry: FinanceEntry): string | null {
  const raw = (entry.note ?? "").trim();
  if (!raw) return null;
  if (entry.source === "MANUAL") return raw;

  const parts = raw
    .split(/\s*·\s*/)
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      if (/^berangkas$/i.test(p)) return false;
      if (/^(?:masuk|jual)$/i.test(p)) return false;
      if (/^dana:\s*\S+$/i.test(p)) return false;
      if (/^pembeli:\s*.+$/i.test(p)) return false;
      if (/^(?:masuk|keluar)\s+[\d.]+\s+/i.test(p)) return false;
      return true;
    });

  return parts.length > 0 ? parts.join(" · ") : null;
}
