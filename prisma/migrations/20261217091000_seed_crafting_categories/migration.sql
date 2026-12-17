-- Docker menjalankan migrate deploy tanpa prisma/seed.mjs.
INSERT INTO "crafting_categories" ("name", "sort_order") VALUES
    ('Ammo', 1),
    ('Vest Pulau', 2),
    ('Perkakas', 3)
ON CONFLICT ("name") DO NOTHING;
