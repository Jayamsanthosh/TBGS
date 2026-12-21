"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Eye,
  Fuel as FuelIcon,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { useFleetManage } from "@/hooks/useFleetManage";
import {
  fetchFuelEntries,
  addFuelEntry,
  updateFuelEntry,
  deleteFuelEntry,
  clearFuelEntryError,
  type FuelEntry,
  type FuelEntryPayload,
} from "@/lib/fuelEntrySlice";
import { API_URL, asset } from "@/lib/config";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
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

const PAGE_SIZES = [10, 25, 50, "ALL"] as const;

interface TruckOption {
  TRUCK_ID: number;
  TRUCK_NO: string;
  DRIVER_EMP_ID: number | null;
  DRIVER_NAME: string | null;
  DRIVER_PHONE: string | null;
}

interface FuelTypeOption {
  FUEL_TYPE_ID: number;
  FUEL_TYPE_NAME: string;
}

interface CountryOption {
  Country_Id: number;
  Country_Name: string;
}

interface RegionOption {
  REGION_ID: number;
  REGION_NAME: string;
  COUNTRY_ID: number;
}

interface DistrictOption {
  District_id: number;
  District_Name: string;
  Region_Id: number;
  Country_Id: number;
}

interface FuelStationOption {
  FUEL_STATIONE_ID: number;
  FUEL_STATIONE_NAME: string;
  COUNTRY_ID: number | null;
  REGION_ID: number | null;
  DISTRICT_ID: number | null;
}

interface FuelForm {
  FUEL_DATETIME: string;
  TRUCK_ID: string;
  TRUCK_NO: string;
  DRIVER_EMP_ID: string;
  DRIVER_NAME: string;
  DRIVER_PHONE: string;
  FUEL_TYPE_ID: string;
  FUEL_STATION_ID: string;
  COUNTRY_ID: string;
  REGION_ID: string;
  DISTRICT_ID: string;
  FUEL_LTR: string;
  ODOMETER: string;
}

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

const toDateTimeInput = (val: any): string => {
  const p = parseDateParts(val);
  if (!p) return "";
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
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

const fmtLtr = (val: any): string => {
  const n = Number(val);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const fmtOdo = (val: any): string => {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
};

const fmtOdoKm = (val: any): string => {
  const text = fmtOdo(val);
  return text === "—" ? text : `${text} Km`;
};

/* Print only the fuel voucher, on a single A4 page. */
const PRINT_STYLES = `
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; height: auto !important; }
    body * { min-height: 0 !important; }
    body * { visibility: hidden; }
    .fuel-doc-area, .fuel-doc-area * { visibility: visible; }
    .fuel-doc-area {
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

    .fuel-doc-area { font-size: 11px; line-height: 1.25; }
    .fuel-doc-area > * + * { margin-top: 8px !important; }
    .fuel-doc-area header { padding-bottom: 8px !important; }
    .fuel-doc-area header .h-24 { height: 58px !important; }
    .fuel-doc-area header .w-52 { width: 150px !important; }
    .fuel-doc-area header img { max-height: 50px !important; }
    .fuel-doc-area header h1 { font-size: 18px !important; }
    .fuel-doc-area section h2 {
      font-size: 10px !important; letter-spacing: 0.08em !important;
      margin: 0 !important;
    }
    .fuel-doc-area section > div { gap: 6px !important; padding: 8px !important; }
    .fuel-doc-area .grid { gap: 6px !important; }
    .fuel-doc-area .text-sm { font-size: 11px !important; }
    .fuel-doc-area .mt-8 { margin-top: 12px !important; }
    .fuel-doc-area .mt-6 { margin-top: 8px !important; }
    .fuel-doc-area .h-10 { height: 28px !important; }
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

function FuelVoucher({ item }: { item: FuelEntry }) {
  const entryNo = item.FUEL_ENTRY_ID ?? item.id;
  const printedOn = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="fuel-doc-area space-y-5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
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
                Fuel Entry Voucher
              </h1>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <p className="text-sm font-semibold text-slate-900">
              {entryNo ? `FE-${String(entryNo).padStart(5, "0")}` : "—"}
            </p>
            <p className="text-xs text-slate-600">
              Date: {fmtDT(item.FUEL_DATETIME)}
            </p>
          </div>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <FuelIcon className="h-4 w-4" /> Fuel Details
        </h2>
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <ViewField label="Vehicle No" value={item.TRUCK_NO} />
          <ViewField
            label="Odometer"
            value={
              item.ODOMETER !== null && item.ODOMETER !== undefined
                ? fmtOdoKm(item.ODOMETER)
                : ""
            }
          />
          <ViewField label="Fuel Type" value={item.FUEL_TYPE_NAME} />
          <ViewField
            label="Fuel Quantity"
            value={
              item.FUEL_LTR !== null && item.FUEL_LTR !== undefined
                ? `${fmtLtr(item.FUEL_LTR)} Ltr`
                : ""
            }
          />
          <ViewField label="Fuel Station" value={item.FUEL_STATION_NAME} />
          <ViewField label="Driver Name" value={item.DRIVER_NAME} />
          <ViewField label="Driver Mobile" value={item.DRIVER_PHONE} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-l-4 border-slate-800 pl-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-800">
          <Truck className="h-4 w-4" /> Location
        </h2>
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <ViewField label="Country" value={item.COUNTRY_NAME} />
          <ViewField label="Region" value={item.REGION_NAME} />
          <ViewField label="District" value={item.DISTRICT_NAME} />
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-8 pt-2 sm:grid-cols-3">
        <div className="text-center">
          <div className="mx-auto h-10 w-full border-b border-slate-400" />
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Driver Signature
          </p>
        </div>
        <div className="text-center">
          <div className="mx-auto h-10 w-full border-b border-slate-400" />
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Fuel Station Representative
          </p>
        </div>
        <div className="text-center">
          <div className="mx-auto h-10 w-full border-b border-slate-400" />
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Authorized Signature
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-1 border-t border-slate-300 pt-2 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>Tanzania Big Game Safaris · Fleet &amp; Logistics</span>
        <span>Printed on {printedOn}</span>
      </div>
    </div>
  );
}

const emptyForm = (): FuelForm => ({
  FUEL_DATETIME: nowDateTimeInput(),
  TRUCK_ID: "",
  TRUCK_NO: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  FUEL_TYPE_ID: "",
  FUEL_STATION_ID: "",
  COUNTRY_ID: "",
  REGION_ID: "",
  DISTRICT_ID: "",
  FUEL_LTR: "",
  ODOMETER: "",
});

export default function FuelPage() {
  const dispatch = useAppDispatch();
  const { items, loading, saving, error } = useAppSelector((state) => state.fuelEntry);
  const { toast } = useToast();
  const linkId = useLinkPagesId();
  /* Fuel refills are recorded by the transport office only; other roles get a
     read-only, name-scoped history from the API. */
  const canManage = useFleetManage();

  const [trucks, setTrucks] = useState<TruckOption[]>([]);
  const [trucksLoading, setTrucksLoading] = useState(true);
  const [fuelTypes, setFuelTypes] = useState<FuelTypeOption[]>([]);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [stations, setStations] = useState<FuelStationOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [mode, setMode] = useState<"list" | "form" | "view">("list");
  const [form, setForm] = useState<FuelForm>(emptyForm);
  const [viewItem, setViewItem] = useState<FuelEntry | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    dispatch(fetchFuelEntries("1"));
  }, [dispatch]);

  useEffect(() => {
    if (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error,
        duration: DEFAULT_TOAST_DURATION,
      });
      dispatch(clearFuelEntryError());
    }
  }, [error, dispatch, toast]);

  useEffect(() => {
    let cancelled = false;

    const loadTrucks = async () => {
      setTrucksLoading(true);
      try {
        const response = await fetch(`${API_URL}/fuel/truck-options`);
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(json.message || "Failed to load trucks");
        }
        if (!cancelled) setTrucks(json.data || []);
      } catch (err: any) {
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Error",
            description: err?.message || "Failed to load trucks",
            duration: DEFAULT_TOAST_DURATION,
          });
        }
      } finally {
        if (!cancelled) setTrucksLoading(false);
      }
    };

    loadTrucks();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const selectedTruckMissing =
    !!form.TRUCK_ID && !trucks.some((truck) => String(truck.TRUCK_ID) === form.TRUCK_ID);

  useEffect(() => {
    let cancelled = false;

    const loadOptions = async () => {
      setOptionsLoading(true);
      try {
        const urls = [
          `${API_URL}/fuel-type-master/options`,
          `${API_URL}/country-master`,
          `${API_URL}/region-master`,
          `${API_URL}/district-master`,
          `${API_URL}/fuel/station-options`,
        ];
        const responses = await Promise.all(urls.map((url) => fetch(url)));
        const payloads = await Promise.all(
          responses.map((response) => response.json().catch(() => ({})))
        );
        if (!cancelled) {
          setFuelTypes(payloads[0].data || []);
          setCountries(payloads[1].data || []);
          setRegions(payloads[2].data || []);
          setDistricts(payloads[3].data || []);
          setStations(payloads[4].data || []);
        }
      } catch (err: any) {
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Error",
            description: err?.message || "Failed to load fuel options",
            duration: DEFAULT_TOAST_DURATION,
          });
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };

    loadOptions();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const regionOptions = useMemo(
    () =>
      regions.filter((region) => String(region.COUNTRY_ID) === form.COUNTRY_ID),
    [regions, form.COUNTRY_ID]
  );

  const districtOptions = useMemo(
    () =>
      districts.filter((district) => String(district.Region_Id) === form.REGION_ID),
    [districts, form.REGION_ID]
  );

  const stationOptions = useMemo(() => {
    if (form.DISTRICT_ID) {
      return stations.filter((station) => String(station.DISTRICT_ID) === form.DISTRICT_ID);
    }
    if (form.REGION_ID) {
      return stations.filter((station) => String(station.REGION_ID) === form.REGION_ID);
    }
    if (form.COUNTRY_ID) {
      return stations.filter((station) => String(station.COUNTRY_ID) === form.COUNTRY_ID);
    }
    return stations;
  }, [stations, form.COUNTRY_ID, form.REGION_ID, form.DISTRICT_ID]);

  const selectedStationMissing =
    !!form.FUEL_STATION_ID &&
    !stationOptions.some(
      (station) => String(station.FUEL_STATIONE_ID) === form.FUEL_STATION_ID
    );

  const handleTruckChange = (value: string) => {
    const truck = trucks.find((item) => String(item.TRUCK_ID) === value);
    setForm((prev) => ({
      ...prev,
      TRUCK_ID: value,
      TRUCK_NO: truck?.TRUCK_NO || "",
      DRIVER_EMP_ID: truck?.DRIVER_EMP_ID ? String(truck.DRIVER_EMP_ID) : "",
      DRIVER_NAME: truck?.DRIVER_NAME || "",
      DRIVER_PHONE: truck?.DRIVER_PHONE || "",
    }));
  };

  /* Country -> Region -> District -> Station cascade. Selecting a parent
     clears the child selections so stale values can never be saved. */
  const handleCountryChange = (value: string) =>
    setForm((prev) => ({
      ...prev,
      COUNTRY_ID: value,
      REGION_ID: "",
      DISTRICT_ID: "",
      FUEL_STATION_ID: "",
    }));

  const handleRegionChange = (value: string) =>
    setForm((prev) => ({
      ...prev,
      REGION_ID: value,
      DISTRICT_ID: "",
      FUEL_STATION_ID: "",
    }));

  const handleDistrictChange = (value: string) =>
    setForm((prev) => ({
      ...prev,
      DISTRICT_ID: value,
      FUEL_STATION_ID: "",
    }));

  const openAdd = () => {
    if (!canManage) return;
    setEditingId(null);
    setForm(emptyForm());
    setMode("form");
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setMode("list");
  };

  const startEdit = (item: FuelEntry) => {
    if (!canManage) return;
    setEditingId(Number(item.FUEL_ENTRY_ID ?? item.id));
    setForm({
      FUEL_DATETIME: toDateTimeInput(item.FUEL_DATETIME),
      TRUCK_ID: item.TRUCK_ID ? String(item.TRUCK_ID) : "",
      TRUCK_NO: item.TRUCK_NO || "",
      DRIVER_EMP_ID: item.DRIVER_EMP_ID ? String(item.DRIVER_EMP_ID) : "",
      DRIVER_NAME: item.DRIVER_NAME || "",
      DRIVER_PHONE: item.DRIVER_PHONE || "",
      FUEL_TYPE_ID: item.FUEL_TYPE_ID ? String(item.FUEL_TYPE_ID) : "",
      FUEL_STATION_ID: item.FUEL_STATION_ID ? String(item.FUEL_STATION_ID) : "",
      COUNTRY_ID: item.COUNTRY_ID ? String(item.COUNTRY_ID) : "",
      REGION_ID: item.REGION_ID ? String(item.REGION_ID) : "",
      DISTRICT_ID: item.DISTRICT_ID ? String(item.DISTRICT_ID) : "",
      FUEL_LTR:
        item.FUEL_LTR !== null && item.FUEL_LTR !== undefined ? String(item.FUEL_LTR) : "",
      ODOMETER:
        item.ODOMETER !== null && item.ODOMETER !== undefined ? String(item.ODOMETER) : "",
    });
    setMode("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openView = (item: FuelEntry) => {
    setViewItem(item);
    setMode("view");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async () => {
    if (!canManage) return;
    if (!form.FUEL_DATETIME) {
      toast({
        title: "Fuel Date & Time is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.TRUCK_ID) {
      toast({
        title: "Vehicle is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.FUEL_TYPE_ID) {
      toast({
        title: "Fuel type is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.COUNTRY_ID) {
      toast({
        title: "Country is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.REGION_ID) {
      toast({
        title: "Region is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.DISTRICT_ID) {
      toast({
        title: "District is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    if (!form.FUEL_STATION_ID) {
      toast({
        title: "Fuel station is required",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    const litres = Number(form.FUEL_LTR);
    if (!Number.isFinite(litres) || litres <= 0) {
      toast({
        title: "Enter a valid fuel quantity",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    const odometer = Number(form.ODOMETER);
    if (!form.ODOMETER.trim() || !Number.isFinite(odometer) || odometer < 0) {
      toast({
        title: "Enter a valid odometer reading",
        variant: "destructive",
        duration: DEFAULT_TOAST_DURATION,
      });
      return;
    }

    const payload: FuelEntryPayload = {
      FUEL_DATETIME: form.FUEL_DATETIME,
      TRUCK_ID: Number(form.TRUCK_ID),
      DRIVER_EMP_ID: form.DRIVER_EMP_ID ? Number(form.DRIVER_EMP_ID) : null,
      DRIVER_NAME: form.DRIVER_NAME || null,
      DRIVER_PHONE: form.DRIVER_PHONE || null,
      FUEL_TYPE_ID: Number(form.FUEL_TYPE_ID),
      FUEL_STATION_ID: Number(form.FUEL_STATION_ID),
      COUNTRY_ID: Number(form.COUNTRY_ID),
      REGION_ID: Number(form.REGION_ID),
      DISTRICT_ID: Number(form.DISTRICT_ID),
      FUEL_LTR: litres,
      ODOMETER: odometer,
      LINK_ID: linkId || null,
      USER: "Admin",
      MAC_ADDRESS: "WEB",
    };

    try {
      if (editingId) {
        const result = await dispatch(
          updateFuelEntry({ ...payload, FUEL_ENTRY_ID: editingId })
        ).unwrap();
        toast({
          title: result?.message || "Fuel entry updated successfully",
          duration: DEFAULT_TOAST_DURATION,
        });
      } else {
        const result = await dispatch(addFuelEntry(payload)).unwrap();
        toast({
          title: result?.message || "Fuel entry saved successfully",
          duration: DEFAULT_TOAST_DURATION,
        });
      }
      resetForm();
      dispatch(fetchFuelEntries("1"));
    } catch {
      /* the slice stores the error and the effect above shows the toast */
    }
  };

  const handleDelete = async () => {
    if (!canManage || !deleteId) return;
    try {
      const result = await dispatch(deleteFuelEntry(deleteId)).unwrap();
      setDeleteId(null);
      toast({
        title: result?.message || "Fuel entry deleted successfully",
        duration: DEFAULT_TOAST_DURATION,
      });
      dispatch(fetchFuelEntries("1"));
    } catch {
      /* the slice stores the error and the effect above shows the toast */
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const searchable = [
        item.TRUCK_NO,
        item.DRIVER_NAME,
        item.DRIVER_PHONE,
        item.FUEL_TYPE_NAME,
        item.FUEL_STATION_NAME,
        item.COUNTRY_NAME,
        item.REGION_NAME,
        item.DISTRICT_NAME,
        fmtDT(item.FUEL_DATETIME),
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [items, search]);

  const effectivePageSize: number | "ALL" =
    pageSize === "ALL" ? "ALL" : pageSize > filtered.length ? "ALL" : pageSize;

  const availablePageSizes = (PAGE_SIZES as readonly (number | "ALL")[]).filter(
    (size) => size === "ALL" || size <= filtered.length
  );

  const totalPages = effectivePageSize === "ALL" ? 1 : Math.ceil(filtered.length / effectivePageSize);

  const paginated = useMemo(() => {
    if (effectivePageSize === "ALL") return filtered;
    const start = (currentPage - 1) * effectivePageSize;
    return filtered.slice(start, start + effectivePageSize);
  }, [filtered, currentPage, effectivePageSize]);

  if (mode === "view" && viewItem) {
    return (
      <div className="space-y-4">
        <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setViewItem(null);
              setMode("list");
            }}
            className="h-9"
          >
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <Button size="sm" onClick={() => window.print()} className="h-9">
            <Printer className="mr-1 h-4 w-4" /> Print / Save PDF
          </Button>
        </div>

        <FuelVoucher item={viewItem} />
      </div>
    );
  }

  if (mode === "form") {
    return (
      <div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetForm}
              className="h-9 text-xs"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Back
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <FuelIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                {editingId ? "Edit Fuel Entry" : "Refill Fuel"}
              </h1>
              <p className="text-sm text-muted-foreground">
                Pick the fuel type, location and station; the driver auto-fills
                from the vehicle.
              </p>
            </div>
          </div>
          {editingId && (
            <Badge variant="outline" className="text-[10px] uppercase">
              Editing #{editingId}
            </Badge>
          )}
        </div>

        <div className="bg-card rounded-xl border p-4 sm:p-6 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4">
            <div className="xl:col-span-2">
              <Label className="text-xs">Date &amp; Time (auto)</Label>
              <Input
                type="datetime-local"
                value={form.FUEL_DATETIME}
                disabled
                title="Set automatically and cannot be changed"
                className="h-9 text-xs bg-muted"
              />
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Vehicle <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.TRUCK_ID}
                onValueChange={handleTruckChange}
                disabled={trucksLoading}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder={trucksLoading ? "Loading trucks..." : "Select vehicle"} />
                </SelectTrigger>
                <SelectContent>
                  {selectedTruckMissing && (
                    <SelectItem value={form.TRUCK_ID}>
                      {form.TRUCK_NO || `Truck #${form.TRUCK_ID}`}
                    </SelectItem>
                  )}
                  {trucks.map((truck) => (
                    <SelectItem key={truck.TRUCK_ID} value={String(truck.TRUCK_ID)}>
                      {truck.TRUCK_NO}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Odometer <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={form.ODOMETER}
                  onChange={(e) => setForm((prev) => ({ ...prev, ODOMETER: e.target.value }))}
                  placeholder="0"
                  className="h-9 text-xs pr-10"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Km
                </span>
              </div>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Fuel Type <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.FUEL_TYPE_ID}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, FUEL_TYPE_ID: value }))
                }
                disabled={optionsLoading}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue
                    placeholder={optionsLoading ? "Loading fuel types..." : "Select fuel type"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {fuelTypes.map((fuelType) => (
                    <SelectItem
                      key={fuelType.FUEL_TYPE_ID}
                      value={String(fuelType.FUEL_TYPE_ID)}
                    >
                      {fuelType.FUEL_TYPE_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Fuel <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.FUEL_LTR}
                  onChange={(e) => setForm((prev) => ({ ...prev, FUEL_LTR: e.target.value }))}
                  placeholder="0.00"
                  className="h-9 text-xs pr-10"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Ltr
                </span>
              </div>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Country <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.COUNTRY_ID}
                onValueChange={handleCountryChange}
                disabled={optionsLoading}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent>
                  {countries.map((country) => (
                    <SelectItem
                      key={country.Country_Id}
                      value={String(country.Country_Id)}
                    >
                      {country.Country_Name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Region <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.REGION_ID}
                onValueChange={handleRegionChange}
                disabled={optionsLoading || !form.COUNTRY_ID}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue
                    placeholder={
                      form.COUNTRY_ID ? "Select region" : "Select country first"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {regionOptions.map((region) => (
                    <SelectItem
                      key={region.REGION_ID}
                      value={String(region.REGION_ID)}
                    >
                      {region.REGION_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                District <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.DISTRICT_ID}
                onValueChange={handleDistrictChange}
                disabled={optionsLoading || !form.REGION_ID}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue
                    placeholder={
                      form.REGION_ID ? "Select district" : "Select region first"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {districtOptions.map((district) => (
                    <SelectItem
                      key={district.District_id}
                      value={String(district.District_id)}
                    >
                      {district.District_Name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">
                Fuel Station <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.FUEL_STATION_ID}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, FUEL_STATION_ID: value }))
                }
                disabled={optionsLoading || !form.DISTRICT_ID}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue
                    placeholder={
                      form.DISTRICT_ID
                        ? "Select fuel station"
                        : "Select district first"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {selectedStationMissing && (
                    <SelectItem value={form.FUEL_STATION_ID}>
                      Station #{form.FUEL_STATION_ID}
                    </SelectItem>
                  )}
                  {stationOptions.map((station) => (
                    <SelectItem
                      key={station.FUEL_STATIONE_ID}
                      value={String(station.FUEL_STATIONE_ID)}
                    >
                      {station.FUEL_STATIONE_NAME}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">Driver Name</Label>
              <Input
                value={form.DRIVER_NAME}
                readOnly
                placeholder="Auto-filled from vehicle"
                className="h-9 text-xs bg-muted"
              />
            </div>

            <div className="xl:col-span-2">
              <Label className="text-xs">Driver Number</Label>
              <Input
                value={form.DRIVER_PHONE}
                readOnly
                placeholder="Auto-filled from vehicle"
                className="h-9 text-xs bg-muted"
              />
            </div>

            <div className="xl:col-span-2 flex items-end gap-2">
              <Button
                onClick={handleSave}
                disabled={saving || trucksLoading}
                className="h-9 text-xs flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {editingId ? "Update" : "Save Fuel"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={resetForm}
                className="h-9 text-xs"
              >
                <X className="w-4 h-4 mr-1" />
                Cancel
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <FuelIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Refill Fuel</h1>
            <p className="text-sm text-muted-foreground">
              Record fuel refills for trucks and review previous entries
            </p>
          </div>
        </div>
        {canManage && (
          <Button
            onClick={openAdd}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4 mr-2" /> Refill Fuel
          </Button>
        )}
      </div>

      <div className="bg-card rounded-xl border p-4 sm:p-6 shadow-sm overflow-hidden w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Fuel Entries</h2>
            <p className="text-xs text-muted-foreground">
              {items.length} {items.length === 1 ? "entry" : "entries"} found
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search vehicle, station or location..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Show</span>
              <Select
                value={String(effectivePageSize)}
                onValueChange={(value) => {
                  setPageSize(value === "ALL" ? "ALL" : Number(value));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-20 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availablePageSizes.map((size) => (
                    <SelectItem key={String(size)} value={String(size)}>
                      {String(size)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto w-full max-w-[calc(100vw-2rem)] sm:max-w-none">
          {loading ? (
            <div className="w-full space-y-4">
              {[...Array(5)].map((_, index) => (
                <div key={index} className="flex items-center space-x-4 py-4 border-b">
                  <Skeleton className="h-4 w-4" />
                  {[...Array(10)].map((_, cell) => (
                    <Skeleton key={cell} className="h-4 flex-1" />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs w-20">
                    Actions
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Date &amp; Time
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Vehicle No
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Driver Name
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Driver Number
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Fuel Type
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Fuel Station
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Location
                  </th>
                  <th className="text-right p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Fuel (Ltr)
                  </th>
                  <th className="text-right p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Odometer
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((item) => (
                  <tr
                    key={item.FUEL_ENTRY_ID ?? item.id}
                    className="border-b hover:bg-muted/30 transition-colors"
                  >
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button
                          onClick={() => openView(item)}
                          className="p-1.5 rounded hover:bg-muted transition-colors"
                          title="View fuel voucher"
                        >
                          <Eye className="w-4 h-4 text-muted-foreground" />
                        </button>
                        {canManage && (
                          <button
                            onClick={() => startEdit(item)}
                            className="p-1.5 rounded hover:bg-muted transition-colors"
                            title="Edit fuel entry"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </button>
                        )}
                        {canManage && (
                          <button
                            onClick={() =>
                              setDeleteId(Number(item.FUEL_ENTRY_ID ?? item.id))
                            }
                            className="p-1.5 rounded hover:bg-destructive/10 transition-colors"
                            title="Delete fuel entry"
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-xs whitespace-nowrap">{fmtDT(item.FUEL_DATETIME)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <Truck className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="font-medium">{item.TRUCK_NO || "—"}</span>
                      </div>
                    </td>
                    <td className="p-3">{item.DRIVER_NAME || "—"}</td>
                    <td className="p-3 text-xs">{item.DRIVER_PHONE || "—"}</td>
                    <td className="p-3 text-xs">{item.FUEL_TYPE_NAME || "—"}</td>
                    <td className="p-3 text-xs">{item.FUEL_STATION_NAME || "—"}</td>
                    <td className="p-3 text-xs">
                      {[item.COUNTRY_NAME, item.REGION_NAME, item.DISTRICT_NAME]
                        .filter(Boolean)
                        .join(" / ") || "—"}
                    </td>
                    <td className="p-3 text-right font-semibold tabular-nums">
                      {fmtLtr(item.FUEL_LTR)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtOdoKm(item.ODOMETER)}
                    </td>
                  </tr>
                ))}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <FuelIcon className="w-8 h-8 text-muted-foreground/40" />
                        <p>No fuel entries found</p>
                      </div>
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
                onClick={() => setCurrentPage((page) => page - 1)}
                className="h-8 text-xs"
              >
                Previous
              </Button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => {
                let page: number;
                if (totalPages <= 5) page = index + 1;
                else if (currentPage <= 3) page = index + 1;
                else if (currentPage >= totalPages - 2) page = totalPages - 4 + index;
                else page = currentPage - 2 + index;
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
                onClick={() => setCurrentPage((page) => page + 1)}
                className="h-8 text-xs"
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete fuel entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark the entry as Inactive (soft delete). The record will remain
              visible in the Inactive filter.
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
    </div>
  );
}
