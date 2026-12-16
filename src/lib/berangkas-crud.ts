import { FinanceFund, Prisma, WeaponStatus } from "@prisma/client";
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
import {
  OUT_WEAPON_STATUSES,
  recalculateItemFifoSafe,
  statusToOutKind,
  syncVaultDelete,
  syncVaultUpdate,
} from "@/lib/berangkas-sync";
import { recordStockExpense, recordStockSale } from "@/lib/keuangan-stock";

const TX_OPTS = { maxWait: 10000, timeout: 20000 };

function parseOptionalFund(v: unknown, field: string, errors: Fields): FinanceFund | null {
  if (v === undefined || v === null || v === "") return null;
  const upper = typeof v === "string" ? v.toUpperCase() : "";
  if ((Object.values(FinanceFund) as string[]).includes(upper)) {
    return upper as FinanceFund;
  }
  errors[field] = "Kantong keuangan tidak valid";
  return null;
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// ---------- mutasi satuan ----------

export async function createVault(input: Record<string, unknown>) {
  const errors: Fields = {};
  const name = parseName(input.name, errors);
  const isWeapon = parseWeapon(input.isWeapon);
  const serialNumber = parseSerial(input.serialNumber, isWeapon, errors);
  const durability = parseDurability(input.durability, errors);
  const status = parseStatus(input.status, errors) ?? WeaponStatus.TERSEDIA;
  const note = parseNote(input.note, errors);
  const depositedBy = parseOptionalText(input.depositedBy, "depositedBy", "Nama setor", 100, errors);
  const enteredBy = parseOptionalText(input.enteredBy, "enteredBy", "Penanggung jawab masuk", 100, errors);
  const releasedBy = parseOptionalText(input.releasedBy, "releasedBy", "Penanggung jawab keluar", 100, errors);
  const holder = parseOptionalText(input.holder, "holder", "Pembeli / pemegang", 100, errors);
  const acquiredAt = parseOptionalDate(input.acquiredAt, "acquiredAt", "Tanggal masuk", errors);
  const leftAt = parseOptionalDate(input.leftAt, "leftAt", "Tanggal keluar", errors);
  const unitCost = parseOptionalPrice(input.unitCost, "unitCost", "Harga modal", errors);
  const salePrice = parseOptionalPrice(input.salePrice, "salePrice", "Harga jual", errors);
  const fund = parseOptionalFund(input.fund, "fund", errors);
  const saleFund = parseOptionalFund(input.saleFund, "saleFund", errors);

  if (unitCost !== null && unitCost !== undefined && unitCost > 0 && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }
  if (status === "TERJUAL" && salePrice !== null && salePrice !== undefined && salePrice > 0 && !saleFund) {
    errors.saleFund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }
  if (Object.keys(errors).length) fail(errors);

  if (serialNumber) await assertSerialFree(serialNumber);

  // Kaitkan unit ke katalog kalau namanya cocok dengan barang yang sudah ada.
  const catalog = await prisma.item.findFirst({
    where: { name: { equals: name!, mode: "insensitive" } },
    include: { category: { select: { code: true } } },
  });

  const row = await prisma.$transaction(async (tx) => {
    let batchId: number | null = null;
    let outId: number | null = null;

    if (catalog) {
      const receivedAt = acquiredAt ?? todayUtc();
      const batch = await tx.stockBatch.create({
        data: {
          itemId: catalog.id,
          qtyIn: 1,
          qtyLeft: 1,
          unitCost: unitCost ?? null,
          origin: "BELI",
          funding: "KAS_CT",
          depositedBy: depositedBy ?? null,
          party: enteredBy ?? null,
          receivedAt,
          note: note ?? null,
        },
      });
      batchId = batch.id;

      if (unitCost !== null && unitCost !== undefined && unitCost > 0 && fund) {
        await recordStockExpense(tx, {
          fund,
          category: catalog.category.code,
          itemName: catalog.name,
          qty: 1,
          unitPrice: unitCost,
          date: receivedAt,
          pj: enteredBy ?? null,
          note: note ?? null,
          refId: batch.id,
        });
      }

      if (OUT_WEAPON_STATUSES.has(status)) {
        const occurredAt = leftAt ?? todayUtc();
        const out = await tx.stockOut.create({
          data: {
            itemId: catalog.id,
            kind: statusToOutKind(status),
            qty: 1,
            unitValue: status === "TERJUAL" ? (salePrice ?? null) : null,
            party: holder ?? null,
            pj: releasedBy ?? null,
            occurredAt,
            note: note ?? null,
          },
        });
        outId = out.id;

        if (status === "TERJUAL" && salePrice !== null && salePrice !== undefined && salePrice > 0 && saleFund) {
          await recordStockSale(tx, {
            fund: saleFund,
            category: catalog.category.code,
            itemName: catalog.name,
            qty: 1,
            unitPrice: salePrice,
            date: occurredAt,
            pj: releasedBy ?? holder ?? null,
            note: note ?? null,
            party: holder ?? null,
            refId: out.id,
          });
        }
      }

      await recalculateItemFifoSafe(tx, catalog.id);
    }

    return tx.vaultItem.create({
      data: {
        itemId: catalog?.id ?? null,
        batchId,
        outId,
        name: name!,
        isWeapon,
        serialNumber,
        durability,
        status,
        depositedBy,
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
  }, TX_OPTS);

  return serialize(row, { fund, saleFund });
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
  if ("depositedBy" in input) {
    data.depositedBy = parseOptionalText(input.depositedBy, "depositedBy", "Nama setor", 100, errors);
  }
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
    data.unitCost = parseOptionalPrice(input.unitCost, "unitCost", "Harga modal", errors);
  }
  if ("salePrice" in input) {
    data.salePrice = parseOptionalPrice(input.salePrice, "salePrice", "Harga jual", errors);
  }

  const fundProvided = "fund" in input;
  const saleFundProvided = "saleFund" in input;
  const fund = fundProvided ? parseOptionalFund(input.fund, "fund", errors) : null;
  const saleFund = saleFundProvided ? parseOptionalFund(input.saleFund, "saleFund", errors) : null;

  if (Object.keys(errors).length) fail(errors);
  if (Object.keys(data).length === 0 && !fundProvided && !saleFundProvided) {
    throw new ApiError(400, "Tidak ada field yang diubah");
  }

  const refreshed = await prisma.$transaction(async (tx) => {
    const updated =
      Object.keys(data).length > 0
        ? await tx.vaultItem.update({ where: { id }, data })
        : current;

    await syncVaultUpdate(tx, current, updated, {
      fund,
      fundProvided,
      saleFund,
      saleFundProvided,
    });

    return (await tx.vaultItem.findUnique({ where: { id } })) ?? updated;
  }, TX_OPTS);

  const [inFin, outFin] = await Promise.all([
    refreshed.batchId !== null
      ? prisma.financeEntry.findUnique({
          where: { source_refId: { source: "BERANGKAS_MASUK", refId: refreshed.batchId } },
          select: { fund: true },
        })
      : Promise.resolve(null),
    refreshed.outId !== null
      ? prisma.financeEntry.findUnique({
          where: { source_refId: { source: "BERANGKAS_JUAL", refId: refreshed.outId } },
          select: { fund: true },
        })
      : Promise.resolve(null),
  ]);

  return serialize(refreshed, {
    fund: inFin?.fund ?? null,
    saleFund: outFin?.fund ?? null,
  });
}

export async function deleteVault(id: number) {
  const row = await prisma.vaultItem.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "Barang Berangkas tidak ditemukan");

  await prisma.$transaction(async (tx) => {
    await tx.vaultItem.delete({ where: { id } });
    await syncVaultDelete(tx, row);
  }, TX_OPTS);

  return { id, name: row.name, serialNumber: row.serialNumber };
}
