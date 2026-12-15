"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { supportsDurab, type StockCategory, type StockRow, type StockStats } from "@/lib/types";
import {
  Button,
  EmptyState,
  IconButton,
  Panel,
  RowsSkeleton,
  SearchInput,
  Stat,
  StatStrip,
  StockStatusBadge,
  selectClass,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { IconBox, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { ItemFormModal, type EditableItem } from "@/components/item-form";
import { ItemDeleteModal } from "@/components/item-delete-modal";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { printStokNotaPdf } from "@/lib/berangkas-pdf";
export default function StokPage() {
  const [rows, setRows] = useState<StockRow[]>([]);
  const [stats, setStats] = useState<StockStats | null>(null);
  const [categories, setCategories] = useState<StockCategory[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formModal, setFormModal] = useState<{ item?: EditableItem } | null>(null);
  const [deletingItem, setDeletingItem] = useState<StockRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);
    try {
      const res = await api<{ data: StockRow[]; stats: StockStats; categories: StockCategory[] }>(
        `/api/stok?${qs}`,
      );
      setRows(res.data);
      setStats(res.stats);
      setCategories(res.categories);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat stok");
    } finally {
      setLoading(false);
    }
  }, [search, category]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    const onChanged = () => {
      load();
    };
    window.addEventListener("berangkas:changed", onChanged);
    return () => window.removeEventListener("berangkas:changed", onChanged);
  }, [load]);

  useEffect(() => {
    const onPrintPdf = () => {
      printStokNotaPdf({ rows, categories, categoryFilter: category });
    };
    window.addEventListener("berangkas:print-pdf", onPrintPdf);
    return () => window.removeEventListener("berangkas:print-pdf", onPrintPdf);
  }, [rows, categories, category]);

  const weaponRows = rows.filter((r) => r.trackMode === "SERIAL");
  const otherRows = rows.filter((r) => r.trackMode !== "SERIAL");
  const showWeapons = weaponRows.length > 0;
  const groups = categories
    .map((cat) => ({
      code: cat.code,
      label: cat.label,
      rows: otherRows.filter((r) => r.category === cat.code),
    }))
    .filter((g) => g.rows.length > 0)
    // Kategori yang punya barang terbaru tampil paling atas; barisnya sudah
    // terurut terbaru-dulu dari API.
    .sort(
      (a, b) =>
        new Date(b.rows[0].createdAt).getTime() - new Date(a.rows[0].createdAt).getTime(),
    );

  const filtering = Boolean(search || category);
  const totalUnits = weaponRows.reduce((n, r) => n + (r.units?.total ?? 0), 0);

  return (
    <div>
      <StatStrip cols="grid-cols-2 lg:grid-cols-4">
        <Stat label="Nilai stok" value={formatRp(stats?.value ?? 0)} />
        <Stat label="Jenis barang" value={stats?.items ?? "—"} />
        <Stat label="Unit senjata" value={formatNum(totalUnits)} />
        <Stat label="Stok habis" value={stats?.empty ?? "—"} tone={stats?.empty ? "text-bad" : "text-ink"} />
      </StatStrip>

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px] print-hide">
        <SearchInput
          placeholder="Cari barang…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Cari barang"
        />
        <select
          className={selectClass}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter kategori"
        >
          <option value="">Semua kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button type="button" className="underline" onClick={() => load()}>
            coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <Panel>
          <RowsSkeleton rows={7} cols={5} />
        </Panel>
      ) : rows.length === 0 ? (
        <EmptyState
          title={filtering ? "Tidak ada yang cocok" : "Katalog masih kosong"}
          icon={<IconBox size={18} />}
          action={
            filtering ? (
              <Button
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  setCategory("");
                }}
              >
                Hapus filter
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setFormModal({})}>
                <IconPlus /> Tambah barang
              </Button>
            )
          }
        >
          {filtering
            ? "Tidak ada barang yang cocok dengan pencarian atau kategori ini."
            : "Belum ada barang di katalog. Tambahkan barang dulu lewat tombol Barang."}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {showWeapons && (
            <Panel>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-surface-2/70 px-3 py-2">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                  Senjata
                </h2>
                <span className="text-[11px] text-ink-3">
                  {weaponRows.length} jenis · stok dihitung per nomor seri
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className={`${tableClass} min-w-[900px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={thClass}>Barang</th>
                      <th className={`${thClass} text-right`}>Awal</th>
                      <th className={`${thClass} text-right`}>Terjual</th>
                      <th className={`${thClass} text-right`}>Dialokasikan</th>
                      <th className={`${thClass} text-right`}>Dipinjam</th>
                      <th className={`${thClass} text-right`}>Jaminan</th>
                      <th className={`${thClass} text-right`}>Hilang</th>
                      <th className={`${thClass} text-right`}>Dilooting</th>
                      <th className={`${thClass} text-right`}>Stok akhir</th>
                      <th className={`${thClass} w-20 text-right print-hide`}>
                        <span className="sr-only">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {weaponRows.map((w) => (
                      <tr key={w.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                        <td className={tdClass}>
                          <Link
                            href={`/berangkas/senjata/${w.id}`}
                            className="font-medium text-ink hover:underline"
                          >
                            {w.name}
                          </Link>
                          <div className="text-[10.5px] text-ink-3">
                            {(w.units?.total ?? 0) > 0
                              ? `${formatNum(w.units?.total)} unit · ${formatNum(w.units?.withSn)} SN tercatat`
                              : "belum ada SN"}
                          </div>
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                          {formatNum(w.ledger?.awal ?? 0)}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right`}>
                          {formatNum(w.ledger?.keluar ?? 0)}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-warn`}>
                          {formatNum(w.units?.dialokasikan ?? 0)}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-warn`}>
                          {formatNum(w.units?.dipinjam ?? 0)}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                          {formatNum(w.units?.jaminan ?? 0)}
                        </td>
                        <td
                          className={`${tdClass} tnum whitespace-nowrap text-right ${
                            w.units?.hilang ? "text-bad" : "text-ink-2"
                          }`}
                        >
                          {formatNum(w.units?.hilang ?? 0)}
                        </td>
                        <td
                          className={`${tdClass} tnum whitespace-nowrap text-right ${
                            w.units?.dilooting ? "text-bad" : "text-ink-2"
                          }`}
                        >
                          {formatNum(w.units?.dilooting ?? 0)}
                        </td>
                        <td className={`${tdClass} tnum whitespace-nowrap text-right font-semibold`}>
                          {formatNum(w.ledger?.akhir ?? 0)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right print-hide`}>
                          <div className="flex justify-end gap-0.5">
                            <IconButton label={`Edit ${w.name}`} onClick={() => setFormModal({ item: w })}>
                              <IconPencil size={14} />
                            </IconButton>
                            <IconButton
                              label={`Hapus ${w.name}`}
                              tone="danger"
                              onClick={() => setDeletingItem(w)}
                            >
                              <IconTrash size={14} />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {groups.length > 0 && (
            <Panel>
              <div className="overflow-x-auto">
                <table className={`${tableClass} min-w-[720px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={thClass}>Barang</th>
                      <th className={`${thClass} text-right`}>Stok</th>
                      <th className={`${thClass} text-right`}>Nilai</th>
                      <th className={thClass}>Status</th>
                      <th className={`${thClass} w-20 text-right print-hide`}>
                        <span className="sr-only">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((group) => (
                      <CategoryRows
                        key={group.code}
                        label={group.label}
                        count={group.rows.length}
                        rows={group.rows}
                        onEdit={(row) => setFormModal({ item: row })}
                        onDelete={(row) => setDeletingItem(row)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}

      <p className="mt-3 text-[11.5px] text-ink-3">
        {filtering
          ? `${rows.length} barang cocok dengan filter.`
          : "Klik barang untuk buka halaman depo / WD-nya."}
      </p>

      {formModal && (
        <ItemFormModal
          item={formModal.item}
          categories={categories}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null);
            load();
          }}
        />
      )}

      {deletingItem && (
        <ItemDeleteModal
          item={deletingItem}
          onClose={() => setDeletingItem(null)}
          onDeleted={() => {
            setDeletingItem(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CategoryRows({
  label,
  count,
  rows,
  onEdit,
  onDelete,
}: {
  label: string;
  count: number;
  rows: StockRow[];
  onEdit: (row: StockRow) => void;
  onDelete: (row: StockRow) => void;
}) {
  return (
    <>
      <tr className="border-y border-line bg-surface-2/70">
        <td colSpan={5} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
          {label} <span className="font-normal text-ink-3">· {count} barang</span>
        </td>
      </tr>
      {rows.map((r) => (
        <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
          <td className={tdClass}>
            <Link
              href={`/berangkas/item/${r.id}`}
              className="text-left font-medium text-ink hover:underline"
            >
              {r.name}
            </Link>
            <div className="text-[10.5px] text-ink-3">
              {r.batchCount > 0 ? `${r.batchCount} batch` : "tanpa batch"}
              {supportsDurab(r) && r.latestQuality !== null && r.latestQuality !== undefined
                ? ` · durab ${r.latestQuality}%`
                : ""}
              {r.lastAt ? ` · terakhir ${formatTanggal(r.lastAt)}` : ""}
              {!r.active ? " · nonaktif" : ""}
            </div>
          </td>
          <td className={`${tdClass} tnum whitespace-nowrap text-right`}>
            <span className={r.stock <= 0 ? "font-semibold text-bad" : "font-semibold"}>
              {formatNum(r.stock)}
            </span>{" "}
            <span className="text-[11px] text-ink-3">{r.unit}</span>
          </td>
          <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
            {r.value > 0 ? formatRp(r.value) : "—"}
          </td>
          <td className={tdClass}>
            <StockStatusBadge stock={r.stock} />
          </td>
          <td className={`${tdClass} whitespace-nowrap text-right print-hide`}>
            <div className="flex justify-end gap-0.5">
              <IconButton label={`Edit ${r.name}`} onClick={() => onEdit(r)}>
                <IconPencil size={14} />
              </IconButton>
              <IconButton label={`Hapus ${r.name}`} tone="danger" onClick={() => onDelete(r)}>
                <IconTrash size={14} />
              </IconButton>
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}
