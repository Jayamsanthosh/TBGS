import { Request, Response } from "express";

import { identityFrom } from "../utils/identity";
import {
  assertDocumentConversationModule,
  getDocumentConversationsService,
  getDocumentConversationService,
  getDocumentConversationStatusesService,
  saveDocumentConversationService,
  updateDocumentConversationService,
  deleteDocumentConversationService,
  DocumentConversationData,
} from "../services/documentConversation.services";

/* "No Rights To Delete" is a permission problem, not a bad request. */
const FORBIDDEN = /no rights|denied|unauthori[sz]ed/i;

/* A constraint violation is the caller's fault, not a server fault. */
const CONSTRAINT = /foreign key|constraint/i;

const fail = (res: Response, error: any, fallback: string): void => {
  const message = error?.message || fallback;
  let status = error?.httpStatus || 500;
  if (status === 500 && CONSTRAINT.test(message)) status = 400;
  if (FORBIDDEN.test(message)) status = 403;
  res.status(status).json({ success: false, message });
};

/* The module key is the only page identifier that reaches the service; the
   service resolves LINK_PAGES_ID from VMaster.TBL_LINKS_AND_PAGES itself. */
const moduleOf = (req: Request) =>
  assertDocumentConversationModule(req.params.module);

export const getDocumentConversations = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const module = moduleOf(req);
    const { refNo } = req.params;
    const { statusEntry } = req.query;
    const rows = await getDocumentConversationsService(
      module,
      refNo,
      typeof statusEntry === "string" ? statusEntry : undefined
    );
    res.json({ success: true, count: rows.length, data: rows });
  } catch (error: any) {
    console.error("GetDocumentConversations error:", error);
    fail(res, error, "Failed to fetch the conversation");
  }
};

export const getDocumentConversation = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const module = moduleOf(req);
    const row = await getDocumentConversationService(module, req.params.id);
    res.json({ success: true, data: row });
  } catch (error: any) {
    console.error("GetDocumentConversation error:", error);
    fail(res, error, "Failed to fetch the conversation");
  }
};

export const getDocumentConversationStatuses = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const module = moduleOf(req);
    const data = await getDocumentConversationStatusesService(module);
    res.json({ success: true, count: data.length, data });
  } catch (error: any) {
    console.error("GetDocumentConversationStatuses error:", error);
    fail(res, error, "Failed to fetch response statuses");
  }
};

export const saveDocumentConversation = async (
  req: Request,
  res: Response
): Promise<void> => {
  const body = (req.body ?? {}) as DocumentConversationData;
  /* Identity comes from the session, never from the request body. */
  const { USER, MAC_ADDRESS } = identityFrom(req);
  try {
    const module = moduleOf(req);
    const result = await saveDocumentConversationService(module, {
      ...body,
      USER,
      MAC_ADDRESS,
    });
    res.status(201).json({
      success: true,
      CONVERSATION_ID: result.CONVERSATION_ID,
      message: result.message || "Conversation saved successfully",
    });
  } catch (error: any) {
    console.error("SaveDocumentConversation error:", error);
    fail(res, error, "Failed to save the conversation");
  }
};

export const updateDocumentConversation = async (
  req: Request,
  res: Response
): Promise<void> => {
  const body = (req.body ?? {}) as DocumentConversationData;
  const { USER, MAC_ADDRESS } = identityFrom(req);
  try {
    const module = moduleOf(req);
    const result = await updateDocumentConversationService(module, req.params.id, {
      ...body,
      USER,
      MAC_ADDRESS,
    });
    res.json({
      success: true,
      CONVERSATION_ID: result.CONVERSATION_ID,
      message: result.message || "Conversation updated successfully",
    });
  } catch (error: any) {
    console.error("UpdateDocumentConversation error:", error);
    fail(res, error, "Failed to update the conversation");
  }
};

export const deleteDocumentConversation = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const module = moduleOf(req);
    const result = await deleteDocumentConversationService(
      module,
      req.params.id,
      identityFrom(req)
    );
    res.json({
      success: true,
      CONVERSATION_ID: result.CONVERSATION_ID,
      message: result.message || "Conversation deleted successfully",
    });
  } catch (error: any) {
    console.error("DeleteDocumentConversation error:", error);
    fail(res, error, "Failed to delete the conversation");
  }
};
