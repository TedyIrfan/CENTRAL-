"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import type { ItemCategory, StockCategory, TrackMode } from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui";
import { useToast } from "@/components/toast";

export type EditableItem = {
  id: number;
  name: string;
  category: ItemCategory;
  categoryId: number;
  unit: string;
  trackMode: TrackMode;
  minStock: number;
  note: string | null;
  active: boolean;
};

export function ItemFormModal({
  item,
  categories: initialCategories,
  onClose,
  onSaved,
}: {
  item?: EditableItem;
  categories?: StockCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [fetchedCategories, setFetchedCategories] = useState<StockCategory[]>([]);
  const categories =
    initialCategories && initialCategories.length > 0 ? initialCategories : fetchedCategories;

  const [name, setName] = useState(item?.name ?? "");
  const [categoryId, setCategoryId] = useState<number>(() => item?.categoryId ?? 0);
  const selectedCategoryId =
    categoryId && categories.some((c) => c.id === categoryId)
      ? categoryId
      : (categories.find((c) => c.code === (item?.category ?? "LAINNYA"))?.id ??
        categories[0]?.id ??
        0);
  const [unit, setUnit] = useState(item?.unit ?? "PCS");
  const [note, setNote] = useState(item?.note ?? "");
  const [active, setActive] = useState(item?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [showMoreEdit, setShowMoreEdit] = useState(false);

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) return;
    let cancelled = false;
    api<{ data: StockCategory[] }>("/api/stok/categories")
      .then((res) => {
        if (!cancelled) setFetchedCategories(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialCategories]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    const body = item
      ? {
          name,
          categoryId: selectedCategoryId || undefined,
          unit,
          note,
          active,
        }
      : {
          name,
          categoryId: selectedCategoryId || undefined,
        };
    try {
      if (item) {
        await api(`/api/stok/items/${item.id}`, { method: "PATCH", body });
        toast(`${name.trim().toUpperCase()} diperbarui`);
      } else {
        await api("/api/stok/items", { method: "POST", body });
        toast(`${name.trim().toUpperCase()} ditambahkan`);
      }
      onSaved();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={item ? `Edit / pindah — ${item.name}` : "Tambah barang ke katalog"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nama barang" error={errors.name}>
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </Field>

        <Field label="Kategori" error={errors.category}>
          <select
            className={selectClass}
            value={selectedCategoryId || ""}
            onChange={(e) => setCategoryId(Number(e.target.value))}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>

        {item && (
          <p className="text-[11.5px] text-ink-3">
            Stok, nilai, dan seluruh riwayat transaksi barang ini otomatis ikut pindah ke kategori baru.
          </p>
        )}

        {item && (
          <div>
            <button
              type="button"
              className="text-[11.5px] font-medium text-ink-3 underline hover:text-ink"
              onClick={() => setShowMoreEdit((v) => !v)}
            >
              {showMoreEdit ? "Sembunyikan pengaturan lainnya" : "Pengaturan lainnya (satuan, catatan)"}
            </button>
            {showMoreEdit && (
              <div className="mt-2.5 space-y-3 rounded-field border border-line bg-surface-2/40 p-3">
                <Field label="Satuan" error={errors.unit} hint="PCS, UNIT, BOX…">
                  <input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} />
                </Field>
                <Field label="Catatan (opsional)" error={errors.note}>
                  <input
                    className={inputClass}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Misal: barang titipan Bos Tody"
                  />
                </Field>
                <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-ink"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />
                  Aktif (muncul di daftar stok)
                </label>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Menyimpan…" : item ? "Simpan" : "Tambah"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
