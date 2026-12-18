"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import {
  FINANCE_FUND_OPTIONS,
  OUT_KIND_OPTIONS,
  craftingCategoryDisplayName,
  craftingOutKindLabel,
  type CraftingCategoryOption,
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
  craftingCategoryId?: number | null;
  craftingTitle?: string | null;
  depositedBy?: string | null;
  party: string | null;
  pj: string | null;
  date: string;
  note: string | null;
};

type RecentRunSuggestion = {
  id: number;
  categoryId: number | null;
  title: string;
  date: string;
};

/** Form modal untuk mencatat, menduplikat, & mengedit barang masuk / keluar dengan format yang sama. */
export function ItemTransaksiModal({
  title,
  itemId,
  unit,
  mode,
  stock,
  initial,
  isDuplicate = false,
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
  isDuplicate?: boolean;
  lockQty?: boolean;
  showDurab?: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isMasuk = mode === "masuk";
  const isEdit = Boolean(initial) && !isDuplicate;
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
  const [kindSelection, setKindSelection] = useState<string>(() => {
    if (initial?.kind === "CRAFTING" && initial.craftingCategoryId) {
      return `CRAFTING:${initial.craftingCategoryId}`;
    }
    return initial?.kind ?? "DISTRIBUSI";
  });
  const [craftingTitle, setCraftingTitle] = useState(initial?.craftingTitle ?? "");
  const [craftingCats, setCraftingCats] = useState<CraftingCategoryOption[]>([]);
  const [recentRuns, setRecentRuns] = useState<RecentRunSuggestion[]>([]);
  const [depositedBy, setDepositedBy] = useState(initial?.depositedBy ?? "");
  const [party, setParty] = useState(
    initial ? (isMasuk ? (initial.party ?? initial.pj ?? "") : (initial.party ?? "")) : "",
  );
  const [releasedBy, setReleasedBy] = useState(initial?.pj ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [date, setDate] = useState(initial ? initial.date.slice(0, 10) : hariIni());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isMasuk) return;
    let cancelled = false;
    api<{ data: { categories: CraftingCategoryOption[]; recentRuns: RecentRunSuggestion[] } }>(
      "/api/keuangan/crafting/categories",
    )
      .then((res) => {
        if (!cancelled) {
          setCraftingCats(res.data.categories);
          setRecentRuns(res.data.recentRuns);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMasuk]);

  const isCraftingWithCat = kindSelection.startsWith("CRAFTING:");
  const kind: OutKind =
    isCraftingWithCat || kindSelection === "CRAFTING"
      ? "CRAFTING"
      : (kindSelection as OutKind);
  const selectedCraftingCatId = isCraftingWithCat
    ? Number(kindSelection.slice("CRAFTING:".length))
    : null;
  const selectedCraftingCat = selectedCraftingCatId
    ? craftingCats.find((c) => c.id === selectedCraftingCatId)
    : undefined;

  const matchingRunTitles = selectedCraftingCatId
    ? Array.from(
        new Set(
          recentRuns
            .filter((r) => r.categoryId === selectedCraftingCatId && r.title.trim() !== "")
            .map((r) => r.title),
        ),
      )
    : [];

  const partyMissing = party.trim() === "";
  const releasedByMissing = !isMasuk && releasedBy.trim() === "";
  const buyerLabel =
    kind === "JUAL"
      ? "Nama pembeli"
      : kind === "WD"
        ? "Nama peminjam"
        : kind === "CRAFTING"
          ? "Pelaksana crafting / penerima"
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
    const craftingPayload =
      kind === "CRAFTING"
        ? {
            craftingCategoryId: selectedCraftingCatId,
            craftingTitle: craftingTitle.trim() || null,
            unitValue: unitValue !== "" ? Number(unitValue) : null,
          }
        : {
            craftingCategoryId: null,
            unitValue: kind === "JUAL" && unitValue !== "" ? Number(unitValue) : null,
          };

    try {
      if (isMasuk) {
        if (isEdit && initial) {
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
        if (isEdit && initial) {
          const res = await api<{ data: { item: { name: string; unit: string }; stock: number } }>(
            `/api/stok/keluar/${initial.id}`,
            {
              method: "PATCH",
              body: {
                ...(lockQty ? {} : { qty: Number(qty || 0) }),
                ...qualityPayload,
                kind,
                ...craftingPayload,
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
                ...craftingPayload,
                fund: kind === "JUAL" && fund !== "" ? fund : null,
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
      ? isEdit && initial
        ? `Stok tersedia ${formatNum(stock)} (maks ${formatNum(stock + initial.qty)} untuk transaksi ini)`
        : `Stok tersedia ${formatNum(stock)}`
      : undefined;

  const nonCraftingOptions = OUT_KIND_OPTIONS.filter((o) => o.value !== "CRAFTING");
  const showLegacyCrafting = kindSelection === "CRAFTING" || (initial?.kind === "CRAFTING" && !initial?.craftingCategoryId);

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
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jenis keluar" error={errors.kind ?? errors.craftingCategoryId}>
                <select
                  className={selectClass}
                  value={kindSelection}
                  onChange={(e) => {
                    const next = e.target.value;
                    setKindSelection(next);
                    if (!next.startsWith("CRAFTING:") && next !== "JUAL") {
                      setUnitValue("");
                    }
                  }}
                >
                  {nonCraftingOptions.slice(0, 3).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                  {craftingCats.map((c) => (
                    <option key={c.id} value={`CRAFTING:${c.id}`}>
                      {craftingOutKindLabel(c.name)}
                    </option>
                  ))}
                  {(showLegacyCrafting || craftingCats.length === 0) && (
                    <option value="CRAFTING">Dipakai crafting (umum)</option>
                  )}
                  {nonCraftingOptions.slice(3).map((o) => (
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
              {isCraftingWithCat && (
                <Field
                  label="HPP / unit (opsional)"
                  error={errors.unitValue}
                  hint="Kosongkan = otomatis dari harga modal stok (FIFO)"
                >
                  <NumberInput value={unitValue} onValueChange={setUnitValue} placeholder="Otomatis FIFO" />
                </Field>
              )}
            </div>

            {isCraftingWithCat && (
              <Field
                label="Nama batch crafting (opsional)"
                error={errors.craftingTitle}
                hint="Kosongkan untuk otomatis gabung di kategori & tanggal ini"
              >
                <input
                  className={inputClass}
                  list="crafting-run-titles"
                  value={craftingTitle}
                  onChange={(e) => setCraftingTitle(e.target.value)}
                  placeholder="Contoh: 33 PERKAKAS BESAR"
                />
                <datalist id="crafting-run-titles">
                  {matchingRunTitles.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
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
        {!isMasuk && isCraftingWithCat && (
          <p className="-mt-1 text-[11.5px] text-ink-3">
            Stok berkurang dan HPP bahan otomatis {isEdit ? "diperbarui" : "tercatat"} di tabel{" "}
            <b className="font-medium text-ink-2">
              Crafting {selectedCraftingCat ? craftingCategoryDisplayName(selectedCraftingCat.name) : ""}
            </b>{" "}
            pada halaman Keuangan.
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
