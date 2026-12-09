const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("id-ID");

/** 1234567 -> "Rp 1.234.567" */
export function formatRp(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `Rp ${rupiah.format(value)}`;
}

/** 1234567 -> "1.234.567" */
export function formatNum(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return number.format(value);
}

/** 25/11/2026 untuk tanggal ISO. */
export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

/** 2026-10 -> "Oktober 2026" */
export function formatBulan(month: string | null | undefined): string {
  if (!month) return "—";
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return month;
  const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** 2026-10-05 -> "Senin, 5 Oktober 2026" */
export function formatHari(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Bulan berjalan WIB sebagai "YYYY-MM". */
export function bulanIni(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

/** Hari ini WIB sebagai "YYYY-MM-DD". */
export function hariIni(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
