import { Request, Response } from "express";
import { identityFrom } from "../utils/identity";
import { fleetScopeEmpId } from "../middlewares/fleetManage.middleware";
import {
  getAllTruckTripsService,
  getTruckTripTruckOptionsService,
  getTruckTripConsignmentOptionsService,
  getTruckTripHdrService,
  getTruckTripDtlsService,
  saveTruckTripService,
  updateTruckTripService,
  deleteTruckTripService,
  saveTruckTripDtlService,
  updateTruckTripDtlService,
  deleteTruckTripDtlService,
  submitTruckTripService,
  type TruckTripHdrData,
  type TruckTripDtlData,
} from "../services/truckTrip.services";

const MAX_FUEL = 100;

const num = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/* A trip has a saved outward movement only when all three outward readings
   are persisted. Inward cannot be recorded until then. */
const hasCompleteOutward = (hdr: any): boolean =>
  Boolean(hdr?.OUT_TIME) &&
  num(hdr?.OUT_ODOMETER) !== null &&
  num(hdr?.OUT_FUEL_LEVEL) !== null;

const hasInwardPayload = (data: TruckTripHdrData): boolean =>
  Boolean(data.IN_TIME) ||
  num(data.IN_ODOMETER) !== null ||
  num(data.IN_FUEL_LEVEL) !== null;

const OUTWARD_FIRST_MESSAGE =
  "Record and save the outward movement first. Inward can be entered only after the outward exists for this truck and consignment.";

/* Submitted records are locked in the stored procedures. The proc returns a
   plain error row, so raise the HTTP status to 403 when the message is a lock. */
const statusFor = (error: any): number => {
  const message = String(error?.message || "");
  if (/cannot be (edited|deleted)|already submitted/i.test(message)) return 403;
  return Number(error?.httpStatus) || 500;
};

const validateHdr = (data: TruckTripHdrData): string | null => {
  if (!data.TRUCK_ID) return "Truck is required";
  if (!String(data.DRIVER_NAME || "").trim()) return "Driver Name is required";
  if (!String(data.DRIVER_PHONE || "").trim()) return "Driver Mobile No is required";
  if (!data.FROM_LOCATION_ID) return "From Location is required";
  if (!data.TO_LOCATION_ID) return "To Location is required";

  if (!data.OUT_TIME) return "Out Date & Time is required";

  const outOdo = num(data.OUT_ODOMETER);
  if (outOdo === null) return "Out Speedometer reading is required";

  const outFuel = num(data.OUT_FUEL_LEVEL);
  if (outFuel === null) return "Out Fuel Level is required";
  if (outFuel < 0 || outFuel > MAX_FUEL) {
    return "Out Fuel Level must be between 0 and 100";
  }

  const inFuel = num(data.IN_FUEL_LEVEL);
  if (inFuel !== null && (inFuel < 0 || inFuel > MAX_FUEL)) {
    return "In Fuel Level must be between 0 and 100";
  }

  const inOdo = num(data.IN_ODOMETER);
  if (inOdo !== null && inOdo < outOdo) {
    return "In Speedometer reading cannot be less than Out Speedometer reading";
  }

  if (data.OUT_TIME && data.IN_TIME) {
    const outTime = new Date(data.OUT_TIME).getTime();
    const inTime = new Date(data.IN_TIME).getTime();
    if (Number.isFinite(outTime) && Number.isFinite(inTime) && inTime < outTime) {
      return "In Time cannot be earlier than Out Time";
    }
  }

  return null;
};

const validateDtl = (data: TruckTripDtlData): string | null => {
  if (!data.TRIP_NO) return "Trip No is required";
  const movement = String(data.MOVEMENT_TYPE || "").toUpperCase();
  if (movement !== "OUT" && movement !== "IN") {
    return "Movement Type must be OUT or IN";
  }
  if (!data.PRODUCT_ID) return "Product is required";
  if (!data.UOM_ID) return "UOM is required";
  const qty = num(data.QUANTITY);
  if (qty === null || qty <= 0) return "Quantity must be greater than 0";
  return null;
};

export const getAllTruckTrips = async (req: Request, res: Response): Promise<void> => {
  try {
    const items = await getAllTruckTripsService({
      status: req.query.status as string | undefined,
      truckId: req.query.truckId as string | undefined,
      fromDate: req.query.from as string | undefined,
      toDate: req.query.to as string | undefined,
      empId: fleetScopeEmpId(req),
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetAllTruckTrips error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getTruckTripTruckOptions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const items = await getTruckTripTruckOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetTruckTripTruckOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getTruckTripConsignmentOptions = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const items = await getTruckTripConsignmentOptionsService(
      req.query.tripNo ? String(req.query.tripNo).trim() : undefined,
      fleetScopeEmpId(req)
    );
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetTruckTripConsignmentOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getTruckTripHdr = async (req: Request, res: Response): Promise<void> => {
  const tripNo = String(req.query.tripNo || "").trim();
  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  try {
    const item = await getTruckTripHdrService(tripNo, fleetScopeEmpId(req));
    if (!item) {
      res.status(404).json({ success: false, message: "Truck trip not found" });
      return;
    }
    res.json({ success: true, data: item });
  } catch (error: any) {
    console.error("GetTruckTripHdr error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getTruckTripDtls = async (req: Request, res: Response): Promise<void> => {
  const tripNo = String(req.query.tripNo || "").trim();
  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  try {
    /* The header lookup is scoped, so a non-manager can only read the lines of
       a trip that is assigned to them; guessing another trip number returns 404. */
    const hdr = await getTruckTripHdrService(tripNo, fleetScopeEmpId(req));
    if (!hdr) {
      res.status(404).json({ success: false, message: "Truck trip not found" });
      return;
    }
    const items = await getTruckTripDtlsService(tripNo);
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetTruckTripDtls error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const saveTruckTrip = async (req: Request, res: Response): Promise<void> => {
  const data: TruckTripHdrData = req.body;
  const identity = identityFrom(req);

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  /* Outward-first: a brand-new trip cannot record inward in the same request. */
  if (hasInwardPayload(data)) {
    res.status(400).json({ success: false, message: OUTWARD_FIRST_MESSAGE });
    return;
  }

  try {
    const result = await saveTruckTripService({
      ...data,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
      STATUS_ENTRY: "CF",
      STATUS_ID: 2,
    });
    res.json({ success: true, message: result.message, tripNo: result.TRIP_NO, data: result.TRIP_NO });
  } catch (error: any) {
    console.error("SaveTruckTrip error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateTruckTrip = async (req: Request, res: Response): Promise<void> => {
  const data: TruckTripHdrData = req.body;
  const tripNo = String(req.params.tripNo || data.TRIP_NO || "").trim();
  const identity = identityFrom(req);

  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  const invalid = validateHdr(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const existing = await getTruckTripHdrService(tripNo);

    /* The outward movement belongs to a specific truck and consignment, so
       neither can be swapped once the outward has been saved. */
    if (existing && hasCompleteOutward(existing)) {
      const truckChanged = String(existing.TRUCK_ID ?? "") !== String(data.TRUCK_ID ?? "");
      const consignmentChanged =
        String(existing.CONSIGNMENT_NO || "") !== String(data.CONSIGNMENT_NO || "");
      if (truckChanged || consignmentChanged) {
        res.status(400).json({
          success: false,
          message: "Truck and consignment cannot be changed after the outward movement is saved.",
        });
        return;
      }
    }

    /* Outward-first: inward may only be added once this trip's truck and
       consignment already have a saved outward movement. */
    if (hasInwardPayload(data)) {
      if (!existing) {
        res.status(404).json({ success: false, message: "Truck trip not found" });
        return;
      }
      if (!hasCompleteOutward(existing)) {
        res.status(400).json({ success: false, message: OUTWARD_FIRST_MESSAGE });
        return;
      }
    }

    const result = await updateTruckTripService({
      ...data,
      TRIP_NO: tripNo,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateTruckTrip error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteTruckTrip = async (req: Request, res: Response): Promise<void> => {
  const tripNo = String(req.params.tripNo || "").trim();
  const { USER, MAC_ADDRESS } = identityFrom(req);

  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  try {
    const result = await deleteTruckTripService(
      tripNo,
      USER || "Admin",
      MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteTruckTrip error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const saveTruckTripDtl = async (req: Request, res: Response): Promise<void> => {
  const data: TruckTripDtlData = req.body;
  const identity = identityFrom(req);

  const invalid = validateDtl(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    /* Inward product lines require a saved outward for the trip. */
    if (String(data.MOVEMENT_TYPE || "").toUpperCase() === "IN") {
      const hdr = await getTruckTripHdrService(String(data.TRIP_NO), fleetScopeEmpId(req));
      if (!hdr) {
        res.status(404).json({ success: false, message: "Truck trip not found" });
        return;
      }
      if (!hasCompleteOutward(hdr)) {
        res.status(400).json({ success: false, message: OUTWARD_FIRST_MESSAGE });
        return;
      }
    }

    const result = await saveTruckTripDtlService({
      ...data,
      MOVEMENT_TYPE: String(data.MOVEMENT_TYPE).toUpperCase(),
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message, id: result.TRIP_DTL_ID, data: result.TRIP_DTL_ID });
  } catch (error: any) {
    console.error("SaveTruckTripDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateTruckTripDtl = async (req: Request, res: Response): Promise<void> => {
  const data: TruckTripDtlData = req.body;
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
    /* Inward product lines can be changed only once the outward exists. */
    if (String(data.MOVEMENT_TYPE || "").toUpperCase() === "IN" && data.TRIP_NO) {
      const hdr = await getTruckTripHdrService(String(data.TRIP_NO), fleetScopeEmpId(req));
      if (!hdr) {
        res.status(404).json({ success: false, message: "Truck trip not found" });
        return;
      }
      if (!hasCompleteOutward(hdr)) {
        res.status(400).json({ success: false, message: OUTWARD_FIRST_MESSAGE });
        return;
      }
    }

    const result = await updateTruckTripDtlService({
      ...data,
      TRIP_DTL_ID: id,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateTruckTripDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteTruckTripDtl = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid product line id is required" });
    return;
  }

  try {
    const result = await deleteTruckTripDtlService(id);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteTruckTripDtl error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const submitTruckTrip = async (req: Request, res: Response): Promise<void> => {
  const tripNo = String(req.params.tripNo || "").trim();
  const { USER, MAC_ADDRESS } = identityFrom(req);

  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  try {
    const result = await submitTruckTripService(
      tripNo,
      USER || "Admin",
      MAC_ADDRESS || "WEB"
    );
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("SubmitTruckTrip error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};
