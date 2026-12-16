import {
  VAULT_STATUS_OPTIONS,
  supportsDurab,
  type StockRow,
  type VaultItem,
} from "@/lib/types";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import type { ItemTxRow } from "@/lib/stok-riwayat";

/** Salin teks ke clipboard (aman di HTTPS maupun HTTP lokal). */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke textarea di bawah
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  } catch {
    return false;
  }
}

function statusLabel(status: VaultItem["status"]): string {
  return VAULT_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

/** Format 1 unit SN senjata menjadi satu baris teks siap tempel. */
export function formatVaultUnitLine(it: VaultItem, includeName = true): string {
  const parts: string[] = [];
  if (includeName) parts.push(it.name);
  if (it.serialNumber) parts.push(`SN: ${it.serialNumber}`);
  if (it.durability !== null) parts.push(`Durab: ${it.durability}%`);
  parts.push(`Status: ${statusLabel(it.status)}`);
  if (it.holder) parts.push(`Pembeli/Pemegang: ${it.holder}`);
  if (it.depositedBy) parts.push(`Setor: ${it.depositedBy}`);
  const out = ["TERJUAL", "DIPINJAM", "JAMINAN", "HILANG", "DILOOTING", "RUSAK"].includes(it.status);
  const allocated = it.status === "DIALOKASIKAN";
  const pj = out || allocated ? (it.releasedBy ?? it.enteredBy) : it.enteredBy;
  if (pj) parts.push(`PJ: ${pj}`);
  if ((out || allocated) && it.salePrice !== null) parts.push(`Harga: ${formatRp(it.salePrice)}`);
  if (it.acquiredAt) parts.push(`Masuk: ${formatTanggal(it.acquiredAt)}`);
  if (it.leftAt) parts.push(`Keluar: ${formatTanggal(it.leftAt)}`);
  if (it.note) parts.push(`Catatan: ${it.note}`);
  return parts.join(" | ");
}

/** Format 1 atau beberapa unit SN senjata untuk copas cepat. */
export function formatVaultUnitsCopy(items: VaultItem[], includeName = true): string {
  if (items.length === 1) return formatVaultUnitLine(items[0], includeName);
  return items.map((it, idx) => `${idx + 1}. ${formatVaultUnitLine(it, includeName)}`).join("\n");
}

/** Format daftar SN saja (satu per baris) untuk tempel cepat ke Discord atau form keluar. */
export function formatVaultSerialsCopy(items: VaultItem[]): string {
  return items
    .map((it) => it.serialNumber)
    .filter((sn): sn is string => Boolean(sn))
    .join("\n");
}

/** Format 1 baris barang katalog Berangkas. */
export function formatStockRowLine(row: StockRow): string {
  if (row.trackMode === "SERIAL") {
    const parts = [
      `${row.name} (${row.categoryLabel})`,
      `Stok akhir: ${formatNum(row.ledger?.akhir ?? 0)} ${row.unit}`,
      `Awal: ${formatNum(row.ledger?.awal ?? 0)}`,
      `Terjual: ${formatNum(row.ledger?.keluar ?? 0)}`,
    ];
    if (row.units?.dialokasikan) parts.push(`Dialokasikan: ${formatNum(row.units.dialokasikan)}`);
    if (row.units?.dipinjam) parts.push(`Dipinjam: ${formatNum(row.units.dipinjam)}`);
    if (row.units?.jaminan) parts.push(`Jaminan: ${formatNum(row.units.jaminan)}`);
    if (row.units?.hilang) parts.push(`Hilang: ${formatNum(row.units.hilang)}`);
    if (row.units?.dilooting) parts.push(`Dilooting: ${formatNum(row.units.dilooting)}`);
    if (row.latestDepositor) parts.push(`Setor terakhir: ${row.latestDepositor}`);
    return parts.join(" | ");
  }

  const parts = [
    `${row.name} (${row.categoryLabel})`,
    `Stok: ${formatNum(row.stock)} ${row.unit}`,
  ];
  if (supportsDurab(row) && row.latestQuality !== null && row.latestQuality !== undefined) {
    parts.push(`Durab: ${row.latestQuality}%`);
  }
  parts.push(`Status: ${row.stock > 0 ? "Tersedia" : "Habis"}`);
  if (row.latestDepositor) parts.push(`Setor terakhir: ${row.latestDepositor}`);
  return parts.join(" | ");
}

/** Format 1 atau beberapa barang katalog Berangkas untuk copas cepat. */
export function formatStockRowsCopy(rows: StockRow[]): string {
  if (rows.length === 1) return formatStockRowLine(rows[0]);
  return rows.map((r, idx) => `${idx + 1}. ${formatStockRowLine(r)}`).join("\n");
}

/** Format 1 transaksi riwayat barang non-senjata. */
export function formatItemTxLine(row: ItemTxRow, itemName: string, unit: string): string {
  const isMasuk = row.mode === "masuk";
  const parts = [
    formatTanggal(row.date),
    isMasuk ? `Masuk (${row.label})` : row.label === "Jual" ? "Terjual" : `Keluar (${row.label})`,
    itemName,
    `${isMasuk ? "+" : "-"}${formatNum(row.qty)} ${unit}`,
  ];
  if (row.quality !== null) parts.push(`Durab: ${row.quality}%`);
  if (row.totalValue !== null) parts.push(`Nilai: ${formatRp(row.totalValue)}`);
  if (row.depositedBy) parts.push(`Setor: ${row.depositedBy}`);
  if (row.pj) parts.push(`PJ: ${row.pj}`);
  if (row.buyer) parts.push(`Pembeli/Pihak: ${row.buyer}`);
  if (row.note) parts.push(`Catatan: ${row.note}`);
  return parts.join(" | ");
}

/** Format 1 atau beberapa transaksi riwayat barang non-senjata. */
export function formatItemTxRowsCopy(rows: ItemTxRow[], itemName: string, unit: string): string {
  if (rows.length === 1) return formatItemTxLine(rows[0], itemName, unit);
  return rows.map((r, idx) => `${idx + 1}. ${formatItemTxLine(r, itemName, unit)}`).join("\n");
}
