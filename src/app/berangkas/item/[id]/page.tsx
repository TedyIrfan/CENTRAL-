"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { categoryLabel, supportsDurab, type ItemCategory, type TrackMode } from "@/lib/types";
import { IconCopy, IconMinus, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { RingkasanStrip } from "@/components/ringkasan";
import { useToast } from "@/components/toast";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { buildRiwayat, type Batch, type ItemTxRow, type Out } from "@/lib/stok-riwayat";
import { ItemRiwayatTable } from "@/components/item-riwayat-table";
import { ItemTransaksiModal } from "@/components/item-transaksi-modal";
import { ItemFormModal } from "@/components/item-form";
import { ItemDeleteModal } from "@/components/item-delete-modal";
import { Modal } from "@/components/modal";
import { Button, SearchInput } from "@/components/ui";
import { copyText, formatItemTxRowsCopy } from "@/lib/berangkas-copy";

type Detail = {
  item: {
    id: number;
    name: string;
    category: ItemCategory;
    categoryId: number;
    categoryLabel: string;
    categoryHasDurab?: boolean;
    unit: string;
    trackMode: TrackMode;
    minStock: number;
    note: string | null;
    active: boolean;
  };
  stock: number;
  value: number;
  batches: Batch[];
  outs: Out[];
};

export default function Page() {
  return (
    <Suspense fallback={<p className="text-[13px] text-ink-3">Memuat…</p>}>
      <ItemDetailPage />
    </Suspense>
  );
}

function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const itemId = Number(params.id);
  const toast = useToast();

  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<"masuk" | "keluar" | null>(null);
  const [editing, setEditing] = useState(false);
  const [deletingItem, setDeletingItem] = useState(false);
  const [editingTx, setEditingTx] = useState<{ row: ItemTxRow; duplicate?: boolean } | null>(null);
  const [deletingTx, setDeletingTx] = useState<ItemTxRow | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [txSearch, setTxSearch] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const res = await api<{ data: Detail }>(`/api/stok/item/${itemId}`);
      setDetail(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat barang");
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function confirmDeleteTx() {
    if (!deletingTx || !detail) return;
    setDeletingBusy(true);
    try {
      const url =
        deletingTx.mode === "masuk"
          ? `/api/stok/masuk/${deletingTx.id}`
          : `/api/stok/keluar/${deletingTx.id}`;
      await api(url, { method: "DELETE" });
      toast(
        `Catatan barang ${deletingTx.mode} (${formatNum(deletingTx.qty)} ${detail.item.unit}) dihapus`,
      );
      setDeletingTx(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus transaksi", "error");
    } finally {
      setDeletingBusy(false);
    }
  }

  const batches = detail?.batches ?? [];
  const outs = detail?.outs ?? [];
  const awal = batches.filter((b) => b.origin === "OPNAME").reduce((n, b) => n + b.qtyIn, 0);
  const masuk = batches.filter((b) => b.origin !== "OPNAME").reduce((n, b) => n + b.qtyIn, 0);
  const keluar = outs.reduce((n, o) => n + o.qty, 0);

  const riwayat = buildRiwayat(batches, outs);
  const q = txSearch.trim().toLowerCase();
  const filteredRiwayat = q
    ? riwayat.filter((r) =>
        [formatTanggal(r.date), r.label, r.mode, r.depositedBy, r.pj, r.buyer, r.note]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    : riwayat;
  const selectedRows = filteredRiwayat.filter((r) => selectedKeys.has(r.key));
  const hasDurab = detail ? supportsDurab(detail.item) : false;

  function toggleTx(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllTx() {
    if (filteredRiwayat.length > 0 && selectedRows.length === filteredRiwayat.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(filteredRiwayat.map((r) => r.key)));
    }
  }

  async function handleCopyTx(list: ItemTxRow[]) {
    if (!detail || list.length === 0) return;
    const text = formatItemTxRowsCopy(list, detail.item.name, detail.item.unit);
    const ok = await copyText(text);
    if (ok) {
      toast(list.length === 1 ? "Data transaksi disalin" : `${list.length} data transaksi disalin`);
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
        {detail && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink"
            >
              <IconPencil size={14} /> Edit barang
            </button>
            <button
              type="button"
              onClick={() => setDeletingItem(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[12.5px] font-medium text-bad transition-colors hover:text-bad/80"
            >
              <IconTrash size={14} /> Hapus barang
            </button>
          </div>
        )}
      </div>

      {error ? (
        <p className="text-[13px] text-bad">{error}</p>
      ) : loading || !detail ? (
        <p className="text-[13px] text-ink-3">Memuat…</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.01em]">
                {detail.item.name}
              </h1>
              <p className="mt-0.5 text-[12.5px] text-ink-3">
                {detail.item.categoryLabel || categoryLabel(detail.item.category)} · {formatNum(detail.stock)}{" "}
                {detail.item.unit} · {formatRp(detail.value)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setModal("masuk")}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[13px] font-semibold text-ink transition-colors hover:text-ink/75"
              >
                <IconPlus size={15} /> Barang masuk
              </button>
              <button
                type="button"
                onClick={() => setModal("keluar")}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink"
              >
                <IconMinus size={15} /> Barang keluar
              </button>
            </div>
          </div>

          <RingkasanStrip
            items={[
              { label: "Masuk awal", value: awal, unit: detail.item.unit },
              { label: "Masuk", value: masuk, unit: detail.item.unit },
              { label: "Keluar", value: keluar, unit: detail.item.unit },
              { label: "Stok akhir", value: detail.stock, unit: detail.item.unit, strong: true },
            ]}
          />

          {riwayat.length > 0 && (
            <div className="mb-3">
              <SearchInput
                placeholder="Cari transaksi (nama setor, PJ, pembeli, catatan, tanggal)…"
                value={txSearch}
                onChange={(e) => {
                  setTxSearch(e.target.value);
                  setSelectedKeys(new Set());
                }}
                aria-label="Cari riwayat transaksi barang"
              />
            </div>
          )}

          {selectedRows.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-field border border-ink/20 bg-surface-2 px-3 py-2 text-[12.5px]">
              <span className="font-medium text-ink">{selectedRows.length} transaksi dipilih</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="primary" onClick={() => handleCopyTx(selectedRows)}>
                  <IconCopy size={13} /> Salin data ({selectedRows.length})
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedKeys(new Set())}>
                  Batal
                </Button>
              </div>
            </div>
          )}

          <ItemRiwayatTable
            rows={filteredRiwayat}
            unit={detail.item.unit}
            showDurab={hasDurab}
            selectedKeys={selectedKeys}
            onToggle={toggleTx}
            onToggleAll={toggleAllTx}
            onCopy={(row) => handleCopyTx([row])}
            onDuplicate={(row) => setEditingTx({ row, duplicate: true })}
            onEdit={(row) => setEditingTx({ row })}
            onDelete={(row) => setDeletingTx(row)}
          />
        </>
      )}

      {modal === "masuk" && detail && (
        <ItemTransaksiModal
          title={`Barang masuk — ${detail.item.name}`}
          itemId={detail.item.id}
          unit={detail.item.unit}
          mode="masuk"
          showDurab={hasDurab}
          onClose={() => setModal(null)}
          onSaved={async (msg) => {
            setModal(null);
            toast(msg);
            await load();
          }}
        />
      )}

      {modal === "keluar" && detail && (
        <ItemTransaksiModal
          title={`Barang keluar — ${detail.item.name}`}
          itemId={detail.item.id}
          unit={detail.item.unit}
          mode="keluar"
          stock={detail.stock}
          showDurab={hasDurab}
          onClose={() => setModal(null)}
          onSaved={async (msg) => {
            setModal(null);
            toast(msg);
            await load();
          }}
        />
      )}

      {editingTx && detail && (
        <ItemTransaksiModal
          title={`${editingTx.duplicate ? "Duplikat" : "Edit"} barang ${editingTx.row.mode} — ${detail.item.name}`}
          itemId={detail.item.id}
          unit={detail.item.unit}
          mode={editingTx.row.mode}
          isDuplicate={editingTx.duplicate}
          stock={detail.stock}
          showDurab={hasDurab}
          initial={
            editingTx.row.mode === "masuk"
              ? {
                  id: editingTx.row.batch.id,
                  qty: editingTx.row.batch.qtyIn,
                  quality: editingTx.row.batch.quality,
                  unitPrice: editingTx.row.batch.unitCost,
                  fund: editingTx.row.batch.fund,
                  depositedBy: editingTx.row.batch.depositedBy,
                  party: editingTx.row.batch.party,
                  pj: editingTx.row.batch.pj,
                  date: editingTx.row.batch.receivedAt,
                  note: editingTx.row.batch.note,
                }
              : {
                  id: editingTx.row.out.id,
                  qty: editingTx.row.out.qty,
                  quality: editingTx.row.out.quality,
                  unitPrice: editingTx.row.out.unitValue,
                  fund: editingTx.row.out.fund,
                  kind: editingTx.row.out.kind,
                  craftingCategoryId: editingTx.row.out.craftingCategoryId,
                  craftingTitle: editingTx.row.out.craftingRunTitle,
                  party: editingTx.row.out.party,
                  pj: editingTx.row.out.pj,
                  date: editingTx.row.out.occurredAt,
                  note: editingTx.row.out.note,
                }
          }
          onClose={() => setEditingTx(null)}
          onSaved={async (msg) => {
            setEditingTx(null);
            toast(msg);
            await load();
          }}
        />
      )}

      {deletingTx && detail && (
        <Modal
          title={`Hapus barang ${deletingTx.mode}?`}
          onClose={() => setDeletingTx(null)}
        >
          <p className="text-[13px] text-ink-2">
            Catatan <b className="text-ink">{deletingTx.mode === "masuk" ? "Barang masuk" : "Barang keluar"}</b>{" "}
            tanggal <b className="text-ink">{formatTanggal(deletingTx.date)}</b> sejumlah{" "}
            <b className="text-ink">
              {formatNum(deletingTx.qty)} {detail.item.unit}
            </b>{" "}
            akan dihapus permanen. Stok dan catatan Keuangan terkait otomatis disesuaikan.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeletingTx(null)} disabled={deletingBusy}>
              Batal
            </Button>
            <Button variant="danger" onClick={confirmDeleteTx} disabled={deletingBusy}>
              {deletingBusy ? "Menghapus…" : "Hapus"}
            </Button>
          </div>
        </Modal>
      )}

      {editing && detail && (
        <ItemFormModal
          item={detail.item}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await load();
          }}
        />
      )}

      {deletingItem && detail && (
        <ItemDeleteModal
          item={detail.item}
          onClose={() => setDeletingItem(false)}
          onDeleted={() => {
            setDeletingItem(false);
            router.push("/berangkas");
          }}
        />
      )}
    </div>
  );
}
