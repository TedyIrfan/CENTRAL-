import { Prisma, WeaponStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  assertSerialFree,
  fail,
  parseDurability,
  parseName,
  parseNote,
  parseOptionalDate,
  parseOptionalPrice,
  parseOptionalText,
  parseSerial,
  parseStatus,
  parseWeapon,
  type Fields,
} from "@/lib/berangkas-parse";
import { serialize } from "@/lib/berangkas-serialize";

// ---------- mutasi satuan ----------

export async function createVault(input: Record<string, unknown>) {
  const errors: Fields = {};
  const name = parseName(input.name, errors);
  const isWeapon = parseWeapon(input.isWeapon);
  const serialNumber = parseSerial(input.serialNumber, isWeapon, errors);
  const durability = parseDurability(input.durability, errors);
  const status = parseStatus(input.status, errors) ?? WeaponStatus.TERSEDIA;
  const note = parseNote(input.note, errors);
  const enteredBy = parseOptionalText(input.enteredBy, "enteredBy", "Penanggung jawab masuk", 100, errors);
  const releasedBy = parseOptionalText(input.releasedBy, "releasedBy", "Penanggung jawab keluar", 100, errors);
  const holder = parseOptionalText(input.holder, "holder", "Pembeli / pemegang", 100, errors);
  const acquiredAt = parseOptionalDate(input.acquiredAt, "acquiredAt", "Tanggal masuk", errors);
  const leftAt = parseOptionalDate(input.leftAt, "leftAt", "Tanggal keluar", errors);
  const unitCost = parseOptionalPrice(input.unitCost, "unitCost", "Harga satuan", errors);
  const salePrice = parseOptionalPrice(input.salePrice, "salePrice", "Harga jual", errors);
  if (Object.keys(errors).length) fail(errors);

  if (serialNumber) await assertSerialFree(serialNumber);

  // Kaitkan unit ke katalog kalau namanya cocok dengan barang yang sudah ada.
  const catalog = await prisma.item.findFirst({
    where: { name: { equals: name!, mode: "insensitive" } },
    select: { id: true },
  });

  const row = await prisma.vaultItem.create({
    data: {
      itemId: catalog?.id ?? null,
      name: name!,
      isWeapon,
      serialNumber,
      durability,
      status,
      enteredBy,
      releasedBy,
      holder,
      acquiredAt,
      leftAt,
      unitCost,
      salePrice,
      note,
    },
  });
  return serialize(row);
}

export async function updateVault(id: number, input: Record<string, unknown>) {
  const current = await prisma.vaultItem.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Barang Berangkas tidak ditemukan");

  const errors: Fields = {};
  const data: Prisma.VaultItemUncheckedUpdateInput = {};

  if ("name" in input) data.name = parseName(input.name, errors);

  const isWeapon = "isWeapon" in input ? input.isWeapon === true : current.isWeapon;
  if ("isWeapon" in input) data.isWeapon = isWeapon;

  if ("serialNumber" in input || "isWeapon" in input) {
    const serial = parseSerial(input.serialNumber ?? current.serialNumber, isWeapon, errors);
    if (serial && serial !== current.serialNumber) await assertSerialFree(serial, id);
    data.serialNumber = serial;
  }

  if ("durability" in input) data.durability = parseDurability(input.durability, errors);
  if ("status" in input) data.status = parseStatus(input.status, errors);
  if ("note" in input) data.note = parseNote(input.note, errors);
  if ("enteredBy" in input) {
    data.enteredBy = parseOptionalText(input.enteredBy, "enteredBy", "Penanggung jawab masuk", 100, errors);
  }
  if ("releasedBy" in input) {
    data.releasedBy = parseOptionalText(input.releasedBy, "releasedBy", "Penanggung jawab keluar", 100, errors);
  }
  if ("holder" in input) {
    data.holder = parseOptionalText(input.holder, "holder", "Pembeli / pemegang", 100, errors);
  }
  if ("acquiredAt" in input) {
    data.acquiredAt = parseOptionalDate(input.acquiredAt, "acquiredAt", "Tanggal masuk", errors);
  }
  if ("leftAt" in input) {
    data.leftAt = parseOptionalDate(input.leftAt, "leftAt", "Tanggal keluar", errors);
  }
  if ("unitCost" in input) {
    data.unitCost = parseOptionalPrice(input.unitCost, "unitCost", "Harga satuan", errors);
  }
  if ("salePrice" in input) {
    data.salePrice = parseOptionalPrice(input.salePrice, "salePrice", "Harga jual", errors);
  }

  if (Object.keys(errors).length) fail(errors);
  if (Object.keys(data).length === 0) throw new ApiError(400, "Tidak ada field yang diubah");

  const row = await prisma.vaultItem.update({ where: { id }, data });
  return serialize(row);
}

export async function deleteVault(id: number) {
  const row = await prisma.vaultItem.findUnique({
    where: { id },
    select: { name: true, serialNumber: true },
  });
  if (!row) throw new ApiError(404, "Barang Berangkas tidak ditemukan");
  await prisma.vaultItem.delete({ where: { id } });
  return { id, name: row.name, serialNumber: row.serialNumber };
}
