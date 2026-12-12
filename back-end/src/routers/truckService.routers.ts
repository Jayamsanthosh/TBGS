import { Router } from "express";
import {
  getAllTruckServiceJobCards,
  getTruckServiceJobCardHdr,
  getTruckServiceJobCardDtls,
  getTruckServiceTruckOptions,
  getTruckServiceProductOptions,
  getTruckServiceEmployeeOptions,
  getTruckServiceTypes,
  getTruckServiceInstalledProducts,
  saveTruckServiceJobCard,
  updateTruckServiceJobCard,
  deleteTruckServiceJobCard,
  saveTruckServiceJobCardDtl,
  updateTruckServiceJobCardDtl,
  deleteTruckServiceJobCardDtl,
  submitTruckServiceJobCard,
  approveTruckServiceJobCard,
  rejectTruckServiceJobCard,
  completeTruckServiceJobCard,
} from "../controllers/truckService.controller";

const router = Router();

/* Lookups and header/detail reads must be declared before /:jcNo. */
router.get("/hdr", getTruckServiceJobCardHdr);
router.get("/dtls", getTruckServiceJobCardDtls);
router.get("/truck-options", getTruckServiceTruckOptions);
router.get("/product-options", getTruckServiceProductOptions);
router.get("/employee-options", getTruckServiceEmployeeOptions);
router.get("/service-types", getTruckServiceTypes);
router.get("/installed-products", getTruckServiceInstalledProducts);

router.post("/dtl", saveTruckServiceJobCardDtl);
router.put("/dtl/:id", updateTruckServiceJobCardDtl);
router.delete("/dtl/:id", deleteTruckServiceJobCardDtl);

router.put("/:jcNo/submit", submitTruckServiceJobCard);
router.put("/:jcNo/approve", approveTruckServiceJobCard);
router.put("/:jcNo/reject", rejectTruckServiceJobCard);
router.put("/:jcNo/complete", completeTruckServiceJobCard);

router.get("/", getAllTruckServiceJobCards);
router.post("/", saveTruckServiceJobCard);
router.put("/:jcNo", updateTruckServiceJobCard);
router.delete("/:jcNo", deleteTruckServiceJobCard);

export default router;
