"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass } from "@/components/ui";
import { api } from "@/lib/api-client";
import {
  financeOverviewPath, filterFinanceEntries, formatPeriodLabel, fundLabel,
  type FinanceFilters,
} from "@/lib/keuangan-format";
import { printKeuanganNotaPdf } from "@/lib/keuangan-pdf";
import type { FinanceFund, FinanceOverview, FinancePeriod, StockCategory } from "@/lib/types";

const periods = [
  { value: "harian", label: "1 hari" },
  { value: "mingguan", label: "7 hari" },
  { value: "bulanan", label: "1 bulan" },
] as const;

export function KeuanganPrintModal({
  initial, categories, filters, onClose,
}: {
  initial: FinanceOverview;
  categories: StockCategory[];
  filters: FinanceFilters;
  onClose: () => void;
}) {
  const [pimpinan, setPimpinan] = useState("");
  const [penanggungJawab, setPenanggungJawab] = useState("");
  const [period, setPeriod] = useState<FinancePeriod>(initial.period);
  const [date, setDate] = useState(initial.date);
  const [month, setMonth] = useState(initial.month);
  const [printError, setPrintError] = useState("");
  const monthly = period === "bulanan";
  const value = monthly ? month : date;
  const path = value ? financeOverviewPath(period, value) : "";
  const initialPath = financeOverviewPath(
    initial.period, initial.period === "bulanan" ? initial.month : initial.date,
  );
  const [result, setResult] = useState<{ path: string; data?: FinanceOverview } | null>(null);

  // Hanya gunakan hasil untuk pilihan aktif. Mengubah periode cetak tidak mengubah halaman.
  useEffect(() => {
    if (!path || path === initialPath) return;
    let cancelled = false;
    api<{ data: FinanceOverview }>(path)
      .then(({ data }) => {
        if (!cancelled) setResult({ path, data });
      })
      .catch(() => {
        if (!cancelled) setResult({ path });
      });
    return () => { cancelled = true; };
  }, [path, initialPath]);

  const data = path === initialPath ? initial : result?.path === path ? result.data : undefined;
  const failed = result?.path === path && !result.data;
  const ready = !!data && !!value && !!pimpinan.trim() && !!penanggungJawab.trim();
  const activeFilters = [
    filters.fundFilter && fundLabel(filters.fundFilter as FinanceFund),
    filters.kindFilter === "PEMASUKAN" ? "Pemasukan" : filters.kindFilter ? "Pengeluaran" : "",
    filters.search.trim() && `“${filters.search.trim()}”`,
  ].filter(Boolean).join(" · ");

  return (
    <Modal title="Cetak laporan Keuangan" onClose={onClose}>
      <form
        autoComplete="off"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready || !data) return;
          try {
            printKeuanganNotaPdf({ data, categories, ...filters, pimpinan, penanggungJawab });
            onClose();
          } catch {
            setPrintError("Dialog cetak gagal dibuka. Silakan coba lagi.");
          }
        }}
      >
        <fieldset>
          <legend className="mb-1.5 text-[12px] font-medium text-ink-2">Periode cetak</legend>
          <div className="grid grid-cols-3 gap-1 rounded-field border border-line p-1">
            {periods.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className={`rounded-[7px] py-1.5 text-[13px] font-medium ${period === value
                  ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label={monthly ? "Bulan laporan" : period === "mingguan"
          ? "Pilih tanggal dalam minggu (Senin–Minggu)" : "Tanggal laporan"}>
          <input
            className={inputClass}
            type={monthly ? "month" : "date"}
            required
            value={value}
            onChange={(event) => {
              const next = event.target.value;
              if (monthly) {
                setMonth(next);
                if (next && date.slice(0, 7) !== next) setDate(`${next}-01`);
              } else {
                setDate(next);
                if (next) setMonth(next.slice(0, 7));
              }
            }}
          />
        </Field>
        <div role="status" className="rounded-field bg-surface-2 px-3 py-2 text-[12px] text-ink-2">
          {!value ? "Pilih periode untuk melanjutkan."
            : failed ? "Laporan gagal dimuat. Pilih ulang periode."
            : !data ? "Memuat transaksi…"
            : `${formatPeriodLabel(data)} · ${filterFinanceEntries(data.entries, filters).length} transaksi`}
          {activeFilters && <div className="mt-1 break-words text-ink-3">Filter · {activeFilters}</div>}
        </div>
        <Field label="Nama Pimpinan">
          <input className={inputClass} required maxLength={100} value={pimpinan}
            onChange={(event) => setPimpinan(event.target.value)} />
        </Field>
        <Field label="Nama Penanggung Jawab (PJ)">
          <input className={inputClass} required maxLength={100} value={penanggungJawab}
            onChange={(event) => setPenanggungJawab(event.target.value)} />
        </Field>
        {printError && <p role="alert" className="text-[12px] text-bad">{printError}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" disabled={!ready}>Lanjut cetak</Button>
        </div>
      </form>
    </Modal>
  );
}
