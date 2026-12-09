"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import {
  FUNDING_OPTIONS,
  ITEM_CATEGORY_OPTIONS,
  ORIGIN_OPTIONS,
  OUT_KIND_OPTIONS,
  type FundingSource,
  type ItemOption,
  type OutKind,
} from "@/lib/types";
import { Button, Field, PageHeader, Panel, inputClass, selectClass } from "@/components/ui";
import { useToast } from "@/components/toast";
import { formatNum, hariIni } from "@/lib/format";

type Hasil = { name: string; unit: string; stock: number };

export default function CatatPage() {
  const toast = useToast();
  const [options, setOptions] = useState<ItemOption[]>([]);

  const loadOptions = useCallback(async () => {
    try {
      const res = await api<{ data: ItemOption[] }>("/api/stok/options");
      setOptions(res.data);
    } catch {
      // dropdown kosong; error tampil saat submit
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOptions();
  }, [loadOptions]);

  return (
    <div>
      <PageHeader
        title="Catat stok"
        description="Satu kali catat, stok dan laporan ikut menyesuaikan."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <MasukForm
          options={options}
          onSaved={(hasil) => {
            loadOptions();
            toast(`Masuk dicatat: ${hasil.name} → stok ${formatNum(hasil.stock)} ${hasil.unit}`);
          }}
        />
        <KeluarForm
          options={options}
          onSaved={(hasil) => {
            loadOptions();
            toast(`Keluar dicatat: ${hasil.name} → sisa ${formatNum(hasil.stock)} ${hasil.unit}`);
          }}
        />
      </div>
    </div>
  );
}

function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Kategori">
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pilih kategori…</option>
        {ITEM_CATEGORY_OPTIONS.map((cat) => (
          <option key={cat.value} value={cat.value}>
            {cat.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function ItemSelect({
  value,
  onChange,
  options,
  category,
  onlyAvailable,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  options: ItemOption[];
  category: string;
  onlyAvailable?: boolean;
  error?: string;
}) {
  const items = options.filter((o) => o.category === category);

  return (
    <Field label="Barang" error={error} hint={!category ? "Pilih kategori dulu." : undefined}>
      <select
        className={selectClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!category}
      >
        <option value="">{category ? "Pilih barang…" : "Pilih kategori dulu"}</option>
        {items.map((o) => {
          const habis = onlyAvailable && o.stock <= 0;
          return (
            <option key={o.id} value={o.id} disabled={habis}>
              {o.name} — {habis ? "stok habis" : `${formatNum(o.stock)} ${o.unit}`}
            </option>
          );
        })}
      </select>
    </Field>
  );
}

function SuccessLine({ hasil }: { hasil: Hasil | null }) {
  if (!hasil) return null;
  return (
    <p className="rounded-field border border-ok/25 bg-ok-soft px-3 py-2 text-[12.5px] text-ok">
      Tersimpan. Stok <b>{hasil.name}</b> sekarang {formatNum(hasil.stock)} {hasil.unit}.
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Barang masuk                                                        */
/* ------------------------------------------------------------------ */

function MasukForm({ options, onSaved }: { options: ItemOption[]; onSaved: (h: Hasil) => void }) {
  const toast = useToast();
  const [category, setCategory] = useState("");
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [serials, setSerials] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [date, setDate] = useState("");
  // Tanggal diisi setelah mount supaya tidak ikut prerender (Next 16).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    setDate(hariIni());
  }, []);
  const [quality, setQuality] = useState("");
  const [funding, setFunding] = useState<FundingSource>("KAS_CT");
  const [origin, setOrigin] = useState("BELI");
  const [party, setParty] = useState("");
  const [pj, setPj] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);

  const selected = options.find((o) => String(o.id) === itemId);
  const isSerial = selected?.trackMode === "SERIAL";
  const snCount = serials.split(/[\s,;|]+/).filter(Boolean).length;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    setHasil(null);
    try {
      if (isSerial) {
        const res = await api<{
          data: { item: Hasil; created: number; duplicateInInput: number; alreadyExist: number; stock: number };
        }>("/api/berangkas/bulk", {
          method: "POST",
          body: {
            itemId: Number(itemId),
            serials,
            unitCost: unitCost === "" ? null : Number(unitCost),
            date,
          },
        });
        const d = res.data;
        setHasil({ name: d.item.name, unit: d.item.unit, stock: d.stock });
        setSerials("");
        setUnitCost("");
        toast(
          `${d.created} SN masuk${d.duplicateInInput ? ` · ${d.duplicateInInput} dobel dilewati` : ""}${
            d.alreadyExist ? ` · ${d.alreadyExist} sudah ada` : ""
          }`,
        );
        onSaved({ name: d.item.name, unit: d.item.unit, stock: d.stock });
        return;
      }

      const res = await api<{ data: { item: Hasil; stock: number } }>("/api/stok/masuk", {
        method: "POST",
        body: {
          itemId: itemId ? Number(itemId) : null,
          qty: qty === "" ? null : Number(qty),
          unitCost: unitCost === "" ? null : Number(unitCost),
          quality: quality === "" ? null : Number(quality),
          funding,
          origin,
          party,
          pj,
          note,
          date,
        },
      });
      setHasil({ name: res.data.item.name, unit: res.data.item.unit, stock: res.data.stock });
      setQty("");
      setUnitCost("");
      setQuality("");
      setParty("");
      setNote("");
      onSaved({ name: res.data.item.name, unit: res.data.item.unit, stock: res.data.stock });
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel className="p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">Barang masuk</h2>
        <span className="text-[11.5px] text-ink-3">beli · setoran · crafting</span>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <CategorySelect
          value={category}
          onChange={(v) => {
            setCategory(v);
            setItemId("");
          }}
        />
        <ItemSelect
          value={itemId}
          onChange={setItemId}
          options={options}
          category={category}
          error={errors.itemId}
        />

        {isSerial && (
          <Field
            label="Daftar SN"
            error={errors.serials}
            hint="Tempel banyak sekaligus — satu per baris, atau pisahkan spasi/koma. Maksimal 1.000."
          >
            <textarea
              className={`${inputClass} min-h-[132px] resize-y font-mono text-[12px]`}
              value={serials}
              onChange={(e) => setSerials(e.target.value)}
              placeholder={"17911049...\n17911050...\n17911051..."}
            />
          </Field>
        )}

        <div className={`grid gap-3 ${isSerial ? "" : "grid-cols-2"}`}>
          {!isSerial && (
            <Field label={`Jumlah${selected ? ` (${selected.unit})` : ""}`} error={errors.qty}>
              <input
                className={inputClass}
                type="number"
                min={1}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="0"
              />
            </Field>
          )}
          <Field label="Harga satuan (Rp)" error={errors.unitCost} hint="Boleh dikosongkan">
            <input
              className={inputClass}
              type="number"
              min={0}
              inputMode="numeric"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              placeholder="0"
            />
          </Field>
        </div>

        <Field label="Tanggal" error={errors.date}>
          <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <details className="rounded-field border border-line px-3 py-2">
          <summary className="cursor-pointer text-[12.5px] font-medium text-ink-2">
            Detail lain (opsional)
          </summary>
          <div className="mt-3 grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kesehatan (%)" error={errors.quality}>
                <input
                  className={inputClass}
                  type="number"
                  min={0}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(e.target.value)}
                  placeholder="—"
                />
              </Field>
              <Field label="Sumber dana" error={errors.funding}>
                <select
                  className={selectClass}
                  value={funding}
                  onChange={(e) => setFunding(e.target.value as FundingSource)}
                >
                  {FUNDING_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Asal barang" error={errors.origin}>
                <select className={selectClass} value={origin} onChange={(e) => setOrigin(e.target.value)}>
                  {ORIGIN_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Dari / pihak" error={errors.party}>
                <input className={inputClass} value={party} onChange={(e) => setParty(e.target.value)} placeholder="Nama" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="PJ" error={errors.pj}>
                <input className={inputClass} value={pj} onChange={(e) => setPj(e.target.value)} placeholder="Inisial / nama" />
              </Field>
              <Field label="Catatan" error={errors.note}>
                <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opsional" />
              </Field>
            </div>
          </div>
        </details>

        <SuccessLine hasil={hasil} />

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving || !itemId}>
            {saving ? "Menyimpan…" : isSerial ? (snCount ? `Simpan ${snCount} SN` : "Simpan SN") : "Simpan barang masuk"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Barang keluar                                                       */
/* ------------------------------------------------------------------ */

function KeluarForm({ options, onSaved }: { options: ItemOption[]; onSaved: (h: Hasil) => void }) {
  const toast = useToast();
  const [category, setCategory] = useState("");
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [kind, setKind] = useState<OutKind>("DISTRIBUSI");
  const [date, setDate] = useState("");
  // Tanggal diisi setelah mount supaya tidak ikut prerender (Next 16).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    setDate(hariIni());
  }, []);
  const [unitValue, setUnitValue] = useState("");
  const [party, setParty] = useState("");
  const [pj, setPj] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);

  const selected = options.find((o) => String(o.id) === itemId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    setHasil(null);
    try {
      const res = await api<{ data: { item: Hasil; stock: number } }>("/api/stok/keluar", {
        method: "POST",
        body: {
          itemId: itemId ? Number(itemId) : null,
          qty: qty === "" ? null : Number(qty),
          kind,
          unitValue: unitValue === "" ? null : Number(unitValue),
          party,
          pj,
          note,
          date,
        },
      });
      setHasil({ name: res.data.item.name, unit: res.data.item.unit, stock: res.data.stock });
      setQty("");
      setUnitValue("");
      setParty("");
      setNote("");
      onSaved({ name: res.data.item.name, unit: res.data.item.unit, stock: res.data.stock });
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel className="p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">Barang keluar</h2>
        <span className="text-[11.5px] text-ink-3">jual · distribusi · WD · hilang</span>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <CategorySelect
          value={category}
          onChange={(v) => {
            setCategory(v);
            setItemId("");
          }}
        />
        <ItemSelect
          value={itemId}
          onChange={setItemId}
          options={options}
          category={category}
          onlyAvailable
          error={errors.itemId}
        />

        {category && options.filter((o) => o.category === category).every((o) => o.stock <= 0) && (
          <p className="rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12px] text-bad">
            Tidak ada stok di kategori ini — tidak bisa dikeluarkan.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field
            label={`Jumlah${selected ? ` (${selected.unit})` : ""}`}
            error={errors.qty}
            hint={selected ? `Stok tersedia ${formatNum(selected.stock)} ${selected.unit}` : undefined}
          >
            <input
              className={inputClass}
              type="number"
              min={1}
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label="Jenis keluar" error={errors.kind}>
            <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as OutKind)}>
              {OUT_KIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Tanggal" error={errors.date}>
          <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <details className="rounded-field border border-line px-3 py-2">
          <summary className="cursor-pointer text-[12.5px] font-medium text-ink-2">
            Detail lain (opsional)
          </summary>
          <div className="mt-3 grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nilai satuan (Rp)" error={errors.unitValue}>
                <input
                  className={inputClass}
                  type="number"
                  min={0}
                  value={unitValue}
                  onChange={(e) => setUnitValue(e.target.value)}
                  placeholder="0"
                />
              </Field>
              <Field label="Untuk / pihak" error={errors.party}>
                <input className={inputClass} value={party} onChange={(e) => setParty(e.target.value)} placeholder="Nama / tujuan" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="PJ" error={errors.pj}>
                <input className={inputClass} value={pj} onChange={(e) => setPj(e.target.value)} placeholder="Inisial / nama" />
              </Field>
              <Field label="Catatan" error={errors.note}>
                <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opsional" />
              </Field>
            </div>
          </div>
        </details>

        <SuccessLine hasil={hasil} />

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            disabled={saving || !itemId || (selected ? selected.stock <= 0 : false)}
          >
            {saving ? "Menyimpan…" : "Simpan barang keluar"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
