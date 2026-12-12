"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Plus, Search, Pencil, Trash2, Download, Eye, Loader2, FileText, Send, MessageSquare } from "lucide-react";
import PurchaseGrnReview from "./purchase-grn-review";
import BatchTab from "@/components/BatchTab";
import WizardShell from "@/components/wizard/WizardShell";
import WizardSection from "@/components/wizard/WizardSection";
import DetailGrid from "@/components/wizard/DetailGrid";
import UnitConversionPanel from "@/components/UnitConversionPanel";
import {
  HDR_STEP,
  DTL_STEP,
  REVIEW_STEP,
  lineStepKey,
  SECTION_ORDER,
  type FieldGroup,
  type StepErrors,
  type FieldDescriptor,
} from "@/components/wizard/types";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import {
  fetchPurchaseGrns,
  addPurchaseGrn,
  updatePurchaseGrn,
  deletePurchaseGrnHdr,
  fetchPurchaseGrnHdr,
  fetchPurchaseGrnDtls,
  clearPurchaseGrnMasterError,
  submitPurchaseGrn,
  PurchaseGrnGridData,
} from "@/lib/purchaseGrnMasterSlice";
import { fetchPurchaseOrderHdr, fetchPurchaseOrderDtls } from "@/lib/purchaseOrderMasterSlice";
import { fetchPurchaseInvoiceDtls } from "@/lib/purchaseInvoiceMasterSlice";
import { fetchBatchesBySource, addBatch, type BatchMasterData } from "@/lib/batchMasterSlice";
import { useApiQuery } from "@/lib/reduxQuery";
import { API_URL } from "@/lib/config";
import { formatDate, clampNonNegative, validatePositiveNumber, validateNonNegativeNumber, validateDateRange, validateTanzaniaPhone, formatTanzaniaPhone } from "@/lib/validation";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPurchaseGrnPdf, purchaseGrnPdfFileName } from "@/lib/purchaseGrnPdf";
import { useToast, DEFAULT_TOAST_DURATION } from "@/hooks/use-toast";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
import DocumentConversationView from "@/components/DocumentConversationView";
import DocumentConversationDialog from "@/components/DocumentConversationDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import SubmitGateBanner from "@/components/SubmitGateBanner";
import { findPendingEntry, isEntrySubmitted, SUBMIT_BEFORE_ADD_MESSAGE } from "@/lib/entrySubmit";

const PAGE_SIZES = [10, 25, 50, "ALL"] as const;

/* Status Entry moves CF -> CL when the GRN is submitted, so a saved but
   unsubmitted GRN reads as Pending for Submitted instead of leaking a raw
   Draft / Inactive code. */
const entryLabel = (s: any) => {
  const v = String(s).toUpperCase();
  return v === "CL" || v === "SUBMITTED" ? "Submitted" : "Pending for Submitted";
};

const entryBadgeClass = (s: any) => {
  const v = String(s).toUpperCase();
  return v === "CL" || v === "SUBMITTED"
    ? "bg-green-500/10 text-green-600 border-green-200"
    : "bg-orange-500/10 text-orange-600 border-orange-200";
};

const fmtDate = (d: any) => {
  if (!d) return "";
  const s = String(d);
  if (s.startsWith("0001") || s.startsWith("1900")) return "";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "";
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
};

/* Driver phone entry: the field keeps the Tanzanian +255 prefix and is capped
   at the nine subscriber digits, so a typed 0712345678 and a pasted
   +255 712 345 678 both end up as +255XXXXXXXXX. Grouping spaces are added on
   blur by formatTanzaniaPhone. */
const normaliseDriverPhone = (value: any): string => {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.startsWith("255")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  digits = digits.slice(0, 9);
  return digits ? `+255${digits}` : "";
};

export default function PurchaseGrnPage() {
  const dispatch = useAppDispatch();
  const { items, loading, error } = useAppSelector((s) => s.purchaseGrnMaster);
  const { user } = useAppSelector((state) => state.auth);
  const { toast } = useToast();

  /* Company / Camp / Store are the logged-in user's, so a new record is filled
     from the session rather than picked. They stay editable in case a user
     needs to change them - the backend stores whatever header values are sent. */
  const activeCompanyId = user?.context?.companyId ?? user?.companies?.[0]?.companyId ?? null;
  const sessionEmployee = user?.employee ?? null;
  const sessionEmployeeDefaults = useMemo(
    () => ({
      companyId: sessionEmployee?.companyId ?? activeCompanyId ?? null,
      campId: sessionEmployee?.campId ?? user?.context?.campId ?? null,
      storeId: sessionEmployee?.storeId ?? user?.context?.storeId ?? null,
    }),
    [
      sessionEmployee?.companyId,
      sessionEmployee?.campId,
      sessionEmployee?.storeId,
      user?.context,
      activeCompanyId,
      user?.companies,
    ]
  );

  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseGrnGridData | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [stepErrors, setStepErrors] = useState<StepErrors>({});
  const [lineErrors, setLineErrors] = useState<StepErrors>({});
  const [focusRequest, setFocusRequest] = useState<{ key: string; nonce: number } | null>(null);
  const [batchDialogRequest, setBatchDialogRequest] = useState<{ dtlId: string; nonce: number } | null>(null);
  const [pendingBatches, setPendingBatches] = useState<BatchMasterData[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  /* PDF preview state - shared by the View/Download actions on every saved row. */
  const [pdfLoadingRef, setPdfLoadingRef] = useState<string | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState("purchase-grn.pdf");
  const pdfDocRef = useRef<any>(null);
  const [submittingRef, setSubmittingRef] = useState<string | null>(null);
  const [conversationFor, setConversationFor] = useState<{ no: string; statusEntry?: string } | null>(null);

  const currentGrnNo = editing
    ? String(editing.grnNo ?? editing.PURCHASE_GRN_REF_NO ?? "")
    : String(form.PURCHASE_GRN_REF_NO ?? "");

  /* A submitted GRN is a closed stock movement: its batches become view-only.
     The form value is authoritative once the header has loaded; the grid row is
     the fallback while it is still loading. */
  const grnSubmitted = [form.STATUS_ENTRY, editing?.STATUS_ENTRY].some(
    (v) => String(v ?? "").trim().toUpperCase() === "CL"
  );

  /* Block creating a new GRN until the current one has been submitted. */
  const pendingEntry = useMemo(() => findPendingEntry(Array.isArray(items) ? items : []), [items]);
  const isAddBlocked = pendingEntry !== null;

  /* The current page's link id (VMaster.TBL_LINKS_AND_PAGES); stored on each
     record so DMS/reporting can scope by page. Fallback is the Purchase GRN
     page id for when the navigation has not loaded yet. */
  const linkPagesId = useLinkPagesId(282);

  const role = useMemo(() => {
    if (typeof window !== "undefined") {
      const userJson = localStorage.getItem("user");
      if (userJson) {
        try { return JSON.parse(userJson).role || "Manager"; } catch { }
      }
    }
    return "Manager";
  }, []);
  /* The delete procs accept exactly the role "Admin" - the role master only
     has "Admin", "Manager", "Purchase Clerk" and "super Admin", so any other
     name would be refused by the database half way through the save. */
  const isAdmin = role === "Admin";

  const fetchList = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Request failed");
    const json = await res.json();
    return json.data || [];
  };

  const { data: companies } = useApiQuery("grn-master-companies", () => fetchList(`${API_URL}/company-master`));
  const { data: camps } = useApiQuery("grn-master-camps", () => fetchList(`${API_URL}/camp-master`));
  const { data: stores } = useApiQuery("grn-master-stores", () => fetchList(`${API_URL}/store-master`));
  const { data: locations } = useApiQuery("grn-master-locations", () => fetchList(`${API_URL}/location-master`));
  const { data: currencies } = useApiQuery("grn-master-currencies", () => fetchList(`${API_URL}/currency-master`));
  const { data: statuses } = useApiQuery("grn-master-statuses", () => fetchList(`${API_URL}/status-master/load?includeInactive=false`));
  const { data: mainCategories } = useApiQuery("grn-master-main-categories", () => fetchList(`${API_URL}/product-main-category`));
  const { data: subCategories } = useApiQuery("grn-master-sub-categories", () => fetchList(`${API_URL}/product-sub-category`));
  const { data: products } = useApiQuery("grn-master-products", () => fetchList(`${API_URL}/product-master`));
  const { data: uoms } = useApiQuery("grn-master-uoms", () => fetchList(`${API_URL}/uom-master`));
  const { data: racks } = useApiQuery("grn-master-racks", () => fetchList(`${API_URL}/rack-master`));
  const { data: partners } = useApiQuery("grn-master-suppliers", () => fetchList(`${API_URL}/business-partner-master?status=AC`));
  const { data: purchaseOrders } = useApiQuery("grn-master-purchase-orders", () => fetchList(`${API_URL}/purchase-order`));
  const { data: purchaseInvoices } = useApiQuery("grn-master-purchase-invoices", () => fetchList(`${API_URL}/purchase-invoice`));

  const opt = (rows: any[] | undefined, valueKey: string, labelKey: string) =>
    (Array.isArray(rows) ? rows : []).map((r: any) => ({
      value: String(r[valueKey] ?? ""),
      label: String(r[labelKey] ?? ""),
    }));

  const labelOf = (options: { value: string; label: string }[], v: any) =>
    (options || []).find((o) => o.value === String(v ?? ""))?.label || "";

  /* Company is session-owned, so the dropdown only ever carries the session's
     company. The row's current value is merged back in when editing so a stored
     company can never blank the field, even if the session points elsewhere. */
  const companyOptions = useMemo(() => {
    const sessionId = sessionEmployeeDefaults.companyId != null ? String(sessionEmployeeDefaults.companyId) : "";
    const all = opt(companies, "COMPANY_ID", "COMPANY_NAME").filter((o) => o.value);
    const list = sessionId ? all.filter((o) => o.value === sessionId) : all;
    const own = String(form.COMPANY_ID ?? "").trim();
    if (own && !list.some((o) => o.value === own)) {
      const cur = all.find((o) => o.value === own);
      if (cur) list.unshift(cur);
    }
    return list;
  }, [companies, sessionEmployeeDefaults.companyId, form.COMPANY_ID]);
  const campOptions = useMemo(() => opt(camps, "CAMP_ID", "CAMP_NAME").filter((o) => o.value), [camps]);
  const storeOptions = useMemo(
    () =>
      (Array.isArray(stores) ? stores : []).map((r: any) => ({
        value: String(r.STORE_ID ?? r.Store_Id ?? ""),
        label: String(r.STORE_NAME ?? r.Store_Name ?? ""),
      })).filter((o) => o.value),
    [stores]
  );
  const locationOptions = useMemo(() => opt(locations, "LOCATION_ID", "LOCATION_NAME").filter((o) => o.value), [locations]);
  const currencyOptions = useMemo(() => opt(currencies, "CURRENCY_ID", "CURRENCY_NAME").filter((o) => o.value), [currencies]);
  const statusOptions = useMemo(
    () =>
      (Array.isArray(statuses) ? statuses : []).map((s: any) => ({
        value: String(s.statusId ?? ""),
        label: s.displayText || s.statusName || "",
      })).filter((o) => o.value),
    [statuses]
  );

  /* Supplier / business partner dropdown - supplier type only. */
  const supplierOptions = useMemo(
    () =>
      (Array.isArray(partners) ? partners : [])
        .filter((p: any) => String(p.BP_TYPE ?? p.bpType ?? "").toLowerCase() === "supplier")
        .map((p: any) => ({ value: String(p.BP_ID ?? ""), label: String(p.BP_NAME ?? "") }))
        .filter((o) => o.value),
    [partners]
  );

  /* Submitted purchase orders only - a GRN is always raised against an
     approved / submitted order. */
  const poOptions = useMemo(
    () =>
      (Array.isArray(purchaseOrders) ? purchaseOrders : [])
        .filter((p: any) => String(p.STATUS_ENTRY ?? p.statusEntry ?? "").toUpperCase() === "CL")
        .map((p: any) => {
          const no = String(p.PURCHASE_ORDER_NO ?? p.purchaseOrderNo ?? "");
          const supplier = p.supplierName ?? p.SUPPLIER_NAME ?? "";
          return { value: no, label: supplier ? `${no} - ${supplier}` : no };
        })
        .filter((o) => o.value),
    [purchaseOrders]
  );

  /* Purchase invoices linked to the selected purchase order. A GRN's
     PURCHASE_INVOICE_REF_NO is an FK into VPurchase.TBL_PURCHASE_INVOICE_HDR,
     so it can only ever be one of the invoices already raised for that PO. The
     current value is merged back in when editing so a stored ref never blanks. */
  const invoiceOptions = useMemo(() => {
    const selectedPo = String(form.PURCHASE_ORDER_NO ?? "").trim();
    const rows = Array.isArray(purchaseInvoices) ? purchaseInvoices : [];
    const all = rows
      .map((r: any) => ({
        value: String(r.purchaseInvoiceRefNo ?? r.PURCHASE_INVOICE_REF_NO ?? ""),
        label: String(r.purchaseInvoiceRefNo ?? r.PURCHASE_INVOICE_REF_NO ?? ""),
        poNo: String(r.purchaseOrderNo ?? r.PURCHASE_ORDER_NO ?? ""),
      }))
      .filter((o) => o.value);
    const list = selectedPo ? all.filter((o) => o.poNo === selectedPo) : all;
    const own = String(form.PURCHASE_INVOICE_REF_NO ?? "").trim();
    if (own && !list.some((o) => o.value === own)) {
      const cur = all.find((o) => o.value === own);
      if (cur) list.unshift(cur);
    }
    return list.map((o) => ({ value: o.value, label: o.label }));
  }, [purchaseInvoices, form.PURCHASE_ORDER_NO, form.PURCHASE_INVOICE_REF_NO]);

  /* The GRN status is set at creation: a new record starts at DRAFT, resolved
     from the status master by STATUS_CODE so no numeric id is hard-coded. */
  const statusIdFor = (code: string) =>
    String(
      (Array.isArray(statuses) ? statuses : []).find(
        (s: any) => String(s.statusCode ?? s.STATUS_CODE ?? "") === code
      )?.statusId ?? ""
    );
  const draftStatusId = statusIdFor("DRAFT");

  const mainCategoryOptions = useMemo(() => opt(mainCategories, "MAIN_CATEGORY_ID", "MAIN_CATEGORY_NAME").filter((o) => o.value), [mainCategories]);
  const uomOptions = useMemo(() => opt(uoms, "UOM_ID", "UOM_NAME").filter((o) => o.value), [uoms]);
  const rackOptions = useMemo(
    () =>
      (Array.isArray(racks) ? racks : []).map((r: any) => ({
        value: String(r.RACK_ID ?? ""),
        label: String(r.RACK_NAME ?? r.RACK_NO ?? ""),
      })).filter((o) => o.value),
    [racks]
  );

  const subCategoryOptionsFor = (mainId?: any) =>
    (Array.isArray(subCategories) ? subCategories : [])
      .filter((s: any) => !mainId || String(s.MAIN_CATEGORY_ID) === String(mainId))
      .map((s: any) => ({ value: String(s.SUB_CATEGORY_ID), label: s.SUB_CATEGORY_NAME }));

  const productOptionsFor = (companyId?: any, mainId?: any) =>
    (Array.isArray(products) ? products : [])
      .filter((p: any) => (!companyId || String(p.COMPANY_ID) === String(companyId)) && (!mainId || String(p.MAIN_CATEGORY_ID) === String(mainId)))
      .map((p: any) => ({ value: String(p.PRODUCT_ID), label: p.PRODUCT_NAME }));

  const productOf = (id: any) =>
    (Array.isArray(products) ? products : []).find((p: any) => String(p.PRODUCT_ID) === String(id));

  const filtered = useMemo(() => {
    if (!Array.isArray(items)) return [];
    return items.filter((d: any) => {
      const searchable = [
        d.grnNo,
        d.PURCHASE_GRN_REF_NO,
        d.PURCHASE_ORDER_NO,
        d.companyName,
        d.campName,
        d.storeName,
        d.locationName,
        d.supplierName,
        d.currencyName,
        d.statusName,
        d.STATUS_NAME,
      ].join(" ").toLowerCase();
      return searchable.includes(search.toLowerCase());
    }).sort((a: any, b: any) =>
      (b.grnNo || b.PURCHASE_GRN_REF_NO || "") > (a.grnNo || a.PURCHASE_GRN_REF_NO || "") ? 1 : -1
    );
  }, [items, search]);

  const effectivePageSize: number | "ALL" = pageSize === "ALL" ? "ALL" : pageSize > filtered.length ? "ALL" : pageSize;
  const availablePageSizes = (PAGE_SIZES as readonly (number | "ALL")[]).filter((s) => s === "ALL" || s <= filtered.length);
  const totalPages = effectivePageSize === "ALL" ? 1 : Math.ceil(filtered.length / effectivePageSize);
  const paginated = useMemo(() => {
    if (effectivePageSize === "ALL") return filtered;
    const start = (currentPage - 1) * effectivePageSize;
    return filtered.slice(start, start + effectivePageSize);
  }, [filtered, currentPage, effectivePageSize]);

  useEffect(() => {
    dispatch(fetchPurchaseGrns({}));
  }, [dispatch]);

  useEffect(() => {
    if (editing) return;
    if (!draftStatusId) return;
    if (form.STATUS_ID) return;
    setForm((prev) => (prev.STATUS_ID ? prev : { ...prev, STATUS_ID: draftStatusId }));
  }, [draftStatusId, editing, form.STATUS_ID]);

  useEffect(() => {
    if (error) {
      toast({ variant: "destructive", title: "Error", description: error, duration: DEFAULT_TOAST_DURATION });
      dispatch(clearPurchaseGrnMasterError());
    }
  }, [error, dispatch, toast]);

  const newKey = () =>
    (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random();

  const emptyDtl = (lineNo: number) => ({
    key: newKey(),
    PURCHASE_GRN_DTL_ID: undefined as number | undefined,
    PURCHASE_ORDER_NO: "",
    PURCHASE_ORDER_DTL_ID: undefined as number | undefined,
    PURCHASE_INVOICE_DTL_ID: undefined as number | undefined,
    LINE_NO: lineNo,
    MAIN_CATEGORY_ID: undefined as number | undefined,
    SUB_CATEGORY_ID: undefined as number | undefined,
    PRODUCT_ID: undefined as number | undefined,
    NO_OF_PCS_PER_PACKING: "",
    PO_QUANTITY: "",
    ALREADY_RECEIVED_QTY: 0,
    BALANCE_TO_RECEIVE_QTY: "",
    RECEIVED_QUANTITY: "",
    REJECTED_QUANTITY: 0,
    ACCEPTED_QUANTITY: "",
    UOM_ID: undefined as number | undefined,
    ALT_QUANTITY: "",
    ALT_UOM_ID: undefined as number | undefined,
    RATE_FC: "",
    TOTAL_COST_FC: "",
    EXCHANGE_RATE: "",
    RATE_LC: "",
    TOTAL_COST_LC: "",
    BATCH_NO: "",
    SERIAL_NO: "",
    MANUFACTURE_DATE: "",
    EXPIRY_DATE: "",
    RACK_ID: undefined as number | undefined,
    REJECTION_REMARKS: "",
    REMARKS: "",
    STATUS_ENTRY: "CF",
    BATCH_MAPPED_QUANTITY: 0,
    BALANCE_TO_MAP_BATCH_QTY: "",
  });

  const [dtls, setDtls] = useState<any[]>([]);
  const [deletedIds, setDeletedIds] = useState<number[]>([]);

  const emptyForm = () => ({
    PURCHASE_GRN_REF_NO: "",
    PURCHASE_GRN_DATE: fmtDate(new Date()),
    PURCHASE_ORDER_NO: "",
    /* Company / Camp / Store come from the session. */
    COMPANY_ID: sessionEmployeeDefaults.companyId != null ? String(sessionEmployeeDefaults.companyId) : "",
    CAMP_ID: sessionEmployeeDefaults.campId != null ? String(sessionEmployeeDefaults.campId) : "",
    STORE_ID: sessionEmployeeDefaults.storeId != null ? String(sessionEmployeeDefaults.storeId) : "",
    LOCATION_ID: "",
    SUPPLIER_BP_ID: "",
    SUPPLIER_DELIVERY_NOTE_NO: "",
    SUPPLIER_DELIVERY_NOTE_DATE: "",
    PURCHASE_INVOICE_REF_NO: "",
    CONTAINER_NO: "",
    VEHICLE_SOURCE_STATUS: "",
    VEHICLE_ID: "",
    VEHICLE_NAME: "",
    DRIVER_NAME: "",
    DRIVER_PHONE_NUMBER: "",
    SEAL_NUMBER: "",
    CURRENCY_ID: "",
    EXCHANGE_RATE: "",
    STATUS_ID: "",
    REMARKS: "",
    STATUS_ENTRY: "CF",
    LINK_PAGES_ID: String(linkPagesId),
  });

  /* Selecting the currency stamps the document rate from the master, exactly
     like the purchase order / opening stock screens. */
  const handleCurrencyChange = (value: string) => {
    const cur = (Array.isArray(currencies) ? currencies : []).find(
      (c: any) => String(c.CURRENCY_ID) === String(value)
    );
    const rate = cur?.EXCHANGE_RATE ?? cur?.Exchange_Rate;
    setForm((prev) => ({
      ...prev,
      CURRENCY_ID: value,
      EXCHANGE_RATE:
        rate !== undefined && rate !== null && rate !== "" ? String(rate) : prev.EXCHANGE_RATE,
    }));
  };

  /* ---- line computations (preview only - the backend recomputes) ---- */
  const acceptedQty = (r: any) =>
    Math.max(0, (Number(r.RECEIVED_QUANTITY || 0) || 0) - (Number(r.REJECTED_QUANTITY || 0) || 0));

  const altQty = (r: any) => {
    const accepted = acceptedQty(r);
    const pcs = Number(r.NO_OF_PCS_PER_PACKING);
    if (r.NO_OF_PCS_PER_PACKING === "" || r.NO_OF_PCS_PER_PACKING == null || isNaN(pcs) || pcs <= 0) return "";
    return (accepted / pcs).toFixed(3);
  };

  const balanceQty = (r: any) => {
    const poQty = Number(r.PO_QUANTITY);
    const already = Number(r.ALREADY_RECEIVED_QTY || 0) || 0;
    if (r.PO_QUANTITY === "" || r.PO_QUANTITY == null || isNaN(poQty)) return "";
    return (poQty - already).toFixed(3);
  };

  const lineAmounts = (r: any, headerRate: any) => {
    const accepted = acceptedQty(r);
    const rate = Number(r.RATE_FC || 0) || 0;
    const exRate = Number(headerRate) > 0 ? Number(headerRate) : 0;
    return {
      TOTAL_COST_FC: (accepted * rate).toFixed(3),
      RATE_LC: (rate * exRate).toFixed(3),
      TOTAL_COST_LC: (accepted * rate * exRate).toFixed(3),
    };
  };

  const updateDtl = (key: string, field: string, value: any) => {
    setDtls((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        if (field === "MAIN_CATEGORY_ID") {
          return { ...r, MAIN_CATEGORY_ID: value, SUB_CATEGORY_ID: undefined, PRODUCT_ID: undefined, NO_OF_PCS_PER_PACKING: "", UOM_ID: undefined, ALT_UOM_ID: undefined, ALT_QUANTITY: "" };
        }
        if (field === "PRODUCT_ID") {
          const p = productOf(value);
          if (!p) return { ...r, PRODUCT_ID: value };
          return {
            ...r,
            PRODUCT_ID: value,
            MAIN_CATEGORY_ID: p.MAIN_CATEGORY_ID != null ? Number(p.MAIN_CATEGORY_ID) : r.MAIN_CATEGORY_ID,
            SUB_CATEGORY_ID: p.SUB_CATEGORY_ID != null ? Number(p.SUB_CATEGORY_ID) : r.SUB_CATEGORY_ID,
            NO_OF_PCS_PER_PACKING: p.NO_OF_PCS_PER_PACKING != null && p.NO_OF_PCS_PER_PACKING !== "" ? String(p.NO_OF_PCS_PER_PACKING) : r.NO_OF_PCS_PER_PACKING,
            UOM_ID: p.UOM_ID != null ? Number(p.UOM_ID) : r.UOM_ID,
            ALT_UOM_ID: p.ALTERNATE_UOM_ID != null ? Number(p.ALTERNATE_UOM_ID) : r.ALT_UOM_ID,
          };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const renumberDtls = (rows: any[]) => rows.map((r, i) => ({ ...r, LINE_NO: i + 1 }));

  /* The Batch tab reports the batches currently mapped for this document; the
     mapped quantity per line and the balance still to map are mirrored onto the
     detail rows so an Update persists them (BATCH_MAPPED_QUANTITY /
     BALANCE_TO_MAP_BATCH_QTY).

     Before the GRN is stored a line has no detail id yet, so the batches are
     keyed by the line's own row key. The line number moves when a line above
     is removed, the row key does not - so the batches stay on their line. */
  const syncBatchQty = useCallback((batches: any[]) => {
    const mapped = new Map<string, number>();
    (Array.isArray(batches) ? batches : []).forEach((b: any) => {
      const id = b?.BATCH_SOURCE_DTL_ID;
      if (id == null) return;
      const k = String(id);
      mapped.set(k, (mapped.get(k) || 0) + (Number(b.BATCH_QTY) || 0));
    });
    setDtls((prev) =>
      prev.map((r: any) => {
        const accepted = Math.max(
          0,
          (Number(r.RECEIVED_QUANTITY || 0) || 0) - (Number(r.REJECTED_QUANTITY || 0) || 0)
        );
        const m = r.PURCHASE_GRN_DTL_ID
          ? mapped.get(String(r.PURCHASE_GRN_DTL_ID)) || 0
          : mapped.get(String(r.key)) || 0;
        const balance = (accepted - m).toFixed(3);
        if (
          Number(r.BATCH_MAPPED_QUANTITY || 0) === m &&
          String(r.BALANCE_TO_MAP_BATCH_QTY ?? "") === balance
        ) {
          return r;
        }
        return { ...r, BATCH_MAPPED_QUANTITY: m, BALANCE_TO_MAP_BATCH_QTY: balance };
      })
    );
  }, []);

  const addDtl = () => {
    setDtls((prev) => renumberDtls([...prev, emptyDtl(prev.length + 1)]));
  };

  const removeDtl = (key: string) => {
    const row = dtls.find((r) => r.key === key);
    /* A line that is already stored is removed by the database, and that is an
       Admin only action - the delete proc refuses any other role. A line that
       was never stored is only dropped from the screen. */
    if (row?.PURCHASE_GRN_DTL_ID && !isAdmin) {
      toast({
        title: "Only an Admin can remove a saved Purchase GRN line",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    if (row?.PURCHASE_GRN_DTL_ID) {
      setDeletedIds((d) => [...d, Number(row.PURCHASE_GRN_DTL_ID)]);
    }
    setDtls((prev) => renumberDtls(prev.filter((r) => r.key !== key)));
  };

  /* Map each PO detail line to its Purchase Invoice detail line. GRN lines
     store both ids, so the invoice link survives edits. */
  const invoiceDtlByPoDtl = async (invoiceRef: string): Promise<Map<number, number>> => {
    const map = new Map<number, number>();
    if (!invoiceRef) return map;
    try {
      const rows: any[] = await dispatch(fetchPurchaseInvoiceDtls(invoiceRef)).unwrap();
      for (const r of Array.isArray(rows) ? rows : []) {
        const poDtl = r?.PURCHASE_ORDER_DTL_ID;
        const invDtl = r?.PURCHASE_INVOICE_DTL_ID ?? r?.ID;
        if (poDtl != null && invDtl != null) map.set(Number(poDtl), Number(invDtl));
      }
    } catch {
      /* invoice lines are optional - leave the link empty if they fail */
    }
    return map;
  };

  const onInvoiceChange = async (invoiceRef: string) => {
    setForm((prev) => ({ ...prev, PURCHASE_INVOICE_REF_NO: invoiceRef }));
    const map = await invoiceDtlByPoDtl(invoiceRef);
    setDtls((prev) =>
      prev.map((r: any) => ({
        ...r,
        PURCHASE_INVOICE_DTL_ID:
          r.PURCHASE_ORDER_DTL_ID != null ? map.get(Number(r.PURCHASE_ORDER_DTL_ID)) : undefined,
      }))
    );
  };

  /* Pull the purchase order header (supplier / currency / rate / destination)
     and its lines, then append one GRN line per order line carrying the ordered
     qty and rate. Lines already imported into this GRN are skipped. */
  const importFromPurchaseOrder = async (poNo: string) => {
    try {
      const [hdr, lines]: any[] = await Promise.all([
        dispatch(fetchPurchaseOrderHdr(poNo)).unwrap(),
        dispatch(fetchPurchaseOrderDtls(poNo)).unwrap(),
      ]);
      const toStr = (x: any) => (x == null || x === "" ? "" : String(x));
      setForm((prev) => ({
        ...prev,
        PURCHASE_ORDER_NO: poNo,
        SUPPLIER_BP_ID: prev.SUPPLIER_BP_ID || toStr(hdr?.SUPPLIER_BP_ID),
        CURRENCY_ID: prev.CURRENCY_ID || toStr(hdr?.CURRENCY_ID),
        EXCHANGE_RATE:
          prev.EXCHANGE_RATE ||
          (hdr?.EXCHANGE_RATE != null ? String(hdr.EXCHANGE_RATE) : ""),
        STORE_ID: prev.STORE_ID || toStr(hdr?.PO_STORE_ID),
        LOCATION_ID: prev.LOCATION_ID || toStr(hdr?.DELIVERY_LOCATION_ID),
      }));

      const newRows: any[] = [];
      let skipped = 0;
      const invoiceMap = await invoiceDtlByPoDtl(String(form.PURCHASE_INVOICE_REF_NO || ""));
      for (const p of (Array.isArray(lines) ? lines : [])) {
        const dId = p.PURCHASE_ORDER_DTL_ID;
        if (dId != null && dtls.some((r) => String(r.PURCHASE_ORDER_DTL_ID) === String(dId))) {
          skipped += 1;
          continue;
        }
        const poQty = p.TOTAL_QUANTITY ?? "";
        newRows.push({
          key: newKey(),
          PURCHASE_GRN_DTL_ID: undefined,
          PURCHASE_ORDER_NO: poNo,
          PURCHASE_ORDER_DTL_ID: dId != null ? Number(dId) : undefined,
          PURCHASE_INVOICE_DTL_ID:
            dId != null ? invoiceMap.get(Number(dId)) : undefined,
          LINE_NO: 0,
          MAIN_CATEGORY_ID: p.MAIN_CATEGORY_ID != null ? Number(p.MAIN_CATEGORY_ID) : undefined,
          MAIN_CATEGORY_NAME: p.MAIN_CATEGORY_NAME || "",
          SUB_CATEGORY_ID: p.SUB_CATEGORY_ID != null ? Number(p.SUB_CATEGORY_ID) : undefined,
          SUB_CATEGORY_NAME: p.SUB_CATEGORY_NAME || "",
          PRODUCT_ID: p.PRODUCT_ID != null ? Number(p.PRODUCT_ID) : undefined,
          PRODUCT_NAME: p.PRODUCT_NAME || "",
          NO_OF_PCS_PER_PACKING: p.NO_OF_PCS_PER_PACKING ?? "",
          PO_QUANTITY: poQty,
          ALREADY_RECEIVED_QTY: 0,
          BALANCE_TO_RECEIVE_QTY: poQty,
          RECEIVED_QUANTITY: poQty,
          REJECTED_QUANTITY: 0,
          ACCEPTED_QUANTITY: "",
          UOM_ID: p.UOM_ID != null ? Number(p.UOM_ID) : undefined,
          UOM_NAME: p.UOM_NAME || "",
          ALT_QUANTITY: "",
          ALT_UOM_ID: p.ALT_UOM_ID != null ? Number(p.ALT_UOM_ID) : undefined,
          ALT_UOM_NAME: p.ALT_UOM_NAME || "",
          RATE_FC: p.RATE ?? "",
          TOTAL_COST_FC: "",
          EXCHANGE_RATE: hdr?.EXCHANGE_RATE ?? "",
          RATE_LC: "",
          TOTAL_COST_LC: "",
          BATCH_NO: "",
          SERIAL_NO: "",
          MANUFACTURE_DATE: "",
          EXPIRY_DATE: "",
          RACK_ID: undefined,
          REJECTION_REMARKS: "",
          REMARKS: p.REMARKS || "",
          STATUS_ENTRY: "AC",
          BATCH_MAPPED_QUANTITY: 0,
          BALANCE_TO_MAP_BATCH_QTY: "",
        });
      }

      setDtls((prev) => renumberDtls([...prev, ...newRows]));

      if (newRows.length === 0) {
        toast({
          title: skipped > 0
            ? "All lines of this Purchase Order are already added"
            : "This Purchase Order has no detail lines",
          variant: "destructive",
          duration: DEFAULT_TOAST_DURATION,
        });
      } else {
        toast({
          title: `${newRows.length} line(s) imported from ${poNo}${skipped ? ` - ${skipped} already added` : ""}`,
          duration: DEFAULT_TOAST_DURATION,
        });
      }
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to import purchase order lines",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    }
  };

  const onPoChange = async (poNo: string) => {
    setForm((prev) => ({ ...prev, PURCHASE_ORDER_NO: poNo }));
    if (!poNo) return;
    await importFromPurchaseOrder(poNo);
  };

  const openAdd = () => {
    if (isAddBlocked) {
      toast({ title: SUBMIT_BEFORE_ADD_MESSAGE, variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    setEditing(null);
    setForm(emptyForm());
    setDtls([]);
    setDeletedIds([]);
    setStepErrors({});
    setLineErrors({});
    setFocusRequest(null);
    setPendingBatches([]);
    setDialogOpen(true);
  };

  const openEdit = async (item: any) => {
    setEditing(item);
    try {
      const refNo = item.grnNo ?? item.PURCHASE_GRN_REF_NO ?? item.refNo;
      const hdr: any = await dispatch(fetchPurchaseGrnHdr({ refNo, linkPagesId })).unwrap();
      const toStr = (v: any) => (v == null || v === "" ? "" : String(v));
      setForm({
        SNO: hdr.SNO != null ? Number(hdr.SNO) : undefined,
        PURCHASE_GRN_REF_NO: hdr.PURCHASE_GRN_REF_NO || refNo || "",
        PURCHASE_GRN_DATE: fmtDate(hdr.PURCHASE_GRN_DATE),
        PURCHASE_ORDER_NO: hdr.PURCHASE_ORDER_NO || "",
        COMPANY_ID: toStr(hdr.COMPANY_ID),
        CAMP_ID: toStr(hdr.CAMP_ID),
        STORE_ID: toStr(hdr.STORE_ID),
        LOCATION_ID: toStr(hdr.LOCATION_ID),
        SUPPLIER_BP_ID: toStr(hdr.SUPPLIER_BP_ID),
        SUPPLIER_DELIVERY_NOTE_NO: hdr.SUPPLIER_DELIVERY_NOTE_NO || "",
        SUPPLIER_DELIVERY_NOTE_DATE: fmtDate(hdr.SUPPLIER_DELIVERY_NOTE_DATE),
        PURCHASE_INVOICE_REF_NO: hdr.PURCHASE_INVOICE_REF_NO || "",
        CONTAINER_NO: hdr.CONTAINER_NO || "",
        VEHICLE_SOURCE_STATUS: hdr.VEHICLE_SOURCE_STATUS || "",
        VEHICLE_ID: toStr(hdr.VEHICLE_ID),
        VEHICLE_NAME: hdr.VEHICLE_NAME || "",
        DRIVER_NAME: hdr.DRIVER_NAME || "",
        /* Existing rows may hold the number with or without the +255 prefix;
           show it in the same grouped form the field produces. A value that is
           not a valid number is left as-is so it can be corrected or cleared. */
        DRIVER_PHONE_NUMBER:
          hdr.DRIVER_PHONE_NUMBER && validateTanzaniaPhone(String(hdr.DRIVER_PHONE_NUMBER))
            ? formatTanzaniaPhone(String(hdr.DRIVER_PHONE_NUMBER))
            : hdr.DRIVER_PHONE_NUMBER || "",
        SEAL_NUMBER: hdr.SEAL_NUMBER || "",
        CURRENCY_ID: toStr(hdr.CURRENCY_ID),
        EXCHANGE_RATE: toStr(hdr.EXCHANGE_RATE ?? ""),
        STATUS_ID: toStr(hdr.STATUS_ID),
        REMARKS: hdr.REMARKS || "",
        STATUS_ENTRY: hdr.STATUS_ENTRY || "CF",
        LINK_PAGES_ID: toStr(hdr.LINK_PAGES_ID ?? linkPagesId),
      });

      const showRows: any[] = await dispatch(fetchPurchaseGrnDtls(refNo)).unwrap();
      let rows = (showRows || []).map((d: any) => ({
        key: newKey(),
        PURCHASE_GRN_DTL_ID: d.PURCHASE_GRN_DTL_ID != null ? Number(d.PURCHASE_GRN_DTL_ID) : undefined,
        PURCHASE_ORDER_NO: d.PURCHASE_ORDER_NO || "",
        PURCHASE_ORDER_DTL_ID: d.PURCHASE_ORDER_DTL_ID != null ? Number(d.PURCHASE_ORDER_DTL_ID) : undefined,
        PURCHASE_INVOICE_DTL_ID: d.PURCHASE_INVOICE_DTL_ID != null ? Number(d.PURCHASE_INVOICE_DTL_ID) : undefined,
        LINE_NO: d.LINE_NO != null ? Number(d.LINE_NO) : undefined,
        MAIN_CATEGORY_ID: d.MAIN_CATEGORY_ID != null ? Number(d.MAIN_CATEGORY_ID) : undefined,
        SUB_CATEGORY_ID: d.SUB_CATEGORY_ID != null ? Number(d.SUB_CATEGORY_ID) : undefined,
        PRODUCT_ID: d.PRODUCT_ID != null ? Number(d.PRODUCT_ID) : undefined,
        NO_OF_PCS_PER_PACKING: toStr(d.NO_OF_PCS_PER_PACKING),
        PO_QUANTITY: toStr(d.PO_QUANTITY ?? d.PO_INVOICE_QUANTITY),
        ALREADY_RECEIVED_QTY: toStr(d.ALREADY_RECEIVED_QTY),
        BALANCE_TO_RECEIVE_QTY: toStr(d.BALANCE_TO_RECEIVE_QTY),
        RECEIVED_QUANTITY: toStr(d.RECEIVED_QUANTITY),
        REJECTED_QUANTITY: toStr(d.REJECTED_QUANTITY),
        ACCEPTED_QUANTITY: toStr(d.ACCEPTED_QUANTITY),
        UOM_ID: d.UOM_ID != null ? Number(d.UOM_ID) : undefined,
        ALT_QUANTITY: toStr(d.ALT_QUANTITY),
        ALT_UOM_ID: d.ALT_UOM_ID != null ? Number(d.ALT_UOM_ID) : undefined,
        RATE_FC: toStr(d.RATE_FC),
        TOTAL_COST_FC: toStr(d.TOTAL_COST_FC),
        EXCHANGE_RATE: toStr(d.EXCHANGE_RATE),
        RATE_LC: toStr(d.RATE_LC),
        TOTAL_COST_LC: toStr(d.TOTAL_COST_LC),
        BATCH_NO: d.BATCH_NO || "",
        SERIAL_NO: d.SERIAL_NO || "",
        MANUFACTURE_DATE: fmtDate(d.MANUFACTURE_DATE),
        EXPIRY_DATE: fmtDate(d.EXPIRY_DATE),
        RACK_ID: d.RACK_ID != null ? Number(d.RACK_ID) : undefined,
        REJECTION_REMARKS: d.REJECTION_REMARKS || "",
        REMARKS: d.REMARKS || "",
        STATUS_ENTRY: d.STATUS_ENTRY || "CF",
        BATCH_MAPPED_QUANTITY: toStr(d.BATCH_MAPPED_QUANTITY),
        BALANCE_TO_MAP_BATCH_QTY: toStr(d.BALANCE_TO_MAP_BATCH_QTY),
      }));

      /* Backfill PURCHASE_INVOICE_DTL_ID for existing rows if missing */
      const invRef = String(hdr.PURCHASE_INVOICE_REF_NO || form.PURCHASE_INVOICE_REF_NO || "").trim();
      if (invRef && rows.some((r: any) => r.PURCHASE_ORDER_DTL_ID != null && r.PURCHASE_INVOICE_DTL_ID == null)) {
        try {
          const map = await invoiceDtlByPoDtl(invRef);
          rows = rows.map((r: any) => ({
            ...r,
            PURCHASE_INVOICE_DTL_ID:
              r.PURCHASE_INVOICE_DTL_ID != null
                ? r.PURCHASE_INVOICE_DTL_ID
                : r.PURCHASE_ORDER_DTL_ID != null
                ? map.get(Number(r.PURCHASE_ORDER_DTL_ID))
                : undefined,
          }));
        } catch {
          /* ignore */
        }
      }
      setDtls(renumberDtls(rows));
      setDeletedIds([]);
    } catch (e: any) {
      toast({ title: typeof e === "string" ? e : (e?.message || "Failed to load record"), variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }
    setStepErrors({});
    setLineErrors({});
    setFocusRequest(null);
    setDialogOpen(true);
  };

  const validateGrn = (): { stepErrors: StepErrors; lineErrors: StepErrors } => {
    const stepErrors: StepErrors = {};
    const lineErrors: StepErrors = {};
    const push = (step: string, message: string) => {
      if (!stepErrors[step]) stepErrors[step] = [];
      stepErrors[step].push(message);
    };
    const pushLine = (lineKey: string, message: string) => {
      if (!lineErrors[lineKey]) lineErrors[lineKey] = [];
      lineErrors[lineKey].push(message);
    };

    if (!form.PURCHASE_GRN_DATE) push(HDR_STEP, "Purchase GRN Date is required");
    if (!form.PURCHASE_ORDER_NO) push(HDR_STEP, "Purchase Order is required");
    if (!form.COMPANY_ID) push(HDR_STEP, "Company is required");
    if (!form.CAMP_ID) push(HDR_STEP, "Camp is required");
    if (!form.STORE_ID) push(HDR_STEP, "Store is required");
    if (!form.LOCATION_ID) push(HDR_STEP, "Location is required");
    if (!form.SUPPLIER_BP_ID) push(HDR_STEP, "Supplier is required");
    if (!form.CURRENCY_ID) push(HDR_STEP, "Currency is required");
    if (form.EXCHANGE_RATE === "" || form.EXCHANGE_RATE == null || !validatePositiveNumber(form.EXCHANGE_RATE)) {
      push(HDR_STEP, "Exchange Rate is required and must be greater than 0");
    }
    if (!form.STATUS_ID) push(HDR_STEP, "Status is required");
    if (form.DRIVER_PHONE_NUMBER && !validateTanzaniaPhone(String(form.DRIVER_PHONE_NUMBER))) {
      push(HDR_STEP, "Driver Phone Number must be a Tanzania mobile number (e.g. +255 712 345 678)");
    }

    const meaningful = (r: any) => r.PRODUCT_ID || r.MAIN_CATEGORY_ID;

    const validRows = dtls.filter(meaningful);
    if (validRows.length === 0) {
      push(REVIEW_STEP, "At least one purchase GRN detail line is required");
    } else {
      const lineNos = validRows.map((r: any) => String(r.LINE_NO ?? ""));
      if (new Set(lineNos).size !== lineNos.length) {
        push(REVIEW_STEP, "Line No must be unique within the same Purchase GRN");
      }
    }

    validRows.forEach((r: any) => {
      const label = `Line ${r.LINE_NO ?? "?"}`;
      if (!r.MAIN_CATEGORY_ID) pushLine(r.key, `${label}: Main Category is required`);
      if (!r.PRODUCT_ID) pushLine(r.key, `${label}: Product is required`);

      if (r.RECEIVED_QUANTITY === "" || r.RECEIVED_QUANTITY == null || !validatePositiveNumber(r.RECEIVED_QUANTITY)) {
        pushLine(r.key, `${label}: Received Quantity is required and must be greater than 0`);
      }

      if (r.REJECTED_QUANTITY !== "" && r.REJECTED_QUANTITY != null && !validateNonNegativeNumber(r.REJECTED_QUANTITY)) {
        pushLine(r.key, `${label}: Rejected Quantity cannot be negative`);
      }

      const recQty = Number(r.RECEIVED_QUANTITY || 0);
      const rejQty = Number(r.REJECTED_QUANTITY || 0);
      if (validateNonNegativeNumber(r.REJECTED_QUANTITY) && rejQty > recQty) {
        pushLine(r.key, `${label}: Rejected Quantity cannot be greater than Received Quantity`);
      }

      if (r.MANUFACTURE_DATE && r.EXPIRY_DATE) {
        if (!validateDateRange(r.MANUFACTURE_DATE, r.EXPIRY_DATE)) {
          pushLine(r.key, `${label}: Expiry Date cannot be before Manufacture Date`);
        }
      }
    });

    const broken = Object.keys(lineErrors);
    if (broken.length > 0) {
      push(DTL_STEP, `${broken.length} line${broken.length === 1 ? "" : "s"} need attention`);
    }

    return { stepErrors, lineErrors };
  };

  const handleSave = async () => {
    const { stepErrors, lineErrors } = validateGrn();
    setStepErrors(stepErrors);
    setLineErrors(lineErrors);
    const firstBad = SECTION_ORDER.find((k) => (stepErrors[k]?.length ?? 0) > 0);
    if (firstBad) {
      const firstLine = Object.keys(lineErrors)[0];
      focusOn(firstBad === DTL_STEP && firstLine ? lineStepKey(firstLine) : firstBad);
      toast({ title: stepErrors[firstBad][0], variant: "destructive", duration: DEFAULT_TOAST_DURATION });
      return;
    }

    const validRows = dtls.filter((r: any) => r.PRODUCT_ID || r.MAIN_CATEGORY_ID);

    /* Create mode: every line must carry at least one batch before the GRN can
       be created, and each line's mapped / balance quantities are derived from
       those batches so the saved lines already reflect them. The batches are
       keyed by the row key of their line (the line number moves when a line
       above is removed). */
    const mappedByLine = new Map<string, number>();
    if (!editing) {
      (pendingBatches || []).forEach((b: BatchMasterData) => {
        const ln = String(b.BATCH_SOURCE_DTL_ID ?? "");
        if (!ln) return;
        mappedByLine.set(ln, (mappedByLine.get(ln) || 0) + (Number(b.BATCH_QTY) || 0));
      });
      const missing = validRows.filter(
        (r: any) =>
          !(pendingBatches || []).some(
            (b: BatchMasterData) => String(b.BATCH_SOURCE_DTL_ID) === String(r.key)
          )
      );
      if (missing.length > 0) {
        toast({
          title: "Add at least one batch for every line before creating the Purchase GRN",
          variant: "destructive",
          duration: DEFAULT_TOAST_DURATION,
        });
        setBatchDialogRequest({ dtlId: String(missing[0].key), nonce: Date.now() });
        return;
      }
    }

    setSaving(true);
    try {
      const toNum = (v: any) => {
        if (v === "" || v === null || v === undefined) return null;
        const n = Number(v);
        return isNaN(n) ? null : Math.max(0, n);
      };
      const headerRate = toNum(form.EXCHANGE_RATE) ?? 0;
      /* The same roll-up the backend does: the total quantity is the received
         quantity, the values are the accepted amounts. */
      const totalQuantity = validRows.reduce((a, r: any) => a + (toNum(r.RECEIVED_QUANTITY) || 0), 0);
      const totalValueFc = validRows.reduce(
        (a, r: any) => a + (Number(lineAmounts(r, headerRate).TOTAL_COST_FC) || 0),
        0
      );
      const totalValueLc = validRows.reduce(
        (a, r: any) => a + (Number(lineAmounts(r, headerRate).TOTAL_COST_LC) || 0),
        0
      );
      const payload: Record<string, any> = {
        SNO: editing ? toNum(form.SNO) : undefined,
        PURCHASE_GRN_REF_NO: editing ? String(editing.grnNo ?? editing.PURCHASE_GRN_REF_NO ?? form.PURCHASE_GRN_REF_NO) : "",
        PURCHASE_GRN_DATE: form.PURCHASE_GRN_DATE || null,
        PURCHASE_ORDER_NO: form.PURCHASE_ORDER_NO || null,
        COMPANY_ID: toNum(form.COMPANY_ID),
        CAMP_ID: toNum(form.CAMP_ID),
        STORE_ID: toNum(form.STORE_ID),
        LOCATION_ID: toNum(form.LOCATION_ID),
        SUPPLIER_BP_ID: toNum(form.SUPPLIER_BP_ID),
        SUPPLIER_DELIVERY_NOTE_NO: form.SUPPLIER_DELIVERY_NOTE_NO?.trim() || null,
        SUPPLIER_DELIVERY_NOTE_DATE: form.SUPPLIER_DELIVERY_NOTE_DATE || null,
        PURCHASE_INVOICE_REF_NO: form.PURCHASE_INVOICE_REF_NO?.trim() || null,
        CONTAINER_NO: form.CONTAINER_NO?.trim() || null,
        VEHICLE_SOURCE_STATUS: form.VEHICLE_SOURCE_STATUS?.trim() || null,
        VEHICLE_ID: toNum(form.VEHICLE_ID),
        VEHICLE_NAME: form.VEHICLE_NAME?.trim() || null,
        DRIVER_NAME: form.DRIVER_NAME?.trim() || null,
        /* A valid number is stored in the grouped +255 form so it prints the
           same way on the PDF; an empty field stays null. */
        DRIVER_PHONE_NUMBER: form.DRIVER_PHONE_NUMBER
          ? formatTanzaniaPhone(String(form.DRIVER_PHONE_NUMBER)) || null
          : null,
        SEAL_NUMBER: form.SEAL_NUMBER?.trim() || null,
        CURRENCY_ID: toNum(form.CURRENCY_ID),
        EXCHANGE_RATE: headerRate,
        TOTAL_QUANTITY: totalQuantity,
        TOTAL_VALUE_FC: totalValueFc,
        TOTAL_VALUE_LC: totalValueLc,
        STATUS_ID: toNum(form.STATUS_ID),
        REMARKS: form.REMARKS?.trim() || null,
        LINK_PAGES_ID: toNum(form.LINK_PAGES_ID),
        STATUS_ENTRY: form.STATUS_ENTRY || "CF",
        dtls: validRows.map((r: any) => {
          const rowAccepted = Math.max(
            0,
            (toNum(r.RECEIVED_QUANTITY) || 0) - (toNum(r.REJECTED_QUANTITY) || 0)
          );
          const rowMapped = editing
            ? toNum(r.BATCH_MAPPED_QUANTITY) ?? 0
            : mappedByLine.get(String(r.key)) || 0;
          return {
          PURCHASE_GRN_DTL_ID: r.PURCHASE_GRN_DTL_ID || undefined,
          PURCHASE_ORDER_NO: form.PURCHASE_ORDER_NO || r.PURCHASE_ORDER_NO || null,
          PURCHASE_ORDER_DTL_ID: toNum(r.PURCHASE_ORDER_DTL_ID),
          PURCHASE_INVOICE_DTL_ID: toNum(r.PURCHASE_INVOICE_DTL_ID),
          LINE_NO: toNum(r.LINE_NO),
          MAIN_CATEGORY_ID: toNum(r.MAIN_CATEGORY_ID),
          SUB_CATEGORY_ID: toNum(r.SUB_CATEGORY_ID),
          PRODUCT_ID: toNum(r.PRODUCT_ID),
          NO_OF_PCS_PER_PACKING: toNum(r.NO_OF_PCS_PER_PACKING),
          PO_QUANTITY: toNum(r.PO_QUANTITY),
          ALREADY_RECEIVED_QTY: toNum(r.ALREADY_RECEIVED_QTY) ?? 0,
          BALANCE_TO_RECEIVE_QTY: toNum(r.BALANCE_TO_RECEIVE_QTY),
          RECEIVED_QUANTITY: toNum(r.RECEIVED_QUANTITY),
          REJECTED_QUANTITY: toNum(r.REJECTED_QUANTITY) ?? 0,
          ACCEPTED_QUANTITY: toNum(r.ACCEPTED_QUANTITY),
          BATCH_MAPPED_QUANTITY: rowMapped,
          BALANCE_TO_MAP_BATCH_QTY: editing
            ? toNum(r.BALANCE_TO_MAP_BATCH_QTY)
            : Math.max(0, rowAccepted - rowMapped),
          UOM_ID: toNum(r.UOM_ID),
          ALT_QUANTITY: toNum(r.ALT_QUANTITY),
          ALT_UOM_ID: toNum(r.ALT_UOM_ID),
          RATE_FC: toNum(r.RATE_FC),
          TOTAL_COST_FC: toNum(r.TOTAL_COST_FC),
          EXCHANGE_RATE: headerRate,
          RATE_LC: toNum(r.RATE_LC),
          TOTAL_COST_LC: toNum(r.TOTAL_COST_LC),
          BATCH_NO: r.BATCH_NO?.trim() || null,
          SERIAL_NO: r.SERIAL_NO?.trim() || null,
          MANUFACTURE_DATE: r.MANUFACTURE_DATE || null,
          EXPIRY_DATE: r.EXPIRY_DATE || null,
          RACK_ID: toNum(r.RACK_ID),
          REJECTION_REMARKS: r.REJECTION_REMARKS?.trim() || null,
          REMARKS: r.REMARKS?.trim() || null,
          STATUS_ENTRY: r.STATUS_ENTRY || "CF",
          };
        }),
        deletedIds,
        USER: user?.loginName || "Admin",
        MAC_ADDRESS: "WEB",
        ROLE: role,
      };

      if (editing) {
        const res = await dispatch(updatePurchaseGrn(payload as PurchaseGrnGridData)).unwrap();
        toast({ title: res?.message ?? "Purchase GRN updated successfully", duration: DEFAULT_TOAST_DURATION });
      } else {
        const res = await dispatch(addPurchaseGrn(payload as PurchaseGrnGridData)).unwrap();
        /* Create mode: the header now exists, so its batches can be persisted
           against the real reference + detail ids. Each batch was keyed by the
           row key of its line; the line number of that row points at the
           detail row the database has just written. */
        const refNo = String(res?.PURCHASE_GRN_REF_NO ?? "").trim();
        if (refNo && pendingBatches.length > 0) {
          try {
            const savedDtls: any[] = await dispatch(fetchPurchaseGrnDtls(refNo)).unwrap();
            const lineNoByKey = new Map<string, number>();
            validRows.forEach((r: any) => lineNoByKey.set(String(r.key), toNum(r.LINE_NO) ?? 0));
            const dtlByLine = new Map<number, any>();
            (Array.isArray(savedDtls) ? savedDtls : []).forEach((d) => {
              if (d?.LINE_NO != null) dtlByLine.set(Number(d.LINE_NO), d);
            });
            for (const b of pendingBatches) {
              const lineNo = lineNoByKey.get(String(b.BATCH_SOURCE_DTL_ID));
              const line = lineNo != null ? dtlByLine.get(Number(lineNo)) : undefined;
              if (!line?.PURCHASE_GRN_DTL_ID) continue;
              await dispatch(
                addBatch({
                  ...b,
                  BATCH_ID: undefined,
                  BATCH_SOURCE_REF_NO: refNo,
                  BATCH_SOURCE_DTL_ID: Number(line.PURCHASE_GRN_DTL_ID),
                })
              ).unwrap();
            }
            dispatch(fetchBatchesBySource(refNo));
          } catch (e: any) {
            toast({
              title: typeof e === "string" ? e : e?.message || "GRN created but some batches failed to save",
              variant: "destructive",
              duration: DEFAULT_TOAST_DURATION,
            });
          }
        }
        toast({ title: res?.message ?? "Purchase GRN created successfully", duration: DEFAULT_TOAST_DURATION });
        setPendingBatches([]);
      }
      setDialogOpen(false);
      setStepErrors({});
      setLineErrors({});
      setFocusRequest(null);
      dispatch(fetchPurchaseGrns({}));
    } catch (e: any) {
      toast({ title: typeof e === "string" ? e : (e?.message || "Error saving purchase GRN"), variant: "destructive", duration: DEFAULT_TOAST_DURATION });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await dispatch(deletePurchaseGrnHdr(deleteId)).unwrap();
      setDeleteId(null);
      toast({ title: res?.message ?? "Purchase GRN deleted successfully", duration: DEFAULT_TOAST_DURATION });
      dispatch(fetchPurchaseGrns({}));
    } catch (e: any) {
      toast({ title: typeof e === "string" ? e : (e?.message || "Error deleting purchase GRN"), variant: "destructive", duration: DEFAULT_TOAST_DURATION });
    }
  };

  const handleSubmit = async (item: any) => {
    const refNo = item?.grnNo ?? item?.PURCHASE_GRN_REF_NO;
    if (!refNo) return;
    setSubmittingRef(String(refNo));
    try {
      const res = await dispatch(submitPurchaseGrn(item as PurchaseGrnGridData)).unwrap();
      toast({ title: res?.message ?? "Purchase GRN submitted successfully", duration: DEFAULT_TOAST_DURATION });
      dispatch(fetchPurchaseGrns({}));
    } catch (e: any) {
      toast({ title: typeof e === "string" ? e : (e?.message || "Error submitting purchase GRN"), variant: "destructive", duration: DEFAULT_TOAST_DURATION });
    } finally {
      setSubmittingRef(null);
    }
  };

  /* Build a GRN PDF from the saved header + detail lines. The header/detail
     procs return ids only, so display names are resolved from the masters
     already loaded on this page; the grid row's joined names win when present. */
  const buildGrnPdfForRow = async (row: any) => {
    const refNo = row?.grnNo ?? row?.PURCHASE_GRN_REF_NO;
    if (!refNo) throw new Error("Purchase GRN Ref No is required");

    const [hdr, lines] = await Promise.all([
      dispatch(fetchPurchaseGrnHdr({ refNo, linkPagesId })).unwrap(),
      dispatch(fetchPurchaseGrnDtls(refNo)).unwrap(),
    ]);

    /* Company / supplier lists are resolved from the full masters (not the
       session-filtered form dropdowns) so a stored value always finds a name. */
    const companyList = opt(companies, "COMPANY_ID", "COMPANY_NAME");
    const supplierList = opt(partners, "BP_ID", "BP_NAME");

    const merged: any = { ...(hdr || {}), ...(row || {}) };
    const header = {
      ...merged,
      PURCHASE_GRN_REF_NO: merged.PURCHASE_GRN_REF_NO ?? merged.grnNo ?? refNo,
      PURCHASE_GRN_DATE: merged.PURCHASE_GRN_DATE ?? merged.grnDate,
      COMPANY_NAME:
        merged.companyName || merged.COMPANY_NAME || labelOf(companyList, merged.COMPANY_ID),
      CAMP_NAME: merged.campName || merged.CAMP_NAME || labelOf(campOptions, merged.CAMP_ID),
      STORE_NAME: merged.storeName || merged.STORE_NAME || labelOf(storeOptions, merged.STORE_ID),
      LOCATION_NAME:
        merged.locationName || merged.LOCATION_NAME || labelOf(locationOptions, merged.LOCATION_ID),
      SUPPLIER_NAME:
        merged.supplierName || merged.SUPPLIER_NAME || labelOf(supplierList, merged.SUPPLIER_BP_ID),
      CURRENCY_NAME:
        merged.currencyName || merged.CURRENCY_NAME || labelOf(currencyOptions, merged.CURRENCY_ID),
      STATUS_NAME:
        merged.statusName || merged.STATUS_NAME || labelOf(statusOptions, merged.STATUS_ID),
    };

    const enrichedLines = (Array.isArray(lines) ? lines : []).map((line: any) => ({
      ...line,
      PRODUCT_NAME: line.PRODUCT_NAME || productOf(line.PRODUCT_ID)?.PRODUCT_NAME || "",
      UOM_NAME: line.UOM_NAME || labelOf(uomOptions, line.UOM_ID),
      ALT_UOM_NAME: line.ALT_UOM_NAME || labelOf(uomOptions, line.ALT_UOM_ID),
      RACK_NAME: line.RACK_NAME || labelOf(rackOptions, line.RACK_ID),
    }));

    const doc = await createPurchaseGrnPdf(header, enrichedLines);
    return { doc, fileName: purchaseGrnPdfFileName(header) };
  };

  const closePdf = () => {
    setPdfOpen(false);
    setPdfUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    pdfDocRef.current = null;
  };

  const handleViewPdf = async (row: any) => {
    const refNo = row?.grnNo ?? row?.PURCHASE_GRN_REF_NO;
    if (!refNo || pdfLoadingRef) return;
    setPdfLoadingRef(refNo);
    try {
      const { doc, fileName } = await buildGrnPdfForRow(row);
      const url = URL.createObjectURL(doc.output("blob") as Blob);
      setPdfUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return url;
      });
      pdfDocRef.current = doc;
      setPdfName(fileName);
      setPdfOpen(true);
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to generate purchase GRN PDF",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setPdfLoadingRef(null);
    }
  };

  const handleDownloadPdf = async (row: any) => {
    const refNo = row?.grnNo ?? row?.PURCHASE_GRN_REF_NO;
    if (!refNo || pdfLoadingRef) return;
    setPdfLoadingRef(refNo);
    try {
      const { doc, fileName } = await buildGrnPdfForRow(row);
      doc.save(fileName);
    } catch (e: any) {
      toast({
        title: typeof e === "string" ? e : e?.message || "Failed to generate purchase GRN PDF",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
    } finally {
      setPdfLoadingRef(null);
    }
  };

  const updateForm = (key: string, value: any) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const renderField = (key: string, label: string, type: "text" | "number" | "date" | "select" | "textarea", options?: { value: string; label: string }[], required?: boolean, placeholder?: string, disabled?: boolean, helper?: string, onChange?: (value: string) => void, maxLength?: number, formatter?: (v: any) => any) => {
    const baseClass = "flex flex-col gap-1.5";
    const isEmpty = required && !form[key];
    const fieldBorderClass = isEmpty ? "border-destructive ring-1 ring-destructive/30" : "";
    const set = (v: string) => (onChange ? onChange(v) : updateForm(key, v));
    return (
      <div key={key} className={type === "textarea" ? "col-span-2" : baseClass}>
        <Label className="text-xs">{label}{required && <span className="text-destructive ml-0.5">*</span>}{helper && <span className="text-muted-foreground font-normal ml-1">({helper})</span>}</Label>
        {type === "select" ? (
          <Select value={form[key] || ""} onValueChange={(v) => { if (!disabled) set(v); }} disabled={disabled}>
            <SelectTrigger className={`h-9 text-xs ${fieldBorderClass} ${disabled ? "opacity-70" : ""}`}><SelectValue placeholder={placeholder || `Select ${label}`} /></SelectTrigger>
            <SelectContent>
              {(options || []).map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : type === "textarea" ? (
          <Textarea value={form[key] || ""} onChange={(e) => set(e.target.value)} placeholder={placeholder} className={`text-xs ${fieldBorderClass}`} />
        ) : type === "date" ? (
          <DatePicker value={form[key] || ""} onChange={(v) => set(v)} placeholder={placeholder} className={fieldBorderClass || undefined} />
        ) : (
          <Input
            type="text"
            inputMode={key === "DRIVER_PHONE_NUMBER" ? "numeric" : type === "number" ? "numeric" : "text"}
            min={type === "number" ? "0" : undefined}
            step={type === "number" ? "any" : undefined}
            /* +255 + nine subscriber digits is 13 characters while typing, and
               the grouped display ("+255 71 234 5678") is 16. The old limit of
               12 was one short even for the plain form, so the last digit was
               blocked and a complete number then failed validation on blur. */
            maxLength={key === "DRIVER_PHONE_NUMBER" ? 16 : maxLength}
            value={form[key] ?? ""}
            onChange={(e) => {
              if (key === "DRIVER_PHONE_NUMBER") {
                updateForm(key, normaliseDriverPhone(e.target.value));
                return;
              }
              set(e.target.value);
            }}
            onBlur={() => {
              if (key !== "DRIVER_PHONE_NUMBER" || !formatter) return;
              const v = String(form[key] ?? "");
              /* An empty field, or just the untouched prefix, is not an error -
                 the driver phone is optional. */
              if (!v || v === "+255") {
                if (v) updateForm(key, "");
                return;
              }
              if (!validateTanzaniaPhone(v)) {
                toast({
                  variant: "destructive",
                  title: "Invalid Driver Phone Number",
                  description: "Driver Phone Number must be a Tanzania mobile number (e.g. +255 712 345 678)",
                  duration: DEFAULT_TOAST_DURATION,
                });
                return;
              }
              updateForm(key, formatter(v));
            }}
            placeholder={placeholder}
            className={`h-9 text-xs ${fieldBorderClass}`}
          />
        )}
      </div>
    );
  };

  const productField: FieldDescriptor = {
    key: "PRODUCT_ID",
    label: "Product",
    kind: "searchable",
    required: true,
    options: (row: any) => productOptionsFor(form.COMPANY_ID, row.MAIN_CATEGORY_ID),
    transform: (v) => Number(v),
    placeholder: "Search & select product",
  };

  /* ------------------------------------------------- wizard line groups --- */
  const lineGroups = (): FieldGroup[] => [
    {
      title: "Product",
      fields: [
        {
          key: "MAIN_CATEGORY_ID",
          label: "Main Category",
          kind: "select",
          required: true,
          options: mainCategoryOptions,
          transform: (v) => Number(v),
          placeholder: "Select main category",
        },
        {
          key: "SUB_CATEGORY_ID",
          label: "Sub Category",
          kind: "select",
          options: (row: any) => subCategoryOptionsFor(row.MAIN_CATEGORY_ID),
          transform: (v) => Number(v),
          placeholder: "Select sub category",
        },
        {
          key: "NO_OF_PCS_PER_PACKING",
          label: "Pcs / Packing",
          kind: "computed",
          hint: "from product",
          display: (row: any) => row.NO_OF_PCS_PER_PACKING ?? "-",
        },
      ],
    },
    {
      title: "PO Reference",
      fields: [
        {
          key: "PO_QUANTITY",
          label: "PO Quantity",
          kind: "number",
          min: 0,
          step: "any",
          transform: (v) => clampNonNegative(v),
        },
        {
          key: "ALREADY_RECEIVED_QTY",
          label: "Already Received",
          kind: "number",
          min: 0,
          step: "any",
          transform: (v) => clampNonNegative(v),
        },
        {
          key: "BALANCE_TO_RECEIVE_QTY",
          label: "Balance to Receive",
          kind: "computed",
          hint: "auto",
          display: (row: any) => balanceQty(row) || "-",
        },
      ],
    },
    {
      title: "Quantity & UOM",
      fields: [
        {
          key: "RECEIVED_QUANTITY",
          label: "Received Quantity",
          kind: "number",
          min: 0,
          step: "any",
          transform: (v) => clampNonNegative(v),
        },
        {
          key: "REJECTED_QUANTITY",
          label: "Rejected Quantity",
          kind: "number",
          min: 0,
          step: "any",
          transform: (v) => clampNonNegative(v),
        },
        {
          key: "ACCEPTED_QUANTITY",
          label: "Accepted Quantity",
          kind: "computed",
          hint: "auto",
          display: (row: any) => acceptedQty(row).toFixed(3),
        },
        {
          key: "UOM_ID",
          label: "UOM",
          kind: "computed",
          required: true,
          display: (row: any) =>
            uomOptions.find((o: any) => o.value === String(row.UOM_ID))?.label || "-",
        },
        {
          key: "ALT_QUANTITY",
          label: "Alt Quantity",
          kind: "computed",
          hint: "auto",
          display: (row: any) => altQty(row) || "-",
        },
        {
          key: "ALT_UOM_ID",
          label: "Alt UOM",
          kind: "computed",
          display: (row: any) =>
            uomOptions.find((o: any) => o.value === String(row.ALT_UOM_ID))?.label || "-",
        },
      ],
    },
    {
      title: "Rates & Totals",
      fields: [
        {
          key: "RATE_FC",
          label: "Rate (FC)",
          kind: "number",
          min: 0,
          step: "any",
          transform: (v) => clampNonNegative(v),
        },
        {
          key: "EXCHANGE_RATE",
          label: "Exchange Rate",
          kind: "computed",
          hint: "from header",
          display: (row: any) => form.EXCHANGE_RATE || "-",
        },
        {
          key: "TOTAL_COST_FC",
          label: "Total Cost (FC)",
          kind: "computed",
          hint: "auto",
          display: (row: any) => lineAmounts(row, form.EXCHANGE_RATE).TOTAL_COST_FC,
        },
        {
          key: "RATE_LC",
          label: "Rate (LC)",
          kind: "computed",
          hint: "auto",
          display: (row: any) => lineAmounts(row, form.EXCHANGE_RATE).RATE_LC,
        },
        {
          key: "TOTAL_COST_LC",
          label: "Total Cost (LC)",
          kind: "computed",
          hint: "auto",
          display: (row: any) => lineAmounts(row, form.EXCHANGE_RATE).TOTAL_COST_LC,
        },
      ],
    },
    {
      title: "Batch & Storage",
      fields: [
        {
          key: "BATCH_NO",
          label: "Batch No",
          kind: "text",
          maxLength: 100,
          placeholder: "Batch no",
        },
        {
          key: "SERIAL_NO",
          label: "Serial No",
          kind: "text",
          maxLength: 100,
          placeholder: "Serial no",
        },
        {
          key: "MANUFACTURE_DATE",
          label: "Manufacture Date",
          kind: "date",
        },
        {
          key: "EXPIRY_DATE",
          label: "Expiry Date",
          kind: "date",
        },
        {
          key: "RACK_ID",
          label: "Rack",
          kind: "select",
          options: rackOptions,
          transform: (v) => Number(v),
          placeholder: "Select rack",
        },
        {
          key: "REJECTION_REMARKS",
          label: "Rejection Remarks",
          kind: "textarea",
          maxLength: 500,
          placeholder: "Reason for rejection, if any",
        },
        {
          key: "REMARKS",
          label: "Remarks",
          kind: "textarea",
          maxLength: 500,
          placeholder: "Remarks",
        },
      ],
    },
  ];

  const headerLabels = useMemo(() => {
    return {
      COMPANY_ID: labelOf(companyOptions, form.COMPANY_ID),
      CAMP_ID: labelOf(campOptions, form.CAMP_ID),
      STORE_ID: labelOf(storeOptions, form.STORE_ID),
      LOCATION_ID: labelOf(locationOptions, form.LOCATION_ID),
      CURRENCY_ID: labelOf(currencyOptions, form.CURRENCY_ID),
      STATUS_ID: labelOf(statusOptions, form.STATUS_ID),
    };
  }, [
    form.COMPANY_ID, form.CAMP_ID, form.STORE_ID, form.LOCATION_ID, form.CURRENCY_ID, form.STATUS_ID,
    companyOptions, campOptions, storeOptions, locationOptions, currencyOptions, statusOptions,
  ]);

  const supplierLabel = useMemo(
    () => labelOf(supplierOptions, form.SUPPLIER_BP_ID),
    [supplierOptions, form.SUPPLIER_BP_ID]
  );

  const reviewRows = useMemo(
    () =>
      dtls.map((r: any) => ({
        ...r,
        ...(productOf(r.PRODUCT_ID) ? { PRODUCT_NAME: productOf(r.PRODUCT_ID)?.PRODUCT_NAME } : {}),
        MAIN_CATEGORY_NAME: labelOf(mainCategoryOptions, r.MAIN_CATEGORY_ID),
        SUB_CATEGORY_NAME: labelOf(subCategoryOptionsFor(r.MAIN_CATEGORY_ID), r.SUB_CATEGORY_ID),
        UOM_NAME: labelOf(uomOptions, r.UOM_ID),
        ALT_UOM_NAME: labelOf(uomOptions, r.ALT_UOM_ID),
        RACK_NAME: labelOf(rackOptions, r.RACK_ID),
      })).filter(
        (r: any) => r.PRODUCT_ID || r.MAIN_CATEGORY_ID
      ),
    [dtls, mainCategoryOptions, subCategories, uomOptions, rackOptions, products]
  );

  const focusOn = (key: string) => setFocusRequest({ key, nonce: Date.now() });
  /* "Balance to Map Batch" on a line pops up the batch dialog, pre-filled for
     that line, so the remainder can be mapped to one or more batches. A stored
     line is addressed by its detail id, a line that is not stored yet by its
     row key - the line number moves when a line above is removed. */
  const openBatchTab = (row?: any) => {
    if (grnSubmitted) {
      toast({
        title: "Purchase GRN is already submitted",
        description: "Batches cannot be changed after submission.",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }
    const dtlId = row?.PURCHASE_GRN_DTL_ID ?? row?.key;
    if (dtlId == null) return;
    setBatchDialogRequest({ dtlId: String(dtlId), nonce: Date.now() });
  };
  const scrollToLine = (row: any) => {
    focusOn(lineStepKey(row.key));
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Purchase GRN</h1>
          <p className="text-sm text-muted-foreground">Manage goods receipt notes raised against purchase orders</p>
        </div>
        <Button
          onClick={openAdd}
          disabled={isAddBlocked}
          title={isAddBlocked ? SUBMIT_BEFORE_ADD_MESSAGE : undefined}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4 mr-2" /> Add Purchase GRN
        </Button>
      </div>

      <SubmitGateBanner pendingEntry={pendingEntry} />

      <div className="bg-card rounded-xl border p-4 sm:p-6 shadow-sm overflow-hidden w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
          <div className="flex flex-1 flex-col sm:flex-row items-start sm:items-center gap-4 w-full sm:max-w-3xl">
            <div className="relative w-full sm:max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search purchase GRN records..." value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} className="pl-9 h-9 text-xs" />
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="text-xs text-muted-foreground">Show</span>
            <Select value={String(effectivePageSize)} onValueChange={(v) => { setPageSize(v === "ALL" ? "ALL" : Number(v)); setCurrentPage(1); }}>
              <SelectTrigger className="w-20 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {availablePageSizes.map((s) => <SelectItem key={String(s)} value={String(s)}>{String(s)}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground uppercase tracking-wider text-[10px]">entries</span>
          </div>
        </div>

        <div className="overflow-x-auto w-full max-w-[calc(100vw-2rem)] sm:max-w-none">
          {loading ? (
            <div className="w-full space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4 py-4 border-b">
                  <Skeleton className="h-4 w-4" />
                  {[...Array(8)].map((_, j) => <Skeleton key={j} className="h-4 flex-1" />)}
                </div>
              ))}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs w-20">Actions</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Ref No</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Date</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">PO No</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Company</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Camp</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Store</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Location</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Supplier</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Currency</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Ex. Rate</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Total Qty</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Value FC</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Value LC</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Status</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Status Entry</th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((item: any, idx: number) => {
                  const refNo = item.grnNo ?? item.PURCHASE_GRN_REF_NO;
                  return (
                  <tr key={item.id || idx} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="p-3 flex gap-2">
                      <button onClick={() => openEdit(item)} className="p-1.5 rounded hover:bg-muted transition-colors"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                      {refNo && (
                        <button
                          onClick={() => setConversationFor({ no: refNo, statusEntry: item.statusEntry ?? item.STATUS_ENTRY })}
                          title={`Conversation for ${refNo}`}
                          aria-label={`Conversation for ${refNo}`}
                          className="p-1.5 rounded hover:bg-muted transition-colors"
                        >
                          <MessageSquare className="w-4 h-4 text-muted-foreground" />
                        </button>
                      )}
                      {isAdmin && <button onClick={() => setDeleteId(refNo)} className="p-1.5 rounded hover:bg-destructive/10 transition-colors"><Trash2 className="w-4 h-4 text-destructive" /></button>}
                      {!isEntrySubmitted(item) && (
                        <button
                          onClick={() => handleSubmit(item)}
                          disabled={submittingRef === refNo}
                          title="Submit purchase GRN"
                          className="p-1.5 rounded hover:bg-primary/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {submittingRef === refNo ? (
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                          ) : (
                            <Send className="w-4 h-4 text-primary" />
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => handleViewPdf(item)}
                        disabled={pdfLoadingRef === refNo}
                        title="View purchase GRN PDF"
                        className="p-1.5 rounded hover:bg-info/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {pdfLoadingRef === refNo ? (
                          <Loader2 className="w-4 h-4 animate-spin text-info" />
                        ) : (
                          <Eye className="w-4 h-4 text-info" />
                        )}
                      </button>
                      <button
                        onClick={() => handleDownloadPdf(item)}
                        disabled={pdfLoadingRef === refNo}
                        title="Download purchase GRN PDF"
                        className="p-1.5 rounded hover:bg-info/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Download className="w-4 h-4 text-info" />
                      </button>
                    </td>
                    <td className="p-3 font-medium">{refNo || "-"}</td>
                    <td className="p-3">{formatDate(item.grnDate)}</td>
                    <td className="p-3">{item.PURCHASE_ORDER_NO || "-"}</td>
                    <td className="p-3">{item.companyName || "-"}</td>
                    <td className="p-3">{item.campName || "-"}</td>
                    <td className="p-3">{item.storeName || item.STORE_NAME || "-"}</td>
                    <td className="p-3">{item.locationName || "-"}</td>
                    <td className="p-3">{item.supplierName || "-"}</td>
                    <td className="p-3">{item.currencyName || "-"}</td>
                    <td className="p-3">{item.EXCHANGE_RATE ?? "-"}</td>
                    <td className="p-3">{item.TOTAL_QUANTITY ?? "-"}</td>
                    <td className="p-3">{item.TOTAL_VALUE_FC ?? "-"}</td>
                    <td className="p-3">{item.TOTAL_VALUE_LC ?? "-"}</td>
                    <td className="p-3">{item.statusName || item.STATUS_NAME || "-"}</td>
                    <td className="p-3">
                      <Badge variant="outline" className={`${entryBadgeClass(item.STATUS_ENTRY)} px-2 py-0.5 text-xs font-semibold whitespace-nowrap`}>
                        {entryLabel(item.STATUS_ENTRY)}
                      </Badge>
                    </td>
                    <td className="p-3">{item.REMARKS || "-"}</td>
                  </tr>
                  );
                })}
                {paginated.length === 0 && (
                  <tr><td colSpan={17} className="p-8 text-center text-muted-foreground">No purchase GRN records found</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex items-center justify-between mt-4 pt-4 border-t">
          <p className="text-xs text-muted-foreground font-medium">
            Showing {filtered.length === 0 ? 0 : ((currentPage - 1) * (effectivePageSize === "ALL" ? 0 : effectivePageSize)) + 1} to {Math.min(currentPage * (effectivePageSize === "ALL" ? filtered.length : effectivePageSize), filtered.length)} of {filtered.length} entries
          </p>
          {effectivePageSize !== "ALL" && totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="h-8 text-xs">Previous</Button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                let page: number;
                if (totalPages <= 5) page = i + 1;
                else if (currentPage <= 3) page = i + 1;
                else if (currentPage >= totalPages - 2) page = totalPages - 4 + i;
                else page = currentPage - 2 + i;
                return <Button key={page} variant={currentPage === page ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(page)} className="h-8 w-8 text-xs p-0">{page}</Button>;
              })}
              <Button variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="h-8 text-xs">Next</Button>
            </div>
          )}
        </div>
      </div>

      <WizardShell
        open={dialogOpen}
        onOpenChange={(v) => {
          if (!v) {
            setStepErrors({});
            setLineErrors({});
            setFocusRequest(null);
            setBatchDialogRequest(null);
            setPendingBatches([]);
          }
          setDialogOpen(v);
        }}
        title={
          editing
            ? `Edit Purchase GRN (${editing.grnNo ?? editing.PURCHASE_GRN_REF_NO})`
            : "Add Purchase GRN"
        }
        errors={stepErrors}
        saving={saving}
        saveLabel={editing ? "Update" : "Create"}
        saveClassName={
          editing
            ? "bg-info text-info-foreground hover:bg-info/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        }
        onSave={handleSave}
        focusStep={focusRequest}
        footerNote={`${dtls.length} line${dtls.length === 1 ? "" : "s"}`}
        formTabLabel="Purchase GRN"
        extraTabs={[
          {
            key: "batch",
            label: "Batch",
            content: (
              <BatchTab
                refNo={editing ? String(editing.grnNo ?? editing.PURCHASE_GRN_REF_NO ?? "") : ""}
                lines={dtls}
                header={{
                  COMPANY_ID: form.COMPANY_ID,
                  CAMP_ID: form.CAMP_ID,
                  STORE_ID: form.STORE_ID,
                  LINK_PAGES_ID: form.LINK_PAGES_ID,
                }}
                dtlIdKey="PURCHASE_GRN_DTL_ID"
                pendingLineIdKey="key"
                productOptions={opt(products, "PRODUCT_ID", "PRODUCT_NAME").filter((o) => o.value)}
                uomOptions={uomOptions}
                documentLabel="Purchase GRN"
                onBatchesChange={syncBatchQty}
                openFor={batchDialogRequest}
                locked={grnSubmitted}
                pendingBatches={editing ? undefined : pendingBatches}
                onPendingBatchesChange={editing ? undefined : setPendingBatches}
              />
            ),
          },
          {
            key: "conversation",
            label: "Conversation",
            content: (
              <DocumentConversationView
                module="purchase-grn"
                refNo={currentGrnNo}
                statusEntry={form.STATUS_ENTRY}
                documentLabel="Purchase GRN"
                className="h-[65vh]"
              />
            ),
          },
        ]}
      >
        <WizardSection
          stepKey={HDR_STEP}
          title="Header Information"
          subtitle="Purchase order, supplier, destination and delivery note"
          errors={stepErrors[HDR_STEP]}
        >
          <div className="grid grid-cols-2 gap-4">
            {renderField("PURCHASE_ORDER_NO", "Purchase Order", "select", poOptions, !editing, "Select a submitted purchase order", !!editing, editing ? "set on create" : "imports the order lines", onPoChange)}
            {renderField("PURCHASE_GRN_DATE", "Purchase GRN Date", "date", undefined, true)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("SUPPLIER_BP_ID", "Supplier", "select", supplierOptions, true, "Select supplier")}
            {renderField("SUPPLIER_DELIVERY_NOTE_NO", "Delivery Note No", "text", undefined, false, "Supplier delivery note no", false, undefined, undefined, 100)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("SUPPLIER_DELIVERY_NOTE_DATE", "Delivery Note Date", "date")}
            {renderField("LOCATION_ID", "Location", "select", locationOptions, true, "Select location")}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("PURCHASE_INVOICE_REF_NO", "Purchase Invoice Ref No", "select", invoiceOptions, false, "Select the invoice raised for this purchase order", false, undefined, onInvoiceChange)}
            {renderField("CONTAINER_NO", "Container No", "text", undefined, false, "Container number", false, undefined, undefined, 50)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("VEHICLE_SOURCE_STATUS", "Vehicle Source", "text", undefined, false, "e.g. Own / Third party", false, undefined, undefined, 50)}
            {renderField("VEHICLE_NAME", "Vehicle Name", "text", undefined, false, "Vehicle name / number", false, undefined, undefined, 100)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("DRIVER_NAME", "Driver Name", "text", undefined, false, "Driver name", false, undefined, undefined, 100)}
            {renderField("DRIVER_PHONE_NUMBER", "Driver Phone", "text", undefined, false, "+255 7XX XXX XXX", false, undefined, undefined, 16, formatTanzaniaPhone)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("SEAL_NUMBER", "Seal Number", "text", undefined, false, "Container seal number", false, undefined, undefined, 50)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("COMPANY_ID", "Company", "select", companyOptions, true, "No company mapped to your login", true, "from your login")}
            {renderField("CAMP_ID", "Camp", "select", campOptions, true, "No camp mapped to your login", true, "from your login")}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("STORE_ID", "Store", "select", storeOptions, true, "No store mapped to your login", true, "from your login")}
            {renderField("CURRENCY_ID", "Currency", "select", currencyOptions, true, "Select currency", false, undefined, handleCurrencyChange)}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderField("EXCHANGE_RATE", "Exchange Rate", "number", undefined, true, "Auto-filled from the selected currency")}
            {renderField("STATUS_ID", "Status", "select", statusOptions, false, "Status Master is unavailable - set on creation", true, "set by the workflow")}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">
                Status Entry
                <span className="text-muted-foreground font-normal ml-1">(set by the workflow)</span>
              </Label>
              <div className="flex h-9 items-center rounded-md border border-input bg-muted/40 px-3 text-xs font-medium">
                {entryLabel(form.STATUS_ENTRY)}
              </div>
            </div>
          </div>
          {renderField("REMARKS", "Remarks", "textarea", undefined, false, "Additional notes...")}
        </WizardSection>

        <WizardSection
          stepKey={DTL_STEP}
          title="Detail Lines"
          subtitle="Import lines from the purchase order, then record received / rejected quantity, batch and storage. All lines are shown together in one grid."
          errors={stepErrors[DTL_STEP]}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!form.PURCHASE_ORDER_NO || !!editing}
                onClick={() => form.PURCHASE_ORDER_NO && importFromPurchaseOrder(form.PURCHASE_ORDER_NO)}
              >
                <Download className="w-3.5 h-3.5 mr-1" /> Import from PO
              </Button>
              <Button variant="outline" size="sm" onClick={addDtl} className="h-8 text-xs">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Line
              </Button>
            </div>
          }
        >
          {dtls.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
              No detail lines yet. Select a Purchase Order to import its lines, or use Add Line to start one.
            </p>
          ) : (
            <DetailGrid
              groups={lineGroups()}
              rows={dtls}
              primaryField={productField}
              errorsFor={(row: any) => lineErrors[row.key]}
              onChange={(rowKey: string, field: string, value: any) => updateDtl(rowKey, field, value)}
              onRemove={removeDtl}
              anchorFor={(row: any) => lineStepKey(row.key)}
            />
          )}
          <UnitConversionPanel
            rows={dtls}
            uoms={uoms}
            products={products}
            subtitle="Packing and alternate unit conversion carried by the GRN lines above."
          />
          <p className="text-[11px] text-muted-foreground">
            Blank lines stay while you work and are dropped on save.
          </p>
        </WizardSection>

        <WizardSection
          stepKey={REVIEW_STEP}
          title="Review & Create"
          subtitle="Header and every detail line on one page"
          errors={stepErrors[REVIEW_STEP]}
        >
          <PurchaseGrnReview
            form={form}
            headerLabels={headerLabels}
            supplierLabel={supplierLabel}
            rows={reviewRows}
            headerRate={Number(form.EXCHANGE_RATE) || 0}
            onEditLine={scrollToLine}
            onAddLine={addDtl}
            onOpenBatch={openBatchTab}
          />
        </WizardSection>
      </WizardShell>

      <DocumentConversationDialog
        open={!!conversationFor}
        onOpenChange={(v) => { if (!v) setConversationFor(null); }}
        module="purchase-grn"
        refNo={conversationFor?.no ?? ""}
        statusEntry={conversationFor?.statusEntry}
        documentLabel="Purchase GRN"
      />

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete this purchase GRN record along with all its detail lines.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={pdfOpen} onOpenChange={(value) => { if (!value) closePdf(); }}>
        <DialogContent className="max-w-5xl h-[92vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-muted-foreground" />
              Purchase GRN PDF
              <span className="text-xs font-normal text-muted-foreground">{pdfName}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 min-h-0 rounded-lg border bg-muted/20 overflow-hidden">
            {pdfUrl ? (
              <iframe src={pdfUrl} title={pdfName} className="w-full h-full" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Generating PDF...
              </div>
            )}
          </div>
          <DialogFooter className="shrink-0 pt-2 border-t">
            <Button variant="outline" onClick={closePdf}>Close</Button>
            <Button
              className="bg-primary text-primary-foreground"
              onClick={() => pdfDocRef.current?.save(pdfName)}
              disabled={!pdfUrl}
            >
              <Download className="w-4 h-4 mr-2" /> Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
