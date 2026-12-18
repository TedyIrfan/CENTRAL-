"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { FINANCE_FUND_OPTIONS, type FinanceEntry, type FinanceFund } from "@/lib/types";
import type { KasFundSummary } from "@/lib/keuangan-kas";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Panel,
  RowsSkeleton,
  SearchInput,
  selectClass,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { IconDuplicate, IconMinus, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { formatRp, formatTanggal } from "@/lib/format";
import { fundLabel, tone } from "@/lib/keuangan-format";
import { KeuanganKasModal } from "@/components/keuangan-kas-modal";

type KasData = {
  summary: Record<FinanceFund, KasFundSummary>;
  total: KasFundSummary;
  entries: FinanceEntry[];
};

export default function KasPage() {
  const toast = useToast();
  const [data, setData] = useState<KasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fundFilter, setFundFilter] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ mode?: "masuk" | "keluar"; entry?: FinanceEntry; duplicate?: boolean } | null>(null);
  const [deleting, setDeleting] = useState<FinanceEntry | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ data: KasData }>("/api/keuangan/kas");
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data kas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/keuangan/entries/${deleting.id}`, { method: "DELETE" });
      toast(`${deleting.itemName} dihapus`);
      setDeleting(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
    }
  }

  const filtered = useMemo(() => {
    const rows = data?.entries ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter((e) => {
      if (fundFilter && e.fund !== fundFilter) return false;
      if (!q) return true;
      return [e.itemName, e.pj, e.note]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [data, fundFilter, search]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/keuangan"
          className="inline-flex items-center gap-1 text-[12.5px] text-ink-3 hover:text-ink"
        >
          ← Kembali ke Keuangan
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setModal({ mode: "masuk" })}>
            <IconPlus /> Tambah dana
          </Button>
          <Button onClick={() => setModal({ mode: "keluar" })}>
            <IconMinus /> Kurangi dana
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button type="button" className="underline" onClick={load}>
            coba lagi
          </button>
        </div>
      )}

      {loading || !data ? (
        <Panel>
          <RowsSkeleton rows={5} cols={5} />
        </Panel>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <KasCard title="Uang Putih" dot="bg-ink" summary={data.summary.UANG_PUTIH} />
            <KasCard title="Uang Merah" dot="bg-bad" summary={data.summary.UANG_MERAH} />
            <KasCard title="Total Gabungan" summary={data.total} highlight />
          </div>

          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/70 px-3 py-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                Riwayat Dana Kas
              </h2>
              <span className="text-[11px] text-ink-3">
                {filtered.length} dari {data.entries.length} mutasi
              </span>
            </div>

            <div className="grid gap-2 border-b border-line px-3 py-2 sm:grid-cols-[minmax(0,1fr)_180px]">
              <SearchInput
                placeholder="Cari keterangan, PJ, catatan…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Cari mutasi kas"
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
            </div>

            {filtered.length === 0 ? (
              <EmptyState title="Belum ada mutasi kas">
                Gunakan tombol Tambah dana atau Kurangi dana di kanan atas.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className={`${tableClass} min-w-[780px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={thClass}>Tanggal</th>
                      <th className={thClass}>Kantong</th>
                      <th className={thClass}>Jenis</th>
                      <th className={thClass}>Keterangan</th>
                      <th className={`${thClass} text-right`}>Nominal</th>
                      <th className={thClass}>PJ</th>
                      <th className={thClass}>Catatan</th>
                      <th className={`${thClass} w-20 text-right`}>
                        <span className="sr-only">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row) => {
                      const isMasuk = row.credit > 0;
                      const nominal = isMasuk ? row.credit : row.debit;
                      return (
                        <tr key={row.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                          <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                            {formatTanggal(row.date)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap`}>
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  row.fund === "UANG_MERAH" ? "bg-bad" : "bg-ink"
                                }`}
                              />
                              {fundLabel(row.fund)}
                            </span>
                          </td>
                          <td className={tdClass}>
                            <Badge className={isMasuk ? "text-ok" : "text-bad"}>
                              {isMasuk ? "Tambah" : "Kurangi"}
                            </Badge>
                          </td>
                          <td className={`${tdClass} font-medium text-ink`}>{row.itemName}</td>
                          <td
                            className={`${tdClass} tnum whitespace-nowrap text-right font-semibold ${
                              isMasuk ? "text-ok" : "text-bad"
                            }`}
                          >
                            {isMasuk ? "+" : "−"}
                            {formatRp(nominal)}
                          </td>
                          <td className={`${tdClass} text-ink-2`}>{row.pj ?? "—"}</td>
                          <td className={`${tdClass} text-ink-2`}>{row.note ?? "—"}</td>
                          <td className={`${tdClass} whitespace-nowrap text-right`}>
                            <IconButton
                              label={`Duplikat ${row.itemName}`}
                              onClick={() => setModal({ entry: row, duplicate: true })}
                            >
                              <IconDuplicate size={14} />
                            </IconButton>
                            <IconButton label={`Edit ${row.itemName}`} onClick={() => setModal({ entry: row })}>
                              <IconPencil size={14} />
                            </IconButton>
                            <IconButton
                              label={`Hapus ${row.itemName}`}
                              tone="danger"
                              onClick={() => setDeleting(row)}
                            >
                              <IconTrash size={14} />
                            </IconButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {modal && (
        <KeuanganKasModal
          mode={modal.mode}
          entry={modal.entry}
          isDuplicate={modal.duplicate}
          onClose={() => setModal(null)}
          onSaved={async (msg) => {
            setModal(null);
            toast(msg);
            await load();
          }}
        />
      )}

      {deleting && (
        <Modal title="Hapus mutasi kas?" onClose={() => setDeleting(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deleting.itemName}</b> akan dihapus permanen.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDelete}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function KasCard({
  title,
  dot,
  summary,
  highlight = false,
}: {
  title: string;
  dot?: string;
  summary: KasFundSummary;
  highlight?: boolean;
}) {
  return (
    <Panel>
      <div className="flex items-center justify-between border-b border-line bg-surface-2/70 px-3.5 py-2">
        <div className="flex items-center gap-2">
          {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            {title}
          </h2>
        </div>
        <span className="tnum text-[11px] text-ink-3">kas {formatRp(summary.kasBersih)}</span>
      </div>
      <div className="px-3.5 py-3">
        <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-line/70 pb-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-3">
            Saldo akhir
          </span>
          <span
            className={`tnum font-semibold ${highlight ? "text-[19px]" : "text-[17px]"} ${tone(summary.saldoAkhir)}`}
          >
            {formatRp(summary.saldoAkhir)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-ink-3">Dana masuk</div>
            <div className="tnum font-medium text-ok">{formatRp(summary.kasMasuk)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-ink-3">Dana keluar</div>
            <div className="tnum font-medium text-bad">{formatRp(summary.kasKeluar)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-ink-3">Penjualan</div>
            <div className="tnum font-medium text-ink-2">{formatRp(summary.penjualan)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-ink-3">Pengeluaran + Hutang</div>
            <div className="tnum font-medium text-ink-2">
              {formatRp(summary.pengeluaran + summary.hutang)}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
