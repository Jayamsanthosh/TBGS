"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReviewColumn } from "./types";

const show = (v: any) => {
  if (v === null || v === undefined || v === "") return "-";
  return String(v);
};

/* The final step: header and detail lines side by side on one page, so the
   whole record can be checked before saving. showLines=false drops the line
   table for pages where the editable lines are already on screen just above. */
export default function StepReview({
  headerTitle = "Header Summary",
  headerFields,
  dtlTitle = "Detail Lines",
  columns,
  rows,
  onEditLine,
  totals,
  emptyMessage,
  onAddLine,
  addLabel = "Add Line",
  showLines = true,
  searchable = false,
  searchPlaceholder = "Search lines...",
  resetKey,
}: {
  headerTitle?: string;
  headerFields: { label: string; value: any }[];
  dtlTitle?: string;
  columns: ReviewColumn[];
  rows: any[];
  onEditLine?: (row: any) => void;
  totals?: { label: string; value: any }[];
  emptyMessage: string;
  onAddLine?: () => void;
  addLabel?: string;
  showLines?: boolean;
  /* Shows a search box beside the detail title. It filters the line table on
     every rendered column, so a product, category or reference number can be
     found without scanning the whole list. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /* Changing this (e.g. the open document's reference) clears the search, so a
     filter from the previous record never hides the lines of the next one. */
  resetKey?: string | number;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    setQuery("");
  }, [resetKey]);

  const term = query.trim().toLowerCase();
  /* Filtering on the rendered cell text keeps the search in step with whatever
     each page chooses to show (names, numbers, dates) with no per-column setup. */
  const filteredRows = useMemo(() => {
    if (!term) return rows;
    return rows.filter((row) =>
      columns.some((column) => String(column.render(row) ?? "").toLowerCase().includes(term))
    );
  }, [rows, columns, term]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border">
        <p className="border-b bg-muted/30 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {headerTitle}
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 p-3 sm:grid-cols-3">
          {headerFields.map((f) => (
            <div key={f.label} className="flex flex-col min-w-0">
              <span className="text-[10px] uppercase text-muted-foreground font-medium">{f.label}</span>
              <span className="truncate text-xs font-medium text-foreground">{show(f.value)}</span>
            </div>
          ))}
        </div>
      </div>

      {showLines ? (
        <div className="rounded-lg border border-border overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {dtlTitle} ({term ? `${filteredRows.length} of ${rows.length}` : rows.length})
            </p>
            {searchable && rows.length > 0 ? (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={`Search ${dtlTitle}`}
                  className="h-7 w-48 pl-7 text-xs"
                />
              </div>
            ) : null}
          </div>
          {onAddLine ? (
            <Button variant="outline" size="sm" onClick={onAddLine} className="h-7 text-xs">
              <Plus className="w-3.5 h-3.5 mr-1" /> {addLabel}
            </Button>
          ) : null}
        </div>

        {rows.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">{emptyMessage}</p>
        ) : filteredRows.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">
            No lines match "{query.trim()}".
          </p>
        ) : (
          <div className="max-h-[40vh] overflow-auto">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-muted/50 text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  {columns.map((c) => (
                    <th
                      key={c.label}
                      className={`p-2 font-semibold ${c.numeric ? "text-right" : ""}`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, i) => (
                  <tr key={row.key ?? i} className="border-t hover:bg-muted/30 transition-colors">
                    {columns.map((c, ci) => {
                      const value = c.render(row);
                      const editableLink = ci === 0 && onEditLine;
                      const clickable = !editableLink && c.onClick;
                      return (
                        <td
                          key={c.label}
                          className={`p-2 ${
                            c.numeric ? "tabular-nums text-right" : ""
                          } ${c.emphasis ? "font-semibold" : ""}`}
                        >
                          {editableLink ? (
                            <button
                              type="button"
                              onClick={() => onEditLine(row)}
                              className="text-primary underline underline-offset-2 hover:text-primary/80"
                              title="Edit this line"
                            >
                              {show(value)}
                            </button>
                          ) : clickable ? (
                            <button
                              type="button"
                              onClick={() => c.onClick!(row)}
                              className="text-primary underline underline-offset-2 hover:text-primary/80"
                            >
                              {show(value)}
                            </button>
                          ) : (
                            show(value)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      ) : null}

      {totals && totals.length > 0 ? (
        <div className="rounded-lg border border-border">
          <p className="border-b bg-muted/30 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Totals
          </p>
          <div className="grid grid-cols-3 gap-3 p-3 sm:grid-cols-6">
            {totals.map((t) => (
              <div key={t.label} className="flex flex-col">
                <span className="text-[10px] uppercase text-muted-foreground font-medium">{t.label}</span>
                <span className="text-xs font-semibold tabular-nums">{show(t.value)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
