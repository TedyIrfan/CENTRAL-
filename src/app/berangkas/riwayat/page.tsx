"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { HistoryRow } from "@/lib/types";
import {
  Badge,
  EmptyState,
  PageHeader,
  Panel,
  SearchInput,
  selectClass,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { Pagination } from "@/components/pagination";

type Meta = { page: number; pageSize: number; total: number; totalPages: number };

export default function RiwayatPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, pageSize: 25, total: 0, totalPages: 0 });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page) });
    if (search) qs.set("search", search);
    if (type) qs.set("type", type);
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    try {
      const res = await api<{ data: HistoryRow[]; meta: Meta }>(`/api/stok/riwayat?${qs}`);
      setRows(res.data);
      setMeta(res.meta);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat riwayat");
    } finally {
      setLoading(false);
    }
  }, [page, search, type, from, to]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const filtering = Boolean(search || type || from || to);

  return (
    <div>
      <PageHeader
        title="Riwayat stok"
        description={loading ? "Memuat…" : `${meta.total} catatan masuk, keluar & pindah kategori`}
      />

      <div className="mb-3 grid gap-2 md:grid-cols-[minmax(0,1fr)_170px_150px_150px]">
        <SearchInput
          placeholder="Cari barang, kategori, pihak, PJ…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Cari riwayat"
        />
        <select
          className={selectClass}
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          aria-label="Jenis transaksi"
        >
          <option value="">Semua transaksi</option>
          <option value="masuk">Masuk saja</option>
          <option value="keluar">Keluar saja</option>
          <option value="pindah">Pindah kategori</option>
        </select>
        <input
          className={selectClass}
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          aria-label="Dari tanggal"
        />
        <input
          className={selectClass}
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          aria-label="Sampai tanggal"
        />
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button type="button" className="underline" onClick={() => load()}>
            coba lagi
          </button>
        </div>
      )}

      {!loading && !error && rows.length === 0 ? (
        <EmptyState>{filtering ? "Tidak ada catatan yang cocok." : "Belum ada transaksi stok."}</EmptyState>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[820px]`}>
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>Tanggal</th>
                  <th className={thClass}>Jenis</th>
                  <th className={thClass}>Barang</th>
                  <th className={`${thClass} text-right`}>Jumlah</th>
                  <th className={`${thClass} text-right`}>Nilai</th>
                  <th className={thClass}>Pihak</th>
                  <th className={thClass}>PJ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                    <td className={`${tdClass} whitespace-nowrap tnum text-ink-2`}>{formatTanggal(r.at)}</td>
                    <td className={tdClass}>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          className={
                            r.type === "masuk"
                              ? "text-ok"
                              : r.type === "keluar"
                                ? "text-warn"
                                : "text-ink-2"
                          }
                        >
                          {r.type === "masuk" ? "Masuk" : r.type === "keluar" ? "Keluar" : "Pindah"}
                        </Badge>
                        <span className="text-[11.5px] text-ink-3">{r.label}</span>
                      </div>
                    </td>
                    <td className={`${tdClass} font-medium`}>{r.itemName}</td>
                    <td
                      className={`${tdClass} tnum whitespace-nowrap text-right font-medium ${
                        r.type === "masuk" ? "text-ok" : r.type === "keluar" ? "text-ink" : "text-ink-3"
                      }`}
                    >
                      {r.qty === null ? (
                        "—"
                      ) : (
                        <>
                          {r.type === "masuk" ? "+" : "−"}
                          {formatNum(r.qty)}{" "}
                          <span className="text-[11px] font-normal text-ink-3">{r.unit}</span>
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
        </Panel>
      )}

      <Pagination
        page={page}
        totalPages={meta.totalPages}
        total={meta.total}
        unit="catatan"
        onPageChange={setPage}
      />
    </div>
  );
}
