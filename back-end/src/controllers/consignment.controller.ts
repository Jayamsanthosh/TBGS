import { Request, Response } from "express";
import { identityFrom } from "../utils/identity";
import {
  isFleetManager,
  isFleetAssignee,
  fleetScopeEmpId,
} from "../middlewares/fleetManage.middleware";
import {
  getAllConsignmentsService,
  getConsignmentHdrService,
  getConsignmentDtlsService,
  getConsignmentStopsService,
  getStopStateService,
  getConsignmentOptionsService,
  getConsignmentFormOptionsService,
  getConsignmentFreightService,
  saveConsignmentService,
  updateConsignmentService,
  deleteConsignmentService,
  saveConsignmentDtlService,
  updateConsignmentDtlService,
  deleteConsignmentDtlService,
  saveConsignmentStopService,
  updateConsignmentStopService,
  deleteConsignmentStopService,
  cancelConsignmentService,
  saveConsignmentDeliveryProofService,
  type ConsignmentHdrData,
  type ConsignmentDtlData,
  type ConsignmentStopData,
} from "../services/consignment.services";

const num = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/* Locked records raise plain messages from the stored procedures; surface
   them as a 403 so the UI can show the reason without a generic failure. */
const statusFor = (error: any): number => {
  const message = String(error?.message || "");
  if (/cannot be (edited|deleted)|already (dispatched|delivered|cancelled|submitted)|linked to a truck trip/i.test(message)) {
    return 403;
  }
  return Number(error?.httpStatus) || 500;
};

const isBlank = (value: any): boolean => !String(value ?? "").trim();

const validateHdr = (data: ConsignmentHdrData): string | null => {
  if (!num(data.TRUCK_ID)) return "Truck is required";
  if (isBlank(data.DRIVER_NAME)) return "Driver Name is required";
  if (isBlank(data.DRIVER_PHONE)) return "Driver Mobile No is required";
  if (!num(data.FROM_LOCATION_ID)) return "From Location is required";
  if (!num(data.TO_LOCATION_ID)) return "To Location is required";
  if (num(data.FROM_LOCATION_ID) === num(data.TO_LOCATION_ID)) {
    return "From and To locations must be different";
  }
  if (!data.SCHEDULED_DEPARTURE) return "Scheduled Departure is required";
  if (!data.EXPECTED_DELIVERY) return "Expected Delivery is required";

  const departure = new Date(data.SCHEDULED_DEPARTURE).getTime();
  const delivery = new Date(data.EXPECTED_DELIVERY).getTime();
  if (Number.isFinite(departure) && Number.isFinite(delivery) && delivery < departure) {
    return "Expected Delivery cannot be earlier than Scheduled Departure";
  }

  const freight = num(data.FREIGHT_AMOUNT);
  if (freight !== null && freight < 0) return "Freight amount cannot be negative";

  const packages = num(data.PACKAGE_COUNT);
  if (packages !== null && packages < 0) return "Package count cannot be negative";

  const weight = num(data.GROSS_WEIGHT);
  if (weight !== null && weight < 0) return "Gross weight cannot be negative";

  return null;
};

const validateDtl = (data: ConsignmentDtlData): string | null => {
  if (!num(data.STOP_ID)) return "Customer stop is required for every line";
  if (!num(data.PRODUCT_ID)) return "Product is required for every line";
  if (!num(data.UOM_ID)) return "UOM is required for every line";
  const qty = num(data.QUANTITY);
  if (qty === null || qty <= 0) return "Quantity must be greater than 0 for every line";
  const packages = num(data.PACKAGE_COUNT);
  if (packages !== null && packages < 0) return "Package count cannot be negative";
  const weight = num(data.WEIGHT);
  if (weight !== null && weight < 0) return "Weight cannot be negative";
  return null;
};

const validateStop = (data: ConsignmentStopData): string | null => {
  if (!num(data.CUSTOMER_BP_ID)) return "Customer is required for every stop";
  if (!num(data.LOCATION_ID) && isBlank(data.STOP_ADDRESS)) {
    return "Select the customer stop location or enter a stop address";
  }

  /* A delivery confirmation always carries the truck readings, so the POD
     dialog can never be saved with them missing. */
  if (String(data.STOP_STATUS || "").toUpperCase() === "DL") {
    const fuel = num(data.DELIVERY_FUEL_LEVEL);
    const odometer = num(data.DELIVERY_ODOMETER);

    if (fuel === null || odometer === null) {
      return "Fuel level and speedometer reading are required to record a delivery";
    }
    if (fuel < 0 || fuel > 100) return "Fuel level must be between 0 and 100";
    if (odometer < 0) return "Speedometer reading cannot be negative";
  }

  return null;
};

/* The number arrives as a route param (PUT/DELETE) or as a query string on
   the GET endpoints, where the UI sends `consignmentNo`. Accept the row
   column name too so both spellings resolve. */
const consignmentNoOf = (req: Request, body?: any): string =>
  String(
    req.params.consignmentNo ||
      req.query.consignmentNo ||
      req.query.CONSIGNMENT_NO ||
      body?.consignmentNo ||
      body?.CONSIGNMENT_NO ||
      ""
  ).trim();

/* ============================== HEADER ============================= */

export const getAllConsignments = async (req: Request, res: Response): Promise<void> => {
  try {
    const items = await getAllConsignmentsService({
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
      fromDate: req.query.from as string | undefined,
      toDate: req.query.to as string | undefined,
      empId: fleetScopeEmpId(req),
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetAllConsignments error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentOptions = async (req: Request, res: Response): Promise<void> => {
  try {
    const items = await getConsignmentOptionsService(
      req.query.tripNo ? String(req.query.tripNo).trim() : undefined
    );
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetConsignmentOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentFormOptions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const data = await getConsignmentFormOptionsService();
    res.json({ success: true, data });
  } catch (error: any) {
    console.error("GetConsignmentFormOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentFreight = async (req: Request, res: Response): Promise<void> => {
  const bpId = num(req.query.bpId);
  const templateId = num(req.query.tripTemplateId);
  const truckId = num(req.query.truckId);

  if (bpId === null || templateId === null || truckId === null) {
    res.status(400).json({ success: false, message: "Customer, template and truck are required" });
    return;
  }

  try {
    const item = await getConsignmentFreightService(bpId, templateId, truckId);
    res.json({ success: true, data: item });
  } catch (error: any) {
    console.error("GetConsignmentFreight error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentHdr = async (req: Request, res: Response): Promise<void> => {
  const consignmentNo = consignmentNoOf(req, req.query);
  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  try {
    const item = await getConsignmentHdrService(consignmentNo, fleetScopeEmpId(req));
    if (!item) {
      res.status(404).json({ success: false, message: "Consignment not found" });
      return;
    }
    res.json({ success: true, data: item });
  } catch (error: any) {
    console.error("GetConsignmentHdr error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentDtls = async (req: Request, res: Response): Promise<void> => {
  const consignmentNo = consignmentNoOf(req, req.query);
  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  try {
    const items = await getConsignmentDtlsService(consignmentNo, fleetScopeEmpId(req));
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetConsignmentDtls error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getConsignmentStops = async (req: Request, res: Response): Promise<void> => {
  const consignmentNo = consignmentNoOf(req, req.query);
  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  try {
    const items = await getConsignmentStopsService(consignmentNo, fleetScopeEmpId(req));
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetConsignmentStops error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const saveConsignment = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentHdrData = req.body;
  const identity = identityFrom(req);

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveConsignmentService({
      ...data,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({
      success: true,
      message: result.message,
      consignmentNo: result.CONSIGNMENT_NO,
      data: result.CONSIGNMENT_NO,
    });
  } catch (error: any) {
    console.error("SaveConsignment error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateConsignment = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentHdrData = req.body;
  const consignmentNo = consignmentNoOf(req, data);
  const identity = identityFrom(req);

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await updateConsignmentService({
      ...data,
      CONSIGNMENT_NO: consignmentNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateConsignment error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteConsignment = async (req: Request, res: Response): Promise<void> => {
  const consignmentNo = consignmentNoOf(req);
  const { USER, MAC_ADDRESS } = identityFrom(req);

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  try {
    const result = await deleteConsignmentService(
      consignmentNo,
      USER || "Admin",
      MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteConsignment error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const cancelConsignment = async (req: Request, res: Response): Promise<void> => {
  const consignmentNo = consignmentNoOf(req, req.body);
  const { USER, MAC_ADDRESS } = identityFrom(req);

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  try {
    const result = await cancelConsignmentService(
      consignmentNo,
      req.body?.REMARKS ? String(req.body.REMARKS) : null,
      USER || "Admin",
      MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("CancelConsignment error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const saveDeliveryProof = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentHdrData = req.body;
  const consignmentNo = consignmentNoOf(req, data);
  const identity = identityFrom(req);

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  if (isBlank(data.RECEIVER_NAME)) {
    res.status(400).json({ success: false, message: "Receiver name is required" });
    return;
  }

  try {
    const result = await saveConsignmentDeliveryProofService({
      ...data,
      CONSIGNMENT_NO: consignmentNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("SaveDeliveryProof error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

/* ============================ PRODUCT LINES ======================== */

export const saveConsignmentDtl = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentDtlData = req.body;
  const identity = identityFrom(req);
  const consignmentNo = String(data.CONSIGNMENT_NO || "").trim();

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  const invalid = validateDtl(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveConsignmentDtlService({
      ...data,
      CONSIGNMENT_NO: consignmentNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({
      success: true,
      message: result.message,
      id: result.CONSIGNMENT_DTL_ID,
      data: result.CONSIGNMENT_DTL_ID,
    });
  } catch (error: any) {
    console.error("SaveConsignmentDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateConsignmentDtl = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentDtlData = req.body;
  const id = Number(req.params.id);
  const identity = identityFrom(req);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid product line id is required" });
    return;
  }

  const invalid = validateDtl(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await updateConsignmentDtlService({
      ...data,
      CONSIGNMENT_DTL_ID: id,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateConsignmentDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteConsignmentDtl = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid product line id is required" });
    return;
  }

  try {
    const result = await deleteConsignmentDtlService(id);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteConsignmentDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

/* ================================ STOPS ============================ */

export const saveConsignmentStop = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentStopData = req.body;
  const identity = identityFrom(req);
  const consignmentNo = String(data.CONSIGNMENT_NO || "").trim();

  if (!consignmentNo) {
    res.status(400).json({ success: false, message: "Consignment No is required" });
    return;
  }

  const invalid = validateStop(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveConsignmentStopService({
      ...data,
      CONSIGNMENT_NO: consignmentNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message, id: result.STOP_ID, data: result.STOP_ID });
  } catch (error: any) {
    console.error("SaveConsignmentStop error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateConsignmentStop = async (req: Request, res: Response): Promise<void> => {
  const data: ConsignmentStopData = req.body;
  const id = Number(req.params.id);
  const identity = identityFrom(req);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid stop id is required" });
    return;
  }

  /* A delivery, once confirmed, is final: the recorded time and place are
     evidence and must not be edited afterwards.  Delivery confirmation also
     always uses the server's current time, never a value supplied by the
     caller, so the stamp cannot be back-dated or post-dated. */
  let stopState: Awaited<ReturnType<typeof getStopStateService>> = null;
  try {
    stopState = await getStopStateService(id);
  } catch (error: any) {
    res.status(statusFor(error)).json({
      success: false,
      message: error?.message || "Failed to verify the stop",
    });
    return;
  }

  if (!stopState) {
    res.status(404).json({ success: false, message: "Stop not found" });
    return;
  }

  const alreadyDelivered =
    String(stopState.STOP_STATUS || "").toUpperCase() === "DL" || Boolean(stopState.ACTUAL_TIME);

  if (alreadyDelivered) {
    res.status(409).json({
      success: false,
      message: "Delivery has already been recorded for this stop and cannot be changed.",
    });
    return;
  }

  /* Assigned staff record the delivery only, and only once the job has been
     dispatched.  The parent job is resolved from the stop row itself so the
     guard cannot be bypassed with a forged consignment number in the body. */
  const isManager = isFleetManager(req);
  let payload: ConsignmentStopData = { ...data, STOP_ID: id };

  if (!isManager) {
    try {
      const consignmentNo = stopState.CONSIGNMENT_NO;
      const hdr: any = consignmentNo ? await getConsignmentHdrService(consignmentNo) : null;

      if (!hdr) {
        res.status(404).json({ success: false, message: "Consignment not found" });
        return;
      }

      if (!isFleetAssignee(req, [hdr.ASSIGNED_EMP_ID, hdr.DRIVER_EMP_ID])) {
        res.status(403).json({
          success: false,
          message: "This consignment is not assigned to you.",
        });
        return;
      }

      const status = String(hdr.STATUS_ENTRY || "").toUpperCase();
      if (!["DP", "DL"].includes(status)) {
        res.status(403).json({
          success: false,
          message: "Delivery can be recorded only after the consignment is dispatched.",
        });
        return;
      }
    } catch (error: any) {
      res.status(statusFor(error)).json({
        success: false,
        message: error?.message || "Failed to verify the consignment",
      });
      return;
    }

    /* Assigned staff only confirm deliveries - they can never rewrite the
       planned stop or leave it in a non-delivered status.  The server clock
       (GETDATE) stamps the delivery date/time inside the stored procedure. */
    payload = {
      ...payload,
      STOP_STATUS: "DL",
      ACTUAL_TIME: null,
      POD_DATE: null,
    };

    const fuel = num(payload.DELIVERY_FUEL_LEVEL);
    const odometer = num(payload.DELIVERY_ODOMETER);
    if (fuel === null || odometer === null) {
      res.status(400).json({
        success: false,
        message: "Fuel level and speedometer reading are required to record a delivery",
      });
      return;
    }
    if (fuel < 0 || fuel > 100) {
      res.status(400).json({ success: false, message: "Fuel level must be between 0 and 100" });
      return;
    }
    if (odometer < 0) {
      res.status(400).json({ success: false, message: "Speedometer reading cannot be negative" });
      return;
    }
  } else {
    const invalid = validateStop(payload);
    if (invalid) {
      res.status(400).json({ success: false, message: invalid });
      return;
    }
  }

  try {
    const isDelivery = String(payload.STOP_STATUS || "").toUpperCase() === "DL";

    const result = await updateConsignmentStopService({
      ...payload,
      ...(isDelivery ? { POD_BY: identity.USER || payload.POD_BY || "Admin" } : {}),
      USER: identity.USER || payload.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateConsignmentStop error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteConsignmentStop = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid stop id is required" });
    return;
  }

  try {
    const result = await deleteConsignmentStopService(id);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteConsignmentStop error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};
