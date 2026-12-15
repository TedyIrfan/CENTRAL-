import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { entryValues } from "@/lib/keuangan-parse";
import { serializeFinanceEntry } from "@/lib/keuangan-serialize";

export async function createFinanceEntry(input: Record<string, unknown>) {
  const values = entryValues(input);
  const row = await prisma.financeEntry.create({ data: values });
  return serializeFinanceEntry(row);
}

export async function updateFinanceEntry(id: number, input: Record<string, unknown>) {
  const existing = await prisma.financeEntry.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Transaksi tidak ditemukan");
  if (existing.source !== "MANUAL") {
    throw new ApiError(422, "Transaksi otomatis dari Berangkas tidak bisa diubah di sini");
  }
  const values = entryValues(input, existing);
  const row = await prisma.financeEntry.update({ where: { id }, data: values });
  return serializeFinanceEntry(row);
}

export async function deleteFinanceEntry(id: number) {
  const existing = await prisma.financeEntry.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Transaksi tidak ditemukan");
  if (existing.source !== "MANUAL") {
    const linked =
      existing.refId !== null
        ? existing.source === "BERANGKAS_MASUK"
          ? await prisma.stockBatch.findUnique({ where: { id: existing.refId }, select: { id: true } })
          : existing.source === "BERANGKAS_JUAL"
            ? await prisma.stockOut.findUnique({ where: { id: existing.refId }, select: { id: true } })
            : null
        : null;
    if (linked) {
      throw new ApiError(422, "Transaksi otomatis dari Berangkas tidak bisa dihapus di sini");
    }
  }
  await prisma.financeEntry.delete({ where: { id } });
  return { id: existing.id, itemName: existing.itemName };
}
