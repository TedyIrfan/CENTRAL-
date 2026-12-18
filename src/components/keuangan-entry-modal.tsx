"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  FINANCE_KIND_OPTIONS,
  type FinanceEntry,
  type FinanceFund,
  type FinanceKind,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui";
import { hariIni } from "@/lib/format";
import { NumberInput } from "@/components/number-input";

/** Form tambah, duplikat, & edit transaksi keuangan manual. */
export function KeuanganEntryModal({
  entry,
  isDuplicate = false,
  onClose,
  onSaved,
}: {
  entry?: FinanceEntry;
  isDuplicate?: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(entry) && !isDuplicate;
  const [fund, setFund] = useState<FinanceFund>(entry?.fund ?? "UANG_PUTIH");
  const [kind, setKind] = useState<FinanceKind>(entry?.kind ?? "PENGELUARAN");
  const [date, setDate] = useState(entry?.date ?? hariIni());
  const [groupName, setGroupName] = useState(entry?.groupName ?? "");
  const [itemName, setItemName] = useState(entry?.itemName ?? "");
  const [qty, setQty] = useState(entry?.qty !== null && entry?.qty !== undefined ? String(entry.qty) : "");
  const [unitPrice, setUnitPrice] = useState(
    entry?.unitPrice !== null && entry?.unitPrice !== undefined ? String(entry.unitPrice) : "",
  );
  const [amount, setAmount] = useState(
    entry ? String(entry.debit || entry.credit) : "",
  );
  const [direction, setDirection] = useState<"masuk" | "keluar">(
    entry && entry.credit > 0 ? "masuk" : "keluar",
  );
  const [pj, setPj] = useState(entry?.pj ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const isKas = kind === "KAS";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});

    const amountNum = Number(amount || 0);
    const computed =
      amount === "" && qty !== "" && unitPrice !== ""
        ? Number(qty) * Number(unitPrice)
        : amountNum;
    if (!itemName.trim()) {
      setErrors({ itemName: "Nama barang / keterangan wajib diisi" });
      return;
    }
    if (!Number.isFinite(computed) || computed <= 0) {
      setErrors({ amount: "Jumlah harus lebih dari 0" });
      return;
    }

    const debit = kind === "PENJUALAN" ? 0 : isKas && direction === "masuk" ? 0 : computed;
    const credit = kind === "PENJUALAN" ? computed : isKas && direction === "masuk" ? computed : 0;

    setSaving(true);
    try {
      const body = {
        fund,
        kind,
        date,
        groupName: groupName.trim() || null,
        itemName: itemName.trim(),
        qty: qty === "" ? null : Number(qty),
        unitPrice: unitPrice === "" ? null : Number(unitPrice),
        debit,
        credit,
        pj: pj.trim() || null,
        note: note.trim() || null,
      };
      if (isEdit && entry) {
        await api(`/api/keuangan/entries/${entry.id}`, { method: "PATCH", body });
        onSaved("Transaksi diperbarui");
      } else {
        await api("/api/keuangan/entries", { method: "POST", body });
        onSaved(isDuplicate ? "Transaksi diduplikat" : "Transaksi dicatat");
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
      title={isEdit ? "Edit transaksi" : isDuplicate ? "Duplikat transaksi" : "Catat transaksi"}
      onClose={onClose}
      size="lg"
    >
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
          <Field label="Jenis transaksi" error={errors.kind}>
            <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as FinanceKind)}>
              {FINANCE_KIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tanggal" error={errors.date}>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Kelompok (opsional)" error={errors.groupName}>
            <input
              className={inputClass}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Contoh: BIBIT, OLAHAN, OPERASIONAL"
            />
          </Field>
        </div>

        <Field label="Nama barang / keterangan" error={errors.itemName}>
          <input
            className={inputClass}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Contoh: BIBIT MICIN"
            autoFocus
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Qty (opsional)" error={errors.qty}>
            <NumberInput value={qty} onValueChange={setQty} placeholder="0" />
          </Field>
          <Field label="Harga satuan (opsional)" error={errors.unitPrice}>
            <NumberInput value={unitPrice} onValueChange={setUnitPrice} placeholder="0" />
          </Field>
          <Field
            label="Jumlah (Rp)"
            error={errors.amount ?? errors.debit ?? errors.credit}
            hint={qty && unitPrice ? "Kosongkan untuk qty × harga" : undefined}
          >
            <NumberInput value={amount} onValueChange={setAmount} placeholder="0" />
          </Field>
        </div>

        {isKas && (
          <Field label="Arah kas" error={errors.debit ?? errors.credit}>
            <select
              className={selectClass}
              value={direction}
              onChange={(e) => setDirection(e.target.value as "masuk" | "keluar")}
            >
              <option value="masuk">Masuk (modal / sisa kas / uang lebih)</option>
              <option value="keluar">Keluar</option>
            </select>
          </Field>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Penanggung jawab (PJ)" error={errors.pj}>
            <input
              className={inputClass}
              value={pj}
              onChange={(e) => setPj(e.target.value)}
              placeholder="Contoh: MAHLI, ACRO"
            />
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
            {saving ? "Menyimpan…" : isEdit ? "Simpan" : "Catat"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
