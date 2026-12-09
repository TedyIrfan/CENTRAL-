-- CreateEnum
CREATE TYPE "FinanceFund" AS ENUM ('UANG_PUTIH', 'UANG_MERAH');

-- CreateEnum
CREATE TYPE "FinanceKind" AS ENUM ('PENGELUARAN', 'PENJUALAN', 'KAS', 'HUTANG');

-- CreateTable
CREATE TABLE "finance_entries" (
    "id" SERIAL NOT NULL,
    "fund" "FinanceFund" NOT NULL,
    "kind" "FinanceKind" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "date_label" TEXT,
    "group_name" TEXT,
    "item_name" TEXT NOT NULL,
    "qty" INTEGER,
    "qty_text" TEXT,
    "unit_price" INTEGER,
    "debit" INTEGER NOT NULL DEFAULT 0,
    "credit" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crafting_runs" (
    "id" SERIAL NOT NULL,
    "fund" "FinanceFund" NOT NULL DEFAULT 'UANG_PUTIH',
    "title" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "sale_total" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crafting_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crafting_costs" (
    "id" SERIAL NOT NULL,
    "run_id" INTEGER NOT NULL,
    "item_name" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "crafting_costs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "finance_entries_fund_kind_date_idx" ON "finance_entries"("fund", "kind", "date");

-- CreateIndex
CREATE INDEX "finance_entries_date_idx" ON "finance_entries"("date");

-- CreateIndex
CREATE INDEX "crafting_runs_date_idx" ON "crafting_runs"("date");

-- CreateIndex
CREATE INDEX "crafting_costs_run_id_idx" ON "crafting_costs"("run_id");

-- AddForeignKey
ALTER TABLE "crafting_costs" ADD CONSTRAINT "crafting_costs_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "crafting_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
