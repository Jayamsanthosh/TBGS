"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Fuel as FuelIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import {
  fetchFuelEntries,
  addFuelEntry,
  updateFuelEntry,
  deleteFuelEntry,
  clearFuelEntryError,
  type FuelEntry,
  type FuelEntryPayload,
} from "@/lib/fuelEntrySlice";
import { API_URL } from "@/lib/config";
import { useLinkPagesId } from "@/hooks/useLinkPagesId";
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

interface FuelForm {
  FUEL_DATETIME: string;
  TRUCK_ID: string;
  TRUCK_NO: string;
  DRIVER_EMP_ID: string;
  DRIVER_NAME: string;
  DRIVER_PHONE: string;
  FUEL_LTR: string;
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

const emptyForm = (): FuelForm => ({
  FUEL_DATETIME: nowDateTimeInput(),
  TRUCK_ID: "",
  TRUCK_NO: "",
  DRIVER_EMP_ID: "",
  DRIVER_NAME: "",
  DRIVER_PHONE: "",
  FUEL_LTR: "",
});

const isActive = (item: FuelEntry) => Number(item.STATUS) !== 0;

export default function FuelPage() {
  const dispatch = useAppDispatch();
  const { items, loading, saving, error } = useAppSelector((state) => state.fuelEntry);
  const { toast } = useToast();
  const linkId = useLinkPagesId();

  const [trucks, setTrucks] = useState<TruckOption[]>([]);
  const [trucksLoading, setTrucksLoading] = useState(true);
  const [mode, setMode] = useState<"list" | "form">("list");
  const [form, setForm] = useState<FuelForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState<number | "ALL">(10);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    dispatch(fetchFuelEntries(statusFilter));
  }, [dispatch, statusFilter]);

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

  const openAdd = () => {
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
    setEditingId(Number(item.FUEL_ENTRY_ID ?? item.id));
    setForm({
      FUEL_DATETIME: toDateTimeInput(item.FUEL_DATETIME),
      TRUCK_ID: item.TRUCK_ID ? String(item.TRUCK_ID) : "",
      TRUCK_NO: item.TRUCK_NO || "",
      DRIVER_EMP_ID: item.DRIVER_EMP_ID ? String(item.DRIVER_EMP_ID) : "",
      DRIVER_NAME: item.DRIVER_NAME || "",
      DRIVER_PHONE: item.DRIVER_PHONE || "",
      FUEL_LTR:
        item.FUEL_LTR !== null && item.FUEL_LTR !== undefined ? String(item.FUEL_LTR) : "",
    });
    setMode("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async () => {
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

    const litres = Number(form.FUEL_LTR);
    if (!Number.isFinite(litres) || litres <= 0) {
      toast({
        title: "Enter a valid fuel quantity",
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
      FUEL_LTR: litres,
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
      dispatch(fetchFuelEntries(statusFilter));
    } catch {
      /* the slice stores the error and the effect above shows the toast */
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const result = await dispatch(deleteFuelEntry(deleteId)).unwrap();
      setDeleteId(null);
      toast({
        title: result?.message || "Fuel entry deleted successfully",
        duration: DEFAULT_TOAST_DURATION,
      });
      dispatch(fetchFuelEntries(statusFilter));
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
                {editingId ? "Edit Fuel Entry" : "Add Fuel"}
              </h1>
              <p className="text-sm text-muted-foreground">
                Select a vehicle to auto-fill the assigned driver.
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
              <Label className="text-xs">
                Date &amp; Time <span className="text-destructive">*</span>
              </Label>
              <div className="flex gap-2">
                <Input
                  type="datetime-local"
                  value={form.FUEL_DATETIME}
                  onChange={(e) => setForm((prev) => ({ ...prev, FUEL_DATETIME: e.target.value }))}
                  className="h-9 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3 text-xs shrink-0"
                  onClick={() => setForm((prev) => ({ ...prev, FUEL_DATETIME: nowDateTimeInput() }))}
                >
                  Now
                </Button>
              </div>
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
            <h1 className="text-2xl font-bold text-foreground">Fuel</h1>
            <p className="text-sm text-muted-foreground">
              Record fuel filled for trucks and review previous entries
            </p>
          </div>
        </div>
        <Button
          onClick={openAdd}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="w-4 h-4 mr-2" /> Add Fuel
        </Button>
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
                placeholder="Search vehicle or driver..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-32 h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="1">Active</SelectItem>
                <SelectItem value="0">Inactive</SelectItem>
              </SelectContent>
            </Select>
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
                  {[...Array(6)].map((_, cell) => (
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
                  <th className="text-right p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Fuel (Ltr)
                  </th>
                  <th className="text-left p-3 font-semibold text-muted-foreground uppercase text-xs">
                    Status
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
                      {isActive(item) ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => startEdit(item)}
                            className="p-1.5 rounded hover:bg-muted transition-colors"
                            title="Edit fuel entry"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteId(Number(item.FUEL_ENTRY_ID ?? item.id))
                            }
                            className="p-1.5 rounded hover:bg-destructive/10 transition-colors"
                            title="Delete fuel entry"
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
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
                    <td className="p-3 text-right font-semibold tabular-nums">
                      {fmtLtr(item.FUEL_LTR)}
                    </td>
                    <td className="p-3">
                      <Badge
                        variant="outline"
                        className={`${
                          isActive(item)
                            ? "bg-green-500/10 text-green-600 border-green-200"
                            : "bg-red-500/10 text-red-600 border-red-200"
                        } px-2 py-0.5 text-[10px] uppercase font-bold`}
                      >
                        {isActive(item) ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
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
