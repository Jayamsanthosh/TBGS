"use client";

import { useAppSelector } from "@/lib/store";
import { ConversationFrame } from "@/components/ConversationDialog";
import QuotationConversationPanel from "./conversation-panel";
import { cn } from "@/lib/utils";

/**
 * Inline Purchase Quotation conversation.
 *
 * Renders the exact same frame as the dialog opened from a grid row, so the
 * form's Conversation tab and the row dialog cannot look different. The panel
 * is configured identically to `conversation-dialog.tsx`.
 */
export default function QuotationConversationView({
  refNo,
  statusEntry,
  className,
}: {
  refNo: string;
  statusEntry?: string;
  className?: string;
}) {
  const items = useAppSelector((s) => s.purchaseQuotationConversation.items);
  const lastActivity = [...items].sort(
    (a, b) => Number(b.SNO ?? b.id ?? 0) - Number(a.SNO ?? a.id ?? 0)
  )[0]?.CREATED_DATE;

  return (
    <ConversationFrame
      entityLabel="Purchase Quotation"
      refNo={refNo}
      count={items.length}
      lastActivity={lastActivity}
      className={cn("rounded-lg border bg-card", className)}
    >
      <QuotationConversationPanel
        key={refNo}
        refNo={refNo}
        statusEntry={statusEntry}
        className="min-h-0 px-6"
      />
    </ConversationFrame>
  );
}
