"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import type { StockCategory } from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, IconButton, inputClass } from "@/components/ui";
import { IconCheck, IconPencil, IconTrash, IconX } from "@/components/icons";
import { useToast } from "@/components/toast";

const PROTECTED_CODES = new Set(["SENJATA", "LAINNYA"]);

export function CategoryManagerModal({
  categories: initialCategories,
  onClose,
  onChanged,
}: {
  categories?: StockCategory[];
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const toast = useToast();
  const [fetched, setFetched] = useState<StockCategory[] | null>(null);
  const categories = fetched ?? initialCategories ?? [];

  async function refreshSelf() {
    try {
      const res = await api<{ data: StockCategory[] }>("/api/stok/categories");
      setFetched(res.data);
    } catch {
      // Abaikan jika gagal refresh lokal; parent tetap di-refresh lewat onChanged.
    }
  }

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) return;
    let cancelled = false;
    api<{ data: StockCategory[] }>("/api/stok/categories")
      .then((res) => {
        if (!cancelled) setFetched(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialCategories]);
  const [showAdd, setShowAdd] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newHasDurab, setNewHasDurab] = useState(false);
  const [newError, setNewError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editHasDurab, setEditHasDurab] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function addCategory(e: FormEvent) {
    e.preventDefault();
    setNewError(null);
    setAdding(true);
    try {
      const res = await api<{ data: StockCategory }>("/api/stok/categories", {
        method: "POST",
        body: { label: newLabel, hasDurab: newHasDurab },
      });
      toast(`Kategori "${res.data.label}" (${res.data.hasDurab ? "Durab" : "Non-Durab"}) ditambahkan`);
      setNewLabel("");
      setNewHasDurab(false);
      setShowAdd(false);
      await Promise.all([refreshSelf(), Promise.resolve(onChanged())]);
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields?.label) setNewError(err.fields.label);
      else toast(err instanceof Error ? err.message : "Gagal menambah kategori", "error");
    } finally {
      setAdding(false);
    }
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (editId === null) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const res = await api<{ data: StockCategory }>(`/api/stok/categories/${editId}`, {
        method: "PATCH",
        body: { label: editLabel, hasDurab: editHasDurab },
      });
      toast(`Kategori "${res.data.label}" diperbarui`);
      setEditId(null);
      await Promise.all([refreshSelf(), Promise.resolve(onChanged())]);
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields?.label) setEditError(err.fields.label);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan kategori", "error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(cat: StockCategory) {
    setDeletingId(cat.id);
    try {
      await api(`/api/stok/categories/${cat.id}`, { method: "DELETE" });
      toast(`Kategori "${cat.label}" dihapus`);
      setConfirmDeleteId(null);
      await Promise.all([refreshSelf(), Promise.resolve(onChanged())]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal menghapus kategori", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Modal title="Kelola kategori barang" onClose={onClose} size="lg">
      <div className="max-h-[55vh] overflow-y-auto rounded-field border border-line">
        <ul>
          {categories.map((cat) => {
            const isProtected = PROTECTED_CODES.has(cat.code);
            const hasItems = cat.itemCount > 0;
            const deleteDisabled = isProtected || hasItems;
            const deleteReason = isProtected
              ? "Kategori bawaan sistem tidak bisa dihapus"
              : hasItems
                ? `Masih dipakai ${cat.itemCount} barang`
                : `Hapus ${cat.label}`;

            return (
              <li
                key={cat.id}
                className="flex items-center gap-2 border-b border-line/60 px-3 py-2 last:border-0"
              >
                {editId === cat.id ? (
                  <form onSubmit={saveEdit} className="flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        className={`${inputClass} min-w-[160px] flex-1`}
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        autoFocus
                        aria-label="Nama kategori"
                      />
                      <DurabToggle
                        value={cat.code === "SENJATA" ? true : editHasDurab}
                        onChange={setEditHasDurab}
                        disabled={cat.code === "SENJATA"}
                      />
                      <IconButton label="Simpan kategori" type="submit" disabled={savingEdit}>
                        <IconCheck size={14} />
                      </IconButton>
                      <IconButton label="Batal edit" onClick={() => setEditId(null)}>
                        <IconX size={14} />
                      </IconButton>
                    </div>
                    {editError && <p className="mt-1 text-[11.5px] text-bad">{editError}</p>}
                  </form>
                ) : confirmDeleteId === cat.id ? (
                  <div className="flex flex-1 items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-ink-2">
                      Hapus kategori <b>{cat.label}</b>?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={deletingId === cat.id}
                        onClick={() => handleDelete(cat)}
                      >
                        {deletingId === cat.id ? "Menghapus…" : "Hapus"}
                      </Button>
                      <Button size="sm" onClick={() => setConfirmDeleteId(null)}>
                        Batal
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-medium text-ink">{cat.label}</span>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                            cat.hasDurab
                              ? "border-warn/30 bg-warn-soft text-warn"
                              : "border-line bg-surface-2 text-ink-3"
                          }`}
                        >
                          {cat.hasDurab ? "Durab" : "Non-Durab"}
                        </span>
                        <span className="text-[11.5px] text-ink-3">
                          {cat.itemCount} barang
                          {isProtected ? " · bawaan" : ""}
                        </span>
                      </div>
                    </div>
                    <IconButton
                      label={`Edit ${cat.label}`}
                      onClick={() => {
                        setEditId(cat.id);
                        setEditLabel(cat.label);
                        setEditHasDurab(cat.hasDurab);
                        setEditError(null);
                        setConfirmDeleteId(null);
                      }}
                    >
                      <IconPencil size={14} />
                    </IconButton>
                    <IconButton
                      label={deleteReason}
                      tone="danger"
                      disabled={deleteDisabled}
                      onClick={() => {
                        setConfirmDeleteId(cat.id);
                        setEditId(null);
                      }}
                    >
                      <IconTrash size={14} />
                    </IconButton>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {showAdd && (
        <form onSubmit={addCategory} className="mt-3 space-y-2 rounded-field border border-line bg-surface-2/40 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${inputClass} min-w-[180px] flex-1`}
              placeholder="Nama kategori baru"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              autoFocus
              aria-label="Nama kategori baru"
            />
            <DurabToggle value={newHasDurab} onChange={setNewHasDurab} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-ink-3">
              {newHasDurab
                ? "Durab: barang di kategori ini memiliki kolom Durab (%)."
                : "Non-Durab: barang di kategori ini tanpa kolom Durab (%)."}
            </p>
            <div className="flex items-center gap-1.5">
              <Button type="submit" size="sm" variant="primary" disabled={adding}>
                {adding ? "Menyimpan…" : "Simpan"}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setShowAdd(false);
                  setNewLabel("");
                  setNewHasDurab(false);
                  setNewError(null);
                }}
              >
                Batal
              </Button>
            </div>
          </div>
          {newError && <p className="text-[11.5px] text-bad">{newError}</p>}
        </form>
      )}

      <div className="mt-3 flex items-center justify-between">
        {!showAdd ? (
          <button
            type="button"
            className="cursor-pointer bg-transparent p-0 text-[13px] font-medium text-ink-2 hover:text-ink"
            onClick={() => {
              setShowAdd(true);
              setEditId(null);
              setConfirmDeleteId(null);
            }}
          >
            + Tambah
          </button>
        ) : (
          <span />
        )}
        <Button onClick={onClose}>Tutup</Button>
      </div>
    </Modal>
  );
}

function DurabToggle({
  value,
  onChange,
  disabled = false,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className="inline-flex shrink-0 rounded-field border border-line-2 bg-surface p-0.5 text-[11.5px]"
      role="group"
      aria-label="Pengaturan Durab"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(false)}
        className={`rounded-[5px] px-2 py-1 font-medium transition-colors disabled:opacity-50 ${
          !value ? "bg-ink text-white" : "text-ink-2 hover:text-ink"
        }`}
      >
        Non-Durab
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(true)}
        className={`rounded-[5px] px-2 py-1 font-medium transition-colors disabled:opacity-50 ${
          value ? "bg-ink text-white" : "text-ink-2 hover:text-ink"
        }`}
      >
        Durab
      </button>
    </div>
  );
}
