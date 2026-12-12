"use client";

import { useCallback } from "react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import {
  fetchDocumentConversations,
  fetchDocumentConversationStatuses,
  addDocumentConversation,
  updateDocumentConversation,
  deleteDocumentConversation,
  clearDocumentConversationError,
  selectDocumentConversation,
  selectDocumentConversationStatuses,
  type DocumentConversationModule,
} from "@/lib/documentConversationSlice";
import ConversationPanel from "@/components/ConversationPanel";

/**
 * Conversation adapter for the document entry screens.
 *
 * The visual design and behaviour live in `components/ConversationPanel.tsx`
 * (the Purchase Invoice design), so Purchase Request / Order / GRN / Opening
 * Stock render exactly the same timeline, composer, lock rules and delete
 * confirmation as the invoice and quotation screens.
 *
 * The only page-specific inputs are the module key (which the server turns into
 * the owning LINK_PAGES_ID) and the document reference.
 */
export default function DocumentConversationPanel({
  module,
  refNo,
  statusEntry,
  documentLabel,
  className,
  emptyHint,
}: {
  module: DocumentConversationModule;
  refNo: string;
  statusEntry?: string;
  /** Display name, e.g. "Purchase Order". */
  documentLabel: string;
  className?: string;
  emptyHint?: string;
}) {
  const dispatch = useAppDispatch();
  const thread = useAppSelector((s) =>
    selectDocumentConversation(s, module, refNo)
  );
  const statuses = useAppSelector((s) =>
    selectDocumentConversationStatuses(s, module)
  );

  const lower = documentLabel.toLowerCase();

  const onLoad = useCallback(() => {
    if (!refNo) return;
    dispatch(fetchDocumentConversations({ module, refNo }));
  }, [dispatch, module, refNo]);

  const onLoadStatuses = useCallback(() => {
    dispatch(fetchDocumentConversationStatuses({ module }));
  }, [dispatch, module]);

  const onAdd = useCallback(
    async (payload: Record<string, any>) =>
      dispatch(addDocumentConversation({ module, refNo, payload })).unwrap(),
    [dispatch, module, refNo]
  );

  const onUpdate = useCallback(
    async (payload: Record<string, any>, item: Record<string, any>) =>
      dispatch(
        updateDocumentConversation({
          module,
          refNo,
          id: Number(item.CONVERSATION_ID ?? item.id),
          payload,
        })
      ).unwrap(),
    [dispatch, module, refNo]
  );

  const onDelete = useCallback(
    async (item: Record<string, any>) =>
      dispatch(
        deleteDocumentConversation({
          module,
          refNo,
          id: Number(item.CONVERSATION_ID ?? item.id),
        })
      ).unwrap(),
    [dispatch, module, refNo]
  );

  const onClearError = useCallback(() => {
    dispatch(clearDocumentConversationError({ module, refNo }));
  }, [dispatch, module, refNo]);

  /* The server resolves LINK_PAGES_ID from the module key, so only the document
     reference is added to the shared form payload. */
  const buildPayload = useCallback(
    (base: Record<string, any>) => ({
      PAGE_REF_NO: refNo,
      ...base,
    }),
    [refNo]
  );

  return (
    <ConversationPanel
      refNo={refNo}
      statusEntry={statusEntry}
      className={className}
      emptyHint={
        emptyHint || `No conversation yet for this ${lower}. Start the thread below.`
      }
      entityLabel={lower}
      items={thread.items}
      statuses={statuses}
      loading={thread.loading}
      saving={thread.saving}
      error={thread.error}
      onLoad={onLoad}
      onLoadStatuses={onLoadStatuses}
      onAdd={onAdd}
      onUpdate={onUpdate}
      onDelete={onDelete}
      onClearError={onClearError}
      buildPayload={buildPayload}
      maxRemark={500}
      missingRefTitle={`Save the ${lower} first`}
      missingRefHint={`A conversation belongs to a saved ${lower}. Save it and its reference number will appear here.`}
    />
  );
}
