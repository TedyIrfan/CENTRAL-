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
  const [newError, setNewError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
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
        body: { label: newLabel },
      });
      toast(`Kategori "${res.data.label}" ditambahkan`);
      setNewLabel("");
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
        body: { label: editLabel },
      });
      toast(`Kategori diperbarui menjadi "${res.data.label}"`);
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
                    <div className="flex items-center gap-1.5">
                      <input
                        className={inputClass}
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        autoFocus
                        aria-label="Nama kategori"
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
                      <span className="text-[13px] font-medium text-ink">{cat.label}</span>
                      <span className="ml-2 text-[11.5px] text-ink-3">
                        {cat.itemCount} barang
                        {isProtected ? " · bawaan" : ""}
                      </span>
                    </div>
                    <IconButton
                      label={`Ubah nama ${cat.label}`}
                      onClick={() => {
                        setEditId(cat.id);
                        setEditLabel(cat.label);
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
        <form onSubmit={addCategory} className="mt-3">
          <div className="flex items-center gap-2">
            <input
              className={inputClass}
              placeholder="Nama kategori baru"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              autoFocus
              aria-label="Nama kategori baru"
            />
            <Button type="submit" size="sm" variant="primary" disabled={adding}>
              {adding ? "Menyimpan…" : "Simpan"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setShowAdd(false);
                setNewLabel("");
                setNewError(null);
              }}
            >
              Batal
            </Button>
          </div>
          {newError && <p className="mt-1 text-[11.5px] text-bad">{newError}</p>}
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
