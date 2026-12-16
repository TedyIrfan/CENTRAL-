// Pintu masuk publik modul Berangkas. Logika dipecah ke: parse (validasi),
// serialize, query (daftar & info), crud (satuan), bulk (SN massal masuk),
// dan wd (SN massal keluar/jual).

export {
  parseVaultListParams,
  listVault,
  vaultStats,
  weaponInfo,
  vaultNames,
  getVault,
  type VaultListParams,
} from "./berangkas-query";
export { createVault, updateVault, deleteVault } from "./berangkas-crud";
export { createUnitsBulk } from "./berangkas-bulk";
export { bulkUpdateVaultStatus } from "./berangkas-bulk-status";
export { wdUnitsBulk } from "./berangkas-wd";
