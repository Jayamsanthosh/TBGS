"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Camera,
  Upload,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { useFleetManage, useFleetJobCardEditor } from "@/hooks/useFleetManage";
import {
  fetchTruckServiceJobCards,
  fetchTruckServiceJobCardHdr,
  fetchTruckServiceJobCardDtls,
  addTruckServiceJobCard,
  updateTruckServiceJobCard,
  deleteTruckServiceJobCard,
  addTruckServiceJobCardDtl,
  updateTruckServiceJobCardDtl,
  updateTruckServiceJobCardDtlSerial,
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
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Select } from "@/components/ui/searchable-select";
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

const grandTotalOf = (form: Record<string, any>): number =>
  (numOrNull(form.SERVICE_COST) || 0) +
  (numOrNull(form.TOTAL_SPARE_PARTS_COST) || 0) +
  (numOrNull(form.OTHER_CHARGES) || 0);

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
  priorities,
  employees,
  jobCardStatuses,
}: {
  form: Record<string, any>;
  lines: LineRow[];
  trucks: any[];
  serviceTypes: any[];
  priorities?: any[];
  employees: any[];
  jobCardStatuses?: any[];
}) {
  const status = statusOf(form.STATUS_ENTRY);
  const truck = trucks.find((t) => String(t.TRUCK_ID) === String(form.TRUCK_ID));
  const serviceType = serviceTypes.find(
    (t) => String(t.SERVICE_TYPE_ID) === String(form.SERVICE_TYPE_ID)
  );
  const servicePriority = (priorities || []).find(
    (p) => String(p.PRIORITY_ID) === String(form.SERVICE_PRIORITY_ID)
  );
  const servicePriorityName =
    servicePriority?.PRIORITY_NAME || servicePriority?.PRIORITY_CODE || "";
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
    (sum, l) =>
      sum + (numOrNull(l.TOTAL_AMOUNT) ?? numOrNull(l.PRODUCT_AMOUNT) ?? 0),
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
            label="Vehicle Type"
            value={form.TRUCK_TYPE_NAME || truck?.TRUCK_TYPE_NAME}
          />
          <ViewField
            label="Service Type"
            value={form.SERVICE_TYPE_ID ? serviceType?.SERVICE_TYPE_NAME : ""}
          />
          <ViewField label="Service Priority" value={servicePriorityName} />
          <ViewField
            label="Expected Completion Date"
            value={
              form.EXPECTED_COMPLETION_DATE
                ? fmtDate(form.EXPECTED_COMPLETION_DATE)
                : ""
            }
          />
          <ViewField
            label="Current Fuel Level (%)"
            value={form.CURRENT_FUEL_LEVEL}
          />
          <ViewField label="Driver Name" value={form.DRIVER_NAME} />
          <ViewField label="Driver Mobile" value={form.DRIVER_PHONE} />
          <ViewField
            label="Reported Time"
            value={form.REPORTED_TIME ? fmtDT(form.REPORTED_TIME) : ""}
          />
          <ViewField label="Odometer (Km)" value={odo(form.ODOMETER)} />
          <ViewField label="Status" value={STATUS_META[status]?.label || status} />
          <ViewField
            label="Job Card Status"
            value={jobCardStatusLabel(form.JOB_CARD_STATUS, jobCardStatuses)}
          />
          <ViewField label="JC Date" value={form.JC_DATE ? fmtDate(form.JC_DATE) : ""} />
          <ViewField
            label="Problem / Complaint"
            value={form.PROBLEM}
            className="sm:col-span-2 lg:col-span-3"
          />
          <ViewField label="Remarks" value={form.REMARKS} />
        </div>
      </section>

      {/* inspection details */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <ClipboardList className="h-4 w-4" /> Inspection Details
        </h2>
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {INSPECTION_FIELDS.map(([label, key]) => (
            <ViewField key={key} label={label} value={form[key]} />
          ))}
          <ViewField label="Condition" value={form.INSPECTION_CONDITION} />
          <ViewField
            label="Inspection Remarks"
            value={form.INSPECTION_REMARKS}
            className="sm:col-span-2 lg:col-span-4"
          />
        </div>
      </section>

      {/* service work details */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Wrench className="h-4 w-4" /> Service Work Details
        </h2>
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <ViewField label="Work Category" value={form.WORK_CATEGORY} />
          <ViewField label="Mechanic Name" value={form.WORK_MECHANIC} />
          <ViewField label="Labour Hours" value={form.LABOUR_HOURS} />
          <ViewField
            label="Labour Cost"
            value={
              numOrNull(form.SERVICE_COST) !== null
                ? money(form.SERVICE_COST)
                : ""
            }
          />
          <ViewField
            label="Work Description"
            value={form.WORK_DESCRIPTION}
            className="sm:col-span-2"
          />
          <ViewField
            label="Work Remarks"
            value={form.WORK_REMARKS}
            className="sm:col-span-2"
          />
        </div>
      </section>

      {/* product changes */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Package className="h-4 w-4" /> Product / Work Lines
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
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Code
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Description
                </th>
                <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">
                  Req Qty
                </th>
                <th className="p-2 text-left text-[10px] font-semibold uppercase text-slate-600">
                  Unit
                </th>
                <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">
                  Est. Price
                </th>
                <th className="p-2 text-right text-[10px] font-semibold uppercase text-slate-600">
                  Total Amount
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
                  Reason / Remarks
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
                  <td className="p-2 text-xs text-slate-700">
                    {line.PRODUCT_CODE || "—"}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {line.WORK_DESCRIPTION || "—"}
                  </td>
                  <td className="p-2 text-right text-xs tabular-nums text-slate-700">
                    {line.REQUIRED_QUANTITY || "—"}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {line.UNIT || "—"}
                  </td>
                  <td className="p-2 text-right text-xs tabular-nums text-slate-700">
                    {money(line.ESTIMATED_PRICE)}
                  </td>
                  <td className="p-2 text-right text-xs tabular-nums text-slate-900">
                    {money(line.TOTAL_AMOUNT || line.PRODUCT_AMOUNT)}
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
                    {[line.REASON, line.REMARKS].filter(Boolean).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr>
                  <td colSpan={13} className="p-5 text-center text-xs text-slate-500">
                    No product / work lines recorded.
                  </td>
                </tr>
              )}
            </tbody>
            {lines.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50">
                  <td
                    colSpan={7}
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
            <ViewField label="Submitted By" value={form.SUBMITTED_BY} />
            <ViewField
              label="Submitted On"
              value={form.SUBMITTED_DATE ? fmtDT(form.SUBMITTED_DATE) : ""}
            />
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
            <ViewField label="Total Labour Cost" value={money(form.SERVICE_COST)} />
            <ViewField
              label="Total Spare Parts Cost"
              value={money(form.TOTAL_SPARE_PARTS_COST)}
            />
            <ViewField label="Other Charges" value={money(form.OTHER_CHARGES)} />
            <ViewField label="Grand Total" value={money(grandTotalOf(form))} />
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
              label="Replaced Parts Details"
              value={form.SERVICE_REPLACED_PARTS}
              className="sm:col-span-2"
            />
            <ViewField
              label="Final Inspection Remarks"
              value={form.FINAL_INSPECTION_REMARKS}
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

const INSPECTION_FIELDS: Array<[string, string]> = [
  ["Engine Condition", "INSPECTION_ENGINE_CONDITION"],
  ["Brake Condition", "INSPECTION_BRAKE_CONDITION"],
  ["Tyre Condition", "INSPECTION_TYRE_CONDITION"],
  ["Battery Condition", "INSPECTION_BATTERY_CONDITION"],
  ["Clutch Condition", "INSPECTION_CLUTCH_CONDITION"],
  ["Gearbox Condition", "INSPECTION_GEARBOX_CONDITION"],
  ["Suspension Condition", "INSPECTION_SUSPENSION_CONDITION"],
  ["Lights Condition", "INSPECTION_LIGHTS_CONDITION"],
  ["Oil Level", "INSPECTION_OIL_LEVEL"],
  ["Coolant Level", "INSPECTION_COOLANT_LEVEL"],
];

const INSPECTION_CONDITION_OPTIONS = ["Good", "Fair", "Poor", "Need Replacement"];

/* Job Card Status list (operational status). Seeded in TBL_STATUS_MASTER under
   category TRUCK_SERVICE_JOB_CARD and served by /status-master/load; this
   fallback keeps the dropdown usable if the lookup request fails. */
const JOB_CARD_STATUS_FALLBACK: Array<{ STATUS_CODE: string; STATUS_NAME: string }> = [
  { STATUS_CODE: "OPEN", STATUS_NAME: "Open" },
  { STATUS_CODE: "INSPECTION", STATUS_NAME: "Inspection" },
  { STATUS_CODE: "IN_PROGRESS", STATUS_NAME: "In Progress" },
  { STATUS_CODE: "WAITING_SPARE_PARTS", STATUS_NAME: "Waiting for Spare Parts" },
  { STATUS_CODE: "WAITING_REPAIR", STATUS_NAME: "Waiting for Repair" },
  { STATUS_CODE: "COMPLETED", STATUS_NAME: "Completed" },
  { STATUS_CODE: "CLOSED", STATUS_NAME: "Closed" },
];

const jobCardStatusLabel = (code: any, options?: any[]): string => {
  const c = String(code || "").trim();
  if (!c) return "";
  const list = options && options.length ? options : JOB_CARD_STATUS_FALLBACK;
  const found = list.find(
    (s) =>
      String(s.STATUS_CODE || s.statusCode || s.STATUS_CODE || "").toUpperCase() ===
      c.toUpperCase()
  );
  if (found) return found.STATUS_NAME || found.statusName || c;
  return c.replace(/_/g, " ");
};

const WORK_CATEGORY_OPTIONS = [
  "General Service",
  "Engine Repair",
  "Oil Change",
  "Brake Repair",
  "Tyre Replacement",
  "Electrical Repair",
  "Battery Replacement",
  "Gearbox Repair",
  "Other Repair",
];

/* Units offered on the right side of the Required Quantity field. Product
   master UOM values are normalised onto these options when possible. */
const PRODUCT_UNIT_OPTIONS = [
  "Qty",
  "Ltr",
  "Kg",
  "Pcs",
  "Nos",
  "Set",
  "Box",
  "Pair",
  "Meter",
  "Roll",
  "Hour",
  "Service",
];

const UNIT_ALIASES: Record<string, string> = {
  qty: "Qty",
  quantity: "Qty",
  unit: "Qty",
  ltr: "Ltr",
  ltrs: "Ltr",
  litre: "Ltr",
  litres: "Ltr",
  liter: "Ltr",
  liters: "Ltr",
  lt: "Ltr",
  kg: "Kg",
  kgs: "Kg",
  kilogram: "Kg",
  kilograms: "Kg",
  pcs: "Pcs",
  pc: "Pcs",
  piece: "Pcs",
  pieces: "Pcs",
  nos: "Nos",
  no: "Nos",
  numbers: "Nos",
  set: "Set",
  sets: "Set",
  box: "Box",
  boxes: "Box",
  pair: "Pair",
  pairs: "Pair",
  mtr: "Meter",
  mtrs: "Meter",
  meter: "Meter",
  meters: "Meter",
  metre: "Meter",
  roll: "Roll",
  rolls: "Roll",
  hr: "Hour",
  hrs: "Hour",
  hour: "Hour",
  hours: "Hour",
  service: "Service",
};

const normalizeUnit = (unit: any): string => {
  const raw = String(unit || "").trim();
  if (!raw) return "";
  const mapped = UNIT_ALIASES[raw.toLowerCase()];
  if (mapped) return mapped;
  const match = PRODUCT_UNIT_OPTIONS.find(
    (u) => u.toLowerCase() === raw.toLowerCase()
  );
  return match || raw;
};

const emptyForm = (): Record<string, any> => ({
  jcNo: "",
  JC_DATE: todayInput(),
  REPORTED_TIME: nowDateTimeInput(),
  TRUCK_ID: "",
  TRUCK_NO: "",
  TRUCK_TYPE_NAME: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  ODOMETER: "",
  SERVICE_TYPE_ID: "",
  PROBLEM: "",
  REMARKS: "",
  STATUS_ENTRY: "DR",
  JOB_CARD_STATUS: "OPEN",
  SERVICE_PRIORITY_ID: "",
  EXPECTED_COMPLETION_DATE: "",
  CURRENT_FUEL_LEVEL: "",
  INSPECTION_ENGINE_CONDITION: "",
  INSPECTION_BRAKE_CONDITION: "",
  INSPECTION_TYRE_CONDITION: "",
  INSPECTION_BATTERY_CONDITION: "",
  INSPECTION_CLUTCH_CONDITION: "",
  INSPECTION_GEARBOX_CONDITION: "",
  INSPECTION_SUSPENSION_CONDITION: "",
  INSPECTION_LIGHTS_CONDITION: "",
  INSPECTION_OIL_LEVEL: "",
  INSPECTION_COOLANT_LEVEL: "",
  INSPECTION_REMARKS: "",
  INSPECTION_CONDITION: "",
  WORK_CATEGORY: "",
  WORK_DESCRIPTION: "",
  WORK_MECHANIC: "",
  LABOUR_HOURS: "",
  WORK_REMARKS: "",
  SERVICE_REPLACED_PARTS: "",
  TOTAL_SPARE_PARTS_COST: "",
  OTHER_CHARGES: "",
  FINAL_INSPECTION_REMARKS: "",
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
  TRUCK_TYPE_NAME: hdr?.TRUCK_TYPE_NAME || "",
  DRIVER_EMP_ID: hdr?.DRIVER_EMP_ID ? String(hdr.DRIVER_EMP_ID) : "",
  DRIVER_NAME: hdr?.DRIVER_NAME || hdr?.DRIVER_FULL_NAME || "",
  DRIVER_PHONE: hdr?.DRIVER_PHONE || "",
  ODOMETER: hdr?.ODOMETER ?? "",
  SERVICE_TYPE_ID: hdr?.SERVICE_TYPE_ID ? String(hdr.SERVICE_TYPE_ID) : "",
  PROBLEM: hdr?.PROBLEM || "",
  REMARKS: hdr?.REMARKS || "",
  STATUS_ENTRY: hdr?.STATUS_ENTRY || "DR",
  JOB_CARD_STATUS: hdr?.JOB_CARD_STATUS || "OPEN",
  SERVICE_PRIORITY_ID: hdr?.SERVICE_PRIORITY_ID ? String(hdr.SERVICE_PRIORITY_ID) : "",
  EXPECTED_COMPLETION_DATE: toDateInput(hdr?.EXPECTED_COMPLETION_DATE),
  CURRENT_FUEL_LEVEL: hdr?.CURRENT_FUEL_LEVEL ?? "",
  INSPECTION_ENGINE_CONDITION: hdr?.INSPECTION_ENGINE_CONDITION || "",
  INSPECTION_BRAKE_CONDITION: hdr?.INSPECTION_BRAKE_CONDITION || "",
  INSPECTION_TYRE_CONDITION: hdr?.INSPECTION_TYRE_CONDITION || "",
  INSPECTION_BATTERY_CONDITION: hdr?.INSPECTION_BATTERY_CONDITION || "",
  INSPECTION_CLUTCH_CONDITION: hdr?.INSPECTION_CLUTCH_CONDITION || "",
  INSPECTION_GEARBOX_CONDITION: hdr?.INSPECTION_GEARBOX_CONDITION || "",
  INSPECTION_SUSPENSION_CONDITION: hdr?.INSPECTION_SUSPENSION_CONDITION || "",
  INSPECTION_LIGHTS_CONDITION: hdr?.INSPECTION_LIGHTS_CONDITION || "",
  INSPECTION_OIL_LEVEL: hdr?.INSPECTION_OIL_LEVEL || "",
  INSPECTION_COOLANT_LEVEL: hdr?.INSPECTION_COOLANT_LEVEL || "",
  INSPECTION_REMARKS: hdr?.INSPECTION_REMARKS || "",
  INSPECTION_CONDITION: hdr?.INSPECTION_CONDITION || "",
  WORK_CATEGORY: hdr?.WORK_CATEGORY || "",
  WORK_DESCRIPTION: hdr?.WORK_DESCRIPTION || "",
  WORK_MECHANIC: hdr?.WORK_MECHANIC || "",
  LABOUR_HOURS: hdr?.LABOUR_HOURS != null ? String(hdr.LABOUR_HOURS) : "",
  WORK_REMARKS: hdr?.WORK_REMARKS || "",
  SERVICE_REPLACED_PARTS: hdr?.SERVICE_REPLACED_PARTS || "",
  TOTAL_SPARE_PARTS_COST: hdr?.TOTAL_SPARE_PARTS_COST ?? "",
  OTHER_CHARGES: hdr?.OTHER_CHARGES ?? "",
  FINAL_INSPECTION_REMARKS: hdr?.FINAL_INSPECTION_REMARKS || "",
  SERVICE_DONE_DATE: toDateTimeInput(hdr?.SERVICE_DONE_DATE) || nowDateTimeInput(),
  SERVICE_DONE_ODOMETER: hdr?.SERVICE_DONE_ODOMETER ?? "",
  WORK_DONE: hdr?.WORK_DONE || "",
  SERVICED_BY_EMP_ID: hdr?.SERVICED_BY_EMP_ID ? String(hdr.SERVICED_BY_EMP_ID) : "",
  SERVICE_COST: hdr?.SERVICE_COST ?? "",
  NEXT_SERVICE_DUE_KM: hdr?.NEXT_SERVICE_DUE_KM ?? "",
  NEXT_SERVICE_DUE_DATE: toDateInput(hdr?.NEXT_SERVICE_DUE_DATE),
  SERVICE_REMARKS: hdr?.SERVICE_REMARKS || "",
  SUBMITTED_BY: hdr?.SUBMITTED_BY || "",
  SUBMITTED_DATE: toDateTimeInput(hdr?.SUBMITTED_DATE),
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
  PRODUCT_ID: number | "";
  PRODUCT_NAME: string;
  PRODUCT_CODE: string;
  WORK_DESCRIPTION: string;
  REQUIRED_QUANTITY: string;
  AVAILABLE_STOCK: string;
  UNIT: string;
  ESTIMATED_PRICE: string;
  TOTAL_AMOUNT: string;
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
  products,
  employees,
  changedByEmpId,
  changedByName,
  disabled,
  onRemoveSaved,
}: {
  lines: LineRow[];
  setLines: (lines: LineRow[]) => void;
  products: any[];
  employees: any[];
  changedByEmpId: number | null;
  changedByName: string;
  disabled: boolean;
  onRemoveSaved: (id: number) => void;
}) {
  const { toast } = useToast();
  const emptyDraft = {
    PRODUCT_ID: "" as number | "",
    PRODUCT_NAME: "",
    PRODUCT_CODE: "",
    WORK_DESCRIPTION: "",
    REQUIRED_QUANTITY: "1",
    AVAILABLE_STOCK: "",
    UNIT: "Qty",
    ESTIMATED_PRICE: "",
    TOTAL_AMOUNT: "",
    PRODUCT_AMOUNT: "",
    CHANGED_DATE: "",
    REASON: "",
    REMARKS: "",
  };
  const [draft, setDraft] = useState(emptyDraft);
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const employeeOf = useCallback(
    (id: any) => employees.find((e) => String(e.EMP_ID) === String(id)),
    [employees]
  );

  /* Total Amount = Required Quantity x Estimated Price. Price is handled in
     paise/cents (2 decimal places) and quantity is a whole number, so the
     result has no floating point drift and is always stored with 2 decimals. */
  const calcTotal = (qty: string, price: string): string => {
    const q = numOrNull(qty);
    const p = numOrNull(price);
    if (q === null || p === null || q < 0 || p < 0) return "";
    const priceCents = Math.round(p * 100);
    return ((q * priceCents) / 100).toFixed(2);
  };

  const resetDraft = () => {
    setDraft({ ...emptyDraft });
    setEditingKey(null);
  };

  const setDraftKey = (key: string, value: any) =>
    setDraft((d) => {
      const next: any = { ...d, [key]: value };
      if (key === "REQUIRED_QUANTITY" || key === "ESTIMATED_PRICE") {
        next.TOTAL_AMOUNT = calcTotal(
          key === "REQUIRED_QUANTITY" ? value : d.REQUIRED_QUANTITY,
          key === "ESTIMATED_PRICE" ? value : d.ESTIMATED_PRICE
        );
        next.PRODUCT_AMOUNT = next.TOTAL_AMOUNT;
      }
      return next;
    });

  const unitOptions = useMemo(() => {
    const base = [...PRODUCT_UNIT_OPTIONS];
    const current = normalizeUnit(draft.UNIT);
    if (current && !base.some((u) => u.toLowerCase() === current.toLowerCase())) {
      base.push(current);
    }
    return base;
  }, [draft.UNIT]);

  /* Product / Part Name is the product chooser: typing or picking a product
     from the master suggestions auto-fills the code, unit and estimated
     price, and recalculates total amount (qty x price). A free text name is
     still allowed for items that are not in the master. Serial numbers are
     intentionally not captured here - they are recorded at Complete Service. */
  const handleProductName = (value: string) => {
    const lookup = value.trim().toLowerCase();
    const product = lookup
      ? products.find(
          (p) => String(p.PRODUCT_NAME || "").trim().toLowerCase() === lookup
        )
      : undefined;
    setDraft((d) => {
      if (!product) {
        const hadProduct = Boolean(d.PRODUCT_ID);
        return {
          ...d,
          PRODUCT_ID: "",
          PRODUCT_NAME: value,
          PRODUCT_CODE: hadProduct ? "" : d.PRODUCT_CODE,
          ESTIMATED_PRICE: hadProduct ? "" : d.ESTIMATED_PRICE,
          TOTAL_AMOUNT: hadProduct ? "" : d.TOTAL_AMOUNT,
          PRODUCT_AMOUNT: hadProduct ? "" : d.PRODUCT_AMOUNT,
          UNIT: hadProduct ? "Qty" : d.UNIT,
        };
      }
      const qty = d.REQUIRED_QUANTITY || "1";
      const price =
        product.ESTIMATED_PRICE === null || product.ESTIMATED_PRICE === undefined
          ? ""
          : String(product.ESTIMATED_PRICE);
      const total = calcTotal(qty, price);
      return {
        ...d,
        PRODUCT_ID: Number(product.PRODUCT_ID) || "",
        PRODUCT_NAME: product.PRODUCT_NAME || value,
        PRODUCT_CODE: product.PRODUCT_CODE || "",
        UNIT: normalizeUnit(product.UNIT) || "Qty",
        ESTIMATED_PRICE: price,
        REQUIRED_QUANTITY: qty,
        TOTAL_AMOUNT: total,
        PRODUCT_AMOUNT: total,
      };
    });
  };

  const handleSaveLine = () => {
    if (!draft.PRODUCT_NAME.trim()) {
      toast({ title: "Product is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    const amount = numOrNull(draft.TOTAL_AMOUNT || draft.PRODUCT_AMOUNT);
    if (amount !== null && amount < 0) {
      toast({ title: "Amount cannot be negative", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (!draft.REQUIRED_QUANTITY.trim()) {
      toast({ title: "Required quantity is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    {
      const qty = numOrNull(draft.REQUIRED_QUANTITY);
      if (qty === null || qty < 0 || !Number.isInteger(qty)) {
        toast({ title: "Required quantity must be a whole number", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
        return;
      }
    }
    const existing = editingKey ? lines.find((l) => l.key === editingKey) : null;
    const employee = employeeOf(changedByEmpId);
    /* Always derive the stored total from qty x price when both are present. */
    const total =
      calcTotal(draft.REQUIRED_QUANTITY, draft.ESTIMATED_PRICE) ||
      draft.TOTAL_AMOUNT.trim() ||
      draft.PRODUCT_AMOUNT.trim();

    const row: LineRow = {
      key: existing?.key || nextLineKey(),
      JC_DTL_ID: existing?.JC_DTL_ID,
      LINE_NO: existing?.LINE_NO,
      PRODUCT_ID: draft.PRODUCT_ID || "",
      PRODUCT_NAME: draft.PRODUCT_NAME.trim(),
      PRODUCT_CODE: draft.PRODUCT_CODE.trim(),
      WORK_DESCRIPTION: draft.WORK_DESCRIPTION.trim(),
      REQUIRED_QUANTITY: draft.REQUIRED_QUANTITY.trim(),
      AVAILABLE_STOCK: draft.AVAILABLE_STOCK.trim(),
      UNIT: draft.UNIT.trim(),
      ESTIMATED_PRICE: draft.ESTIMATED_PRICE.trim(),
      TOTAL_AMOUNT: total,
      PRODUCT_AMOUNT: total,
      /* Serial numbers are captured at Complete Service; keep any already saved. */
      OLD_SERIAL_NO: existing?.OLD_SERIAL_NO || "",
      NEW_SERIAL_NO: existing?.NEW_SERIAL_NO || "",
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
    const editQty = line.REQUIRED_QUANTITY || "1";
    const editPrice = line.ESTIMATED_PRICE || "";
    const editTotal =
      calcTotal(editQty, editPrice) ||
      line.TOTAL_AMOUNT ||
      line.PRODUCT_AMOUNT ||
      "";
    setEditingKey(line.key);
    setDraft({
      PRODUCT_ID: line.PRODUCT_ID || "",
      PRODUCT_NAME: line.PRODUCT_NAME,
      PRODUCT_CODE: line.PRODUCT_CODE || "",
      WORK_DESCRIPTION: line.WORK_DESCRIPTION || "",
      REQUIRED_QUANTITY: editQty,
      AVAILABLE_STOCK: line.AVAILABLE_STOCK || "",
      UNIT: normalizeUnit(line.UNIT) || "Qty",
      ESTIMATED_PRICE: editPrice,
      TOTAL_AMOUNT: editTotal,
      PRODUCT_AMOUNT: editTotal,
      CHANGED_DATE: line.CHANGED_DATE ? toDateTimeInput(line.CHANGED_DATE) : "",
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
    (sum, l) =>
      sum + (numOrNull(l.TOTAL_AMOUNT) ?? numOrNull(l.PRODUCT_AMOUNT) ?? 0),
    0
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="order-2 overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="w-10 p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">#</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Product / Part</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Code</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Description</th>
              <th className="p-2 text-right text-[10px] font-semibold uppercase text-muted-foreground">Req Qty</th>
              <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Unit</th>
              <th className="p-2 text-right text-[10px] font-semibold uppercase text-muted-foreground">Est. Price</th>
              <th className="p-2 text-right text-[10px] font-semibold uppercase text-muted-foreground">Total Amount</th>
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
                <td colSpan={14} className="p-6 text-center text-xs text-muted-foreground">
                  No work lines recorded. Add a product / part line.
                </td>
              </tr>
            ) : (
              lines.map((line, idx) => (
                <tr key={line.key} className="border-b last:border-0">
                  <td className="p-2 text-xs">{idx + 1}</td>
                  <td className="p-2">{line.PRODUCT_NAME || "—"}</td>
                  <td className="p-2 text-xs">{line.PRODUCT_CODE || "—"}</td>
                  <td className="p-2 text-xs">{line.WORK_DESCRIPTION || "—"}</td>
                  <td className="p-2 text-right text-xs tabular-nums">{line.REQUIRED_QUANTITY || "—"}</td>
                  <td className="p-2 text-xs">{line.UNIT || "—"}</td>
                  <td className="p-2 text-right text-xs tabular-nums">{money(line.ESTIMATED_PRICE)}</td>
                  <td className="p-2 text-right text-xs font-semibold tabular-nums">{money(line.TOTAL_AMOUNT || line.PRODUCT_AMOUNT)}</td>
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
              <td colSpan={7} className="p-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Parts Total
              </td>
              <td className="p-2 text-right text-xs font-bold tabular-nums">{money(partsTotal)}</td>
              <td colSpan={6} />
            </tr>
          </tfoot>
        </table>
      </div>

      {!disabled && (
        <div className="order-1 rounded-lg border bg-muted/20 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Package className="h-4 w-4" />
            {editingKey ? "Edit product / work line" : "Add product / work line"}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-1">
              <Label className="text-xs">Product / Part Name *</Label>
              <Input
                list="truck-service-product-options"
                value={draft.PRODUCT_NAME}
                onChange={(e) => handleProductName(e.target.value)}
                className="h-9 text-xs"
                placeholder="Type or pick a product"
                autoComplete="off"
              />
              <datalist id="truck-service-product-options">
                {products.map((p) => (
                  <option key={p.PRODUCT_ID} value={p.PRODUCT_NAME} />
                ))}
              </datalist>
            </div>
            <div>
              <Label className="text-xs">Product Code</Label>
              <Input
                value={draft.PRODUCT_CODE}
                onChange={(e) => setDraftKey("PRODUCT_CODE", e.target.value)}
                className="h-9 text-xs"
                placeholder="Product code"
              />
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Input
                value={draft.WORK_DESCRIPTION}
                onChange={(e) => setDraftKey("WORK_DESCRIPTION", e.target.value)}
                className="h-9 text-xs"
                placeholder="Work / part description"
              />
            </div>
            <div>
              <Label className="text-xs">Required Quantity *</Label>
              <div className="flex h-9 items-center rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={draft.REQUIRED_QUANTITY}
                  onChange={(e) => setDraftKey("REQUIRED_QUANTITY", e.target.value)}
                  className="h-8 flex-1 rounded-none border-0 bg-transparent px-3 text-xs shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  placeholder="1"
                />
                <div className="h-6 w-px shrink-0 bg-border" />
                <Select
                  value={draft.UNIT || "Qty"}
                  onValueChange={(v) => setDraftKey("UNIT", v)}
                >
                  <SelectTrigger className="h-8 w-[92px] shrink-0 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus:ring-0 focus:ring-offset-0">
                    <SelectValue placeholder="Unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {unitOptions.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Estimated Price</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={draft.ESTIMATED_PRICE}
                onChange={(e) => setDraftKey("ESTIMATED_PRICE", e.target.value)}
                className="h-9 text-xs"
                placeholder="0.00"
              />
            </div>
            <div>
              <Label className="text-xs">Total Amount</Label>
              <Input
                value={draft.TOTAL_AMOUNT}
                readOnly
                className="h-9 bg-muted/50 text-xs"
                placeholder="Auto calculated"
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
              <Label className="text-xs">Changed Date & Time</Label>
              <Input
                type="datetime-local"
                min={nowDateTimeInput()}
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
        </div>
      )}

      {!disabled && (
        <div className="order-3 flex justify-end gap-2">
          {editingKey && (
            <Button type="button" variant="outline" size="sm" onClick={resetDraft}>
              Cancel
            </Button>
          )}
          <Button type="button" size="sm" onClick={handleSaveLine}>
            {editingKey ? "Update Line" : "Add Line"}
          </Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* before / after service photos                                      */
/* ------------------------------------------------------------------ */

function ServicePhotosPanel({
  jcNo,
  photos,
  readOnly,
  canManage,
  onChanged,
}: {
  jcNo: string;
  photos: any[];
  readOnly: boolean;
  canManage: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState<"BEFORE" | "AFTER" | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const requestedRef = useRef<Set<string>>(new Set());

  const photoIds = photos
    .map((p) => String(p.SNO ?? p.id ?? ""))
    .filter(Boolean)
    .join(",");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      for (const p of photos) {
        const sno = String(p.SNO ?? p.id ?? "");
        if (!sno || requestedRef.current.has(sno)) continue;
        requestedRef.current.add(sno);
        try {
          const res = await fetch(`${API_URL}/truck-service/photos/${sno}`);
          if (!res.ok) continue;
          const json = await res.json();
          const b64 = json?.data?.CONTENT_DATA;
          if (!b64 || cancelled) continue;
          const type = json?.data?.CONTENT_TYPE || p.CONTENT_TYPE || "image/jpeg";
          setPreviews((prev) =>
            prev[sno] ? prev : { ...prev, [sno]: `data:${type};base64,${b64}` }
          );
        } catch {
          /* preview unavailable; keep the placeholder */
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoIds]);

  const handleUpload = async (
    photoType: "BEFORE" | "AFTER",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "Photo exceeds the 10 MB upload limit",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      input.value = "";
      return;
    }
    setUploading(photoType);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(String(reader.result || "").split(",")[1] || "");
        reader.onerror = () => reject(new Error("Failed to read the photo"));
        reader.readAsDataURL(file);
      });
      if (!base64) throw new Error("Failed to read the photo");
      const res = await fetch(`${API_URL}/truck-service/photos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          JC_NO: jcNo,
          PHOTO_TYPE: photoType,
          FILE_NAME: file.name,
          CONTENT_TYPE: file.type || "image/jpeg",
          CONTENT_DATA: base64,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Failed to upload photo");
      toast({
        title: json?.message || "Photo uploaded",
        duration: DEFAULT_TOAST_DURATION,
      });
      onChanged();
    } catch (err: any) {
      toast({
        title: err?.message || "Failed to upload photo",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setUploading(null);
      input.value = "";
    }
  };

  const handleDeletePhoto = async (sno: number) => {
    setDeletingId(sno);
    try {
      const res = await fetch(`${API_URL}/truck-service/photos/${sno}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Failed to remove photo");
      toast({
        title: json?.message || "Photo removed",
        duration: DEFAULT_TOAST_DURATION,
      });
      setPreviews((prev) => {
        const next = { ...prev };
        delete next[String(sno)];
        return next;
      });
      requestedRef.current.delete(String(sno));
      onChanged();
    } catch (err: any) {
      toast({
        title: err?.message || "Failed to remove photo",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Camera className="h-4 w-4 text-primary" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Before / After Service Photos
        </h3>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["BEFORE", "AFTER"] as const).map((type) => {
          const list = photos.filter(
            (p) => String(p.PHOTO_TYPE || "").trim().toUpperCase() === type
          );
          return (
            <div key={type} className="rounded-lg border bg-muted/20 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">
                  {type === "BEFORE" ? "Before Service" : "After Service"} ({list.length})
                </p>
                {!readOnly && canManage && (
                  <label
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-muted ${
                      uploading ? "pointer-events-none opacity-60" : ""
                    }`}
                  >
                    {uploading === type ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={Boolean(uploading)}
                      onChange={(e) => handleUpload(type, e)}
                    />
                  </label>
                )}
              </div>
              {list.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-muted-foreground">
                  No {type === "BEFORE" ? "before" : "after"} service photos uploaded.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {list.map((p: any) => {
                    const sno = Number(p.SNO ?? p.id);
                    const src = previews[String(sno)];
                    return (
                      <div
                        key={sno}
                        className="group relative overflow-hidden rounded-md border bg-background"
                      >
                        {src ? (
                          <a
                            href={src}
                            target="_blank"
                            rel="noreferrer"
                            title={p.FILE_NAME || "View photo"}
                          >
                            <img
                              src={src}
                              alt={p.FILE_NAME || "Service photo"}
                              className="h-24 w-full object-cover"
                            />
                          </a>
                        ) : (
                          <div className="flex h-24 items-center justify-center text-[10px] text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                          </div>
                        )}
                        <p
                          className="truncate px-1.5 py-1 text-[10px] text-muted-foreground"
                          title={p.FILE_NAME || ""}
                        >
                          {p.FILE_NAME}
                        </p>
                        {!readOnly && canManage && (
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(sno)}
                            disabled={deletingId === sno}
                            className="absolute right-1 top-1 rounded bg-background/90 p-1 text-destructive shadow-sm hover:bg-destructive/10 disabled:opacity-50"
                            title="Remove photo"
                          >
                            {deletingId === sno ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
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
  /* Job cards are raised / edited / submitted and completed by the transport
     office and workshop mechanics. Approval, rejection and deletion stay on
     the transport office (Admin / Manager / super Admin). Everyone else gets
     the name-scoped list and read-only job cards. */
  const canManage = useFleetManage();
  const canEditJobCard = useFleetJobCardEditor();
  const isApprover = canManage;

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
  const { data: priorityRows } = useApiQuery("truck-service-priorities", () =>
    fetchList(`${API_URL}/priority-master?status=AC`)
  );
  const { data: productRows } = useApiQuery("truck-service-products", () =>
    fetchList(`${API_URL}/truck-service/product-options`)
  );
  const { data: jobCardStatusRows } = useApiQuery(
    "truck-service-job-card-statuses",
    () => fetchList(`${API_URL}/status-master/load?category=TRUCK_SERVICE_JOB_CARD`)
  );
  const { data: photoRows, refetch: refetchPhotos } = useApiQuery(
    ["truck-service-photos", form.jcNo],
    () =>
      fetchList(
        `${API_URL}/truck-service/photos?jcNo=${encodeURIComponent(
          String(form.jcNo || "")
        )}`
      ),
    { enabled: Boolean(form.jcNo) }
  );

  const trucks = useMemo(() => (truckRows || []) as any[], [truckRows]);
  const selectedTruckType = useMemo(() => {
    const t = trucks.find((x) => String(x.TRUCK_ID) === String(form.TRUCK_ID));
    return t?.TRUCK_TYPE_NAME || form.TRUCK_TYPE_NAME || "";
  }, [trucks, form.TRUCK_ID, form.TRUCK_TYPE_NAME]);
  const employees = useMemo(() => (employeeRows || []) as any[], [employeeRows]);
  const serviceTypes = useMemo(() => (serviceTypeRows || []) as any[], [serviceTypeRows]);
  const priorities = useMemo(() => (priorityRows || []) as any[], [priorityRows]);
  const products = useMemo(() => (productRows || []) as any[], [productRows]);
  const jobCardStatuses = useMemo(() => {
    const rows = (jobCardStatusRows || []) as any[];
    return rows.length ? rows : JOB_CARD_STATUS_FALLBACK;
  }, [jobCardStatusRows]);
  const photos = useMemo(() => (photoRows || []) as any[], [photoRows]);

  const reloadList = useCallback(() => {
    dispatch(fetchTruckServiceJobCards({}));
  }, [dispatch]);

  useEffect(() => {
    reloadList();
  }, [reloadList]);

  const status = statusOf(form.STATUS_ENTRY);
  const isEditable = status === "DR" || status === "RJ";
  const headerReadOnly = viewOnly || !isEditable;
  const canComplete = !viewOnly && canEditJobCard && status === "AP";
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

  const updateLineSerial = (
    key: string,
    field: "OLD_SERIAL_NO" | "NEW_SERIAL_NO",
    value: string
  ) =>
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, [field]: value } : l))
    );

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
          PRODUCT_ID: d.PRODUCT_ID ? Number(d.PRODUCT_ID) : "",
          PRODUCT_NAME: d.PRODUCT_NAME || "",
          PRODUCT_CODE: d.PRODUCT_CODE || "",
          WORK_DESCRIPTION: d.WORK_DESCRIPTION || "",
          REQUIRED_QUANTITY:
            d.REQUIRED_QUANTITY === null || d.REQUIRED_QUANTITY === undefined
              ? ""
              : String(d.REQUIRED_QUANTITY),
          AVAILABLE_STOCK:
            d.AVAILABLE_STOCK === null || d.AVAILABLE_STOCK === undefined
              ? ""
              : String(d.AVAILABLE_STOCK),
          UNIT: d.UNIT || "",
          ESTIMATED_PRICE:
            d.ESTIMATED_PRICE === null || d.ESTIMATED_PRICE === undefined
              ? ""
              : String(d.ESTIMATED_PRICE),
          TOTAL_AMOUNT:
            d.TOTAL_AMOUNT === null || d.TOTAL_AMOUNT === undefined
              ? ""
              : String(d.TOTAL_AMOUNT),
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
    if (!canEditJobCard) return;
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
    setViewOnly(readOnlyView || !canEditJobCard);
    setMode("form");
    await loadJobCard(jcNo);
  };

  const handleTruckChange = (value: string) => {
    const truck = trucks.find((t) => String(t.TRUCK_ID) === value);
    setForm((f) => ({
      ...f,
      TRUCK_ID: value,
      TRUCK_NO: truck?.TRUCK_NO || "",
      TRUCK_TYPE_NAME: truck?.TRUCK_TYPE_NAME || "",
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
      const amount = numOrNull(l.TOTAL_AMOUNT || l.PRODUCT_AMOUNT);
      if (amount !== null && amount < 0) {
        return `Amount cannot be negative on line ${i + 1}`;
      }
      if (!l.REQUIRED_QUANTITY || !l.REQUIRED_QUANTITY.trim()) {
        return `Required quantity is required on line ${i + 1}`;
      }
      {
        const qty = numOrNull(l.REQUIRED_QUANTITY);
        if (qty === null || qty < 0 || !Number.isInteger(qty)) {
          return `Required quantity must be a whole number on line ${i + 1}`;
        }
      }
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
    SERVICE_PRIORITY_ID: form.SERVICE_PRIORITY_ID ? Number(form.SERVICE_PRIORITY_ID) : null,
    EXPECTED_COMPLETION_DATE: form.EXPECTED_COMPLETION_DATE || null,
    CURRENT_FUEL_LEVEL:
      form.CURRENT_FUEL_LEVEL === "" || form.CURRENT_FUEL_LEVEL === null
        ? null
        : Number(form.CURRENT_FUEL_LEVEL),
    INSPECTION_ENGINE_CONDITION: form.INSPECTION_ENGINE_CONDITION || null,
    INSPECTION_BRAKE_CONDITION: form.INSPECTION_BRAKE_CONDITION || null,
    INSPECTION_TYRE_CONDITION: form.INSPECTION_TYRE_CONDITION || null,
    INSPECTION_BATTERY_CONDITION: form.INSPECTION_BATTERY_CONDITION || null,
    INSPECTION_CLUTCH_CONDITION: form.INSPECTION_CLUTCH_CONDITION || null,
    INSPECTION_GEARBOX_CONDITION: form.INSPECTION_GEARBOX_CONDITION || null,
    INSPECTION_SUSPENSION_CONDITION: form.INSPECTION_SUSPENSION_CONDITION || null,
    INSPECTION_LIGHTS_CONDITION: form.INSPECTION_LIGHTS_CONDITION || null,
    INSPECTION_OIL_LEVEL: form.INSPECTION_OIL_LEVEL || null,
    INSPECTION_COOLANT_LEVEL: form.INSPECTION_COOLANT_LEVEL || null,
    INSPECTION_REMARKS: form.INSPECTION_REMARKS?.trim() || null,
    INSPECTION_CONDITION: form.INSPECTION_CONDITION || null,
    WORK_CATEGORY: form.WORK_CATEGORY || null,
    WORK_DESCRIPTION: form.WORK_DESCRIPTION?.trim() || null,
    WORK_MECHANIC: form.WORK_MECHANIC || null,
    LABOUR_HOURS: form.LABOUR_HOURS === "" || form.LABOUR_HOURS === null ? null : Number(form.LABOUR_HOURS),
    WORK_REMARKS: form.WORK_REMARKS?.trim() || null,
    SERVICE_REPLACED_PARTS: form.SERVICE_REPLACED_PARTS?.trim() || null,
    TOTAL_SPARE_PARTS_COST:
      form.TOTAL_SPARE_PARTS_COST === "" || form.TOTAL_SPARE_PARTS_COST === null
        ? null
        : Number(form.TOTAL_SPARE_PARTS_COST),
    OTHER_CHARGES:
      form.OTHER_CHARGES === "" || form.OTHER_CHARGES === null
        ? null
        : Number(form.OTHER_CHARGES),
    FINAL_INSPECTION_REMARKS: form.FINAL_INSPECTION_REMARKS?.trim() || null,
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
        PRODUCT_ID: line.PRODUCT_ID === "" ? null : line.PRODUCT_ID,
        PRODUCT_NAME: line.PRODUCT_NAME,
        PRODUCT_CODE: line.PRODUCT_CODE || null,
        WORK_DESCRIPTION: line.WORK_DESCRIPTION || null,
        REQUIRED_QUANTITY:
          line.REQUIRED_QUANTITY === "" ? null : Number(line.REQUIRED_QUANTITY),
        AVAILABLE_STOCK:
          line.AVAILABLE_STOCK === "" ? null : line.AVAILABLE_STOCK,
        UNIT: line.UNIT || null,
        ESTIMATED_PRICE:
          line.ESTIMATED_PRICE === "" ? null : line.ESTIMATED_PRICE,
        TOTAL_AMOUNT:
          line.TOTAL_AMOUNT === ""
            ? line.PRODUCT_AMOUNT === ""
              ? null
              : line.PRODUCT_AMOUNT
            : line.TOTAL_AMOUNT,
        PRODUCT_AMOUNT:
          line.TOTAL_AMOUNT !== ""
            ? line.TOTAL_AMOUNT
            : line.PRODUCT_AMOUNT === ""
              ? null
              : line.PRODUCT_AMOUNT,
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
    if (!canEditJobCard) return;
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
    if (!canEditJobCard) return;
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
    if (!form.jcNo || !canEditJobCard) return;
    if (!form.SERVICE_DONE_DATE) {
      toast({ title: "Service date is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    const doneOdometer = numOrNull(form.SERVICE_DONE_ODOMETER);
    if (doneOdometer === null) {
      toast({ title: "Service odometer is required", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    if (doneOdometer < 0) {
      toast({ title: "Service odometer cannot be negative", variant: "destructive", duration: DEFAULT_TOAST_DURATION });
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

    /* A new serial number must be unique within the job card. */
    const seenNewSerials = new Map<string, number>();
    for (let i = 0; i < lines.length; i++) {
      const serial = String(lines[i].NEW_SERIAL_NO || "").trim().toLowerCase();
      if (!serial) continue;
      if (seenNewSerials.has(serial)) {
        toast({
          title: `New serial number is duplicated on lines ${seenNewSerials.get(serial)! + 1} and ${i + 1}`,
          variant: "destructive",
          duration: DEFAULT_TOAST_DURATION,
        });
        return;
      }
      seenNewSerials.set(serial, i);
    }

    setSaving(true);
    try {
      /* Serial numbers are captured here, at completion, and posted to the
         truck's installed-product ledger by COMPLETE_TRUCK_SERVICE_JOB_CARD. */
      for (const line of lines) {
        if (!line.JC_DTL_ID) continue;
        await dispatch(
          updateTruckServiceJobCardDtlSerial({
            id: line.JC_DTL_ID,
            OLD_SERIAL_NO: String(line.OLD_SERIAL_NO || "").trim() || null,
            NEW_SERIAL_NO: String(line.NEW_SERIAL_NO || "").trim() || null,
          })
        ).unwrap();
      }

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
    if (!canManage || !deleteTarget) return;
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
          {canEditJobCard && (
            <Button onClick={openAdd} className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Plus className="mr-2 h-4 w-4" /> Add Job Card
            </Button>
          )}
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
                      const editable = canEditJobCard && (s === "DR" || s === "RJ");
                      const deletable = canManage && (s === "DR" || s === "RJ");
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
                              {canEditJobCard && s === "AP" && (
                                <button
                                  type="button"
                                  onClick={() => openJobCard(item, false)}
                                  className="rounded p-1.5 hover:bg-muted"
                                  title="Complete service"
                                >
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                </button>
                              )}
                              {deletable && (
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
                          <td className="p-3">
                            <StatusPill entry={item.STATUS_ENTRY} />
                            {item.JOB_CARD_STATUS ? (
                              <span className="mt-1 block text-[10px] font-medium text-muted-foreground">
                                {jobCardStatusLabel(item.JOB_CARD_STATUS, jobCardStatuses)}
                              </span>
                            ) : null}
                          </td>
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
            {canEditJobCard && (status === "DR" || status === "RJ") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewOnly(false)}
                className="h-9"
              >
                <Pencil className="mr-1 h-4 w-4" /> Edit
              </Button>
            )}
            {canEditJobCard && status === "AP" && (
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
          priorities={priorities}
          employees={employees}
          jobCardStatuses={jobCardStatuses}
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
          {viewOnly && isEditable && canEditJobCard && (
            <Button variant="outline" size="sm" onClick={() => setViewOnly(false)} className="h-9">
              <Pencil className="mr-1 h-4 w-4" /> Edit
            </Button>
          )}
          {!viewOnly && isEditable && canEditJobCard && (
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
              <Label className="text-xs">Vehicle Number *</Label>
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
              <Label className="text-xs">Vehicle Type</Label>
              <div
                className="flex h-9 items-center gap-1.5 rounded-md border bg-muted/50 px-2 text-xs text-muted-foreground"
                title="Auto fetched from the selected vehicle"
              >
                <span className="truncate">{selectedTruckType || "—"}</span>
              </div>
            </div>
            <div>
              <Label className="text-xs">Service Date</Label>
              <Input
                type="date"
                min={todayInput()}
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
                min={nowDateTimeInput()}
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
              <Label className="text-xs">Service Priority</Label>
              <Select
                value={form.SERVICE_PRIORITY_ID || ""}
                onValueChange={(v) => setFormKey("SERVICE_PRIORITY_ID", v)}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select priority" />
                </SelectTrigger>
                <SelectContent>
                  {priorities.map((p) => (
                    <SelectItem key={p.PRIORITY_ID} value={String(p.PRIORITY_ID)}>
                      {p.PRIORITY_NAME || p.PRIORITY_CODE || p.PRIORITY_ID}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Expected Completion Date</Label>
              <Input
                type="date"
                min={todayInput()}
                value={form.EXPECTED_COMPLETION_DATE || ""}
                onChange={(e) => setFormKey("EXPECTED_COMPLETION_DATE", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Current Fuel Level (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={form.CURRENT_FUEL_LEVEL || ""}
                onChange={(e) => setFormKey("CURRENT_FUEL_LEVEL", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
                placeholder="e.g. 65"
              />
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
              <Label className="text-xs">Current Odometer (KM)</Label>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  value={form.ODOMETER}
                  onChange={(e) => setFormKey("ODOMETER", e.target.value)}
                  disabled={headerReadOnly}
                  className="h-9 text-xs pr-10"
                  placeholder="Reported km"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Km
                </span>
              </div>
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <div className="flex h-9 items-center">
                <StatusPill entry={form.STATUS_ENTRY} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Job Card Status</Label>
              <Select
                value={form.JOB_CARD_STATUS || "OPEN"}
                onValueChange={(v) => setFormKey("JOB_CARD_STATUS", v)}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {jobCardStatuses.map((s: any) => {
                    const code = s.STATUS_CODE || s.statusCode;
                    return (
                      <SelectItem key={code} value={code}>
                        {s.STATUS_NAME || s.statusName || code}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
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

        {/* 2. inspection details */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Inspection Details</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INSPECTION_FIELDS.map(([label, key]) => (
              <div key={key}>
                <Label className="text-xs">{label}</Label>
                <Input
                  value={form[key] || ""}
                  onChange={(e) => setFormKey(key, e.target.value)}
                  disabled={headerReadOnly}
                  className="h-9 text-xs"
                  placeholder="Optional"
                />
              </div>
            ))}
            <div>
              <Label className="text-xs">Condition</Label>
              <Select
                value={form.INSPECTION_CONDITION || ""}
                onValueChange={(v) => setFormKey("INSPECTION_CONDITION", v)}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  {INSPECTION_CONDITION_OPTIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Label className="text-xs">Inspection Remarks</Label>
              <Textarea
                value={form.INSPECTION_REMARKS || ""}
                onChange={(e) => setFormKey("INSPECTION_REMARKS", e.target.value)}
                disabled={headerReadOnly}
                className="min-h-[60px] text-xs"
                placeholder="Inspection remarks"
              />
            </div>
          </div>
        </section>

        {/* 3. service work details */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Service Work Details</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label className="text-xs">Work Category</Label>
              <Select
                value={form.WORK_CATEGORY || ""}
                onValueChange={(v) => setFormKey("WORK_CATEGORY", v)}
                disabled={headerReadOnly}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {WORK_CATEGORY_OPTIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Mechanic Name</Label>
              <Input
                value={form.WORK_MECHANIC || ""}
                onChange={(e) => setFormKey("WORK_MECHANIC", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
                placeholder="Mechanic"
              />
            </div>
            <div>
              <Label className="text-xs">Labour Hours</Label>
              <Input
                type="number"
                min={0}
                step="0.5"
                value={form.LABOUR_HOURS || ""}
                onChange={(e) => setFormKey("LABOUR_HOURS", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Labour Cost</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.SERVICE_COST || ""}
                onChange={(e) => setFormKey("SERVICE_COST", e.target.value)}
                disabled={headerReadOnly}
                className="h-9 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Work Description</Label>
              <Textarea
                value={form.WORK_DESCRIPTION || ""}
                onChange={(e) => setFormKey("WORK_DESCRIPTION", e.target.value)}
                disabled={headerReadOnly}
                className="min-h-[60px] text-xs"
                placeholder="Describe the work"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Work Remarks</Label>
              <Textarea
                value={form.WORK_REMARKS || ""}
                onChange={(e) => setFormKey("WORK_REMARKS", e.target.value)}
                disabled={headerReadOnly}
                className="min-h-[50px] text-xs"
                placeholder="Work remarks"
              />
            </div>
          </div>
        </section>

        {/* 2. product changes */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wider">Product / Work Lines</h2>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Serial numbers are posted to the truck parts ledger only after the service is completed.
            </p>
          </div>
          <ProductChangeGrid
            lines={lines}
            setLines={setLines}
            products={products}
            employees={employees}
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
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Submitted By</p>
                <p className="mt-1 font-semibold">{form.SUBMITTED_BY || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Submitted On</p>
                <p className="mt-1 font-semibold">{form.SUBMITTED_DATE ? fmtDT(form.SUBMITTED_DATE) : "—"}</p>
              </div>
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
                    <Label className="text-xs">Approval / Rejection Remarks *</Label>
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
                  min={nowDateTimeInput()}
                  value={form.SERVICE_DONE_DATE}
                  onChange={(e) => setFormKey("SERVICE_DONE_DATE", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Service Odometer *</Label>
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    value={form.SERVICE_DONE_ODOMETER}
                    onChange={(e) => setFormKey("SERVICE_DONE_ODOMETER", e.target.value)}
                    disabled={completionReadOnly}
                    className="h-9 text-xs pr-10"
                    placeholder="0"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Km
                  </span>
                </div>
              </div>
              <div>
                <Label className="text-xs">Serviced By *</Label>
                <div
                  className="flex h-9 items-center gap-1.5 rounded-md border bg-muted/50 px-2 text-xs text-muted-foreground"
                  title="Taken from the logged-in user and cannot be changed"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{completionServicedByName || "—"}</span>
                </div>
              </div>
              <div>
                <Label className="text-xs">Total Labour Cost</Label>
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
                <Label className="text-xs">Total Spare Parts Cost</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.TOTAL_SPARE_PARTS_COST || ""}
                  onChange={(e) => setFormKey("TOTAL_SPARE_PARTS_COST", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label className="text-xs">Other Charges</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.OTHER_CHARGES || ""}
                  onChange={(e) => setFormKey("OTHER_CHARGES", e.target.value)}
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
                  min={todayInput()}
                  value={form.NEXT_SERVICE_DUE_DATE}
                  onChange={(e) => setFormKey("NEXT_SERVICE_DUE_DATE", e.target.value)}
                  disabled={completionReadOnly}
                  className="h-9 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Replaced Parts Details</Label>
                <Textarea
                  value={form.SERVICE_REPLACED_PARTS || ""}
                  onChange={(e) => setFormKey("SERVICE_REPLACED_PARTS", e.target.value)}
                  disabled={completionReadOnly}
                  className="min-h-[60px] text-xs"
                  placeholder="Parts replaced"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Final Inspection Remarks</Label>
                <Textarea
                  value={form.FINAL_INSPECTION_REMARKS || ""}
                  onChange={(e) => setFormKey("FINAL_INSPECTION_REMARKS", e.target.value)}
                  disabled={completionReadOnly}
                  className="min-h-[60px] text-xs"
                  placeholder="Final inspection remarks"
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

            <div className="mt-4 rounded-lg border bg-muted/20 p-3">
              <div className="mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Product Serial Numbers
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Old / new serial numbers are recorded at service completion and posted to the
                  truck&apos;s installed-product ledger.
                </p>
              </div>
              {lines.length === 0 ? (
                <p className="py-2 text-xs text-muted-foreground">
                  No product / work lines on this job card.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border bg-background">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="w-10 p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">#</th>
                        <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Product / Part</th>
                        <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">Old Serial No</th>
                        <th className="p-2 text-left text-[10px] font-semibold uppercase text-muted-foreground">New Serial No</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line, idx) => (
                        <tr key={line.key} className="border-b last:border-0">
                          <td className="p-2 text-xs">{idx + 1}</td>
                          <td className="p-2 text-xs">{line.PRODUCT_NAME || "—"}</td>
                          <td className="p-2">
                            <Input
                              value={line.OLD_SERIAL_NO}
                              onChange={(e) => updateLineSerial(line.key, "OLD_SERIAL_NO", e.target.value)}
                              disabled={!canComplete}
                              maxLength={100}
                              className="h-8 text-xs font-mono"
                              placeholder="Old serial"
                            />
                          </td>
                          <td className="p-2">
                            <Input
                              value={line.NEW_SERIAL_NO}
                              onChange={(e) => updateLineSerial(line.key, "NEW_SERIAL_NO", e.target.value)}
                              disabled={!canComplete}
                              maxLength={100}
                              className="h-8 text-xs font-mono"
                              placeholder="New serial"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Grand Total
              </p>
              <p className="mt-1 text-lg font-semibold">{money(grandTotalOf(form))}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Total Labour Cost {money(numOrNull(form.SERVICE_COST))} + Total Spare Parts Cost {money(numOrNull(form.TOTAL_SPARE_PARTS_COST))} + Other Charges {money(numOrNull(form.OTHER_CHARGES))}
              </p>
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

        {/* 5. before / after service photos */}
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          {form.jcNo ? (
            <ServicePhotosPanel
              jcNo={String(form.jcNo)}
              photos={photos}
              readOnly={viewOnly || status === "CL"}
              canManage={canEditJobCard}
              onChanged={refetchPhotos}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Save the job card as a draft to attach before / after service photos.
            </p>
          )}
        </section>
      </div>

      {/* print-only document, so Ctrl+P / Print from the form is professional */}
      <div className="hidden print:block">
        <JobCardDocument
          form={form}
          lines={lines}
          trucks={trucks}
          serviceTypes={serviceTypes}
          priorities={priorities}
          employees={employees}
          jobCardStatuses={jobCardStatuses}
        />
      </div>
    </div>
  );
}
