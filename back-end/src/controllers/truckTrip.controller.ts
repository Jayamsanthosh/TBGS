import { Request, Response } from "express";
import { identityFrom } from "../utils/identity";
import {
  getAllTruckTripsService,
  getTruckTripTruckOptionsService,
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

export const getTruckTripHdr = async (req: Request, res: Response): Promise<void> => {
  const tripNo = String(req.query.tripNo || "").trim();
  if (!tripNo) {
    res.status(400).json({ success: false, message: "Trip No is required" });
    return;
  }

  try {
    const item = await getTruckTripHdrService(tripNo);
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
