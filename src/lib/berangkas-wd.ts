import { FinanceFund, WeaponStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { recordStockSale } from "@/lib/keuangan-stock";
import { fail } from "@/lib/berangkas-parse";

/** WD massal: keluarkan beberapa unit sekaligus lewat daftar SN. */
export async function wdUnitsBulk(input: Record<string, unknown>) {
  const rawItemId = typeof input.itemId === "string" ? Number(input.itemId) : input.itemId;
  const itemId =
    typeof rawItemId === "number" && Number.isInteger(rawItemId) && rawItemId > 0 ? rawItemId : null;
  if (!itemId) fail({ itemId: "Barang wajib dipilih" });

  const item = await prisma.item.findUnique({
    where: { id: itemId! },
    include: { category: { select: { code: true } } },
  });
  if (!item) fail({ itemId: "Barang tidak ditemukan" });
  if (item!.trackMode !== "SERIAL") fail({ itemId: "WD daftar SN hanya untuk senjata" });

  const kindRaw = typeof input.kind === "string" ? input.kind.toUpperCase() : "JUAL";
  type KindRules = {
    unit: WeaponStatus;
    /** Jenis StockOut; null = barang tidak keluar gudang, jadi tidak ada transaksi keluar. */
    out: "JUAL" | "WD" | "HILANG" | "DILOOTING" | null;
    /** Status unit yang boleh diproses untuk jenis ini. */
    from: WeaponStatus[];
    /** true = barang benar-benar keluar: batch dipotong & tanggal keluar diisi. */
    leaves: boolean;
    label: string;
  };
  const allowed: Record<string, KindRules> = {
    JUAL: {
      unit: "TERJUAL",
      out: "JUAL",
      // Unit yang sudah dialokasikan boleh dilunasi memakai SN yang sama.
      from: ["TERSEDIA", "DIALOKASIKAN"],
      leaves: true,
      label: "dijual",
    },
    ALOKASI: {
      unit: "DIALOKASIKAN",
      out: null,
      from: ["TERSEDIA"],
      leaves: false,
      label: "dialokasikan",
    },
    LEPAS_ALOKASI: {
      unit: "TERSEDIA",
      out: null,
      from: ["DIALOKASIKAN"],
      leaves: false,
      label: "alokasi dilepas",
    },
    DIPINJAM: { unit: "DIPINJAM", out: "WD", from: ["TERSEDIA"], leaves: true, label: "dipinjamkan" },
    JAMINAN: { unit: "JAMINAN", out: "WD", from: ["TERSEDIA"], leaves: true, label: "dijadikan jaminan" },
    HILANG: { unit: "HILANG", out: "HILANG", from: ["TERSEDIA"], leaves: true, label: "dicatat hilang" },
    DILOOTING: { unit: "DILOOTING", out: "DILOOTING", from: ["TERSEDIA"], leaves: true, label: "dicatat dilooting" },
  };
  if (!(kindRaw in allowed)) fail({ kind: "Jenis keluar tidak valid" });
  const kind = kindRaw as keyof typeof allowed;
  const rules = allowed[kind];

  const raw = typeof input.serials === "string" ? input.serials : "";
  const tokens = raw
    .split(/[\s,;|]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (tokens.length === 0) fail({ serials: "Tempel minimal satu SN" });
  if (tokens.length > 1000) fail({ serials: "Maksimal 1.000 SN sekali WD" });

  const holder = typeof input.holder === "string" && input.holder.trim() !== "" ? input.holder.trim().slice(0, 100) : null;
  const releasedBy =
    typeof input.releasedBy === "string" && input.releasedBy.trim() !== ""
      ? input.releasedBy.trim().slice(0, 100)
      : null;

  // Lepas alokasi tidak butuh nama pemegang — unit justru dikembalikan ke gudang.
  if (kind !== "LEPAS_ALOKASI" && holder === null) {
    fail({ holder: "Nama pembeli / pemegang wajib diisi" });
  }

  // Keterangan wajib untuk setiap transaksi, kecuali melepas alokasi.
  const noteRaw = typeof input.note === "string" ? input.note.trim() : "";
  if (noteRaw === "" && kind !== "LEPAS_ALOKASI") {
    fail({ note: "Keterangan wajib diisi — untuk apa barang keluar" });
  }
  if (noteRaw.length > 300) {
    fail({ note: "Keterangan maksimal 300 karakter" });
  }
  const note = noteRaw === "" ? null : noteRaw;

  // Harga jual per unit — hanya dipakai untuk Jual; kalau diisi, otomatis masuk Keuangan.
  let unitValue: number | null = null;
  if (input.unitValue !== undefined && input.unitValue !== null && input.unitValue !== "") {
    const n = typeof input.unitValue === "string" ? Number(input.unitValue) : input.unitValue;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 1_000_000_000_000) {
      fail({ unitValue: "Harga jual harus bilangan bulat" });
    }
    unitValue = n as number;
  }

  // Kantong keuangan dipilih manual di form; wajib bila penjualan punya harga.
  const fundRaw = typeof input.fund === "string" ? input.fund.toUpperCase() : null;
  const fund =
    fundRaw && (Object.values(FinanceFund) as string[]).includes(fundRaw)
      ? (fundRaw as FinanceFund)
      : null;
  if (fundRaw && !fund) fail({ fund: "Kantong keuangan tidak valid" });
  if (kind === "JUAL" && unitValue !== null && unitValue > 0 && !fund) {
    fail({ fund: "Pilih kantong keuangan (Uang Putih / Uang Merah)" });
  }

  let occurredAt = new Date();
  if (typeof input.date === "string" && input.date !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) fail({ date: "Tanggal harus format YYYY-MM-DD" });
    const [y, m, d] = input.date.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
      fail({ date: "Tanggal tidak valid" });
    }
    occurredAt = parsed;
  } else {
    occurredAt = new Date(Date.UTC(occurredAt.getUTCFullYear(), occurredAt.getUTCMonth(), occurredAt.getUTCDate()));
  }

  const unique = [...new Set(tokens)];
  const found = await prisma.vaultItem.findMany({
    where: { itemId: item!.id, serialNumber: { in: unique } },
    select: { id: true, serialNumber: true, status: true },
  });
  const bySn = new Map(found.map((u) => [(u.serialNumber ?? "").toUpperCase(), u]));
  const notFound: string[] = [];
  const notAvailable: string[] = [];
  const take: number[] = [];
  for (const sn of unique) {
    const unit = bySn.get(sn);
    if (!unit) notFound.push(sn);
    else if (!rules.from.includes(unit.status)) notAvailable.push(sn);
    else take.push(unit.id);
  }

  if (take.length === 0) {
    throw new ApiError(422, "Tidak ada SN yang bisa diproses", {
      serials: `${notFound.length} SN tidak ditemukan, ${notAvailable.length} SN statusnya tidak cocok`,
    });
  }

  await prisma.$transaction(async (tx) => {
    // Alokasi / lepas alokasi tidak mengeluarkan barang: batch & StockOut tidak disentuh.
    if (rules.leaves) {
      const batches = await tx.stockBatch.findMany({
        where: { itemId: item!.id, qtyLeft: { gt: 0 } },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
        select: { id: true, qtyLeft: true },
      });
      const available = batches.reduce((n, b) => n + b.qtyLeft, 0);
      if (available < take.length) {
        throw new ApiError(422, `Stok ${item!.name} tinggal ${available}`, {
          serials: `Stok tersedia cuma ${available}, tidak cukup untuk ${take.length} SN`,
        });
      }
      let remaining = take.length;
      for (const batch of batches) {
        if (remaining === 0) break;
        const consume = Math.min(batch.qtyLeft, remaining);
        await tx.stockBatch.update({
          where: { id: batch.id },
          data: { qtyLeft: { decrement: consume } },
        });
        remaining -= consume;
      }
    }

    let createdOutId: number | null = null;
    if (rules.out) {
      const created = await tx.stockOut.create({
        data: {
          itemId: item!.id,
          kind: rules.out as never,
          qty: take.length,
          unitValue: kind === "JUAL" ? unitValue : null,
          party: holder,
          pj: releasedBy,
          occurredAt,
          note,
        },
      });
      createdOutId = created.id;

      // Penjualan senjata dengan harga langsung jadi pemasukan di Keuangan.
      if (kind === "JUAL") {
        await recordStockSale(tx, {
          fund: fund!,
          category: item!.category.code,
          itemName: item!.name,
          qty: take.length,
          unitPrice: unitValue,
          date: occurredAt,
          pj: releasedBy,
          note,
          party: holder,
          refId: created.id,
        });
      }
    }

    await tx.vaultItem.updateMany({
      where: { id: { in: take } },
      // Keterangan & tanggal keluar ikut disimpan di unit supaya terlihat di daftar SN.
      data: {
        status: rules.unit,
        note,
        releasedBy,
        ...(createdOutId !== null ? { outId: createdOutId } : rules.unit === "TERSEDIA" ? { outId: null } : {}),
        // Lepas alokasi mengembalikan unit ke gudang, jadi pemegangnya dikosongkan.
        ...(rules.unit === "TERSEDIA" ? { holder: null } : holder ? { holder } : {}),
        // Alokasi belum keluar gudang, jadi tanggal keluar dikosongkan.
        leftAt: rules.leaves ? occurredAt : null,
        ...(kind === "JUAL" && unitValue !== null ? { salePrice: unitValue } : {}),
      },
    });
  }, { maxWait: 10000, timeout: 20000 });

  const left = await prisma.stockBatch.aggregate({
    where: { itemId: item!.id },
    _sum: { qtyLeft: true },
  });

  return {
    item: { id: item!.id, name: item!.name, unit: item!.unit },
    created: take.length,
    notFound: notFound.length,
    notAvailable: notAvailable.length,
    action: rules.label,
    saleTotal: kind === "JUAL" && unitValue ? take.length * unitValue : null,
    stock: left._sum.qtyLeft ?? 0,
  };
}
