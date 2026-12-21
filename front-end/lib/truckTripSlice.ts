import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { API_URL } from "./config";

export interface TruckTripDtl {
  id?: number;
  TRIP_DTL_ID?: number;
  TRIP_NO?: string;
  LINE_NO?: number;
  MOVEMENT_TYPE?: "OUT" | "IN" | string;
  PRODUCT_ID?: number;
  PRODUCT_NAME?: string;
  UOM_ID?: number;
  UOM_NAME?: string;
  QUANTITY?: any;
  REMARKS?: string | null;
  STATUS_ENTRY?: string;
}

export interface TruckTripGridData {
  id?: string | number;
  SNO?: number;
  TRIP_NO?: string;
  tripNo?: string;
  refNo?: string;
  TRIP_DATE?: string;
  TRUCK_ID?: number;
  TRUCK_NO?: string;
  DRIVER_EMP_ID?: number;
  DRIVER_FULL_NAME?: string;
  DRIVER_NAME?: string;
  DRIVER_PHONE?: string;
  TRIP_TEMPLATE_ID?: number;
  TRIP_TEMPLATE_NAME?: string;
  FROM_LOCATION_ID?: number;
  FROM_LOCATION_NAME?: string;
  TO_LOCATION_ID?: number;
  TO_LOCATION_NAME?: string;
  DESTINATION?: string;
  PURPOSE?: string;
  CONSIGNMENT_NO?: string | null;
  CUSTOMER_NAME?: string | null;
  CONSIGNEE_NAME?: string | null;
  CONSIGNEE_PHONE?: string | null;
  CONSIGNEE_ADDRESS?: string | null;
  EXPECTED_DELIVERY?: string | null;
  CONSIGNMENT_STATUS?: string | null;
  OUT_TIME?: string;
  OUT_ODOMETER?: any;
  OUT_FUEL_LEVEL?: any;
  IN_TIME?: string;
  IN_ODOMETER?: any;
  IN_FUEL_LEVEL?: any;
  TOTAL_KM?: any;
  STATUS_ID?: number;
  STATUS_NAME?: string;
  STATUS_ENTRY?: string;
  REMARKS?: string;
  OUT_LINE_COUNT?: number;
  IN_LINE_COUNT?: number;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
  dtls?: TruckTripDtl[];
}

interface TruckTripState {
  items: TruckTripGridData[];
  header: TruckTripGridData | null;
  dtls: TruckTripDtl[];
  loading: boolean;
  hdrLoading: boolean;
  dtlLoading: boolean;
  error: string | null;
}

const initialState: TruckTripState = {
  items: [],
  header: null,
  dtls: [],
  loading: false,
  hdrLoading: false,
  dtlLoading: false,
  error: null,
};

const readError = async (response: Response, fallback: string) => {
  const data = await response.json().catch(() => ({}));
  return data.message || fallback;
};

export const fetchTruckTrips = createAsyncThunk(
  "truckTrip/fetchAll",
  async (
    params: { status?: string; truckId?: number | string; from?: string; to?: string } = {},
    { rejectWithValue }
  ) => {
    try {
      const search = new URLSearchParams();
      if (params.status) search.set("status", params.status);
      if (params.truckId) search.set("truckId", String(params.truckId));
      if (params.from) search.set("from", params.from);
      if (params.to) search.set("to", params.to);
      const qs = search.toString();
      const response = await fetch(`${API_URL}/truck-trip-log${qs ? `?${qs}` : ""}`);
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch truck trips"));
      }
      const json = await response.json();
      return (json.data || []).map((u: any) => ({
        ...u,
        id: u.SNO ?? u.TRIP_NO ?? u.id,
        tripNo: u.TRIP_NO,
        refNo: u.TRIP_NO,
      })) as TruckTripGridData[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch truck trips");
    }
  }
);

export const fetchTruckTripHdr = createAsyncThunk(
  "truckTrip/fetchHdr",
  async (tripNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-trip-log/hdr?tripNo=${encodeURIComponent(tripNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch truck trip"));
      }
      const json = await response.json();
      return json.data || null;
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch truck trip");
    }
  }
);

export const fetchTruckTripDtls = createAsyncThunk(
  "truckTrip/fetchDtls",
  async (tripNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-trip-log/dtls?tripNo=${encodeURIComponent(tripNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch product lines"));
      }
      const json = await response.json();
      return (json.data || []) as TruckTripDtl[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch product lines");
    }
  }
);

export const addTruckTrip = createAsyncThunk(
  "truckTrip/add",
  async (item: TruckTripGridData, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-trip-log`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save truck trip"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save truck trip");
    }
  }
);

export const updateTruckTrip = createAsyncThunk(
  "truckTrip/update",
  async (item: TruckTripGridData, { rejectWithValue }) => {
    try {
      const tripNo = item.tripNo || item.TRIP_NO || item.refNo || "";
      if (!tripNo) return rejectWithValue("Missing trip number");
      const response = await fetch(
        `${API_URL}/truck-trip-log/${encodeURIComponent(String(tripNo))}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update truck trip"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update truck trip");
    }
  }
);

export const deleteTruckTrip = createAsyncThunk(
  "truckTrip/delete",
  async (tripNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-trip-log/${encodeURIComponent(tripNo)}`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete truck trip"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete truck trip");
    }
  }
);

export const addTruckTripDtl = createAsyncThunk(
  "truckTrip/addDtl",
  async (item: TruckTripDtl, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-trip-log/dtl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save product line"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save product line");
    }
  }
);

export const updateTruckTripDtl = createAsyncThunk(
  "truckTrip/updateDtl",
  async (item: TruckTripDtl, { rejectWithValue }) => {
    try {
      const id = item.TRIP_DTL_ID || item.id;
      if (!id) return rejectWithValue("Missing product line id");
      const response = await fetch(`${API_URL}/truck-trip-log/dtl/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update product line"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update product line");
    }
  }
);

export const deleteTruckTripDtl = createAsyncThunk(
  "truckTrip/deleteDtl",
  async (id: number | string, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-trip-log/dtl/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete product line"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete product line");
    }
  }
);

export const submitTruckTrip = createAsyncThunk(
  "truckTrip/submit",
  async (tripNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-trip-log/${encodeURIComponent(tripNo)}/submit`,
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to submit truck trip"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to submit truck trip");
    }
  }
);

const truckTripSlice = createSlice({
  name: "truckTrip",
  initialState,
  reducers: {
    clearTruckTripError(state) {
      state.error = null;
    },
    resetTruckTripForm(state) {
      state.header = null;
      state.dtls = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTruckTrips.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTruckTrips.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchTruckTrips.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || action.error.message || "Failed to fetch truck trips";
      })
      .addCase(fetchTruckTripHdr.pending, (state) => {
        state.hdrLoading = true;
      })
      .addCase(fetchTruckTripHdr.fulfilled, (state, action) => {
        state.hdrLoading = false;
        state.header = action.payload;
      })
      .addCase(fetchTruckTripHdr.rejected, (state) => {
        state.hdrLoading = false;
      })
      .addCase(fetchTruckTripDtls.pending, (state) => {
        state.dtlLoading = true;
      })
      .addCase(fetchTruckTripDtls.fulfilled, (state, action) => {
        state.dtlLoading = false;
        state.dtls = action.payload;
      })
      .addCase(fetchTruckTripDtls.rejected, (state) => {
        state.dtlLoading = false;
      })
      .addCase(addTruckTrip.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to save truck trip";
      })
      .addCase(updateTruckTrip.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to update truck trip";
      })
      .addCase(deleteTruckTrip.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to delete truck trip";
      })
      .addCase(addTruckTripDtl.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to save product line";
      })
      .addCase(updateTruckTripDtl.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to update product line";
      })
      .addCase(deleteTruckTripDtl.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to delete product line";
      })
      .addCase(submitTruckTrip.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to submit truck trip";
      });
  },
});

export const { clearTruckTripError, resetTruckTripForm } = truckTripSlice.actions;
export default truckTripSlice.reducer;
