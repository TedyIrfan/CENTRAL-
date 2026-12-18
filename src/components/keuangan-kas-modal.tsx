"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { FINANCE_FUND_OPTIONS, type FinanceEntry, type FinanceFund } from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui";
import { hariIni } from "@/lib/format";
import { NumberInput } from "@/components/number-input";

/** Form tambah, duplikat, atau kurangi dana kas (Uang Putih / Uang Merah). */
export function KeuanganKasModal({
  mode = "masuk",
  entry,
  isDuplicate = false,
  onClose,
  onSaved,
}: {
  mode?: "masuk" | "keluar";
  entry?: FinanceEntry;
  isDuplicate?: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(entry) && !isDuplicate;
  const [direction, setDirection] = useState<"masuk" | "keluar">(
    entry ? (entry.debit > 0 ? "keluar" : "masuk") : mode,
  );
  const [fund, setFund] = useState<FinanceFund>(entry?.fund ?? "UANG_PUTIH");
  const [date, setDate] = useState(entry?.date ?? "");
  const [amount, setAmount] = useState(
    entry ? String(entry.credit || entry.debit) : "",
  );
  const [itemName, setItemName] = useState(entry?.itemName ?? "");
  const [pj, setPj] = useState(entry?.pj ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Tanggal diisi setelah mount supaya tidak ikut prerender (Next 16).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!entry) setDate(hariIni());
  }, [entry]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});

    const amountNum = Number(amount || 0);
    if (!itemName.trim()) {
      setErrors({ itemName: "Keterangan wajib diisi" });
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setErrors({ amount: "Nominal harus lebih dari 0" });
      return;
    }

    setSaving(true);
    try {
      const body = {
        fund,
        kind: "KAS",
        date: date || hariIni(),
        itemName: itemName.trim(),
        debit: direction === "keluar" ? amountNum : 0,
        credit: direction === "masuk" ? amountNum : 0,
        pj: pj.trim() || null,
        note: note.trim() || null,
      };
      if (isEdit && entry) {
        await api(`/api/keuangan/entries/${entry.id}`, { method: "PATCH", body });
        onSaved("Mutasi kas diperbarui");
      } else {
        await api("/api/keuangan/entries", { method: "POST", body });
        onSaved(
          isDuplicate
            ? "Mutasi kas diduplikat"
            : direction === "masuk"
              ? "Dana kas ditambahkan"
              : "Dana kas dikurangi",
        );
      }
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      setErrors(fields ?? { form: err instanceof Error ? err.message : "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  }

  const title = isEdit
    ? "Edit mutasi kas"
    : isDuplicate
      ? "Duplikat mutasi kas"
      : direction === "masuk"
        ? "Tambah dana kas"
        : "Kurangi dana kas";

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-1 rounded-field border border-line bg-surface-2/60 p-1">
          <button
            type="button"
            onClick={() => setDirection("masuk")}
            className={`rounded-[6px] py-1.5 text-[12.5px] font-medium transition-colors ${
              direction === "masuk" ? "bg-ink text-white" : "text-ink-2 hover:text-ink"
            }`}
          >
            + Tambah dana
          </button>
          <button
            type="button"
            onClick={() => setDirection("keluar")}
            className={`rounded-[6px] py-1.5 text-[12.5px] font-medium transition-colors ${
              direction === "keluar" ? "bg-ink text-white" : "text-ink-2 hover:text-ink"
            }`}
          >
            − Kurangi dana
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kantong" error={errors.fund}>
            <select
              className={selectClass}
              value={fund}
              onChange={(e) => setFund(e.target.value as FinanceFund)}
            >
              {FINANCE_FUND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal" error={errors.date}>
            <input
              className={inputClass}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Nominal (Rp)" error={errors.amount ?? errors.debit ?? errors.credit}>
          <NumberInput value={amount} onValueChange={setAmount} placeholder="0" autoFocus />
        </Field>

        <Field label="Keterangan" error={errors.itemName}>
          <input
            className={inputClass}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder={direction === "masuk" ? "Contoh: MODAL KANTOR" : "Contoh: TARIK DANA"}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="PJ (opsional)" error={errors.pj}>
            <input className={inputClass} value={pj} onChange={(e) => setPj(e.target.value)} />
          </Field>
          <Field label="Catatan (opsional)" error={errors.note}>
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>

        {errors.form && <p className="text-[12px] text-bad">{errors.form}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
