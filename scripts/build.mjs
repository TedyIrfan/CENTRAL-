import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

run("prisma generate");

if (process.env.VERCEL && process.env.DATABASE_URL) {
  console.log("[build] Vercel terdeteksi — menjalankan prisma migrate deploy...");
  run("prisma migrate deploy");
}

run("next build");
