"use client";

import { useAppSelector } from "@/lib/store";
import { ConversationFrame } from "@/components/ConversationDialog";
import InvoiceConversationPanel from "./conversation-panel";
import { cn } from "@/lib/utils";

/**
 * Inline Purchase Invoice conversation.
 *
 * Renders the exact same frame as the dialog opened from a grid row, so the
 * form's Conversation tab and the row dialog cannot look different. The panel
 * is configured identically to `conversation-dialog.tsx`.
 */
export default function InvoiceConversationView({
  refNo,
  statusEntry,
  linkPagesId,
  className,
}: {
  refNo: string;
  statusEntry?: string;
  linkPagesId?: number;
  className?: string;
}) {
  const items = useAppSelector((s) => s.purchaseInvoiceConversation.items);
  const lastActivity = [...items].sort(
    (a, b) =>
      Number(b.CONVERSATION_ID ?? b.id ?? 0) -
      Number(a.CONVERSATION_ID ?? a.id ?? 0)
  )[0]?.CREATED_DATE;

  return (
    <ConversationFrame
      entityLabel="Purchase Invoice"
      refNo={refNo}
      count={items.length}
      lastActivity={lastActivity}
      className={cn("rounded-lg border bg-card", className)}
    >
      <InvoiceConversationPanel
        key={refNo}
        refNo={refNo}
        linkPagesId={linkPagesId}
        statusEntry={statusEntry}
        className="min-h-0 px-6"
      />
    </ConversationFrame>
  );
}
