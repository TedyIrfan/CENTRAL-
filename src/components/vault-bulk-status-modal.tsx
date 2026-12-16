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
import { NumberInput } from "@/components/number-input";
import { formatRp, hariIni } from "@/lib/format";

const OUT_STATUSES: VaultStatus[] = ["TERJUAL", "DIPINJAM", "JAMINAN", "HILANG", "DILOOTING", "RUSAK"];

function holderLabelFor(status: VaultStatus) {
  if (status === "TERJUAL") return "Nama pembeli";
  if (status === "DIALOKASIKAN") return "Nama calon pembeli";
  if (status === "DIPINJAM") return "Nama peminjam";
  if (status === "JAMINAN") return "Nama penjamin";
  return "Terakhir dipegang";
}

function commonString(values: (string | null)[]): string {
  const cleaned = values.map((v) => v?.trim() ?? "");
  if (cleaned.length === 0) return "";
  const first = cleaned[0];
  return cleaned.every((v) => v === first) ? first : "";
}

function commonNumber(values: (number | null)[]): string {
  if (values.length === 0) return "";
  const first = values[0];
  if (first === null) return "";
  return values.every((v) => v === first) ? String(first) : "";
}

function defaultTargetStatus(items: VaultItem[]): VaultStatus {
  // Kalau semua unit yang dipilih berstatus Dialokasikan, tujuan paling umum adalah Terjual.
  if (items.length > 0 && items.every((it) => it.status === "DIALOKASIKAN")) {
    return "TERJUAL";
  }
  if (items.length > 0 && items.every((it) => it.status === "TERSEDIA")) {
    return "DIALOKASIKAN";
  }
  return "TERJUAL";
}

/** Modal ubah status banyak unit SN sekaligus dari baris yang diceklis. */
export function VaultBulkStatusModal({
  items,
  onClose,
  onSaved,
}: {
  items: VaultItem[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [status, setStatus] = useState<VaultStatus>(() => defaultTargetStatus(items));
  const [leftAt, setLeftAt] = useState(hariIni());
  const [holder, setHolder] = useState(() => commonString(items.map((it) => it.holder)));
  const [releasedBy, setReleasedBy] = useState(() => commonString(items.map((it) => it.releasedBy)));
  const [salePrice, setSalePrice] = useState(() => commonNumber(items.map((it) => it.salePrice)));
  const [saleFund, setSaleFund] = useState<FinanceFund | "">(() => {
    const first = items[0]?.saleFund ?? "";
    return items.every((it) => (it.saleFund ?? "") === first) ? first : "";
  });
  const [note, setNote] = useState(() => commonString(items.map((it) => it.note)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const isOut = OUT_STATUSES.includes(status);
  const hasExitSection = status !== "TERSEDIA";
  const hasMixedHolder = new Set(items.map((it) => it.holder?.trim() ?? "")).size > 1;
  const hasMixedNote = new Set(items.map((it) => it.note?.trim() ?? "")).size > 1;

  const anyEffectiveSalePrice =
    status === "TERJUAL" &&
    (salePrice !== ""
      ? Number(salePrice) > 0
      : items.some((it) => it.salePrice !== null && it.salePrice > 0));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});

    if (anyEffectiveSalePrice && saleFund === "") {
      setErrors({ saleFund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
      return;
    }

    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        ids: items.map((it) => it.id),
        status,
      };
      if (isOut && leftAt) body.leftAt = leftAt;
      if (hasExitSection) {
        if (holder.trim() !== "") body.holder = holder.trim();
        if (releasedBy.trim() !== "") body.releasedBy = releasedBy.trim();
        if (salePrice !== "") body.salePrice = Number(salePrice);
        if (status === "TERJUAL" && saleFund !== "") body.saleFund = saleFund;
      }
      if (note.trim() !== "") body.note = note.trim();

      const res = await api<{
        data: { updated: number; status: VaultStatus; saleTotal: number | null };
      }>("/api/berangkas/bulk-status", {
        method: "PATCH",
        body,
      });

      const label = VAULT_STATUS_OPTIONS.find((o) => o.value === res.data.status)?.label ?? res.data.status;
      onSaved(
        `${res.data.updated} unit diubah ke ${label}${
          res.data.saleTotal ? ` · ${formatRp(res.data.saleTotal)}` : ""
        }`,
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else setErrors({ status: err instanceof Error ? err.message : "Gagal memperbarui status" });
    } finally {
      setSaving(false);
    }
  }

  const previewSns = items
    .slice(0, 6)
    .map((it) => it.serialNumber ?? it.name)
    .join(", ");

  return (
    <Modal title={`Ubah status ${items.length} unit terpilih`} onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded-field border border-line bg-surface-2/50 px-3 py-2 text-[12px] text-ink-2">
          <div className="font-medium text-ink">{items.length} unit akan diperbarui sekaligus</div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-ink-3" title={previewSns}>
            {previewSns}
            {items.length > 6 ? ` (+${items.length - 6} lainnya)` : ""}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status tujuan" error={errors.status}>
            <select
              className={selectClass}
              value={status}
              onChange={(e) => setStatus(e.target.value as VaultStatus)}
              autoFocus
            >
              {VAULT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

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
        </div>

        {status === "TERSEDIA" ? (
          <p className="text-[12px] text-ink-3">
            Unit akan dikembalikan ke status <b>Tersedia</b>. Tanggal keluar, nama pemegang, dan
            catatan keluar/Keuangan terkait otomatis disesuaikan.
          </p>
        ) : (
          <div className="space-y-3 rounded-field border border-line bg-surface-2/40 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              {status === "DIALOKASIKAN" ? "Data alokasi" : "Data keluar"}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={holderLabelFor(status)}
                error={errors.holder}
                hint={hasMixedHolder ? "Kosongkan untuk pertahankan nama masing-masing unit" : undefined}
              >
                <input
                  className={inputClass}
                  value={holder}
                  onChange={(e) => setHolder(e.target.value)}
                  placeholder={hasMixedHolder ? "Pertahankan data lama" : holderLabelFor(status)}
                />
              </Field>
              <Field
                label="Nama penanggung jawab"
                error={errors.releasedBy}
                hint="Kosongkan untuk pertahankan PJ lama"
              >
                <input
                  className={inputClass}
                  value={releasedBy}
                  onChange={(e) => setReleasedBy(e.target.value)}
                  placeholder="Yang mengeluarkan"
                />
              </Field>
              <Field
                label={status === "TERJUAL" ? "Harga terjual / unit (Rp)" : "Harga (Rp, opsional)"}
                error={errors.salePrice}
                hint="Kosongkan untuk pertahankan harga lama"
              >
                <NumberInput value={salePrice} onValueChange={setSalePrice} placeholder="0" />
              </Field>
              {status === "TERJUAL" && (
                <Field
                  label="Kantong keuangan"
                  error={errors.saleFund}
                  hint={anyEffectiveSalePrice ? "Wajib bila ada harga terjual" : "Opsional"}
                >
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
            </div>
            {status === "TERJUAL" && (
              <p className="text-[11px] text-ink-3">
                Unit yang ditandai Terjual otomatis mengurangi stok akhir dan tersinkron ke penjualan Keuangan.
              </p>
            )}
          </div>
        )}

        <Field
          label="Keterangan (opsional)"
          error={errors.note}
          hint={hasMixedNote ? "Kosongkan untuk pertahankan keterangan masing-masing unit" : "Kosongkan bila tidak ingin mengubah keterangan"}
        >
          <textarea
            className={`${inputClass} min-h-[56px] resize-y`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: lunas pesanan GHO"
            maxLength={300}
          />
        </Field>

        {errors.ids && <p className="text-[12px] text-bad">{errors.ids}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Menyimpan…" : `Ubah ${items.length} unit`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
