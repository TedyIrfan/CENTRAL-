"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  VAULT_STATUS_OPTIONS,
  type FinanceFund,
  type WeaponStatus,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, inputClass, selectClass } from "@/components/ui";
import { hariIni } from "@/lib/format";
import { SnSerialsInput, countSerials } from "@/components/sn-serials-input";
import { NumberInput } from "@/components/number-input";

/** Catat unit senjata baru (banyak SN sekaligus) beserta harga & durabilitas. */
export function SnMasukModal({
  itemId,
  name,
  unit,
  onClose,
  onSaved,
}: {
  itemId: number;
  name: string;
  unit: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [serials, setSerials] = useState("");
  const [depositedBy, setDepositedBy] = useState("");
  const [holder, setHolder] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(hariIni());
  const [cost, setCost] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [fund, setFund] = useState<FinanceFund | "">("");
  const [durability, setDurability] = useState("");
  const [status, setStatus] = useState<WeaponStatus>("TERSEDIA");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const count = countSerials(serials);
  const holderMissing = holder.trim() === "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (holderMissing) {
      setError("Isi dulu siapa yang memasukkan barang.");
      return;
    }
    if (cost !== "" && Number(cost) > 0 && fund === "") {
      setError("Pilih kantong keuangan (Uang Putih / Uang Merah) dulu.");
      return;
    }
    if (status === "TERJUAL" && salePrice !== "" && Number(salePrice) > 0 && fund === "") {
      setError("Pilih kantong keuangan (Uang Putih / Uang Merah) dulu.");
      return;
    }
    setSaving(true);
    try {
      const res = await api<{ data: { created: number; duplicateInInput: number; alreadyExist: number } }>(
        "/api/berangkas/bulk",
        {
          method: "POST",
          body: {
            itemId,
            serials,
            unitCost: cost === "" ? null : Number(cost),
            salePrice: salePrice === "" ? null : Number(salePrice),
            funding: "KAS_CT",
            fund: fund === "" ? null : fund,
            durability: durability === "" ? null : Number(durability),
            status,
            depositedBy: depositedBy.trim() || null,
            holder: holder.trim(),
            note: note.trim(),
            date,
          },
        },
      );
      const d = res.data;
      onSaved(
        `${d.created} SN masuk${d.duplicateInInput ? ` · ${d.duplicateInInput} dobel` : ""}${
          d.alreadyExist ? ` · ${d.alreadyExist} sudah ada` : ""
        }`,
      );
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      setError(
        fields?.serials ??
          fields?.fund ??
          fields?.durability ??
          fields?.unitCost ??
          fields?.salePrice ??
          fields?.note ??
          fields?.releasedBy ??
          fields?.holder ??
          fields?.kind ??
          (err instanceof Error ? err.message : "Gagal menyimpan"),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Barang masuk — ${name}`} onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-3">
        <SnSerialsInput value={serials} onChange={setSerials} unit={unit} />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Tanggal</span>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Durab (%)</span>
            <NumberInput value={durability} onValueChange={setDurability} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Harga modal (Rp)</span>
            <NumberInput value={cost} onValueChange={setCost} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Harga jual (Rp)</span>
            <NumberInput value={salePrice} onValueChange={setSalePrice} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Status</span>
            <select
              className={selectClass}
              value={status}
              onChange={(e) => setStatus(e.target.value as WeaponStatus)}
            >
              {VAULT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">
              Kantong keuangan
            </span>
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
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">
              Nama setor <span className="font-normal text-ink-3">(opsional)</span>
            </span>
            <input
              className={inputClass}
              value={depositedBy}
              onChange={(e) => setDepositedBy(e.target.value)}
              placeholder="Nama penyetor barang"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">
              Penanggung jawab <span className="font-normal text-ink-3">(wajib)</span>
            </span>
            <input
              className={inputClass}
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              placeholder="Yang memasukkan ke brankas"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-2">Keterangan</span>
          <textarea
            className={`${inputClass} min-h-[64px] resize-y`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
          />
        </label>

        {error && <p className="text-[12px] text-bad">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={saving || count === 0 || holderMissing}
          >
            {saving ? "Menyimpan…" : "Barang Masuk"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
