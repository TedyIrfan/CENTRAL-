"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import {
  VAULT_STATUS_OPTIONS,
  supportsDurab,
  type StockCategory,
  type StockRow,
  type StockStats,
  type VaultItem,
} from "@/lib/types";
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
import { IconBox, IconCopy, IconDuplicate, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { ItemFormModal, type EditableItem } from "@/components/item-form";
import { ItemDeleteModal } from "@/components/item-delete-modal";
import { SnUnitTable } from "@/components/sn-unit-table";
import { VaultFormModal } from "@/components/vault-form";
import { VaultBulkStatusModal } from "@/components/vault-bulk-status-modal";
import { StokPrintModal } from "@/components/stok-print-modal";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { printStokNotaPdf } from "@/lib/berangkas-pdf";
import {
  copyText,
  formatStockRowsCopy,
  formatVaultSerialsCopy,
  formatVaultUnitsCopy,
} from "@/lib/berangkas-copy";

export default function StokPage() {
  const toast = useToast();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [stats, setStats] = useState<StockStats | null>(null);
  const [categories, setCategories] = useState<StockCategory[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [loadedFilter, setLoadedFilter] = useState({ search: "", category: "" });
  const requestId = useRef(0);
  const [formModal, setFormModal] = useState<{ item?: EditableItem; duplicate?: boolean } | null>(null);
  const [deletingItem, setDeletingItem] = useState<StockRow | null>(null);

  // Pencarian unit SN lintas semua senjata saat mengetik di kotak cari
  const [matchedUnits, setMatchedUnits] = useState<VaultItem[]>([]);
  const [matchedUnitsTotal, setMatchedUnitsTotal] = useState(0);
  const [unitStatusFilter, setUnitStatusFilter] = useState("");
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<number>>(new Set());
  const [unitFormModal, setUnitFormModal] = useState<{ item: VaultItem; duplicate?: boolean } | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<VaultItem | null>(null);
  const [bulkStatusOpen, setBulkStatusOpen] = useState(false);

  // Ceklis katalog barang untuk copas cepat beberapa data
  const [selectedRowIds, setSelectedRowIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);

    const canSearchUnits = Boolean(search) && (!category || category.toUpperCase() === "SENJATA");
    const unitQs = new URLSearchParams({ pageSize: "50" });
    if (search) unitQs.set("search", search);
    if (unitStatusFilter) unitQs.set("status", unitStatusFilter);

    try {
      const [stockRes, unitsRes] = await Promise.all([
        api<{ data: StockRow[]; stats: StockStats; categories: StockCategory[] }>(`/api/stok?${qs}`),
        canSearchUnits
          ? api<{ data: VaultItem[]; meta: { total: number } }>(`/api/berangkas?${unitQs}`)
          : Promise.resolve(null),
      ]);
      if (id !== requestId.current) return;
      setLoadedFilter({ search, category });
      setRows(stockRes.data);
      setStats(stockRes.stats);
      setCategories(stockRes.categories);
      if (unitsRes) {
        setMatchedUnits(unitsRes.data);
        setMatchedUnitsTotal(unitsRes.meta.total);
      } else {
        setMatchedUnits([]);
        setMatchedUnitsTotal(0);
      }
      setSelectedUnitIds(new Set());
      setSelectedRowIds((prev) => {
        const valid = new Set(stockRes.data.map((r) => r.id));
        const next = new Set([...prev].filter((id) => valid.has(id)));
        return next.size === prev.size ? prev : next;
      });
      setError(null);
    } catch (e) {
      if (id === requestId.current) setError(e instanceof Error ? e.message : "Gagal memuat stok");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [search, category, unitStatusFilter]);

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
    const onPrintPdf = () => setPrintOpen(true);
    window.addEventListener("berangkas:print-pdf", onPrintPdf);
    return () => window.removeEventListener("berangkas:print-pdf", onPrintPdf);
  }, []);

  async function confirmDeleteUnit() {
    if (!deletingUnit) return;
    try {
      await api(`/api/berangkas/${deletingUnit.id}`, { method: "DELETE" });
      toast(`${deletingUnit.serialNumber ?? deletingUnit.name} dihapus`);
      setDeletingUnit(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus unit", "error");
    }
  }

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

  const selectedUnits = matchedUnits.filter((u) => selectedUnitIds.has(u.id));
  const selectedStockRows = rows.filter((r) => selectedRowIds.has(r.id));

  function toggleUnit(id: number) {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllUnits() {
    if (matchedUnits.length > 0 && selectedUnits.length === matchedUnits.length) {
      setSelectedUnitIds(new Set());
    } else {
      setSelectedUnitIds(new Set(matchedUnits.map((u) => u.id)));
    }
  }

  function toggleRow(id: number) {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGroupRows(groupRows: StockRow[]) {
    const ids = groupRows.map((r) => r.id);
    const allIn = ids.length > 0 && ids.every((id) => selectedRowIds.has(id));
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (allIn) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      return next;
    });
  }

  async function handleCopyUnits(list: VaultItem[], serialsOnly = false) {
    if (list.length === 0) return;
    const text = serialsOnly ? formatVaultSerialsCopy(list) : formatVaultUnitsCopy(list, true);
    if (!text) {
      toast("Tidak ada SN untuk disalin", "error");
      return;
    }
    const ok = await copyText(text);
    toast(
      ok
        ? serialsOnly
          ? `${list.length} SN disalin`
          : list.length === 1
            ? `Data ${list[0].serialNumber ?? list[0].name} disalin`
            : `${list.length} data unit disalin`
        : "Gagal menyalin ke clipboard",
      ok ? "success" : "error",
    );
  }

  async function handleCopyStockRows(list: StockRow[]) {
    if (list.length === 0) return;
    const ok = await copyText(formatStockRowsCopy(list));
    toast(
      ok
        ? list.length === 1
          ? `Data ${list[0].name} disalin`
          : `${list.length} data barang disalin`
        : "Gagal menyalin ke clipboard",
      ok ? "success" : "error",
    );
  }

  const allWeaponsSelected =
    weaponRows.length > 0 && weaponRows.every((w) => selectedRowIds.has(w.id));
  const someWeaponsSelected =
    weaponRows.some((w) => selectedRowIds.has(w.id)) && !allWeaponsSelected;
  const weaponsMasterRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (weaponsMasterRef.current) weaponsMasterRef.current.indeterminate = someWeaponsSelected;
  }, [someWeaponsSelected]);

  const allOtherSelected =
    otherRows.length > 0 && otherRows.every((r) => selectedRowIds.has(r.id));
  const someOtherSelected =
    otherRows.some((r) => selectedRowIds.has(r.id)) && !allOtherSelected;
  const otherMasterRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (otherMasterRef.current) otherMasterRef.current.indeterminate = someOtherSelected;
  }, [someOtherSelected]);

  const showUnitResults =
    Boolean(search) &&
    (!category || category.toUpperCase() === "SENJATA") &&
    (matchedUnits.length > 0 || Boolean(unitStatusFilter));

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
          placeholder="Cari semua barang di brankas (nama, kategori, SN, nama setor, pembeli, catatan)…"
          value={searchInput}
          onChange={(e) => {
            setSearchInput(e.target.value);
            if (!e.target.value.trim()) setUnitStatusFilter("");
          }}
          aria-label="Cari semua barang di brankas"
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

      {showUnitResults && (
        <div className="mb-4 space-y-2 print-hide">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                Unit SN cocok di seluruh brankas
              </h2>
              <span className="text-[11.5px] text-ink-3">
                {matchedUnitsTotal > matchedUnits.length
                  ? `${matchedUnits.length} dari ${matchedUnitsTotal} unit`
                  : `${matchedUnitsTotal} unit`}
              </span>
            </div>
            <select
              className={`${selectClass} !w-auto min-w-[160px]`}
              value={unitStatusFilter}
              onChange={(e) => setUnitStatusFilter(e.target.value)}
              aria-label="Filter status unit hasil pencarian"
            >
              <option value="">Semua status unit</option>
              {VAULT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {selectedUnits.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-ink/20 bg-surface-2 px-3 py-2 text-[12.5px]">
              <span className="font-medium text-ink">{selectedUnits.length} unit dipilih</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="primary" onClick={() => setBulkStatusOpen(true)}>
                  Ubah status
                </Button>
                <Button size="sm" onClick={() => handleCopyUnits(selectedUnits, false)}>
                  <IconCopy size={13} /> Salin data ({selectedUnits.length})
                </Button>
                <Button size="sm" onClick={() => handleCopyUnits(selectedUnits, true)}>
                  Salin SN
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedUnitIds(new Set())}>
                  Batal
                </Button>
              </div>
            </div>
          )}

          {matchedUnits.length === 0 ? (
            <Panel className="px-3 py-3 text-[12.5px] text-ink-3">
              Tidak ada unit SN yang cocok dengan status ini.{" "}
              <button
                type="button"
                className="underline hover:text-ink"
                onClick={() => setUnitStatusFilter("")}
              >
                Tampilkan semua status
              </button>
            </Panel>
          ) : (
            <SnUnitTable
              items={matchedUnits}
              search={search}
              showWeaponName
              selectedIds={selectedUnitIds}
              onToggle={toggleUnit}
              onToggleAll={toggleAllUnits}
              onCopy={(unit) => handleCopyUnits([unit], false)}
              onDuplicate={(unit) => setUnitFormModal({ item: unit, duplicate: true })}
              onEdit={(unit) => setUnitFormModal({ item: unit })}
              onDelete={(unit) => setDeletingUnit(unit)}
            />
          )}
        </div>
      )}

      {selectedStockRows.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-field border border-ink/20 bg-surface-2 px-3 py-2 text-[12.5px] print-hide">
          <span className="font-medium text-ink">{selectedStockRows.length} barang dipilih</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="primary" onClick={() => handleCopyStockRows(selectedStockRows)}>
              <IconCopy size={13} /> Salin data ({selectedStockRows.length})
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedRowIds(new Set())}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <Panel>
          <RowsSkeleton rows={7} cols={5} />
        </Panel>
      ) : rows.length === 0 && matchedUnits.length === 0 ? (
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
                  setUnitStatusFilter("");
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
            ? "Tidak ada barang atau unit yang cocok dengan pencarian atau kategori ini."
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
                <table className={`${tableClass} min-w-[940px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={`${thClass} w-10 print-hide`}>
                        <input
                          ref={weaponsMasterRef}
                          type="checkbox"
                          className="h-3.5 w-3.5 cursor-pointer accent-ink"
                          checked={allWeaponsSelected}
                          onChange={() => toggleGroupRows(weaponRows)}
                          aria-label="Pilih semua senjata"
                        />
                      </th>
                      <th className={thClass}>Barang</th>
                      <th className={`${thClass} text-right`}>Awal</th>
                      <th className={`${thClass} text-right`}>Terjual</th>
                      <th className={`${thClass} text-right`}>Dialokasikan</th>
                      <th className={`${thClass} text-right`}>Dipinjam</th>
                      <th className={`${thClass} text-right`}>Jaminan</th>
                      <th className={`${thClass} text-right`}>Hilang</th>
                      <th className={`${thClass} text-right`}>Dilooting</th>
                      <th className={`${thClass} text-right`}>Stok akhir</th>
                      <th className={`${thClass} w-28 text-right print-hide`}>
                        <span className="sr-only">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {weaponRows.map((w) => {
                      const checked = selectedRowIds.has(w.id);
                      return (
                        <tr
                          key={w.id}
                          className={`border-b border-line/60 last:border-0 transition-colors ${
                            checked ? "bg-surface-2/80" : "hover:bg-surface-2/50"
                          }`}
                        >
                          <td className={`${tdClass} w-10 print-hide`}>
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 cursor-pointer accent-ink"
                              checked={checked}
                              onChange={() => toggleRow(w.id)}
                              aria-label={`Pilih ${w.name}`}
                            />
                          </td>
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
                              {w.latestDepositor ? ` · setor ${w.latestDepositor}` : ""}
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
                              <IconButton
                                label={`Salin ${w.name}`}
                                onClick={() => handleCopyStockRows([w])}
                              >
                                <IconCopy size={14} />
                              </IconButton>
                              <IconButton
                                label={`Duplikat ${w.name}`}
                                onClick={() => setFormModal({ item: w, duplicate: true })}
                              >
                                <IconDuplicate size={14} />
                              </IconButton>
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {groups.length > 0 && (
            <Panel>
              <div className="overflow-x-auto">
                <table className={`${tableClass} min-w-[760px]`}>
                  <thead>
                    <tr className={theadRowClass}>
                      <th className={`${thClass} w-10 print-hide`}>
                        <input
                          ref={otherMasterRef}
                          type="checkbox"
                          className="h-3.5 w-3.5 cursor-pointer accent-ink"
                          checked={allOtherSelected}
                          onChange={() => toggleGroupRows(otherRows)}
                          aria-label="Pilih semua barang lainnya"
                        />
                      </th>
                      <th className={thClass}>Barang</th>
                      <th className={`${thClass} text-right`}>Stok</th>
                      <th className={`${thClass} text-right`}>Nilai</th>
                      <th className={thClass}>Status</th>
                      <th className={`${thClass} w-28 text-right print-hide`}>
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
                        selectedIds={selectedRowIds}
                        onToggle={toggleRow}
                        onCopy={(row) => handleCopyStockRows([row])}
                        onDuplicate={(row) => setFormModal({ item: row, duplicate: true })}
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
          ? `${rows.length} barang${matchedUnitsTotal > 0 ? ` · ${matchedUnitsTotal} unit SN` : ""} cocok dengan filter.`
          : "Klik barang untuk buka halaman depo / WD-nya. Ceklis beberapa baris untuk salin data sekaligus."}
      </p>

      {printOpen && (
        <StokPrintModal
          count={rows.length}
          pending={loading || loadedFilter.category !== category || loadedFilter.search !== searchInput}
          error={error}
          onClose={() => setPrintOpen(false)}
          onPrint={(names) => {
            printStokNotaPdf({ rows, categories, categoryFilter: category, search, ...names });
            setPrintOpen(false);
          }}
        />
      )}

      {formModal && (
        <ItemFormModal
          item={formModal.item}
          isDuplicate={formModal.duplicate}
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

      {unitFormModal && (
        <VaultFormModal
          item={unitFormModal.item}
          isDuplicate={unitFormModal.duplicate}
          suggestions={[]}
          defaultName={unitFormModal.item.name}
          onClose={() => setUnitFormModal(null)}
          onSaved={() => {
            setUnitFormModal(null);
            load();
          }}
        />
      )}

      {bulkStatusOpen && selectedUnits.length > 0 && (
        <VaultBulkStatusModal
          items={selectedUnits}
          onClose={() => setBulkStatusOpen(false)}
          onSaved={async (msg) => {
            setBulkStatusOpen(false);
            setSelectedUnitIds(new Set());
            toast(msg);
            await load();
          }}
        />
      )}

      {deletingUnit && (
        <Modal title="Hapus unit?" onClose={() => setDeletingUnit(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deletingUnit.serialNumber ?? deletingUnit.name}</b> akan dihapus permanen.
            Stok dan catatan Keuangan terkait otomatis disesuaikan.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeletingUnit(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDeleteUnit}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CategoryRows({
  label,
  count,
  rows,
  selectedIds,
  onToggle,
  onCopy,
  onDuplicate,
  onEdit,
  onDelete,
}: {
  label: string;
  count: number;
  rows: StockRow[];
  selectedIds: Set<number>;
  onToggle: (id: number) => void;
  onCopy: (row: StockRow) => void;
  onDuplicate: (row: StockRow) => void;
  onEdit: (row: StockRow) => void;
  onDelete: (row: StockRow) => void;
}) {
  return (
    <>
      <tr className="border-y border-line bg-surface-2/70">
        <td colSpan={6} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
          {label} <span className="font-normal text-ink-3">· {count} barang</span>
        </td>
      </tr>
      {rows.map((r) => {
        const checked = selectedIds.has(r.id);
        return (
          <tr
            key={r.id}
            className={`border-b border-line/60 last:border-0 transition-colors ${
              checked ? "bg-surface-2/80" : "hover:bg-surface-2/50"
            }`}
          >
            <td className={`${tdClass} w-10 print-hide`}>
              <input
                type="checkbox"
                className="h-3.5 w-3.5 cursor-pointer accent-ink"
                checked={checked}
                onChange={() => onToggle(r.id)}
                aria-label={`Pilih ${r.name}`}
              />
            </td>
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
                {r.latestDepositor ? ` · setor ${r.latestDepositor}` : ""}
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
                <IconButton label={`Salin ${r.name}`} onClick={() => onCopy(r)}>
                  <IconCopy size={14} />
                </IconButton>
                <IconButton label={`Duplikat ${r.name}`} onClick={() => onDuplicate(r)}>
                  <IconDuplicate size={14} />
                </IconButton>
                <IconButton label={`Edit ${r.name}`} onClick={() => onEdit(r)}>
                  <IconPencil size={14} />
                </IconButton>
                <IconButton label={`Hapus ${r.name}`} tone="danger" onClick={() => onDelete(r)}>
                  <IconTrash size={14} />
                </IconButton>
              </div>
            </td>
          </tr>
        );
      })}
    </>
  );
}
