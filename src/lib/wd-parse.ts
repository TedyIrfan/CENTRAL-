import { WdStatus } from "@prisma/client";
import { ApiError } from "@/lib/errors";
import { parseDateInput, todayWib } from "@/lib/dates";

export const STATUSES = Object.values(WdStatus) as string[];

export type Fields = Record<string, string>;

export function fail(fields: Fields): never {
  throw new ApiError(422, "Validasi gagal", fields);
}

// ---------- validasi ----------

export function parseMemberId(v: unknown, errors: Fields): number | undefined {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 2147483647) {
    errors.memberId = "Anggota wajib dipilih";
    return;
  }
  return v;
}

export function parseItemName(v: unknown, errors: Fields): string | undefined {
  if (typeof v !== "string" || v.trim() === "") {
    errors.itemName = "Jenis barang wajib diisi";
    return;
  }
  const name = v.trim().replace(/\s+/g, " ");
  if (name.length < 2) {
    errors.itemName = "Jenis barang minimal 2 karakter";
    return;
  }
  if (name.length > 100) {
    errors.itemName = "Jenis barang maksimal 100 karakter";
    return;
  }
  return name;
}

export function parseSerial(v: unknown, required: boolean, errors: Fields): string | null | undefined {
  if (v === null || (typeof v === "string" && v.trim() === "")) {
    if (required) errors.serialNumber = "SN wajib diisi untuk senjata";
    return null;
  }
  if (typeof v !== "string") {
    errors.serialNumber = "SN harus berupa teks";
    return;
  }
  const serial = v.trim();
  if (serial.length > 100) {
    errors.serialNumber = "SN maksimal 100 karakter";
    return;
  }
  return serial;
}

export function parseQty(v: unknown, errors: Fields): number | undefined {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 10000) {
    errors.qty = "Qty harus bilangan bulat 1-10.000";
    return;
  }
  return v;
}

export function parseDurability(
  v: unknown,
  label: string,
  key: string,
  required: boolean,
  errors: Fields,
): number | null | undefined {
  if (v === undefined || v === null || v === "") {
    if (required) errors[key] = `${label} wajib diisi untuk senjata`;
    return null;
  }
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) {
    errors[key] = `${label} harus bilangan bulat 0-100`;
    return;
  }
  return v;
}

export function parsePurpose(v: unknown, errors: Fields): string | undefined {
  if (typeof v !== "string" || v.trim() === "") {
    errors.purpose = "Keperluan wajib diisi";
    return;
  }
  const purpose = v.trim();
  if (purpose.length < 3) {
    errors.purpose = "Keperluan minimal 3 karakter";
    return;
  }
  if (purpose.length > 500) {
    errors.purpose = "Keperluan maksimal 500 karakter";
    return;
  }
  return purpose;
}

export function parseOptionalText(
  v: unknown,
  label: string,
  max: number,
  min: number,
  key: string,
  errors: Fields,
): string | null | undefined {
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "string") {
    errors[key] = `${label} harus berupa teks`;
    return;
  }
  const text = v.trim();
  if (text.length < min) {
    errors[key] = `${label} minimal ${min} karakter`;
    return;
  }
  if (text.length > max) {
    errors[key] = `${label} maksimal ${max} karakter`;
    return;
  }
  return text;
}

export function parseDateField(
  v: unknown,
  label: string,
  key: string,
  errors: Fields,
  required = false,
): Date | undefined {
  if (v === undefined || v === null || v === "") {
    if (required) errors[key] = `${label} wajib diisi`;
    return;
  }
  const date = parseDateInput(v);
  if (!date) {
    errors[key] = `${label} tidak valid (format YYYY-MM-DD)`;
    return;
  }
  return date;
}

export function todayDate(): Date {
  return parseDateInput(todayWib())!;
}
