"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  OUT_KIND_OPTIONS,
  type FinanceFund,
  type OutKind,
} from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui";
import { formatNum, hariIni } from "@/lib/format";
import { NumberInput } from "@/components/number-input";

/** Form modal untuk mencatat barang masuk / keluar pada satu barang. */
export function ItemTransaksiModal({
  title,
  itemId,
  unit,
  mode,
  stock,
  onClose,
  onSaved,
}: {
  title: string;
  itemId: number;
  unit: string;
  mode: "masuk" | "keluar";
  stock?: number;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [qty, setQty] = useState("");
  const [harga, setHarga] = useState("");
  const [fund, setFund] = useState<FinanceFund | "">("");
  const [unitValue, setUnitValue] = useState("");
  const [kind, setKind] = useState<OutKind>("DISTRIBUSI");
  const [party, setParty] = useState("");
  const [releasedBy, setReleasedBy] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(hariIni());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const isMasuk = mode === "masuk";
  const partyMissing = party.trim() === "";
  const releasedByMissing = !isMasuk && releasedBy.trim() === "";
  const buyerLabel =
    kind === "JUAL" ? "Nama pembeli" : kind === "WD" ? "Nama peminjam" : "Penerima / pemegang";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (partyMissing) {
      setErrors({
        party: isMasuk ? "Penanggung jawab wajib diisi" : `${buyerLabel} wajib diisi`,
      });
      return;
    }
    if (releasedByMissing) {
      setErrors({ pj: "Yang mengeluarkan wajib diisi" });
      return;
    }
    if (isMasuk && harga !== "" && fund === "") {
      setErrors({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
      return;
    }
    if (!isMasuk && kind === "JUAL" && unitValue !== "" && fund === "") {
      setErrors({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (isMasuk) {
        const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>("/api/stok/masuk", {
          method: "POST",
          body: {
            itemId,
            qty: Number(qty || 0),
            unitCost: harga === "" ? null : Number(harga),
            funding: "KAS_CT",
            fund: fund === "" ? null : fund,
            party: party.trim(),
            note: note.trim(),
            date,
          },
        });
        onSaved(`Barang masuk ${qty} ${res.data.item.unit} · stok ${formatNum(res.data.stock)}`);
      } else {
        const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>("/api/stok/keluar", {
          method: "POST",
          body: {
            itemId,
            qty: Number(qty || 0),
            kind,
            unitValue: kind === "JUAL" && unitValue !== "" ? Number(unitValue) : null,
            fund: fund === "" ? null : fund,
            party: party.trim(),
            pj: releasedBy.trim(),
            note: note.trim(),
            date,
          },
        });
        onSaved(`Barang keluar ${qty} ${res.data.item.unit} · sisa ${formatNum(res.data.stock)}`);
      }
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      if (fields) setErrors(fields);
      else setErrors({ qty: err instanceof Error ? err.message : "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field
          label={`Jumlah (${unit})`}
          error={errors.qty}
          hint={isMasuk ? undefined : stock !== undefined ? `Stok tersedia ${formatNum(stock)}` : undefined}
        >
          <NumberInput value={qty} onValueChange={setQty} placeholder="0" autoFocus />
        </Field>

        {isMasuk ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Harga satuan (Rp)" error={errors.unitCost} hint="Boleh dikosongkan">
              <NumberInput value={harga} onValueChange={setHarga} placeholder="0" />
            </Field>
            <Field
              label="Kantong keuangan"
              error={errors.fund}
              hint="Wajib bila harga diisi"
            >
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
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenis keluar" error={errors.kind}>
              <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as OutKind)}>
                {OUT_KIND_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            {kind === "JUAL" && (
              <Field
                label="Harga jual / unit (opsional)"
                error={errors.unitValue}
                hint="Diisi → otomatis jadi penjualan di Keuangan"
              >
                <NumberInput value={unitValue} onValueChange={setUnitValue} placeholder="0" />
              </Field>
            )}
            {kind === "JUAL" && (
              <Field
                label="Kantong keuangan"
                error={errors.fund}
                hint="Wajib bila harga jual diisi"
              >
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
            )}
          </div>
        )}
        {isMasuk && harga !== "" && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Harga × jumlah akan otomatis tercatat sebagai <b className="font-medium text-ink-2">pengeluaran</b>{" "}
            di Keuangan.
          </p>
        )}
        {!isMasuk && kind === "JUAL" && unitValue !== "" && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Qty × harga jual akan otomatis tercatat sebagai <b className="font-medium text-ink-2">penjualan</b>{" "}
            di Keuangan.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" error={errors.date}>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field
            label={isMasuk ? "Penanggung jawab" : "Yang mengeluarkan"}
            error={isMasuk ? errors.party : errors.pj}
            hint="Wajib diisi"
          >
            <input
              className={inputClass}
              value={isMasuk ? party : releasedBy}
              onChange={(e) => (isMasuk ? setParty(e.target.value) : setReleasedBy(e.target.value))}
              placeholder={isMasuk ? "Nama penyetor / pengirim" : "Nama yang menyerahkan barang"}
            />
          </Field>
        </div>

        {!isMasuk && (
          <Field label={buyerLabel} error={errors.party} hint="Wajib diisi">
            <input
              className={inputClass}
              value={party}
              onChange={(e) => setParty(e.target.value)}
              placeholder={buyerLabel}
            />
          </Field>
        )}

        <Field label="Catatan" error={errors.note}>
          <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={saving || !qty || partyMissing || releasedByMissing}
          >
            {saving ? "Menyimpan…" : isMasuk ? "Simpan masuk" : "Simpan keluar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
