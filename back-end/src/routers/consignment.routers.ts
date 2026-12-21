import { Router } from "express";
import {
  getAllConsignments,
  getConsignmentOptions,
  getConsignmentFormOptions,
  getConsignmentFreight,
  getConsignmentHdr,
  getConsignmentDtls,
  getConsignmentStops,
  saveConsignment,
  updateConsignment,
  deleteConsignment,
  saveConsignmentDtl,
  updateConsignmentDtl,
  deleteConsignmentDtl,
  saveConsignmentStop,
  updateConsignmentStop,
  deleteConsignmentStop,
  cancelConsignment,
  saveDeliveryProof,
} from "../controllers/consignment.controller";
import { requireFleetManage } from "../middlewares/fleetManage.middleware";

const router = Router();

router.get("/options", getConsignmentOptions);
router.get("/form-options", getConsignmentFormOptions);
router.get("/freight", getConsignmentFreight);
router.get("/hdr", getConsignmentHdr);
router.get("/dtls", getConsignmentDtls);
router.get("/stops", getConsignmentStops);
router.get("/", getAllConsignments);

/* Assigned staff confirm each stop's delivery through PUT /stop/:id (see
   updateConsignmentStop, which enforces the assignee / dispatch guard and
   always stamps the database clock).  This legacy header-level proof update
   is transport-office only so it cannot bypass the per-stop controls. */
router.post("/dtl", requireFleetManage, saveConsignmentDtl);
router.put("/dtl/:id", requireFleetManage, updateConsignmentDtl);
router.delete("/dtl/:id", requireFleetManage, deleteConsignmentDtl);

router.post("/stop", requireFleetManage, saveConsignmentStop);
router.put("/stop/:id", updateConsignmentStop);
router.delete("/stop/:id", requireFleetManage, deleteConsignmentStop);

router.post("/", requireFleetManage, saveConsignment);
router.put("/:consignmentNo/cancel", requireFleetManage, cancelConsignment);
router.put("/:consignmentNo/delivery", requireFleetManage, saveDeliveryProof);
router.put("/:consignmentNo", requireFleetManage, updateConsignment);
router.delete("/:consignmentNo", requireFleetManage, deleteConsignment);

export default router;
