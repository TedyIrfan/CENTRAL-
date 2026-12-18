export type MemberStatus = "AKTIF" | "TIDAK_AKTIF" | "DITURUNKAN" | "TIDAK_DIKETAHUI";

export const STATUS_OPTIONS: { value: MemberStatus; label: string; className: string }[] = [
  { value: "AKTIF", label: "Aktif", className: "text-ok" },
  { value: "TIDAK_AKTIF", label: "Tidak Aktif", className: "text-ink-3" },
  { value: "DITURUNKAN", label: "Diturunkan", className: "text-bad" },
  { value: "TIDAK_DIKETAHUI", label: "Tidak Diketahui", className: "text-ink-2" },
];

export type Position = {
  id: number;
  name: string;
  sortOrder: number;
  memberCount: number;
};

export type GroupMember = {
  id: number;
  name: string;

  hex: string | null;
  discordId: string | null;
  status: MemberStatus;
};

export type PositionGroup = Position & { members: GroupMember[] };

export type WdStatus = "DIPINJAM" | "DIKEMBALIKAN" | "HILANG";

/** Senjata wajib dikembalikan dalam 3 hari kalender sejak tanggal ambil. */
export const WEAPON_DUE_DAYS = 3;

export const WD_STATUS_OPTIONS: { value: WdStatus; label: string; className: string }[] = [
  { value: "DIPINJAM", label: "Dipinjam", className: "text-warn" },
  {
    value: "DIKEMBALIKAN",
    label: "Dikembalikan",
    className: "text-ok",
  },
  { value: "HILANG", label: "Hilang", className: "text-bad" },
];

export type WdRecord = {
  id: number;
  code: string;
  memberId: number | null;
  borrowerName: string;
  itemName: string;
  isWeapon: boolean;
  serialNumber: string | null;
  qty: number;
  durabilityStart: number | null;
  durabilityReturn: number | null;
  takenAt: string;
  dueAt: string | null;
  returnedAt: string | null;
  purpose: string;
  returnNote: string | null;
  lostReason: string | null;
  status: WdStatus;
  discordMessageId: string | null;
  reminderAt: string | null;
  isOverdue: boolean;
  daysLate: number;
  daysLeft: number;
  createdAt: string;
  updatedAt: string;
};

export type WdStats = {
  dipinjam: number;
  kembaliBulanIni: number;
  hilang: number;
  terlambat: number;
  total: number;
};

export type ActivityParticipant = {
  id: number;
  memberId: number | null;
  name: string;
  sortOrder: number;
};

export type Activity = {
  id: number;
  code: string;
  title: string;
  negotiation: string | null;
  activityDate: string;
  discordMessageId: string | null;
  participants: ActivityParticipant[];
  createdAt: string;
  updatedAt: string;
};

export type ActivityStats = {
  kegiatanBulanIni: number;
  pesertaBulanIni: number;
  total: number;
};

export type WeaponStatus =
  | "TERSEDIA"
  | "DIALOKASIKAN"
  | "DIPINJAM"
  | "JAMINAN"
  | "TERJUAL"
  | "HILANG"
  | "DILOOTING"
  | "RUSAK";

export const WEAPON_STATUS_OPTIONS: {
  value: WeaponStatus;
  label: string;
  className: string;
  textClass: string;
}[] = [
  {
    value: "TERSEDIA",
    label: "Tersedia",
    className: "text-ok",
    textClass: "text-ok",
  },
  {
    value: "DIALOKASIKAN",
    label: "Dialokasikan",
    className: "text-warn",
    textClass: "text-warn",
  },
  {
    value: "DIPINJAM",
    label: "Dipinjam",
    className: "text-warn",
    textClass: "text-warn",
  },
  {
    value: "JAMINAN",
    label: "Jaminan",
    className: "text-ink-2",
    textClass: "text-ink-2",
  },
  {
    value: "TERJUAL",
    label: "Terjual",
    className: "text-ink-3",
    textClass: "text-ink-3",
  },
  {
    value: "HILANG",
    label: "Hilang",
    className: "text-bad",
    textClass: "text-bad",
  },
  {
    value: "DILOOTING",
    label: "Dilooting",
    className: "text-bad",
    textClass: "text-bad",
  },
  {
    value: "RUSAK",
    label: "Rusak",
    className: "text-ink-3",
    textClass: "text-ink-3",
  },
];

/** Nama lama — dipakai halaman Unit & SN. */
export const VAULT_STATUS_OPTIONS = WEAPON_STATUS_OPTIONS;
export type VaultStatus = WeaponStatus;

export type VaultItem = {
  id: number;
  itemId: number | null;
  name: string;
  serialNumber: string | null;
  isWeapon: boolean;
  durability: number | null;
  status: WeaponStatus;
  holder: string | null;
  depositedBy: string | null;
  enteredBy: string | null;
  releasedBy: string | null;
  acquiredAt: string | null;
  leftAt: string | null;
  unitCost: number | null;
  salePrice: number | null;
  fund: FinanceFund | null;
  saleFund: FinanceFund | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VaultStats = {
  total: number;
  tersedia: number;
  dialokasikan: number;
  dipinjam: number;
  jaminan: number;
  terjual: number;
  hilang: number;
  dilooting: number;
  rusak: number;
};

/* ------------------------------------------------------------------ */
/* Berangkas v2 — katalog & buku besar stok                            */
/* ------------------------------------------------------------------ */

export type ItemCategory = string;

export type StockCategory = {
  id: number;
  code: string;
  label: string;
  hasDurab: boolean;
  sortOrder: number;
  itemCount: number;
};

export const ITEM_CATEGORY_OPTIONS: { value: ItemCategory; label: string }[] = [
  { value: "BIBIT", label: "Bibit" },
  { value: "OLAHAN", label: "Olahan" },
  { value: "MENTAHAN", label: "Mentahan" },
  { value: "SENJATA", label: "Senjata" },
  { value: "AMMO", label: "Ammo" },
  { value: "VEST", label: "Vest" },
  { value: "BAHAN", label: "Bahan crafting" },
  { value: "ALAT", label: "Alat" },
  { value: "SPRAY", label: "Spray" },
  { value: "MOLOTOV", label: "Molotov" },
  { value: "PERLENGKAPAN", label: "Perlengkapan" },
  { value: "LAINNYA", label: "Lainnya" },
];

export const categoryLabel = (value: string, categories?: StockCategory[]) =>
  categories?.find((c) => c.code === value)?.label ??
  ITEM_CATEGORY_OPTIONS.find((o) => o.value === value)?.label ??
  value;

const DURAB_KEYWORDS = ["ZAT KIMIA", "ZAT_KIMIA", "OLAHAN", "MENTAHAN", "BIBIT"];

/** Cek apakah barang memakai format Durab (%) dari pengaturan kategori (fallback ke keyword lama). */
export function supportsDurab(item: {
  categoryHasDurab?: boolean | null;
  category?: string | null;
  categoryLabel?: string | null;
  name?: string | null;
}): boolean {
  if (typeof item.categoryHasDurab === "boolean") return item.categoryHasDurab;
  const haystack = [item.category, item.categoryLabel, item.name]
    .filter(Boolean)
    .join(" ")
    .toUpperCase();
  return DURAB_KEYWORDS.some((kw) => haystack.includes(kw));
}

export type TrackMode = "QTY" | "SERIAL";

export type FundingSource = "UANG_MAHLI" | "KAS_CT" | "BOS_TODY" | "FREE" | "LAINNYA";

export const FUNDING_OPTIONS: { value: FundingSource; label: string }[] = [
  { value: "UANG_MAHLI", label: "Uang Mahli" },
  { value: "KAS_CT", label: "Kas CT" },
  { value: "BOS_TODY", label: "Bos Tody" },
  { value: "FREE", label: "Gratis" },
  { value: "LAINNYA", label: "Lainnya" },
];

export type BatchOrigin = "BELI" | "SETORAN" | "CRAFTING" | "RETUR" | "OPNAME" | "LAINNYA";

export const ORIGIN_OPTIONS: { value: BatchOrigin; label: string }[] = [
  { value: "BELI", label: "Beli" },
  { value: "SETORAN", label: "Setoran anggota" },
  { value: "CRAFTING", label: "Hasil crafting" },
  { value: "RETUR", label: "Kembali dari WD" },
  { value: "OPNAME", label: "Saldo awal / opname" },
  { value: "LAINNYA", label: "Lainnya" },
];

export type OutKind = "JUAL" | "DISTRIBUSI" | "WD" | "CRAFTING" | "HILANG" | "DILOOTING" | "RUSAK" | "KOREKSI";

export const OUT_KIND_OPTIONS: { value: OutKind; label: string }[] = [
  { value: "DISTRIBUSI", label: "Distribusi / habis" },
  { value: "JUAL", label: "Jual" },
  { value: "WD", label: "WD (dipinjam)" },
  { value: "CRAFTING", label: "Dipakai crafting" },
  { value: "HILANG", label: "Hilang" },
  { value: "DILOOTING", label: "Dilooting" },
  { value: "RUSAK", label: "Rusak" },
  { value: "KOREKSI", label: "Koreksi" },
];

export type StockStatus = "TERSEDIA" | "HABIS";

export const STOCK_STATUS_OPTIONS: { value: StockStatus; label: string; className: string }[] = [
  { value: "TERSEDIA", label: "Tersedia", className: "text-ok" },
  { value: "HABIS", label: "Habis", className: "text-bad" },
];

export type UnitCounts = {
  total: number;
  withSn: number;
  tersedia: number;
  dialokasikan: number;
  dipinjam: number;
  jaminan: number;
  terjual: number;
  hilang: number;
  dilooting: number;
  rusak: number;
};

export type StockRow = {
  id: number;
  name: string;
  category: ItemCategory;
  categoryId: number;
  categoryLabel: string;
  categoryHasDurab?: boolean;
  unit: string;
  trackMode: TrackMode;
  minStock: number;
  note: string | null;
  active: boolean;
  stock: number;
  value: number;
  batchCount: number;
  latestQuality?: number | null;
  latestDepositor?: string | null;
  lastAt: string | null;
  createdAt: string;
  units: UnitCounts | null;
  ledger: { awal: number; masuk: number; keluar: number; akhir: number } | null;
};

export type StockStats = {
  items: number;
  value: number;
  low: number;
  empty: number;
};

export type ItemOption = {
  id: number;
  name: string;
  unit: string;
  category: ItemCategory;
  categoryId: number;
  categoryLabel: string;
  categoryHasDurab?: boolean;
  trackMode: TrackMode;
  stock: number;
};

export type CatalogItem = {
  id: number;
  name: string;
  category: ItemCategory;
  categoryId: number;
  categoryLabel: string;
  categoryHasDurab?: boolean;
  unit: string;
  trackMode: TrackMode;
  minStock: number;
  note: string | null;
  active: boolean;
  stock: number;
  txCount: number;
};

export type HistoryRow = {
  id: string;
  rawId?: number;
  type: "masuk" | "keluar" | "pindah";
  at: string;
  itemId: number;
  itemName: string;
  category?: string;
  categoryLabel?: string;
  categoryHasDurab?: boolean;
  unit: string;
  trackMode?: TrackMode;
  qty: number | null;
  quality?: number | null;
  unitPrice?: number | null;
  value: number | null;
  fund?: FinanceFund | null;
  kind?: OutKind | null;
  craftingCategoryId?: number | null;
  craftingCategoryName?: string | null;
  craftingRunTitle?: string | null;
  label: string;
  depositedBy?: string | null;
  party: string | null;
  pj: string | null;
  note: string | null;
};

export type ReportRow = {
  itemId: number;
  name: string;
  unit: string;
  awal: number;
  masuk: number;
  keluar: number;
  akhir: number;
  nilai: number;
};

export type ReportGroup = {
  category: ItemCategory;
  categoryLabel: string;
  rows: ReportRow[];
  totals: { awal: number; masuk: number; keluar: number; akhir: number; nilai: number };
};

export type MonthlyReport = {
  month: string;
  groups: ReportGroup[];
  totals: { awal: number; masuk: number; keluar: number; akhir: number; nilai: number };
};

export type DailyReport = {
  date: string;
  masuk: HistoryRow[];
  keluar: HistoryRow[];
  totals: { masukQty: number; keluarQty: number; masukValue: number; keluarValue: number };
};

export type WeekDay = {
  date: string;
  masukQty: number;
  keluarQty: number;
  masukValue: number;
  keluarValue: number;
  tx: number;
};

export type WeeklyReport = {
  start: string;
  end: string;
  days: WeekDay[];
  totals: { masukQty: number; keluarQty: number; masukValue: number; keluarValue: number; tx: number };
  items: { itemId: number; name: string; unit: string; masuk: number; keluar: number }[];
};

// ---------- Keuangan ----------

export type FinanceFund = "UANG_PUTIH" | "UANG_MERAH";
export type FinanceKind = "PENGELUARAN" | "PENJUALAN" | "KAS" | "HUTANG";
export type FinanceSource = "MANUAL" | "BERANGKAS_MASUK" | "BERANGKAS_JUAL";
export type FinancePeriod = "harian" | "mingguan" | "bulanan";

export const FINANCE_FUND_OPTIONS: { value: FinanceFund; label: string; textClass: string }[] = [
  { value: "UANG_PUTIH", label: "Uang Putih", textClass: "text-ink" },
  { value: "UANG_MERAH", label: "Uang Merah", textClass: "text-bad" },
];

export const FINANCE_KIND_OPTIONS: { value: FinanceKind; label: string; textClass: string }[] = [
  { value: "PENGELUARAN", label: "Pengeluaran", textClass: "text-bad" },
  { value: "PENJUALAN", label: "Penjualan", textClass: "text-ok" },
  { value: "KAS", label: "Kas / Modal", textClass: "text-ink-2" },
  { value: "HUTANG", label: "Hutang / Event", textClass: "text-warn" },
];

export type FinanceEntry = {
  id: number;
  fund: FinanceFund;
  kind: FinanceKind;
  date: string;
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
  source: FinanceSource;
  refId: number | null;
  berangkasHref?: string | null;
};

export type FundSummary = {
  pengeluaran: number;
  penjualan: number;
  labaKotor: number;
  kasMasuk: number;
  kasKeluar: number;
  kas: number;
  hutang: number;
  labaBersih: number;
};

export type CraftingCategoryOption = {
  id: number;
  name: string;
  sortOrder: number;
};

/** Nama tampilan kategori crafting (misal "Perkakas" -> "Perkakas Besar & Kecil"). */
export function craftingCategoryDisplayName(name: string): string {
  const lower = name.trim().toLowerCase();
  if (lower === "perkakas") return "Perkakas Besar & Kecil";
  return name.trim();
}

/** Label jenis barang keluar di Berangkas untuk kategori crafting terkait. */
export function craftingOutKindLabel(name: string): string {
  return `Dipakai crafting ${craftingCategoryDisplayName(name).toLowerCase()}`;
}

/** Judul header tabel crafting di Keuangan (sesuai format Excel). */
export function craftingTableHeading(name: string): string {
  return `TOTAL PENGELUARAN CRAFTING ${craftingCategoryDisplayName(name).toUpperCase()}`;
}

export type CraftingCost = {
  id: number;
  stockOutId?: number | null;
  berangkasHref?: string | null;
  itemName: string;
  qty: number;
  unitPrice: number;
  amount: number;
};

export type CraftingRun = {
  id: number;
  fund: FinanceFund;
  categoryId: number | null;
  categoryName: string | null;
  title: string;
  date: string;
  saleTotal: number;
  expenseTotal: number;
  laba: number;
  note: string | null;
  costs: CraftingCost[];
};

export type FinanceDaySummary = {
  date: string;
  txCount: number;
  pengeluaran: number;
  penjualan: number;
  kas: number;
  hutang: number;
  labaBersih: number;
};

export type FinanceOverview = {
  period: FinancePeriod;
  month: string;
  date: string;
  rangeStart: string;
  rangeEnd: string;
  summary: Record<FinanceFund, FundSummary>;
  total: FundSummary;
  days: FinanceDaySummary[];
  entries: FinanceEntry[];
  craftingCategories: string[];
  craftingCategoryList: CraftingCategoryOption[];
  crafting: CraftingRun[];
};
