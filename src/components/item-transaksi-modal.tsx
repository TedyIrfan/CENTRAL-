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

export type ItemTransaksiInitial = {
  id: number;
  qty: number;
  quality?: number | null;
  unitPrice: number | null;
  fund: FinanceFund | null;
  kind?: OutKind | null;
  depositedBy?: string | null;
  party: string | null;
  pj: string | null;
  date: string;
  note: string | null;
};

/** Form modal untuk mencatat & mengedit barang masuk / keluar dengan format yang sama. */
export function ItemTransaksiModal({
  title,
  itemId,
  unit,
  mode,
  stock,
  initial,
  lockQty = false,
  showDurab = false,
  onClose,
  onSaved,
}: {
  title: string;
  itemId: number;
  unit: string;
  mode: "masuk" | "keluar";
  stock?: number;
  initial?: ItemTransaksiInitial;
  lockQty?: boolean;
  showDurab?: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isMasuk = mode === "masuk";
  const isEdit = Boolean(initial);
  const withDurab = showDurab || (initial?.quality !== null && initial?.quality !== undefined);

  const [qty, setQty] = useState(initial ? String(initial.qty) : "");
  const [quality, setQuality] = useState(
    initial?.quality !== null && initial?.quality !== undefined ? String(initial.quality) : "",
  );
  const [harga, setHarga] = useState(
    isMasuk && initial?.unitPrice !== null && initial?.unitPrice !== undefined
      ? String(initial.unitPrice)
      : "",
  );
  const [fund, setFund] = useState<FinanceFund | "">(initial?.fund ?? "");
  const [unitValue, setUnitValue] = useState(
    !isMasuk && initial?.unitPrice !== null && initial?.unitPrice !== undefined
      ? String(initial.unitPrice)
      : "",
  );
  const [kind, setKind] = useState<OutKind>(initial?.kind ?? "DISTRIBUSI");
  const [depositedBy, setDepositedBy] = useState(initial?.depositedBy ?? "");
  const [party, setParty] = useState(
    initial ? (isMasuk ? (initial.party ?? initial.pj ?? "") : (initial.party ?? "")) : "",
  );
  const [releasedBy, setReleasedBy] = useState(initial?.pj ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [date, setDate] = useState(initial ? initial.date.slice(0, 10) : hariIni());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const partyMissing = party.trim() === "";
  const releasedByMissing = !isMasuk && releasedBy.trim() === "";
  const buyerLabel =
    kind === "JUAL"
      ? "Nama pembeli"
      : kind === "WD"
        ? "Nama peminjam"
        : kind === "HILANG" || kind === "DILOOTING"
          ? "Terakhir dipegang"
          : "Penerima / pemegang";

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
    if (isMasuk && harga !== "" && Number(harga) > 0 && fund === "") {
      setErrors({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
      return;
    }
    if (!isMasuk && kind === "JUAL" && unitValue !== "" && Number(unitValue) > 0 && fund === "") {
      setErrors({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
      return;
    }
    if (withDurab && quality !== "") {
      const q = Number(quality);
      if (!Number.isInteger(q) || q < 0 || q > 100) {
        setErrors({ quality: "Durab harus bilangan bulat 0–100" });
        return;
      }
    }
    setErrors({});
    setSaving(true);
    const qualityPayload = withDurab ? { quality: quality === "" ? null : Number(quality) } : {};
    try {
      if (isMasuk) {
        if (initial) {
          const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>(
            `/api/stok/masuk/${initial.id}`,
            {
              method: "PATCH",
              body: {
                ...(lockQty ? {} : { qty: Number(qty || 0) }),
                ...qualityPayload,
                unitCost: harga === "" ? null : Number(harga),
                fund: fund === "" ? null : fund,
                depositedBy: depositedBy.trim() || null,
                party: party.trim(),
                note: note.trim(),
                date,
              },
            },
          );
          onSaved(`Barang masuk diperbarui · stok ${formatNum(res.data.stock)} ${res.data.item.unit}`);
        } else {
          const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>(
            "/api/stok/masuk",
            {
              method: "POST",
              body: {
                itemId,
                qty: Number(qty || 0),
                ...qualityPayload,
                unitCost: harga === "" ? null : Number(harga),
                funding: "KAS_CT",
                fund: fund === "" ? null : fund,
                depositedBy: depositedBy.trim() || null,
                party: party.trim(),
                note: note.trim(),
                date,
              },
            },
          );
          onSaved(`Barang masuk ${qty} ${res.data.item.unit} · stok ${formatNum(res.data.stock)}`);
        }
      } else {
        if (initial) {
          const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>(
            `/api/stok/keluar/${initial.id}`,
            {
              method: "PATCH",
              body: {
                ...(lockQty ? {} : { qty: Number(qty || 0) }),
                ...qualityPayload,
                kind,
                unitValue: kind === "JUAL" && unitValue !== "" ? Number(unitValue) : null,
                fund: kind === "JUAL" && fund !== "" ? fund : null,
                party: party.trim(),
                pj: releasedBy.trim(),
                note: note.trim(),
                date,
              },
            },
          );
          onSaved(`Barang keluar diperbarui · sisa ${formatNum(res.data.stock)} ${res.data.item.unit}`);
        } else {
          const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>(
            "/api/stok/keluar",
            {
              method: "POST",
              body: {
                itemId,
                qty: Number(qty || 0),
                ...qualityPayload,
                kind,
                unitValue: kind === "JUAL" && unitValue !== "" ? Number(unitValue) : null,
                fund: fund === "" ? null : fund,
                party: party.trim(),
                pj: releasedBy.trim(),
                note: note.trim(),
                date,
              },
            },
          );
          onSaved(`Barang keluar ${qty} ${res.data.item.unit} · sisa ${formatNum(res.data.stock)}`);
        }
      }
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      if (fields) setErrors(fields);
      else setErrors({ qty: err instanceof Error ? err.message : "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  }

  const qtyHint = lockQty
    ? "Jumlah senjata mengikuti daftar SN — kelola SN di halaman senjata"
    : !isMasuk && stock !== undefined
      ? initial
        ? `Stok tersedia ${formatNum(stock)} (maks ${formatNum(stock + initial.qty)} untuk transaksi ini)`
        : `Stok tersedia ${formatNum(stock)}`
      : undefined;

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className={withDurab ? "grid gap-3 sm:grid-cols-2" : undefined}>
          <Field label={`Jumlah (${unit})`} error={errors.qty} hint={qtyHint}>
            <NumberInput
              value={qty}
              onValueChange={setQty}
              placeholder="0"
              disabled={lockQty}
              autoFocus={!lockQty}
            />
          </Field>
          {withDurab && (
            <Field label="Durab (%)" error={errors.quality} hint="0–100% (opsional)">
              <NumberInput value={quality} onValueChange={setQuality} placeholder="100" />
            </Field>
          )}
        </div>

        {isMasuk ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Harga modal (Rp)" error={errors.unitCost} hint="Boleh dikosongkan">
              <NumberInput value={harga} onValueChange={setHarga} placeholder="0" />
            </Field>
            <Field label="Kantong keuangan" error={errors.fund} hint="Wajib bila harga diisi">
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
              <Field label="Kantong keuangan" error={errors.fund} hint="Wajib bila harga jual diisi">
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
        {isMasuk && harga !== "" && Number(harga) > 0 && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Harga × jumlah akan otomatis {isEdit ? "diperbarui" : "tercatat"} sebagai{" "}
            <b className="font-medium text-ink-2">pengeluaran</b> di Keuangan.
          </p>
        )}
        {!isMasuk && kind === "JUAL" && unitValue !== "" && Number(unitValue) > 0 && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Qty × harga jual akan otomatis {isEdit ? "diperbarui" : "tercatat"} sebagai{" "}
            <b className="font-medium text-ink-2">penjualan</b> di Keuangan.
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
              placeholder={isMasuk ? "Yang memasukkan / mencatat" : "Nama yang menyerahkan barang"}
            />
          </Field>
        </div>

        {isMasuk ? (
          <Field label="Nama setor" error={errors.depositedBy} hint="Opsional — nama anggota / orang yang menyetor">
            <input
              className={inputClass}
              value={depositedBy}
              onChange={(e) => setDepositedBy(e.target.value)}
              placeholder="Nama penyetor barang"
            />
          </Field>
        ) : (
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
            {saving
              ? "Menyimpan…"
              : isEdit
                ? "Simpan perubahan"
                : isMasuk
                  ? "Simpan masuk"
                  : "Simpan keluar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
