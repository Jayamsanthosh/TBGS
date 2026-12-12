"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Send,
  Loader2,
  ArrowLeft,
  Eye,
  Truck,
  Printer,
  CheckCircle2,
  XCircle,
  Package,
  CalendarDays,
  ClipboardList,
  Wrench,
  Lock,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import {
  fetchTruckServiceJobCards,
  fetchTruckServiceJobCardHdr,
  fetchTruckServiceJobCardDtls,
  addTruckServiceJobCard,
  updateTruckServiceJobCard,
  deleteTruckServiceJobCard,
  addTruckServiceJobCardDtl,
  updateTruckServiceJobCardDtl,
  deleteTruckServiceJobCardDtl,
  submitTruckServiceJobCard,
  approveTruckServiceJobCard,
  rejectTruckServiceJobCard,
  completeTruckServiceJobCard,
  type TruckServiceGridData,
  type TruckServiceJobCardDtl,
} from "@/lib/truckServiceSlice";
import { API_URL, asset } from "@/lib/config";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
import { useApiQuery } from "@/lib/reduxQuery";
import { useToast, DEFAULT_TOAST_DURATION } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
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

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

const PAGE_SIZES = [10, 25, 50, "ALL"] as const;

let lineKeySeq = 0;
const nextLineKey = () => `service-line-${++lineKeySeq}`;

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
  return p ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : "";
};

const toDateTimeInput = (val: any): string => {
  const p = parseDateParts(val);
  return p
    ? `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`
    : "";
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

const numOrNull = (val: any): number | null => {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const money = (val: any): string => {
  const n = numOrNull(val);
  return n === null ? "—" : n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const STATUS_META: Record<
  string,
  { label: string; className: string; dot: string }
> = {
  DR: {
    label: "Draft",
    className: "bg-amber-500/10 text-amber-600 border-amber-200",
    dot: "bg-amber-500",
  },
  PA: {
    label: "Pending Approval",
    className: "bg-sky-500/10 text-sky-600 border-sky-200",
    dot: "bg-sky-500",
  },
  AP: {
    label: "Approved",
    className: "bg-emerald-500/10 text-emerald-600 border-emerald-200",
    dot: "bg-emerald-500",
  },
  RJ: {
    label: "Rejected",
    className: "bg-rose-500/10 text-rose-600 border-rose-200",
    dot: "bg-rose-500",
  },
  CL: {
    label: "Completed",
    className: "bg-green-500/10 text-green-700 border-green-200",
    dot: "bg-green-600",
  },
};

const statusOf = (entry?: string) => String(entry || "DR").toUpperCase();

const StatusPill = ({ entry }: { entry?: string }) => {
  const meta = STATUS_META[statusOf(entry)] || STATUS_META.DR;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
};

/* Print only the document card, on a single A4 page. */
const PRINT_STYLES = `
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; height: auto !important; }
    body * { min-height: 0 !important; }
    body * { visibility: hidden; }
    .service-doc-area, .service-doc-area * { visibility: visible; }
    .service-doc-area {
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
    .service-doc-area tr { page-break-inside: avoid; }
    @page { size: A4; margin: 8mm; }

    /* Compaction so the whole job card stays on one page. */
    .service-doc-area { font-size: 11px; line-height: 1.25; }
    .service-doc-area > * + * { margin-top: 6px !important; }
    .service-doc-area header { padding-bottom: 6px !important; }
    .service-doc-area header .h-24 { height: 54px !important; }
    .service-doc-area header .w-52 { width: 140px !important; }
    .service-doc-area header img { max-height: 46px !important; }
    .service-doc-area header h1 { font-size: 17px !important; }
    .service-doc-area section { margin-top: 6px !important; }
    .service-doc-area section h2 {
      font-size: 10px !important; letter-spacing: 0.08em !important;
      margin: 0 !important;
    }
    .service-doc-area section > div { gap: 4px !important; padding: 6px !important; }
    .service-doc-area .grid { gap: 4px !important; }
    .service-doc-area p { margin-top: 0 !important; }
    .service-doc-area .text-sm { font-size: 10.5px !important; }
    .service-doc-area table th,
    .service-doc-area table td { padding: 2px 4px !important; font-size: 10px !important; }
    .service-doc-area table th { font-size: 9px !important; }
    .service-doc-area .mt-8 { margin-top: 10px !important; }
    .service-doc-area .mt-6 { margin-top: 8px !important; }
    .service-doc-area .h-10 { height: 26px !important; }
    .service-doc-area .p-5 { padding: 8px !important; }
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
    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
      {label}
    </p>
    <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">
      {value === null || value === undefined || value === "" ? "—" : value}
    </p>
  </div>
);

/* ------------------------------------------------------------------ */
/* printable / view document                                          */
/* ------------------------------------------------------------------ */

function JobCardDocument({
  form,
  lines,
  trucks,
  serviceTypes,
  employees,
}: {
  form: Record<string, any>;
  lines: LineRow[];
  trucks: any[];
  serviceTypes: any[];
  employees: any[];
}) {
  const status = statusOf(form.STATUS_ENTRY);
  const truck = trucks.find((t) => String(t.TRUCK_ID) === String(form.TRUCK_ID));
  const serviceType = serviceTypes.find(
    (t) => String(t.SERVICE_TYPE_ID) === String(form.SERVICE_TYPE_ID)
  );
  const servicedBy = employees.find(
    (e) => String(e.EMP_ID) === String(form.SERVICED_BY_EMP_ID)
  );
  const employeeName = (id: any) =>
    employees.find((e) => String(e.EMP_ID) === String(id))?.EMP_NAME || "";
  const odo = (v: any) => {
    const n = numOrNull(v);
    return n === null ? "" : n.toLocaleString("en-GB");
  };
  const partsTotal = lines.reduce(
    (sum, l) => sum + (numOrNull(l.PRODUCT_AMOUNT) || 0),
    0
  );
  const showApproval = ["PA", "AP", "RJ", "CL"].includes(status);
  const showCompletion = status === "AP" || status === "CL";
  const approvalStatus =
    form.SECTION_HEAD_RESPONSE_STATUS ||
    (status === "AP" || status === "CL"
      ? "Approved"
      : status === "RJ"
        ? "Rejected"
        : "Pending");

  return (
    <div className="service-doc-area space-y-5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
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
                Truck Service Job Card
              </h1>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <StatusPill entry={form.STATUS_ENTRY} />
            <p className="text-sm font-semibold text-slate-900">
              {form.jcNo || "—"}
            </p>
            <p className="text-xs text-slate-600">
              JC Date: {form.JC_DATE ? fmtDate(form.JC_DATE) : "—"}
            </p>
          </div>
        </div>
      </header>

      {/* job card details */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Truck className="h-4 w-4" /> Job Card Details
        </h2>
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <ViewField label="Truck No" value={form.TRUCK_NO || truck?.TRUCK_NO} />
          <ViewField
            label="Service Type"
            value={form.SERVICE_TYPE_ID ? serviceType?.SERVICE_TYPE_NAME : ""}
          />
          <ViewField label="Driver Name" value={form.DRIVER_NAME} />
          <ViewField label="Driver Mobile" value={form.DRIVER_PHONE} />
          <ViewField
            label="Reported Time"
            value={form.REPORTED_TIME ? fmtDT(form.REPORTED_TIME) : ""}
          />
          <ViewField label="Odometer (Km)" value={odo(form.ODOMETER)} />
          <ViewField label="Status" value={STATUS_META[status]?.label || status} />
          <ViewField label="JC Date" value={form.JC_DATE ? fmtDate(form.JC_DATE) : ""} />
          <ViewField
            label="Problem / Complaint"
            value={form.PROBLEM}
            className="sm:col-span-2 lg:col-span-3"
          />
          <ViewField label="Remarks" value={form.REMARKS} />
        </div>
      </section>

      {/* product changes */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Package className="h-4 w-4" /> Product Changes
        </h2>
        <div className="overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100">
                <th className="w-10 p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  #
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Product / Part
                </th>
                <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">
                  Amount
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Old Serial
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  New Serial
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Changed By
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Date
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Reason
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={line.key} className="border-b border-slate-200 last:border-b-0">
                  <td className="p-2 text-xs text-slate-500">{index + 1}</td>
                  <td className="p-2 text-xs font-medium text-slate-900">
                    {line.PRODUCT_NAME || "—"}
                  </td>
                  <td className="p-2 text-right text-xs tabular-nums text-slate-900">
                    {money(line.PRODUCT_AMOUNT)}
                  </td>
                  <td className="p-2 font-mono text-xs text-slate-700">
                    {line.OLD_SERIAL_NO || "—"}
                  </td>
                  <td className="p-2 font-mono text-xs text-slate-700">
                    {line.NEW_SERIAL_NO || "—"}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {line.CHANGED_BY_NAME ||
                      employeeName(line.CHANGED_BY_EMP_ID) ||
                      "—"}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {line.CHANGED_DATE ? fmtDT(line.CHANGED_DATE) : "—"}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {line.REASON || line.REMARKS || "—"}
                  </td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-5 text-center text-xs text-slate-500">
                    No product changes recorded.
                  </td>
                </tr>
              )}
            </tbody>
            {lines.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50">
                  <td
                    colSpan={2}
                    className="p-2 text-right text-[10px] font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Parts Total
                  </td>
                  <td className="p-2 text-right text-xs font-bold tabular-nums text-slate-900">
                    {money(partsTotal)}
                  </td>
                  <td colSpan={5} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* approval */}
      {showApproval && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
            {status === "RJ" ? (
              <XCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            Approval
          </h2>
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
            <ViewField label="Approval Status" value={approvalStatus} />
            <ViewField
              label={status === "RJ" ? "Rejected By" : "Approved By"}
              value={form.FINAL_RESPONSE_PERSON}
            />
            <ViewField
              label="Date"
              value={
                form.FINAL_RESPONSE_DATE || form.SECTION_HEAD_RESPONSE_DATE
                  ? fmtDT(form.FINAL_RESPONSE_DATE || form.SECTION_HEAD_RESPONSE_DATE)
                  : ""
              }
            />
            <ViewField
              label="Remarks"
              value={
                form.SECTION_HEAD_RESPONSE_REMARKS || form.FINAL_RESPONSE_REMARKS
              }
              className="sm:col-span-3"
            />
          </div>
        </section>
      )}

      {/* service completion */}
      {showCompletion && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
            <Wrench className="h-4 w-4" /> Service Completion
          </h2>
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <ViewField
              label="Service Date & Time"
              value={
                form.SERVICE_DONE_DATE ? fmtDT(form.SERVICE_DONE_DATE) : ""
              }
            />
            <ViewField
              label="Service Odometer"
              value={odo(form.SERVICE_DONE_ODOMETER)}
            />
            <ViewField
              label="Serviced By"
              value={form.SERVICED_BY_EMP_ID ? servicedBy?.EMP_NAME : ""}
            />
            <ViewField label="Service Cost" value={money(form.SERVICE_COST)} />
            <ViewField
              label="Next Service Due Km"
              value={odo(form.NEXT_SERVICE_DUE_KM)}
            />
            <ViewField
              label="Next Service Due Date"
              value={form.NEXT_SERVICE_DUE_DATE ? fmtDate(form.NEXT_SERVICE_DUE_DATE) : ""}
            />
            <ViewField
              label="Work Done"
              value={form.WORK_DONE}
              className="sm:col-span-2"
            />
            <ViewField
              label="Service Remarks"
              value={form.SERVICE_REMARKS}
              className="sm:col-span-2 lg:col-span-4"
            />
          </div>
        </section>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 pt-2 sm:grid-cols-3">
        {["Driver Signature", "Service Technician", "Authorized Signature"].map(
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
  );
}

function ApprovalDialog({
  open,
  action,
  jcNo,
  remarks,
  onRemarksChange,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  action: "approve" | "reject";
  jcNo: string;
  remarks: string;
  onRemarksChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {action === "reject" ? "Reject job card?" : "Approve job card?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {action === "reject"
              ? `Give a reason for rejecting ${jcNo}. The owner can update and resubmit.`
              : `Approve ${jcNo}? Service can then be completed.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="py-1">
          <Label className="text-xs">
            {action === "reject" ? "Rejection reason *" : "Remarks (optional)"}
          </Label>
          <Textarea
            value={remarks}
            onChange={(e) => onRemarksChange(e.target.value)}
            className="mt-1 min-h-[70px] text-xs"
            placeholder={
              action === "reject"
                ? "Why is this job card rejected?"
                : "Optional approval remarks"
            }
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            onClick={onConfirm}
            disabled={busy}
            variant={action === "reject" ? "destructive" : "default"}
          >
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            {action === "reject" ? "Reject" : "Approve"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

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
  jcNo: "",
  JC_DATE: todayInput(),
  REPORTED_TIME: nowDateTimeInput(),
  TRUCK_ID: "",
  TRUCK_NO: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  ODOMETER: "",
  SERVICE_TYPE_ID: "",
  PROBLEM: "",
  REMARKS: "",
  STATUS_ENTRY: "DR",
  SERVICE_DONE_DATE: nowDateTimeInput(),
  SERVICE_DONE_ODOMETER: "",
  WORK_DONE: "",
  SERVICED_BY_EMP_ID: "",
  SERVICE_COST: "",
  NEXT_SERVICE_DUE_KM: "",
  NEXT_SERVICE_DUE_DATE: "",
  SERVICE_REMARKS: "",
  SECTION_HEAD_RESPONSE_PERSON_EMP_ID: "",
  SECTION_HEAD_RESPONSE_DATE: "",
  SECTION_HEAD_RESPONSE_STATUS: "",
  SECTION_HEAD_RESPONSE_REMARKS: "",
  FINAL_RESPONSE_PERSON: "",
  FINAL_RESPONSE_DATE: "",
  FINAL_RESPONSE_STATUS: "",
  FINAL_RESPONSE_REMARKS: "",
});

const fromHdr = (hdr: any): Record<string, any> => ({
  jcNo: hdr?.JC_NO || hdr?.jcNo || "",
  JC_DATE: toDateInput(hdr?.JC_DATE),
  REPORTED_TIME: toDateTimeInput(hdr?.REPORTED_TIME),
  TRUCK_ID: hdr?.TRUCK_ID ? String(hdr.TRUCK_ID) : "",
  TRUCK_NO: hdr?.TRUCK_NO || "",
  DRIVER_EMP_ID: hdr?.DRIVER_EMP_ID ? String(hdr.DRIVER_EMP_ID) : "",
  DRIVER_NAME: hdr?.DRIVER_NAME || hdr?.DRIVER_FULL_NAME || "",
  DRIVER_PHONE: hdr?.DRIVER_PHONE || "",
  ODOMETER: hdr?.ODOMETER ?? "",
  SERVICE_TYPE_ID: hdr?.SERVICE_TYPE_ID ? String(hdr.SERVICE_TYPE_ID) : "",
  PROBLEM: hdr?.PROBLEM || "",
  REMARKS: hdr?.REMARKS || "",
  STATUS_ENTRY: hdr?.STATUS_ENTRY || "DR",
  SERVICE_DONE_DATE: toDateTimeInput(hdr?.SERVICE_DONE_DATE) || nowDateTimeInput(),
  SERVICE_DONE_ODOMETER: hdr?.SERVICE_DONE_ODOMETER ?? "",
  WORK_DONE: hdr?.WORK_DONE || "",
  SERVICED_BY_EMP_ID: hdr?.SERVICED_BY_EMP_ID ? String(hdr.SERVICED_BY_EMP_ID) : "",
  SERVICE_COST: hdr?.SERVICE_COST ?? "",
  NEXT_SERVICE_DUE_KM: hdr?.NEXT_SERVICE_DUE_KM ?? "",
  NEXT_SERVICE_DUE_DATE: toDateInput(hdr?.NEXT_SERVICE_DUE_DATE),
  SERVICE_REMARKS: hdr?.SERVICE_REMARKS || "",
  SECTION_HEAD_RESPONSE_PERSON_EMP_ID:
    hdr?.SECTION_HEAD_RESPONSE_PERSON_EMP_ID != null
      ? String(hdr.SECTION_HEAD_RESPONSE_PERSON_EMP_ID)
      : "",
  SECTION_HEAD_RESPONSE_DATE: toDateTimeInput(hdr?.SECTION_HEAD_RESPONSE_DATE),
  SECTION_HEAD_RESPONSE_STATUS: hdr?.SECTION_HEAD_RESPONSE_STATUS || "",
  SECTION_HEAD_RESPONSE_REMARKS: hdr?.SECTION_HEAD_RESPONSE_REMARKS || "",
  FINAL_RESPONSE_PERSON: hdr?.FINAL_RESPONSE_PERSON || "",
  FINAL_RESPONSE_DATE: toDateTimeInput(hdr?.FINAL_RESPONSE_DATE),
  FINAL_RESPONSE_STATUS: hdr?.FINAL_RESPONSE_STATUS || "",
  FINAL_RESPONSE_REMARKS: hdr?.FINAL_RESPONSE_REMARKS || "",
});

interface LineRow {
  key: string;
  JC_DTL_ID?: number;
  LINE_NO?: number;
  PRODUCT_NAME: string;
  PRODUCT_AMOUNT: string;
  OLD_SERIAL_NO: string;
  NEW_SERIAL_NO: string;
  CHANGED_BY_EMP_ID: number | "";
  CHANGED_BY_NAME?: string;
  CHANGED_DATE: string;
  REASON: string;
  REMARKS: string;
}

/* ------------------------------------------------------------------ */
/* product change grid                                                */
/* ------------------------------------------------------------------ */

function ProductChangeGrid({
  lines,
  setLines,
  employees,
  installed,
  changedByEmpId,
  changedByName,
  disabled,
  onRemoveSaved,
}: {
  lines: LineRow[];
  setLines: (lines: LineRow[]) => void;
  employees: any[];
  installed: any[];
  changedByEmpId: number | null;
  changedByName: string;
  disabled: boolean;
  onRemoveSaved: (id: number) => void;
}) {
  const { toast } = useToast();
  const emptyDraft = {
    PRODUCT_NAME: "",
    PRODUCT_AMOUNT: "",
    OLD_SERIAL_NO: "",
    NEW_SERIAL_NO: "",
    CHANGED_DATE: nowDateTimeInput(),
    REASON: "",
    REMARKS: "",
  };
  const [draft, setDraft] = useState(emptyDraft);
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const employeeOf = useCallback(
    (id: any) => employees.find((e) => String(e.EMP_ID) === String(id)),
    [employees]
  );

  const resetDraft = () => {
    setDraft({ ...emptyDraft, CHANGED_DATE: nowDateTimeInput() });
    setEditingKey(null);
  };

  const setDraftKey = (key: string, value: any) =>
    setDraft((d) => ({ ...d, [key]: value }));

  /* The replaced part is typed freely.  If the typed name matches a part
     already installed on this truck, offer its serial as the old serial. */
  const handleProductName = (value: string) => {
    const ledger = installed.find(
      (l) =>
        String(l.PRODUCT_NAME || "").trim().toLowerCase() ===
        value.trim().toLowerCase()
    );
    setDraft((d) => ({
      ...d,
      PRODUCT_NAME: value,
      OLD_SERIAL_NO: d.OLD_SERIAL_NO || ledger?.SERIAL_NO || "",
    }));
  };

  const handleSaveLine = () => {
    if (!draft.PRODUCT_NAME.trim()) {
      toast({ title: "Product is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    const amount = numOrNull(draft.PRODUCT_AMOUNT);
    if (amount !== null && amount < 0) {
      toast({ title: "Product amount cannot be negative", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (!draft.OLD_SERIAL_NO.trim() && !draft.NEW_SERIAL_NO.trim()) {
      toast({ title: "Old or new serial number is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (!draft.CHANGED_DATE) {
      toast({ title: "Changed date & time is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }

    const existing = editingKey ? lines.find((l) => l.key === editingKey) : null;
    const employee = employeeOf(changedByEmpId);

    const row: LineRow = {
      key: existing?.key || nextLineKey(),
      JC_DTL_ID: existing?.JC_DTL_ID,
      LINE_NO: existing?.LINE_NO,
      PRODUCT_NAME: draft.PRODUCT_NAME.trim(),
      PRODUCT_AMOUNT: draft.PRODUCT_AMOUNT.trim(),
      OLD_SERIAL_NO: draft.OLD_SERIAL_NO.trim(),
      NEW_SERIAL_NO: draft.NEW_SERIAL_NO.trim(),
      CHANGED_BY_EMP_ID: changedByEmpId ?? "",
      CHANGED_BY_NAME: changedByName || employee?.EMP_NAME || "",
      CHANGED_DATE: draft.CHANGED_DATE,
      REASON: draft.REASON.trim(),
      REMARKS: draft.REMARKS.trim(),
    };

    if (existing) {
      setLines(lines.map((l) => (l.key === existing.key ? row : l)));
    } else {
      setLines([...lines, row]);
    }
    resetDraft();
  };

  const handleEdit = (line: LineRow) => {
    setEditingKey(line.key);
    setDraft({
      PRODUCT_NAME: line.PRODUCT_NAME,
      PRODUCT_AMOUNT: line.PRODUCT_AMOUNT,
      OLD_SERIAL_NO: line.OLD_SERIAL_NO,
      NEW_SERIAL_NO: line.NEW_SERIAL_NO,
      CHANGED_DATE: toDateTimeInput(line.CHANGED_DATE),
      REASON: line.REASON,
      REMARKS: line.REMARKS,
    });
  };

  const handleRemove = (line: LineRow) => {
    if (line.JC_DTL_ID) onRemoveSaved(line.JC_DTL_ID);
    setLines(lines.filter((l) => l.key !== line.key));
    if (editingKey === line.key) resetDraft();
  };

  const partsTotal = lines.reduce(
    (sum, l) => sum + (numOrNull(l.PRODUCT_AMOUNT) || 0),
    0
  );

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="w-10 p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">#</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Product / Part</th>
              <th className="p-2 text-right text-[10px] font-semibold uppercase text-muted-foreground">Amount</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Old Serial</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">New Serial</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Changed By</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Changed Date</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Reason</th>
              <th className="w-20 p-2 text-right text-[10px] font-semibold uppercase text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-6 text-center text-xs text-muted-foreground">
                  No product changes recorded. Add a line when a part is replaced.
                </td>
              </tr>
            ) : (
              lines.map((line, idx) => (
                <tr key={line.key} className="border-b last:border-0">
                  <td className="p-2 text-xs">{idx + 1}</td>
                  <td className="p-2">{line.PRODUCT_NAME || "—"}</td>
                  <td className="p-2 text-right text-xs tabular-nums">{money(line.PRODUCT_AMOUNT)}</td>
                  <td className="p-2 font-mono text-xs">{line.OLD_SERIAL_NO || "—"}</td>
                  <td className="p-2 font-mono text-xs">{line.NEW_SERIAL_NO || "—"}</td>
                  <td className="p-2 text-xs">{line.CHANGED_BY_NAME || employeeOf(line.CHANGED_BY_EMP_ID)?.EMP_NAME || "—"}</td>
                  <td className="p-2 text-xs">{fmtDT(line.CHANGED_DATE)}</td>
                  <td className="p-2 text-xs">{line.REASON || line.REMARKS || "—"}</td>
                  <td className="p-2">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleEdit(line)}
                        disabled={disabled}
                        className="rounded p-1.5 hover:bg-muted disabled:opacity-40"
                        title="Edit line"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(line)}
                        disabled={disabled}
                        className="rounded p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-40"
                        title="Remove line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/30">
              <td colSpan={2} className="p-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Parts Total
              </td>
              <td className="p-2 text-right text-xs font-bold tabular-nums">{money(partsTotal)}</td>
              <td colSpan={6} />
            </tr>
          </tfoot>
        </table>
      </div>

      {!disabled && (
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Package className="h-4 w-4" />
            {editingKey ? "Edit product change" : "Add product change"}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <Label className="text-xs">Product / Part Name *</Label>
              <Input
                value={draft.PRODUCT_NAME}
                onChange={(e) => handleProductName(e.target.value)}
                className="h-9 text-xs"
                placeholder="Type the part replaced, e.g. Clutch plate"
              />
            </div>
            <div>
              <Label className="text-xs">Amount</Label>
              <Input
                type="number"
                min={0}
                value={draft.PRODUCT_AMOUNT}
                onChange={(e) => setDraftKey("PRODUCT_AMOUNT", e.target.value)}
                className="h-9 text-xs"
                placeholder="0.00"
              />
            </div>
            <div>
              <Label className="text-xs">Old Serial No</Label>
              <Input
                value={draft.OLD_SERIAL_NO}
                onChange={(e) => setDraftKey("OLD_SERIAL_NO", e.target.value)}
                className="h-9 text-xs font-mono"
                placeholder="Old serial"
              />
            </div>
            <div>
              <Label className="text-xs">New Serial No</Label>
              <Input
                value={draft.NEW_SERIAL_NO}
                onChange={(e) => setDraftKey("NEW_SERIAL_NO", e.target.value)}
                className="h-9 text-xs font-mono"
                placeholder="New serial"
              />
            </div>
            <div>
              <Label className="text-xs">Changed By</Label>
              <div
                className="flex h-9 items-center gap-1.5 rounded-md border bg-muted/50 px-2 text-xs text-muted-foreground"
                title="Taken from the logged-in user and cannot be changed"
              >
                <Lock className="h-3 w-3 shrink-0" />
                <span className="truncate">{changedByName || "—"}</span>
              </div>
            </div>
            <div>
              <Label className="text-xs">Changed Date & Time *</Label>
              <Input
                type="datetime-local"
                value={draft.CHANGED_DATE}
                onChange={(e) => setDraftKey("CHANGED_DATE", e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Reason</Label>
              <Input
                value={draft.REASON}
                onChange={(e) => setDraftKey("REASON", e.target.value)}
                className="h-9 text-xs"
                placeholder="Why was it replaced?"
              />
            </div>
            <div className="md:col-span-3">
              <Label className="text-xs">Remarks</Label>
              <Input
                value={draft.REMARKS}
                onChange={(e) => setDraftKey("REMARKS", e.target.value)}
                className="h-9 text-xs"
                placeholder="Additional notes"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            {editingKey && (
              <Button type="button" variant="outline" size="sm" onClick={resetDraft}>
                Cancel
              </Button>
            )}
            <Button type="button" size="sm" onClick={handleSaveLine}>
              {editingKey ? "Update Line" : "Add Line"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* page                                                               */
/* ------------------------------------------------------------------ */

export default function TruckServicePage() {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const linkPagesId = useLinkPagesId();

  const { items, loading } = useAppSelector((s: any) => s.truckService);
  const authUser = useAppSelector((s: any) => s.auth.user);
  const role = String(authUser?.role || "").toLowerCase();
  const isApprover = ["admin", "manager", "super admin", "super admin 02"].includes(role);

  /* The product-change line is stamped with the logged-in user; it is shown
     read-only so the changer can never be picked manually. */
  const sessionEmpId =
    authUser?.employee?.empId !== null && authUser?.employee?.empId !== undefined
      ? Number(authUser.employee.empId)
      : null;
  const sessionEmpName = String(
    authUser?.employee?.empName || authUser?.loginName || ""
  ).trim();

  const [mode, setMode] = useState<"list" | "form">("list");
  const [viewOnly, setViewOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [form, setForm] = useState<Record<string, any>>(emptyForm());
  const [lines, setLines] = useState<LineRow[]>([]);
  const [deletedLineIds, setDeletedLineIds] = useState<number[]>([]);
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [approvalTarget, setApprovalTarget] = useState<
    { jcNo: string; action: "approve" | "reject" } | null
  >(null);
  const [listRemarks, setListRemarks] = useState("");
  const [approvalBusy, setApprovalBusy] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [truckFilter, setTruckFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);

  const { data: truckRows, refetch: refetchTrucks } = useApiQuery(
    "truck-service-trucks",
    () => fetchList(`${API_URL}/truck-service/truck-options`)
  );
  const { data: employeeRows } = useApiQuery("truck-service-employees", () =>
    fetchList(`${API_URL}/truck-service/employee-options`)
  );
  const { data: serviceTypeRows } = useApiQuery("truck-service-types", () =>
    fetchList(`${API_URL}/truck-service/service-types`)
  );
  const { data: installedRows } = useApiQuery(
    ["truck-service-installed", form.TRUCK_ID],
    () =>
      fetchList(
        `${API_URL}/truck-service/installed-products?truckId=${encodeURIComponent(
          String(form.TRUCK_ID)
        )}`
      ),
    { enabled: Boolean(form.TRUCK_ID) }
  );

  const trucks = useMemo(() => (truckRows || []) as any[], [truckRows]);
  const employees = useMemo(() => (employeeRows || []) as any[], [employeeRows]);
  const serviceTypes = useMemo(() => (serviceTypeRows || []) as any[], [serviceTypeRows]);
  const installed = useMemo(() => (installedRows || []) as any[], [installedRows]);

  const reloadList = useCallback(() => {
    dispatch(fetchTruckServiceJobCards({}));
  }, [dispatch]);

  useEffect(() => {
    reloadList();
  }, [reloadList]);

  const status = statusOf(form.STATUS_ENTRY);
  const isEditable = status === "DR" || status === "RJ";
  const headerReadOnly = viewOnly || !isEditable;
  const canComplete = !viewOnly && status === "AP";
  const completionReadOnly = !canComplete;
  const canPrint = Boolean(form.jcNo);

  /* Service is always completed by the logged-in user. Show that name while
     completing; for a completed card show whoever actually serviced it. */
  const completionServicedByName = canComplete
    ? sessionEmpName
    : form.SERVICED_BY_EMP_ID
      ? employees.find(
          (e) => String(e.EMP_ID) === String(form.SERVICED_BY_EMP_ID)
        )?.EMP_NAME || `EMP ${form.SERVICED_BY_EMP_ID}`
      : "";

  const setFormKey = (key: string, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));

  const addDeletedLineId = (id: number) =>
    setDeletedLineIds((ids) => (ids.includes(id) ? ids : [...ids, id]));

  const loadJobCard = async (jcNo: string) => {
    setFormLoading(true);
    try {
      const hdr = await dispatch(fetchTruckServiceJobCardHdr(jcNo)).unwrap();
      const dtls = await dispatch(fetchTruckServiceJobCardDtls(jcNo)).unwrap();
      setForm(fromHdr(hdr));
      setLines(
        (dtls || []).map((d: TruckServiceJobCardDtl) => ({
          key: `saved-${d.JC_DTL_ID || d.id || d.LINE_NO}`,
          JC_DTL_ID: d.JC_DTL_ID || d.id,
          LINE_NO: d.LINE_NO,
          PRODUCT_NAME: d.PRODUCT_NAME || "",
          PRODUCT_AMOUNT:
            d.PRODUCT_AMOUNT === null || d.PRODUCT_AMOUNT === undefined
              ? ""
              : String(d.PRODUCT_AMOUNT),
          OLD_SERIAL_NO: d.OLD_SERIAL_NO || "",
          NEW_SERIAL_NO: d.NEW_SERIAL_NO || "",
          CHANGED_BY_EMP_ID: d.CHANGED_BY_EMP_ID ? Number(d.CHANGED_BY_EMP_ID) : "",
          CHANGED_BY_NAME: d.CHANGED_BY_NAME || "",
          CHANGED_DATE: toDateTimeInput(d.CHANGED_DATE),
          REASON: d.REASON || "",
          REMARKS: d.REMARKS || "",
        }))
      );
      setDeletedLineIds([]);
      setApprovalRemarks("");
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to load job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setFormLoading(false);
    }
  };

  const openAdd = () => {
    refetchTrucks();
    setViewOnly(false);
    setForm(emptyForm());
    setLines([]);
    setDeletedLineIds([]);
    setApprovalRemarks("");
    setMode("form");
  };

  const openJobCard = async (item: any, readOnlyView: boolean) => {
    refetchTrucks();
    const jcNo = item.jcNo || item.JC_NO;
    setViewOnly(readOnlyView);
    setMode("form");
    await loadJobCard(jcNo);
  };

  const handleTruckChange = (value: string) => {
    const truck = trucks.find((t) => String(t.TRUCK_ID) === value);
    setForm((f) => ({
      ...f,
      TRUCK_ID: value,
      TRUCK_NO: truck?.TRUCK_NO || "",
      DRIVER_EMP_ID: truck?.DRIVER_EMP_ID ? String(truck.DRIVER_EMP_ID) : "",
      DRIVER_NAME: truck?.DRIVER_NAME || "",
      DRIVER_PHONE: truck?.DRIVER_PHONE || "",
      ODOMETER:
        f.ODOMETER === "" || f.ODOMETER === null || f.ODOMETER === undefined
          ? truck?.LAST_ODOMETER ?? ""
          : f.ODOMETER,
    }));
  };

  const validateHeader = (): string | null => {
    if (!form.TRUCK_ID) return "Truck is required";
    if (!String(form.PROBLEM || "").trim()) return "Problem / complaint is required";
    const odo = numOrNull(form.ODOMETER);
    if (odo !== null && odo < 0) return "Odometer cannot be negative";
    return null;
  };

  const validateLines = (): string | null => {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.PRODUCT_NAME.trim()) return `Product is required on line ${i + 1}`;
      const amount = numOrNull(l.PRODUCT_AMOUNT);
      if (amount !== null && amount < 0) {
        return `Amount cannot be negative on line ${i + 1}`;
      }
      if (!l.OLD_SERIAL_NO && !l.NEW_SERIAL_NO) {
        return `Old or new serial number is required on line ${i + 1}`;
      }
      if (!l.CHANGED_DATE) return `Changed date is required on line ${i + 1}`;
    }
    return null;
  };

  const buildHeaderPayload = () => ({
    JC_NO: form.jcNo || undefined,
    JC_DATE: form.JC_DATE || null,
    REPORTED_TIME: form.REPORTED_TIME || null,
    TRUCK_ID: form.TRUCK_ID ? Number(form.TRUCK_ID) : null,
    DRIVER_EMP_ID: form.DRIVER_EMP_ID ? Number(form.DRIVER_EMP_ID) : null,
    DRIVER_NAME: form.DRIVER_NAME || null,
    DRIVER_PHONE: form.DRIVER_PHONE || null,
    ODOMETER: form.ODOMETER === "" ? null : form.ODOMETER,
    SERVICE_TYPE_ID: form.SERVICE_TYPE_ID ? Number(form.SERVICE_TYPE_ID) : null,
    PROBLEM: form.PROBLEM?.trim() || null,
    REMARKS: form.REMARKS?.trim() || null,
    LINK_ID: linkPagesId,
  });

  const persistJobCard = async (): Promise<string> => {
    const invalid = validateHeader() || validateLines();
    if (invalid) throw new Error(invalid);

    const payload = buildHeaderPayload();
    let jcNo = form.jcNo || "";

    if (!jcNo) {
      const result = await dispatch(addTruckServiceJobCard(payload as any)).unwrap();
      jcNo = result?.jcNo || result?.data || "";
      if (!jcNo) throw new Error("Job Card number was not returned by the server");
      setForm((f) => ({ ...f, jcNo }));
    } else {
      await dispatch(
        updateTruckServiceJobCard({ ...payload, JC_NO: jcNo } as any)
      ).unwrap();
    }

    for (const id of deletedLineIds) {
      await dispatch(deleteTruckServiceJobCardDtl(id)).unwrap();
    }

    for (const line of lines) {
      const linePayload: TruckServiceJobCardDtl = {
        JC_NO: jcNo,
        JC_DTL_ID: line.JC_DTL_ID,
        LINE_NO: line.LINE_NO,
        PRODUCT_NAME: line.PRODUCT_NAME,
        PRODUCT_AMOUNT:
          line.PRODUCT_AMOUNT === "" ? null : line.PRODUCT_AMOUNT,
        OLD_SERIAL_NO: line.OLD_SERIAL_NO || null,
        NEW_SERIAL_NO: line.NEW_SERIAL_NO || null,
        /* Changed by is stamped by the server from the logged-in session. */
        CHANGED_DATE: line.CHANGED_DATE || null,
        REASON: line.REASON || null,
        REMARKS: line.REMARKS || null,
        LINK_ID: linkPagesId,
      };
      if (line.JC_DTL_ID) {
        await dispatch(updateTruckServiceJobCardDtl(linePayload)).unwrap();
      } else {
        await dispatch(addTruckServiceJobCardDtl(linePayload)).unwrap();
      }
    }

    return jcNo;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const jcNo = await persistJobCard();
      await loadJobCard(jcNo);
      reloadList();
      toast({ title: "Job card saved as Draft", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to save job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const jcNo = await persistJobCard();
      await dispatch(submitTruckServiceJobCard(jcNo)).unwrap();
      setViewOnly(true);
      await loadJobCard(jcNo);
      reloadList();
      toast({
        title: "Job card submitted for approval",
        description: isApprover ? "Approve it from this screen." : "Waiting for Admin / Manager approval.",
        duration: DEFAULT_TOAST_DURATION,
      });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to submit job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!form.jcNo) return;
    setSaving(true);
    try {
      await dispatch(
        approveTruckServiceJobCard({ jcNo: form.jcNo, remarks: approvalRemarks })
      ).unwrap();
      await loadJobCard(form.jcNo);
      reloadList();
      toast({ title: "Job card approved", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to approve job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!form.jcNo) return;
    if (!approvalRemarks.trim()) {
      toast({ title: "Rejection reason is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    setSaving(true);
    try {
      await dispatch(
        rejectTruckServiceJobCard({ jcNo: form.jcNo, remarks: approvalRemarks.trim() })
      ).unwrap();
      await loadJobCard(form.jcNo);
      reloadList();
      toast({ title: "Job card rejected", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to reject job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  /* Approve / reject straight from the list or the read-only view. */
  const openApproval = (jcNo: string | undefined, action: "approve" | "reject") => {
    if (!jcNo) return;
    setListRemarks("");
    setApprovalTarget({ jcNo, action });
  };

  const confirmApproval = async () => {
    if (!approvalTarget) return;
    const { jcNo, action } = approvalTarget;
    if (action === "reject" && !listRemarks.trim()) {
      toast({
        title: "Rejection reason is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    setApprovalBusy(true);
    try {
      if (action === "approve") {
        await dispatch(
          approveTruckServiceJobCard({ jcNo, remarks: listRemarks.trim() })
        ).unwrap();
      } else {
        await dispatch(
          rejectTruckServiceJobCard({ jcNo, remarks: listRemarks.trim() })
        ).unwrap();
      }
      toast({
        title: action === "approve" ? "Job card approved" : "Job card rejected",
        duration: DEFAULT_TOAST_DURATION,
      });
      setApprovalTarget(null);
      setListRemarks("");
      reloadList();
      if (form.jcNo === jcNo) await loadJobCard(jcNo);
    } catch (e: any) {
      toast({
        title:
          typeof e === "string"
            ? e
            : e?.message ||
              (action === "approve"
                ? "Failed to approve job card"
                : "Failed to reject job card"),
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleComplete = async () => {
    if (!form.jcNo) return;
    if (!form.SERVICE_DONE_DATE) {
      toast({ title: "Service date is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (numOrNull(form.SERVICE_DONE_ODOMETER) === null) {
      toast({ title: "Service odometer is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (!String(form.WORK_DONE || "").trim()) {
      toast({ title: "Work done is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    const servicedById =
      sessionEmpId ??
      (form.SERVICED_BY_EMP_ID ? Number(form.SERVICED_BY_EMP_ID) : null);
    if (!servicedById) {
      toast({ title: "Serviced by is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }

    setSaving(true);
    try {
      await dispatch(
        completeTruckServiceJobCard({
          jcNo: form.jcNo,
          data: {
            SERVICE_DONE_DATE: form.SERVICE_DONE_DATE,
            SERVICE_DONE_ODOMETER: form.SERVICE_DONE_ODOMETER,
            WORK_DONE: form.WORK_DONE,
            SERVICED_BY_EMP_ID: servicedById,
            SERVICE_COST: form.SERVICE_COST || null,
            NEXT_SERVICE_DUE_KM: form.NEXT_SERVICE_DUE_KM || null,
            NEXT_SERVICE_DUE_DATE: form.NEXT_SERVICE_DUE_DATE || null,
            SERVICE_REMARKS: form.SERVICE_REMARKS || null,
          },
        })
      ).unwrap();
      setViewOnly(true);
      await loadJobCard(form.jcNo);
      reloadList();
      toast({
        title: "Service completed",
        description: "Product serial ledger updated.",
        duration: DEFAULT_TOAST_DURATION,
      });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to complete service",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const jcNo = deleteTarget.jcNo || deleteTarget.JC_NO;
    try {
      await dispatch(deleteTruckServiceJobCard(jcNo)).unwrap();
      setDeleteTarget(null);
      reloadList();
      toast({ title: "Job card deleted", duration: DEFAULT_TOAST_DURATION });
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to delete job card",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || []).filter((item: any) => {
      const itemStatus = statusOf(item.STATUS_ENTRY);
      if (statusFilter !== "ALL" && itemStatus !== statusFilter) return false;
      if (truckFilter !== "ALL" && String(item.TRUCK_ID) !== truckFilter) return false;

      const jcDate = toDateInput(item.JC_DATE);
      if (fromDate && jcDate && jcDate < fromDate) return false;
      if (toDate && jcDate && jcDate > toDate) return false;

      if (!q) return true;
      const haystack = [
        item.JC_NO,
        item.TRUCK_NO,
        item.DRIVER_FULL_NAME,
        item.DRIVER_NAME,
        item.PROBLEM,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, search, statusFilter, truckFilter, fromDate, toDate]);

  const effectivePageSize: number | "ALL" =
    pageSize === "ALL" ? "ALL" : pageSize > filtered.length ? "ALL" : pageSize;
  const totalPages =
    effectivePageSize === "ALL" ? 1 : Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const paginated = useMemo(() => {
    if (effectivePageSize === "ALL") return filtered;
    const start = (currentPage - 1) * effectivePageSize;
    return filtered.slice(start, start + effectivePageSize);
  }, [filtered, currentPage, effectivePageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, truckFilter, fromDate, toDate, pageSize]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { ALL: items.length, DR: 0, PA: 0, AP: 0, RJ: 0, CL: 0 };
    for (const item of items) {
      const s = statusOf(item.STATUS_ENTRY);
      result[s] = (result[s] || 0) + 1;
    }
    return result;
  }, [items]);

  /* ------------------------------- LIST ------------------------------- */
  if (mode === "list") {
    return (
      <div>
        <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Truck Service</h1>
            <p className="text-sm text-muted-foreground">
              Job cards, product replacements and approval-gated service completion
            </p>
          </div>
          <Button onClick={openAdd} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" /> Add Job Card
          </Button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { key: "ALL", label: "All Job Cards", icon: ClipboardList },
            { key: "DR", label: "Draft", icon: Pencil },
            { key: "PA", label: "Pending Approval", icon: CalendarDays },
            { key: "AP", label: "Approved", icon: CheckCircle2 },
            { key: "CL", label: "Completed", icon: Wrench },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-xl border p-3 text-left transition-colors hover:bg-muted/40 ${
                statusFilter === key ? "border-primary bg-primary/5" : "bg-card"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {label}
                </span>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-1 text-xl font-bold">{counts[key] ?? 0}</p>
            </button>
          ))}
        </div>

        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search JC No, truck, driver or problem..."
                className="h-9 pl-9 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="DR">Draft</SelectItem>
                <SelectItem value="PA">Pending Approval</SelectItem>
                <SelectItem value="AP">Approved</SelectItem>
                <SelectItem value="RJ">Rejected</SelectItem>
                <SelectItem value="CL">Completed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={truckFilter} onValueChange={setTruckFilter}>
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue placeholder="All Trucks" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Trucks</SelectItem>
                {trucks.map((t) => (
                  <SelectItem key={t.TRUCK_ID} value={String(t.TRUCK_ID)}>
                    {t.TRUCK_NO}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 w-36 text-xs" title="From date" />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 w-36 text-xs" title="To date" />
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(v === "ALL" ? "ALL" : Number(v))}>
              <SelectTrigger className="h-9 w-24 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((s) => (
                  <SelectItem key={String(s)} value={String(s)}>
                    {s === "ALL" ? "All" : `${s} / page`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="space-y-3 p-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-4 w-4" />
                  {[...Array(8)].map((_, j) => (
                    <Skeleton key={j} className="h-4 flex-1" />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="w-32 p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Actions</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">JC No</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Date</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Truck</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Driver</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Problem</th>
                    <th className="p-3 text-center text-xs font-semibold uppercase text-muted-foreground">Parts</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Status</th>
                    <th className="p-3 text-left text-xs font-semibold uppercase text-muted-foreground">Service Done</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-muted-foreground">
                        No job cards found
                      </td>
                    </tr>
                  ) : (
                    paginated.map((item: TruckServiceGridData, idx: number) => {
                      const s = statusOf(item.STATUS_ENTRY);
                      const editable = s === "DR" || s === "RJ";
                      return (
                        <tr key={item.id || item.JC_NO || idx} className="border-b transition-colors last:border-0 hover:bg-muted/30">
                          <td className="p-3">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => openJobCard(item, true)}
                                className="rounded p-1.5 hover:bg-muted"
                                title="View job card"
                              >
                                <Eye className="h-4 w-4 text-muted-foreground" />
                              </button>
                              {s === "PA" && isApprover && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openApproval(item.JC_NO, "approve")}
                                    className="rounded p-1.5 hover:bg-emerald-50"
                                    title="Approve job card"
                                  >
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openApproval(item.JC_NO, "reject")}
                                    className="rounded p-1.5 hover:bg-rose-50"
                                    title="Reject job card"
                                  >
                                    <XCircle className="h-4 w-4 text-rose-600" />
                                  </button>
                                </>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => openJobCard(item, false)}
                                  className="rounded p-1.5 hover:bg-muted"
                                  title="Edit job card"
                                >
                                  <Pencil className="h-4 w-4 text-muted-foreground" />
                                </button>
                              )}
                              {s === "AP" && (
                                <button
                                  type="button"
                                  onClick={() => openJobCard(item, false)}
                                  className="rounded p-1.5 hover:bg-muted"
                                  title="Complete service"
                                >
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                </button>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                                  title="Delete job card"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="p-3 font-medium">{item.JC_NO}</td>
                          <td className="p-3 text-xs">{fmtDate(item.JC_DATE)}</td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                              {item.TRUCK_NO || "—"}
                            </div>
                          </td>
                          <td className="p-3 text-xs">
                            {item.DRIVER_FULL_NAME || item.DRIVER_NAME || "—"}
                            {item.DRIVER_PHONE ? (
                              <span className="block text-[10px] text-muted-foreground">{item.DRIVER_PHONE}</span>
                            ) : null}
                          </td>
                          <td className="max-w-[260px] truncate p-3 text-xs" title={item.PROBLEM || ""}>
                            {item.PROBLEM || "—"}
                          </td>
                          <td className="p-3 text-center text-xs font-semibold">{item.PRODUCT_LINE_COUNT ?? 0}</td>
                          <td className="p-3"><StatusPill entry={item.STATUS_ENTRY} /></td>
                          <td className="p-3 text-xs">
                            {item.SERVICE_DONE_DATE ? (
                              <>
                                <span className="block">{fmtDate(item.SERVICE_DONE_DATE)}</span>
                                <span className="block text-[10px] text-muted-foreground">
                                  {item.SERVICED_BY_NAME || `EMP ${item.SERVICED_BY_EMP_ID || ""}`}
                                </span>
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col items-center justify-between gap-2 border-t p-3 text-xs text-muted-foreground sm:flex-row">
            <span>
              Showing {paginated.length} of {filtered.length} job cards
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <span className="px-2">
                  Page {currentPage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </div>

        <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete job card?</AlertDialogTitle>
              <AlertDialogDescription>
                {deleteTarget?.JC_NO || deleteTarget?.jcNo} will be deleted permanently along with its
                product changes. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <ApprovalDialog
          open={Boolean(approvalTarget)}
          action={approvalTarget?.action || "approve"}
          jcNo={approvalTarget?.jcNo || ""}
          remarks={listRemarks}
          onRemarksChange={setListRemarks}
          onCancel={() => {
            setApprovalTarget(null);
            setListRemarks("");
          }}
          onConfirm={confirmApproval}
          busy={approvalBusy}
        />
      </div>
    );
  }

  /* ------------------------------- VIEW ------------------------------- */
  if (viewOnly) {
    return (
      <div className="space-y-4">
        <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMode("list");
              reloadList();
            }}
            className="h-9"
          >
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <div className="flex gap-2">
            {status === "PA" && isApprover && (
              <>
                <Button
                  size="sm"
                  onClick={() => openApproval(form.jcNo, "approve")}
                  disabled={approvalBusy}
                  className="h-9"
                >
                  <CheckCircle2 className="mr-1 h-4 w-4" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => openApproval(form.jcNo, "reject")}
                  disabled={approvalBusy}
                  className="h-9"
                >
                  <XCircle className="mr-1 h-4 w-4" /> Reject
                </Button>
              </>
            )}
            {(status === "DR" || status === "RJ") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewOnly(false)}
                className="h-9"
              >
                <Pencil className="mr-1 h-4 w-4" /> Edit
              </Button>
            )}
            {status === "AP" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewOnly(false)}
                className="h-9"
              >
                <Wrench className="mr-1 h-4 w-4" /> Complete Service
              </Button>
            )}
            <Button size="sm" onClick={() => window.print()} className="h-9">
              <Printer className="mr-1 h-4 w-4" /> Print
            </Button>
          </div>
        </div>

        {formLoading && (
          <div className="no-print flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading job card...
          </div>
        )}

        <JobCardDocument
          form={form}
          lines={lines}
          trucks={trucks}
          serviceTypes={serviceTypes}
          employees={employees}
        />

        <ApprovalDialog
          open={Boolean(approvalTarget)}
          action={approvalTarget?.action || "approve"}
          jcNo={approvalTarget?.jcNo || ""}
          remarks={listRemarks}
          onRemarksChange={setListRemarks}
          onCancel={() => {
            setApprovalTarget(null);
            setListRemarks("");
          }}
          onConfirm={confirmApproval}
          busy={approvalBusy}
        />
      </div>
    );
  }

  /* ------------------------------- FORM ------------------------------- */
  return (
    <div className="space-y-6">
      <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

      <div className="no-print flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => { setMode("list"); reloadList(); }} className="h-9">
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">{form.jcNo || "New Job Card"}</h1>
              <StatusPill entry={form.STATUS_ENTRY} />
            </div>
            <p className="text-xs text-muted-foreground">
              {status === "CL"
                ? "Service completed and locked"
                : status === "PA"
                  ? isApprover
                    ? "Pending your approval. Approve or reject below."
                    : "Submitted and waiting for Admin / Manager approval."
                  : status === "AP"
                    ? "Approved. Record the service completion below."
                    : status === "RJ"
                      ? "Rejected. Update the details and resubmit."
                      : viewOnly
                        ? "Viewing job card (read only)"
                        : "Fill the job card, add product changes, then submit for approval."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 self-end sm:self-auto">
          {canPrint && (
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9">
              <Printer className="mr-1 h-4 w-4" /> Print
            </Button>
          )}
          {viewOnly && isEditable && (
            <Button variant="outline" size="sm" onClick={() => setViewOnly(false)} className="h-9">
              <Pencil className="mr-1 h-4 w-4" /> Edit
            </Button>
          )}
          {!viewOnly && isEditable && (
            <>
              <Button variant="outline" size="sm" onClick={handleSave} disabled={saving || formLoading} className="h-9">
                {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                Save Draft
              </Button>
              <Button size="sm" onClick={handleSubmit} disabled={saving || formLoading} className="h-9">
                {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
                Submit for Approval
              </Button>
            </>
          )}
          {canComplete && (
            <Button size="sm" onClick={handleComplete} disabled={saving || formLoading} className="h-9">
              {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
              Complete Service
            </Button>
          )}
        </div>
      </div>

      <div className="no-print space-y-6">
        {/* 1. job card details */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Job Card Details</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label className="text-xs">Truck *</Label>
              <Select
                value={form.TRUCK_ID ? String(form.TRUCK_ID) : ""}
                onValueChange={handleTruckChange}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select truck" />
                </SelectTrigger>
                <SelectContent>
                  {trucks.map((t) => (
                    <SelectItem key={t.TRUCK_ID} value={String(t.TRUCK_ID)}>
                      {t.TRUCK_NO}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">JC Date</Label>
              <Input
                type="date"
                value={form.JC_DATE}
                onChange={(e) => setFormKey("JC_DATE", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Reported Time</Label>
              <Input
                type="datetime-local"
                value={form.REPORTED_TIME}
                onChange={(e) => setFormKey("REPORTED_TIME", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Service Type</Label>
              <Select
                value={form.SERVICE_TYPE_ID ? String(form.SERVICE_TYPE_ID) : ""}
                onValueChange={(v) => setFormKey("SERVICE_TYPE_ID", v)}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {serviceTypes.map((t) => (
                    <SelectItem key={t.SERVICE_TYPE_ID} value={String(t.SERVICE_TYPE_ID)}>
                      {t.SERVICE_TYPE_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Driver Name</Label>
              <Input value={form.DRIVER_NAME || ""} readOnly disabled className="h-9 bg-muted/40 text-xs" placeholder="Auto from driver mapping" />
            </div>
            <div>
              <Label className="text-xs">Driver Mobile</Label>
              <Input value={form.DRIVER_PHONE || ""} readOnly disabled className="h-9 bg-muted/40 text-xs" placeholder="Auto from driver mapping" />
            </div>
            <div>
              <Label className="text-xs">Odometer (Km)</Label>
              <Input
                type="number"
                min={0}
                value={form.ODOMETER}
                onChange={(e) => setFormKey("ODOMETER", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
                placeholder="Reported km"
              />
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <div className="flex h-9 items-center">
                <StatusPill entry={form.STATUS_ENTRY} />
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="text-xs">Problem / Complaint *</Label>
              <Textarea
                value={form.PROBLEM || ""}
                onChange={(e) => setFormKey("PROBLEM", e.target.value)}
                disabled={headerReadOnly}
                placeholder="Describe the reported problem"
                className="min-h-[70px] text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <Label className="text-xs">Remarks</Label>
              <Textarea
                value={form.REMARKS || ""}
                onChange={(e) => setFormKey("REMARKS", e.target.value)}
                disabled={headerReadOnly}
                placeholder="Additional notes"
                className="min-h-[70px] text-xs"
              />
            </div>
          </div>
        </section>

        {/* 2. product changes */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wider">Product Changes</h2>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Serial numbers are posted to the truck parts ledger only after the service is completed.
            </p>
          </div>
          <ProductChangeGrid
            lines={lines}
            setLines={setLines}
            employees={employees}
            installed={installed}
            changedByEmpId={sessionEmpId}
            changedByName={sessionEmpName}
            disabled={headerReadOnly}
            onRemoveSaved={addDeletedLineId}
          />
        </section>

        {/* 3. approval */}
        {(status === "PA" || status === "AP" || status === "RJ" || status === "CL") && (
          <section className={`rounded-xl border p-4 shadow-sm sm:p-6 ${status === "RJ" ? "border-rose-200 bg-rose-50/40" : "bg-card"}`}>
            <div className="mb-3 flex items-center gap-2">
              {status === "RJ" ? (
                <XCircle className="h-4 w-4 text-rose-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              )}
              <h2 className="text-sm font-semibold uppercase tracking-wider">Approval</h2>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Approval Status</p>
                <p className="mt-1 font-semibold">{form.SECTION_HEAD_RESPONSE_STATUS || "Pending"}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                  {status === "RJ" ? "Rejected By" : "Approved By"}
                </p>
                <p className="mt-1 font-semibold">{form.FINAL_RESPONSE_PERSON || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Date</p>
                <p className="mt-1 font-semibold">{fmtDT(form.FINAL_RESPONSE_DATE || form.SECTION_HEAD_RESPONSE_DATE)}</p>
              </div>
              {(form.SECTION_HEAD_RESPONSE_REMARKS || form.FINAL_RESPONSE_REMARKS) && (
                <div className="sm:col-span-3">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">Remarks</p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {form.SECTION_HEAD_RESPONSE_REMARKS || form.FINAL_RESPONSE_REMARKS}
                  </p>
                </div>
              )}
            </div>

            {status === "PA" && (
              <div className="mt-4 border-t pt-4">
                {isApprover ? (
                  <>
                    <Label className="text-xs">Approval / Rejection Remarks</Label>
                    <Textarea
                      value={approvalRemarks}
                      onChange={(e) => setApprovalRemarks(e.target.value)}
                      placeholder="Required when rejecting. Optional when approving."
                      className="mt-1 min-h-[60px] text-xs"
                    />
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={handleApprove} disabled={saving}>
                        {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
                        Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={handleReject} disabled={saving}>
                        <XCircle className="mr-1 h-4 w-4" /> Reject
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Only Admin / Manager can approve this job card.</p>
                )}
              </div>
            )}
          </section>
        )}

        {/* 4. service completion */}
        {(status === "AP" || status === "CL") && (
          <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wider">Service Completion</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label className="text-xs">Service Date & Time *</Label>
                <Input
                  type="datetime-local"
                  value={form.SERVICE_DONE_DATE}
                  onChange={(e) => setFormKey("SERVICE_DONE_DATE", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Service Odometer (Km) *</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.SERVICE_DONE_ODOMETER}
                  onChange={(e) => setFormKey("SERVICE_DONE_ODOMETER", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Serviced By</Label>
                <div
                  className="flex h-9 items-center gap-1.5 rounded-md border bg-muted/50 px-2 text-xs text-muted-foreground"
                  title="Taken from the logged-in user and cannot be changed"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{completionServicedByName || "—"}</span>
                </div>
              </div>
              <div>
                <Label className="text-xs">Service Cost</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.SERVICE_COST}
                  onChange={(e) => setFormKey("SERVICE_COST", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label className="text-xs">Next Service Due Km</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.NEXT_SERVICE_DUE_KM}
                  onChange={(e) => setFormKey("NEXT_SERVICE_DUE_KM", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Next Service Due Date</Label>
                <Input
                  type="date"
                  value={form.NEXT_SERVICE_DUE_DATE}
                  onChange={(e) => setFormKey("NEXT_SERVICE_DUE_DATE", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Work Done *</Label>
                <Textarea
                  value={form.WORK_DONE || ""}
                  onChange={(e) => setFormKey("WORK_DONE", e.target.value)}
                  disabled={completionReadOnly}
                  placeholder="Describe the service carried out"
                  className="min-h-[70px] text-xs"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <Label className="text-xs">Service Remarks</Label>
                <Textarea
                  value={form.SERVICE_REMARKS || ""}
                  onChange={(e) => setFormKey("SERVICE_REMARKS", e.target.value)}
                  disabled={completionReadOnly}
                  placeholder="Additional service notes"
                  className="min-h-[60px] text-xs"
                />
              </div>
            </div>

            {status === "CL" && (
              <p className="mt-3 text-[11px] text-muted-foreground">
                Completed{form.SERVICE_DONE_DATE ? ` on ${fmtDT(form.SERVICE_DONE_DATE)}` : ""} — job card locked.
              </p>
            )}
            {status === "AP" && !viewOnly && (
              <p className="mt-3 text-[11px] text-muted-foreground">
                Use <strong>Complete Service</strong> above to post the product serials to the truck ledger.
              </p>
            )}
          </section>
        )}
      </div>

      {/* print-only document, so Ctrl+P / Print from the form is professional */}
      <div className="hidden print:block">
        <JobCardDocument
          form={form}
          lines={lines}
          trucks={trucks}
          serviceTypes={serviceTypes}
          employees={employees}
        />
      </div>
    </div>
  );
}
