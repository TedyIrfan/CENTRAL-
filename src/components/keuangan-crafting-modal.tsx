"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  craftingCategoryDisplayName,
  type CraftingCategoryOption,
  type CraftingRun,
  type FinanceFund,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, IconButton, inputClass, selectClass } from "@/components/ui";
import { IconPlus, IconTrash } from "@/components/icons";
import { formatNum, formatRp, hariIni } from "@/lib/format";
import { NumberInput, formatNumberInput } from "@/components/number-input";

type CostDraft = { key: string; itemName: string; qty: string; unitPrice: string; amount: string };

function newCost(): CostDraft {
  return { key: Math.random().toString(36).slice(2), itemName: "", qty: "", unitPrice: "", amount: "" };
}

/** Form tambah, duplikat, & edit batch crafting beserta rincian biaya bahannya. */
export function KeuanganCraftingModal({
  run,
  isDuplicate = false,
  categories,
  defaultCategoryId,
  onClose,
  onSaved,
}: {
  run?: CraftingRun;
  isDuplicate?: boolean;
  categories: CraftingCategoryOption[];
  defaultCategoryId?: number | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(run) && !isDuplicate;
  const linkedCosts = isEdit && run ? run.costs.filter((c) => Boolean(c.stockOutId)) : [];
  const editableSourceCosts = run
    ? isDuplicate
      ? run.costs
      : run.costs.filter((c) => !c.stockOutId)
    : [];

  const [categoryId, setCategoryId] = useState<string>(() => {
    const picked = run?.categoryId ?? defaultCategoryId ?? categories[0]?.id ?? "";
    return picked ? String(picked) : "";
  });
  const [fund, setFund] = useState<FinanceFund>(run?.fund ?? "UANG_PUTIH");
  const [title, setTitle] = useState(run?.title ?? "");
  const [date, setDate] = useState(run?.date ?? hariIni());
  const [saleTotal, setSaleTotal] = useState(run ? String(run.saleTotal) : "");
  const [note, setNote] = useState(run?.note ?? "");
  const [costs, setCosts] = useState<CostDraft[]>(
    editableSourceCosts.length > 0
      ? editableSourceCosts.map((c) => ({
          key: String(c.id),
          itemName: c.itemName,
          qty: String(c.qty),
          unitPrice: String(c.unitPrice),
          amount: String(c.amount),
        }))
      : linkedCosts.length > 0
        ? []
        : [newCost()],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function updateCost(key: string, patch: Partial<CostDraft>) {
    setCosts((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    if (!title.trim()) {
      setErrors({ title: "Judul crafting wajib diisi" });
      return;
    }
    const parsedCosts = costs
      .filter((c) => c.itemName.trim() || c.qty || c.unitPrice || c.amount)
      .map((c) => {
        const qty = Number(c.qty || 0);
        const unitPrice = Number(c.unitPrice || 0);
        return {
          itemName: c.itemName.trim(),
          qty,
          unitPrice,
          amount: c.amount === "" ? qty * unitPrice : Number(c.amount),
        };
      });
    if (parsedCosts.some((c) => !c.itemName || c.qty <= 0)) {
      setErrors({ costs: "Setiap bahan butuh nama dan qty > 0" });
      return;
    }

    setSaving(true);
    try {
      const body = {
        categoryId: categoryId ? Number(categoryId) : null,
        fund,
        title: title.trim(),
        date,
        saleTotal: Number(saleTotal || 0),
        note: note.trim() || null,
        costs: parsedCosts,
      };
      if (isEdit && run) {
        await api(`/api/keuangan/crafting/${run.id}`, { method: "PATCH", body });
        onSaved("Crafting diperbarui");
      } else {
        await api("/api/keuangan/crafting", { method: "POST", body });
        onSaved(isDuplicate ? "Crafting diduplikat" : "Crafting dicatat");
      }
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      setErrors(fields ?? { form: err instanceof Error ? err.message : "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit crafting" : isDuplicate ? "Duplikat crafting" : "Catat crafting"}
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kategori crafting" error={errors.categoryId}>
            <select
              className={selectClass}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.length === 0 && <option value="">— Pilih —</option>}
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {craftingCategoryDisplayName(c.name)}
                </option>
              ))}
              <option value="">Lainnya</option>
            </select>
          </Field>
          <Field label="Kantong" error={errors.fund}>
            <select className={selectClass} value={fund} onChange={(e) => setFund(e.target.value as FinanceFund)}>
              {FINANCE_FUND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal" error={errors.date}>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Judul batch" error={errors.title}>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: 15.048 AMMO .50 EA"
            autoFocus
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Total jual (Rp)" error={errors.saleTotal}>
            <NumberInput value={saleTotal} onValueChange={setSaleTotal} placeholder="0" />
          </Field>
          <Field label="Catatan (opsional)" error={errors.note}>
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>

        {linkedCosts.length > 0 && (
          <div className="rounded-field border border-line bg-surface-2/60 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-ink-2">
                Bahan otomatis dari Berangkas ({linkedCosts.length})
              </span>
              <span className="text-[10.5px] text-ink-3">Ubah qty/hapus di Berangkas</span>
            </div>
            <ul className="space-y-1 text-[12px] text-ink-2">
              {linkedCosts.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <b className="font-medium text-ink">{c.itemName}</b> · {formatNum(c.qty)} ×{" "}
                    {formatRp(c.unitPrice)}
                    {c.berangkasHref && (
                      <Link
                        href={c.berangkasHref}
                        className="ml-1.5 text-[10.5px] text-ink-3 underline hover:text-ink"
                      >
                        Berangkas ↗
                      </Link>
                    )}
                  </span>
                  <span className="tnum font-medium text-ink">{formatRp(c.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-2">
              {linkedCosts.length > 0 ? "Biaya tambahan manual (opsional)" : "Biaya bahan (HPP)"}
            </span>
            <Button type="button" size="sm" onClick={() => setCosts((rows) => [...rows, newCost()])}>
              <IconPlus /> Bahan
            </Button>
          </div>
          {costs.length > 0 ? (
            <div className="space-y-2">
              {costs.map((c) => (
                <div key={c.key} className="grid grid-cols-[minmax(0,1fr)_72px_100px_100px_32px] items-center gap-1.5">
                  <input
                    className={inputClass}
                    value={c.itemName}
                    onChange={(e) => updateCost(c.key, { itemName: e.target.value })}
                    placeholder="Nama bahan"
                    aria-label="Nama bahan"
                  />
                  <NumberInput
                    value={c.qty}
                    onValueChange={(digits) => updateCost(c.key, { qty: digits })}
                    placeholder="Qty"
                    aria-label="Qty bahan"
                  />
                  <NumberInput
                    value={c.unitPrice}
                    onValueChange={(digits) => updateCost(c.key, { unitPrice: digits })}
                    placeholder="Harga"
                    aria-label="Harga satuan"
                  />
                  <NumberInput
                    value={c.amount}
                    onValueChange={(digits) => updateCost(c.key, { amount: digits })}
                    placeholder={
                      c.qty && c.unitPrice
                        ? formatNumberInput(String(Number(c.qty) * Number(c.unitPrice)))
                        : "Jumlah"
                    }
                    aria-label="Jumlah biaya"
                  />
                  <IconButton
                    label="Hapus bahan"
                    tone="danger"
                    onClick={() => setCosts((rows) => rows.filter((r) => r.key !== c.key))}
                  >
                    <IconTrash size={14} />
                  </IconButton>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11.5px] text-ink-3">
              Tidak ada biaya manual tambahan. Klik &ldquo;+ Bahan&rdquo; jika perlu menambah biaya di luar Berangkas.
            </p>
          )}
          <p className="mt-1 text-[11px] text-ink-3">
            Kosongkan kolom Jumlah untuk dihitung otomatis dari qty × harga.
          </p>
        </div>

        {errors.costs && <p className="text-[12px] text-bad">{errors.costs}</p>}
        {errors.form && <p className="text-[12px] text-bad">{errors.form}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Menyimpan…" : isEdit ? "Simpan" : "Catat"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
