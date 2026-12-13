import { WeaponStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";

export const STATUSES = Object.values(WeaponStatus) as string[];

export type Fields = Record<string, string>;

export function fail(fields: Fields): never {
  throw new ApiError(422, "Validasi gagal", fields);
}

// ---------- validasi ----------

export function parseName(v: unknown, errors: Fields): string | undefined {
  if (typeof v !== "string" || v.trim() === "") {
    errors.name = "Nama barang wajib diisi";
    return;
  }
  const name = v.trim().replace(/\s+/g, " ");
  if (name.length < 2) {
    errors.name = "Nama barang minimal 2 karakter";
    return;
  }
  if (name.length > 100) {
    errors.name = "Nama barang maksimal 100 karakter";
    return;
  }
  return name;
}

export function parseSerial(v: unknown, required: boolean, errors: Fields): string | null | undefined {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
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

export function parseDurability(v: unknown, errors: Fields): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) {
    errors.durability = "Durab harus bilangan bulat 0-100";
    return;
  }
  return v;
}

export function parseStatus(v: unknown, errors: Fields): WeaponStatus | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || !STATUSES.includes(v)) {
    errors.status = `Status harus salah satu dari: ${STATUSES.join(", ")}`;
    return;
  }
  return v as WeaponStatus;
}

export function parseNote(v: unknown, errors: Fields): string | null | undefined {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "string") {
    errors.note = "Catatan harus berupa teks";
    return;
  }
  const note = v.trim();
  if (note.length > 500) {
    errors.note = "Catatan maksimal 500 karakter";
    return;
  }
  return note;
}

export function parseWeapon(v: unknown): boolean {
  return v === undefined ? true : v === true;
}

export function parseOptionalText(
  v: unknown,
  field: string,
  label: string,
  max: number,
  errors: Fields,
): string | null | undefined {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "string") {
    errors[field] = `${label} harus berupa teks`;
    return;
  }
  const text = v.trim();
  if (text.length > max) {
    errors[field] = `${label} maksimal ${max} karakter`;
    return;
  }
  return text;
}

export function parseOptionalDate(
  v: unknown,
  field: string,
  label: string,
  errors: Fields,
): Date | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    errors[field] = `${label} harus format YYYY-MM-DD`;
    return;
  }
  const [y, m, d] = v.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
    errors[field] = `${label} tidak valid`;
    return;
  }
  return parsed;
}

export function parseOptionalPrice(
  v: unknown,
  field: string,
  label: string,
  errors: Fields,
): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1_000_000_000_000) {
    errors[field] = `${label} harus bilangan bulat minimal 0`;
    return;
  }
  return n;
}

export async function assertSerialFree(serial: string, exceptId?: number) {
  const existing = await prisma.vaultItem.findFirst({
    where: {
      serialNumber: { equals: serial, mode: "insensitive" },
      ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
    },
    select: { id: true, name: true },
  });
  if (existing) {
    throw new ApiError(409, "Validasi gagal", {
      serialNumber: `SN sudah ada di Berangkas (${existing.name})`,
    });
  }
}
