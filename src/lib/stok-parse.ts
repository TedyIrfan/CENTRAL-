import { ApiError } from "@/lib/errors";
import { ORIGIN_OPTIONS, OUT_KIND_OPTIONS } from "@/lib/types";

export type Fields = Record<string, string>;

export function fail(fields: Fields): never {
  throw new ApiError(422, "Validasi gagal", fields);
}

/* ------------------------------------------------------------------ */
/* Validasi                                                            */
/* ------------------------------------------------------------------ */

export function parseName(v: unknown, errors: Fields): string | undefined {
  if (typeof v !== "string" || v.trim() === "") {
    errors.name = "Nama barang wajib diisi";
    return;
  }
  const name = v.trim().replace(/\s+/g, " ").toUpperCase();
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

export function parseUnit(v: unknown, errors: Fields): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.trim().length > 10) {
    errors.unit = "Satuan maksimal 10 karakter";
    return;
  }
  return v.trim().toUpperCase();
}

export function parseTrackMode(v: unknown, errors: Fields): "QTY" | "SERIAL" | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (v !== "QTY" && v !== "SERIAL") {
    errors.trackMode = "Mode lacak harus QTY atau SERIAL";
    return;
  }
  return v;
}

export function parseIntField(
  v: unknown,
  errors: Fields,
  key: string,
  label: string,
  opts: { min: number; max: number; optional?: boolean },
): number | null | undefined {
  if (v === null || v === undefined || v === "") return opts.optional ? null : undefined;
  const n = typeof v === "string" ? Number(v.replace(/\./g, "")) : v;
  if (typeof n !== "number" || !Number.isInteger(n)) {
    errors[key] = `${label} harus bilangan bulat`;
    return;
  }
  if (n < opts.min || n > opts.max) {
    errors[key] = `${label} harus ${opts.min}–${opts.max}`;
    return;
  }
  return n;
}

export function parseText(v: unknown, errors: Fields, key: string, label: string, max: number): string | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") {
    errors[key] = `${label} harus berupa teks`;
    return;
  }
  const text = v.trim();
  if (text.length > max) {
    errors[key] = `${label} maksimal ${max} karakter`;
    return;
  }
  return text === "" ? null : text;
}

export function parseEnum<T extends string>(v: unknown, allowed: readonly T[], errors: Fields, key: string, label: string): T | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || !allowed.includes(v as T)) {
    errors[key] = `${label} harus salah satu dari: ${allowed.join(", ")}`;
    return;
  }
  return v as T;
}

export function parseDate(v: unknown, errors: Fields, key: string, label: string): Date | undefined {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    errors[key] = `${label} harus format YYYY-MM-DD`;
    return;
  }
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    errors[key] = `${label} tidak valid`;
    return;
  }
  return date;
}

export function parseDay(raw: string | null): Date {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new ApiError(422, "Tanggal tidak valid", { date: "Format tanggal harus YYYY-MM-DD" });
  }
  return parseDate(raw, {}, "date", "Tanggal")!;
}

export function parseMonth(raw: string | null): { start: Date; end: Date; label: string } {
  if (!raw || !/^\d{4}-\d{2}$/.test(raw)) {
    throw new ApiError(422, "Bulan tidak valid", { month: "Format bulan harus YYYY-MM" });
  }
  const [y, m] = raw.split("-").map(Number);
  if (m < 1 || m > 12) {
    throw new ApiError(422, "Bulan tidak valid", { month: "Bulan harus 01–12" });
  }
  return {
    start: new Date(Date.UTC(y, m - 1, 1)),
    end: new Date(Date.UTC(y, m, 1)),
    label: raw,
  };
}

/* ------------------------------------------------------------------ */
/* Label                                                               */
/* ------------------------------------------------------------------ */

export function originLabel(v: string) {
  return ORIGIN_OPTIONS.find((o) => o.value === v)?.label ?? v;
}

export function kindLabel(v: string) {
  return OUT_KIND_OPTIONS.find((o) => o.value === v)?.label ?? v;
}
