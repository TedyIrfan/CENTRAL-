"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  type CraftingRun,
  type FinanceFund,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, IconButton, inputClass, selectClass } from "@/components/ui";
import { IconPlus, IconTrash } from "@/components/icons";
import { hariIni } from "@/lib/format";
import { NumberInput, formatNumberInput } from "@/components/number-input";

type CostDraft = { key: string; itemName: string; qty: string; unitPrice: string; amount: string };

function newCost(): CostDraft {
  return { key: Math.random().toString(36).slice(2), itemName: "", qty: "", unitPrice: "", amount: "" };
}

/** Form tambah/edit batch crafting beserta rincian biaya bahannya. */
export function KeuanganCraftingModal({
  run,
  onClose,
  onSaved,
}: {
  run?: CraftingRun;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [fund, setFund] = useState<FinanceFund>(run?.fund ?? "UANG_PUTIH");
  const [title, setTitle] = useState(run?.title ?? "");
  const [date, setDate] = useState(run?.date ?? hariIni());
  const [saleTotal, setSaleTotal] = useState(run ? String(run.saleTotal) : "");
  const [note, setNote] = useState(run?.note ?? "");
  const [costs, setCosts] = useState<CostDraft[]>(
    run && run.costs.length > 0
      ? run.costs.map((c) => ({
          key: String(c.id),
          itemName: c.itemName,
          qty: String(c.qty),
          unitPrice: String(c.unitPrice),
          amount: String(c.amount),
        }))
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
        fund,
        title: title.trim(),
        date,
        saleTotal: Number(saleTotal || 0),
        note: note.trim() || null,
        costs: parsedCosts,
      };
      if (run) {
        await api(`/api/keuangan/crafting/${run.id}`, { method: "PATCH", body });
        onSaved("Crafting diperbarui");
      } else {
        await api("/api/keuangan/crafting", { method: "POST", body });
        onSaved("Crafting dicatat");
      }
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      setErrors(fields ?? { form: err instanceof Error ? err.message : "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={run ? "Edit crafting" : "Catat crafting"} onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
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

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-2">Biaya bahan (HPP)</span>
            <Button type="button" size="sm" onClick={() => setCosts((rows) => [...rows, newCost()])}>
              <IconPlus /> Bahan
            </Button>
          </div>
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
            {saving ? "Menyimpan…" : run ? "Simpan" : "Catat"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
