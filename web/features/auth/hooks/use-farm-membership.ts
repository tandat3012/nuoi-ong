'use client';

import { useAuthContext } from '../context/auth-context';
import {
  FARM_ADMIN_ROLES,
  FARM_AREA_ROLES,
  HISTORY_ROLES,
  RESTOCK_ROLES,
  MASTER_DATA_ROLES,
  COD_SETTLEMENT_ACCESS_ROLES,
  COD_SETTLEMENT_APPROVE_ROLES,
  STORE_DELIVERY_ROLES,
  STORE_MANAGE_ROLES,
  STOCK_WRITE_ROLES,
  WAREHOUSE_MANAGE_ROLES,
  hasAnyRole,
} from '../farm-roles';

/** Membership of the selected farm and what its roles allow; see farm-roles.ts. */
export function useFarmMembership() {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  const roles = membership?.roles ?? [];
  const isStoreFarm = !!selectedFarmId && data.storeFarmIds.includes(selectedFarmId);
  return {
    selectedFarmId,
    membership,
    /** Personnel, assets and maintenance management. */
    canManageFarm: hasAnyRole(roles, FARM_ADMIN_ROLES),
    canManageWarehouse: hasAnyRole(roles, WAREHOUSE_MANAGE_ROLES),
    canManageStore: hasAnyRole(roles, STORE_MANAGE_ROLES),
    canDeliver: hasAnyRole(roles, STORE_DELIVERY_ROLES),
    canApproveCodSettlements: hasAnyRole(roles, COD_SETTLEMENT_APPROVE_ROLES),
    canAccessCodSettlements: hasAnyRole(roles, COD_SETTLEMENT_ACCESS_ROLES),
    isDeliveryStaff: roles.includes('DELIVERY_STAFF'),
    /** The store catalog is shared by every farm; only admins edit it. */
    canEditCatalog: roles.includes('ADMIN'),
    canAccessFarmArea: hasAnyRole(roles, FARM_AREA_ROLES),
    canAccessRestock: hasAnyRole(roles, RESTOCK_ROLES),
    canAccessMasterData: hasAnyRole(roles, MASTER_DATA_ROLES),
    /** The API applies role-specific history scope. */
    canViewHistory: hasAnyRole(roles, HISTORY_ROLES),
    canViewMetrics: hasAnyRole(roles, [...STOCK_WRITE_ROLES, 'STORE_MANAGER']),
    isStoreFarm,
  };
}
