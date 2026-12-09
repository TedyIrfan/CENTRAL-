import { Prisma, WeaponStatus, WdStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { WEAPON_DUE_DAYS } from "@/lib/types";
import { addDays } from "@/lib/dates";
import {
  fail,
  parseDateField,
  parseDurability,
  parseItemName,
  parseMemberId,
  parseOptionalText,
  parsePurpose,
  parseQty,
  parseSerial,
  todayDate,
  type Fields,
} from "@/lib/wd-parse";
import { assertSerialFree, nextCode, serialize, setVaultStatus } from "@/lib/wd-helpers";

export async function createWd(input: Record<string, unknown>) {
  const errors: Fields = {};
  const memberId = parseMemberId(input.memberId, errors);
  const itemName = parseItemName(input.itemName, errors);
  const isWeapon = input.isWeapon === true;
  const qty = parseQty(input.qty ?? 1, errors);
  const serialNumber = isWeapon ? parseSerial(input.serialNumber, true, errors) : null;
  const durabilityStart = isWeapon
    ? parseDurability(input.durabilityStart, "Durab awal", "durabilityStart", true, errors)
    : null;
  const takenAt = parseDateField(input.takenAt, "Tanggal pengambilan", "takenAt", errors) ?? todayDate();
  const purpose = parsePurpose(input.purpose, errors);
  if (Object.keys(errors).length) fail(errors);

  const member = await prisma.member.findUnique({
    where: { id: memberId! },
    select: { id: true, name: true },
  });
  if (!member) fail({ memberId: "Anggota tidak ditemukan" });
  if (serialNumber) await assertSerialFree(serialNumber);

  return prisma.$transaction(async (tx) => {
    const row = await tx.wdRecord.create({
      data: {
        code: await nextCode(tx, takenAt),
        memberId: member!.id,
        borrowerName: `CT - ${member!.name}`,
        itemName: itemName!,
        isWeapon,
        serialNumber,
        qty: qty!,
        durabilityStart,
        takenAt,
        dueAt: isWeapon ? addDays(takenAt, WEAPON_DUE_DAYS) : null,
        purpose: purpose!,
        createdBy: "web",
      },
    });
    await setVaultStatus(serialNumber ?? null, WeaponStatus.DIPINJAM, tx);
    return serialize(row);
  });
}

export async function updateWd(id: number, input: Record<string, unknown>) {
  const current = await prisma.wdRecord.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  if (current.status !== WdStatus.DIPINJAM) {
    throw new ApiError(409, "Hanya transaksi yang masih dipinjam yang bisa diubah");
  }

  const errors: Fields = {};
  const data: Prisma.WdRecordUncheckedUpdateInput = {};

  if ("memberId" in input) {
    const memberId = parseMemberId(input.memberId, errors);
    if (memberId !== undefined) {
      const member = await prisma.member.findUnique({
        where: { id: memberId },
        select: { name: true },
      });
      if (!member) fail({ memberId: "Anggota tidak ditemukan" });
      data.memberId = memberId;
      data.borrowerName = `CT - ${member!.name}`;
    }
  }

  if ("itemName" in input) data.itemName = parseItemName(input.itemName, errors);

  const isWeapon = "isWeapon" in input ? input.isWeapon === true : current.isWeapon;
  if ("isWeapon" in input) data.isWeapon = isWeapon;

  if ("serialNumber" in input || "isWeapon" in input) {
    if (isWeapon) {
      const serial = parseSerial(input.serialNumber ?? current.serialNumber, true, errors);
      if (serial && serial !== current.serialNumber) await assertSerialFree(serial, id);
      data.serialNumber = serial;
    } else {
      data.serialNumber = null;
    }
  }

  if ("durabilityStart" in input || "isWeapon" in input) {
    if (isWeapon) {
      data.durabilityStart = parseDurability(
        input.durabilityStart ?? current.durabilityStart,
        "Durab awal",
        "durabilityStart",
        true,
        errors,
      );
    } else {
      data.durabilityStart = null;
    }
  }

  if ("qty" in input) data.qty = parseQty(input.qty, errors);
  if ("takenAt" in input) data.takenAt = parseDateField(input.takenAt, "Tanggal pengambilan", "takenAt", errors, true);
  if ("purpose" in input) data.purpose = parsePurpose(input.purpose, errors);

  // Tenggat senjata selalu dihitung ulang dari tanggal ambil + 3 hari.
  if ("isWeapon" in input || "takenAt" in input) {
    const nextTakenAt = (data.takenAt as Date | undefined) ?? current.takenAt;
    const nextIsWeapon = "isWeapon" in input ? input.isWeapon === true : current.isWeapon;
    data.dueAt = nextIsWeapon ? addDays(nextTakenAt, WEAPON_DUE_DAYS) : null;
  }

  if (Object.keys(errors).length) fail(errors);
  if (Object.keys(data).length === 0) throw new ApiError(400, "Tidak ada field yang diubah");

  const row = await prisma.wdRecord.update({ where: { id }, data });

  // SN bisa berubah saat edit: unit lama kembali siap, unit baru jadi dipinjam.
  if (row.isWeapon) {
    if (current.serialNumber && current.serialNumber !== row.serialNumber) {
      await setVaultStatus(current.serialNumber, WeaponStatus.TERSEDIA);
    }
    await setVaultStatus(row.serialNumber, WeaponStatus.DIPINJAM);
  }
  return serialize(row);
}

export async function returnWd(id: number, input: Record<string, unknown>) {
  const current = await prisma.wdRecord.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  if (current.status !== WdStatus.DIPINJAM) {
    throw new ApiError(409, "Transaksi ini sudah dikembalikan atau ditandai hilang");
  }

  const errors: Fields = {};
  const returnedAt =
    parseDateField(input.returnedAt, "Tanggal pengembalian", "returnedAt", errors) ?? todayDate();

  if (returnedAt < current.takenAt) {
    errors.returnedAt = "Tanggal kembali tidak boleh sebelum tanggal ambil";
  }

  let durabilityReturn: number | null = null;
  if (current.isWeapon) {
    durabilityReturn = parseDurability(
      input.durabilityReturn,
      "Durab dikembalikan",
      "durabilityReturn",
      true,
      errors,
    ) ?? null;
    if (
      durabilityReturn !== null &&
      current.durabilityStart !== null &&
      durabilityReturn > current.durabilityStart
    ) {
      errors.durabilityReturn = "Durab kembali tidak boleh lebih besar dari durab awal (boleh sama)";
    }
  }

  const returnNote = parseOptionalText(
    input.returnNote,
    "Catatan kondisi",
    500,
    0,
    "returnNote",
    errors,
  );
  if (Object.keys(errors).length) fail(errors);

  const row = await prisma.wdRecord.update({
    where: { id },
    data: {
      status: WdStatus.DIKEMBALIKAN,
      returnedAt,
      durabilityReturn,
      returnNote,
      returnedBy: "web",
    },
  });
  await setVaultStatus(row.serialNumber, WeaponStatus.TERSEDIA);
  return serialize(row);
}

export async function markWdLost(id: number, input: Record<string, unknown>) {
  const current = await prisma.wdRecord.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  if (current.status !== WdStatus.DIPINJAM) {
    throw new ApiError(409, "Hanya transaksi yang masih dipinjam yang bisa ditandai hilang");
  }

  const errors: Fields = {};
  const lostReason = parseOptionalText(input.lostReason, "Alasan hilang", 500, 3, "lostReason", errors);
  if (!lostReason && !errors.lostReason) errors.lostReason = "Alasan hilang wajib diisi";
  if (Object.keys(errors).length) fail(errors);

  const row = await prisma.wdRecord.update({
    where: { id },
    data: { status: WdStatus.HILANG, lostReason },
  });
  await setVaultStatus(row.serialNumber, WeaponStatus.HILANG);
  return serialize(row);
}

export async function deleteWd(id: number) {
  const row = await prisma.wdRecord.findUnique({
    where: { id },
    select: { code: true, status: true, isWeapon: true, serialNumber: true },
  });
  if (!row) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  await prisma.wdRecord.delete({ where: { id } });
  // Kalau transaksi yang dihapus masih dipinjam, unitnya kembali tersedia.
  if (row.status === WdStatus.DIPINJAM) {
    await setVaultStatus(row.serialNumber, WeaponStatus.TERSEDIA);
  }
  return { id, code: row.code };
}

/**
 * Simpan ID pesan kartu WD di channel Discord (dipakai bot untuk mengedit kartu,
 * bukan mengirim pesan baru setiap kali status berubah).
 */
export async function setWdDiscordMessage(id: number, messageId: unknown) {
  const current = await prisma.wdRecord.findUnique({ where: { id }, select: { id: true } });
  if (!current) throw new ApiError(404, "Transaksi WD tidak ditemukan");

  if (messageId !== null && (typeof messageId !== "string" || !/^\d{17,20}$/.test(messageId))) {
    throw new ApiError(422, "Validasi gagal", {
      messageId: "messageId harus null atau ID pesan Discord (17-20 digit)",
    });
  }

  const row = await prisma.wdRecord.update({
    where: { id },
    data: { discordMessageId: messageId as string | null },
  });
  return serialize(row);
}

/**
 * Tandai bahwa pengingat keterlambatan sudah dikirim ke Discord.
 * Dipakai bot agar tidak mengirim pengingat yang sama berkali-kali.
 */
export async function markWdReminder(id: number) {
  const current = await prisma.wdRecord.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Transaksi WD tidak ditemukan");
  if (current.status !== WdStatus.DIPINJAM) {
    throw new ApiError(409, "Hanya transaksi yang masih dipinjam yang bisa diingatkan");
  }
  const row = await prisma.wdRecord.update({
    where: { id },
    data: { reminderAt: new Date() },
  });
  return serialize(row);
}
