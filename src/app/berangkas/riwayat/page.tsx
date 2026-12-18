"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { supportsDurab, type HistoryRow } from "@/lib/types";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  PageHeader,
  Panel,
  SearchInput,
  selectClass,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { IconCopy, IconDuplicate, IconPencil, IconTrash } from "@/components/icons";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { Pagination } from "@/components/pagination";
import { ItemTransaksiModal } from "@/components/item-transaksi-modal";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { copyText } from "@/lib/berangkas-copy";

type Meta = { page: number; pageSize: number; total: number; totalPages: number };

export default function RiwayatPage() {
  const toast = useToast();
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
  const [editing, setEditing] = useState<{ row: HistoryRow; duplicate?: boolean } | null>(null);
  const [deleting, setDeleting] = useState<HistoryRow | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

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

  async function confirmDelete() {
    if (!deleting || !deleting.rawId || deleting.type === "pindah") return;
    setDeletingBusy(true);
    try {
      const url =
        deleting.type === "masuk"
          ? `/api/stok/masuk/${deleting.rawId}`
          : `/api/stok/keluar/${deleting.rawId}`;
      await api(url, { method: "DELETE" });
      toast(`Catatan ${deleting.type} ${deleting.itemName} dihapus`);
      setDeleting(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus transaksi", "error");
    } finally {
      setDeletingBusy(false);
    }
  }

  async function copyHistoryRow(r: HistoryRow) {
    const parts = [
      formatTanggal(r.at),
      r.type === "masuk" ? `Masuk (${r.label})` : r.type === "keluar" ? `Keluar (${r.label})` : `Pindah (${r.label})`,
      r.itemName,
    ];
    if (r.qty !== null) parts.push(`${r.type === "masuk" ? "+" : "-"}${formatNum(r.qty)} ${r.unit}`);
    if (r.quality !== null && r.quality !== undefined) parts.push(`Durab: ${r.quality}%`);
    if (r.value !== null) parts.push(`Nilai: ${formatRp(r.value)}`);
    if (r.depositedBy) parts.push(`Setor: ${r.depositedBy}`);
    if (r.party) parts.push(`Pihak: ${r.party}`);
    if (r.pj) parts.push(`PJ: ${r.pj}`);
    if (r.note) parts.push(`Catatan: ${r.note}`);
    const ok = await copyText(parts.join(" | "));
    toast(ok ? `Riwayat ${r.itemName} disalin` : "Gagal menyalin ke clipboard", ok ? "success" : "error");
  }

  const filtering = Boolean(search || type || from || to);

  return (
    <div>
      <PageHeader
        title="Riwayat stok"
        description={loading ? "Memuat…" : `${meta.total} catatan masuk, keluar & pindah kategori`}
      />

      <div className="mb-3 grid gap-2 md:grid-cols-[minmax(0,1fr)_170px_150px_150px]">
        <SearchInput
          placeholder="Cari barang, kategori, nama setor, pihak, PJ…"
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
            <table className={`${tableClass} min-w-[1060px]`}>
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>Tanggal</th>
                  <th className={thClass}>Jenis</th>
                  <th className={thClass}>Barang</th>
                  <th className={`${thClass} text-right`}>Jumlah</th>
                  <th className={`${thClass} text-right`}>Nilai</th>
                  <th className={thClass}>Nama setor</th>
                  <th className={thClass}>Pihak</th>
                  <th className={thClass}>PJ</th>
                  <th className={thClass}>Catatan</th>
                  <th className={`${thClass} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const isTx = (r.type === "masuk" || r.type === "keluar") && r.rawId !== undefined;
                  const isSerial = r.trackMode === "SERIAL";
                  const href = isSerial
                    ? `/berangkas/senjata/${r.itemId}`
                    : `/berangkas/item/${r.itemId}`;
                  return (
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
                      <td className={`${tdClass} font-medium`}>
                        <Link href={href} className="text-ink hover:underline">
                          {r.itemName}
                        </Link>
                      </td>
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
                            {r.quality !== null && r.quality !== undefined && (
                              <span
                                className={`block text-[10.5px] font-normal ${
                                  r.quality <= 25
                                    ? "text-bad"
                                    : r.quality <= 50
                                      ? "text-warn"
                                      : "text-ink-3"
                                }`}
                              >
                                durab {r.quality}%
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                        {r.value === null ? "—" : formatRp(r.value)}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                        {r.depositedBy ?? <span className="text-ink-3">—</span>}
                      </td>
                      <td className={`${tdClass} text-ink-2`}>{r.party ?? "—"}</td>
                      <td className={`${tdClass} text-ink-2`}>{r.pj ?? "—"}</td>
                      <td className={`${tdClass} max-w-[200px] truncate text-ink-2`} title={r.note ?? ""}>
                        {r.note ?? "—"}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-right`}>
                        <div className="flex justify-end gap-0.5">
                          <IconButton label="Salin catatan" onClick={() => copyHistoryRow(r)}>
                            <IconCopy size={14} />
                          </IconButton>
                          {isTx && (
                            <>
                              {!isSerial && (
                                <IconButton
                                  label="Duplikat transaksi"
                                  onClick={() => setEditing({ row: r, duplicate: true })}
                                >
                                  <IconDuplicate size={14} />
                                </IconButton>
                              )}
                              <IconButton label="Edit transaksi" onClick={() => setEditing({ row: r })}>
                                <IconPencil size={14} />
                              </IconButton>
                              {!isSerial && (
                                <IconButton
                                  label="Hapus transaksi"
                                  tone="danger"
                                  onClick={() => setDeleting(r)}
                                >
                                  <IconTrash size={14} />
                                </IconButton>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {editing &&
        (editing.row.type === "masuk" || editing.row.type === "keluar") &&
        editing.row.rawId !== undefined && (
          <ItemTransaksiModal
            title={`${editing.duplicate ? "Duplikat" : "Edit"} barang ${editing.row.type} — ${editing.row.itemName}`}
            itemId={editing.row.itemId}
            unit={editing.row.unit}
            mode={editing.row.type}
            isDuplicate={editing.duplicate}
            lockQty={editing.row.trackMode === "SERIAL"}
            showDurab={
              editing.row.trackMode !== "SERIAL" &&
              supportsDurab({
                categoryHasDurab: editing.row.categoryHasDurab,
                name: editing.row.itemName,
                category: editing.row.category,
                categoryLabel: editing.row.categoryLabel,
              })
            }
            initial={{
              id: editing.row.rawId,
              qty: editing.row.qty ?? 1,
              quality: editing.row.quality ?? null,
              unitPrice: editing.row.unitPrice ?? null,
              fund: editing.row.fund ?? null,
              kind: editing.row.kind ?? null,
              craftingCategoryId: editing.row.craftingCategoryId ?? null,
              craftingTitle: editing.row.craftingRunTitle ?? null,
              depositedBy: editing.row.depositedBy ?? null,
              party: editing.row.party,
              pj: editing.row.pj,
              date: editing.row.at,
              note: editing.row.note,
            }}
            onClose={() => setEditing(null)}
            onSaved={async (msg) => {
              setEditing(null);
              toast(msg);
              await load();
            }}
          />
        )}

      {deleting && (
        <Modal
          title={`Hapus barang ${deleting.type}?`}
          onClose={() => setDeleting(null)}
        >
          <p className="text-[13px] text-ink-2">
            Catatan <b className="text-ink">{deleting.itemName}</b> tanggal{" "}
            <b className="text-ink">{formatTanggal(deleting.at)}</b> sejumlah{" "}
            <b className="text-ink">
              {formatNum(deleting.qty ?? 0)} {deleting.unit}
            </b>{" "}
            akan dihapus permanen. Stok dan catatan Keuangan terkait otomatis disesuaikan.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Batal
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deletingBusy}>
              {deletingBusy ? "Menghapus…" : "Hapus"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
