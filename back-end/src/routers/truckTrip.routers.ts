import { Router } from "express";
import {
  getAllTruckTrips,
  getTruckTripTruckOptions,
  getTruckTripConsignmentOptions,
  getTruckTripHdr,
  getTruckTripDtls,
  saveTruckTrip,
  updateTruckTrip,
  deleteTruckTrip,
  saveTruckTripDtl,
  updateTruckTripDtl,
  deleteTruckTripDtl,
  submitTruckTrip,
} from "../controllers/truckTrip.controller";
import { requireFleetManage } from "../middlewares/fleetManage.middleware";

const router = Router();

router.get("/hdr", getTruckTripHdr);
router.get("/dtls", getTruckTripDtls);
router.get("/truck-options", getTruckTripTruckOptions);
router.get("/consignment-options", getTruckTripConsignmentOptions);
router.get("/", getAllTruckTrips);

router.post("/dtl", requireFleetManage, saveTruckTripDtl);
router.put("/dtl/:id", requireFleetManage, updateTruckTripDtl);
router.delete("/dtl/:id", requireFleetManage, deleteTruckTripDtl);

router.post("/", requireFleetManage, saveTruckTrip);
router.put("/:tripNo/submit", requireFleetManage, submitTruckTrip);
router.put("/:tripNo", requireFleetManage, updateTruckTrip);
router.delete("/:tripNo", requireFleetManage, deleteTruckTrip);

export default router;
