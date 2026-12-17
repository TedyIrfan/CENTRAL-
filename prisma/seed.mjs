import { randomBytes, scryptSync } from "node:crypto";
import pkg from "@prisma/client";

const { PrismaClient } = pkg;
const prisma = new PrismaClient();

// Urutan = hierarki, paling atas dulu.
const POSITIONS = ["OG", "UNDER OG", "BIG HOMIES", "HOMIES", "LIL HOMIES", "TAMU"];

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

try {
  await prisma.craftingCategory.createMany({
    data: [
      { name: "Ammo", sortOrder: 1 },
      { name: "Vest Pulau", sortOrder: 2 },
      { name: "Perkakas", sortOrder: 3 },
    ],
    skipDuplicates: true,
  });

  const positionCount = await prisma.position.count();
  if (positionCount === 0) {
    for (const [i, name] of POSITIONS.entries()) {
      await prisma.position.create({ data: { name, sortOrder: i + 1 } });
    }
    console.log("Seed jabatan selesai:", POSITIONS.join(" > "));
  }

  const userCount = await prisma.user.count();
  if (userCount === 0) {
    const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "centralt2026";
    await prisma.user.create({
      data: {
        username,
        name: "Admin",
        passwordHash: hashPassword(password),
        active: true,
      },
    });
    console.log("Seed akun admin awal selesai:", username);
  }
} finally {
  await prisma.$disconnect();
}
