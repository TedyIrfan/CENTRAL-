"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { FINANCE_FUND_OPTIONS, type FinanceFund } from "@/lib/types";
import { Modal } from "@/components/modal";
import { Button, inputClass, selectClass } from "@/components/ui";
import { formatRp, hariIni } from "@/lib/format";
import { SnSerialsInput, countSerials } from "@/components/sn-serials-input";
import { NumberInput } from "@/components/number-input";

/** Catat barang keluar senjata (jual, alokasi, pinjam, jaminan, hilang, dilooting) per SN. */
export function SnKeluarModal({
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
  const [kind, setKind] = useState("JUAL");
  const [holder, setHolder] = useState("");
  const [releasedBy, setReleasedBy] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(hariIni());
  const [unitValue, setUnitValue] = useState("");
  const [fund, setFund] = useState<FinanceFund | "">("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isLepas = kind === "LEPAS_ALOKASI";
  const count = countSerials(serials);
  const holderMissing = !isLepas && holder.trim() === "";
  const noteMissing = !isLepas && note.trim() === "";
  const releasedByMissing = releasedBy.trim() === "";
  const holderLabel =
    kind === "JUAL"
      ? "Nama pembeli"
      : kind === "ALOKASI"
        ? "Nama calon pembeli"
        : kind === "DIPINJAM"
          ? "Nama peminjam"
          : kind === "JAMINAN"
            ? "Nama penjamin"
            : "Terakhir dipegang";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (holderMissing) {
      setError(
        kind === "ALOKASI"
          ? "Isi dulu nama calon pembeli."
          : "Isi dulu nama pembeli / pemegang barang.",
      );
      return;
    }
    if (noteMissing) {
      setError("Keterangan wajib diisi — tuliskan untuk apa barang keluar.");
      return;
    }
    if (releasedByMissing) {
      setError("Isi dulu siapa yang mengeluarkan barang.");
      return;
    }
    if (kind === "JUAL" && unitValue !== "" && fund === "") {
      setError("Pilih kantong keuangan (Uang Putih / Uang Merah) dulu.");
      return;
    }
    setSaving(true);
    try {
      const res = await api<{
        data: {
          created: number;
          notFound: number;
          notAvailable: number;
          action: string;
          saleTotal: number | null;
        };
      }>("/api/berangkas/wd-bulk", {
        method: "POST",
        body: {
          itemId,
          serials,
          kind,
          unitValue: kind === "JUAL" && unitValue !== "" ? Number(unitValue) : null,
          fund: fund === "" ? null : fund,
          holder: isLepas ? null : holder.trim(),
          releasedBy: releasedBy.trim(),
          note: note.trim(),
          date,
        },
      });
      const d = res.data;
      onSaved(
        `${d.created} SN ${d.action}${d.saleTotal ? ` · ${formatRp(d.saleTotal)}` : ""}${
          d.notFound ? ` · ${d.notFound} tidak ditemukan` : ""
        }${d.notAvailable ? ` · ${d.notAvailable} status tidak cocok` : ""}`,
      );
    } catch (err) {
      const fields = (err as { fields?: Record<string, string> }).fields;
      setError(
        fields?.serials ??
          fields?.fund ??
          fields?.durability ??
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

  const title =
    kind === "ALOKASI" ? "Alokasi" : kind === "LEPAS_ALOKASI" ? "Lepas alokasi" : "Barang keluar";
  const submitLabel =
    kind === "ALOKASI" ? "Alokasi" : kind === "LEPAS_ALOKASI" ? "Lepas Alokasi" : "Barang Keluar";

  return (
    <Modal title={`${title} — ${name}`} onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-3">
        <SnSerialsInput value={serials} onChange={setSerials} unit={unit} />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Tanggal</span>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">Jenis transaksi</span>
            <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="JUAL">Jual</option>
              <option value="ALOKASI">Alokasi (belum bayar)</option>
              <option value="LEPAS_ALOKASI">Lepas alokasi</option>
              <option value="DIPINJAM">Pinjam</option>
              <option value="JAMINAN">Jaminan</option>
              <option value="HILANG">Hilang</option>
              <option value="DILOOTING">Dilooting</option>
            </select>
          </label>
          {kind === "JUAL" && (
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">
                Harga jual / unit (opsional)
              </span>
              <NumberInput value={unitValue} onValueChange={setUnitValue} placeholder="0" />
              <span className="mt-1 block text-[11.5px] text-ink-3">
                Diisi → otomatis jadi penjualan di Keuangan.
              </span>
            </label>
          )}
          {kind === "JUAL" && (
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
              <span className="mt-1 block text-[11.5px] text-ink-3">
                Wajib bila harga jual diisi.
              </span>
            </label>
          )}
        </div>
        {kind === "ALOKASI" && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Unit disisihkan untuk calon pembeli. Stok tidak dipotong sampai SN yang sama ditandai
            Jual.
          </p>
        )}
        {kind === "LEPAS_ALOKASI" && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Unit kembali ke status Tersedia dan bisa dialokasikan atau dijual lagi.
          </p>
        )}

        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-2">
            Nama penanggung jawab{" "}
            <span className="font-normal text-ink-3">(wajib)</span>
          </span>
          <input
            className={inputClass}
            value={releasedBy}
            onChange={(e) => setReleasedBy(e.target.value)}
          />
        </label>

        {!isLepas && (
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-2">
              {holderLabel} <span className="font-normal text-ink-3">(wajib)</span>
            </span>
            <input
              className={inputClass}
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-2">
            Keterangan{" "}
            {!isLepas && <span className="font-normal text-ink-3">(wajib)</span>}
          </span>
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
            disabled={saving || count === 0 || holderMissing || noteMissing || releasedByMissing}
          >
            {saving ? "Menyimpan…" : submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
