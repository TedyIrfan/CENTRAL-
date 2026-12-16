import { FinanceFund, type VaultItem } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  fail,
  parseNote,
  parseOptionalDate,
  parseOptionalPrice,
  parseOptionalText,
  parseStatus,
  type Fields,
} from "@/lib/berangkas-parse";
import {
  OUT_WEAPON_STATUSES,
  recalculateItemFifoSafe,
  statusToOutKind,
  syncVaultUpdate,
} from "@/lib/berangkas-sync";
import { recordStockSale } from "@/lib/keuangan-stock";

const TX_OPTS = { maxWait: 10000, timeout: 30000 };

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseOptionalFund(v: unknown, field: string, errors: Fields): FinanceFund | null {
  if (v === undefined || v === null || v === "") return null;
  const upper = typeof v === "string" ? v.toUpperCase() : "";
  if ((Object.values(FinanceFund) as string[]).includes(upper)) {
    return upper as FinanceFund;
  }
  errors[field] = "Kantong keuangan tidak valid";
  return null;
}

/**
 * Ubah status banyak unit SN sekaligus (misal semua unit Dialokasikan milik pesanan
 * tertentu langsung diubah jadi Terjual, Tersedia, Dipinjam, dll.) sekaligus
 * menyinkronkan stok FIFO, StockOut, dan Keuangan.
 */
export async function bulkUpdateVaultStatus(input: Record<string, unknown>) {
  const errors: Fields = {};

  const rawIds = Array.isArray(input.ids) ? input.ids : [];
  const ids = [
    ...new Set(
      rawIds
        .map((v) => (typeof v === "string" ? Number(v) : v))
        .filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0),
    ),
  ];
  if (ids.length === 0) errors.ids = "Pilih minimal satu unit";
  if (ids.length > 500) errors.ids = "Maksimal 500 unit sekali ubah status";

  const status = parseStatus(input.status, errors);
  if (!status && !errors.status) errors.status = "Status tujuan wajib dipilih";

  const holderProvided = typeof input.holder === "string" && input.holder.trim() !== "";
  const holderVal = holderProvided
    ? parseOptionalText(input.holder, "holder", "Pembeli / pemegang", 100, errors)
    : undefined;

  const releasedByProvided = typeof input.releasedBy === "string" && input.releasedBy.trim() !== "";
  const releasedByVal = releasedByProvided
    ? parseOptionalText(input.releasedBy, "releasedBy", "Penanggung jawab", 100, errors)
    : undefined;

  const salePriceProvided =
    input.salePrice !== undefined && input.salePrice !== null && input.salePrice !== "";
  const salePriceVal = salePriceProvided
    ? parseOptionalPrice(input.salePrice, "salePrice", "Harga terjual", errors)
    : undefined;

  const noteProvided = typeof input.note === "string" && input.note.trim() !== "";
  const noteVal = noteProvided ? parseNote(input.note, errors) : undefined;

  const leftAtProvided = typeof input.leftAt === "string" && input.leftAt.trim() !== "";
  const leftAtVal = leftAtProvided
    ? parseOptionalDate(input.leftAt, "leftAt", "Tanggal keluar", errors)
    : undefined;

  const saleFund = parseOptionalFund(input.saleFund, "saleFund", errors);

  if (Object.keys(errors).length) fail(errors);

  const targetStatus = status!;
  const isOut = OUT_WEAPON_STATUSES.has(targetStatus);
  const when = leftAtVal ?? todayUtc();

  const units = await prisma.vaultItem.findMany({
    where: { id: { in: ids } },
    orderBy: [{ id: "asc" }],
  });
  if (units.length === 0) {
    throw new ApiError(404, "Unit yang dipilih tidak ditemukan");
  }

  // Validasi kantong keuangan bila tujuan TERJUAL dan ada unit dengan harga jual > 0.
  if (targetStatus === "TERJUAL" && !saleFund) {
    const outIdsToCheck = units
      .filter((u) => u.status === "TERJUAL" && u.outId !== null)
      .map((u) => u.outId!);
    const existingSaleFins = outIdsToCheck.length
      ? await prisma.financeEntry.findMany({
          where: { source: "BERANGKAS_JUAL", refId: { in: outIdsToCheck } },
          select: { refId: true },
        })
      : [];
    const hasFinOut = new Set(existingSaleFins.map((f) => f.refId));

    const needsFund = units.some((u) => {
      const effectivePrice = salePriceProvided ? (salePriceVal ?? null) : u.salePrice;
      if (effectivePrice === null || effectivePrice <= 0) return false;
      if (u.status === "TERJUAL" && u.outId !== null && hasFinOut.has(u.outId)) return false;
      return true;
    });
    if (needsFund) {
      fail({ saleFund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
    }
  }

  let saleTotal = 0;

  await prisma.$transaction(async (tx) => {
    const byItem = new Map<number, VaultItem[]>();
    const unlinked: VaultItem[] = [];

    for (const u of units) {
      if (u.itemId === null) unlinked.push(u);
      else {
        const list = byItem.get(u.itemId) ?? [];
        list.push(u);
        byItem.set(u.itemId, list);
      }
    }

    for (const [itemId, group] of byItem.entries()) {
      const item = await tx.item.findUnique({
        where: { id: itemId },
        include: { category: { select: { code: true } } },
      });

      const allFreshOut =
        isOut &&
        Boolean(item) &&
        group.every((u) => !OUT_WEAPON_STATUSES.has(u.status));

      const resolved = group.map((u) => ({
        unit: u,
        holder: holderProvided ? (holderVal ?? null) : u.holder,
        releasedBy: releasedByProvided ? (releasedByVal ?? null) : u.releasedBy,
        salePrice: salePriceProvided ? (salePriceVal ?? null) : u.salePrice,
        note: noteProvided ? (noteVal ?? null) : u.note,
      }));

      const canGroupSingleOut =
        allFreshOut &&
        resolved.every(
          (r) =>
            r.holder === resolved[0].holder &&
            r.releasedBy === resolved[0].releasedBy &&
            r.salePrice === resolved[0].salePrice &&
            r.note === resolved[0].note,
        );

      if (canGroupSingleOut && item) {
        const first = resolved[0];
        const createdOut = await tx.stockOut.create({
          data: {
            itemId,
            kind: statusToOutKind(targetStatus),
            qty: group.length,
            unitValue: targetStatus === "TERJUAL" ? first.salePrice : null,
            party: first.holder,
            pj: first.releasedBy,
            occurredAt: when,
            note: first.note,
          },
        });

        if (
          targetStatus === "TERJUAL" &&
          first.salePrice !== null &&
          first.salePrice > 0 &&
          saleFund
        ) {
          await recordStockSale(tx, {
            fund: saleFund,
            category: item.category.code,
            itemName: item.name,
            qty: group.length,
            unitPrice: first.salePrice,
            date: when,
            pj: first.releasedBy ?? first.holder,
            note: first.note,
            party: first.holder,
            refId: createdOut.id,
          });
          saleTotal += group.length * first.salePrice;
        }

        await tx.vaultItem.updateMany({
          where: { id: { in: group.map((u) => u.id) } },
          data: {
            status: targetStatus,
            outId: createdOut.id,
            leftAt: when,
            holder: first.holder,
            releasedBy: first.releasedBy,
            salePrice: first.salePrice,
            note: first.note,
          },
        });

        await recalculateItemFifoSafe(tx, itemId);
        continue;
      }

      // Jalur umum: cocok untuk semua transisi status (termasuk kembali ke Tersedia/Dialokasikan
      // atau unit dengan pembeli/harga berbeda).
      for (const prev of group) {
        const effectiveHolder =
          targetStatus === "TERSEDIA"
            ? null
            : holderProvided
              ? (holderVal ?? null)
              : prev.holder;
        const effectiveReleasedBy =
          targetStatus === "TERSEDIA"
            ? null
            : releasedByProvided
              ? (releasedByVal ?? null)
              : prev.releasedBy;
        const effectiveSalePrice = salePriceProvided ? (salePriceVal ?? null) : prev.salePrice;
        const effectiveNote = noteProvided ? (noteVal ?? null) : prev.note;
        const effectiveLeftAt = isOut
          ? leftAtProvided
            ? (leftAtVal ?? when)
            : (prev.leftAt ?? when)
          : null;

        const updated = await tx.vaultItem.update({
          where: { id: prev.id },
          data: {
            status: targetStatus,
            holder: effectiveHolder,
            releasedBy: effectiveReleasedBy,
            salePrice: effectiveSalePrice,
            note: effectiveNote,
            leftAt: effectiveLeftAt,
          },
        });

        await syncVaultUpdate(tx, prev, updated, {
          saleFund,
          saleFundProvided: saleFund !== null,
        });

        if (targetStatus === "TERJUAL" && effectiveSalePrice && effectiveSalePrice > 0) {
          saleTotal += effectiveSalePrice;
        }
      }
    }

    for (const prev of unlinked) {
      const effectiveHolder =
        targetStatus === "TERSEDIA"
          ? null
          : holderProvided
            ? (holderVal ?? null)
            : prev.holder;
      const effectiveReleasedBy =
        targetStatus === "TERSEDIA"
          ? null
          : releasedByProvided
            ? (releasedByVal ?? null)
            : prev.releasedBy;
      const effectiveSalePrice = salePriceProvided ? (salePriceVal ?? null) : prev.salePrice;
      const effectiveNote = noteProvided ? (noteVal ?? null) : prev.note;
      const effectiveLeftAt = isOut
        ? leftAtProvided
          ? (leftAtVal ?? when)
          : (prev.leftAt ?? when)
        : null;

      await tx.vaultItem.update({
        where: { id: prev.id },
        data: {
          status: targetStatus,
          holder: effectiveHolder,
          releasedBy: effectiveReleasedBy,
          salePrice: effectiveSalePrice,
          note: effectiveNote,
          leftAt: effectiveLeftAt,
        },
      });
    }
  }, TX_OPTS);

  return {
    updated: units.length,
    status: targetStatus,
    saleTotal: saleTotal > 0 ? saleTotal : null,
  };
}
