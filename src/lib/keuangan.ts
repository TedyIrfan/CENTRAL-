// Pintu masuk publik modul keuangan. Logika dipecah ke modul-modul kecil:
// parse (validasi), serialize, stock (otomatis dari Berangkas), overview
// (ringkasan bulanan), entries (CRUD transaksi), crafting (CRUD batch).

export { serializeFinanceEntry } from "./keuangan-serialize";
export { financeOverview, type FundSummary } from "./keuangan-overview";
export { kasOverview, type KasFundSummary } from "./keuangan-kas";
export { recordStockExpense, recordStockSale } from "./keuangan-stock";
export { createFinanceEntry, updateFinanceEntry, deleteFinanceEntry } from "./keuangan-entries";
export { createCraftingRun, updateCraftingRun, deleteCraftingRun } from "./keuangan-crafting";
