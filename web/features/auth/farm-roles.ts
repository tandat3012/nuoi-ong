// Mirrors api/src/modules/auth/farm-access/farm-role-groups.ts; the API stays authoritative.
export const FARM_ADMIN_ROLES = ["ADMIN", "FARM_OWNER"];
export const WAREHOUSE_MANAGE_ROLES = [
  ...FARM_ADMIN_ROLES,
  "WAREHOUSE_MANAGER",
];
export const STOCK_WRITE_ROLES = [...WAREHOUSE_MANAGE_ROLES, "EMPLOYEE"];
export const STORE_MANAGE_ROLES = [...FARM_ADMIN_ROLES, "STORE_MANAGER"];
/** Take confirmed orders out for delivery, return them or mark them delivered. */
export const STORE_DELIVERY_ROLES = [
  ...STORE_MANAGE_ROLES,
  "DELIVERY_STAFF",
];
/** Review and confirm daily COD settlements from delivery staff. */
export const COD_SETTLEMENT_APPROVE_ROLES = [
  ...FARM_ADMIN_ROLES,
  "WAREHOUSE_MANAGER",
  "STORE_MANAGER",
];
/** Access COD settlement workflows: delivery staff and approvers. */
export const COD_SETTLEMENT_ACCESS_ROLES = [
  ...COD_SETTLEMENT_APPROVE_ROLES,
  "DELIVERY_STAFF",
];
/** Warehouse, asset and maintenance modules: every farm role except a store-only manager. */
export const MAINTENANCE_WORK_ROLES = ["MAINTENANCE_STAFF"];
export const MAINTENANCE_SCHEDULE_ROLES = [
  ...WAREHOUSE_MANAGE_ROLES,
  ...MAINTENANCE_WORK_ROLES,
];
export const FARM_AREA_ROLES = [
  ...STOCK_WRITE_ROLES,
  ...MAINTENANCE_WORK_ROLES,
  "GUEST",
];
/** Materials, warehouses and shared catalog pages: farm area minus maintenance staff. */
export const MASTER_DATA_ROLES = [...STOCK_WRITE_ROLES, "GUEST"];
/** Receipts and the lists their form reads; the API limits a store manager to the sales warehouse. */
export const RESTOCK_ROLES = [...FARM_AREA_ROLES, "STORE_MANAGER"];
/** Staff permitted to view change history within their API scope. */
export const HISTORY_ROLES = [...STOCK_WRITE_ROLES, "STORE_MANAGER", "DELIVERY_STAFF"];

export const hasAnyRole = (
  roles: readonly string[],
  allowed: readonly string[],
) => roles.some((role) => allowed.includes(role));
