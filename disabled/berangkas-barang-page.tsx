"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { categoryLabel, type CatalogItem } from "@/lib/types";
import {
  Button,
  EmptyState,
  IconButton,
  PageHeader,
  Panel,
  SearchInput,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/components/ui";
import { IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { ItemFormModal } from "@/components/item-form";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { formatNum } from "@/lib/format";

export default function BarangPage() {
  const toast = useToast();
  const [rows, setRows] = useState<CatalogItem[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ item?: CatalogItem } | null>(null);
  const [deleting, setDeleting] = useState<CatalogItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await api<{ data: CatalogItem[] }>(`/api/stok/items${qs}`);
      setRows(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat katalog");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/stok/items/${deleting.id}`, { method: "DELETE" });
      toast(`${deleting.name} dihapus dari katalog`);
      setDeleting(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
      setDeleting(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Katalog barang"
        description={loading ? "Memuat…" : `${rows.length} jenis barang`}
        actions={
          <Button variant="primary" onClick={() => setForm({})}>
            <IconPlus /> Barang
          </Button>
        }
      />

      <div className="mb-3 max-w-md">
        <SearchInput
          placeholder="Cari barang…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Cari barang"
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
        <EmptyState>
          {search ? "Tidak ada barang yang cocok." : "Katalog masih kosong. Klik “Barang” untuk menambah."}
        </EmptyState>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[760px]`}>
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>Barang</th>
                  <th className={thClass}>Kategori</th>
                  <th className={`${thClass} text-right`}>Stok</th>
                  <th className={`${thClass} text-right`}>Min</th>
                  <th className={thClass}>Lacak</th>
                  <th className={thClass}>Catatan</th>
                  <th className={`${thClass} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                    <td className={tdClass}>
                      <div className="font-medium">{r.name}</div>
                      <div className="text-[10.5px] text-ink-3">
                        {r.unit} · {r.txCount} transaksi{r.active ? "" : " · nonaktif"}
                      </div>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-2`}>{categoryLabel(r.category)}</td>
                    <td className={`${tdClass} tnum whitespace-nowrap text-right font-medium`}>
                      {formatNum(r.stock)}
                    </td>
                    <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-3`}>
                      {formatNum(r.minStock)}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                      {r.trackMode === "SERIAL" ? "Per SN" : "Qty"}
                    </td>
                    <td className={`${tdClass} max-w-[220px] truncate text-ink-2`} title={r.note ?? ""}>
                      {r.note ?? <span className="text-ink-3">—</span>}
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <div className="flex justify-end gap-0.5">
                        <IconButton label="Edit" onClick={() => setForm({ item: r })}>
                          <IconPencil size={14} />
                        </IconButton>
                        <IconButton label="Hapus" tone="danger" onClick={() => setDeleting(r)}>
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

      {form && (
        <ItemFormModal
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            load();
          }}
        />
      )}

      {deleting && (
        <Modal title="Hapus barang dari katalog?" onClose={() => setDeleting(null)}>
          <p className="text-[13px] text-ink-2">
            <b className="text-ink">{deleting.name}</b> akan dihapus permanen.
            {deleting.txCount > 0
              ? " Barang ini sudah punya riwayat stok, jadi tidak bisa dihapus — nonaktifkan saja lewat Edit."
              : ""}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deleting.txCount > 0}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
