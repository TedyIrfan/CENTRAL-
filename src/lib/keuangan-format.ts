import {
  FINANCE_FUND_OPTIONS,
  FINANCE_KIND_OPTIONS,
  type FinanceEntry,
  type FinanceFund,
  type FinanceKind,
} from "@/lib/types";

// Helper tampilan keuangan yang aman dipakai di client (tanpa Prisma).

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
