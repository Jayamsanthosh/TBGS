"use client";

import { useAppSelector } from "@/lib/store";

/**
 * Transport-office write access for the Fleet & Logistics screens.
 *
 * Admin, Manager and the two super-Admin roles may add, change and delete
 * records.  Every other role (clerk, driver, field staff) is read-only and,
 * on the list screens, only sees the rows the API scopes to their own name.
 *
 * The back-end enforces the same allow-list with `requireFleetManage`, so this
 * hook only decides which buttons are worth showing.
 */
export const FLEET_MANAGE_ROLE_IDS = [1, 2, 6, 8];

const FLEET_MANAGE_ROLE_NAMES = [
  "admin",
  "manager",
  "super admin",
  "super admin 02",
  "administrator",
];

const roleOf = (authUser: any): { roleId: number; roleName: string } => ({
  roleId: Number(authUser?.roleId ?? authUser?.ROLE_ID ?? NaN),
  roleName: String(authUser?.role ?? authUser?.ROLE ?? "")
    .trim()
    .toLowerCase(),
});

export const useFleetManage = (): boolean => {
  const authUser = useAppSelector((s: any) => s.auth.user);
  const { roleId, roleName } = roleOf(authUser);
  return FLEET_MANAGE_ROLE_IDS.includes(roleId) || FLEET_MANAGE_ROLE_NAMES.includes(roleName);
};

/**
 * Job-card editor access for Truck Service.
 *
 * Workshop mechanics (role 14) may add/edit job cards (header, product
 * lines, photos), submit them for approval, and record service completion
 * (completion details + serial numbers). Approval, rejection and deletion
 * stay on `useFleetManage`.
 */
export const FLEET_JOB_CARD_EDITOR_ROLE_IDS = [...FLEET_MANAGE_ROLE_IDS, 14];

export const useFleetJobCardEditor = (): boolean => {
  const authUser = useAppSelector((s: any) => s.auth.user);
  const { roleId, roleName } = roleOf(authUser);
  return (
    FLEET_JOB_CARD_EDITOR_ROLE_IDS.includes(roleId) ||
    FLEET_MANAGE_ROLE_NAMES.includes(roleName) ||
    roleName === "mechanic"
  );
};
