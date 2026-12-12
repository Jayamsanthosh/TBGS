import express from "express";
import {
  getDocumentConversations,
  getDocumentConversation,
  getDocumentConversationStatuses,
  saveDocumentConversation,
  updateDocumentConversation,
  deleteDocumentConversation,
} from "../controllers/documentConversation.controller";

const DocumentConversationRouter = express.Router();

/* Literal segments must precede any wildcard. The module key is validated in
   the controller; the link id is resolved on the server. */
DocumentConversationRouter.get("/:module/statuses", getDocumentConversationStatuses);
DocumentConversationRouter.get("/:module/ref/:refNo", getDocumentConversations);
DocumentConversationRouter.get("/:module/row/:id", getDocumentConversation);
DocumentConversationRouter.post("/:module", saveDocumentConversation);
DocumentConversationRouter.put("/:module/row/:id", updateDocumentConversation);
DocumentConversationRouter.delete("/:module/row/:id", deleteDocumentConversation);

export default DocumentConversationRouter;
