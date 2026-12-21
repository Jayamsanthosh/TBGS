"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Printer,
  Route,
  Save,
  Search,
  Trash2,
  Truck,
  UserCheck,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import {
  fetchConsignments,
  fetchConsignmentHdr,
  fetchConsignmentDtls,
  fetchConsignmentStops,
  fetchConsignmentFreight,
  addConsignment,
  updateConsignment,
  deleteConsignment,
  cancelConsignment,
  addConsignmentDtl,
  updateConsignmentDtl,
  deleteConsignmentDtl,
  addConsignmentStop,
  updateConsignmentStop,
  deleteConsignmentStop,
  clearConsignmentError,
  type ConsignmentGridData,
} from "@/lib/consignmentSlice";
import { API_URL, asset } from "@/lib/config";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
import { useToast, DEFAULT_TOAST_DURATION } from "@/hooks/use-toast";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Select } from "@/components/ui/searchable-select";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

interface ProductRow {
  key: string;
  CONSIGNMENT_DTL_ID?: number;
  LINE_NO?: number;
  PRODUCT_ID: number | "";
  PRODUCT_NAME?: string;
  UOM_ID: number | "";
  UOM_NAME?: string;
  QUANTITY: string;
  PACKAGE_COUNT: string;
  WEIGHT: string;
  REMARKS: string;
}

interface StopRow {
  key: string;
  STOP_ID?: number;
  STOP_SEQ?: number;
  CUSTOMER_BP_ID: number | "";
  CUSTOMER_NAME?: string;
  LOCATION_ID: number | "";
  LOCATION_NAME?: string;
  STOP_ADDRESS: string;
  CONTACT_NAME: string;
  CONTACT_PHONE: string;
  PLANNED_TIME: string;
  ACTUAL_TIME?: string;
  STOP_STATUS: string;
  STOP_STATUS_NAME?: string;
  FREIGHT_AMOUNT: string;
  CURRENCY_ID: number | "";
  CURRENCY_NAME?: string;
  RECEIVER_NAME?: string;
  RECEIVER_PHONE?: string;
  RECEIVED_BY?: string;
  DELIVERY_CONDITION?: string;
  DELIVERY_REMARKS?: string;
  DELIVERY_PLACE?: string;
  DELIVERY_FUEL_LEVEL?: number | string;
  DELIVERY_ODOMETER?: number | string;
  POD_DATE?: string;
  POD_BY?: string;
  REMARKS: string;
  collapsed?: boolean;
  products: ProductRow[];
}

interface FormOptions {
  customers: any[];
  trucks: any[];
  locations: any[];
  templates: any[];
  products: any[];
  uoms: any[];
  serviceTypes: any[];
  currencies: any[];
  trailers: any[];
  employees: any[];
}

const EMPTY_OPTIONS: FormOptions = {
  customers: [],
  trucks: [],
  locations: [],
  templates: [],
  products: [],
  uoms: [],
  serviceTypes: [],
  currencies: [],
  trailers: [],
  employees: [],
};

const PAGE_SIZES = [10, 25, 50, "ALL"] as const;

let productKeySeq = 0;
const nextProductKey = () => `cng-line-${++productKeySeq}`;
let stopKeySeq = 0;
const nextStopKey = () => `cng-stop-${++stopKeySeq}`;

const pad = (n: number) => String(n).padStart(2, "0");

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

const addHoursInput = (value: string, hours: number) => {
  const p = parseDateParts(value);
  if (!p) return "";
  const d = new Date(p.y, p.m - 1, p.d, p.h, p.mi);
  d.setHours(d.getHours() + hours);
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

const fmtMoney = (val: any): string => {
  if (val === null || val === undefined || val === "") return "—";
  return fmtNum(val, 2);
};

const numOrNull = (val: any): number | null => {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const sumField = (rows: ProductRow[], field: "QUANTITY" | "PACKAGE_COUNT" | "WEIGHT"): number =>
  rows.reduce((sum, row) => {
    const n = Number(row[field]);
    return Number.isFinite(n) ? sum + n : sum;
  }, 0);

const statusMeta = (status?: string) => {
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

function StatusBadge({ status }: { status?: string }) {
  const meta = statusMeta(status);
  return (
    <Badge variant="outline" className={`${meta.className} px-2 py-0.5 text-[10px] font-bold uppercase`}>
      {meta.label}
    </Badge>
  );
}

const stopStatusLabel = (status?: string) => {
  const entry = String(status || "PL").toUpperCase();
  if (entry === "RE") return "Reached";
  if (entry === "DL") return "Delivered";
  return "Pending";
};

const PRINT_STYLES = `
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; height: auto !important; }
    body * { visibility: hidden; }
    .cng-doc-area, .cng-doc-area * { visibility: visible; }
    .cng-doc-area {
      position: absolute !important;
      left: 0 !important;
      top: 0 !important;
      width: 100%;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .no-print { display: none !important; }
    @page { size: A4; margin: 10mm; }
    .cng-doc-area { font-size: 10.5px; line-height: 1.25; }
    .cng-doc-area > * + * { margin-top: 7px !important; }
    .cng-doc-area .grid { gap: 6px !important; }
    .cng-doc-area .text-sm { font-size: 11px !important; }
    .cng-doc-area table { font-size: 10px !important; }
    .cng-doc-area th, .cng-doc-area td { padding: 4px 6px !important; }
    .cng-doc-area .mt-8 { margin-top: 14px !important; }
    .cng-doc-area .mt-6 { margin-top: 10px !important; }
    .cng-stop-block { break-inside: avoid; }
  }
`;

const ViewField = ({
  label,
  value,
  className = "",
}: {
  label: string;
  value: any;
  className?: string;
}) => (
  <div className={className}>
    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
    <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">
      {value === null || value === undefined || value === "" ? "—" : value}
    </p>
  </div>
);

const emptyForm = (): Record<string, any> => ({
  CONSIGNMENT_NO: "",
  CONSIGNMENT_DATE: todayInput(),
  STATUS_ENTRY: "DR",
  TRANSPORT_SERVICE_TYPE_ID: "",
  PRIORITY: "Normal",
  REFERENCE_NO: "",
  REFERENCE_TYPE: "",
  TRUCK_ID: "",
  TRUCK_NO: "",
  TRAILER_ID: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  ASSIGNED_EMP_ID: "",
  ASSIGNED_NAME: "",
  TRIP_TEMPLATE_ID: "",
  FROM_LOCATION_ID: "",
  FROM_LOCATION_NAME: "",
  TO_LOCATION_ID: "",
  TO_LOCATION_NAME: "",
  DESTINATION: "",
  DISTANCE_KM: "",
  PURPOSE: "",
  SCHEDULED_DEPARTURE: nowDateTimeInput(),
  EXPECTED_DELIVERY: addHoursInput(nowDateTimeInput(), 6),
  SEAL_NO: "",
  REMARKS: "",
  TRIP_NO: "",
});

const fromHdr = (hdr: any): Record<string, any> => ({
  ...emptyForm(),
  CONSIGNMENT_NO: hdr?.CONSIGNMENT_NO || "",
  CONSIGNMENT_DATE: toDateInput(hdr?.CONSIGNMENT_DATE),
  STATUS_ENTRY: hdr?.STATUS_ENTRY || "DR",
  TRANSPORT_SERVICE_TYPE_ID: hdr?.TRANSPORT_SERVICE_TYPE_ID
    ? String(hdr.TRANSPORT_SERVICE_TYPE_ID)
    : "",
  PRIORITY: hdr?.PRIORITY || "Normal",
  REFERENCE_NO: hdr?.REFERENCE_NO || "",
  REFERENCE_TYPE: hdr?.REFERENCE_TYPE || "",
  TRUCK_ID: hdr?.TRUCK_ID ? String(hdr.TRUCK_ID) : "",
  TRUCK_NO: hdr?.TRUCK_NO || "",
  TRAILER_ID: hdr?.TRAILER_ID ? String(hdr.TRAILER_ID) : "",
  DRIVER_EMP_ID: hdr?.DRIVER_EMP_ID ? String(hdr.DRIVER_EMP_ID) : "",
  DRIVER_NAME: hdr?.DRIVER_NAME || "",
  DRIVER_PHONE: hdr?.DRIVER_PHONE || "",
  ASSIGNED_EMP_ID: hdr?.ASSIGNED_EMP_ID
    ? String(hdr.ASSIGNED_EMP_ID)
    : hdr?.DRIVER_EMP_ID
      ? String(hdr.DRIVER_EMP_ID)
      : "",
  ASSIGNED_NAME: hdr?.ASSIGNED_NAME || hdr?.DRIVER_NAME || "",
  TRIP_TEMPLATE_ID: hdr?.TRIP_TEMPLATE_ID ? String(hdr.TRIP_TEMPLATE_ID) : "",
  FROM_LOCATION_ID: hdr?.FROM_LOCATION_ID ? String(hdr.FROM_LOCATION_ID) : "",
  FROM_LOCATION_NAME: hdr?.FROM_LOCATION_NAME || "",
  TO_LOCATION_ID: hdr?.TO_LOCATION_ID ? String(hdr.TO_LOCATION_ID) : "",
  TO_LOCATION_NAME: hdr?.TO_LOCATION_NAME || "",
  DESTINATION: hdr?.DESTINATION || "",
  DISTANCE_KM: hdr?.DISTANCE_KM ?? "",
  PURPOSE: hdr?.PURPOSE || "",
  SCHEDULED_DEPARTURE: toDateTimeInput(hdr?.SCHEDULED_DEPARTURE),
  EXPECTED_DELIVERY: toDateTimeInput(hdr?.EXPECTED_DELIVERY),
  SEAL_NO: hdr?.SEAL_NO || "",
  REMARKS: hdr?.REMARKS || "",
  TRIP_NO: hdr?.TRIP_NO || "",
});

const toProductRow = (r: any): ProductRow => ({
  key: r.CONSIGNMENT_DTL_ID ? `saved-${r.CONSIGNMENT_DTL_ID}` : nextProductKey(),
  CONSIGNMENT_DTL_ID: r.CONSIGNMENT_DTL_ID,
  LINE_NO: r.LINE_NO,
  PRODUCT_ID: r.PRODUCT_ID ?? "",
  PRODUCT_NAME: r.PRODUCT_NAME,
  UOM_ID: r.UOM_ID ?? "",
  UOM_NAME: r.UOM_NAME,
  QUANTITY: r.QUANTITY === null || r.QUANTITY === undefined ? "" : String(r.QUANTITY),
  PACKAGE_COUNT:
    r.PACKAGE_COUNT === null || r.PACKAGE_COUNT === undefined ? "" : String(r.PACKAGE_COUNT),
  WEIGHT: r.WEIGHT === null || r.WEIGHT === undefined ? "" : String(r.WEIGHT),
  REMARKS: r.REMARKS || "",
});

const emptyStop = (): StopRow => ({
  key: nextStopKey(),
  CUSTOMER_BP_ID: "",
  LOCATION_ID: "",
  STOP_ADDRESS: "",
  CONTACT_NAME: "",
  CONTACT_PHONE: "",
  PLANNED_TIME: "",
  STOP_STATUS: "PL",
  FREIGHT_AMOUNT: "",
  CURRENCY_ID: "",
  REMARKS: "",
  collapsed: false,
  products: [],
});

const toStopRow = (r: any): StopRow => ({
  key: `saved-stop-${r.STOP_ID}`,
  STOP_ID: r.STOP_ID,
  STOP_SEQ: r.STOP_SEQ,
  CUSTOMER_BP_ID: r.CUSTOMER_BP_ID ?? "",
  CUSTOMER_NAME: r.CUSTOMER_NAME,
  LOCATION_ID: r.LOCATION_ID ?? "",
  LOCATION_NAME: r.LOCATION_NAME,
  STOP_ADDRESS: r.STOP_ADDRESS || "",
  CONTACT_NAME: r.CONTACT_NAME || "",
  CONTACT_PHONE: r.CONTACT_PHONE || "",
  PLANNED_TIME: toDateTimeInput(r.PLANNED_TIME),
  ACTUAL_TIME: toDateTimeInput(r.ACTUAL_TIME),
  STOP_STATUS: r.STOP_STATUS || "PL",
  STOP_STATUS_NAME: r.STOP_STATUS_NAME,
  FREIGHT_AMOUNT: r.FREIGHT_AMOUNT ?? "",
  CURRENCY_ID: r.CURRENCY_ID ?? "",
  CURRENCY_NAME: r.CURRENCY_NAME || "",
  RECEIVER_NAME: r.RECEIVER_NAME || "",
  RECEIVER_PHONE: r.RECEIVER_PHONE || "",
  RECEIVED_BY: r.RECEIVED_BY || "",
  DELIVERY_CONDITION: r.DELIVERY_CONDITION || "",
  DELIVERY_REMARKS: r.DELIVERY_REMARKS || "",
  DELIVERY_PLACE: r.DELIVERY_PLACE || "",
  DELIVERY_FUEL_LEVEL: r.DELIVERY_FUEL_LEVEL ?? "",
  DELIVERY_ODOMETER: r.DELIVERY_ODOMETER ?? "",
  POD_DATE: toDateTimeInput(r.POD_DATE),
  POD_BY: r.POD_BY || "",
  REMARKS: r.REMARKS || "",
  collapsed: true,
  products: [],
});

/* Stops and product lines arrive as two flat lists; re-attach every line to
   the customer stop it belongs to so the UI can edit them together. */
const buildStops = (stops: any[], dtls: any[]): StopRow[] => {
  const rows = (stops || []).map(toStopRow);
  (dtls || []).forEach((d) => {
    const target = rows.find((r) => String(r.STOP_ID) === String(d.STOP_ID));
    if (target) target.products.push(toProductRow(d));
  });
  return rows;
};

function ProductGrid({
  lines,
  setLines,
  products,
  uoms,
  disabled,
  onRemoveSaved,
}: {
  lines: ProductRow[];
  setLines: (lines: ProductRow[]) => void;
  products: any[];
  uoms: any[];
  disabled: boolean;
  onRemoveSaved: (id: number) => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState({
    PRODUCT_ID: "",
    UOM_ID: "",
    QUANTITY: "",
    PACKAGE_COUNT: "",
    WEIGHT: "",
    REMARKS: "",
  });
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const productOf = (id: any) => products.find((p) => String(p.PRODUCT_ID) === String(id));
  const uomOf = (id: any) => uoms.find((u) => String(u.UOM_ID) === String(id));

  const resetDraft = () => {
    setDraft({ PRODUCT_ID: "", UOM_ID: "", QUANTITY: "", PACKAGE_COUNT: "", WEIGHT: "", REMARKS: "" });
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

  const startEdit = (line: ProductRow) => {
    setEditingKey(line.key);
    setDraft({
      PRODUCT_ID: line.PRODUCT_ID ? String(line.PRODUCT_ID) : "",
      UOM_ID: line.UOM_ID ? String(line.UOM_ID) : "",
      QUANTITY: line.QUANTITY || "",
      PACKAGE_COUNT: line.PACKAGE_COUNT || "",
      WEIGHT: line.WEIGHT || "",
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
    const base: ProductRow = {
      key: editing?.key || nextProductKey(),
      CONSIGNMENT_DTL_ID: editing?.CONSIGNMENT_DTL_ID,
      LINE_NO: editing?.LINE_NO,
      PRODUCT_ID: Number(draft.PRODUCT_ID),
      PRODUCT_NAME: productOf(draft.PRODUCT_ID)?.PRODUCT_NAME,
      UOM_ID: Number(draft.UOM_ID),
      UOM_NAME: uomOf(draft.UOM_ID)?.UOM_NAME,
      QUANTITY: String(qty),
      PACKAGE_COUNT: draft.PACKAGE_COUNT,
      WEIGHT: draft.WEIGHT,
      REMARKS: draft.REMARKS.trim(),
    };

    if (editing) {
      setLines(lines.map((l) => (l.key === editing.key ? base : l)));
    } else {
      setLines([...lines, base]);
    }
    resetDraft();
  };

  const removeLine = (line: ProductRow) => {
    if (line.CONSIGNMENT_DTL_ID) onRemoveSaved(line.CONSIGNMENT_DTL_ID);
    setLines(lines.filter((l) => l.key !== line.key));
    if (editingKey === line.key) resetDraft();
  };

  return (
    <div className="space-y-3">
      {!disabled && (
        <div className="grid grid-cols-1 gap-2 rounded-lg border bg-muted/20 p-3 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <Label className="text-[11px]">
              Product <span className="text-destructive">*</span>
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
              UOM <span className="text-destructive">*</span>
            </Label>
            <Select value={draft.UOM_ID} onValueChange={(v) => setDraftKey("UOM_ID", v)}>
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
              Quantity <span className="text-destructive">*</span>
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
          <div className="sm:col-span-1">
            <Label className="text-[11px]">Pkgs</Label>
            <Input
              type="number"
              min="0"
              step="1"
              value={draft.PACKAGE_COUNT}
              onChange={(e) => setDraftKey("PACKAGE_COUNT", e.target.value)}
              className="h-9 text-xs"
              placeholder="0"
            />
          </div>
          <div className="sm:col-span-1">
            <Label className="text-[11px]">Weight</Label>
            <Input
              type="number"
              min="0"
              step="0.001"
              value={draft.WEIGHT}
              onChange={(e) => setDraftKey("WEIGHT", e.target.value)}
              className="h-9 text-xs"
              placeholder="0"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[11px]">Remarks</Label>
            <Input
              value={draft.REMARKS}
              onChange={(e) => setDraftKey("REMARKS", e.target.value)}
              className="h-9 text-xs"
              placeholder="Optional"
            />
          </div>
          <div className="sm:col-span-1 flex items-end">
            <Button type="button" size="sm" onClick={saveLine} className="h-9 w-full text-xs">
              {editingKey ? "Update" : "Add"}
            </Button>
          </div>
          {editingKey && (
            <div className="sm:col-span-12 flex justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={resetDraft} className="h-7 text-xs">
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
              {["#", "Product", "UOM", "Qty", "Pkgs", "Weight", "Remarks"].map((h) => (
                <th
                  key={h}
                  className={`p-2 text-[10px] font-semibold uppercase text-muted-foreground ${
                    h === "Qty" || h === "Pkgs" || h === "Weight" ? "text-right" : "text-left"
                  }`}
                >
                  {h}
                </th>
              ))}
              {!disabled && (
                <th className="w-24 p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">
                  Actions
                </th>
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
                <td className="p-2 text-xs">{uomOf(line.UOM_ID)?.UOM_NAME || line.UOM_NAME || "-"}</td>
                <td className="p-2 text-right text-xs">{line.QUANTITY}</td>
                <td className="p-2 text-right text-xs">{line.PACKAGE_COUNT || "—"}</td>
                <td className="p-2 text-right text-xs">{line.WEIGHT || "—"}</td>
                <td className="p-2 text-xs">{line.REMARKS || "-"}</td>
                {!disabled && (
                  <td className="p-2">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(line)}
                        className="rounded p-1.5 transition-colors hover:bg-muted"
                        title="Edit line"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line)}
                        className="rounded p-1.5 transition-colors hover:bg-destructive/10"
                        title="Delete line"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td
                  colSpan={disabled ? 7 : 8}
                  className="p-6 text-center text-xs text-muted-foreground"
                >
                  No products for this customer yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SubtotalLine({ products }: { products: ProductRow[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
      <span>
        Lines <span className="font-semibold text-foreground">{products.length}</span>
      </span>
      <span>
        Qty <span className="font-semibold text-foreground">{fmtNum(sumField(products, "QUANTITY"), 3)}</span>
      </span>
      <span>
        Pkgs <span className="font-semibold text-foreground">{fmtNum(sumField(products, "PACKAGE_COUNT"), 0)}</span>
      </span>
      <span>
        Weight <span className="font-semibold text-foreground">{fmtNum(sumField(products, "WEIGHT"), 3)}</span>
      </span>
    </div>
  );
}

function StopCard({
  stop,
  index,
  customers,
  locations,
  currencies,
  products,
  uoms,
  disabled,
  onChange,
  onProductsChange,
  onRemove,
  onRemoveSavedProduct,
}: {
  stop: StopRow;
  index: number;
  customers: any[];
  locations: any[];
  currencies: any[];
  products: any[];
  uoms: any[];
  disabled: boolean;
  onChange: (patch: Partial<StopRow>) => void;
  onProductsChange: (lines: ProductRow[]) => void;
  onRemove: () => void;
  onRemoveSavedProduct: (id: number) => void;
}) {
  const customerMissing =
    !!stop.CUSTOMER_BP_ID && !customers.some((c) => String(c.BP_ID) === String(stop.CUSTOMER_BP_ID));
  const locationMissing =
    !!stop.LOCATION_ID && !locations.some((l) => String(l.LOCATION_ID) === String(stop.LOCATION_ID));
  const productCount = stop.products.length;
  const totalQty = sumField(stop.products, "QUANTITY");
  const freightText =
    stop.FREIGHT_AMOUNT !== "" &&
    stop.FREIGHT_AMOUNT !== null &&
    stop.FREIGHT_AMOUNT !== undefined
      ? `${stop.CURRENCY_NAME || ""} ${fmtNum(stop.FREIGHT_AMOUNT, 2)}`.trim()
      : "";

  return (
    <div className="rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {index + 1}
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {stop.CUSTOMER_NAME || "New customer stop"}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {stop.LOCATION_NAME || stop.STOP_ADDRESS || "Delivery point not set"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {stop.collapsed && (
            <span className="hidden text-[10px] text-muted-foreground sm:inline">
              {productCount} product{productCount === 1 ? "" : "s"} · Qty {fmtNum(totalQty, 3)}
              {freightText ? ` · ${freightText}` : ""}
            </span>
          )}
          <Badge variant="outline" className="px-2 py-0.5 text-[10px] font-semibold uppercase">
            {stopStatusLabel(stop.STOP_STATUS)}
          </Badge>
          <button
            type="button"
            onClick={() => onChange({ collapsed: !stop.collapsed })}
            className="rounded p-1.5 transition-colors hover:bg-muted"
            title={stop.collapsed ? "Expand customer stop" : "Collapse customer stop"}
            aria-expanded={!stop.collapsed}
          >
            {stop.collapsed ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          {!disabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="h-8 px-2 text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove
            </Button>
          )}
        </div>
      </div>

      {!stop.collapsed && (
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Label className="text-xs">
              Customer <span className="text-destructive">*</span>
            </Label>
            <Select
              value={stop.CUSTOMER_BP_ID ? String(stop.CUSTOMER_BP_ID) : ""}
              onValueChange={(v) => onChange({ CUSTOMER_BP_ID: Number(v) })}
              disabled={disabled}
            >
              <SelectTrigger className={`h-9 text-xs ${!stop.CUSTOMER_BP_ID ? "border-red-500" : ""}`}>
                <SelectValue placeholder="Select customer" />
              </SelectTrigger>
              <SelectContent>
                {customerMissing && (
                  <SelectItem value={String(stop.CUSTOMER_BP_ID)}>
                    {stop.CUSTOMER_NAME || `Customer #${stop.CUSTOMER_BP_ID}`}
                  </SelectItem>
                )}
                {customers.map((c) => (
                  <SelectItem key={c.BP_ID} value={String(c.BP_ID)}>
                    {c.BP_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Stop Location</Label>
            <Select
              value={stop.LOCATION_ID ? String(stop.LOCATION_ID) : ""}
              onValueChange={(v) => onChange({ LOCATION_ID: Number(v) })}
              disabled={disabled}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                {locationMissing && (
                  <SelectItem value={String(stop.LOCATION_ID)}>
                    {stop.LOCATION_NAME || `Location #${stop.LOCATION_ID}`}
                  </SelectItem>
                )}
                {locations.map((l) => (
                  <SelectItem key={l.LOCATION_ID} value={String(l.LOCATION_ID)}>
                    {l.LOCATION_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Planned Delivery</Label>
            <Input
              type="datetime-local"
              value={stop.PLANNED_TIME}
              onChange={(e) => onChange({ PLANNED_TIME: e.target.value })}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Address / Landmark</Label>
            <Input
              value={stop.STOP_ADDRESS}
              onChange={(e) => onChange({ STOP_ADDRESS: e.target.value })}
              disabled={disabled}
              placeholder="Optional if a location is selected"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Contact Name</Label>
            <Input
              value={stop.CONTACT_NAME}
              onChange={(e) => onChange({ CONTACT_NAME: e.target.value })}
              disabled={disabled}
              placeholder="Receiver at this stop"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Contact Phone</Label>
            <Input
              value={stop.CONTACT_PHONE}
              onChange={(e) => onChange({ CONTACT_PHONE: e.target.value })}
              disabled={disabled}
              placeholder="Phone"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Freight</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={stop.FREIGHT_AMOUNT}
              onChange={(e) => onChange({ FREIGHT_AMOUNT: e.target.value })}
              disabled={disabled}
              placeholder="Auto if mapped"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <Label className="text-xs">Currency</Label>
            <Select
              value={stop.CURRENCY_ID ? String(stop.CURRENCY_ID) : ""}
              onValueChange={(v) => onChange({ CURRENCY_ID: Number(v) })}
              disabled={disabled}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((c) => (
                  <SelectItem key={c.CURRENCY_ID} value={String(c.CURRENCY_ID)}>
                    {c.CURRENCY_NAME}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <Label className="text-xs">Stop Remarks</Label>
            <Input
              value={stop.REMARKS}
              onChange={(e) => onChange({ REMARKS: e.target.value })}
              disabled={disabled}
              placeholder="Delivery notes for this customer"
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="space-y-2 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Products for this stop
            </h3>
          </div>
          <ProductGrid
            lines={stop.products}
            setLines={onProductsChange}
            products={products}
            uoms={uoms}
            disabled={disabled}
            onRemoveSaved={onRemoveSavedProduct}
          />
          <SubtotalLine products={stop.products} />
        </div>
      </div>
      )}
    </div>
  );
}

function TotalsPanel({
  stops,
  headerCurrencyName,
}: {
  stops: StopRow[];
  headerCurrencyName?: string | null;
}) {
  const lines = stops.flatMap((s) => s.products);
  const freightByCurrency = new Map<string, number>();
  stops.forEach((stop) => {
    const amount = Number(stop.FREIGHT_AMOUNT);
    if (!Number.isFinite(amount) || amount === 0) return;
    const currency = stop.CURRENCY_NAME || headerCurrencyName || "";
    freightByCurrency.set(currency, (freightByCurrency.get(currency) || 0) + amount);
  });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {[
        { label: "Customers", value: String(stops.length) },
        { label: "Product Lines", value: String(lines.length) },
        { label: "Total Qty", value: fmtNum(sumField(lines, "QUANTITY"), 3) },
        { label: "Packages", value: fmtNum(sumField(lines, "PACKAGE_COUNT"), 0) },
        { label: "Gross Weight", value: fmtNum(sumField(lines, "WEIGHT"), 3) },
      ].map((stat) => (
        <div key={stat.label} className="rounded-lg border bg-card px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {stat.label}
          </p>
          <p className="text-lg font-bold text-foreground">{stat.value}</p>
        </div>
      ))}
      <div className="rounded-lg border bg-card px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Freight
        </p>
        <p className="text-lg font-bold text-foreground">
          {freightByCurrency.size === 0
            ? "—"
            : Array.from(freightByCurrency.entries())
                .map(([currency, amount]) => `${currency ? `${currency} ` : ""}${fmtNum(amount, 2)}`)
                .join(" + ")}
        </p>
      </div>
    </div>
  );
}

function ConsignmentNote({ item, stops }: { item: ConsignmentGridData; stops: StopRow[] }) {
  const printedOn = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const allLines = stops.flatMap((s) => s.products);
  const deliveredStops = stops.filter(
    (stop) => stop.STOP_STATUS === "DL" || Boolean(stop.ACTUAL_TIME)
  );
  const lastDelivered = deliveredStops.reduce<StopRow | null>(
    (latest, stop) =>
      !latest || new Date(stop.ACTUAL_TIME || 0) > new Date(latest.ACTUAL_TIME || 0) ? stop : latest,
    null
  );
  const freightByCurrency = new Map<string, number>();
  stops.forEach((stop) => {
    const amount = Number(stop.FREIGHT_AMOUNT);
    if (!Number.isFinite(amount) || amount === 0) return;
    const currency = stop.CURRENCY_NAME || item.CURRENCY_NAME || "";
    freightByCurrency.set(currency, (freightByCurrency.get(currency) || 0) + amount);
  });

  return (
    <div className="cng-doc-area space-y-5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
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
                Consignment Note
              </h1>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <StatusBadge status={item.STATUS_ENTRY} />
            <p className="text-sm font-semibold text-slate-900">{item.CONSIGNMENT_NO || "—"}</p>
            <p className="text-xs text-slate-600">Date: {fmtDate(item.CONSIGNMENT_DATE)}</p>
            {item.TRIP_NO ? (
              <p className="text-xs text-slate-600">Trip: {item.TRIP_NO}</p>
            ) : null}
          </div>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Route className="h-4 w-4" /> Route &amp; Vehicle
        </h2>
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-4">
          <ViewField label="From" value={item.FROM_LOCATION_NAME} />
          <ViewField label="To" value={item.TO_LOCATION_NAME} />
          <ViewField label="Destination" value={item.DESTINATION} />
          <ViewField
            label="Distance"
            value={item.DISTANCE_KM ? `${fmtNum(item.DISTANCE_KM, 2)} Km` : ""}
          />
          <ViewField label="Trip Template" value={item.TRIP_TEMPLATE_NAME} />
          <ViewField label="Service Type" value={item.TRANSPORT_SERVICE_TYPE_NAME} />
          <ViewField label="Priority" value={item.PRIORITY} />
          <ViewField label="Reference" value={item.REFERENCE_NO} />
          <ViewField label="Truck" value={item.TRUCK_NO} />
          <ViewField label="Trailer" value={item.TRAILER_NO} />
          <ViewField label="Driver" value={item.DRIVER_NAME} />
          <ViewField label="Driver Mobile" value={item.DRIVER_PHONE} />
          <ViewField
            label="Assigned To"
            value={
              item.ASSIGNED_NAME ||
              (item.ASSIGNED_EMP_ID ? `Employee #${item.ASSIGNED_EMP_ID}` : "")
            }
          />
          <ViewField label="Scheduled Departure" value={fmtDT(item.SCHEDULED_DEPARTURE)} />
          <ViewField label="Expected Delivery" value={fmtDT(item.EXPECTED_DELIVERY)} />
          <ViewField label="Actual Departure" value={fmtDT(item.ACTUAL_DEPARTURE)} />
          <ViewField label="Actual Delivery" value={fmtDT(item.ACTUAL_DELIVERY)} />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
            <UserCheck className="h-4 w-4" /> Customer Deliveries
          </h2>
          {stops.length > 0 && (
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {deliveredStops.length}/{stops.length} delivered
              {lastDelivered?.ACTUAL_TIME ? ` · last ${fmtDT(lastDelivered.ACTUAL_TIME)}` : ""}
            </span>
          )}
        </div>
        {stops.length === 0 ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
            No customer deliveries recorded.
          </p>
        ) : (
          stops.map((stop, index) => {
            const subtotal = stop.products;
            return (
              <div key={stop.key} className="cng-stop-block space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <p className="text-sm font-bold text-slate-900">
                    {index + 1}. {stop.CUSTOMER_NAME || "Customer"}
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {stopStatusLabel(stop.STOP_STATUS)}
                    </span>
                    {stop.FREIGHT_AMOUNT !== null && stop.FREIGHT_AMOUNT !== "" ? (
                      <span className="text-xs font-semibold text-slate-800">
                        Freight: {stop.CURRENCY_NAME || item.CURRENCY_NAME || ""}{" "}
                        {fmtMoney(stop.FREIGHT_AMOUNT)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <ViewField label="Stop Location" value={stop.LOCATION_NAME} />
                  <ViewField label="Address" value={stop.STOP_ADDRESS} />
                  <ViewField
                    label="Contact"
                    value={[stop.CONTACT_NAME, stop.CONTACT_PHONE].filter(Boolean).join(" · ")}
                  />
                  <ViewField label="Planned" value={stop.PLANNED_TIME ? fmtDT(stop.PLANNED_TIME) : ""} />
                  {stop.ACTUAL_TIME ? (
                    <ViewField label="Delivered On" value={fmtDT(stop.ACTUAL_TIME)} />
                  ) : null}
                  {stop.DELIVERY_PLACE ? (
                    <ViewField label="Delivered At" value={stop.DELIVERY_PLACE} />
                  ) : null}
                  {stop.RECEIVER_NAME ? (
                    <ViewField label="Received By" value={stop.RECEIVER_NAME} />
                  ) : null}
                  {stop.DELIVERY_FUEL_LEVEL !== null &&
                  stop.DELIVERY_FUEL_LEVEL !== undefined &&
                  stop.DELIVERY_FUEL_LEVEL !== "" ? (
                    <ViewField
                      label="Fuel Level"
                      value={`${fmtNum(stop.DELIVERY_FUEL_LEVEL, 0)}%`}
                    />
                  ) : null}
                  {stop.DELIVERY_ODOMETER !== null &&
                  stop.DELIVERY_ODOMETER !== undefined &&
                  stop.DELIVERY_ODOMETER !== "" ? (
                    <ViewField
                      label="Speedometer"
                      value={`${fmtNum(stop.DELIVERY_ODOMETER, 0)} km`}
                    />
                  ) : null}
                  {stop.POD_DATE ? <ViewField label="POD Date" value={fmtDT(stop.POD_DATE)} /> : null}
                  {stop.DELIVERY_CONDITION ? (
                    <ViewField label="Condition" value={stop.DELIVERY_CONDITION} />
                  ) : null}
                  {stop.REMARKS ? (
                    <ViewField label="Stop Remarks" value={stop.REMARKS} />
                  ) : null}
                  {stop.DELIVERY_REMARKS ? (
                    <ViewField label="Delivery Remarks" value={stop.DELIVERY_REMARKS} />
                  ) : null}
                </div>
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-100">
                        {["#", "Product", "UOM", "Qty", "Pkgs", "Weight", "Remarks"].map((h) => (
                          <th
                            key={h}
                            className={`p-2 text-[10px] font-semibold uppercase text-slate-600 ${
                              h === "Qty" || h === "Pkgs" || h === "Weight" ? "text-right" : "text-left"
                            }`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {subtotal.map((line, lineIndex) => (
                        <tr key={line.key} className="border-b border-slate-200 last:border-b-0">
                          <td className="p-2 text-xs text-slate-500">{lineIndex + 1}</td>
                          <td className="p-2 text-xs font-medium text-slate-900">
                            {line.PRODUCT_NAME || "—"}
                          </td>
                          <td className="p-2 text-xs text-slate-700">{line.UOM_NAME || "—"}</td>
                          <td className="p-2 text-right text-xs text-slate-900">{line.QUANTITY || "—"}</td>
                          <td className="p-2 text-right text-xs text-slate-700">
                            {line.PACKAGE_COUNT || "—"}
                          </td>
                          <td className="p-2 text-right text-xs text-slate-700">{line.WEIGHT || "—"}</td>
                          <td className="p-2 text-xs text-slate-700">{line.REMARKS || "—"}</td>
                        </tr>
                      ))}
                      {subtotal.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-3 text-center text-xs text-slate-500">
                            No products recorded for this customer
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-300 bg-slate-50">
                        <td colSpan={3} className="p-2 text-[10px] font-bold uppercase text-slate-600">
                          Subtotal
                        </td>
                        <td className="p-2 text-right text-xs font-semibold text-slate-900">
                          {fmtNum(sumField(subtotal, "QUANTITY"), 3)}
                        </td>
                        <td className="p-2 text-right text-xs font-semibold text-slate-900">
                          {fmtNum(sumField(subtotal, "PACKAGE_COUNT"), 0)}
                        </td>
                        <td className="p-2 text-right text-xs font-semibold text-slate-900">
                          {fmtNum(sumField(subtotal, "WEIGHT"), 3)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Truck className="h-4 w-4" /> Totals
        </h2>
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6">
          <ViewField label="Customers" value={stops.length} />
          <ViewField label="Product Lines" value={allLines.length} />
          <ViewField label="Total Qty" value={fmtNum(sumField(allLines, "QUANTITY"), 3)} />
          <ViewField label="Packages" value={fmtNum(sumField(allLines, "PACKAGE_COUNT"), 0)} />
          <ViewField label="Gross Weight" value={fmtNum(sumField(allLines, "WEIGHT"), 3)} />
          <ViewField
            label="Freight"
            value={
              freightByCurrency.size === 0
                ? ""
                : Array.from(freightByCurrency.entries())
                    .map(([currency, amount]) => `${currency ? `${currency} ` : ""}${fmtNum(amount, 2)}`)
                    .join(" + ")
            }
          />
          <ViewField label="Seal No" value={item.SEAL_NO} />
          <ViewField label="Total KM" value={item.TOTAL_KM ? `${fmtNum(item.TOTAL_KM, 2)} Km` : ""} />
          <ViewField label="Out Fuel" value={item.OUT_FUEL_LEVEL ? `${item.OUT_FUEL_LEVEL}%` : ""} />
          <ViewField label="In Fuel" value={item.IN_FUEL_LEVEL ? `${item.IN_FUEL_LEVEL}%` : ""} />
          <ViewField
            label="Remarks"
            value={item.REMARKS}
            className="sm:col-span-3 lg:col-span-6"
          />
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-8 pt-2 sm:grid-cols-3">
        {["Driver Signature", "Consignee Signature", "Authorized Signature"].map((label) => (
          <div key={label} className="text-center">
            <div className="mx-auto h-10 w-full border-b border-slate-400" />
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {label}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-1 border-t border-slate-300 pt-2 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>Tanzania Big Game Safaris · Fleet &amp; Logistics</span>
        <span>Printed on {printedOn}</span>
      </div>
    </div>
  );
}

export default function ConsignmentWorkPage() {
  const dispatch = useAppDispatch();
  const { items, loading, saving, error } = useAppSelector((s) => s.consignment);
  const { toast } = useToast();
  const linkId = useLinkPagesId();

  /* Only the transport office shapes a consignment.  Clerks and field staff
     keep full read access and record the delivery confirmation, but the
     create / edit / cancel / delete actions are not offered to them. */
  const authUser = useAppSelector((s) => s.auth.user);
  const roleId = Number(authUser?.roleId ?? (authUser as any)?.ROLE_ID ?? NaN);
  const roleName = String(authUser?.role ?? (authUser as any)?.ROLE ?? "").trim().toLowerCase();
  const canManage =
    [1, 2, 6, 8].includes(roleId) ||
    ["admin", "manager", "super admin", "super admin 02", "administrator"].includes(roleName);

  /* Outside the transport office the list is already narrowed by the API to
     the jobs assigned to this employee; the same rule decides who may record
     the delivery on a job they opened. */
  const myEmpId = Number(authUser?.employee?.empId ?? NaN);
  const assignedToMe = (item: any) =>
    Number.isFinite(myEmpId) &&
    ((item?.ASSIGNED_EMP_ID !== null &&
      item?.ASSIGNED_EMP_ID !== undefined &&
      Number(item.ASSIGNED_EMP_ID) === myEmpId) ||
      (item?.DRIVER_EMP_ID !== null &&
        item?.DRIVER_EMP_ID !== undefined &&
        Number(item.DRIVER_EMP_ID) === myEmpId));

  const [mode, setMode] = useState<"list" | "form" | "view">("list");
  const [form, setForm] = useState<Record<string, any>>(emptyForm());
  const [stops, setStops] = useState<StopRow[]>([]);
  const [deletedProductIds, setDeletedProductIds] = useState<number[]>([]);
  const [deletedStopIds, setDeletedStopIds] = useState<number[]>([]);
  const [formLoading, setFormLoading] = useState(false);
  const [savingLocal, setSavingLocal] = useState(false);

  const [viewItem, setViewItem] = useState<ConsignmentGridData | null>(null);
  const [viewStops, setViewStops] = useState<StopRow[]>([]);

  const [options, setOptions] = useState<FormOptions>(EMPTY_OPTIONS);
  const [optionsLoading, setOptionsLoading] = useState(true);

  const [deleteNo, setDeleteNo] = useState<string | null>(null);
  const [cancelNo, setCancelNo] = useState<string | null>(null);
  const [podOpen, setPodOpen] = useState(false);
  const [podReadOnly, setPodReadOnly] = useState(false);
  const [podStop, setPodStop] = useState<StopRow | null>(null);
  const [podForm, setPodForm] = useState({
    RECEIVER_NAME: "",
    RECEIVER_PHONE: "",
    RECEIVED_BY: "",
    DELIVERY_CONDITION: "Good",
    DELIVERY_REMARKS: "",
    DELIVERED_AT: "",
    DELIVERY_PLACE: "",
    DELIVERY_FUEL_LEVEL: "",
    DELIVERY_ODOMETER: "",
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    dispatch(fetchConsignments({ status: statusFilter }));
  }, [dispatch, statusFilter]);

  useEffect(() => {
    if (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error,
        duration: DEFAULT_TOAST_DURATION,
      });
      dispatch(clearConsignmentError());
    }
  }, [error, dispatch, toast]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setOptionsLoading(true);
      try {
        const response = await fetch(`${API_URL}/consignment-work/form-options`);
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json.message || "Failed to load consignment options");
        if (!cancelled) setOptions({ ...EMPTY_OPTIONS, ...(json.data || {}) });
      } catch (err: any) {
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Error",
            description: err?.message || "Failed to load consignment options",
            duration: DEFAULT_TOAST_DURATION,
          });
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, pageSize]);

  const setFormKey = (key: string, value: any) => setForm((f) => ({ ...f, [key]: value }));

  const selectedTruckMissing =
    !!form.TRUCK_ID && !options.trucks.some((t) => String(t.TRUCK_ID) === String(form.TRUCK_ID));
  const selectedTrailerMissing =
    !!form.TRAILER_ID &&
    !options.trailers.some((t) => String(t.TRAILER_ID) === String(form.TRAILER_ID));
  const selectedAssigneeMissing =
    !!form.ASSIGNED_EMP_ID &&
    !options.employees.some((e) => String(e.EMP_ID) === String(form.ASSIGNED_EMP_ID));

  const onTruckChange = (value: string) => {
    const truck = options.trucks.find((t) => String(t.TRUCK_ID) === value);
    setForm((f) => ({
      ...f,
      TRUCK_ID: value,
      TRUCK_NO: truck?.TRUCK_NO || "",
      TRAILER_ID: truck?.TRAILER_ID ? String(truck.TRAILER_ID) : f.TRAILER_ID,
      DRIVER_EMP_ID: truck?.DRIVER_EMP_ID ? String(truck.DRIVER_EMP_ID) : "",
      DRIVER_NAME: truck?.DRIVER_NAME || "",
      DRIVER_PHONE: truck?.DRIVER_PHONE || "",
      /* Every job needs an owner: follow the truck's driver until somebody
         deliberately picks a different staff member. */
      ASSIGNED_EMP_ID:
        f.ASSIGNED_EMP_ID || (truck?.DRIVER_EMP_ID ? String(truck.DRIVER_EMP_ID) : ""),
      ASSIGNED_NAME:
        f.ASSIGNED_EMP_ID && f.ASSIGNED_NAME ? f.ASSIGNED_NAME : truck?.DRIVER_NAME || "",
    }));
  };

  const updateStop = (stopKey: string, patch: Partial<StopRow>) =>
    setStops((rows) =>
      rows.map((row) => {
        if (row.key !== stopKey) return row;
        const next = { ...row, ...patch };
        if (patch.CUSTOMER_BP_ID !== undefined) {
          const customer = options.customers.find(
            (c) => String(c.BP_ID) === String(patch.CUSTOMER_BP_ID)
          );
          next.CUSTOMER_NAME = customer?.BP_NAME || "";
        }
        if (patch.LOCATION_ID !== undefined) {
          const location = options.locations.find(
            (l) => String(l.LOCATION_ID) === String(patch.LOCATION_ID)
          );
          next.LOCATION_NAME = location?.LOCATION_NAME || "";
        }
        if (patch.CURRENCY_ID !== undefined) {
          const currency = options.currencies.find(
            (c) => String(c.CURRENCY_ID) === String(patch.CURRENCY_ID)
          );
          next.CURRENCY_NAME = currency?.CURRENCY_NAME || "";
        }
        return next;
      })
    );

  const setStopProducts = (stopKey: string, products: ProductRow[]) =>
    setStops((rows) => rows.map((row) => (row.key === stopKey ? { ...row, products } : row)));

  const addStop = () => setStops((rows) => [...rows, emptyStop()]);

  const setAllStopsCollapsed = (collapsed: boolean) =>
    setStops((rows) => rows.map((row) => ({ ...row, collapsed })));

  const allStopsCollapsed = stops.length > 0 && stops.every((row) => row.collapsed);

  const removeStop = (stop: StopRow) => {
    if (stop.STOP_ID) {
      const stopId = stop.STOP_ID;
      const savedLineIds = stop.products
        .map((p) => p.CONSIGNMENT_DTL_ID)
        .filter((id): id is number => typeof id === "number");
      setDeletedStopIds((ids) => (ids.includes(stopId) ? ids : [...ids, stopId]));
      if (savedLineIds.length) {
        setDeletedProductIds((ids) => ids.filter((id) => !savedLineIds.includes(id)));
      }
    }
    setStops((rows) => rows.filter((row) => row.key !== stop.key));
  };

  /* Freight is optional and priced per customer + trip template + truck type.
     Whenever a customer is added (or the truck/template changes) fill the
     blank amounts from the mapping; manual entries are never overwritten. */
  const freightSignature = `${form.TRIP_TEMPLATE_ID}|${form.TRUCK_ID}|${stops
    .map((s) => `${s.key}:${s.CUSTOMER_BP_ID}`)
    .join(",")}`;
  useEffect(() => {
    const template = numOrNull(form.TRIP_TEMPLATE_ID);
    const truck = numOrNull(form.TRUCK_ID);
    if (template === null || truck === null) return;
    const targets = stops.filter(
      (s) =>
        s.CUSTOMER_BP_ID &&
        (s.FREIGHT_AMOUNT === "" || s.FREIGHT_AMOUNT === null || s.FREIGHT_AMOUNT === undefined)
    );
    if (!targets.length) return;
    let cancelled = false;
    (async () => {
      for (const target of targets) {
        try {
          const result = await dispatch(
            fetchConsignmentFreight({
              bpId: target.CUSTOMER_BP_ID as number,
              tripTemplateId: template,
              truckId: truck,
            })
          ).unwrap();
          if (cancelled || !result) continue;
          setStops((rows) =>
            rows.map((row) => {
              if (row.key !== target.key) return row;
              if (
                row.FREIGHT_AMOUNT !== "" &&
                row.FREIGHT_AMOUNT !== null &&
                row.FREIGHT_AMOUNT !== undefined
              ) {
                return row;
              }
              const currency = result.CURRENCY_ID
                ? options.currencies.find((c) => String(c.CURRENCY_ID) === String(result.CURRENCY_ID))
                : undefined;
              return {
                ...row,
                FREIGHT_AMOUNT: result.TRIP_AMOUNT ?? "",
                CURRENCY_ID: result.CURRENCY_ID ?? row.CURRENCY_ID,
                CURRENCY_NAME: result.CURRENCY_NAME || currency?.CURRENCY_NAME || row.CURRENCY_NAME,
              };
            })
          );
        } catch {
          /* Freight is optional — a missing mapping must not block the form. */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freightSignature]);

  const locked = String(form.STATUS_ENTRY || "DR").toUpperCase() !== "DR";
  const linkedToTrip = Boolean(form.TRIP_NO);
  const canEditForm = !locked && !linkedToTrip;

  const loadConsignment = useCallback(
    async (consignmentNo: string) => {
      setFormLoading(true);
      try {
        const [hdr, dtls, stopRows] = await Promise.all([
          dispatch(fetchConsignmentHdr(consignmentNo)).unwrap(),
          dispatch(fetchConsignmentDtls(consignmentNo)).unwrap(),
          dispatch(fetchConsignmentStops(consignmentNo)).unwrap(),
        ]);
        if (hdr) setForm(fromHdr(hdr));
        setStops(buildStops(stopRows || [], dtls || []));
        setDeletedProductIds([]);
        setDeletedStopIds([]);
      } catch (e: any) {
        toast({
          title: typeof e === "string" ? e : e?.message || "Failed to load consignment",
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
    setForm(emptyForm());
    setStops([emptyStop()]);
    setDeletedProductIds([]);
    setDeletedStopIds([]);
    setMode("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEdit = async (item: ConsignmentGridData) => {
    if (!canManage) return;
    const consignmentNo = item.CONSIGNMENT_NO || item.consignmentNo;
    if (!consignmentNo) return;
    setMode("form");
    setForm(fromHdr(item));
    setStops([]);
    setDeletedProductIds([]);
    setDeletedStopIds([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
    await loadConsignment(consignmentNo);
  };

  const openView = async (item: ConsignmentGridData) => {
    const consignmentNo = item.CONSIGNMENT_NO || item.consignmentNo;
    if (!consignmentNo) return;
    setFormLoading(true);
    try {
      const [hdr, dtls, stopRows] = await Promise.all([
        dispatch(fetchConsignmentHdr(consignmentNo)).unwrap(),
        dispatch(fetchConsignmentDtls(consignmentNo)).unwrap(),
        dispatch(fetchConsignmentStops(consignmentNo)).unwrap(),
      ]);
      setViewItem((hdr || item) as ConsignmentGridData);
      setViewStops(buildStops(stopRows || [], dtls || []));
      setMode("view");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to load consignment",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setFormLoading(false);
    }
  };

  const backToList = () => {
    setMode("list");
    setViewItem(null);
    dispatch(fetchConsignments({ status: statusFilter }));
  };

  const buildHeaderPayload = (): ConsignmentGridData => ({
    CONSIGNMENT_NO: form.CONSIGNMENT_NO || undefined,
    CONSIGNMENT_DATE: form.CONSIGNMENT_DATE ? `${form.CONSIGNMENT_DATE}T00:00:00` : undefined,
    TRANSPORT_SERVICE_TYPE_ID: numOrNull(form.TRANSPORT_SERVICE_TYPE_ID),
    PRIORITY: form.PRIORITY || "Normal",
    TRIP_TEMPLATE_ID: numOrNull(form.TRIP_TEMPLATE_ID),
    FROM_LOCATION_ID: numOrNull(form.FROM_LOCATION_ID),
    TO_LOCATION_ID: numOrNull(form.TO_LOCATION_ID),
    DESTINATION: form.DESTINATION?.trim() || null,
    DISTANCE_KM: numOrNull(form.DISTANCE_KM),
    PURPOSE: form.PURPOSE?.trim() || null,
    TRUCK_ID: Number(form.TRUCK_ID),
    TRAILER_ID: numOrNull(form.TRAILER_ID),
    DRIVER_EMP_ID: numOrNull(form.DRIVER_EMP_ID),
    DRIVER_NAME: form.DRIVER_NAME?.trim() || null,
    DRIVER_PHONE: form.DRIVER_PHONE?.trim() || null,
    ASSIGNED_EMP_ID: numOrNull(form.ASSIGNED_EMP_ID),
    ASSIGNED_NAME: form.ASSIGNED_NAME?.trim() || null,
    SCHEDULED_DEPARTURE: form.SCHEDULED_DEPARTURE || null,
    EXPECTED_DELIVERY: form.EXPECTED_DELIVERY || null,
    SEAL_NO: form.SEAL_NO?.trim() || null,
    REFERENCE_NO: form.REFERENCE_NO?.trim() || null,
    REFERENCE_TYPE: form.REFERENCE_TYPE?.trim() || null,
    REMARKS: form.REMARKS?.trim() || null,
    LINK_ID: linkId || null,
  });

  const validateForm = (): string | null => {
    if (!form.TRUCK_ID) return "Truck is required";
    if (!String(form.DRIVER_NAME || "").trim()) return "Driver Name is required";
    if (!String(form.DRIVER_PHONE || "").trim()) return "Driver Mobile No is required";
    if (!form.FROM_LOCATION_ID) return "From Location is required";
    if (!form.TO_LOCATION_ID) return "To Location is required";
    if (String(form.FROM_LOCATION_ID) === String(form.TO_LOCATION_ID)) {
      return "From and To locations must be different";
    }
    if (!form.SCHEDULED_DEPARTURE) return "Scheduled Departure is required";
    if (!form.EXPECTED_DELIVERY) return "Expected Delivery is required";
    if (
      form.SCHEDULED_DEPARTURE &&
      form.EXPECTED_DELIVERY &&
      new Date(form.EXPECTED_DELIVERY).getTime() < new Date(form.SCHEDULED_DEPARTURE).getTime()
    ) {
      return "Expected Delivery cannot be earlier than Scheduled Departure";
    }
    if (stops.length === 0) return "Add at least one customer delivery stop";
    for (let i = 0; i < stops.length; i += 1) {
      const stop = stops[i];
      if (!stop.CUSTOMER_BP_ID) return `Select the customer for stop ${i + 1}`;
      if (!stop.LOCATION_ID && !String(stop.STOP_ADDRESS || "").trim()) {
        return `Select the stop location or enter an address for stop ${i + 1}`;
      }
      if (stop.products.length === 0) return `Add at least one product for stop ${i + 1}`;
      for (const line of stop.products) {
        if (!line.PRODUCT_ID) return `Product is required for every line in stop ${i + 1}`;
        if (!line.UOM_ID) return `UOM is required for every line in stop ${i + 1}`;
        const qty = Number(line.QUANTITY);
        if (!Number.isFinite(qty) || qty <= 0) {
          return `Quantity must be greater than 0 for every line in stop ${i + 1}`;
        }
      }
    }
    return null;
  };

  const persistConsignment = async (): Promise<string> => {
    const payload = buildHeaderPayload();
    let consignmentNo = form.CONSIGNMENT_NO || "";

    if (!consignmentNo) {
      const result = await dispatch(addConsignment(payload)).unwrap();
      consignmentNo = result?.consignmentNo || result?.data || "";
      if (!consignmentNo) throw new Error("Consignment number was not returned by the server");
      setForm((f) => ({ ...f, CONSIGNMENT_NO: consignmentNo }));
    } else {
      await dispatch(updateConsignment({ ...payload, CONSIGNMENT_NO: consignmentNo })).unwrap();
    }

    for (const id of deletedProductIds) {
      await dispatch(deleteConsignmentDtl(id)).unwrap();
    }
    for (const id of deletedStopIds) {
      await dispatch(deleteConsignmentStop(id)).unwrap();
    }

    for (const stop of stops) {
      const stopPayload = {
        CONSIGNMENT_NO: consignmentNo,
        STOP_ID: stop.STOP_ID,
        STOP_SEQ: stop.STOP_SEQ,
        CUSTOMER_BP_ID: Number(stop.CUSTOMER_BP_ID),
        LOCATION_ID: numOrNull(stop.LOCATION_ID),
        STOP_ADDRESS: stop.STOP_ADDRESS?.trim() || null,
        CONTACT_NAME: stop.CONTACT_NAME?.trim() || null,
        CONTACT_PHONE: stop.CONTACT_PHONE?.trim() || null,
        PLANNED_TIME: stop.PLANNED_TIME || null,
        ACTUAL_TIME: stop.ACTUAL_TIME || null,
        STOP_STATUS: stop.STOP_STATUS || "PL",
        FREIGHT_AMOUNT: numOrNull(stop.FREIGHT_AMOUNT),
        CURRENCY_ID: numOrNull(stop.CURRENCY_ID),
        RECEIVER_NAME: stop.RECEIVER_NAME || null,
        RECEIVER_PHONE: stop.RECEIVER_PHONE || null,
        RECEIVED_BY: stop.RECEIVED_BY || null,
        DELIVERY_CONDITION: stop.DELIVERY_CONDITION || null,
        DELIVERY_REMARKS: stop.DELIVERY_REMARKS || null,
        POD_DATE: stop.POD_DATE || null,
        POD_BY: stop.POD_BY || null,
        DELIVERY_PLACE: stop.DELIVERY_PLACE?.trim() || null,
        DELIVERY_FUEL_LEVEL: numOrNull(stop.DELIVERY_FUEL_LEVEL),
        DELIVERY_ODOMETER: numOrNull(stop.DELIVERY_ODOMETER),
        REMARKS: stop.REMARKS?.trim() || null,
      };

      let stopId = stop.STOP_ID;
      if (stopId) {
        /* A recorded delivery is final: the server refuses to change it, so
           saving the rest of the consignment must not resend that stop. */
        const delivered = stop.STOP_STATUS === "DL" || Boolean(stop.ACTUAL_TIME);
        if (!delivered) {
          await dispatch(updateConsignmentStop({ ...stopPayload, STOP_ID: stopId })).unwrap();
        }
      } else {
        const result = await dispatch(addConsignmentStop(stopPayload)).unwrap();
        stopId = Number(result?.id ?? result?.data);
        if (!stopId) throw new Error("The server did not return an id for the new stop");
      }

      for (const line of stop.products) {
        const linePayload = {
          CONSIGNMENT_NO: consignmentNo,
          CONSIGNMENT_DTL_ID: line.CONSIGNMENT_DTL_ID,
          STOP_ID: stopId,
          LINE_NO: line.LINE_NO,
          PRODUCT_ID: Number(line.PRODUCT_ID),
          UOM_ID: Number(line.UOM_ID),
          QUANTITY: Number(line.QUANTITY),
          PACKAGE_COUNT: numOrNull(line.PACKAGE_COUNT),
          WEIGHT: numOrNull(line.WEIGHT),
          REMARKS: line.REMARKS || null,
        };
        if (line.CONSIGNMENT_DTL_ID) {
          await dispatch(updateConsignmentDtl(linePayload)).unwrap();
        } else {
          await dispatch(addConsignmentDtl(linePayload)).unwrap();
        }
      }
    }

    setDeletedProductIds([]);
    setDeletedStopIds([]);
    return consignmentNo;
  };

  const handleSave = async () => {
    const invalid = validateForm();
    if (invalid) {
      toast({ title: invalid, variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }

    setSavingLocal(true);
    try {
      const consignmentNo = await persistConsignment();
      await loadConsignment(consignmentNo);
      await dispatch(fetchConsignments({ status: statusFilter }));
      toast({
        title: form.CONSIGNMENT_NO ? "Consignment updated" : "Consignment saved",
        description: "Create a truck trip from Truck Trip Log to dispatch it.",
        duration: DEFAULT_TOAST_DURATION,
      });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to save consignment",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSavingLocal(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteNo) return;
    try {
      const result = await dispatch(deleteConsignment(deleteNo)).unwrap();
      setDeleteNo(null);
      await dispatch(fetchConsignments({ status: statusFilter }));
      toast({ title: result?.message || "Consignment deleted", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to delete consignment",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const handleCancel = async () => {
    if (!cancelNo) return;
    try {
      const result = await dispatch(
        cancelConsignment({ CONSIGNMENT_NO: cancelNo, REMARKS: "Cancelled from Consignment Work" })
      ).unwrap();
      setCancelNo(null);
      await dispatch(fetchConsignments({ status: statusFilter }));
      toast({ title: result?.message || "Consignment cancelled", duration: DEFAULT_TOAST_DURATION });
      if (mode === "form" && form.CONSIGNMENT_NO === cancelNo) await loadConsignment(cancelNo);
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to cancel consignment",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const openStopPod = (stop: StopRow) => {
    /* A confirmed delivery is evidence: it is shown read-only and can never be
       re-saved, so the recorded time and place stay exactly as captured. */
    const delivered = stop.STOP_STATUS === "DL" || Boolean(stop.ACTUAL_TIME);
    setPodStop(stop);
    setPodReadOnly(delivered);
    setPodForm({
      RECEIVER_NAME: stop.RECEIVER_NAME || stop.CONTACT_NAME || "",
      RECEIVER_PHONE: stop.RECEIVER_PHONE || stop.CONTACT_PHONE || "",
      RECEIVED_BY: stop.RECEIVED_BY || "",
      DELIVERY_CONDITION: stop.DELIVERY_CONDITION || "Good",
      DELIVERY_REMARKS: stop.DELIVERY_REMARKS || "",
      DELIVERED_AT: delivered
        ? toDateTimeInput(stop.ACTUAL_TIME)
        : nowDateTimeInput(),
      DELIVERY_PLACE:
        stop.DELIVERY_PLACE || stop.STOP_ADDRESS || stop.LOCATION_NAME || "",
      DELIVERY_FUEL_LEVEL:
        stop.DELIVERY_FUEL_LEVEL === undefined || stop.DELIVERY_FUEL_LEVEL === null
          ? ""
          : String(stop.DELIVERY_FUEL_LEVEL),
      DELIVERY_ODOMETER:
        stop.DELIVERY_ODOMETER === undefined || stop.DELIVERY_ODOMETER === null
          ? ""
          : String(stop.DELIVERY_ODOMETER),
    });
    setPodOpen(true);
  };

  const handlePodSave = async () => {
    if (!viewItem?.CONSIGNMENT_NO || !podStop?.STOP_ID || podReadOnly) return;
    if (!podForm.RECEIVER_NAME.trim()) {
      toast({
        title: "Receiver name is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    /* The truck readings are mandatory evidence of the delivery. */
    const fuelLevel = podForm.DELIVERY_FUEL_LEVEL.trim();
    const odometer = podForm.DELIVERY_ODOMETER.trim();
    if (!fuelLevel || !odometer) {
      toast({
        title: "Fuel level and speedometer reading are required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    const fuelNumber = Number(fuelLevel);
    const odometerNumber = Number(odometer);
    if (!Number.isFinite(fuelNumber) || fuelNumber < 0 || fuelNumber > 100) {
      toast({
        title: "Fuel level must be between 0 and 100",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    if (!Number.isFinite(odometerNumber) || odometerNumber < 0) {
      toast({
        title: "Speedometer reading must be a valid number",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    /* The server stamps the current date and time itself; this value is only
       the payload placeholder and is overwritten on save. */
    const deliveredAt = new Date().toISOString();
    try {
      await dispatch(
        updateConsignmentStop({
          STOP_ID: podStop.STOP_ID,
          CONSIGNMENT_NO: viewItem.CONSIGNMENT_NO,
          CUSTOMER_BP_ID: podStop.CUSTOMER_BP_ID,
          LOCATION_ID: podStop.LOCATION_ID,
          STOP_ADDRESS: podStop.STOP_ADDRESS,
          CONTACT_NAME: podStop.CONTACT_NAME,
          CONTACT_PHONE: podStop.CONTACT_PHONE,
          PLANNED_TIME: podStop.PLANNED_TIME || null,
          ACTUAL_TIME: deliveredAt,
          STOP_STATUS: "DL",
          FREIGHT_AMOUNT: numOrNull(podStop.FREIGHT_AMOUNT),
          CURRENCY_ID: numOrNull(podStop.CURRENCY_ID),
          REMARKS: podStop.REMARKS || null,
          RECEIVER_NAME: podForm.RECEIVER_NAME.trim(),
          RECEIVER_PHONE: podForm.RECEIVER_PHONE.trim() || null,
          RECEIVED_BY: podForm.RECEIVED_BY.trim() || null,
          DELIVERY_CONDITION: podForm.DELIVERY_CONDITION || null,
          DELIVERY_REMARKS: podForm.DELIVERY_REMARKS.trim() || null,
          DELIVERY_PLACE: podForm.DELIVERY_PLACE.trim() || null,
          DELIVERY_FUEL_LEVEL: fuelNumber,
          DELIVERY_ODOMETER: odometerNumber,
        })
      ).unwrap();
      setPodOpen(false);
      const [hdr, dtls, stopRows] = await Promise.all([
        dispatch(fetchConsignmentHdr(viewItem.CONSIGNMENT_NO)).unwrap(),
        dispatch(fetchConsignmentDtls(viewItem.CONSIGNMENT_NO)).unwrap(),
        dispatch(fetchConsignmentStops(viewItem.CONSIGNMENT_NO)).unwrap(),
      ]);
      if (hdr) setViewItem(hdr as ConsignmentGridData);
      setViewStops(buildStops(stopRows || [], dtls || []));
      await dispatch(fetchConsignments({ status: statusFilter }));
      toast({
        title: `Delivery recorded for ${podStop.CUSTOMER_NAME || "this customer"}`,
        duration: DEFAULT_TOAST_DURATION,
      });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to save delivery confirmation",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const filtered = useMemo(() => {
    if (!Array.isArray(items)) return [];
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item: any) => {
      const searchable = [
        item.CONSIGNMENT_NO,
        item.CUSTOMER_NAME,
        item.CUSTOMER_LIST,
        item.CONSIGNEE_NAME,
        item.TRUCK_NO,
        item.DRIVER_NAME,
        item.FROM_LOCATION_NAME,
        item.TO_LOCATION_NAME,
        item.DESTINATION,
        item.TRIP_NO,
        item.STATUS_NAME,
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(term);
    });
  }, [items, search]);

  const effectivePageSize: number | "ALL" =
    pageSize === "ALL" ? "ALL" : pageSize > filtered.length ? "ALL" : pageSize;
  const availablePageSizes = (PAGE_SIZES as readonly (number | "ALL")[]).filter(
    (size) => size === "ALL" || size <= Math.max(filtered.length, 10)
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

  const addDeletedProductId = (id: number) =>
    setDeletedProductIds((ids) => (ids.includes(id) ? ids : [...ids, id]));

  /* ------------------------------- VIEW ------------------------------- */
  if (mode === "view" && viewItem) {
    const statusEntry = String(viewItem.STATUS_ENTRY || "").toUpperCase();
    const canConfirmDelivery =
      ["DP", "DL"].includes(statusEntry) && (canManage || assignedToMe(viewItem));
    const deliveredCount = viewStops.filter(
      (stop) => stop.STOP_STATUS === "DL" || Boolean(stop.ACTUAL_TIME)
    ).length;
    return (
      <div className="space-y-4">
        <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={backToList} className="h-9">
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <Button size="sm" onClick={() => window.print()} className="h-9">
            <Printer className="mr-1 h-4 w-4" /> Print / Save PDF
          </Button>
        </div>

        {formLoading && (
          <div className="no-print flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading consignment...
          </div>
        )}

        {canConfirmDelivery && viewStops.length > 0 && (
          <div className="no-print overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wider">Delivery Updates</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Record the time and place each customer received the goods.
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="px-2 py-0.5 text-[10px] font-semibold uppercase">
                {deliveredCount}/{viewStops.length} delivered
              </Badge>
            </div>
            <div className="divide-y">
              {viewStops.map((stop, index) => {
                const delivered = stop.STOP_STATUS === "DL" || Boolean(stop.ACTUAL_TIME);
                return (
                  <div
                    key={stop.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {index + 1}. {stop.CUSTOMER_NAME || "Customer"}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {delivered
                          ? `Delivered ${fmtDT(stop.ACTUAL_TIME)}${
                              stop.DELIVERY_PLACE
                                ? ` · ${stop.DELIVERY_PLACE}`
                                : stop.LOCATION_NAME
                                  ? ` · ${stop.LOCATION_NAME}`
                                  : ""
                            }`
                          : `${stopStatusLabel(stop.STOP_STATUS)} · planned ${fmtDT(
                              stop.PLANNED_TIME
                            )}`}
                      </p>
                      {delivered && stop.RECEIVER_NAME ? (
                        <p className="truncate text-[10px] text-muted-foreground">
                          Received by {stop.RECEIVER_NAME}
                          {stop.DELIVERY_CONDITION ? ` · ${stop.DELIVERY_CONDITION}` : ""}
                          {stop.DELIVERY_FUEL_LEVEL !== null &&
                          stop.DELIVERY_FUEL_LEVEL !== undefined &&
                          stop.DELIVERY_FUEL_LEVEL !== ""
                            ? ` · Fuel ${fmtNum(stop.DELIVERY_FUEL_LEVEL, 0)}%`
                            : ""}
                          {stop.DELIVERY_ODOMETER !== null &&
                          stop.DELIVERY_ODOMETER !== undefined &&
                          stop.DELIVERY_ODOMETER !== ""
                            ? ` · Odo ${fmtNum(stop.DELIVERY_ODOMETER, 0)} km`
                            : ""}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          delivered
                            ? "border-green-200 bg-green-500/10 text-green-600"
                            : "border-amber-200 bg-amber-500/10 text-amber-600"
                        }`}
                      >
                        {delivered ? "Delivered" : "Pending"}
                      </Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openStopPod(stop)}
                        className="h-8 text-xs"
                      >
                        <UserCheck className="mr-1 h-3.5 w-3.5" />
                        {delivered ? "View Delivery" : "Record Delivery"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <ConsignmentNote item={viewItem} stops={viewStops} />

        <Dialog open={podOpen} onOpenChange={setPodOpen}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{podReadOnly ? "Delivery Details" : "Delivery Confirmation"}</DialogTitle>
              <DialogDescription>
                {podReadOnly
                  ? "This delivery has been recorded. The date, time and place are shown for reference only and cannot be changed."
                  : `The delivery date and time are captured automatically as the current date and time. Confirm who received ${podStop?.CUSTOMER_NAME || podStop?.LOCATION_NAME || "this customer"} and where.`}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
                <p className="truncate">
                  <span className="text-muted-foreground">Delivery point: </span>
                  <span className="font-medium text-foreground">
                    {[podStop?.LOCATION_NAME, podStop?.STOP_ADDRESS].filter(Boolean).join(" · ") ||
                      "—"}
                  </span>
                </p>
                <p className="truncate">
                  <span className="text-muted-foreground">Planned: </span>
                  <span className="font-medium text-foreground">
                    {podStop?.PLANNED_TIME ? fmtDT(podStop.PLANNED_TIME) : "—"}
                  </span>
                </p>
                <p className="truncate">
                  <span className="text-muted-foreground">Products: </span>
                  <span className="font-medium text-foreground">
                    {podStop?.products.length || 0} line
                    {(podStop?.products.length || 0) === 1 ? "" : "s"}
                  </span>
                </p>
                <p className="truncate">
                  <span className="text-muted-foreground">Contact: </span>
                  <span className="font-medium text-foreground">
                    {[podStop?.CONTACT_NAME, podStop?.CONTACT_PHONE].filter(Boolean).join(" · ") ||
                      "—"}
                  </span>
                </p>
              </div>
            </div>

            <fieldset
              disabled={podReadOnly}
              className="grid grid-cols-1 gap-3 disabled:opacity-80 sm:grid-cols-2"
            >
              <div>
                <Label className="text-xs">Delivered On (auto)</Label>
                <Input
                  type="datetime-local"
                  value={podForm.DELIVERED_AT}
                  disabled
                  title="Captured automatically from the current date and time"
                  className="h-9 text-xs bg-muted"
                />
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {podReadOnly
                    ? "Recorded date and time."
                    : "Current date and time are recorded automatically on save."}
                </p>
              </div>
              <div>
                <Label className="text-xs">Delivered At (Place)</Label>
                <Input
                  value={podForm.DELIVERY_PLACE}
                  onChange={(e) => setPodForm((p) => ({ ...p, DELIVERY_PLACE: e.target.value }))}
                  className="h-9 text-xs"
                  placeholder="Place or landmark where delivered"
                />
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Leave as the planned point if it was delivered there.
                </p>
              </div>
              <div>
                <Label className="text-xs">
                  Fuel Level (%) <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={podForm.DELIVERY_FUEL_LEVEL}
                  onChange={(e) =>
                    setPodForm((p) => ({ ...p, DELIVERY_FUEL_LEVEL: e.target.value }))
                  }
                  className="h-9 text-xs"
                  placeholder="e.g. 65"
                />
              </div>
              <div>
                <Label className="text-xs">
                  Speedometer Reading (km) <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={podForm.DELIVERY_ODOMETER}
                  onChange={(e) =>
                    setPodForm((p) => ({ ...p, DELIVERY_ODOMETER: e.target.value }))
                  }
                  className="h-9 text-xs"
                  placeholder="Odometer at delivery"
                />
              </div>
              <div>
                <Label className="text-xs">
                  Receiver Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={podForm.RECEIVER_NAME}
                  onChange={(e) => setPodForm((p) => ({ ...p, RECEIVER_NAME: e.target.value }))}
                  className="h-9 text-xs"
                  placeholder="Who received the goods"
                />
              </div>
              <div>
                <Label className="text-xs">Receiver Phone</Label>
                <Input
                  value={podForm.RECEIVER_PHONE}
                  onChange={(e) => setPodForm((p) => ({ ...p, RECEIVER_PHONE: e.target.value }))}
                  className="h-9 text-xs"
                  placeholder="Phone"
                />
              </div>
              <div>
                <Label className="text-xs">Received By</Label>
                <Input
                  value={podForm.RECEIVED_BY}
                  onChange={(e) => setPodForm((p) => ({ ...p, RECEIVED_BY: e.target.value }))}
                  className="h-9 text-xs"
                  placeholder="Authorised person"
                />
              </div>
              <div>
                <Label className="text-xs">Condition</Label>
                <Select
                  value={podForm.DELIVERY_CONDITION}
                  onValueChange={(v) => setPodForm((p) => ({ ...p, DELIVERY_CONDITION: v }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Good">Good</SelectItem>
                    <SelectItem value="Damaged">Damaged</SelectItem>
                    <SelectItem value="Partial">Partial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Remarks</Label>
                <Textarea
                  value={podForm.DELIVERY_REMARKS}
                  onChange={(e) => setPodForm((p) => ({ ...p, DELIVERY_REMARKS: e.target.value }))}
                  className="min-h-[70px] text-xs"
                  placeholder="Delivery notes"
                />
              </div>
            </fieldset>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setPodOpen(false)} className="h-9">
                {podReadOnly ? "Close" : "Cancel"}
              </Button>
              {!podReadOnly && (
                <Button size="sm" onClick={handlePodSave} className="h-9">
                  <Save className="mr-1 h-4 w-4" /> Save Delivery
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  /* ------------------------------- FORM ------------------------------- */
  if (mode === "form") {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={backToList} className="h-9">
              <ArrowLeft className="mr-1 h-4 w-4" /> Back
            </Button>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-foreground">
                  {form.CONSIGNMENT_NO || "New Consignment"}
                </h1>
                <StatusBadge status={form.STATUS_ENTRY} />
              </div>
              <p className="text-xs text-muted-foreground">
                {!canEditForm
                  ? linkedToTrip
                    ? "Linked to a truck trip — movement and status are recorded in Truck Trip Log."
                    : "This consignment is locked because it has already been dispatched."
                  : "Add each customer delivery stop with its own products, then save."}
              </p>
            </div>
          </div>
          {canEditForm && (
            <Button onClick={handleSave} disabled={savingLocal || formLoading || optionsLoading || saving}>
              {savingLocal ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {form.CONSIGNMENT_NO ? "Update Consignment" : "Save Consignment"}
            </Button>
          )}
        </div>

        {formLoading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading consignment...
          </div>
        )}

        {/* Consignment details */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Consignment Details</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">Consignment No</Label>
              <Input
                value={form.CONSIGNMENT_NO}
                readOnly
                placeholder="Auto-generated on save"
                className="h-9 bg-muted/40 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Consignment Date</Label>
              <DatePicker
                value={form.CONSIGNMENT_DATE}
                onChange={(v) => setFormKey("CONSIGNMENT_DATE", v)}
                disabled={!canEditForm}
              />
            </div>
            <div>
              <Label className="text-xs">Priority</Label>
              <Select
                value={form.PRIORITY}
                onValueChange={(v) => setFormKey("PRIORITY", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Low", "Normal", "High", "Urgent"].map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Transport Service Type</Label>
              <Select
                value={form.TRANSPORT_SERVICE_TYPE_ID}
                onValueChange={(v) => setFormKey("TRANSPORT_SERVICE_TYPE_ID", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  {options.serviceTypes.map((s) => (
                    <SelectItem key={s.TRANSPORT_SERVICE_TYPE_ID} value={String(s.TRANSPORT_SERVICE_TYPE_ID)}>
                      {s.TRANSPORT_SERVICE_TYPE_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Reference No</Label>
              <Input
                value={form.REFERENCE_NO}
                onChange={(e) => setFormKey("REFERENCE_NO", e.target.value)}
                disabled={!canEditForm}
                placeholder="Customer order / invoice"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Reference Type</Label>
              <Input
                value={form.REFERENCE_TYPE}
                onChange={(e) => setFormKey("REFERENCE_TYPE", e.target.value)}
                disabled={!canEditForm}
                placeholder="Order / Invoice / DO"
                className="h-9 text-xs"
              />
            </div>
          </div>
        </section>

        {/* Route */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Route</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">
                From Location <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.FROM_LOCATION_ID}
                onValueChange={(v) => setFormKey("FROM_LOCATION_ID", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className={`h-9 text-xs ${!form.FROM_LOCATION_ID ? "border-red-500" : ""}`}>
                  <SelectValue placeholder="Select origin" />
                </SelectTrigger>
                <SelectContent>
                  {options.locations.map((l) => (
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
                value={form.TO_LOCATION_ID}
                onValueChange={(v) => setFormKey("TO_LOCATION_ID", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className={`h-9 text-xs ${!form.TO_LOCATION_ID ? "border-red-500" : ""}`}>
                  <SelectValue placeholder="Select destination" />
                </SelectTrigger>
                <SelectContent>
                  {options.locations.map((l) => (
                    <SelectItem key={l.LOCATION_ID} value={String(l.LOCATION_ID)}>
                      {l.LOCATION_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Destination Detail</Label>
              <Input
                value={form.DESTINATION}
                onChange={(e) => setFormKey("DESTINATION", e.target.value)}
                disabled={!canEditForm}
                placeholder="Site / yard / gate"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Route Distance</Label>
              <div className="relative">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.DISTANCE_KM}
                  onChange={(e) => setFormKey("DISTANCE_KM", e.target.value)}
                  disabled={!canEditForm}
                  placeholder="0.00"
                  className="h-9 pr-10 text-xs"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Km
                </span>
              </div>
            </div>
            <div>
              <Label className="text-xs">Trip Template</Label>
              <Select
                value={form.TRIP_TEMPLATE_ID}
                onValueChange={(v) => setFormKey("TRIP_TEMPLATE_ID", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  {options.templates.map((t) => (
                    <SelectItem key={t.TRIP_TEMPLATE_ID} value={String(t.TRIP_TEMPLATE_ID)}>
                      {t.TRIP_TEMPLATE_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="text-xs">Purpose / Cargo Description</Label>
              <Input
                value={form.PURPOSE}
                onChange={(e) => setFormKey("PURPOSE", e.target.value)}
                disabled={!canEditForm}
                placeholder="What is being transported"
                className="h-9 text-xs"
              />
            </div>
          </div>
        </section>

        {/* Vehicle & driver */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Vehicle &amp; Driver</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">
                Truck <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.TRUCK_ID}
                onValueChange={onTruckChange}
                disabled={!canEditForm || optionsLoading}
              >
                <SelectTrigger className={`h-9 text-xs ${!form.TRUCK_ID ? "border-red-500" : ""}`}>
                  <SelectValue placeholder={optionsLoading ? "Loading trucks..." : "Select truck"} />
                </SelectTrigger>
                <SelectContent>
                  {selectedTruckMissing && (
                    <SelectItem value={form.TRUCK_ID}>
                      {form.TRUCK_NO || `Truck #${form.TRUCK_ID}`}
                    </SelectItem>
                  )}
                  {options.trucks.map((t) => (
                    <SelectItem key={t.TRUCK_ID} value={String(t.TRUCK_ID)}>
                      {t.TRUCK_NO}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Trailer</Label>
              <Select
                value={form.TRAILER_ID}
                onValueChange={(v) => setFormKey("TRAILER_ID", v)}
                disabled={!canEditForm}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  {selectedTrailerMissing && (
                    <SelectItem value={form.TRAILER_ID}>
                      {`Trailer #${form.TRAILER_ID}`}
                    </SelectItem>
                  )}
                  {options.trailers.map((t) => (
                    <SelectItem key={t.TRAILER_ID} value={String(t.TRAILER_ID)}>
                      {t.TRAILER_NO}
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
                value={form.DRIVER_NAME}
                onChange={(e) => setFormKey("DRIVER_NAME", e.target.value)}
                disabled={!canEditForm}
                placeholder="Driver name"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">
                Driver Mobile No <span className="text-destructive">*</span>
              </Label>
              <Input
                value={form.DRIVER_PHONE}
                onChange={(e) => setFormKey("DRIVER_PHONE", e.target.value)}
                disabled={!canEditForm}
                placeholder="Phone number"
                className="h-9 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Assign To (Staff)</Label>
              <Select
                value={form.ASSIGNED_EMP_ID}
                onValueChange={(v) => {
                  const emp = options.employees.find((e: any) => String(e.EMP_ID) === v);
                  setForm((f) => ({
                    ...f,
                    ASSIGNED_EMP_ID: v,
                    ASSIGNED_NAME: emp
                      ? `${emp.FIRST_NAME || ""} ${emp.LAST_NAME || ""}`.trim()
                      : "",
                  }));
                }}
                disabled={!canEditForm || optionsLoading}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Defaults to the driver" />
                </SelectTrigger>
                <SelectContent>
                  {selectedAssigneeMissing && (
                    <SelectItem value={form.ASSIGNED_EMP_ID}>
                      {form.ASSIGNED_NAME || `Employee #${form.ASSIGNED_EMP_ID}`}
                    </SelectItem>
                  )}
                  {options.employees.map((e: any) => (
                    <SelectItem key={e.EMP_ID} value={String(e.EMP_ID)}>
                      {`${e.FIRST_NAME || ""} ${e.LAST_NAME || ""}`.trim()} (#{e.EMP_ID})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-[10px] text-muted-foreground">
                This staff member sees the job in their list and records the delivery.
              </p>
            </div>
          </div>
        </section>

        {/* Schedule */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Schedule</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">
                Scheduled Departure <span className="text-destructive">*</span>
              </Label>
              <Input
                type="datetime-local"
                value={form.SCHEDULED_DEPARTURE}
                onChange={(e) => setFormKey("SCHEDULED_DEPARTURE", e.target.value)}
                disabled={!canEditForm}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">
                Expected Delivery <span className="text-destructive">*</span>
              </Label>
              <Input
                type="datetime-local"
                value={form.EXPECTED_DELIVERY}
                onChange={(e) => setFormKey("EXPECTED_DELIVERY", e.target.value)}
                disabled={!canEditForm}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Seal No</Label>
              <Input
                value={form.SEAL_NO}
                onChange={(e) => setFormKey("SEAL_NO", e.target.value)}
                disabled={!canEditForm}
                placeholder="Container seal"
                className="h-9 text-xs"
              />
            </div>
          </div>
        </section>

        {/* Customer stops */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wider">
                Customer Delivery Stops
              </h2>
            </div>
            {canEditForm && (
              <div className="flex flex-wrap items-center gap-1">
                {stops.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAllStopsCollapsed(!allStopsCollapsed)}
                    className="h-8 text-xs"
                  >
                    {allStopsCollapsed ? (
                      <>
                        <ChevronDown className="mr-1 h-3.5 w-3.5" /> Expand all
                      </>
                    ) : (
                      <>
                        <ChevronUp className="mr-1 h-3.5 w-3.5" /> Collapse all
                      </>
                    )}
                  </Button>
                )}
                <Button type="button" variant="outline" size="sm" onClick={addStop} className="h-8 text-xs">
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Customer Stop
                </Button>
              </div>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Each stop is a customer delivery point on the route. Add the customer, where the goods
            are delivered, and the products for that customer. Totals are calculated at the end.
          </p>

          {stops.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center">
              <p className="text-xs text-muted-foreground">No customer stops yet.</p>
              {canEditForm && (
                <Button type="button" size="sm" onClick={addStop} className="mt-3 h-8 text-xs">
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add the first customer stop
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {stops.map((stop, index) => (
                <StopCard
                  key={stop.key}
                  stop={stop}
                  index={index}
                  customers={options.customers}
                  locations={options.locations}
                  currencies={options.currencies}
                  products={options.products}
                  uoms={options.uoms}
                  disabled={!canEditForm}
                  onChange={(patch) => updateStop(stop.key, patch)}
                  onProductsChange={(lines) => setStopProducts(stop.key, lines)}
                  onRemove={() => removeStop(stop)}
                  onRemoveSavedProduct={addDeletedProductId}
                />
              ))}
            </div>
          )}
        </section>

        {/* Totals */}
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Consignment Totals</h2>
          </div>
          <TotalsPanel stops={stops} headerCurrencyName={form.CURRENCY_NAME} />

          <div>
            <Label className="text-xs">Remarks</Label>
            <Textarea
              value={form.REMARKS}
              onChange={(e) => setFormKey("REMARKS", e.target.value)}
              disabled={!canEditForm}
              className="min-h-[36px] text-xs"
              placeholder="Handling instructions, special notes"
            />
          </div>
        </section>

        {canEditForm && (
          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={savingLocal || formLoading || optionsLoading || saving}>
              {savingLocal ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {form.CONSIGNMENT_NO ? "Update Consignment" : "Save Consignment"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  /* ------------------------------- LIST ------------------------------- */
  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Consignment Work</h1>
          <p className="text-sm text-muted-foreground">
            {canManage
              ? "Create the transport job here, then record OUT and IN movements in Truck Trip Log"
              : "Only the consignments assigned to you are listed. Open one to record the delivery time and place"}
          </p>
        </div>
        {canManage ? (
          <Button onClick={openAdd} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" /> Add Consignment
          </Button>
        ) : (
          <Badge variant="outline" className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
            View only
          </Badge>
        )}
      </div>

      <div className="w-full overflow-hidden rounded-xl border bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex w-full items-center gap-2 sm:max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search consignment, customer, truck, trip..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="DR">Pending Dispatch</SelectItem>
                <SelectItem value="DP">Dispatched</SelectItem>
                <SelectItem value="DL">Delivered</SelectItem>
                <SelectItem value="CN">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="text-xs text-muted-foreground">Show</span>
            <Select
              value={String(effectivePageSize)}
              onValueChange={(v) => setPageSize(v === "ALL" ? "ALL" : Number(v))}
            >
              <SelectTrigger className="h-8 w-20 text-xs">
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
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">entries</span>
          </div>
        </div>

        <div className="w-full max-w-[calc(100vw-2rem)] overflow-x-auto sm:max-w-none">
          {loading ? (
            <div className="w-full space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4 border-b py-4">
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
                  {[
                    "Actions",
                    "Consignment No",
                    "Date",
                    "Customers",
                    "Route",
                    "Truck",
                    "Driver",
                    "Departure",
                    "Expected Delivery",
                    "Freight",
                    "Status",
                  ].map((h) => (
                    <th
                      key={h}
                      className={`p-3 text-xs font-semibold uppercase text-muted-foreground text-left ${
                        h === "Actions" ? "w-44" : ""
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginated.map((item: any, idx: number) => {
                  const consignmentNo = item.CONSIGNMENT_NO || item.consignmentNo;
                  const status = String(item.STATUS_ENTRY || "DR").toUpperCase();
                  const isDraft = status === "DR";
                  const canEdit = canManage && isDraft && !item.TRIP_NO;
                  const canDelete = canManage && isDraft && !item.TRIP_NO;
                  const canCancel = canManage && isDraft && !item.TRIP_NO;
                  return (
                    <tr
                      key={item.id || consignmentNo || idx}
                      className="border-b transition-colors hover:bg-muted/30"
                    >
                      <td className="p-3">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => openView(item)}
                            className="rounded p-1.5 transition-colors hover:bg-muted"
                            title="View / print consignment"
                          >
                            <Eye className="h-4 w-4 text-muted-foreground" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded p-1.5 transition-colors hover:bg-muted"
                              title="Edit consignment"
                            >
                              <Pencil className="h-4 w-4 text-muted-foreground" />
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelNo(consignmentNo)}
                              className="rounded p-1.5 transition-colors hover:bg-amber-500/10"
                              title="Cancel consignment"
                            >
                              <Ban className="h-4 w-4 text-amber-600" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteNo(consignmentNo)}
                              className="rounded p-1.5 transition-colors hover:bg-destructive/10"
                              title="Delete consignment"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3 font-medium">{consignmentNo}</td>
                      <td className="p-3">{fmtDate(item.CONSIGNMENT_DATE)}</td>
                      <td className="p-3">
                        <div className="flex flex-col">
                          <span>{item.CUSTOMER_LIST || item.CUSTOMER_NAME || "—"}</span>
                          {item.STOP_COUNT ? (
                            <span className="text-[10px] text-muted-foreground">
                              {item.STOP_COUNT} stop{item.STOP_COUNT === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-3 text-xs">
                        <span className="flex items-center gap-1">
                          <span>{item.FROM_LOCATION_NAME || "—"}</span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                          <span>{item.TO_LOCATION_NAME || "—"}</span>
                        </span>
                      </td>
                      <td className="p-3">{item.TRUCK_NO || "-"}</td>
                      <td className="p-3">
                        <div className="flex flex-col">
                          <span>{item.DRIVER_NAME || "-"}</span>
                          {item.ASSIGNED_NAME &&
                          String(item.ASSIGNED_NAME) !== String(item.DRIVER_NAME) ? (
                            <span className="text-[10px] text-muted-foreground">
                              Assigned: {item.ASSIGNED_NAME}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-3 text-xs">{fmtDT(item.SCHEDULED_DEPARTURE)}</td>
                      <td className="p-3 text-xs">{fmtDT(item.EXPECTED_DELIVERY)}</td>
                      <td className="p-3 text-right text-xs">
                        {item.FREIGHT_AMOUNT !== null && item.FREIGHT_AMOUNT !== undefined
                          ? `${item.CURRENCY_NAME || ""} ${fmtMoney(item.FREIGHT_AMOUNT)}`.trim()
                          : "—"}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col gap-1">
                          <StatusBadge status={status} />
                          {item.TRIP_NO ? (
                            <span className="text-[10px] text-muted-foreground">{item.TRIP_NO}</span>
                          ) : null}
                          {item.DELIVERED_AT ? (
                            <span className="text-[10px] font-medium text-green-600">
                              Delivered {fmtDT(item.DELIVERED_AT)}
                            </span>
                          ) : item.DELIVERED_STOPS && item.STOP_COUNT ? (
                            <span className="text-[10px] text-muted-foreground">
                              {item.DELIVERED_STOPS}/{item.STOP_COUNT} stops delivered
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-muted-foreground">
                      No consignments found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 flex flex-col items-start justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
          <p className="text-xs font-medium text-muted-foreground">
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
                    className="h-8 w-8 p-0 text-xs"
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

      <AlertDialog open={!!deleteNo} onOpenChange={(open) => !open && setDeleteNo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete consignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteNo} with its customer stops and products. Only
              consignments that are not yet dispatched can be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!cancelNo} onOpenChange={(open) => !open && setCancelNo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel consignment?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelNo} will be marked as Cancelled and can no longer be used in Truck Trip Log.
              Only consignments that are still pending dispatch can be cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep consignment</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} className="bg-amber-600 text-white">
              Cancel Consignment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
