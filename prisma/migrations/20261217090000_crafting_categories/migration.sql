CREATE TABLE "crafting_categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "crafting_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crafting_categories_name_key" ON "crafting_categories"("name");
