import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { API_URL } from "./config";

export interface TruckServiceJobCardDtl {
  id?: number;
  JC_DTL_ID?: number;
  JC_NO?: string;
  LINE_NO?: number;
  PRODUCT_ID?: number | "" | null;
  PRODUCT_NAME?: string | null;
  PRODUCT_CODE?: string | null;
  WORK_DESCRIPTION?: string | null;
  REQUIRED_QUANTITY?: number | string | null;
  AVAILABLE_STOCK?: number | string | null;
  UNIT?: string | null;
  ESTIMATED_PRICE?: number | string | null;
  TOTAL_AMOUNT?: number | string | null;
  PRODUCT_AMOUNT?: number | string | null;
  OLD_SERIAL_NO?: string | null;
  NEW_SERIAL_NO?: string | null;
  CHANGED_BY_EMP_ID?: number | "" | null;
  CHANGED_BY_NAME?: string;
  CHANGED_DATE?: string | null;
  REASON?: string | null;
  REMARKS?: string | null;
  LINK_ID?: number | null;
}

export interface TruckServiceGridData {
  id?: string | number;
  SNO?: number;
  JC_NO?: string;
  jcNo?: string;
  refNo?: string;
  JC_DATE?: string;
  REPORTED_TIME?: string;
  TRUCK_ID?: number;
  TRUCK_NO?: string;
  DRIVER_EMP_ID?: number;
  DRIVER_FULL_NAME?: string;
  DRIVER_NAME?: string;
  DRIVER_PHONE?: string;
  ODOMETER?: any;
  SERVICE_TYPE_ID?: number;
  SERVICE_TYPE_NAME?: string;
  PROBLEM?: string;
  REMARKS?: string;
  STATUS_ENTRY?: string;
  JOB_CARD_STATUS?: string | null;
  SECTION_HEAD_RESPONSE_PERSON_EMP_ID?: number;
  SECTION_HEAD_RESPONSE_DATE?: string;
  SECTION_HEAD_RESPONSE_STATUS?: string;
  SECTION_HEAD_RESPONSE_REMARKS?: string;
  FINAL_RESPONSE_PERSON?: string;
  FINAL_RESPONSE_DATE?: string;
  FINAL_RESPONSE_STATUS?: string;
  FINAL_RESPONSE_REMARKS?: string;
  SERVICE_DONE_DATE?: string;
  SERVICE_DONE_ODOMETER?: any;
  WORK_DONE?: string;
  SERVICED_BY_EMP_ID?: number;
  SERVICED_BY_NAME?: string;
  SERVICE_COST?: any;
  NEXT_SERVICE_DUE_KM?: any;
  NEXT_SERVICE_DUE_DATE?: string;
  SERVICE_REMARKS?: string;
  SERVICE_PRIORITY_ID?: number | string | null;
  EXPECTED_COMPLETION_DATE?: string | null;
  CURRENT_FUEL_LEVEL?: number | string | null;
  INSPECTION_ENGINE_CONDITION?: string | null;
  INSPECTION_BRAKE_CONDITION?: string | null;
  INSPECTION_TYRE_CONDITION?: string | null;
  INSPECTION_BATTERY_CONDITION?: string | null;
  INSPECTION_CLUTCH_CONDITION?: string | null;
  INSPECTION_GEARBOX_CONDITION?: string | null;
  INSPECTION_SUSPENSION_CONDITION?: string | null;
  INSPECTION_LIGHTS_CONDITION?: string | null;
  INSPECTION_OIL_LEVEL?: string | null;
  INSPECTION_COOLANT_LEVEL?: string | null;
  INSPECTION_REMARKS?: string | null;
  INSPECTION_CONDITION?: string | null;
  WORK_CATEGORY?: string | null;
  WORK_DESCRIPTION?: string | null;
  WORK_MECHANIC?: string | null;
  LABOUR_HOURS?: number | null;
  WORK_REMARKS?: string | null;
  SERVICE_REPLACED_PARTS?: string | null;
  TOTAL_SPARE_PARTS_COST?: number | string | null;
  OTHER_CHARGES?: number | string | null;
  FINAL_INSPECTION_REMARKS?: string | null;
  PRODUCT_LINE_COUNT?: number;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

interface TruckServiceState {
  items: TruckServiceGridData[];
  header: TruckServiceGridData | null;
  dtls: TruckServiceJobCardDtl[];
  loading: boolean;
  hdrLoading: boolean;
  dtlLoading: boolean;
  error: string | null;
}

const initialState: TruckServiceState = {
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

export const fetchTruckServiceJobCards = createAsyncThunk(
  "truckService/fetchAll",
  async (
    params: {
      status?: string;
      truckId?: number | string;
      from?: string;
      to?: string;
      search?: string;
    } = {},
    { rejectWithValue }
  ) => {
    try {
      const search = new URLSearchParams();
      if (params.status) search.set("status", params.status);
      if (params.truckId) search.set("truckId", String(params.truckId));
      if (params.from) search.set("from", params.from);
      if (params.to) search.set("to", params.to);
      if (params.search) search.set("search", params.search);
      const qs = search.toString();
      const response = await fetch(`${API_URL}/truck-service${qs ? `?${qs}` : ""}`);
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch job cards"));
      }
      const json = await response.json();
      return (json.data || []).map((u: any) => ({
        ...u,
        id: u.SNO ?? u.JC_NO ?? u.id,
        jcNo: u.JC_NO,
        refNo: u.JC_NO,
      })) as TruckServiceGridData[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch job cards");
    }
  }
);

export const fetchTruckServiceJobCardHdr = createAsyncThunk(
  "truckService/fetchHdr",
  async (jcNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/hdr?jcNo=${encodeURIComponent(jcNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch job card"));
      }
      const json = await response.json();
      return json.data || null;
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch job card");
    }
  }
);

export const fetchTruckServiceJobCardDtls = createAsyncThunk(
  "truckService/fetchDtls",
  async (jcNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/dtls?jcNo=${encodeURIComponent(jcNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch product changes"));
      }
      const json = await response.json();
      return (json.data || []) as TruckServiceJobCardDtl[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch product changes");
    }
  }
);

export const addTruckServiceJobCard = createAsyncThunk(
  "truckService/add",
  async (item: TruckServiceGridData, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-service`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save job card");
    }
  }
);

export const updateTruckServiceJobCard = createAsyncThunk(
  "truckService/update",
  async (item: TruckServiceGridData, { rejectWithValue }) => {
    try {
      const jcNo = item.jcNo || item.JC_NO || item.refNo || "";
      if (!jcNo) return rejectWithValue("Missing job card number");
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(String(jcNo))}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update job card");
    }
  }
);

export const deleteTruckServiceJobCard = createAsyncThunk(
  "truckService/delete",
  async (jcNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(jcNo)}`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete job card");
    }
  }
);

export const addTruckServiceJobCardDtl = createAsyncThunk(
  "truckService/addDtl",
  async (item: TruckServiceJobCardDtl, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-service/dtl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save product change"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save product change");
    }
  }
);

export const updateTruckServiceJobCardDtl = createAsyncThunk(
  "truckService/updateDtl",
  async (item: TruckServiceJobCardDtl, { rejectWithValue }) => {
    try {
      const id = item.JC_DTL_ID || item.id;
      if (!id) return rejectWithValue("Missing product change id");
      const response = await fetch(`${API_URL}/truck-service/dtl/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update product change"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update product change");
    }
  }
);

export const updateTruckServiceJobCardDtlSerial = createAsyncThunk(
  "truckService/updateDtlSerial",
  async (
    item: {
      id: number | string;
      OLD_SERIAL_NO?: string | null;
      NEW_SERIAL_NO?: string | null;
    },
    { rejectWithValue }
  ) => {
    try {
      const id = item.id;
      if (!id) return rejectWithValue("Missing product change id");
      const response = await fetch(`${API_URL}/truck-service/dtl/${id}/serials`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          OLD_SERIAL_NO: item.OLD_SERIAL_NO ?? null,
          NEW_SERIAL_NO: item.NEW_SERIAL_NO ?? null,
        }),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save serial numbers"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save serial numbers");
    }
  }
);

export const deleteTruckServiceJobCardDtl = createAsyncThunk(
  "truckService/deleteDtl",
  async (id: number | string, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/truck-service/dtl/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete product change"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete product change");
    }
  }
);

export const submitTruckServiceJobCard = createAsyncThunk(
  "truckService/submit",
  async (jcNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(jcNo)}/submit`,
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to submit job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to submit job card");
    }
  }
);

export const approveTruckServiceJobCard = createAsyncThunk(
  "truckService/approve",
  async (
    args: { jcNo: string; remarks?: string; approverEmpId?: number | string | null },
    { rejectWithValue }
  ) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(args.jcNo)}/approve`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            REMARKS: args.remarks || "",
            APPROVER_EMP_ID: args.approverEmpId ?? null,
          }),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to approve job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to approve job card");
    }
  }
);

export const rejectTruckServiceJobCard = createAsyncThunk(
  "truckService/reject",
  async (
    args: { jcNo: string; remarks: string; approverEmpId?: number | string | null },
    { rejectWithValue }
  ) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(args.jcNo)}/reject`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            REMARKS: args.remarks,
            APPROVER_EMP_ID: args.approverEmpId ?? null,
          }),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to reject job card"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to reject job card");
    }
  }
);

export const completeTruckServiceJobCard = createAsyncThunk(
  "truckService/complete",
  async (
    args: { jcNo: string; data: Record<string, any> },
    { rejectWithValue }
  ) => {
    try {
      const response = await fetch(
        `${API_URL}/truck-service/${encodeURIComponent(args.jcNo)}/complete`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(args.data),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to complete service"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to complete service");
    }
  }
);

const truckServiceSlice = createSlice({
  name: "truckService",
  initialState,
  reducers: {
    clearTruckServiceError(state) {
      state.error = null;
    },
    resetTruckServiceForm(state) {
      state.header = null;
      state.dtls = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTruckServiceJobCards.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTruckServiceJobCards.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchTruckServiceJobCards.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to fetch job cards";
      })
      .addCase(fetchTruckServiceJobCardHdr.pending, (state) => {
        state.hdrLoading = true;
      })
      .addCase(fetchTruckServiceJobCardHdr.fulfilled, (state, action) => {
        state.hdrLoading = false;
        state.header = action.payload;
      })
      .addCase(fetchTruckServiceJobCardHdr.rejected, (state) => {
        state.hdrLoading = false;
      })
      .addCase(fetchTruckServiceJobCardDtls.pending, (state) => {
        state.dtlLoading = true;
      })
      .addCase(fetchTruckServiceJobCardDtls.fulfilled, (state, action) => {
        state.dtlLoading = false;
        state.dtls = action.payload;
      })
      .addCase(fetchTruckServiceJobCardDtls.rejected, (state) => {
        state.dtlLoading = false;
      });
  },
});

export const { clearTruckServiceError, resetTruckServiceForm } =
  truckServiceSlice.actions;
export default truckServiceSlice.reducer;
