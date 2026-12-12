"use client";

import { useAppSelector } from "@/lib/store";
import { ConversationFrame } from "@/components/ConversationDialog";
import DocumentConversationPanel from "@/components/DocumentConversationPanel";
import {
  selectDocumentConversation,
  type DocumentConversationModule,
} from "@/lib/documentConversationSlice";
import { cn } from "@/lib/utils";

/**
 * Inline conversation view.
 *
 * Renders the exact same frame as the row dialog (`ConversationDialog`), so the
 * form's Conversation tab and the dialog opened from the grid cannot look
 * different. Only the modal chrome is missing here; the header, count,
 * last-activity line and scroll body are shared.
 */
export default function DocumentConversationView({
  module,
  refNo,
  statusEntry,
  documentLabel,
  className,
}: {
  module: DocumentConversationModule;
  refNo: string;
  statusEntry?: string;
  /** Display name, e.g. "Purchase Order". */
  documentLabel: string;
  className?: string;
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
    <ConversationFrame
      entityLabel={documentLabel}
      refNo={refNo}
      count={items.length}
      lastActivity={lastActivity}
      className={cn("rounded-lg border bg-card", className)}
    >
      <DocumentConversationPanel
        key={`${module}:${refNo}`}
        module={module}
        refNo={refNo}
        statusEntry={statusEntry}
        documentLabel={documentLabel}
      />
    </ConversationFrame>
  );
}
