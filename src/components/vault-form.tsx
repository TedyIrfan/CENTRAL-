"use client";

import { useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  VAULT_STATUS_OPTIONS,
  type FinanceFund,
  type VaultItem,
  type VaultStatus,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui";
import { useToast } from "@/components/toast";
import { NumberInput } from "@/components/number-input";
import { hariIni } from "@/lib/format";

type Props = {
  item?: VaultItem;
  isDuplicate?: boolean;
  suggestions: string[];
  defaultName?: string;
  onClose: () => void;
  onSaved: () => void;
};

const OUT_STATUSES: VaultStatus[] = ["TERJUAL", "DIPINJAM", "JAMINAN", "HILANG", "DILOOTING", "RUSAK"];

function holderLabelFor(status: VaultStatus) {
  if (status === "TERJUAL") return "Nama pembeli";
  if (status === "DIALOKASIKAN") return "Nama calon pembeli";
  if (status === "DIPINJAM") return "Nama peminjam";
  if (status === "JAMINAN") return "Nama penjamin";
  return "Terakhir dipegang";
}

export function VaultFormModal({ item, isDuplicate = false, suggestions, defaultName, onClose, onSaved }: Props) {
  const isEdit = Boolean(item) && !isDuplicate;
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? defaultName ?? "");
  const [isWeapon, setIsWeapon] = useState(item?.isWeapon ?? true);
  const [serialNumber, setSerialNumber] = useState(isDuplicate ? "" : (item?.serialNumber ?? ""));
  const [durability, setDurability] = useState(
    item?.durability !== null && item?.durability !== undefined ? String(item.durability) : "",
  );
  const [status, setStatus] = useState<VaultStatus>(item?.status ?? "TERSEDIA");
  const [acquiredAt, setAcquiredAt] = useState(
    item?.acquiredAt ? item.acquiredAt.slice(0, 10) : item ? "" : hariIni(),
  );
  const [leftAt, setLeftAt] = useState(item?.leftAt ? item.leftAt.slice(0, 10) : "");
  const [unitCost, setUnitCost] = useState(
    item?.unitCost !== null && item?.unitCost !== undefined ? String(item.unitCost) : "",
  );
  const [salePrice, setSalePrice] = useState(
    item?.salePrice !== null && item?.salePrice !== undefined ? String(item.salePrice) : "",
  );
  const [fund, setFund] = useState<FinanceFund | "">(item?.fund ?? "");
  const [saleFund, setSaleFund] = useState<FinanceFund | "">(item?.saleFund ?? "");
  const [depositedBy, setDepositedBy] = useState(item?.depositedBy ?? "");
  const [enteredBy, setEnteredBy] = useState(item?.enteredBy ?? "");
  const [releasedBy, setReleasedBy] = useState(item?.releasedBy ?? "");
  const [holder, setHolder] = useState(item?.holder ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const isOut = OUT_STATUSES.includes(status);
  const hasExitSection = status !== "TERSEDIA";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setSaving(true);

    const nextUnitCost = unitCost === "" ? null : Number(unitCost);
    const nextSalePrice = salePrice === "" ? null : Number(salePrice);
    const fundChanged = !isEdit || fund !== (item?.fund ?? "");
    const saleFundChanged = !isEdit || saleFund !== (item?.saleFund ?? "");

    const body: Record<string, unknown> = {
      name,
      isWeapon,
      serialNumber: isWeapon ? serialNumber : null,
      durability: durability.trim() === "" ? null : Number(durability),
      status,
      acquiredAt: acquiredAt || null,
      leftAt: isOut ? (leftAt || null) : null,
      unitCost: nextUnitCost,
      salePrice: nextSalePrice,
      depositedBy: depositedBy.trim() || null,
      enteredBy: enteredBy.trim() || null,
      releasedBy: hasExitSection ? (releasedBy.trim() || null) : null,
      holder: hasExitSection ? (holder.trim() || null) : null,
      note,
    };
    if (fundChanged) body.fund = fund === "" ? null : fund;
    if (saleFundChanged) body.saleFund = saleFund === "" ? null : saleFund;

    try {
      if (isEdit && item) {
        await api(`/api/berangkas/${item.id}`, { method: "PATCH", body });
        toast(`${item.serialNumber ?? item.name} diperbarui`);
      } else {
        await api("/api/berangkas", { method: "POST", body });
        toast(`${name.trim()} ditambahkan ke Berangkas`);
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
    <Modal
      title={
        isEdit && item
          ? `Edit ${item.serialNumber ? `${item.name} · ${item.serialNumber}` : item.name}`
          : isDuplicate && item
            ? `Duplikat unit — ${item.name}`
            : "Tambah barang ke Berangkas"
      }
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama barang" error={errors.name}>
            <input
              className={inputClass}
              list="vault-name-suggestions"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: DA, Pistol"
              autoFocus={!isDuplicate}
            />
            <datalist id="vault-name-suggestions">
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="SN / serial number" error={errors.serialNumber}>
            <input
              className={`${inputClass} font-mono`}
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder={isWeapon ? "Serial number" : "Tidak perlu untuk barang ini"}
              disabled={!isWeapon}
              autoFocus={isDuplicate && isWeapon}
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status" error={errors.status}>
            <select
              className={selectClass}
              value={status}
              onChange={(e) => setStatus(e.target.value as VaultStatus)}
            >
              {VAULT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Durab (%)" error={errors.durability}>
            <NumberInput
              value={durability}
              onValueChange={setDurability}
              disabled={!isWeapon}
            />
          </Field>
        </div>

        <div className="space-y-3 rounded-field border border-line bg-surface-2/40 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
            Data masuk
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal masuk" error={errors.acquiredAt}>
              <input
                className={inputClass}
                type="date"
                value={acquiredAt}
                onChange={(e) => setAcquiredAt(e.target.value)}
              />
            </Field>
            <Field label="Nama setor" error={errors.depositedBy}>
              <input
                className={inputClass}
                value={depositedBy}
                onChange={(e) => setDepositedBy(e.target.value)}
                placeholder="Nama penyetor barang"
              />
            </Field>
            <Field label="Penanggung jawab masuk" error={errors.enteredBy}>
              <input
                className={inputClass}
                value={enteredBy}
                onChange={(e) => setEnteredBy(e.target.value)}
                placeholder="Yang memasukkan / mencatat"
              />
            </Field>
            <Field label="Harga modal (Rp)" error={errors.unitCost}>
              <NumberInput value={unitCost} onValueChange={setUnitCost} />
            </Field>
            <Field label="Kantong keuangan" error={errors.fund}>
              <select
                className={selectClass}
                value={fund}
                onChange={(e) => setFund(e.target.value as FinanceFund | "")}
              >
                <option value="">— Pilih —</option>
                {FINANCE_FUND_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            {!hasExitSection && (
              <Field label="Harga jual (Rp)" error={errors.salePrice}>
                <NumberInput value={salePrice} onValueChange={setSalePrice} />
              </Field>
            )}
          </div>
          <p className="text-[11px] text-ink-3">
            Perubahan harga modal otomatis tersinkron ke pengeluaran Keuangan (dikosongkan → pengeluaran dihapus).
          </p>
        </div>

        {hasExitSection && (
          <div className="space-y-3 rounded-field border border-line bg-surface-2/40 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              {status === "DIALOKASIKAN" ? "Data alokasi" : "Data keluar"}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {isOut && (
                <Field label="Tanggal keluar" error={errors.leftAt}>
                  <input
                    className={inputClass}
                    type="date"
                    value={leftAt}
                    onChange={(e) => setLeftAt(e.target.value)}
                  />
                </Field>
              )}
              <Field label="Harga terjual (Rp)" error={errors.salePrice}>
                <NumberInput value={salePrice} onValueChange={setSalePrice} placeholder="0" />
              </Field>
              {status === "TERJUAL" && (
                <Field label="Kantong keuangan" error={errors.saleFund}>
                  <select
                    className={selectClass}
                    value={saleFund}
                    onChange={(e) => setSaleFund(e.target.value as FinanceFund | "")}
                  >
                    <option value="">— Pilih —</option>
                    {FINANCE_FUND_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Nama penanggung jawab" error={errors.releasedBy}>
                <input
                  className={inputClass}
                  value={releasedBy}
                  onChange={(e) => setReleasedBy(e.target.value)}
                  placeholder="Yang mengeluarkan"
                />
              </Field>
              <Field label={holderLabelFor(status)} error={errors.holder}>
                <input
                  className={inputClass}
                  value={holder}
                  onChange={(e) => setHolder(e.target.value)}
                  placeholder={holderLabelFor(status)}
                />
              </Field>
            </div>
            {status === "TERJUAL" && (
              <p className="text-[11px] text-ink-3">
                Perubahan harga terjual otomatis tersinkron ke penjualan Keuangan.
              </p>
            )}
          </div>
        )}

        <Field label="Keterangan" error={errors.note}>
          <textarea
            className={`${inputClass} min-h-[64px] resize-y`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: barang tidak di Renzo / luting mapendos"
            maxLength={300}
          />
        </Field>

        <label className="flex items-center gap-2 text-[12px] text-ink-3">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-ink"
            checked={isWeapon}
            onChange={(e) => setIsWeapon(e.target.checked)}
          />
          Senjata — wajib SN
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Tambah"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
