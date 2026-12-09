import { FinanceFund, FinanceKind } from "@prisma/client";
import { ApiError } from "@/lib/errors";

export type Fields = Record<string, string>;

export const FUNDS = Object.values(FinanceFund) as string[];
const KINDS = Object.values(FinanceKind) as string[];

export function fail(fields: Fields): never {
  throw new ApiError(422, "Validasi gagal", fields);
}

// ---------- parsing ----------

export function parseFund(v: unknown, errors: Fields): FinanceFund | undefined {
  if (typeof v !== "string" || !FUNDS.includes(v)) {
    errors.fund = `Kantong harus salah satu dari: ${FUNDS.join(", ")}`;
    return;
  }
  return v as FinanceFund;
}

export function parseKind(v: unknown, errors: Fields): FinanceKind | undefined {
  if (typeof v !== "string" || !KINDS.includes(v)) {
    errors.kind = `Jenis harus salah satu dari: ${KINDS.join(", ")}`;
    return;
  }
  return v as FinanceKind;
}

export function parseDate(v: unknown, errors: Fields): Date | undefined {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    errors.date = "Tanggal harus format YYYY-MM-DD";
    return;
  }
  const [y, m, d] = v.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
    errors.date = "Tanggal tidak valid";
    return;
  }
  return parsed;
}

export function parseOptionalInt(v: unknown, max = 2_000_000_000): number | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > max) return undefined;
  return n;
}

export function parseText(v: unknown, max: number): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const s = v.trim().replace(/\s+/g, " ");
  return s === "" ? null : s.slice(0, max);
}

export type EntryValues = {
  fund: FinanceFund;
  kind: FinanceKind;
  date: Date;
  dateLabel: string | null;
  groupName: string | null;
  itemName: string;
  qty: number | null;
  qtyText: string | null;
  unitPrice: number | null;
  debit: number;
  credit: number;
  pj: string | null;
  note: string | null;
};

export type ExistingEntry = {
  fund: FinanceFund;
  kind: FinanceKind;
  date: Date;
  dateLabel: string | null;
  groupName: string | null;
  itemName: string;
  qty: number | null;
  qtyText: string | null;
  unitPrice: number | null;
  debit: number;
  credit: number;
  pj: string | null;
  note: string | null;
};

export function entryValues(input: Record<string, unknown>, existing?: ExistingEntry): EntryValues {
  const errors: Fields = {};

  const fund =
    input.fund !== undefined || !existing
      ? parseFund(input.fund, errors)
      : existing.fund;
  const kind =
    input.kind !== undefined || !existing
      ? parseKind(input.kind, errors)
      : existing.kind;
  const date =
    input.date !== undefined || !existing ? parseDate(input.date, errors) : existing.date;

  const itemNameRaw =
    input.itemName !== undefined || !existing
      ? parseText(input.itemName, 120)
      : existing.itemName;
  if (!itemNameRaw) errors.itemName = "Nama barang / keterangan wajib diisi";

  const groupName =
    input.groupName !== undefined ? (parseText(input.groupName, 80) ?? null) : (existing?.groupName ?? null);
  const qtyText =
    input.qtyText !== undefined ? (parseText(input.qtyText, 40) ?? null) : (existing?.qtyText ?? null);
  const pj = input.pj !== undefined ? (parseText(input.pj, 80) ?? null) : (existing?.pj ?? null);
  const note = input.note !== undefined ? (parseText(input.note, 300) ?? null) : (existing?.note ?? null);
  const dateLabel =
    input.dateLabel !== undefined ? (parseText(input.dateLabel, 120) ?? null) : (existing?.dateLabel ?? null);

  const qty = input.qty !== undefined ? parseOptionalInt(input.qty) : (existing?.qty ?? null);
  if (input.qty !== undefined && input.qty !== null && input.qty !== "" && qty === undefined) {
    errors.qty = "Qty harus bilangan bulat";
  }
  const unitPrice =
    input.unitPrice !== undefined ? parseOptionalInt(input.unitPrice) : (existing?.unitPrice ?? null);
  if (
    input.unitPrice !== undefined &&
    input.unitPrice !== null &&
    input.unitPrice !== "" &&
    unitPrice === undefined
  ) {
    errors.unitPrice = "Harga satuan harus bilangan bulat";
  }

  const debit = parseOptionalInt(input.debit);
  if (input.debit !== undefined && debit === undefined) errors.debit = "Debit tidak valid";
  const credit = parseOptionalInt(input.credit);
  if (input.credit !== undefined && credit === undefined) errors.credit = "Kredit tidak valid";

  const finalDebit = input.debit !== undefined ? (debit ?? 0) : (existing?.debit ?? 0);
  const finalCredit = input.credit !== undefined ? (credit ?? 0) : (existing?.credit ?? 0);

  if (finalDebit === 0 && finalCredit === 0) {
    errors.debit = "Isi debit atau kredit";
  }
  if (finalDebit > 0 && finalCredit > 0) {
    errors.credit = "Isi salah satu saja: debit atau kredit";
  }

  const finalKind = kind ?? "PENGELUARAN";
  if (finalKind === "PENJUALAN" && finalDebit > 0) {
    errors.debit = "Penjualan dicatat di kredit";
  }
  if ((finalKind === "PENGELUARAN" || finalKind === "HUTANG") && finalCredit > 0) {
    errors.credit = "Pengeluaran / hutang dicatat di debit";
  }

  if (Object.keys(errors).length) fail(errors);

  return {
    fund: fund as FinanceFund,
    kind: finalKind,
    date: date as Date,
    dateLabel,
    groupName,
    itemName: itemNameRaw as string,
    qty: qty ?? null,
    qtyText,
    unitPrice: unitPrice ?? null,
    debit: finalDebit,
    credit: finalCredit,
    pj,
    note,
  };
}
