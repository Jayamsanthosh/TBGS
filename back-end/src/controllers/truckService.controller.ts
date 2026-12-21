import { Request, Response } from "express";
import { identityFrom } from "../utils/identity";
import { truckServiceScopeEmpId } from "../middlewares/fleetManage.middleware";
import {
  getAllTruckServiceJobCardsService,
  getTruckServiceJobCardHdrService,
  getTruckServiceJobCardDtlsService,
  saveTruckServiceJobCardService,
  updateTruckServiceJobCardService,
  deleteTruckServiceJobCardService,
  saveTruckServiceJobCardDtlService,
  updateTruckServiceJobCardDtlService,
  deleteTruckServiceJobCardDtlService,
  updateTruckServiceJobCardDtlSerialService,
  submitTruckServiceJobCardService,
  approveTruckServiceJobCardService,
  rejectTruckServiceJobCardService,
  completeTruckServiceJobCardService,
  getTruckServiceTruckOptionsService,
  getTruckServiceProductOptionsService,
  getTruckServiceEmployeeOptionsService,
  getTruckServiceTypesService,
  getTruckServiceInstalledProductsService,
  getTruckServiceJobCardPhotosService,
  getTruckServiceJobCardPhotoService,
  saveTruckServiceJobCardPhotoService,
  deleteTruckServiceJobCardPhotoService,
  type TruckServiceJobCardHdrData,
  type TruckServiceJobCardDtlData,
  type TruckServiceCompleteData,
  type TruckServiceJobCardPhotoData,
} from "../services/truckService.services";

const APPROVER_ROLES = new Set([
  "admin",
  "manager",
  "super admin",
  "super admin 02",
]);

const num = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const statusFor = (error: any): number => {
  const message = String(error?.message || "");
  if (/cannot be (edited|deleted|completed|entered|modified)|only a (draft|pending|approved)|only an approved|only a pending|can only be/i.test(message)) {
    return 403;
  }
  if (/not found/i.test(message)) return 404;
  if (/required|must be|already|cannot be less|negative|invalid/i.test(message)) {
    return 400;
  }
  return Number(error?.httpStatus) || 500;
};

const fail = (res: Response, error: any, fallback: string): void => {
  console.error(fallback, error);
  res
    .status(statusFor(error))
    .json({ success: false, message: error?.message || fallback });
};

const isApprover = (req: Request): boolean => {
  const role = String((req as any).user?.role || "").trim().toLowerCase();
  return APPROVER_ROLES.has(role);
};

const validateHdr = (data: TruckServiceJobCardHdrData): string | null => {
  if (!num(data.TRUCK_ID)) return "Truck is required";
  if (!String(data.PROBLEM || "").trim()) return "Problem / complaint is required";

  const odometer = num(data.ODOMETER);
  if (odometer !== null && odometer < 0) return "Odometer cannot be negative";
  return null;
};

const validateDtl = (data: TruckServiceJobCardDtlData): string | null => {
  if (!String(data.PRODUCT_NAME || "").trim() && !num(data.PRODUCT_ID)) {
    return "Product is required";
  }

  const amount = num(data.TOTAL_AMOUNT ?? data.PRODUCT_AMOUNT);
  if (amount !== null && amount < 0) return "Total amount cannot be negative";

  const qty = num(data.REQUIRED_QUANTITY);
  if (qty !== null && (qty < 0 || !Number.isInteger(qty))) {
    return "Required quantity must be a non-negative whole number";
  }

  const estPrice = num(data.ESTIMATED_PRICE);
  if (estPrice !== null && estPrice < 0) return "Estimated price cannot be negative";

  const stock = num(data.AVAILABLE_STOCK);
  if (stock !== null && stock < 0) return "Available stock cannot be negative";
  return null;
};

const validateComplete = (data: TruckServiceCompleteData): string | null => {
  if (!data.SERVICE_DONE_DATE) return "Service date is required";
  if (num(data.SERVICE_DONE_ODOMETER) === null) return "Service odometer is required";
  if (num(data.SERVICE_DONE_ODOMETER)! < 0) return "Service odometer cannot be negative";
  if (!String(data.WORK_DONE || "").trim()) return "Work done is required";
  if (!num(data.SERVICED_BY_EMP_ID)) return "Serviced by is required";

  const cost = num(data.SERVICE_COST);
  if (cost !== null && cost < 0) return "Service cost cannot be negative";

  const nextKm = num(data.NEXT_SERVICE_DUE_KM);
  if (nextKm !== null && nextKm < 0) return "Next service due km cannot be negative";
  return null;
};

export const getAllTruckServiceJobCards = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getAllTruckServiceJobCardsService({
      status: req.query.status as string | undefined,
      truckId: req.query.truckId as string | undefined,
      fromDate: req.query.from as string | undefined,
      toDate: req.query.to as string | undefined,
      search: req.query.search as string | undefined,
      empId: truckServiceScopeEmpId(req),
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch job cards");
  }
};

export const getTruckServiceJobCardHdr = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.query.jcNo || "").trim();
  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  try {
    const item = await getTruckServiceJobCardHdrService(jcNo, truckServiceScopeEmpId(req));
    if (!item) {
      res.status(404).json({ success: false, message: "Job card not found" });
      return;
    }
    res.json({ success: true, data: item });
  } catch (error: any) {
    fail(res, error, "Failed to fetch job card");
  }
};

export const getTruckServiceJobCardDtls = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.query.jcNo || "").trim();
  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  try {
    /* Scoped header check first: lines of someone else's job card must not be
       readable by guessing the job card number. */
    const hdr = await getTruckServiceJobCardHdrService(jcNo, truckServiceScopeEmpId(req));
    if (!hdr) {
      res.status(404).json({ success: false, message: "Job card not found" });
      return;
    }
    const items = await getTruckServiceJobCardDtlsService(jcNo);
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch product changes");
  }
};

export const getTruckServiceTruckOptions = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckServiceTruckOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch truck options");
  }
};

export const getTruckServiceProductOptions = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckServiceProductOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch products");
  }
};

export const getTruckServiceEmployeeOptions = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckServiceEmployeeOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch employees");
  }
};

export const getTruckServiceTypes = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckServiceTypesService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch service types");
  }
};

export const getTruckServiceInstalledProducts = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckServiceInstalledProductsService(
      req.query.truckId as string | undefined
    );
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch installed products");
  }
};

export const saveTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  const data: TruckServiceJobCardHdrData = req.body;
  const identity = identityFrom(req);

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveTruckServiceJobCardService({
      ...data,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({
      success: true,
      message: result.message,
      jcNo: result.JC_NO,
      data: result.JC_NO,
    });
  } catch (error: any) {
    fail(res, error, "Failed to save job card");
  }
};

export const updateTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  const data: TruckServiceJobCardHdrData = req.body;
  const jcNo = String(req.params.jcNo || data.JC_NO || "").trim();
  const identity = identityFrom(req);

  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await updateTruckServiceJobCardService({
      ...data,
      JC_NO: jcNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to update job card");
  }
};

export const deleteTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.params.jcNo || "").trim();
  const identity = identityFrom(req);

  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  try {
    const result = await deleteTruckServiceJobCardService(
      jcNo,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to delete job card");
  }
};

export const saveTruckServiceJobCardDtl = async (
  req: Request,
  res: Response
): Promise<void> => {
  const data: TruckServiceJobCardDtlData = req.body;
  const identity = identityFrom(req);

  if (!String(data.JC_NO || "").trim()) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  const invalid = validateDtl(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveTruckServiceJobCardDtlService({
      ...data,
      /* The changer is the logged-in user: never accept it from the client. */
      CHANGED_BY_EMP_ID: identity.EMP_ID,
      CHANGED_BY_NAME: identity.EMP_NAME || identity.USER,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({
      success: true,
      message: result.message,
      jcDtlId: result.JC_DTL_ID,
      data: result.JC_DTL_ID,
    });
  } catch (error: any) {
    fail(res, error, "Failed to save product change");
  }
};

export const updateTruckServiceJobCardDtl = async (
  req: Request,
  res: Response
): Promise<void> => {
  const data: TruckServiceJobCardDtlData = req.body;
  const id = Number(req.params.id || data.JC_DTL_ID || data.id);
  const identity = identityFrom(req);

  if (!Number.isFinite(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Product change id is required" });
    return;
  }

  const invalid = validateDtl(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await updateTruckServiceJobCardDtlService({
      ...data,
      JC_DTL_ID: id,
      /* The changer is the logged-in user: never accept it from the client. */
      CHANGED_BY_EMP_ID: identity.EMP_ID,
      CHANGED_BY_NAME: identity.EMP_NAME || identity.USER,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to update product change");
  }
};

export const updateTruckServiceJobCardDtlSerial = async (
  req: Request,
  res: Response
): Promise<void> => {
  const id = Number(req.params.id);
  const identity = identityFrom(req);
  const oldSerial = String(req.body?.OLD_SERIAL_NO ?? "").trim();
  const newSerial = String(req.body?.NEW_SERIAL_NO ?? "").trim();

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Product change id is required" });
    return;
  }
  if (oldSerial.length > 100 || newSerial.length > 100) {
    res.status(400).json({ success: false, message: "Serial number cannot exceed 100 characters" });
    return;
  }

  try {
    const result = await updateTruckServiceJobCardDtlSerialService(
      id,
      oldSerial || null,
      newSerial || null,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to save serial numbers");
  }
};

export const deleteTruckServiceJobCardDtl = async (
  req: Request,
  res: Response
): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Product change id is required" });
    return;
  }

  try {
    const result = await deleteTruckServiceJobCardDtlService(id);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to delete product change");
  }
};

export const submitTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.params.jcNo || "").trim();
  const identity = identityFrom(req);

  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  try {
    const result = await submitTruckServiceJobCardService(
      jcNo,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to submit job card");
  }
};

export const approveTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!isApprover(req)) {
    res.status(403).json({ success: false, message: "Only Admin or Manager can approve" });
    return;
  }

  const jcNo = String(req.params.jcNo || "").trim();
  const identity = identityFrom(req);
  const approverEmpId = req.body?.APPROVER_EMP_ID ?? req.body?.approverEmpId ?? null;
  const remarks = String(req.body?.REMARKS ?? req.body?.remarks ?? "").trim() || null;

  try {
    const result = await approveTruckServiceJobCardService(
      jcNo,
      approverEmpId,
      remarks,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to approve job card");
  }
};

export const rejectTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!isApprover(req)) {
    res.status(403).json({ success: false, message: "Only Admin or Manager can reject" });
    return;
  }

  const jcNo = String(req.params.jcNo || "").trim();
  const identity = identityFrom(req);
  const approverEmpId = req.body?.APPROVER_EMP_ID ?? req.body?.approverEmpId ?? null;
  const remarks = String(req.body?.REMARKS ?? req.body?.remarks ?? "").trim();

  if (!remarks) {
    res.status(400).json({ success: false, message: "Rejection reason is required" });
    return;
  }

  try {
    const result = await rejectTruckServiceJobCardService(
      jcNo,
      approverEmpId,
      remarks,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to reject job card");
  }
};

export const completeTruckServiceJobCard = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.params.jcNo || "").trim();
  const data: TruckServiceCompleteData = { ...req.body };
  const identity = identityFrom(req);

  /* Serviced By is the logged-in user; never trust a client-supplied id. */
  if (identity.EMP_ID) data.SERVICED_BY_EMP_ID = identity.EMP_ID;

  const invalid = validateComplete(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await completeTruckServiceJobCardService(
      jcNo,
      data,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to complete service");
  }
};

/* ------------------------------------------------------------------ */
/* Before / After Service Photos                                       */
/* ------------------------------------------------------------------ */

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const photoContentExceedsLimit = (
  data: TruckServiceJobCardPhotoData["CONTENT_DATA"]
): boolean => {
  if (typeof data === "string" && data !== "") {
    const base64 = data.includes(",") ? data.split(",")[1] : data;
    return Math.floor((base64.length * 3) / 4) > MAX_PHOTO_BYTES;
  }
  if (Buffer.isBuffer(data)) return data.length > MAX_PHOTO_BYTES;
  return false;
};

export const getTruckServiceJobCardPhotos = async (
  req: Request,
  res: Response
): Promise<void> => {
  const jcNo = String(req.query.jcNo || "").trim();
  if (!jcNo) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }

  try {
    /* Scoped header check first: photos of someone else's job card must not
       be readable by guessing the job card number. */
    const hdr = await getTruckServiceJobCardHdrService(jcNo, truckServiceScopeEmpId(req));
    if (!hdr) {
      res.status(404).json({ success: false, message: "Job card not found" });
      return;
    }
    const items = await getTruckServiceJobCardPhotosService(jcNo);
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    fail(res, error, "Failed to fetch service photos");
  }
};

export const getTruckServiceJobCardPhoto = async (
  req: Request,
  res: Response
): Promise<void> => {
  const sno = Number(req.params.sno);
  if (!Number.isInteger(sno) || sno <= 0) {
    res.status(400).json({ success: false, message: "A valid photo id is required" });
    return;
  }

  try {
    const photo = await getTruckServiceJobCardPhotoService(sno);
    if (!photo) {
      res.status(404).json({ success: false, message: "Photo not found" });
      return;
    }
    const hdr = await getTruckServiceJobCardHdrService(
      String(photo.JC_NO || ""),
      truckServiceScopeEmpId(req)
    );
    if (!hdr) {
      res.status(404).json({ success: false, message: "Photo not found" });
      return;
    }
    res.json({ success: true, data: photo });
  } catch (error: any) {
    fail(res, error, "Failed to fetch service photo");
  }
};

export const saveTruckServiceJobCardPhoto = async (
  req: Request,
  res: Response
): Promise<void> => {
  const data: TruckServiceJobCardPhotoData = req.body || {};
  const identity = identityFrom(req);

  if (!String(data.JC_NO || "").trim()) {
    res.status(400).json({ success: false, message: "Job Card No is required" });
    return;
  }
  const photoType = String(data.PHOTO_TYPE || "").trim().toUpperCase();
  if (photoType !== "BEFORE" && photoType !== "AFTER") {
    res.status(400).json({ success: false, message: "Photo type must be BEFORE or AFTER" });
    return;
  }
  if (!String(data.FILE_NAME || "").trim()) {
    res.status(400).json({ success: false, message: "File name is required" });
    return;
  }
  if (!data.CONTENT_DATA) {
    res.status(400).json({ success: false, message: "Photo file is required" });
    return;
  }
  if (photoContentExceedsLimit(data.CONTENT_DATA)) {
    res.status(413).json({ success: false, message: "Photo exceeds the 10 MB upload limit" });
    return;
  }

  try {
    const result = await saveTruckServiceJobCardPhotoService({
      ...data,
      PHOTO_TYPE: photoType,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({
      success: true,
      message: result.message,
      sno: result.SNO,
      data: result.SNO,
    });
  } catch (error: any) {
    fail(res, error, "Failed to upload photo");
  }
};

export const deleteTruckServiceJobCardPhoto = async (
  req: Request,
  res: Response
): Promise<void> => {
  const sno = Number(req.params.sno);
  if (!Number.isInteger(sno) || sno <= 0) {
    res.status(400).json({ success: false, message: "A valid photo id is required" });
    return;
  }
  const identity = identityFrom(req);

  try {
    const result = await deleteTruckServiceJobCardPhotoService(
      sno,
      identity.USER || "Admin",
      identity.MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    fail(res, error, "Failed to remove photo");
  }
};
