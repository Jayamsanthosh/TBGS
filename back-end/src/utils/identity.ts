import { Request } from "express";

export interface IdentityInfo {
  USER: string;
  ROLE: string;
  MAC_ADDRESS: string;
  /** Employee behind the login; null when the login is not linked to an employee. */
  EMP_ID: number | null;
  /** Display name of the login's employee, falling back to the login name. */
  EMP_NAME: string;
}

export const identityFrom = (req: Request): IdentityInfo => {
  const user = (req as any).user as
    | {
        loginName?: string;
        role?: string;
        employee?: { empId?: number | null; empName?: string | null };
      }
    | undefined;
  const loginName = user?.loginName || "";
  const empId =
    user?.employee?.empId !== null && user?.employee?.empId !== undefined
      ? Number(user.employee.empId)
      : null;
  return {
    USER: loginName,
    ROLE: user?.role || "",
    MAC_ADDRESS: "WEB",
    EMP_ID: Number.isFinite(empId as number) ? (empId as number) : null,
    EMP_NAME: String(user?.employee?.empName || "").trim() || loginName,
  };
};
