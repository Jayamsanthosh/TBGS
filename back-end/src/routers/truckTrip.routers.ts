import { Router } from "express";
import {
  getAllTruckTrips,
  getTruckTripTruckOptions,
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

const router = Router();

router.get("/hdr", getTruckTripHdr);
router.get("/dtls", getTruckTripDtls);
router.get("/truck-options", getTruckTripTruckOptions);
router.get("/", getAllTruckTrips);

router.post("/dtl", saveTruckTripDtl);
router.put("/dtl/:id", updateTruckTripDtl);
router.delete("/dtl/:id", deleteTruckTripDtl);

router.post("/", saveTruckTrip);
router.put("/:tripNo/submit", submitTruckTrip);
router.put("/:tripNo", updateTruckTrip);
router.delete("/:tripNo", deleteTruckTrip);

export default router;
