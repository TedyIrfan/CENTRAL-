import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

run("prisma generate");

if (process.env.VERCEL && process.env.DATABASE_URL) {
  console.log("[build] Vercel terdeteksi — menjalankan prisma migrate deploy...");
  run("prisma migrate deploy");
  console.log("[build] Menjalankan seed awal (idempotent)...");
  run("node prisma/seed.mjs");
  if (process.env.IMPORT_DESEMBER_2026 === "1") {
    console.log("[build] IMPORT_DESEMBER_2026=1 — mengimpor data Berangkas & Keuangan Desember 2026...");
    run("node scripts/import-desember-2026.mjs --apply");
  }
}

run("next build");
