// Jalankan setelah migrasi dan seed: node --env-file=.env scripts/test-crafting-categories.mjs
import assert from "node:assert/strict";
import pkg from "@prisma/client";

const prisma = new pkg.PrismaClient();
try {
  const categories = await prisma.craftingCategory.findMany({
    select: { name: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  assert.deepEqual(
    categories.map(({ name }) => name),
    ["Ammo", "Vest Pulau", "Perkakas"],
  );
  console.log("PASS kategori Crafting tersedia dalam urutan yang benar tanpa duplikasi");
} finally {
  await prisma.$disconnect();
}
