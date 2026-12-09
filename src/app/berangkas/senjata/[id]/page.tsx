"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api-client";
import {
  VAULT_STATUS_OPTIONS,
  type VaultItem,
  type VaultStats,
} from "@/lib/types";
import { VaultFormModal } from "@/components/vault-form";
import { Modal } from "@/components/modal";
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  RowsSkeleton,
  SearchInput,
  selectClass,
} from "@/components/ui";
import { IconMinus, IconPlus } from "@/components/icons";
import { useToast } from "@/components/toast";
import { RingkasanStrip } from "@/components/ringkasan";
import { SnUnitTable } from "@/components/sn-unit-table";
import { SnMasukModal } from "@/components/sn-masuk-modal";
import { SnKeluarModal } from "@/components/sn-keluar-modal";
import { Pagination } from "@/components/pagination";

type Meta = { page: number; pageSize: number; total: number; totalPages: number };
type WeaponInfo = {
  item: { id: number; name: string; trackMode: string; unit: string };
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
  const [form, setForm] = useState<{ item?: VaultItem } | null>(null);
  const [snModal, setSnModal] = useState<"masuk" | "keluar" | null>(null);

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

  return (
    <div>
      <Link href="/berangkas" className="mb-3 inline-flex items-center gap-1 text-[12.5px] text-ink-3 hover:text-ink">
        ← Kembali ke Stok
      </Link>

      <PageHeader
        title={info?.item.name ?? "Memuat…"}
        description={
          loading
            ? "Memuat…"
            : `${meta.total} unit${filtering ? " (terfilter)" : ""} · status per nomor seri`
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setSnModal("masuk")}>
              <IconPlus /> Barang masuk
            </Button>
            <Button onClick={() => setSnModal("keluar")}>
              <IconMinus /> Barang keluar
            </Button>
          </div>
        }
      />

      <RingkasanStrip
        items={[
          { label: "Masuk awal", value: info?.ledger.awal ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Masuk", value: info?.ledger.masuk ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Terjual / keluar", value: info?.ledger.keluar ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Dialokasikan", value: stats?.dialokasikan ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Dipinjam", value: stats?.dipinjam ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Jaminan", value: stats?.jaminan ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Hilang", value: stats?.hilang ?? 0, unit: info?.item.unit ?? "PCS" },
          { label: "Stok akhir", value: info?.ledger.akhir ?? 0, unit: info?.item.unit ?? "PCS", strong: true },
        ]}
      />

      <p className="-mt-2 mb-4 text-[11px] text-ink-3">
        Dialokasikan belum keluar gudang, jadi stok tidak berkurang. Stok baru turun saat SN yang
        sama ditandai <b className="font-medium text-ink-2">Jual</b>.
      </p>

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
        <SearchInput
          placeholder="Cari SN (boleh sebagian), pemegang, atau catatan…"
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

      {loading ? (
        <Panel>
          <RowsSkeleton rows={6} cols={5} />
        </Panel>
      ) : !error && items.length === 0 ? (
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

      {form && (
        <VaultFormModal
          item={form.item}
          suggestions={[]}
          defaultName={info?.item.name}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Hapus unit?" onClose={() => setDeleting(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deleting.serialNumber ?? deleting.name}</b> akan dihapus permanen.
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
    </div>
  );
}
