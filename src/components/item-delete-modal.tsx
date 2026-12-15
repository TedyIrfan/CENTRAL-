"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toast";
import { formatNum } from "@/lib/format";

type DeleteSummary = {
  id: number;
  name: string;
  trackMode: string;
  counts: {
    batches: number;
    outs: number;
    units: number;
    financeEntries: number;
  };
};

type DeleteResult = {
  id: number;
  name: string;
  deleted: {
    batches: number;
    outs: number;
    units: number;
    financeEntries: number;
  };
};

export function ItemDeleteModal({
  item,
  onClose,
  onDeleted,
}: {
  item: { id: number; name: string };
  onClose: () => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [summary, setSummary] = useState<DeleteSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<{ data: DeleteSummary }>(`/api/stok/items/${item.id}`)
      .then((res) => {
        if (!cancelled) setSummary(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  async function confirmDelete() {
    setDeleting(true);
    try {
      const res = await api<{ data: DeleteResult }>(`/api/stok/items/${item.id}`, {
        method: "DELETE",
      });
      const d = res.data.deleted;
      const parts: string[] = [];
      if (d.units > 0) parts.push(`${formatNum(d.units)} SN`);
      if (d.batches > 0) parts.push(`${formatNum(d.batches)} masuk`);
      if (d.outs > 0) parts.push(`${formatNum(d.outs)} keluar`);
      if (d.financeEntries > 0) parts.push(`${formatNum(d.financeEntries)} Keuangan`);
      toast(
        parts.length > 0
          ? `${item.name} dihapus (${parts.join(" · ")} ikut dihapus)`
          : `${item.name} dihapus`,
      );
      onDeleted();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal menghapus barang", "error");
    } finally {
      setDeleting(false);
    }
  }

  const c = summary?.counts;
  const hasHistory = Boolean(c && (c.batches > 0 || c.outs > 0 || c.units > 0 || c.financeEntries > 0));

  return (
    <Modal title={`Hapus barang — ${item.name}?`} onClose={onClose}>
      <div className="space-y-2.5 text-[13px] text-ink-2">
        <p>
          Barang <b className="text-ink">{item.name}</b> akan dihapus permanen dari katalog Berangkas.
        </p>

        {loading ? (
          <p className="text-[12px] text-ink-3">Mengecek riwayat terkait…</p>
        ) : hasHistory && c ? (
          <div className="rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12px] text-bad">
            <p className="font-medium">Seluruh data terkait ikut terhapus permanen:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {c.units > 0 && <li>{formatNum(c.units)} unit SN senjata</li>}
              {c.batches > 0 && <li>{formatNum(c.batches)} catatan barang masuk</li>}
              {c.outs > 0 && <li>{formatNum(c.outs)} catatan barang keluar</li>}
              {c.financeEntries > 0 && (
                <li>
                  <b>{formatNum(c.financeEntries)} catatan histori Keuangan</b> (pembelian &amp; penjualan otomatis dari Berangkas)
                </li>
              )}
            </ul>
          </div>
        ) : (
          <p className="text-[12px] text-ink-3">
            Barang ini belum memiliki riwayat stok maupun histori Keuangan terkait.
          </p>
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={onClose} disabled={deleting}>
          Batal
        </Button>
        <Button variant="danger" onClick={confirmDelete} disabled={deleting || loading}>
          {deleting ? "Menghapus…" : "Hapus permanen"}
        </Button>
      </div>
    </Modal>
  );
}
