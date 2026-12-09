import { Prisma, WeaponStatus, WdStatus, type WdRecord as WdRow } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { compactDate, daysBetween } from "@/lib/dates";
import { todayDate } from "@/lib/wd-parse";

export async function assertSerialFree(
  serial: string,
  exceptId?: number,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const existing = await db.wdRecord.findFirst({
    where: {
      serialNumber: { equals: serial, mode: "insensitive" },
      status: WdStatus.DIPINJAM,
      ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
    },
    select: { code: true, borrowerName: true },
  });
  if (existing) {
    throw new ApiError(409, "Validasi gagal", {
      serialNumber: `SN masih dipinjam oleh ${existing.borrowerName} (${existing.code})`,
    });
  }
}

/**
 * Sinkronkan status unit Berangkas (dicocokkan lewat SN) saat WD berubah:
 * dipinjam → DIPINJAM, kembali → TERSEDIA, hilang → HILANG.
 */
export async function setVaultStatus(
  serial: string | null,
  status: WeaponStatus,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  if (!serial) return;
  await db.vaultItem.updateMany({
    where: { serialNumber: { equals: serial, mode: "insensitive" } },
    data: { status },
  });
}

export async function nextCode(db: Prisma.TransactionClient, date: Date) {
  const prefix = `WD-${compactDate(date)}-`;
  const last = await db.wdRecord.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const next = last ? Number(last.code.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

export function serialize(r: WdRow) {
  const today = todayDate();
  const dueAt = r.dueAt;
  const isOverdue =
    r.status === WdStatus.DIPINJAM && dueAt !== null && dueAt.getTime() < today.getTime();
  // Untuk transaksi yang sudah kembali, keterlambatan dihitung sampai tanggal kembali.
  const lateReference =
    r.status === WdStatus.DIKEMBALIKAN && r.returnedAt ? r.returnedAt : today;
  const daysLate =
    dueAt !== null && r.status !== WdStatus.HILANG ? daysBetween(lateReference, dueAt) : 0;
  const daysLeft =
    dueAt !== null && r.status === WdStatus.DIPINJAM ? daysBetween(dueAt, today) : 0;

  return {
    id: r.id,
    code: r.code,
    memberId: r.memberId,
    borrowerName: r.borrowerName,
    itemName: r.itemName,
    isWeapon: r.isWeapon,
    serialNumber: r.serialNumber,
    qty: r.qty,
    durabilityStart: r.durabilityStart,
    durabilityReturn: r.durabilityReturn,
    takenAt: r.takenAt.toISOString(),
    dueAt: dueAt?.toISOString() ?? null,
    returnedAt: r.returnedAt?.toISOString() ?? null,
    purpose: r.purpose,
    returnNote: r.returnNote,
    lostReason: r.lostReason,
    status: r.status,
    discordMessageId: r.discordMessageId,
    reminderAt: r.reminderAt?.toISOString() ?? null,
    isOverdue,
    daysLate,
    daysLeft,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
