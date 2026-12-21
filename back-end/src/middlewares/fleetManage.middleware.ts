import { Request, Response, NextFunction } from "express";

/**
 * requireFleetManage
 * ---------------------------------------------------------------------
 * Step 2 of RBAC for the fleet screens: authorise WHAT the caller may do.
 *
 * Consignment Work is created, edited, cancelled and deleted by the
 * transport office (Admin / Manager / super Admin).  Everybody else - the
 * clerks and field staff who run the deliveries - may read the job and
 * record the delivery confirmation (POD), but must never change the job
 * itself.  The Role-To-Link permission still decides whether a role can
 * open the screen at all; this guard only narrows the write routes.
 *
 * roleId is the only trusted value (the JWT documents role as display
 * only), so the allow-list is built from the role ids of the transport
 * office roles:
 *   1 = Admin, 2 = Manager, 6 = super Admin 02, 8 = super Admin
 * ---------------------------------------------------------------------
 */
const FLEET_MANAGE_ROLE_IDS = new Set([1, 2, 6, 8]);

/* Workshop mechanics (role 14) may raise, edit, submit and complete job
   cards (including recording completion serials), but never approve,
   reject or delete them. */
const FLEET_JOB_CARD_EDITOR_ROLE_IDS = new Set([1, 2, 6, 8, 14]);

/* Completion is recorded by the workshop as well as the transport office. */
const FLEET_JOB_CARD_COMPLETER_ROLE_IDS = new Set([1, 2, 6, 8, 14]);

export const isFleetManager = (req: Request): boolean =>
  FLEET_MANAGE_ROLE_IDS.has(Number(req.user?.roleId));

export const isFleetJobCardEditor = (req: Request): boolean =>
  FLEET_JOB_CARD_EDITOR_ROLE_IDS.has(Number(req.user?.roleId));

export const isFleetJobCardCompleter = (req: Request): boolean =>
  FLEET_JOB_CARD_COMPLETER_ROLE_IDS.has(Number(req.user?.roleId));

/**
 * fleetScopeEmpId
 * ---------------------------------------------------------------------
 * Step 3 of RBAC for the fleet screens: authorise WHICH ROWS the caller
 * may see.  Everybody outside the transport office only ever sees the
 * work assigned to their own name, so the list endpoints narrow their
 * result to this employee id.
 *
 * The transport office is unrestricted (null).  A login without an
 * employee record gets -1, which matches no row - showing everything
 * would leak the whole fleet, showing nothing is the safe answer.
 * ---------------------------------------------------------------------
 */
export const fleetScopeEmpId = (req: Request): number | null => {
  if (isFleetManager(req)) return null;
  const empId = Number(req.user?.employee?.empId);
  return Number.isFinite(empId) && empId > 0 ? empId : -1;
};

/**
 * truckServiceScopeEmpId
 * ---------------------------------------------------------------------
 * The workshop mechanic (role 14) works on every job card in the service
 * bay, so truck-service reads are unrestricted for that role too.  Other
 * fleet screens keep using fleetScopeEmpId, which still narrows a
 * non-manager to their own employee id.
 * ---------------------------------------------------------------------
 */
export const truckServiceScopeEmpId = (req: Request): number | null => {
  if (isFleetManager(req) || isFleetJobCardEditor(req)) return null;
  return fleetScopeEmpId(req);
};

/** True when the signed-in employee is the assignee or the driver of a job. */
export const isFleetAssignee = (
  req: Request,
  empIds: Array<number | string | null | undefined>
): boolean => {
  const empId = Number(req.user?.employee?.empId);
  if (!Number.isFinite(empId) || empId <= 0) return false;
  return empIds.some(
    (value) =>
      value !== null && value !== undefined && String(value) !== "" && Number(value) === empId
  );
};

export const requireFleetManage = (req: Request, res: Response, next: NextFunction): void => {
  const roleId = Number(req.user?.roleId);

  if (FLEET_MANAGE_ROLE_IDS.has(roleId)) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    message: "Only Admin, Manager or super Admin can add, change or delete this record.",
  });
};

export const requireJobCardEditor = (req: Request, res: Response, next: NextFunction): void => {
  const roleId = Number(req.user?.roleId);

  if (FLEET_JOB_CARD_EDITOR_ROLE_IDS.has(roleId)) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    message: "Only Admin, Manager, super Admin or Mechanic can add or edit job cards.",
  });
};

export const requireJobCardCompleter = (req: Request, res: Response, next: NextFunction): void => {
  const roleId = Number(req.user?.roleId);

  if (FLEET_JOB_CARD_COMPLETER_ROLE_IDS.has(roleId)) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    message: "Only Admin, Manager, super Admin or Mechanic can complete service.",
  });
};
