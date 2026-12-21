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
import { requireFleetManage } from "../middlewares/fleetManage.middleware";

const router = Router();

router.get("/truck-options", getFuelTruckOptions);
router.get("/station-options", getFuelStationOptions);
router.get("/", getAllFuelEntries);
router.get("/:id", getFuelEntryById);

router.post("/", requireFleetManage, saveFuelEntry);
router.put("/:id", requireFleetManage, updateFuelEntry);
router.delete("/:id", requireFleetManage, deleteFuelEntry);

export default router;
