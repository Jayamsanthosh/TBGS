import { Router } from "express";
import {
  getAllFuelEntries,
  getFuelTruckOptions,
  getFuelStationOptions,
  getFuelEntryById,
  saveFuelEntry,
  updateFuelEntry,
  deleteFuelEntry,
} from "../controllers/fuelEntry.controller";

const router = Router();

router.get("/truck-options", getFuelTruckOptions);
router.get("/station-options", getFuelStationOptions);
router.get("/", getAllFuelEntries);
router.get("/:id", getFuelEntryById);

router.post("/", saveFuelEntry);
router.put("/:id", updateFuelEntry);
router.delete("/:id", deleteFuelEntry);

export default router;
