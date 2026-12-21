"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Send,
  Loader2,
  MessageSquare,
  ArrowLeft,
  Eye,
  Truck,
  Fuel,
  Gauge,
  Lock,
  Printer,
  Package,
  MapPin,
  ArrowRight,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { useFleetManage } from "@/hooks/useFleetManage";
import {
  fetchTruckTrips,
  fetchTruckTripHdr,
  fetchTruckTripDtls,
  addTruckTrip,
  updateTruckTrip,
  deleteTruckTrip,
  addTruckTripDtl,
  updateTruckTripDtl,
  deleteTruckTripDtl,
  submitTruckTrip,
  clearTruckTripError,
  type TruckTripGridData,
  type TruckTripDtl,
} from "@/lib/truckTripSlice";
import { API_URL, asset } from "@/lib/config";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
import { useApiQuery } from "@/lib/reduxQuery";
import { DatePicker } from "@/components/ui/date-picker";
import { useToast, DEFAULT_TOAST_DURATION } from "@/hooks/use-toast";
import DocumentConversationDialog from "@/components/DocumentConversationDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Select } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";

interface LineRow {
  key: string;
  TRIP_DTL_ID?: number;
  LINE_NO?: number;
  PRODUCT_ID: number | "";
  PRODUCT_NAME?: string;
  UOM_ID: number | "";
  UOM_NAME?: string;
  QUANTITY: string;
  REMARKS: string;
}

const PAGE_SIZES = [10, 25, 50, "ALL"] as const;

let lineKeySeq = 0;
const nextLineKey = () => `trip-line-${++lineKeySeq}`;

const pad = (n: number) => String(n).padStart(2, "0");

/* The API serialises SQL DATETIME columns as ISO strings ending in "Z" even
   though the database stores the wall-clock value as entered. Parsing those
   as instants would shift the time by the browser's UTC offset, so read the
   components literally for values that already look like a date/time string.
   Real Date objects are still read with the local getters. */
const parseDateParts = (val: any) => {
  if (val === null || val === undefined || val === "") return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return {
      y: val.getFullYear(),
      m: val.getMonth() + 1,
      d: val.getDate(),
      h: val.getHours(),
      mi: val.getMinutes(),
    };
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (m) {
    return {
      y: Number(m[1]),
      m: Number(m[2]),
      d: Number(m[3]),
      h: m[4] !== undefined ? Number(m[4]) : 0,
      mi: m[5] !== undefined ? Number(m[5]) : 0,
    };
  }
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return {
    y: d.getFullYear(),
    m: d.getMonth() + 1,
    d: d.getDate(),
    h: d.getHours(),
    mi: d.getMinutes(),
  };
};

const toDateInput = (val: any): string => {
  const p = parseDateParts(val);
  if (!p) return "";
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
};

const toDateTimeInput = (val: any): string => {
  const p = parseDateParts(val);
  if (!p) return "";
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
};

const todayInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const nowDateTimeInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const fmtDT = (val: any): string => {
  const p = parseDateParts(val);
  if (!p) return "—";
  return new Date(p.y, p.m - 1, p.d, p.h, p.mi).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const fmtDate = (val: any): string => {
  const p = parseDateParts(val);
  if (!p) return "—";
  return new Date(p.y, p.m - 1, p.d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const fmtNum = (val: any, digits = 2): string => {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-GB", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

const numOrNull = (val: any): number | null => {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const isLocked = (entry: any) => String(entry || "").toUpperCase() === "CL";

/* A trip has a saved outward movement only when all three outward readings
   are present. Inward entry is blocked until then. */
const hasOutwardData = (hdr: any) => {
  if (!hdr?.OUT_TIME) return false;
  if (numOrNull(hdr?.OUT_ODOMETER) === null) return false;
  if (numOrNull(hdr?.OUT_FUEL_LEVEL) === null) return false;
  return true;
};

const hasInwardData = (hdr: any) =>
  Boolean(hdr?.IN_TIME) ||
  numOrNull(hdr?.IN_ODOMETER) !== null ||
  numOrNull(hdr?.IN_FUEL_LEVEL) !== null;

const fetchList = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to load lookup data");
  }
  const json = await response.json();
  return json.data || [];
};

const emptyForm = (): Record<string, any> => ({
  tripNo: "",
  TRIP_DATE: todayInput(),
  TRUCK_ID: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  TRIP_TEMPLATE_ID: "",
  FROM_LOCATION_ID: "",
  TO_LOCATION_ID: "",
  DESTINATION: "",
  PURPOSE: "",
  CONSIGNMENT_NO: "",
  OUT_TIME: nowDateTimeInput(),
  OUT_ODOMETER: "",
  OUT_FUEL_LEVEL: "",
  /* Inward time is intentionally blank. Defaulting it to "now" made an
     outward-only draft record a return time that never happened. */
  IN_TIME: "",
  IN_ODOMETER: "",
  IN_FUEL_LEVEL: "",
  TOTAL_KM: "",
  REMARKS: "",
  STATUS_ENTRY: "CF",
  STATUS_NAME: "Draft",
});

const fromHdr = (hdr: any): Record<string, any> => ({
  tripNo: hdr?.TRIP_NO || hdr?.tripNo || "",
  TRIP_DATE: toDateInput(hdr?.TRIP_DATE),
  TRUCK_ID: hdr?.TRUCK_ID ? String(hdr.TRUCK_ID) : "",
  TRUCK_NO: hdr?.TRUCK_NO || "",
  DRIVER_EMP_ID: hdr?.DRIVER_EMP_ID ? String(hdr.DRIVER_EMP_ID) : "",
  DRIVER_NAME: hdr?.DRIVER_NAME || hdr?.DRIVER_FULL_NAME || "",
  DRIVER_PHONE: hdr?.DRIVER_PHONE || "",
  TRIP_TEMPLATE_ID: hdr?.TRIP_TEMPLATE_ID ? String(hdr.TRIP_TEMPLATE_ID) : "",
  TRIP_TEMPLATE_NAME: hdr?.TRIP_TEMPLATE_NAME || "",
  FROM_LOCATION_ID: hdr?.FROM_LOCATION_ID ? String(hdr.FROM_LOCATION_ID) : "",
  FROM_LOCATION_NAME: hdr?.FROM_LOCATION_NAME || "",
  TO_LOCATION_ID: hdr?.TO_LOCATION_ID ? String(hdr.TO_LOCATION_ID) : "",
  TO_LOCATION_NAME: hdr?.TO_LOCATION_NAME || "",
  DESTINATION: hdr?.DESTINATION || "",
  PURPOSE: hdr?.PURPOSE || "",
  CONSIGNMENT_NO: hdr?.CONSIGNMENT_NO || "",
  CUSTOMER_NAME: hdr?.CUSTOMER_NAME || "",
  CONSIGNEE_NAME: hdr?.CONSIGNEE_NAME || "",
  CONSIGNEE_PHONE: hdr?.CONSIGNEE_PHONE || "",
  CONSIGNEE_ADDRESS: hdr?.CONSIGNEE_ADDRESS || "",
  EXPECTED_DELIVERY: toDateTimeInput(hdr?.EXPECTED_DELIVERY),
  CONSIGNMENT_STATUS: hdr?.CONSIGNMENT_STATUS || "",
  OUT_TIME: toDateTimeInput(hdr?.OUT_TIME),
  OUT_ODOMETER: hdr?.OUT_ODOMETER ?? "",
  OUT_FUEL_LEVEL: hdr?.OUT_FUEL_LEVEL ?? "",
  IN_TIME: toDateTimeInput(hdr?.IN_TIME),
  IN_ODOMETER: hdr?.IN_ODOMETER ?? "",
  IN_FUEL_LEVEL: hdr?.IN_FUEL_LEVEL ?? "",
  TOTAL_KM: hdr?.TOTAL_KM ?? "",
  REMARKS: hdr?.REMARKS || "",
  STATUS_ENTRY: hdr?.STATUS_ENTRY || "CF",
  STATUS_NAME: hdr?.STATUS_NAME || (isLocked(hdr?.STATUS_ENTRY) ? "Closed" : "Draft"),
});

const toLines = (rows: TruckTripDtl[], movement: "OUT" | "IN"): LineRow[] =>
  (rows || [])
    .filter((r) => String(r.MOVEMENT_TYPE || "").toUpperCase() === movement)
    .map((r) => ({
      key: `saved-${r.TRIP_DTL_ID}`,
      TRIP_DTL_ID: r.TRIP_DTL_ID,
      LINE_NO: r.LINE_NO,
      PRODUCT_ID: r.PRODUCT_ID ?? "",
      PRODUCT_NAME: r.PRODUCT_NAME,
      UOM_ID: r.UOM_ID ?? "",
      UOM_NAME: r.UOM_NAME,
      QUANTITY: r.QUANTITY === null || r.QUANTITY === undefined ? "" : String(r.QUANTITY),
      REMARKS: r.REMARKS || "",
    }));

function StatusBadge({
  entry,
  outward = false,
  inward = false,
}: {
  entry?: string;
  outward?: boolean;
  inward?: boolean;
}) {
  const done = isLocked(entry);
  const label = done ? "Completed" : outward && !inward ? "Out" : "Draft";
  return (
    <Badge
      variant="outline"
      className={`${
        done
          ? "bg-green-500/10 text-green-600 border-green-200"
          : "bg-amber-500/10 text-amber-600 border-amber-200"
      } px-2 py-0.5 text-[10px] uppercase font-bold`}
    >
      {label}
    </Badge>
  );
}

const consignmentStatusMeta = (status?: string | null) => {
  const entry = String(status || "DR").toUpperCase();
  if (entry === "DP") {
    return { label: "Dispatched", className: "bg-sky-500/10 text-sky-600 border-sky-200" };
  }
  if (entry === "DL") {
    return { label: "Delivered", className: "bg-green-500/10 text-green-600 border-green-200" };
  }
  if (entry === "CN") {
    return { label: "Cancelled", className: "bg-red-500/10 text-red-600 border-red-200" };
  }
  return { label: "Pending Dispatch", className: "bg-amber-500/10 text-amber-600 border-amber-200" };
};

function ConsignmentStatusBadge({ status }: { status?: string | null }) {
  const meta = consignmentStatusMeta(status);
  return (
    <Badge
      variant="outline"
      className={`${meta.className} px-2 py-0.5 text-[10px] uppercase font-bold`}
    >
      {meta.label}
    </Badge>
  );
}

function ConsignmentStopsTable({ stops }: { stops: any[] }) {
  if (!stops.length) return null;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 bg-slate-100">
            {[
              "#",
              "Customer",
              "Stop Location",
              "Address",
              "Contact",
              "Planned Time",
              "Delivered On",
              "Delivered At",
              "Products",
              "Qty",
              "Freight",
              "Status",
            ].map((h) => (
              <th
                key={h}
                className={`p-2 text-[10px] font-semibold uppercase text-slate-600 ${
                  h === "Products" || h === "Qty" || h === "Freight" ? "text-right" : "text-left"
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stops.map((stop, index) => (
            <tr key={stop.STOP_ID ?? stop.STOP_SEQ ?? index} className="border-b border-slate-200 last:border-b-0">
              <td className="p-2 text-xs text-slate-500">{index + 1}</td>
              <td className="p-2 text-xs font-medium text-slate-900">{stop.CUSTOMER_NAME || "—"}</td>
              <td className="p-2 text-xs text-slate-700">{stop.LOCATION_NAME || "—"}</td>
              <td className="p-2 text-xs text-slate-700">{stop.STOP_ADDRESS || "—"}</td>
              <td className="p-2 text-xs text-slate-700">
                {[stop.CONTACT_NAME, stop.CONTACT_PHONE].filter(Boolean).join(" · ") || "—"}
              </td>
              <td className="p-2 text-xs text-slate-700">
                {stop.PLANNED_TIME ? fmtDT(stop.PLANNED_TIME) : "—"}
              </td>
              <td className="p-2 text-xs text-slate-700">
                {stop.ACTUAL_TIME ? fmtDT(stop.ACTUAL_TIME) : "—"}
              </td>
              <td className="p-2 text-xs text-slate-700">
                {stop.DELIVERY_PLACE || "—"}
              </td>
              <td className="p-2 text-right text-xs text-slate-700">{stop.PRODUCT_COUNT ?? "—"}</td>
              <td className="p-2 text-right text-xs text-slate-700">
                {stop.TOTAL_QUANTITY !== null && stop.TOTAL_QUANTITY !== undefined
                  ? fmtNum(stop.TOTAL_QUANTITY, 3)
                  : "—"}
              </td>
              <td className="p-2 text-right text-xs text-slate-700">
                {stop.FREIGHT_AMOUNT !== null && stop.FREIGHT_AMOUNT !== undefined
                  ? `${stop.CURRENCY_NAME || ""} ${fmtNum(stop.FREIGHT_AMOUNT, 2)}`.trim()
                  : "—"}
              </td>
              <td className="p-2 text-xs text-slate-700">
                {stop.STOP_STATUS === "RE"
                  ? "Reached"
                  : stop.STOP_STATUS === "DL"
                    ? "Delivered"
                    : "Pending"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductLineGrid({
  title,
  movement,
  lines,
  setLines,
  products,
  uoms,
  disabled,
  required = true,
  onRemoveSaved,
  compareLines,
}: {
  title: string;
  movement: "OUT" | "IN";
  lines: LineRow[];
  setLines: (lines: LineRow[]) => void;
  products: any[];
  uoms: any[];
  disabled: boolean;
  required?: boolean;
  onRemoveSaved: (id: number) => void;
  /* Outward lines, so the inward grid can show the returned-vs-loaded
     variance for the same product. */
  compareLines?: LineRow[];
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState({
    PRODUCT_ID: "",
    UOM_ID: "",
    QUANTITY: "",
    REMARKS: "",
  });
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const productOf = useCallback(
    (id: any) => products.find((p) => String(p.PRODUCT_ID) === String(id)),
    [products]
  );
  const uomOf = useCallback(
    (id: any) => uoms.find((u) => String(u.UOM_ID) === String(id)),
    [uoms]
  );

  const resetDraft = () => {
    setDraft({ PRODUCT_ID: "", UOM_ID: "", QUANTITY: "", REMARKS: "" });
    setEditingKey(null);
  };

  const setDraftKey = (key: string, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const onProductChange = (value: string) => {
    const product = productOf(value);
    setDraft((d) => ({
      ...d,
      PRODUCT_ID: value,
      UOM_ID: product?.UOM_ID ? String(product.UOM_ID) : d.UOM_ID,
    }));
  };

  const startEdit = (line: LineRow) => {
    setEditingKey(line.key);
    setDraft({
      PRODUCT_ID: line.PRODUCT_ID ? String(line.PRODUCT_ID) : "",
      UOM_ID: line.UOM_ID ? String(line.UOM_ID) : "",
      QUANTITY: line.QUANTITY || "",
      REMARKS: line.REMARKS || "",
    });
  };

  const saveLine = () => {
    if (!draft.PRODUCT_ID || !draft.UOM_ID) {
      toast({
        title: "Product and UOM are required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    const qty = Number(draft.QUANTITY);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast({
        title: "Quantity must be greater than 0",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    const editing = lines.find((l) => l.key === editingKey);
    const base: LineRow = {
      key: editing?.key || nextLineKey(),
      TRIP_DTL_ID: editing?.TRIP_DTL_ID,
      LINE_NO: editing?.LINE_NO,
      PRODUCT_ID: Number(draft.PRODUCT_ID),
      PRODUCT_NAME: productOf(draft.PRODUCT_ID)?.PRODUCT_NAME,
      UOM_ID: Number(draft.UOM_ID),
      UOM_NAME: uomOf(draft.UOM_ID)?.UOM_NAME,
      QUANTITY: String(qty),
      REMARKS: draft.REMARKS.trim(),
    };

    if (editing) {
      setLines(lines.map((l) => (l.key === editing.key ? base : l)));
    } else {
      setLines([...lines, base]);
    }
    resetDraft();
  };

  const removeLine = (line: LineRow) => {
    if (line.TRIP_DTL_ID) onRemoveSaved(line.TRIP_DTL_ID);
    setLines(lines.filter((l) => l.key !== line.key));
    if (editingKey === line.key) resetDraft();
  };

  /* Returned quantity against what the truck left with, matched per product
     (and UOM). A negative variance is a shortage, positive is an excess. */
  const showVariance = movement === "IN" && !!compareLines;
  const outByProduct = useMemo(() => {
    const map = new Map<string, number>();
    (compareLines || []).forEach((line) => {
      const key = `${line.PRODUCT_ID}|${line.UOM_ID}`;
      const qty = Number(line.QUANTITY);
      map.set(key, (map.get(key) || 0) + (Number.isFinite(qty) ? qty : 0));
    });
    return map;
  }, [compareLines]);

  const varianceOf = (line: LineRow): number | null => {
    if (!showVariance) return null;
    const key = `${line.PRODUCT_ID}|${line.UOM_ID}`;
    if (!outByProduct.has(key)) return null;
    const qty = Number(line.QUANTITY);
    if (!Number.isFinite(qty)) return null;
    return qty - (outByProduct.get(key) || 0);
  };

  const inTotal = lines.reduce((sum, l) => sum + (Number(l.QUANTITY) || 0), 0);
  const outTotal = (compareLines || []).reduce(
    (sum, l) => sum + (Number(l.QUANTITY) || 0),
    0
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        <Badge variant="outline" className="text-[10px] uppercase">
          {movement}
        </Badge>
      </div>

      {showVariance && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-muted/20 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>
            Loaded Out: <span className="text-foreground">{outTotal}</span>
          </span>
          <span>
            Returned In: <span className="text-foreground">{inTotal}</span>
          </span>
          <span>
            Variance:{" "}
            <span
              className={
                inTotal - outTotal === 0
                  ? "text-green-600"
                  : inTotal - outTotal < 0
                    ? "text-destructive"
                    : "text-amber-600"
              }
            >
              {inTotal - outTotal > 0 ? "+" : ""}
              {Number((inTotal - outTotal).toFixed(3))}
            </span>
          </span>
        </div>
      )}

      {!disabled && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-lg border bg-muted/20 p-3">
          <div className="sm:col-span-4">
            <Label className="text-[11px]">
              Product{required && <span className="text-destructive"> *</span>}
            </Label>
            <Select value={draft.PRODUCT_ID} onValueChange={onProductChange}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select product" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.PRODUCT_ID} value={String(p.PRODUCT_ID)}>
                    {p.PRODUCT_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[11px]">
              UOM{required && <span className="text-destructive"> *</span>}
            </Label>
            <Select
              value={draft.UOM_ID}
              onValueChange={(v) => setDraftKey("UOM_ID", v)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="UOM" />
              </SelectTrigger>
              <SelectContent>
                {uoms.map((u) => (
                  <SelectItem key={u.UOM_ID} value={String(u.UOM_ID)}>
                    {u.UOM_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[11px]">
              Quantity{required && <span className="text-destructive"> *</span>}
            </Label>
            <Input
              type="number"
              min="0"
              step="0.001"
              value={draft.QUANTITY}
              onChange={(e) => setDraftKey("QUANTITY", e.target.value)}
              className="h-9 text-xs"
              placeholder="0"
            />
          </div>
          <div className="sm:col-span-3">
            <Label className="text-[11px]">Remarks</Label>
            <Input
              value={draft.REMARKS}
              onChange={(e) => setDraftKey("REMARKS", e.target.value)}
              className="h-9 text-xs"
              placeholder="Optional"
            />
          </div>
          <div className="sm:col-span-1 flex items-end gap-1">
            <Button type="button" size="sm" onClick={saveLine} className="h-9 w-full text-xs">
              {editingKey ? "Update" : "Add"}
            </Button>
          </div>
          {editingKey && (
            <div className="sm:col-span-12 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetDraft}
                className="h-7 text-xs"
              >
                Cancel edit
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="text-left p-2 font-semibold text-muted-foreground uppercase text-[10px]">#</th>
              <th className="text-left p-2 font-semibold text-muted-foreground uppercase text-[10px]">Product</th>
              <th className="text-left p-2 font-semibold text-muted-foreground uppercase text-[10px]">UOM</th>
              <th className="text-right p-2 font-semibold text-muted-foreground uppercase text-[10px]">Qty</th>
              {showVariance && (
                <th className="text-right p-2 font-semibold text-muted-foreground uppercase text-[10px]">
                  Variance
                </th>
              )}
              <th className="text-left p-2 font-semibold text-muted-foreground uppercase text-[10px]">Remarks</th>
              {!disabled && (
                <th className="text-left p-2 font-semibold text-muted-foreground uppercase text-[10px] w-24">Actions</th>
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={line.key} className="border-b last:border-b-0">
                <td className="p-2 text-xs text-muted-foreground">{index + 1}</td>
                <td className="p-2 text-xs font-medium">
                  {productOf(line.PRODUCT_ID)?.PRODUCT_NAME || line.PRODUCT_NAME || "-"}
                </td>
                <td className="p-2 text-xs">
                  {uomOf(line.UOM_ID)?.UOM_NAME || line.UOM_NAME || "-"}
                </td>
                <td className="p-2 text-xs text-right">{line.QUANTITY}</td>
                {showVariance && (
                  <td className="p-2 text-xs text-right">
                    {(() => {
                      const variance = varianceOf(line);
                      if (variance === null) {
                        return <span className="text-muted-foreground">Not loaded out</span>;
                      }
                      const rounded = Number(variance.toFixed(3));
                      return (
                        <span
                          className={
                            rounded === 0
                              ? "font-semibold text-green-600"
                              : rounded < 0
                                ? "font-semibold text-destructive"
                                : "font-semibold text-amber-600"
                          }
                        >
                          {rounded > 0 ? "+" : ""}
                          {rounded}
                          {rounded === 0 ? " ✓" : ""}
                        </span>
                      );
                    })()}
                  </td>
                )}
                <td className="p-2 text-xs">{line.REMARKS || "-"}</td>
                {!disabled && (
                  <td className="p-2">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(line)}
                        className="p-1.5 rounded hover:bg-muted transition-colors"
                        title="Edit line"
                      >
                        <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line)}
                        className="p-1.5 rounded hover:bg-destructive/10 transition-colors"
                        title="Delete line"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td
                  colSpan={(disabled ? 5 : 6) + (showVariance ? 1 : 0)}
                  className="p-6 text-center text-xs text-muted-foreground"
                >
                  No product lines yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ViewField({
  label,
  value,
  className = "",
}: {
  label: string;
  value: any;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">
        {value === null || value === undefined || value === "" ? "—" : value}
      </p>
    </div>
  );
}

function ViewProductTable({
  lines,
  emptyText,
  compareLines,
}: {
  lines: LineRow[];
  emptyText: string;
  compareLines?: LineRow[];
}) {
  const showVariance = !!compareLines;
  const outByProduct = new Map<string, number>();
  (compareLines || []).forEach((line) => {
    const key = `${line.PRODUCT_ID}|${line.UOM_ID}`;
    const qty = Number(line.QUANTITY);
    outByProduct.set(key, (outByProduct.get(key) || 0) + (Number.isFinite(qty) ? qty : 0));
  });

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 bg-slate-100">
            <th className="w-12 p-2 text-left text-[10px] font-semibold uppercase text-slate-600">#</th>
            <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">Product</th>
            <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">UOM</th>
            <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">Qty</th>
            {showVariance && (
              <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">
                Variance
              </th>
            )}
            <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => {
            const key = `${line.PRODUCT_ID}|${line.UOM_ID}`;
            const hasOut = outByProduct.has(key);
            const variance = hasOut
              ? Number((Number(line.QUANTITY) - (outByProduct.get(key) || 0)).toFixed(3))
              : null;
            return (
              <tr key={line.key} className="border-b border-slate-200 last:border-b-0">
                <td className="p-2 text-xs text-slate-500">{index + 1}</td>
                <td className="p-2 text-xs font-medium text-slate-900">
                  {line.PRODUCT_NAME || "—"}
                </td>
                <td className="p-2 text-xs text-slate-700">{line.UOM_NAME || "—"}</td>
                <td className="p-2 text-right text-xs text-slate-900">{line.QUANTITY || "—"}</td>
                {showVariance && (
                  <td className="p-2 text-right text-xs font-semibold">
                    {variance === null ? (
                      <span className="font-normal text-slate-500">Not loaded out</span>
                    ) : (
                      <span
                        className={
                          variance === 0
                            ? "text-green-700"
                            : variance < 0
                              ? "text-red-700"
                              : "text-amber-700"
                        }
                      >
                        {variance > 0 ? "+" : ""}
                        {variance}
                        {variance === 0 ? " ✓" : ""}
                      </span>
                    )}
                  </td>
                )}
                <td className="p-2 text-xs text-slate-700">{line.REMARKS || "—"}</td>
              </tr>
            );
          })}
          {lines.length === 0 && (
            <tr>
              <td
                colSpan={showVariance ? 6 : 5}
                className="p-5 text-center text-xs text-slate-500"
              >
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function TruckTripLogPage() {
  const dispatch = useAppDispatch();
  const { items, loading, error } = useAppSelector((s) => s.truckTrip);
  const { toast } = useToast();
  const linkPagesId = useLinkPagesId(293);
  /* Only the transport office may add or change trips; every other role gets
     the scoped list and a read-only view. */
  const canManage = useFleetManage();

  const [mode, setMode] = useState<"list" | "form">("list");
  const [viewOnly, setViewOnly] = useState(false);
  const [outwardLocked, setOutwardLocked] = useState(false);
  const [entrySection, setEntrySection] = useState<"OUT" | "IN" | "">("");
  const [form, setForm] = useState<Record<string, any>>(emptyForm());
  const [outLines, setOutLines] = useState<LineRow[]>([]);
  const [inLines, setInLines] = useState<LineRow[]>([]);
  const [deletedLineIds, setDeletedLineIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [deleteTripNo, setDeleteTripNo] = useState<string | null>(null);
  const [conversationTrip, setConversationTrip] = useState<any>(null);
  const [consignmentOptions, setConsignmentOptions] = useState<any[]>([]);
  const [consignmentsLoading, setConsignmentsLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);

  const { data: truckRows, refetch: refetchTrucks } = useApiQuery("truck-trip-truck-options", () =>
    /* Backend resolves the current driver from the Driver-Truck Mapping page
       and returns name + phone together, so the form never mixes sources. */
    fetchList(`${API_URL}/truck-trip-log/truck-options`)
  );
  const { data: productRows } = useApiQuery("truck-trip-products", () =>
    fetchList(`${API_URL}/product-master`)
  );
  const { data: uomRows } = useApiQuery("truck-trip-uoms", () =>
    fetchList(`${API_URL}/uom-master`)
  );
  const { data: locationRows } = useApiQuery("truck-trip-locations", () =>
    fetchList(`${API_URL}/location-master`)
  );
  const { data: templateRows } = useApiQuery("truck-trip-templates", () =>
    fetchList(`${API_URL}/trip-template-master`)
  );

  const trucks = useMemo(
    () =>
      (truckRows || [])
        .filter((t: any) => !t.STATUS_MASTER || String(t.STATUS_MASTER).toUpperCase() !== "IN")
        .sort((a: any, b: any) => String(a.TRUCK_NO || "").localeCompare(String(b.TRUCK_NO || ""))),
    [truckRows]
  );
  const products = useMemo(
    () =>
      (productRows || [])
        .filter((p: any) => !p.STATUS_MASTER || String(p.STATUS_MASTER).toUpperCase() !== "IN")
        .sort((a: any, b: any) => String(a.PRODUCT_NAME || "").localeCompare(String(b.PRODUCT_NAME || ""))),
    [productRows]
  );
  const uoms = useMemo(
    () =>
      (uomRows || [])
        .filter((u: any) => !u.STATUS_MASTER || String(u.STATUS_MASTER).toUpperCase() !== "IN")
        .sort((a: any, b: any) => String(a.UOM_NAME || "").localeCompare(String(b.UOM_NAME || ""))),
    [uomRows]
  );
  const locations = useMemo(
    () =>
      (locationRows || [])
        .filter((l: any) => !l.STATUS_MASTER || String(l.STATUS_MASTER).toUpperCase() !== "IN")
        .sort((a: any, b: any) => String(a.LOCATION_NAME || "").localeCompare(String(b.LOCATION_NAME || ""))),
    [locationRows]
  );
  const templates = useMemo(
    () =>
      (templateRows || [])
        .filter((t: any) => !t.STATUS_MASTER || String(t.STATUS_MASTER).toUpperCase() !== "IN")
        .sort((a: any, b: any) =>
          String(a.TRIP_TEMPLATE_NAME || "").localeCompare(String(b.TRIP_TEMPLATE_NAME || ""))
        ),
    [templateRows]
  );

  useEffect(() => {
    dispatch(fetchTruckTrips({ status: statusFilter }));
  }, [dispatch, statusFilter]);

  useEffect(() => {
    if (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error,
        duration: DEFAULT_TOAST_DURATION,
      });
      dispatch(clearTruckTripError());
    }
  }, [error, dispatch, toast]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, pageSize]);

  const filtered = useMemo(() => {
    if (!Array.isArray(items)) return [];
    const term = search.trim().toLowerCase();
    return items.filter((t: any) => {
      if (!term) return true;
      return [
        t.TRIP_NO,
        t.CONSIGNMENT_NO,
        t.CUSTOMER_NAME,
        t.TRUCK_NO,
        t.DRIVER_FULL_NAME,
        t.DRIVER_NAME,
        t.DESTINATION,
        t.PURPOSE,
        t.STATUS_NAME,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [items, search]);

  const effectivePageSize: number | "ALL" =
    pageSize === "ALL" ? "ALL" : pageSize > filtered.length ? "ALL" : pageSize;
  const availablePageSizes = (PAGE_SIZES as readonly (number | "ALL")[]).filter(
    (s) => s === "ALL" || s <= Math.max(filtered.length, 10)
  );
  const totalPages =
    effectivePageSize === "ALL" ? 1 : Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const paginated = useMemo(() => {
    if (effectivePageSize === "ALL") return filtered;
    const start = (currentPage - 1) * effectivePageSize;
    return filtered.slice(start, start + effectivePageSize);
  }, [filtered, currentPage, effectivePageSize]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const locked = isLocked(form.STATUS_ENTRY);
  const readOnly = locked || viewOnly;
  const outwardReadOnly = readOnly || outwardLocked;
  /* Outward-first rule: a trip must have a saved outward movement (its
     truck + consignment already dispatched) before inward can be entered. */
  const outwardSaved = Boolean(form.tripNo) && hasOutwardData(form);
  const inwardReadOnly = readOnly || !outwardSaved;

  const totalKm = useMemo(() => {
    const out = numOrNull(form.OUT_ODOMETER);
    const inn = numOrNull(form.IN_ODOMETER);
    if (out !== null && inn !== null) {
      return inn >= out ? (inn - out).toFixed(2) : "—";
    }
    if (out === null && inn === null) {
      const saved = numOrNull(form.TOTAL_KM);
      return saved !== null ? Number(saved).toFixed(2) : "—";
    }
    return "—";
  }, [form.OUT_ODOMETER, form.IN_ODOMETER, form.TOTAL_KM]);

  /* Inward is considered started when any header field or product line is
     present. Outward-only trips stay as Draft until the return is recorded. */
  const hasInwardEntry =
    Boolean(form.IN_TIME) ||
    numOrNull(form.IN_ODOMETER) !== null ||
    numOrNull(form.IN_FUEL_LEVEL) !== null ||
    inLines.length > 0;

  const setFormKey = (key: string, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));

  const onTruckChange = (value: string) => {
    if (outwardLocked) return;
    const truck = trucks.find((t: any) => String(t.TRUCK_ID) === value);
    /* Driver details come resolved from the backend (Driver-Truck Mapping
       takes priority, Driver Master supplies name + phone). */
    setForm((f) => ({
      ...f,
      TRUCK_ID: value,
      DRIVER_EMP_ID: truck?.DRIVER_EMP_ID ? String(truck.DRIVER_EMP_ID) : "",
      DRIVER_NAME: truck?.DRIVER_NAME || "",
      DRIVER_PHONE: truck?.DRIVER_PHONE || "",
    }));
  };

  /* Draft consignments that can still be dispatched. When a trip is open the
     consignment already linked to it is included so the dropdown resolves. */
  const loadConsignmentOptions = useCallback(
    async (tripNo?: string) => {
      setConsignmentsLoading(true);
      try {
        const url = `${API_URL}/truck-trip-log/consignment-options${
          tripNo ? `?tripNo=${encodeURIComponent(tripNo)}` : ""
        }`;
        const rows = await fetchList(url);
        setConsignmentOptions(rows || []);
      } catch (err: any) {
        setConsignmentOptions([]);
        toast({
          variant: "destructive",
          title: "Error",
          description: err?.message || "Failed to load consignments",
          duration: DEFAULT_TOAST_DURATION,
        });
      } finally {
        setConsignmentsLoading(false);
      }
    },
    [toast]
  );

  const selectedConsignment = useMemo(
    () =>
      consignmentOptions.find(
        (c: any) => String(c.CONSIGNMENT_NO) === String(form.CONSIGNMENT_NO)
      ) || null,
    [consignmentOptions, form.CONSIGNMENT_NO]
  );

  /* Selecting a consignment fills the trip with the job details so the
     outward movement matches what was planned in Consignment Work. */
  const onConsignmentChange = (value: string) => {
    if (!value) {
      setForm((f) => ({ ...f, CONSIGNMENT_NO: "" }));
      return;
    }
    const c = consignmentOptions.find((x: any) => String(x.CONSIGNMENT_NO) === value);
    setForm((f) => ({
      ...f,
      CONSIGNMENT_NO: value,
      CUSTOMER_NAME: c?.CUSTOMER_NAME || "",
      CONSIGNEE_NAME: c?.CONSIGNEE_NAME || "",
      CONSIGNEE_PHONE: c?.CONSIGNEE_PHONE || "",
      CONSIGNEE_ADDRESS: c?.CONSIGNEE_ADDRESS || "",
      EXPECTED_DELIVERY: toDateTimeInput(c?.EXPECTED_DELIVERY),
      CONSIGNMENT_STATUS: c?.STATUS_ENTRY || "DR",
      TRUCK_ID: c?.TRUCK_ID ? String(c.TRUCK_ID) : f.TRUCK_ID,
      TRUCK_NO: c?.TRUCK_NO || f.TRUCK_NO,
      TRAILER_ID: c?.TRAILER_ID ? String(c.TRAILER_ID) : f.TRAILER_ID,
      DRIVER_EMP_ID: c?.DRIVER_EMP_ID ? String(c.DRIVER_EMP_ID) : c?.DRIVER_NAME ? "" : f.DRIVER_EMP_ID,
      DRIVER_NAME: c?.DRIVER_NAME || f.DRIVER_NAME,
      DRIVER_PHONE: c?.DRIVER_PHONE || f.DRIVER_PHONE,
      TRIP_TEMPLATE_ID: c?.TRIP_TEMPLATE_ID ? String(c.TRIP_TEMPLATE_ID) : f.TRIP_TEMPLATE_ID,
      FROM_LOCATION_ID: c?.FROM_LOCATION_ID ? String(c.FROM_LOCATION_ID) : f.FROM_LOCATION_ID,
      FROM_LOCATION_NAME: c?.FROM_LOCATION_NAME || f.FROM_LOCATION_NAME,
      TO_LOCATION_ID: c?.TO_LOCATION_ID ? String(c.TO_LOCATION_ID) : f.TO_LOCATION_ID,
      TO_LOCATION_NAME: c?.TO_LOCATION_NAME || f.TO_LOCATION_NAME,
      DESTINATION: c?.DESTINATION || f.DESTINATION,
      PURPOSE: c?.PURPOSE || f.PURPOSE,
    }));

    /* Prefill the outward lines from the consignment products, but never
       overwrite lines that were already saved with the trip. */
    if (!outwardLocked) {
      const products = Array.isArray(c?.PRODUCTS) ? c.PRODUCTS : [];
      setOutLines(
        products.map((p: any) => ({
          key: nextLineKey(),
          PRODUCT_ID: p.PRODUCT_ID ?? "",
          PRODUCT_NAME: p.PRODUCT_NAME,
          UOM_ID: p.UOM_ID ?? "",
          UOM_NAME: p.UOM_NAME,
          QUANTITY: p.QUANTITY === null || p.QUANTITY === undefined ? "" : String(p.QUANTITY),
          REMARKS: p.REMARKS || "",
        }))
      );
    }
  };

  const loadTrip = useCallback(
    async (tripNo: string) => {
      setFormLoading(true);
      try {
        const [hdr, dtls] = await Promise.all([
          dispatch(fetchTruckTripHdr(tripNo)).unwrap(),
          dispatch(fetchTruckTripDtls(tripNo)).unwrap(),
        ]);
        if (hdr) {
          const savedOutward = hasOutwardData(hdr);
          setForm(fromHdr(hdr));
          setOutwardLocked(savedOutward);
          /* Once the outward is saved it is locked; reopen on Inward so the
             only active entry section is the truck return. */
          setEntrySection(savedOutward ? "IN" : "");
        }
        setOutLines(toLines(dtls || [], "OUT"));
        setInLines(toLines(dtls || [], "IN"));
        setDeletedLineIds([]);
      } catch (e: any) {
        toast({
          title: typeof e === "string" ? e : e?.message || "Failed to load truck trip",
          variant: "destructive",
          duration: DEFAULT_TOAST_DURATION,
        });
      } finally {
        setFormLoading(false);
      }
    },
    [dispatch, toast]
  );

  const openAdd = () => {
    if (!canManage) return;
    refetchTrucks();
    loadConsignmentOptions();
    setViewOnly(false);
    setOutwardLocked(false);
    setEntrySection("");
    setForm(emptyForm());
    setOutLines([]);
    setInLines([]);
    setDeletedLineIds([]);
    setMode("form");
  };

  const openTrip = async (item: any, readOnlyView = false) => {
    refetchTrucks();
    const tripNo = item.tripNo || item.TRIP_NO;
    loadConsignmentOptions(tripNo);
    setViewOnly(readOnlyView || !canManage || isLocked(item.STATUS_ENTRY));
    const savedOutward = hasOutwardData(item);
    setOutwardLocked(savedOutward);
    setEntrySection(savedOutward ? "IN" : "");
    setMode("form");
    setForm(fromHdr(item));
    setOutLines([]);
    setInLines([]);
    setDeletedLineIds([]);
    if (tripNo) await loadTrip(tripNo);
  };

  const buildHeaderPayload = () => ({
    tripNo: form.tripNo || undefined,
    TRIP_NO: form.tripNo || undefined,
    TRIP_DATE: form.TRIP_DATE ? `${form.TRIP_DATE}T00:00:00` : null,
    TRUCK_ID: Number(form.TRUCK_ID),
    DRIVER_EMP_ID: form.DRIVER_EMP_ID ? Number(form.DRIVER_EMP_ID) : null,
    DRIVER_NAME: form.DRIVER_NAME?.trim() || null,
    DRIVER_PHONE: form.DRIVER_PHONE?.trim() || null,
    TRIP_TEMPLATE_ID: form.TRIP_TEMPLATE_ID ? Number(form.TRIP_TEMPLATE_ID) : null,
    FROM_LOCATION_ID: form.FROM_LOCATION_ID ? Number(form.FROM_LOCATION_ID) : null,
    TO_LOCATION_ID: form.TO_LOCATION_ID ? Number(form.TO_LOCATION_ID) : null,
    DESTINATION: form.DESTINATION?.trim() || null,
    PURPOSE: form.PURPOSE?.trim() || null,
    CONSIGNMENT_NO: form.CONSIGNMENT_NO || null,
    OUT_TIME: form.OUT_TIME || null,
    OUT_ODOMETER: numOrNull(form.OUT_ODOMETER),
    OUT_FUEL_LEVEL: numOrNull(form.OUT_FUEL_LEVEL),
    /* Inward is never sent until the outward has been saved for this trip. */
    IN_TIME: outwardSaved ? form.IN_TIME || null : null,
    IN_ODOMETER: outwardSaved ? numOrNull(form.IN_ODOMETER) : null,
    IN_FUEL_LEVEL: outwardSaved ? numOrNull(form.IN_FUEL_LEVEL) : null,
    REMARKS: form.REMARKS?.trim() || null,
    LINK_ID: linkPagesId,
  });

  const persistTrip = async (): Promise<string> => {
    if (!form.TRUCK_ID) throw new Error("Truck is required");

    const payload = buildHeaderPayload();
    let tripNo = form.tripNo || "";

    if (!tripNo) {
      const result = await dispatch(addTruckTrip(payload as TruckTripGridData)).unwrap();
      tripNo = result?.tripNo || result?.data || "";
      if (!tripNo) throw new Error("Trip number was not returned by the server");
      setForm((f) => ({ ...f, tripNo }));
    } else {
      await dispatch(updateTruckTrip({ ...payload, tripNo } as TruckTripGridData)).unwrap();
    }

    for (const id of deletedLineIds) {
      await dispatch(deleteTruckTripDtl(id)).unwrap();
    }

    const saveLines = async (lines: LineRow[], movement: "OUT" | "IN") => {
      for (const line of lines) {
        const linePayload = {
          TRIP_NO: tripNo,
          TRIP_DTL_ID: line.TRIP_DTL_ID,
          LINE_NO: line.LINE_NO,
          MOVEMENT_TYPE: movement,
          PRODUCT_ID: Number(line.PRODUCT_ID),
          UOM_ID: Number(line.UOM_ID),
          QUANTITY: Number(line.QUANTITY),
          REMARKS: line.REMARKS || null,
          LINK_ID: linkPagesId,
        };
        if (line.TRIP_DTL_ID) {
          await dispatch(updateTruckTripDtl(linePayload)).unwrap();
        } else {
          await dispatch(addTruckTripDtl(linePayload)).unwrap();
        }
      }
    };

    await saveLines(outLines, "OUT");
    await saveLines(inLines, "IN");
    setDeletedLineIds([]);
    return tripNo;
  };

  const validateTripDetails = (): string | null => {
    if (!form.TRUCK_ID) return "Truck is required";
    if (!String(form.DRIVER_NAME || "").trim()) return "Driver Name is required";
    if (!String(form.DRIVER_PHONE || "").trim()) return "Driver Mobile No is required";
    if (!form.FROM_LOCATION_ID) return "From Location is required";
    if (!form.TO_LOCATION_ID) return "To Location is required";
    return null;
  };

  const validateLines = (lines: LineRow[], label: string): string | null => {
    for (const line of lines) {
      if (!line.PRODUCT_ID) return `Product is required for every ${label} line`;
      if (!line.UOM_ID) return `UOM is required for every ${label} line`;
      const qty = Number(line.QUANTITY);
      if (!Number.isFinite(qty) || qty <= 0) {
        return `Quantity must be greater than 0 for every ${label} line`;
      }
    }
    return null;
  };

  const validateOutward = (): string | null => {
    const details = validateTripDetails();
    if (details) return details;

    if (!form.OUT_TIME) return "Out Date & Time is required";
    if (numOrNull(form.OUT_ODOMETER) === null) return "Out Speedometer reading is required";
    const outFuel = numOrNull(form.OUT_FUEL_LEVEL);
    if (outFuel === null) return "Out Fuel Level is required";
    if (outFuel < 0 || outFuel > 100) return "Out Fuel Level must be between 0 and 100";
    if (outLines.length === 0) return "At least one Outward product is required";
    return validateLines(outLines, "Outward");
  };

  const validateInward = (): string | null => {
    const inOdo = numOrNull(form.IN_ODOMETER);
    const inFuel = numOrNull(form.IN_FUEL_LEVEL);
    const hasInward =
      Boolean(form.IN_TIME) ||
      inOdo !== null ||
      inFuel !== null ||
      inLines.length > 0;

    /* Inward is optional: a trip can be closed after the outward is recorded.
       If any inward detail is present, require the full inward header so a
       partial return record cannot be submitted. */
    if (!hasInward) return null;

    const together =
      "Enter In Date & Time, Speedometer and Fuel Level together, or leave all inward details empty";
    if (!form.IN_TIME) return together;
    if (inOdo === null) return together;
    if (inFuel === null) return together;
    if (inFuel < 0 || inFuel > 100) return "In Fuel Level must be between 0 and 100";
    return validateLines(inLines, "Inward");
  };

  const validateForSubmit = (): string | null => {
    const invalid = validateInward();
    if (invalid) return invalid;

    if (form.OUT_TIME && form.IN_TIME) {
      if (new Date(form.IN_TIME).getTime() < new Date(form.OUT_TIME).getTime()) {
        return "In Time cannot be earlier than Out Time";
      }
    }
    const outOdo = numOrNull(form.OUT_ODOMETER);
    const inOdo = numOrNull(form.IN_ODOMETER);
    if (outOdo !== null && inOdo !== null && inOdo < outOdo) {
      return "In Speedometer reading cannot be less than Out Speedometer reading";
    }
    return null;
  };

  const handleSubmit = async () => {
    if (!canManage) return;
    const outwardInvalid = validateOutward();
    if (outwardInvalid) {
      setEntrySection("OUT");
      toast({ title: outwardInvalid, variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }

    if (hasInwardEntry) {
      if (!outwardSaved) {
        setEntrySection("OUT");
        toast({
          title: "Save the outward movement first, then record the inward.",
          variant: "destructive",
          duration: DEFAULT_TOAST_DURATION,
        });
        return;
      }
      const inwardInvalid = validateForSubmit();
      if (inwardInvalid) {
        setEntrySection("IN");
        toast({ title: inwardInvalid, variant: "destructive", duration: DEFAULT_TOAST_DURATION });
        return;
      }
    }

    setSaving(true);
    try {
      const tripNo = await persistTrip();

      if (hasInwardEntry) {
        await dispatch(submitTruckTrip(tripNo)).unwrap();
        await loadTrip(tripNo);
        await loadConsignmentOptions(tripNo);
        await dispatch(fetchTruckTrips({ status: statusFilter }));
        setViewOnly(true);
        toast({ title: "Truck trip submitted and completed", duration: DEFAULT_TOAST_DURATION });
      } else {
        await loadTrip(tripNo);
        await loadConsignmentOptions(tripNo);
        await dispatch(fetchTruckTrips({ status: statusFilter }));
        setEntrySection("IN");
        toast({
          title: "Outward saved as Draft",
          description: "Add inward details when the truck returns, then Submit again.",
          duration: DEFAULT_TOAST_DURATION,
        });
      }
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to save truck trip",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTripNo) return;
    try {
      await dispatch(deleteTruckTrip(deleteTripNo)).unwrap();
      setDeleteTripNo(null);
      await dispatch(fetchTruckTrips({ status: statusFilter }));
      toast({ title: "Truck trip deleted", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to delete truck trip",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const addDeletedLineId = (id: number) =>
    setDeletedLineIds((ids) => (ids.includes(id) ? ids : [...ids, id]));

  /* ------------------------------- LIST ------------------------------- */
  if (mode === "list") {
    return (
      <div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Truck Trip Log</h1>
            <p className="text-sm text-muted-foreground">
              Record the outward trip, then add inward details when the truck returns
            </p>
          </div>
          {canManage && (
            <Button
              onClick={openAdd}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="w-4 h-4 mr-2" /> Add Trip
            </Button>
          )}
        </div>

        <div className="bg-card rounded-xl border p-4 sm:p-6 shadow-sm overflow-hidden w-full">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2 w-full sm:max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search trip no, truck, driver..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  <SelectItem value="CF">Draft</SelectItem>
                  <SelectItem value="CL">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs text-muted-foreground">Show</span>
              <Select
                value={String(effectivePageSize)}
                onValueChange={(v) => setPageSize(v === "ALL" ? "ALL" : Number(v))}
              >
                <SelectTrigger className="w-20 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availablePageSizes.map((s) => (
                    <SelectItem key={String(s)} value={String(s)}>
                      {String(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground uppercase tracking-wider text-[10px]">
                entries
              </span>
            </div>
          </div>

          <div className="overflow-x-auto w-full max-w-[calc(100vw-2rem)] sm:max-w-none">
            {loading ? (
              <div className="w-full space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-4 py-4 border-b">
                    <Skeleton className="h-4 w-4" />
                    {[...Array(9)].map((_, j) => (
                      <Skeleton key={j} className="h-4 flex-1" />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs w-40">
                      Actions
                    </th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Trip No</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Consignment</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Date</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Truck</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Driver</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Out</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">In</th>
                    <th className="text-right p-3 font-semibold text-muted-foreground uppercase text-xs">Total KM</th>
                    <th className="text-center p-3 font-semibold text-muted-foreground uppercase text-xs">Products</th>
                    <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((item: any, idx: number) => {
                    const tripNo = item.tripNo || item.TRIP_NO;
                    const submitted = isLocked(item.STATUS_ENTRY);
                    /* Edit is only for an outward-only draft. Once inward is
                       recorded (or the trip is completed) it is not editable. */
                    const canEdit =
                      canManage && !submitted && hasOutwardData(item) && !hasInwardData(item);
                    return (
                      <tr
                        key={item.id || tripNo || idx}
                        className="border-b hover:bg-muted/30 transition-colors"
                      >
                        <td className="p-3">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => openTrip(item, true)}
                              className="p-1.5 rounded hover:bg-muted transition-colors"
                              title="View trip"
                            >
                              <Eye className="w-4 h-4 text-muted-foreground" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openTrip(item, false)}
                                className="p-1.5 rounded hover:bg-muted transition-colors"
                                title="Edit trip"
                              >
                                <Pencil className="w-4 h-4 text-muted-foreground" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConversationTrip(item)}
                              className="p-1.5 rounded hover:bg-muted transition-colors"
                              title="Conversation"
                            >
                              <MessageSquare className="w-4 h-4 text-muted-foreground" />
                            </button>
                            {canManage && !submitted && (
                              <button
                                type="button"
                                onClick={() => setDeleteTripNo(tripNo)}
                                className="p-1.5 rounded hover:bg-destructive/10 transition-colors"
                                title="Delete trip"
                              >
                                <Trash2 className="w-4 h-4 text-destructive" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="p-3 font-medium">{tripNo}</td>
                        <td className="p-3 text-xs">
                          {item.CONSIGNMENT_NO ? (
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">{item.CONSIGNMENT_NO}</span>
                              <span className="text-muted-foreground">{item.CUSTOMER_NAME || "—"}</span>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="p-3">{fmtDate(item.TRIP_DATE)}</td>
                        <td className="p-3">{item.TRUCK_NO || "-"}</td>
                        <td className="p-3">{item.DRIVER_FULL_NAME || item.DRIVER_NAME || "-"}</td>
                        <td className="p-3 text-xs">{fmtDT(item.OUT_TIME)}</td>
                        <td className="p-3 text-xs">{fmtDT(item.IN_TIME)}</td>
                        <td className="p-3 text-right">{item.TOTAL_KM ?? "—"}</td>
                        <td className="p-3 text-center text-xs">
                          {item.OUT_LINE_COUNT ?? 0} / {item.IN_LINE_COUNT ?? 0}
                        </td>
                        <td className="p-3">
                          <StatusBadge
                            entry={item.STATUS_ENTRY}
                            outward={hasOutwardData(item)}
                            inward={hasInwardData(item)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {paginated.length === 0 && (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-muted-foreground">
                        No truck trips found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <p className="text-xs text-muted-foreground font-medium">
              Showing{" "}
              {filtered.length === 0
                ? 0
                : (currentPage - 1) * (effectivePageSize === "ALL" ? 0 : effectivePageSize) + 1}{" "}
              to{" "}
              {Math.min(
                currentPage * (effectivePageSize === "ALL" ? filtered.length : effectivePageSize),
                filtered.length
              )}{" "}
              of {filtered.length} entries
            </p>
            {effectivePageSize !== "ALL" && totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  className="h-8 text-xs"
                >
                  Previous
                </Button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  let page: number;
                  if (totalPages <= 5) page = i + 1;
                  else if (currentPage <= 3) page = i + 1;
                  else if (currentPage >= totalPages - 2) page = totalPages - 4 + i;
                  else page = currentPage - 2 + i;
                  return (
                    <Button
                      key={page}
                      variant={currentPage === page ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className="h-8 w-8 text-xs p-0"
                    >
                      {page}
                    </Button>
                  );
                })}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="h-8 text-xs"
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </div>

        <AlertDialog open={!!deleteTripNo} onOpenChange={(open) => !open && setDeleteTripNo(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete truck trip?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete {deleteTripNo} and all of its product lines.
                Submitted trips cannot be deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <DocumentConversationDialog
          open={!!conversationTrip}
          onOpenChange={(open) => !open && setConversationTrip(null)}
          module="truck-trip-log"
          refNo={conversationTrip?.tripNo || conversationTrip?.TRIP_NO || ""}
          statusEntry={conversationTrip?.STATUS_ENTRY}
          documentLabel="Truck Trip"
        />
      </div>
    );
  }

  /* ------------------------------- VIEW ------------------------------- */
  if (viewOnly) {
    const truck = trucks.find(
      (t: any) => String(t.TRUCK_ID) === String(form.TRUCK_ID)
    );
    const fromLocation = locations.find(
      (l: any) => String(l.LOCATION_ID) === String(form.FROM_LOCATION_ID)
    );
    const toLocation = locations.find(
      (l: any) => String(l.LOCATION_ID) === String(form.TO_LOCATION_ID)
    );
    const tripTemplate = templates.find(
      (t: any) => String(t.TRIP_TEMPLATE_ID) === String(form.TRIP_TEMPLATE_ID)
    );

    const fuelText = (v: any) =>
      v === null || v === undefined || v === "" ? "" : `${v}%`;
    const odoText = (v: any) => {
      const n = numOrNull(v);
      return n === null ? "" : n.toLocaleString("en-GB");
    };

    return (
      <div className="space-y-4">
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @media print {
                body * { visibility: hidden; }
                .trip-print-area, .trip-print-area * { visibility: visible; }
                .trip-print-area {
                  position: absolute;
                  left: 0;
                  top: 0;
                  width: 100%;
                  margin: 0;
                  padding: 0;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                .no-print { display: none !important; }
                .trip-print-area tr { page-break-inside: avoid; }
                @page { size: A4; margin: 12mm; }
              }
            `,
          }}
        />

        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMode("list")}
            className="h-9"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <div className="flex gap-2">
            {canManage && viewOnly && !locked && hasOutwardData(form) && !hasInwardData(form) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEntrySection("IN");
                  setViewOnly(false);
                }}
                className="h-9"
              >
                <Pencil className="w-4 h-4 mr-1" /> Edit
              </Button>
            )}
            <Button size="sm" onClick={() => window.print()} className="h-9">
              <Printer className="w-4 h-4 mr-1" /> Print
            </Button>
          </div>
        </div>

        {formLoading && (
          <div className="no-print flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading trip...
          </div>
        )}

        <div className="trip-print-area space-y-5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
          <header className="border-b-2 border-slate-800 pb-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-24 w-52 items-center justify-center rounded border border-slate-200 bg-white p-2">
                  <img
                    src={asset("/tbgs-logo.jpg")}
                    alt="Tanzania Big Game Safaris"
                    className="max-h-20 w-auto object-contain"
                  />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-500">
                    Fleet &amp; Logistics
                  </p>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Truck Trip Log
                  </h1>
                </div>
              </div>
              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <StatusBadge
                  entry={form.STATUS_ENTRY}
                  outward={Boolean(form.tripNo) && hasOutwardData(form)}
                  inward={hasInwardData(form)}
                />
                <p className="text-sm font-semibold text-slate-900">
                  {form.tripNo || "New Truck Trip"}
                </p>
                <p className="text-xs text-slate-600">
                  Trip Date: {form.TRIP_DATE ? fmtDate(form.TRIP_DATE) : "—"}
                </p>
              </div>
            </div>
          </header>

          {form.CONSIGNMENT_NO && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
                <Package className="w-4 h-4" /> Consignment
              </h2>
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <ViewField label="Consignment No" value={form.CONSIGNMENT_NO} />
                <ViewField
                  label="Consignment Status"
                  value={consignmentStatusMeta(form.CONSIGNMENT_STATUS).label}
                />
                <ViewField
                  label="Customers"
                  value={
                    selectedConsignment?.CUSTOMER_LIST ||
                    form.CUSTOMER_NAME ||
                    form.CONSIGNEE_NAME
                  }
                />
                <ViewField
                  label="Delivery Stops"
                  value={
                    selectedConsignment?.STOP_COUNT ??
                    (Array.isArray(selectedConsignment?.STOPS)
                      ? selectedConsignment!.STOPS.length
                      : 0)
                  }
                />
                <ViewField label="Expected Delivery" value={fmtDT(form.EXPECTED_DELIVERY)} />
                <ViewField label="Consignee" value={form.CONSIGNEE_NAME} />
                <ViewField label="Consignee Phone" value={form.CONSIGNEE_PHONE} />
                <ViewField
                  label="Consignee Address"
                  value={form.CONSIGNEE_ADDRESS}
                  className="sm:col-span-2"
                />
              </div>
              <ConsignmentStopsTable stops={selectedConsignment?.STOPS || []} />
            </section>
          )}

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
              <Truck className="w-4 h-4" /> Trip Details
            </h2>
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <ViewField label="Trip No" value={form.tripNo} />
              <ViewField
                label="Trip Date"
                value={form.TRIP_DATE ? fmtDate(form.TRIP_DATE) : ""}
              />
              <ViewField
                label="Truck"
                value={form.TRUCK_NO || truck?.TRUCK_NO}
              />
              <ViewField
                label="Trip Template"
                value={form.TRIP_TEMPLATE_NAME || tripTemplate?.TRIP_TEMPLATE_NAME}
              />
              <ViewField label="Driver Name" value={form.DRIVER_NAME} />
              <ViewField label="Driver Mobile No" value={form.DRIVER_PHONE} />
              <ViewField
                label="From Location"
                value={form.FROM_LOCATION_NAME || fromLocation?.LOCATION_NAME}
              />
              <ViewField
                label="To Location"
                value={form.TO_LOCATION_NAME || toLocation?.LOCATION_NAME}
              />
              <ViewField label="Destination" value={form.DESTINATION} />
              <ViewField label="Purpose" value={form.PURPOSE} />
              <ViewField
                label="Remarks"
                value={form.REMARKS}
                className="sm:col-span-2"
              />
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
              <Gauge className="w-4 h-4" /> Outward (Truck Leaving)
            </h2>
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <ViewField
                label="Out Date & Time"
                value={form.OUT_TIME ? fmtDT(form.OUT_TIME) : ""}
              />
              <ViewField
                label="Speedometer Reading"
                value={odoText(form.OUT_ODOMETER)}
              />
              <ViewField
                label="Fuel Level"
                value={fuelText(form.OUT_FUEL_LEVEL)}
              />
            </div>
            <ViewProductTable
              lines={outLines}
              emptyText="No outward products recorded"
            />
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
              <Truck className="w-4 h-4" /> Inward (Truck Returning)
            </h2>
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <ViewField
                label="In Date & Time"
                value={
                  form.IN_TIME
                    ? fmtDT(form.IN_TIME)
                    : locked
                      ? "Not recorded"
                      : "Not returned yet"
                }
              />
              <ViewField
                label="Speedometer Reading"
                value={odoText(form.IN_ODOMETER)}
              />
              <ViewField
                label="Fuel Level"
                value={fuelText(form.IN_FUEL_LEVEL)}
              />
              <ViewField label="Total KM" value={totalKm} />
            </div>
            <ViewProductTable
              lines={inLines}
              emptyText="No inward products recorded"
              compareLines={outLines}
            />
          </section>

          <div className="mt-8 grid grid-cols-1 gap-8 pt-2 sm:grid-cols-3">
            {["Driver Signature", "Supervisor Signature", "Authorized Signature"].map(
              (label) => (
                <div key={label} className="text-center">
                  <div className="mx-auto h-10 w-full border-b border-slate-400" />
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {label}
                  </p>
                </div>
              )
            )}
          </div>

          <div className="mt-6 flex flex-col gap-1 border-t border-slate-300 pt-2 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Tanzania Big Game Safaris · Fleet &amp; Logistics</span>
            <span>
              <span className="print:hidden">Generated on </span>
              <span className="hidden print:inline">Printed on </span>
              {new Date().toLocaleString("en-GB")}
            </span>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------- FORM ------------------------------- */
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => setMode("list")} className="h-9">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">
                {form.tripNo || "New Truck Trip"}
              </h1>
              <StatusBadge
                entry={form.STATUS_ENTRY}
                outward={Boolean(form.tripNo) && hasOutwardData(form)}
                inward={hasInwardData(form)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {locked
                ? "This trip is completed and locked"
                : viewOnly
                  ? "Viewing trip details (read only)"
                  : outwardSaved
                    ? "Outward is saved. Select Inward to record the truck return, then Submit."
                    : "Fill the trip details and save the outward movement first. Inward unlocks after that."}
            </p>
          </div>
        </div>
        {!readOnly && (
          <div className="flex flex-col items-stretch gap-1 self-end sm:items-end sm:self-auto">
            <Button onClick={handleSubmit} disabled={saving || formLoading}>
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Submit
            </Button>
            <p className="text-[10px] text-muted-foreground">
              Outward only → Draft · Inward added → Completed
            </p>
          </div>
        )}
      </div>

      {formLoading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading trip...
        </div>
      )}

      {/* Consignment job */}
      <section className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Consignment Job</h2>
            <span className="text-[10px] normal-case tracking-normal text-muted-foreground">
              Optional
            </span>
          </div>
          <a
            href="/consignment-work"
            target="_blank"
            rel="noreferrer"
            className="text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
          >
            Open Consignment Work
          </a>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <Label className="text-xs">Consignment</Label>
            <Select
              value={form.CONSIGNMENT_NO || ""}
              onValueChange={onConsignmentChange}
              disabled={readOnly || outwardLocked || consignmentsLoading}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue
                  placeholder={
                    consignmentsLoading
                      ? "Loading consignments..."
                      : outwardLocked
                        ? "Outward already saved"
                        : "No consignment (direct trip)"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {form.CONSIGNMENT_NO && !selectedConsignment && (
                  <SelectItem value={form.CONSIGNMENT_NO}>{form.CONSIGNMENT_NO}</SelectItem>
                )}
                {consignmentOptions.map((c: any) => (
                  <SelectItem key={c.CONSIGNMENT_NO} value={String(c.CONSIGNMENT_NO)}>
                    {`${c.CONSIGNMENT_NO} · ${c.CUSTOMER_LIST || c.CUSTOMER_NAME || "No customer"} (${consignmentStatusMeta(c.STATUS_ENTRY).label})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {outwardLocked
                ? "The consignment is locked once the outward movement is saved."
                : "Selecting a draft consignment fills the truck, driver, route and outward products."}
            </p>
          </div>
          <div className="flex items-end">
            {form.CONSIGNMENT_NO ? (
              <div className="flex items-center gap-2">
                <ConsignmentStatusBadge status={form.CONSIGNMENT_STATUS} />
                <span className="text-xs text-muted-foreground">
                  {form.CONSIGNMENT_STATUS === "DL"
                    ? "Goods delivered"
                    : form.CONSIGNMENT_STATUS === "DP"
                      ? "Truck has left the yard"
                      : "Waiting for dispatch"}
                </span>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                The trip can also run without a consignment.
              </span>
            )}
          </div>
        </div>

        {form.CONSIGNMENT_NO && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <ViewField label="Customers" value={selectedConsignment?.CUSTOMER_LIST || form.CUSTOMER_NAME} />
              <ViewField label="Primary Consignee" value={form.CONSIGNEE_NAME} />
              <ViewField label="Consignee Phone" value={form.CONSIGNEE_PHONE} />
              <ViewField
                label="Expected Delivery"
                value={form.EXPECTED_DELIVERY ? fmtDT(form.EXPECTED_DELIVERY) : ""}
              />
              <ViewField
                label="Route"
                value={
                  form.FROM_LOCATION_NAME || form.TO_LOCATION_NAME
                    ? `${form.FROM_LOCATION_NAME || "—"} → ${form.TO_LOCATION_NAME || "—"}`
                    : ""
                }
                className="sm:col-span-2"
              />
              <ViewField
                label="Delivery Stops"
                value={
                  selectedConsignment?.STOP_COUNT ??
                  (Array.isArray(selectedConsignment?.STOPS) ? selectedConsignment!.STOPS.length : 0)
                }
              />
            </div>
            <ConsignmentStopsTable stops={selectedConsignment?.STOPS || []} />
          </div>
        )}
      </section>

      {/* Trip details */}
      <section className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wider">Trip Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label className="text-xs">Trip No</Label>
            <Input
              value={form.tripNo || ""}
              readOnly
              placeholder="Auto-generated on save"
              className="h-9 text-xs bg-muted/40"
            />
          </div>
          <div>
            <Label className="text-xs">Trip Date</Label>
            <DatePicker
              value={form.TRIP_DATE}
              onChange={(v) => setFormKey("TRIP_DATE", v)}
              disabled={readOnly}
            />
          </div>
          <div>
            <Label className="text-xs">
              Truck <span className="text-destructive">*</span>
              {outwardLocked && (
                <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                  (locked after outward save)
                </span>
              )}
            </Label>
            <Select
              value={form.TRUCK_ID || ""}
              onValueChange={onTruckChange}
              disabled={readOnly || outwardLocked}
            >
              <SelectTrigger className={`h-9 text-xs ${!form.TRUCK_ID ? "border-red-500" : ""}`}>
                <SelectValue placeholder="Select truck" />
              </SelectTrigger>
              <SelectContent>
                {trucks.map((t: any) => (
                  <SelectItem key={t.TRUCK_ID} value={String(t.TRUCK_ID)}>
                    {t.TRUCK_NO}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">
              Driver Name <span className="text-destructive">*</span>
            </Label>
            <Input
              value={form.DRIVER_NAME || ""}
              onChange={(e) => setFormKey("DRIVER_NAME", e.target.value)}
              disabled={readOnly}
              placeholder="Driver name"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">
              Driver Phone <span className="text-destructive">*</span>
            </Label>
            <Input
              value={form.DRIVER_PHONE || ""}
              onChange={(e) => setFormKey("DRIVER_PHONE", e.target.value)}
              disabled={readOnly}
              placeholder="Phone number"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Trip Template</Label>
            <Select
              value={form.TRIP_TEMPLATE_ID || ""}
              onValueChange={(v) => setFormKey("TRIP_TEMPLATE_ID", v)}
              disabled={readOnly}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t: any) => (
                  <SelectItem key={t.TRIP_TEMPLATE_ID} value={String(t.TRIP_TEMPLATE_ID)}>
                    {t.TRIP_TEMPLATE_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">
              From Location <span className="text-destructive">*</span>
            </Label>
            <Select
              value={form.FROM_LOCATION_ID || ""}
              onValueChange={(v) => setFormKey("FROM_LOCATION_ID", v)}
              disabled={readOnly}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l: any) => (
                  <SelectItem key={l.LOCATION_ID} value={String(l.LOCATION_ID)}>
                    {l.LOCATION_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">
              To Location <span className="text-destructive">*</span>
            </Label>
            <Select
              value={form.TO_LOCATION_ID || ""}
              onValueChange={(v) => setFormKey("TO_LOCATION_ID", v)}
              disabled={readOnly}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l: any) => (
                  <SelectItem key={l.LOCATION_ID} value={String(l.LOCATION_ID)}>
                    {l.LOCATION_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Destination</Label>
            <Input
              value={form.DESTINATION || ""}
              onChange={(e) => setFormKey("DESTINATION", e.target.value)}
              disabled={readOnly}
              placeholder="Destination"
              className="h-9 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Purpose</Label>
            <Input
              value={form.PURPOSE || ""}
              onChange={(e) => setFormKey("PURPOSE", e.target.value)}
              disabled={readOnly}
              placeholder="Trip purpose"
              className="h-9 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Remarks</Label>
            <Input
              value={form.REMARKS || ""}
              onChange={(e) => setFormKey("REMARKS", e.target.value)}
              disabled={readOnly}
              placeholder="Additional notes"
              className="h-9 text-xs"
            />
          </div>
        </div>
      </section>

      {/* Outward / Inward selector */}
      <section className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Trip Entry</h2>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="entry-section" className="text-xs text-muted-foreground">
              Select Entry
            </Label>
            <Select
              value={entrySection}
              onValueChange={(v) => setEntrySection(v as "OUT" | "IN" | "")}
            >
              <SelectTrigger id="entry-section" className="h-9 w-64 text-xs">
                <SelectValue placeholder="Select entry type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="OUT" disabled={outwardSaved}>
                  {outwardSaved
                    ? "Outward (saved — locked)"
                    : "Outward (Truck Leaving)"}
                </SelectItem>
                <SelectItem value="IN" disabled={!outwardSaved}>
                  {outwardSaved
                    ? "Inward (Truck Returning)"
                    : "Inward (save outward first)"}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {entrySection === ""
            ? outwardSaved
              ? "Outward is saved. Select Inward to record the truck's return, then Submit."
              : "Outward must be entered and saved first. Inward becomes available once the outward movement is saved."
            : entrySection === "OUT"
              ? "Outward details are mandatory. Submitting with outward only keeps the trip as Draft."
              : "Inward is optional. Enter date/time, speedometer and fuel together when the truck returns."}
        </p>
      </section>

      {/* Outward */}
      {entrySection === "OUT" && (
      <section className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Gauge className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wider">Outward (Truck Leaving)</h2>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-destructive">
            * Mandatory
          </span>
          {outwardLocked && (
            <Badge variant="outline" className="ml-auto gap-1 text-[10px]">
              <Lock className="w-3 h-3" />
              {readOnly ? "Locked" : "Locked after first save"}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">
                Out Date &amp; Time <span className="text-destructive">*</span>
              </Label>
              {!outwardReadOnly && (
                <button
                  type="button"
                  onClick={() => setFormKey("OUT_TIME", nowDateTimeInput())}
                  className="text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
                >
                  Now
                </button>
              )}
            </div>
            <Input
              type="datetime-local"
              value={form.OUT_TIME || ""}
              onChange={(e) => setFormKey("OUT_TIME", e.target.value)}
              disabled={outwardReadOnly}
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">
              Out Speedometer Reading <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.OUT_ODOMETER}
                onChange={(e) => setFormKey("OUT_ODOMETER", e.target.value)}
                disabled={outwardReadOnly}
                placeholder="0.00"
                className="h-9 text-xs pr-10"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Km
              </span>
            </div>
          </div>
          <div>
            <Label className="flex items-center gap-1 text-xs">
              <Fuel className="w-3 h-3" /> Out Fuel Level (%){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.OUT_FUEL_LEVEL}
              onChange={(e) => setFormKey("OUT_FUEL_LEVEL", e.target.value)}
              disabled={outwardReadOnly}
              placeholder="0 - 100"
              className="h-9 text-xs"
            />
          </div>
        </div>

        <ProductLineGrid
          title="Outward Products"
          movement="OUT"
          lines={outLines}
          setLines={setOutLines}
          products={products}
          uoms={uoms}
          disabled={outwardReadOnly}
          onRemoveSaved={addDeletedLineId}
        />
      </section>
      )}

      {/* Inward is locked until the outward movement is saved for this trip */}
      {entrySection === "IN" && !outwardSaved && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 sm:p-6 shadow-sm">
          <div className="flex items-start gap-2 text-xs text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Save the outward movement first</p>
              <p className="mt-1">
                Inward can be recorded only after this trip&apos;s truck and
                consignment have a saved outward entry. Select Outward, fill the
                outward details and Submit to save it, then Inward becomes available.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Inward */}
      {entrySection === "IN" && outwardSaved && (
      <section className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Truck className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wider">Inward (Truck Returning)</h2>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Optional — enter on return
          </span>
        </div>

        <p className="text-[11px] text-muted-foreground">
          You can submit with outward only. If the truck has returned, enter In
          date/time, speedometer and fuel together. Inward product lines are optional.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">In Date &amp; Time</Label>
              {!inwardReadOnly && (
                <button
                  type="button"
                  onClick={() => setFormKey("IN_TIME", nowDateTimeInput())}
                  className="text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
                >
                  Now
                </button>
              )}
            </div>
            <Input
              type="datetime-local"
              value={form.IN_TIME || ""}
              onChange={(e) => setFormKey("IN_TIME", e.target.value)}
              disabled={inwardReadOnly}
              className="h-9 text-xs"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              Leave blank until the truck returns.
            </p>
          </div>
          <div>
            <Label className="text-xs">In Speedometer Reading</Label>
            <div className="relative">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.IN_ODOMETER}
                onChange={(e) => setFormKey("IN_ODOMETER", e.target.value)}
                disabled={inwardReadOnly}
                placeholder="0.00"
                className="h-9 text-xs pr-10"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Km
              </span>
            </div>
          </div>
          <div>
            <Label className="flex items-center gap-1 text-xs">
              <Fuel className="w-3 h-3" /> In Fuel Level (%)
            </Label>
            <Input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.IN_FUEL_LEVEL}
              onChange={(e) => setFormKey("IN_FUEL_LEVEL", e.target.value)}
              disabled={inwardReadOnly}
              placeholder="0 - 100"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Total KM (auto)</Label>
            <div className="h-9 flex items-center rounded-md border bg-muted/40 px-3 text-xs font-semibold">
              {totalKm}
            </div>
          </div>
        </div>

        <ProductLineGrid
          title="Inward Products"
          movement="IN"
          lines={inLines}
          setLines={setInLines}
          products={products}
          uoms={uoms}
          disabled={inwardReadOnly}
          required={false}
          onRemoveSaved={addDeletedLineId}
          compareLines={outLines}
        />
      </section>
      )}
    </div>
  );
}
