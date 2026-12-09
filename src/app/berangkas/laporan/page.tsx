"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { DailyReport, MonthlyReport, WeeklyReport } from "@/lib/types";
import { categoryLabel } from "@/lib/types";
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  RowsSkeleton,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { formatBulan, formatHari, formatNum, formatRp, formatTanggal, hariIni } from "@/lib/format";

type Mode = "bulanan" | "mingguan" | "harian";

export default function LaporanPage() {
  const [mode, setMode] = useState<Mode>("bulanan");
  const [month, setMonth] = useState("");
  const [date, setDate] = useState("");
  const [week, setWeek] = useState("");
  // Diisi setelah mount supaya tidak ikut prerender (Next 16).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    setDate(hariIni());
    setWeek(hariIni());
  }, []);
  const [monthly, setMonthly] = useState<MonthlyReport | null>(null);
  const [daily, setDaily] = useState<DailyReport | null>(null);
  const [weekly, setWeekly] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMonthly = useCallback(async (value?: string) => {
    setLoading(true);
    try {
      const qs = value ? `?month=${value}` : "";
      const res = await api<{ data: MonthlyReport }>(`/api/stok/laporan${qs}`);
      setMonthly(res.data);
      setMonth(res.data.month);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDaily = useCallback(async (value: string) => {
    setLoading(true);
    try {
      const res = await api<{ data: DailyReport }>(`/api/stok/laporan?date=${value}`);
      setDaily(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWeekly = useCallback(async (value: string) => {
    setLoading(true);
    try {
      const res = await api<{ data: WeeklyReport }>(`/api/stok/laporan?week=${value}`);
      setWeekly(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMonthly();
  }, [loadMonthly]);

  function switchMode(next: Mode) {
    setMode(next);
    if (next === "harian") loadDaily(date || hariIni());
    if (next === "mingguan") loadWeekly(week || hariIni());
  }

  return (
    <div>
      <div className="print-hide">
        <PageHeader
          title="Laporan stok"
          description="Dihitung otomatis dari catatan masuk & keluar."
          actions={<Button onClick={() => window.print()}>Cetak / PDF</Button>}
        />

        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-1">
          {(["bulanan", "mingguan", "harian"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={`rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                mode === m ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2"
              }`}
            >
              {m === "bulanan" ? "Bulanan" : m === "mingguan" ? "Mingguan" : "Harian"}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
          {mode === "bulanan" ? (
            <input
              type="month"
              className="rounded-field border border-line-2 bg-surface px-2 py-1 text-[12.5px]"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                if (e.target.value) loadMonthly(e.target.value);
              }}
              aria-label="Pilih bulan"
            />
          ) : (
            <input
              type="date"
              className="rounded-field border border-line-2 bg-surface px-2 py-1 text-[12.5px]"
              value={mode === "mingguan" ? week : date}
              onChange={(e) => {
                if (mode === "mingguan") {
                  setWeek(e.target.value);
                  if (e.target.value) loadWeekly(e.target.value);
                } else {
                  setDate(e.target.value);
                  if (e.target.value) loadDaily(e.target.value);
                }
              }}
              aria-label="Pilih tanggal"
            />
          )}
        </div>
      </div>

      <div className="print-only mb-4">
        <h1 className="text-[17px] font-semibold">Laporan Stok Berangkas Central T</h1>
        <p className="text-[12px] text-ink-2">
          {mode === "bulanan"
            ? formatBulan(month)
            : mode === "mingguan"
              ? `${formatTanggal(weekly?.start)} – ${formatTanggal(weekly?.end)}`
              : formatHari(date)}
        </p>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button
            type="button"
            className="underline"
            onClick={() =>
              mode === "bulanan"
                ? loadMonthly(month)
                : mode === "mingguan"
                  ? loadWeekly(week)
                  : loadDaily(date)
            }
          >
            coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <Panel className="print-hide">
          <RowsSkeleton rows={6} cols={5} />
        </Panel>
      ) : mode === "bulanan" ? (
        !monthly || monthly.groups.length === 0 ? (
          <EmptyState title="Belum ada transaksi">
            Tidak ada catatan masuk atau keluar pada bulan ini.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            {monthly.groups.map((group) => (
              <Panel key={group.category} className="print-break">
                <div className="flex items-baseline justify-between border-b border-line bg-surface-2/60 px-3 py-2">
                  <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                    {group.categoryLabel || categoryLabel(group.category)}
                  </h2>
                  <span className="text-[11px] text-ink-3">{group.rows.length} barang</span>
                </div>
                <div className="overflow-x-auto">
                  <table className={`${tableClass} min-w-[720px]`}>
                    <thead>
                      <tr className={theadRowClass}>
                        <th className={thClass}>Barang</th>
                        <th className={`${thClass} text-right`}>Awal</th>
                        <th className={`${thClass} text-right`}>Masuk</th>
                        <th className={`${thClass} text-right`}>Keluar</th>
                        <th className={`${thClass} text-right`}>Akhir</th>
                        <th className={`${thClass} text-right`}>Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => (
                        <tr key={row.itemId} className="border-b border-line/60 last:border-0">
                          <td className={`${tdClass} font-medium`}>
                            {row.name} <span className="text-[11px] font-normal text-ink-3">{row.unit}</span>
                          </td>
                          <td className={`${tdClass} tnum text-right text-ink-2`}>{formatNum(row.awal)}</td>
                          <td className={`${tdClass} tnum text-right`}>
                            {row.masuk ? `+${formatNum(row.masuk)}` : <span className="text-ink-3">—</span>}
                          </td>
                          <td className={`${tdClass} tnum text-right`}>
                            {row.keluar ? `−${formatNum(row.keluar)}` : <span className="text-ink-3">—</span>}
                          </td>
                          <td className={`${tdClass} tnum text-right font-semibold`}>{formatNum(row.akhir)}</td>
                          <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                            {row.nilai ? formatRp(row.nilai) : <span className="text-ink-3">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-surface-2/60 text-[12px] font-medium">
                        <td className={tdClass}>Total {group.categoryLabel || categoryLabel(group.category)}</td>
                        <td className={`${tdClass} tnum text-right`}>{formatNum(group.totals.awal)}</td>
                        <td className={`${tdClass} tnum text-right`}>{formatNum(group.totals.masuk)}</td>
                        <td className={`${tdClass} tnum text-right`}>{formatNum(group.totals.keluar)}</td>
                        <td className={`${tdClass} tnum text-right`}>{formatNum(group.totals.akhir)}</td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right`}>{formatRp(group.totals.nilai)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Panel>
            ))}
            <p className="text-[11px] text-ink-3">
              Nilai akhir memakai harga rata-rata batch yang tercatat. Barang tanpa harga tidak dihitung.
            </p>
          </div>
        )
      ) : mode === "mingguan" ? (
        !weekly ? (
          <Panel>
            <RowsSkeleton rows={6} cols={5} />
          </Panel>
        ) : (
          <div className="space-y-4">
            <Panel className="print-break">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                  Minggu {formatTanggal(weekly.start)} – {formatTanggal(weekly.end)}
                </h2>
                <span className="text-[11.5px] text-ink-2">
                  Masuk {formatNum(weekly.totals.masukQty)} · Keluar {formatNum(weekly.totals.keluarQty)} ·{" "}
                  {weekly.totals.tx} transaksi
                </span>
              </div>
              {weekly.totals.tx === 0 ? (
                <div className="p-3">
                  <EmptyState title="Minggu ini sepi">
                    Tidak ada transaksi masuk atau keluar pada minggu ini.
                  </EmptyState>
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className={`${tableClass} min-w-[720px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={thClass}>Hari</th>
                      <th className={`${thClass} text-right`}>Masuk</th>
                      <th className={`${thClass} text-right`}>Keluar</th>
                      <th className={`${thClass} text-right`}>Nilai masuk</th>
                      <th className={`${thClass} text-right`}>Nilai keluar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekly.days.map((d) => (
                      <tr key={d.date} className="border-b border-line/60 last:border-0">
                        <td className={`${tdClass} font-medium`}>{formatHari(d.date)}</td>
                        <td className={`${tdClass} tnum text-right`}>
                          {d.masukQty ? formatNum(d.masukQty) : <span className="text-ink-3">—</span>}
                        </td>
                        <td className={`${tdClass} tnum text-right`}>
                          {d.keluarQty ? formatNum(d.keluarQty) : <span className="text-ink-3">—</span>}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                          {d.masukValue ? formatRp(d.masukValue) : <span className="text-ink-3">—</span>}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                          {d.keluarValue ? formatRp(d.keluarValue) : <span className="text-ink-3">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-surface-2/60 text-[12px] font-medium">
                      <td className={tdClass}>Total minggu</td>
                      <td className={`${tdClass} tnum text-right`}>{formatNum(weekly.totals.masukQty)}</td>
                      <td className={`${tdClass} tnum text-right`}>{formatNum(weekly.totals.keluarQty)}</td>
                      <td className={`${tdClass} tnum whitespace-nowrap text-right`}>
                        {formatRp(weekly.totals.masukValue)}
                      </td>
                      <td className={`${tdClass} tnum whitespace-nowrap text-right`}>
                        {formatRp(weekly.totals.keluarValue)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              )}
            </Panel>

            <Panel className="print-break">
              <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                Per barang
              </div>
              {weekly.items.length === 0 ? (
                <p className="px-3 py-3 text-[12.5px] text-ink-3">Tidak ada transaksi minggu ini.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className={`${tableClass} min-w-[560px]`}>
                    <thead>
                      <tr className={theadRowClass}>
                        <th className={thClass}>Barang</th>
                        <th className={`${thClass} text-right`}>Masuk</th>
                        <th className={`${thClass} text-right`}>Keluar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weekly.items.map((it) => (
                        <tr key={it.itemId} className="border-b border-line/60 last:border-0">
                          <td className={`${tdClass} font-medium`}>
                            {it.name} <span className="text-[11px] font-normal text-ink-3">{it.unit}</span>
                          </td>
                          <td className={`${tdClass} tnum text-right`}>
                            {it.masuk ? `+${formatNum(it.masuk)}` : <span className="text-ink-3">—</span>}
                          </td>
                          <td className={`${tdClass} tnum text-right`}>
                            {it.keluar ? `−${formatNum(it.keluar)}` : <span className="text-ink-3">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        )
      ) : !daily || (daily.masuk.length === 0 && daily.keluar.length === 0) ? (
        <EmptyState title="Belum ada transaksi">
          Tidak ada catatan masuk atau keluar pada tanggal ini.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <Panel className="print-break">
            <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
              Masuk — {formatNum(daily.totals.masukQty)} unit · {formatRp(daily.totals.masukValue)}
            </div>
            <DailyTable rows={daily.masuk} />
          </Panel>
          <Panel className="print-break">
            <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
              Keluar — {formatNum(daily.totals.keluarQty)} unit · {formatRp(daily.totals.keluarValue)}
            </div>
            <DailyTable rows={daily.keluar} />
          </Panel>
        </div>
      )}
    </div>
  );
}

function DailyTable({ rows }: { rows: DailyReport["masuk"] }) {  if (rows.length === 0) {
    return <p className="px-3 py-3 text-[12.5px] text-ink-3">Tidak ada.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className={`${tableClass} min-w-[640px]`}>
        <thead>
          <tr className={theadRowClass}>
            <th className={thClass}>Barang</th>
            <th className={thClass}>Jenis</th>
            <th className={`${thClass} text-right`}>Jumlah</th>
            <th className={`${thClass} text-right`}>Nilai</th>
            <th className={thClass}>Pihak</th>
            <th className={thClass}>PJ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/60 last:border-0">
              <td className={`${tdClass} font-medium`}>{r.itemName}</td>
              <td className={`${tdClass} text-ink-2`}>{r.label}</td>
              <td className={`${tdClass} tnum text-right`}>
                {r.qty === null ? (
                  "—"
                ) : (
                  <>
                    {formatNum(r.qty)} <span className="text-[11px] text-ink-3">{r.unit}</span>
                  </>
                )}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                {r.value === null ? "—" : formatRp(r.value)}
              </td>
              <td className={`${tdClass} text-ink-2`}>{r.party ?? "—"}</td>
              <td className={`${tdClass} text-ink-2`}>{r.pj ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
