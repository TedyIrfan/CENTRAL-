import { FinanceFund, FundingSource, WeaponStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { recordStockExpense, recordStockSale } from "@/lib/keuangan-stock";
import { OUT_WEAPON_STATUSES, statusToOutKind } from "@/lib/berangkas-sync";
import { fail, parseDurability, parseStatus, type Fields } from "@/lib/berangkas-parse";

/**
 * Input banyak SN senjata sekaligus (tempel daftar). Setiap SN jadi satu unit,
 * dan dibuatkan satu batch masuk supaya stok qty ikut bertambah.
 */
export async function createUnitsBulk(input: Record<string, unknown>) {
  const errors: Fields = {};

  const rawItemId = typeof input.itemId === "string" ? Number(input.itemId) : input.itemId;
  const itemId =
    typeof rawItemId === "number" && Number.isInteger(rawItemId) && rawItemId > 0 ? rawItemId : null;
  if (!itemId) fail({ itemId: "Barang wajib dipilih" });

  const item = await prisma.item.findUnique({
    where: { id: itemId! },
    include: { category: { select: { code: true } } },
  });
  if (!item) fail({ itemId: "Barang tidak ditemukan di katalog" });
  if (item!.trackMode !== "SERIAL") fail({ itemId: "Input daftar SN hanya untuk senjata" });

  const raw = typeof input.serials === "string" ? input.serials : "";
  const tokens = raw
    .split(/[\s,;|]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (tokens.length === 0) fail({ serials: "Tempel minimal satu SN" });
  if (tokens.length > 1000) fail({ serials: "Maksimal 1.000 SN sekali masuk" });

  const seen = new Set<string>();
  const unique: string[] = [];
  let duplicateInInput = 0;
  for (const sn of tokens) {
    if (sn.length < 4 || sn.length > 60) {
      fail({ serials: `SN tidak valid: ${sn}` });
    }
    if (seen.has(sn)) {
      duplicateInInput += 1;
      continue;
    }
    seen.add(sn);
    unique.push(sn);
  }

  let unitCost: number | null = null;
  if (input.unitCost !== undefined && input.unitCost !== null && input.unitCost !== "") {
    const n = typeof input.unitCost === "string" ? Number(input.unitCost) : input.unitCost;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1_000_000_000_000) {
      fail({ unitCost: "Harga modal harus bilangan bulat" });
    }
    unitCost = n as number;
  }

  let salePrice: number | null = null;
  if (input.salePrice !== undefined && input.salePrice !== null && input.salePrice !== "") {
    const n = typeof input.salePrice === "string" ? Number(input.salePrice) : input.salePrice;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1_000_000_000_000) {
      fail({ salePrice: "Harga jual harus bilangan bulat" });
    }
    salePrice = n as number;
  }

  const durability = parseDurability(input.durability, errors);
  const status = parseStatus(input.status, errors) ?? WeaponStatus.TERSEDIA;

  const fundingRaw = typeof input.funding === "string" ? input.funding.toUpperCase() : "KAS_CT";
  const funding = (Object.values(FundingSource) as string[]).includes(fundingRaw)
    ? (fundingRaw as FundingSource)
    : null;
  if (!funding) fail({ funding: "Sumber dana tidak valid" });

  const fundRaw = typeof input.fund === "string" ? input.fund.toUpperCase() : null;
  const fund =
    fundRaw && (Object.values(FinanceFund) as string[]).includes(fundRaw)
      ? (fundRaw as FinanceFund)
      : null;
  if (fundRaw && !fund) errors.fund = "Kantong keuangan tidak valid";
  if (funding !== "FREE" && unitCost !== null && unitCost > 0 && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }
  if (status === "TERJUAL" && salePrice !== null && salePrice > 0 && !fund) {
    errors.fund = "Pilih kantong keuangan (Uang Putih / Uang Merah)";
  }

  if (Object.keys(errors).length) fail(errors);

  let holder: string | null = null;
  if (typeof input.holder === "string" && input.holder.trim() !== "") {
    holder = input.holder.trim().slice(0, 100);
  }

  let depositedBy: string | null = null;
  if (typeof input.depositedBy === "string" && input.depositedBy.trim() !== "") {
    depositedBy = input.depositedBy.trim().slice(0, 100);
  }

  let note: string | null = null;
  if (typeof input.note === "string") {
    const n = input.note.trim();
    if (n.length > 300) fail({ note: "Keterangan maksimal 300 karakter" });
    note = n === "" ? null : n;
  } else if (input.note !== undefined && input.note !== null) {
    fail({ note: "Keterangan harus berupa teks" });
  }

  let receivedAt = new Date();
  if (typeof input.date === "string" && input.date !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) fail({ date: "Tanggal harus format YYYY-MM-DD" });
    const [y, m, d] = input.date.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
      fail({ date: "Tanggal tidak valid" });
    }
    receivedAt = parsed;
  } else {
    receivedAt = new Date(Date.UTC(receivedAt.getUTCFullYear(), receivedAt.getUTCMonth(), receivedAt.getUTCDate()));
  }

  const existing = await prisma.vaultItem.findMany({
    where: { serialNumber: { in: unique } },
    select: { serialNumber: true },
  });
  const exists = new Set(existing.map((e) => (e.serialNumber ?? "").toUpperCase()));
  const toCreate = unique.filter((sn) => !exists.has(sn));

  if (toCreate.length === 0) {
    throw new ApiError(409, "Semua SN sudah ada di Berangkas", {
      serials: `${exists.size} SN sudah tercatat, tidak ada yang baru`,
    });
  }

  await prisma.$transaction(async (tx) => {
    const isImmediateOut = OUT_WEAPON_STATUSES.has(status);
    const batch = await tx.stockBatch.create({
      data: {
        itemId: item!.id,
        qtyIn: toCreate.length,
        qtyLeft: isImmediateOut ? 0 : toCreate.length,
        unitCost,
        origin: "BELI",
        funding: funding!,
        depositedBy,
        party: holder,
        receivedAt,
        note: note ?? "Input SN massal",
      },
    });

    let createdOutId: number | null = null;
    if (isImmediateOut) {
      const createdOut = await tx.stockOut.create({
        data: {
          itemId: item!.id,
          kind: statusToOutKind(status),
          qty: toCreate.length,
          unitValue: status === "TERJUAL" ? salePrice : null,
          party: holder,
          pj: holder,
          occurredAt: receivedAt,
          note: note ?? "Input SN massal",
        },
      });
      createdOutId = createdOut.id;

      if (status === "TERJUAL" && salePrice !== null && salePrice > 0 && fund) {
        await recordStockSale(tx, {
          fund,
          category: item!.category.code,
          itemName: item!.name,
          qty: toCreate.length,
          unitPrice: salePrice,
          date: receivedAt,
          pj: holder,
          note,
          party: holder,
          refId: createdOut.id,
        });
      }
    }

    await tx.vaultItem.createMany({
      data: toCreate.map((sn) => ({
        itemId: item!.id,
        batchId: batch.id,
        outId: createdOutId,
        name: item!.name,
        serialNumber: sn,
        isWeapon: true,
        status,
        depositedBy,
        enteredBy: holder,
        ...(isImmediateOut ? { releasedBy: holder, holder, leftAt: receivedAt } : {}),
        acquiredAt: receivedAt,
        durability: durability ?? null,
        unitCost,
        salePrice,
        note,
      })),
    });

    if (funding !== "FREE") {
      await recordStockExpense(tx, {
        fund: fund!,
        category: item!.category.code,
        itemName: item!.name,
        qty: toCreate.length,
        unitPrice: unitCost,
        date: receivedAt,
        pj: holder,
        note,
        refId: batch.id,
      });
    }
  }, { maxWait: 10000, timeout: 20000 });

  const left = await prisma.stockBatch.aggregate({
    where: { itemId: item!.id },
    _sum: { qtyLeft: true },
  });

  return {
    item: { id: item!.id, name: item!.name, unit: item!.unit },
    created: toCreate.length,
    duplicateInInput,
    alreadyExist: exists.size,
    stock: left._sum.qtyLeft ?? 0,
  };
}
