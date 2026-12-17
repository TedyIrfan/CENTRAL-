"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  type CraftingRun,
  type FinanceEntry,
  type FinanceOverview,
  type FinancePeriod,
  type StockCategory,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import {
  Button,
  EmptyState,
  Panel,
  RowsSkeleton,
  SearchInput,
  selectClass,
} from "@/components/ui";
import { IconBox, IconPlus } from "@/components/icons";
import { formatBulan, formatHari, formatRp, formatTanggal, hariIni } from "@/lib/format";
import { formatEntryNote, fundLabel } from "@/lib/keuangan-format";
import { printKeuanganNotaPdf } from "@/lib/keuangan-pdf";
import { KeuanganDailyTable } from "@/components/keuangan-daily-table";
import { KeuanganEntryTable } from "@/components/keuangan-entry-table";
import { KeuanganCraftingTable } from "@/components/keuangan-crafting-table";
import { KeuanganEntryModal } from "@/components/keuangan-entry-modal";
import { KeuanganCraftingModal } from "@/components/keuangan-crafting-modal";

const PERIOD_TABS: { value: FinancePeriod; label: string }[] = [
  { value: "harian", label: "Harian" },
  { value: "mingguan", label: "Mingguan" },
  { value: "bulanan", label: "Bulanan" },
];

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function shiftMonth(month: string, deltaMonths: number): string {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return month;
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return dt.toISOString().slice(0, 7);
}

function formatPeriodLabel(data: FinanceOverview): string {
  if (data.period === "harian") return formatHari(data.date);
  if (data.period === "mingguan") {
    return `${formatTanggal(data.rangeStart)} – ${formatTanggal(data.rangeEnd)}`;
  }
  return formatBulan(data.month);
}

export default function KeuanganPage() {
  const toast = useToast();
  const [period, setPeriod] = useState<FinancePeriod>("bulanan");
  const [month, setMonth] = useState("");
  const [date, setDate] = useState("");
  const [week, setWeek] = useState("");
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [categories, setCategories] = useState<StockCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fundFilter, setFundFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [entryModal, setEntryModal] = useState<{ entry?: FinanceEntry } | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<FinanceEntry | null>(null);
  const [craftingModal, setCraftingModal] = useState<{ run?: CraftingRun } | null>(null);
  const [deletingRun, setDeletingRun] = useState<CraftingRun | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async (nextPeriod: FinancePeriod, value?: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period: nextPeriod });
      if (nextPeriod === "bulanan" && value) qs.set("month", value);
      if (nextPeriod === "harian" && value) qs.set("date", value);
      if (nextPeriod === "mingguan" && value) qs.set("week", value);

      const res = await api<{ data: FinanceOverview }>(`/api/keuangan?${qs.toString()}`);
      setData(res.data);
      setPeriod(res.data.period);
      setMonth(res.data.month);
      if (res.data.period === "harian") {
        setDate(res.data.date);
      } else if (res.data.period === "mingguan") {
        setWeek(res.data.date);
      } else {
        setDate((prev) => prev || res.data.date);
        setWeek((prev) => prev || res.data.date);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat keuangan");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load("bulanan");
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    api<{ data: StockCategory[] }>("/api/stok/categories")
      .then((res) => {
        if (!cancelled) setCategories(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function switchPeriod(next: FinancePeriod) {
    if (next === period) return;
    setPeriod(next);
    if (next === "harian") {
      const target = date || data?.date || hariIni();
      setDate(target);
      load("harian", target);
    } else if (next === "mingguan") {
      const target = week || date || data?.date || hariIni();
      setWeek(target);
      load("mingguan", target);
    } else {
      const target = month || (date || week || hariIni()).slice(0, 7);
      setMonth(target);
      load("bulanan", target);
    }
  }

  function stepPeriod(direction: -1 | 1) {
    if (period === "harian") {
      const base = date || data?.date || hariIni();
      const next = shiftIsoDate(base, direction);
      setDate(next);
      load("harian", next);
    } else if (period === "mingguan") {
      const base = week || data?.date || hariIni();
      const next = shiftIsoDate(base, direction * 7);
      setWeek(next);
      load("mingguan", next);
    } else {
      const base = month || data?.month || hariIni().slice(0, 7);
      const next = shiftMonth(base, direction);
      setMonth(next);
      load("bulanan", next);
    }
  }

  function jumpToDay(isoDate: string) {
    setPeriod("harian");
    setDate(isoDate);
    load("harian", isoDate);
  }

  async function refresh() {
    const val = period === "harian" ? date : period === "mingguan" ? week : month;
    await load(period, val || undefined);
  }

  async function confirmDeleteEntry() {
    if (!deletingEntry) return;
    try {
      await api(`/api/keuangan/entries/${deletingEntry.id}`, { method: "DELETE" });
      toast(`${deletingEntry.itemName} dihapus`);
      setDeletingEntry(null);
      await refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
    }
  }

  async function confirmDeleteRun() {
    if (!deletingRun) return;
    try {
      await api(`/api/keuangan/crafting/${deletingRun.id}`, { method: "DELETE" });
      toast(`${deletingRun.title} dihapus`);
      setDeletingRun(null);
      await refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
    }
  }

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (fundFilter && e.fund !== fundFilter) return false;
      if (kindFilter === "PENGELUARAN") {
        const isOut =
          e.debit > 0 || (e.debit === 0 && e.credit === 0 && (e.kind === "PENGELUARAN" || e.kind === "HUTANG"));
        if (!isOut) return false;
      } else if (kindFilter === "PEMASUKAN") {
        const isIn =
          e.credit > 0 || (e.debit === 0 && e.credit === 0 && (e.kind === "PENJUALAN" || e.kind === "KAS"));
        if (!isIn) return false;
      }
      if (!q) return true;
      return [e.itemName, e.groupName, e.pj, formatEntryNote(e), e.dateLabel]
        .filter(Boolean)
        .some((s) => (s as string).toLowerCase().includes(q));
    });
  }, [entries, fundFilter, kindFilter, search]);

  const crafting = data?.crafting ?? [];
  const days = data?.days ?? [];
  const filtering = Boolean(fundFilter || kindFilter || search);
  const periodLabel = data ? formatPeriodLabel(data) : "";

  const emptyMessage =
    period === "harian"
      ? "Tidak ada kejadian transaksi di tanggal ini. Pilih tanggal lain atau catat transaksi baru."
      : period === "mingguan"
        ? "Tidak ada kejadian transaksi di minggu ini. Pilih minggu lain atau catat transaksi baru."
        : "Bulan ini belum ada catatan. Tambahkan transaksi atau pilih bulan lain.";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-1.5 print-hide">
        <div className="flex flex-wrap items-center gap-1">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => switchPeriod(tab.value)}
              aria-pressed={period === tab.value}
              className={`rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                period === tab.value ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <span className="mx-1.5 hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepPeriod(-1)}
              aria-label="Periode sebelumnya"
              title="Periode sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-field border border-line-2 bg-surface text-[13px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              ←
            </button>

            {period === "bulanan" ? (
              <input
                type="month"
                className="h-8 rounded-field border border-line-2 bg-surface px-2.5 text-[12.5px] text-ink focus:border-ink focus:outline-none"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  if (e.target.value) load("bulanan", e.target.value);
                }}
                aria-label="Pilih bulan"
              />
            ) : (
              <input
                type="date"
                className="h-8 rounded-field border border-line-2 bg-surface px-2.5 text-[12.5px] text-ink focus:border-ink focus:outline-none"
                value={period === "mingguan" ? week : date}
                onChange={(e) => {
                  const val = e.target.value;
                  if (period === "mingguan") {
                    setWeek(val);
                    if (val) load("mingguan", val);
                  } else {
                    setDate(val);
                    if (val) load("harian", val);
                  }
                }}
                aria-label={period === "mingguan" ? "Pilih tanggal dalam minggu" : "Pilih tanggal"}
              />
            )}

            <button
              type="button"
              onClick={() => stepPeriod(1)}
              aria-label="Periode berikutnya"
              title="Periode berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-field border border-line-2 bg-surface text-[13px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              →
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-1.5 text-[12px] text-ink-2">
          {periodLabel ? <span className="font-medium text-ink">{periodLabel}</span> : null}
          <Link
            href="/keuangan/KAS"
            className="rounded-field border border-line-2 bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-ink transition-colors hover:bg-surface-2"
          >
            KAS
          </Link>
          <button
            type="button"
            disabled={!data}
            onClick={() => {
              if (!data) return;
              printKeuanganNotaPdf({
                data,
                entries: filtered,
                periodLabel,
                fundFilter,
                kindFilter,
                search,
                categories,
              });
            }}
            className="rounded-field border border-line-2 bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            Cetak / PDF
          </button>
        </div>
      </div>

      {data && (
        <div className="print-only mb-4">
          <div className="flex items-baseline justify-between border-b border-line pb-2">
            <div>
              <h1 className="text-[17px] font-semibold">Laporan Keuangan Central T</h1>
              <p className="text-[12px] text-ink-2">
                {period === "harian" ? "Harian" : period === "mingguan" ? "Mingguan" : "Bulanan"} ·{" "}
                {periodLabel}
                {fundFilter ? ` · ${fundLabel(fundFilter as "UANG_PUTIH" | "UANG_MERAH")}` : ""}
                {kindFilter ? ` · ${kindFilter === "PENGELUARAN" ? "Pengeluaran" : "Pemasukan"}` : ""}
              </p>
            </div>
            <div className="text-right text-[11px] text-ink-2">
              <div>
                Uang Putih: <b className="text-ink">{formatRp(data.summary.UANG_PUTIH.labaBersih)}</b>
              </div>
              <div>
                Uang Merah: <b className="text-ink">{formatRp(data.summary.UANG_MERAH.labaBersih)}</b>
              </div>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2 rounded-field border border-line px-3 py-2 text-[11px]">
            <div>
              <div className="text-ink-3">Pengeluaran</div>
              <div className="tnum font-semibold text-bad">{formatRp(data.total.pengeluaran)}</div>
            </div>
            <div>
              <div className="text-ink-3">Penjualan</div>
              <div className="tnum font-semibold text-ok">{formatRp(data.total.penjualan)}</div>
            </div>
            <div>
              <div className="text-ink-3">Kas</div>
              <div className="tnum font-semibold">{formatRp(data.total.kas)}</div>
            </div>
            <div>
              <div className="text-ink-3">Hutang</div>
              <div className="tnum font-semibold text-warn">{formatRp(data.total.hutang)}</div>
            </div>
            <div>
              <div className="text-ink-3">Laba bersih</div>
              <div className="tnum font-semibold">{formatRp(data.total.labaBersih)}</div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button type="button" className="underline" onClick={refresh}>
            coba lagi
          </button>
        </div>
      )}

      {loading || !data ? (
        <Panel>
          <RowsSkeleton rows={6} cols={6} />
        </Panel>
      ) : (
        <div className="min-w-0 space-y-4">
          {period === "mingguan" && (
            <KeuanganDailyTable
              title="Ringkasan per Hari (Senin–Minggu)"
              subtitle={`${formatTanggal(data.rangeStart)} – ${formatTanggal(data.rangeEnd)}`}
              days={days}
              onPickDay={jumpToDay}
            />
          )}

          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/70 px-3 py-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                Transaksi · {periodLabel}
              </h2>
              <Button
                size="sm"
                variant="primary"
                className="print-hide"
                onClick={() => setEntryModal({})}
              >
                <IconPlus /> Transaksi
              </Button>
            </div>

              <div className="grid gap-2 border-b border-line px-3 py-2 sm:grid-cols-[minmax(0,1fr)_160px_160px] print-hide">
                <SearchInput
                  placeholder="Cari barang, kelompok, PJ, atau catatan…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  aria-label="Cari transaksi"
                />
                <select
                  className={selectClass}
                  value={fundFilter}
                  onChange={(e) => setFundFilter(e.target.value)}
                  aria-label="Filter kantong"
                >
                  <option value="">Semua kantong</option>
                  {FINANCE_FUND_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  className={selectClass}
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value)}
                  aria-label="Filter jenis"
                >
                  <option value="">Semua jenis</option>
                  <option value="PENGELUARAN">Pengeluaran</option>
                  <option value="PEMASUKAN">Pemasukan</option>
                </select>
              </div>

              {entries.length === 0 ? (
                <EmptyState
                  title="Belum ada transaksi"
                  icon={<IconBox size={18} />}
                  action={
                    <Button size="sm" variant="primary" onClick={() => setEntryModal({})}>
                      <IconPlus /> Catat transaksi
                    </Button>
                  }
                >
                  {emptyMessage}
                </EmptyState>
              ) : filtered.length === 0 ? (
                <EmptyState
                  title="Tidak ada yang cocok"
                  action={
                    <Button
                      size="sm"
                      onClick={() => {
                        setSearchInput("");
                        setFundFilter("");
                        setKindFilter("");
                      }}
                    >
                      Hapus filter
                    </Button>
                  }
                >
                  {filtering ? "Tidak ada transaksi yang cocok dengan filter ini." : ""}
                </EmptyState>
              ) : (
                <KeuanganEntryTable
                  rows={filtered}
                  onEdit={(entry) => setEntryModal({ entry })}
                  onDelete={(entry) => setDeletingEntry(entry)}
                />
              )}
            </Panel>

            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/70 px-3 py-2">
                <div>
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                    Crafting
                  </h2>
                  <p className="text-[10.5px] text-ink-3">
                    Biaya bahan (HPP) vs hasil jual per batch pada periode ini.
                  </p>
                </div>
                <ul aria-label="Kategori crafting" className="flex flex-wrap gap-1.5">
                  {data.craftingCategories.map((name) => (
                    <li
                      key={name}
                      className="rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-2"
                    >
                      {name}
                    </li>
                  ))}
                </ul>
              </div>

              {crafting.length === 0 ? (
                <EmptyState title="Belum ada crafting" icon={<IconBox size={18} />}>
                  Belum ada batch yang tercatat pada periode ini.
                </EmptyState>
              ) : (
                <KeuanganCraftingTable
                  runs={crafting}
                  onEdit={(run) => setCraftingModal({ run })}
                  onDelete={(run) => setDeletingRun(run)}
                />
              )}
            </Panel>

          <p className="text-[11.5px] text-ink-3">
            Laba kotor = penjualan − pengeluaran. Laba bersih = laba kotor + kas − hutang.
            Transaksi bertanda <b className="font-medium text-ink-2">Berangkas</b> dibuat otomatis;
            ubah dari halaman Berangkas.
          </p>
        </div>
      )}

      {entryModal && (
        <KeuanganEntryModal
          entry={entryModal.entry}
          onClose={() => setEntryModal(null)}
          onSaved={async (msg) => {
            setEntryModal(null);
            toast(msg);
            await refresh();
          }}
        />
      )}

      {craftingModal && (
        <KeuanganCraftingModal
          run={craftingModal.run}
          onClose={() => setCraftingModal(null)}
          onSaved={async (msg) => {
            setCraftingModal(null);
            toast(msg);
            await refresh();
          }}
        />
      )}

      {deletingEntry && (
        <Modal title="Hapus transaksi?" onClose={() => setDeletingEntry(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deletingEntry.itemName}</b> akan dihapus permanen.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeletingEntry(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDeleteEntry}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}

      {deletingRun && (
        <Modal title="Hapus crafting?" onClose={() => setDeletingRun(null)}>
          <p className="text-[13px] text-ink-2">
            Batch <b className="text-ink">{deletingRun.title}</b> beserta biayanya akan dihapus.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeletingRun(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDeleteRun}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
