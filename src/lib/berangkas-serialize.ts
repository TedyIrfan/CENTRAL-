import type { FinanceFund, VaultItem as VaultRow } from "@prisma/client";

/** Ubah baris VaultItem Prisma menjadi bentuk JSON untuk API/client. */
export function serialize(
  r: VaultRow,
  funds?: { fund?: FinanceFund | null; saleFund?: FinanceFund | null },
) {
  return {
    id: r.id,
    itemId: r.itemId,
    name: r.name,
    serialNumber: r.serialNumber,
    isWeapon: r.isWeapon,
    durability: r.durability,
    status: r.status,
    holder: r.holder,
    depositedBy: r.depositedBy,
    enteredBy: r.enteredBy,
    releasedBy: r.releasedBy,
    acquiredAt: r.acquiredAt ? r.acquiredAt.toISOString() : null,
    leftAt: r.leftAt ? r.leftAt.toISOString() : null,
    unitCost: r.unitCost,
    salePrice: r.salePrice,
    fund: funds?.fund ?? null,
    saleFund: funds?.saleFund ?? null,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
