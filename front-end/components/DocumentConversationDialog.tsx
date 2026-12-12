"use client";

import { useAppSelector } from "@/lib/store";
import ConversationDialogShell from "@/components/ConversationDialog";
import DocumentConversationPanel from "@/components/DocumentConversationPanel";
import {
  selectDocumentConversation,
  type DocumentConversationModule,
} from "@/lib/documentConversationSlice";

/**
 * Shared conversation dialog for the document entry screens.
 *
 * Same dialog shell as Purchase Invoice / Quotation - the shared components
 * guarantee every conversation looks and behaves identically.
 */
export default function DocumentConversationDialog({
  open,
  onOpenChange,
  module,
  refNo,
  statusEntry,
  documentLabel,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  module: DocumentConversationModule;
  refNo: string;
  statusEntry?: string;
  /** Display name, e.g. "Purchase Order". */
  documentLabel: string;
}) {
  const items = useAppSelector((s) =>
    selectDocumentConversation(s, module, refNo).items
  );
  const lastActivity = [...items].sort(
    (a, b) =>
      Number(b.CONVERSATION_ID ?? b.id ?? 0) -
      Number(a.CONVERSATION_ID ?? a.id ?? 0)
  )[0]?.CREATED_DATE;

  return (
    <ConversationDialogShell
      open={open}
      onOpenChange={onOpenChange}
      entityLabel={documentLabel}
      refNo={refNo}
      count={items.length}
      lastActivity={lastActivity}
    >
      <DocumentConversationPanel
        key={`${module}:${refNo}`}
        module={module}
        refNo={refNo}
        statusEntry={statusEntry}
        documentLabel={documentLabel}
      />
    </ConversationDialogShell>
  );
}
