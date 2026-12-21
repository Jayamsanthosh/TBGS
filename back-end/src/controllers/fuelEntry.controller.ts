import { Request, Response } from "express";
import { identityFrom } from "../utils/identity";
import { fleetScopeEmpId } from "../middlewares/fleetManage.middleware";
import {
  getAllFuelEntriesService,
  getFuelEntryByIdService,
  getFuelStationOptionsService,
  saveFuelEntryService,
  updateFuelEntryService,
  deleteFuelEntryService,
  type FuelEntryData,
} from "../services/fuelEntry.services";
import { getTruckTripTruckOptionsService } from "../services/truckTrip.services";

const MAX_FUEL_LTR = 10000;

const num = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const statusFor = (error: any): number => {
  const message = String(error?.message || "");
  if (/cannot be (edited|deleted)|already inactive/i.test(message)) return 400;
  return Number(error?.httpStatus) || 500;
};

const validate = (data: FuelEntryData): string | null => {
  if (!data.FUEL_DATETIME || isNaN(new Date(data.FUEL_DATETIME).getTime())) {
    return "Fuel Date & Time is required";
  }

  const truckId = num(data.TRUCK_ID);
  if (truckId === null || !Number.isInteger(truckId) || truckId <= 0) {
    return "Truck is required";
  }

  const fuelTypeId = num(data.FUEL_TYPE_ID);
  if (fuelTypeId === null || !Number.isInteger(fuelTypeId) || fuelTypeId <= 0) {
    return "Fuel type is required";
  }

  const fuelStationId = num(data.FUEL_STATION_ID);
  if (fuelStationId === null || !Number.isInteger(fuelStationId) || fuelStationId <= 0) {
    return "Fuel station is required";
  }

  const countryId = num(data.COUNTRY_ID);
  if (countryId === null || !Number.isInteger(countryId) || countryId <= 0) {
    return "Country is required";
  }

  const regionId = num(data.REGION_ID);
  if (regionId === null || !Number.isInteger(regionId) || regionId <= 0) {
    return "Region is required";
  }

  const districtId = num(data.DISTRICT_ID);
  if (districtId === null || !Number.isInteger(districtId) || districtId <= 0) {
    return "District is required";
  }

  const litres = num(data.FUEL_LTR);
  if (litres === null || litres <= 0) {
    return "Fuel quantity must be greater than 0";
  }
  if (litres > MAX_FUEL_LTR) {
    return `Fuel quantity cannot exceed ${MAX_FUEL_LTR} Ltr`;
  }

  const odometer = num(data.ODOMETER);
  if (odometer === null) {
    return "Odometer reading is required";
  }
  if (odometer < 0) {
    return "Odometer reading cannot be negative";
  }

  return null;
};

export const getFuelStationOptions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const items = await getFuelStationOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetFuelStationOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getFuelTruckOptions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const items = await getTruckTripTruckOptionsService();
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetFuelTruckOptions error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getAllFuelEntries = async (req: Request, res: Response): Promise<void> => {
  try {
    const items = await getAllFuelEntriesService({
      status: req.query.status as string | undefined,
      empId: fleetScopeEmpId(req),
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error: any) {
    console.error("GetAllFuelEntries error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const getFuelEntryById = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid fuel entry id is required" });
    return;
  }

  try {
    const item = await getFuelEntryByIdService(id, fleetScopeEmpId(req));
    if (!item) {
      res.status(404).json({ success: false, message: "Fuel entry not found" });
      return;
    }
    res.json({ success: true, data: item });
  } catch (error: any) {
    console.error("GetFuelEntryById error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const saveFuelEntry = async (req: Request, res: Response): Promise<void> => {
  const data: FuelEntryData = req.body;
  const identity = identityFrom(req);

  const invalid = validate(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await saveFuelEntryService({
      ...data,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });

    res.json({
      success: true,
      message: result.message,
      id: result.FUEL_ENTRY_ID,
      data: result.FUEL_ENTRY_ID,
    });
  } catch (error: any) {
    console.error("SaveFuelEntry error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const updateFuelEntry = async (req: Request, res: Response): Promise<void> => {
  const data: FuelEntryData = req.body;
  const id = Number(req.params.id);
  const identity = identityFrom(req);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid fuel entry id is required" });
    return;
  }

  const invalid = validate(data);
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }

  try {
    const result = await updateFuelEntryService({
      ...data,
      FUEL_ENTRY_ID: id,
      USER: identity.USER || data.USER || "Admin",
      MAC_ADDRESS: identity.MAC_ADDRESS || "WEB",
    });

    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("UpdateFuelEntry error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};

export const deleteFuelEntry = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);
  const { USER, MAC_ADDRESS } = identityFrom(req);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "A valid fuel entry id is required" });
    return;
  }

  try {
    const result = await deleteFuelEntryService(id, USER || "Admin", MAC_ADDRESS || "WEB");
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("DeleteFuelEntry error:", error);
    res.status(statusFor(error)).json({ success: false, message: error?.message || "Internal server error" });
  }
};
