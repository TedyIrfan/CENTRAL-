import { Prisma, WdStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { parseDateInput, startOfMonthWib } from "@/lib/dates";
import { STATUSES, fail, todayDate, type Fields } from "@/lib/wd-parse";
import { serialize } from "@/lib/wd-helpers";

export type WdListParams = {
  status?: string;
  search?: string;
  itemName?: string;
  from?: Date;
  to?: Date;
  updatedAfter?: Date;
  overdue?: boolean;
  page: number;
  pageSize: number;
};

export function parseWdListParams(sp: URLSearchParams): WdListParams {
  const errors: Fields = {};
  const result: WdListParams = { page: 1, pageSize: 20 };

  const status = sp.get("status");
  if (status) {
    if (!STATUSES.includes(status)) errors.status = `status harus salah satu dari: ${STATUSES.join(", ")}`;
    else result.status = status;
  }

  const search = sp.get("search");
  if (search?.trim()) result.search = search.trim();

  const itemName = sp.get("item");
  if (itemName?.trim()) result.itemName = itemName.trim();

  const from = sp.get("from");
  if (from) {
    const d = parseDateInput(from);
    if (!d) errors.from = "from tidak valid";
    else result.from = d;
  }

  const to = sp.get("to");
  if (to) {
    const d = parseDateInput(to);
    if (!d) errors.to = "to tidak valid";
    else result.to = d;
  }

  if (result.from && result.to && result.from > result.to) errors.to = "Tanggal akhir harus setelah tanggal awal";

  // Dipakai bot Discord untuk mengambil transaksi yang berubah sejak sinkronisasi terakhir.
  const updatedAfter = sp.get("updatedAfter");
  if (updatedAfter) {
    const d = new Date(updatedAfter);
    if (Number.isNaN(d.getTime())) errors.updatedAfter = "updatedAfter tidak valid (ISO 8601)";
    else result.updatedAfter = d;
  }

  // Filter "terlambat": hanya senjata DIPINJAM yang sudah melewati tenggat.
  const overdue = sp.get("overdue");
  if (overdue !== null && overdue !== "") {
    if (overdue === "1" || overdue === "true") result.overdue = true;
    else if (overdue !== "0" && overdue !== "false") errors.overdue = "overdue harus true/false";
  }

  const page = sp.get("page");
  if (page) {
    if (!/^\d+$/.test(page) || Number(page) < 1 || Number(page) > 1_000_000) errors.page = "page tidak valid";
    else result.page = Number(page);
  }

  const pageSize = sp.get("pageSize");
  if (pageSize) {
    if (!/^\d+$/.test(pageSize) || Number(pageSize) < 1 || Number(pageSize) > 100) {
      errors.pageSize = "pageSize harus 1-100";
    } else result.pageSize = Number(pageSize);
  }

  if (Object.keys(errors).length) fail(errors);
  return result;
}

function buildWhere(
  p: Pick<
    WdListParams,
    "status" | "search" | "itemName" | "from" | "to" | "updatedAfter" | "overdue"
  >,
) {
  const where: Prisma.WdRecordWhereInput = {};
  if (p.status) where.status = p.status as WdStatus;
  if (p.overdue) {
    where.status = WdStatus.DIPINJAM;
    where.dueAt = { lt: todayDate() };
  }
  if (p.itemName) where.itemName = { contains: p.itemName, mode: "insensitive" };
  if (p.updatedAfter) where.updatedAt = { gte: p.updatedAfter };
  if (p.from || p.to) {
    where.takenAt = {
      ...(p.from ? { gte: p.from } : {}),
      ...(p.to ? { lte: p.to } : {}),
    };
  }
  if (p.search) {
    where.OR = [
      { code: { contains: p.search, mode: "insensitive" } },
      { borrowerName: { contains: p.search, mode: "insensitive" } },
      { itemName: { contains: p.search, mode: "insensitive" } },
      { serialNumber: { contains: p.search, mode: "insensitive" } },
    ];
  }
  return where;
}

export async function listWd(p: WdListParams) {
  const where = buildWhere(p);
  const [total, rows] = await Promise.all([
    prisma.wdRecord.count({ where }),
    prisma.wdRecord.findMany({
      where,
      orderBy: [{ takenAt: "desc" }, { id: "desc" }],
      skip: (p.page - 1) * p.pageSize,
      take: p.pageSize,
    }),
  ]);
  return {
    data: rows.map(serialize),
    meta: { page: p.page, pageSize: p.pageSize, total, totalPages: Math.ceil(total / p.pageSize) },
  };
}

export async function getWd(id: number) {
  const row = await prisma.wdRecord.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  return serialize(row);
}

export async function wdStats() {
  const monthStart = startOfMonthWib();
  const [total, dipinjam, hilang, kembaliBulanIni, terlambat] = await Promise.all([
    prisma.wdRecord.count(),
    prisma.wdRecord.count({ where: { status: WdStatus.DIPINJAM } }),
    prisma.wdRecord.count({ where: { status: WdStatus.HILANG } }),
    prisma.wdRecord.count({
      where: { status: WdStatus.DIKEMBALIKAN, returnedAt: { gte: monthStart } },
    }),
    prisma.wdRecord.count({
      where: { status: WdStatus.DIPINJAM, dueAt: { lt: todayDate() } },
    }),
  ]);
  return { total, dipinjam, kembaliBulanIni, hilang, terlambat };
}

export async function itemSuggestions() {
  const rows = await prisma.wdRecord.groupBy({
    by: ["itemName"],
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
    take: 30,
  });
  return rows.map((r) => r.itemName);
}
