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
  updateTruckServiceJobCardDtlSerial,
  submitTruckServiceJobCard,
  approveTruckServiceJobCard,
  rejectTruckServiceJobCard,
  completeTruckServiceJobCard,
  getTruckServiceJobCardPhotos,
  getTruckServiceJobCardPhoto,
  saveTruckServiceJobCardPhoto,
  deleteTruckServiceJobCardPhoto,
} from "../controllers/truckService.controller";
import {
  requireFleetManage,
  requireJobCardCompleter,
  requireJobCardEditor,
} from "../middlewares/fleetManage.middleware";

const router = Router();

/* Lookups and header/detail reads must be declared before /:jcNo. */
router.get("/hdr", getTruckServiceJobCardHdr);
router.get("/dtls", getTruckServiceJobCardDtls);
router.get("/truck-options", getTruckServiceTruckOptions);
router.get("/product-options", getTruckServiceProductOptions);
router.get("/employee-options", getTruckServiceEmployeeOptions);
router.get("/service-types", getTruckServiceTypes);
router.get("/installed-products", getTruckServiceInstalledProducts);
router.get("/photos", getTruckServiceJobCardPhotos);
router.get("/photos/:sno", getTruckServiceJobCardPhoto);
router.post("/photos", requireJobCardEditor, saveTruckServiceJobCardPhoto);
router.delete("/photos/:sno", requireJobCardEditor, deleteTruckServiceJobCardPhoto);

router.post("/dtl", requireJobCardEditor, saveTruckServiceJobCardDtl);
/* Serial numbers are captured at Complete Service by the workshop or the
   transport office. */
router.put("/dtl/:id/serials", requireJobCardCompleter, updateTruckServiceJobCardDtlSerial);
router.put("/dtl/:id", requireJobCardEditor, updateTruckServiceJobCardDtl);
router.delete("/dtl/:id", requireJobCardEditor, deleteTruckServiceJobCardDtl);

/* Workshop mechanic and transport office may raise / edit / submit a job card. */
router.put("/:jcNo/submit", requireJobCardEditor, submitTruckServiceJobCard);
/* Approval and rejection remain Admin / Manager / super Admin only. Completion
   is recorded by the workshop mechanic or the transport office. */
router.put("/:jcNo/approve", requireFleetManage, approveTruckServiceJobCard);
router.put("/:jcNo/reject", requireFleetManage, rejectTruckServiceJobCard);
router.put("/:jcNo/complete", requireJobCardCompleter, completeTruckServiceJobCard);

router.get("/", getAllTruckServiceJobCards);
router.post("/", requireJobCardEditor, saveTruckServiceJobCard);
router.put("/:jcNo", requireJobCardEditor, updateTruckServiceJobCard);
router.delete("/:jcNo", requireFleetManage, deleteTruckServiceJobCard);

export default router;
