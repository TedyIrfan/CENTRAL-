// Pintu masuk publik modul stok. Logika dipecah ke: parse (validasi),
// read (daftar & detail), history, report (laporan), katalog (CRUD barang),
// dan mutate (barang masuk/keluar).

export { parseDay, parseMonth } from "./stok-parse";
export {
  statusOf,
  parseStockParams,
  listStock,
  stockStats,
  itemOptions,
  itemDetail,
  type StockListParams,
} from "./stok-read";
export { parseHistoryParams, listHistory, type HistoryParams } from "./stok-history";
export {
  latestMonth,
  latestDay,
  monthlyReport,
  weeklyReport,
  dailyReport,
} from "./stok-report";
export { listCatalog, createItem, updateItem, itemDeleteSummary, deleteItem } from "./stok-katalog";
export {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  resolveCategoryId,
} from "./stok-categories";
export { createBatch, createOut, updateBatch, deleteBatch, updateOut, deleteOut } from "./stok-mutate";
