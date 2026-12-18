"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import {
  VAULT_STATUS_OPTIONS,
  type ItemCategory,
  type TrackMode,
  type VaultItem,
  type VaultStats,
} from "@/lib/types";
import { VaultFormModal } from "@/components/vault-form";
import { ItemFormModal } from "@/components/item-form";
import { ItemDeleteModal } from "@/components/item-delete-modal";
import { Modal } from "@/components/modal";
import {
  Button,
  EmptyState,
  SearchInput,
  selectClass,
} from "@/components/ui";
import { IconCopy, IconMinus, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { useToast } from "@/components/toast";
import { RingkasanStrip } from "@/components/ringkasan";
import { SnUnitTable } from "@/components/sn-unit-table";
import { SnMasukModal } from "@/components/sn-masuk-modal";
import { SnKeluarModal } from "@/components/sn-keluar-modal";
import { VaultBulkStatusModal } from "@/components/vault-bulk-status-modal";
import { Pagination } from "@/components/pagination";
import { copyText, formatVaultSerialsCopy, formatVaultUnitsCopy } from "@/lib/berangkas-copy";

type Meta = { page: number; pageSize: number; total: number; totalPages: number };
type WeaponInfo = {
  item: {
    id: number;
    name: string;
    category: ItemCategory;
    categoryId: number;
    categoryLabel: string;
    trackMode: TrackMode;
    unit: string;
    minStock: number;
    note: string | null;
    active: boolean;
  };
  stats: VaultStats;
  ledger: { awal: number; masuk: number; keluar: number; akhir: number };
};

export default function Page() {
  return (
    <Suspense fallback={<p className="text-[13px] text-ink-3">Memuat…</p>}>
      <SenjataDetailPage />
    </Suspense>
  );
}

function SenjataDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const itemId = Number(params.id);
  const toast = useToast();

  const [info, setInfo] = useState<WeaponInfo | null>(null);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const [deleting, setDeleting] = useState<VaultItem | null>(null);
  const [form, setForm] = useState<{ item?: VaultItem; duplicate?: boolean } | null>(null);
  const [snModal, setSnModal] = useState<"masuk" | "keluar" | null>(null);
  const [editingCatalog, setEditingCatalog] = useState(false);
  const [deletingCatalog, setDeletingCatalog] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkStatusOpen, setBulkStatusOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadInfo = useCallback(async () => {
    try {
      const res = await api<{ data: WeaponInfo }>(`/api/berangkas/weapon/${itemId}`);
      setInfo(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat senjata");
    }
  }, [itemId]);

  const loadList = useCallback(async () => {
    const qs = new URLSearchParams({ itemId: String(itemId), page: String(page) });
    if (search) qs.set("search", search);
    if (status) qs.set("status", status);
    try {
      const res = await api<{ data: VaultItem[]; meta: Meta }>(`/api/berangkas?${qs}`);
      setItems(res.data);
      setMeta(res.meta);
      setSelectedIds(new Set());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat unit");
    } finally {
      setLoading(false);
    }
  }, [itemId, page, search, status]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadInfo();
  }, [loadInfo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadList();
  }, [loadList]);

  async function refresh() {
    await Promise.all([loadInfo(), loadList()]);
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/berangkas/${deleting.id}`, { method: "DELETE" });
      toast(`${deleting.serialNumber ?? deleting.name} dihapus`);
      setDeleting(null);
      await refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
    }
  }

  const stats = info?.stats;
  const filtering = Boolean(search || status);
  const selectedItems = items.filter((it) => selectedIds.has(it.id));

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (items.length > 0 && selectedItems.length === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((it) => it.id)));
    }
  }

  async function handleCopyUnits(list: VaultItem[], serialsOnly = false) {
    if (list.length === 0) return;
    const text = serialsOnly ? formatVaultSerialsCopy(list) : formatVaultUnitsCopy(list, true);
    if (!text) {
      toast("Tidak ada SN untuk disalin", "error");
      return;
    }
    const ok = await copyText(text);
    if (ok) {
      toast(
        serialsOnly
          ? `${list.length} SN disalin`
          : list.length === 1
            ? `Data ${list[0].serialNumber ?? list[0].name} disalin`
            : `${list.length} data unit disalin`,
      );
    } else {
      toast("Gagal menyalin ke clipboard", "error");
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <Link href="/berangkas" className="inline-flex items-center gap-1 text-[12.5px] text-ink-3 hover:text-ink">
          ← Kembali ke Stok
        </Link>
        {info && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setEditingCatalog(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink"
            >
              <IconPencil size={14} /> Edit barang
            </button>
            <button
              type="button"
              onClick={() => setDeletingCatalog(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[12.5px] font-medium text-bad transition-colors hover:text-bad/80"
            >
              <IconTrash size={14} /> Hapus barang
            </button>
          </div>
        )}
      </div>

      {error && !info ? (
        <p className="text-[13px] text-bad">{error}</p>
      ) : loading || !info ? (
        <p className="text-[13px] text-ink-3">Memuat…</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.01em]">
                {info.item.name}
              </h1>
              <p className="mt-0.5 text-[12.5px] text-ink-3">
                {`${meta.total} unit${filtering ? " (terfilter)" : ""} · status per nomor seri`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setSnModal("masuk")}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[13px] font-semibold text-ink transition-colors hover:text-ink/75"
              >
                <IconPlus size={15} /> Barang masuk
              </button>
              <button
                type="button"
                onClick={() => setSnModal("keluar")}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink"
              >
                <IconMinus size={15} /> Barang keluar
              </button>
            </div>
          </div>

          <RingkasanStrip
            items={[
              {
                label: "Masuk",
                value: info.ledger.awal + info.ledger.masuk,
                unit: info.item.unit,
                sub:
                  info.ledger.awal > 0
                    ? info.ledger.masuk > 0
                      ? `awal ${info.ledger.awal} · baru ${info.ledger.masuk}`
                      : "saldo awal"
                    : undefined,
              },
              {
                label: "Keluar",
                value: info.ledger.keluar,
                unit: info.item.unit,
              },
              {
                label: "Stok akhir",
                value: info.ledger.akhir,
                unit: info.item.unit,
                strong: true,
              },
            ]}
          />

          <div className="-mt-2 mb-3 flex flex-wrap items-center gap-1.5 text-[11.5px]">
            {(
              [
                { key: "DIALOKASIKAN", label: "Dialokasikan", value: stats?.dialokasikan ?? 0, tone: "text-warn" },
                { key: "DIPINJAM", label: "Dipinjam", value: stats?.dipinjam ?? 0, tone: "text-warn" },
                { key: "JAMINAN", label: "Jaminan", value: stats?.jaminan ?? 0, tone: "text-ink-2" },
                { key: "HILANG", label: "Hilang", value: stats?.hilang ?? 0, tone: "text-bad" },
                { key: "DILOOTING", label: "Dilooting", value: stats?.dilooting ?? 0, tone: "text-bad" },
              ] as const
            ).map((s) => {
              const active = status === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setStatus(active ? "" : s.key);
                    setPage(1);
                  }}
                  title={
                    s.key === "DIALOKASIKAN"
                      ? "Dialokasikan belum keluar gudang; stok berkurang saat ditandai Jual"
                      : `Filter status ${s.label}`
                  }
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 transition-colors ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-surface text-ink-3 hover:border-line-2 hover:text-ink"
                  }`}
                >
                  <span>{s.label}</span>
                  <span className={`tnum font-semibold ${active ? "text-white" : s.value > 0 ? s.tone : "text-ink-3"}`}>
                    {s.value}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
            <SearchInput
              placeholder="Cari SN, nama setor, pembeli/pemegang, PJ, atau catatan…"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              aria-label="Cari unit"
            />
            <select
              className={selectClass}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter status"
            >
              <option value="">Semua status</option>
              {VAULT_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
              {error}
              <button type="button" className="underline" onClick={() => refresh()}>
                coba lagi
              </button>
            </div>
          )}

          {selectedItems.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-field border border-ink/20 bg-surface-2 px-3 py-2 text-[12.5px]">
              <span className="font-medium text-ink">
                {selectedItems.length} unit dipilih
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="primary" onClick={() => setBulkStatusOpen(true)}>
                  Ubah status
                </Button>
                <Button size="sm" onClick={() => handleCopyUnits(selectedItems, false)}>
                  <IconCopy size={13} /> Salin data ({selectedItems.length})
                </Button>
                <Button size="sm" onClick={() => handleCopyUnits(selectedItems, true)}>
                  Salin SN
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                  Batal
                </Button>
              </div>
            </div>
          )}

          {!error && items.length === 0 ? (
            <EmptyState
              title={filtering ? "SN tidak ditemukan" : "Belum ada SN"}
              action={
                filtering ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSearchInput("");
                      setStatus("");
                      setPage(1);
                    }}
                  >
                    Hapus filter
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" onClick={() => setSnModal("masuk")}>
                    <IconPlus /> Barang masuk
                  </Button>
                )
              }
            >
              {filtering
                ? "Tidak ada unit yang cocok. Coba potongan SN lain atau ubah filter status."
                : "Setiap unit senjata wajib punya SN. Catat unit baru lewat tombol Barang masuk."}
            </EmptyState>
          ) : (
            <SnUnitTable
              items={items}
              search={search}
              selectedIds={selectedIds}
              onToggle={toggleSelect}
              onToggleAll={toggleSelectAll}
              onCopy={(item) => handleCopyUnits([item], false)}
              onDuplicate={(item) => setForm({ item, duplicate: true })}
              onEdit={(item) => setForm({ item })}
              onDelete={(item) => setDeleting(item)}
            />
          )}

          <Pagination
            page={page}
            totalPages={meta.totalPages}
            total={meta.total}
            unit="unit"
            onPageChange={setPage}
          />
        </>
      )}

      {form && (
        <VaultFormModal
          item={form.item}
          isDuplicate={form.duplicate}
          suggestions={[]}
          defaultName={info?.item.name}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            refresh();
          }}
        />
      )}

      {bulkStatusOpen && selectedItems.length > 0 && (
        <VaultBulkStatusModal
          items={selectedItems}
          onClose={() => setBulkStatusOpen(false)}
          onSaved={async (msg) => {
            setBulkStatusOpen(false);
            setSelectedIds(new Set());
            toast(msg);
            await refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Hapus unit?" onClose={() => setDeleting(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deleting.serialNumber ?? deleting.name}</b> akan dihapus permanen.
            Stok dan catatan Keuangan terkait otomatis disesuaikan.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDelete}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}

      {snModal === "masuk" && info && (
        <SnMasukModal
          itemId={info.item.id}
          name={info.item.name}
          unit={info.item.unit}
          onClose={() => setSnModal(null)}
          onSaved={async (msg) => {
            setSnModal(null);
            toast(msg);
            await refresh();
          }}
        />
      )}

      {snModal === "keluar" && info && (
        <SnKeluarModal
          itemId={info.item.id}
          name={info.item.name}
          unit={info.item.unit}
          onClose={() => setSnModal(null)}
          onSaved={async (msg) => {
            setSnModal(null);
            toast(msg);
            await refresh();
          }}
        />
      )}

      {editingCatalog && info && (
        <ItemFormModal
          item={info.item}
          onClose={() => setEditingCatalog(false)}
          onSaved={async () => {
            setEditingCatalog(false);
            await refresh();
          }}
        />
      )}

      {deletingCatalog && info && (
        <ItemDeleteModal
          item={info.item}
          onClose={() => setDeletingCatalog(false)}
          onDeleted={() => {
            setDeletingCatalog(false);
            router.push("/berangkas");
          }}
        />
      )}
    </div>
  );
}
