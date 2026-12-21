import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { API_URL } from "./config";

export interface ConsignmentDtl {
  id?: number;
  CONSIGNMENT_DTL_ID?: number;
  CONSIGNMENT_NO?: string;
  STOP_ID?: number | string | null;
  STOP_SEQ?: number;
  CUSTOMER_NAME?: string;
  STOP_LOCATION_NAME?: string;
  LINE_NO?: number;
  PRODUCT_ID?: number | string;
  PRODUCT_NAME?: string;
  UOM_ID?: number | string;
  UOM_NAME?: string;
  QUANTITY?: any;
  PACKAGE_COUNT?: any;
  WEIGHT?: any;
  REMARKS?: string | null;
}

export interface ConsignmentStop {
  id?: number;
  STOP_ID?: number;
  CONSIGNMENT_NO?: string;
  STOP_SEQ?: number;
  CUSTOMER_BP_ID?: number | string | null;
  CUSTOMER_NAME?: string;
  LOCATION_ID?: number | string | null;
  LOCATION_NAME?: string;
  STOP_ADDRESS?: string | null;
  CONTACT_NAME?: string | null;
  CONTACT_PHONE?: string | null;
  PLANNED_TIME?: string | null;
  ACTUAL_TIME?: string | null;
  STOP_STATUS?: string;
  STOP_STATUS_NAME?: string;
  FREIGHT_AMOUNT?: any;
  CURRENCY_ID?: number | string | null;
  CURRENCY_NAME?: string | null;
  RECEIVER_NAME?: string | null;
  RECEIVER_PHONE?: string | null;
  RECEIVED_BY?: string | null;
  DELIVERY_CONDITION?: string | null;
  DELIVERY_REMARKS?: string | null;
  DELIVERY_PLACE?: string | null;
  DELIVERY_FUEL_LEVEL?: number | string | null;
  DELIVERY_ODOMETER?: number | string | null;
  POD_DATE?: string | null;
  POD_BY?: string | null;
  PRODUCT_COUNT?: number;
  TOTAL_QUANTITY?: any;
  REMARKS?: string | null;
}

export interface ConsignmentGridData {
  id?: string | number;
  CONSIGNMENT_ID?: number;
  CONSIGNMENT_NO?: string;
  consignmentNo?: string;
  refNo?: string;
  CONSIGNMENT_DATE?: string;
  STATUS_ENTRY?: string;
  STATUS_NAME?: string;
  CUSTOMER_BP_ID?: number | string;
  CUSTOMER_NAME?: string;
  CONSIGNEE_NAME?: string | null;
  CONSIGNEE_PHONE?: string | null;
  CONSIGNEE_ADDRESS?: string | null;
  TRANSPORT_SERVICE_TYPE_ID?: number | string | null;
  TRANSPORT_SERVICE_TYPE_NAME?: string | null;
  PRIORITY?: string | null;
  TRIP_TEMPLATE_ID?: number | string | null;
  TRIP_TEMPLATE_NAME?: string | null;
  FROM_LOCATION_ID?: number | string | null;
  FROM_LOCATION_NAME?: string;
  TO_LOCATION_ID?: number | string | null;
  TO_LOCATION_NAME?: string;
  DESTINATION?: string | null;
  DISTANCE_KM?: any;
  PURPOSE?: string | null;
  TRUCK_ID?: number | string;
  TRUCK_NO?: string;
  TRAILER_ID?: number | string | null;
  TRAILER_NO?: string | null;
  DRIVER_EMP_ID?: number | string | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  ASSIGNED_EMP_ID?: number | string | null;
  ASSIGNED_NAME?: string | null;
  SCHEDULED_DEPARTURE?: string | null;
  EXPECTED_DELIVERY?: string | null;
  ACTUAL_DEPARTURE?: string | null;
  ACTUAL_DELIVERY?: string | null;
  START_ODOMETER?: any;
  END_ODOMETER?: any;
  TOTAL_KM?: any;
  OUT_FUEL_LEVEL?: any;
  IN_FUEL_LEVEL?: any;
  PACKAGE_COUNT?: any;
  GROSS_WEIGHT?: any;
  SEAL_NO?: string | null;
  FREIGHT_AMOUNT?: any;
  CURRENCY_ID?: number | string | null;
  CURRENCY_NAME?: string | null;
  REFERENCE_NO?: string | null;
  REFERENCE_TYPE?: string | null;
  RECEIVER_NAME?: string | null;
  RECEIVER_PHONE?: string | null;
  RECEIVED_BY?: string | null;
  DELIVERY_CONDITION?: string | null;
  DELIVERY_REMARKS?: string | null;
  REMARKS?: string | null;
  TRIP_NO?: string | null;
  PRODUCT_COUNT?: number;
  TOTAL_QUANTITY?: any;
  STOP_COUNT?: number;
  DELIVERED_AT?: string | null;
  DELIVERED_STOPS?: number;
  CUSTOMER_LIST?: string | null;
  LINK_ID?: number | null;
  CREATED_BY?: string;
  CREATED_DATE?: string;
  MODIFIED_BY?: string;
  MODIFIED_DATE?: string;
}

export interface ConsignmentOption extends ConsignmentGridData {
  PRODUCTS?: ConsignmentDtl[];
  STOPS?: ConsignmentStop[];
}

export interface ConsignmentFreight {
  TRIP_AMOUNT?: any;
  CURRENCY_ID?: number | null;
  CURRENCY_NAME?: string | null;
}

interface ConsignmentState {
  items: ConsignmentGridData[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ConsignmentState = {
  items: [],
  loading: false,
  saving: false,
  error: null,
};

const readError = async (response: Response, fallback: string) => {
  const data = await response.json().catch(() => ({}));
  return data.message || fallback;
};

const buildQuery = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  const query = search.toString();
  return query ? `?${query}` : "";
};

export const fetchConsignments = createAsyncThunk(
  "consignment/fetchAll",
  async (
    filters: { status?: string; search?: string; from?: string; to?: string } | string = "ALL",
    { rejectWithValue }
  ) => {
    try {
      const params = typeof filters === "string" ? { status: filters } : filters;
      const response = await fetch(
        `${API_URL}/consignment-work${buildQuery({
          status: params.status || "ALL",
          search: params.search,
          from: params.from,
          to: params.to,
        })}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch consignments"));
      }
      const json = await response.json();
      return (json.data || []).map((row: any) => ({
        ...row,
        id: row.CONSIGNMENT_ID ?? row.CONSIGNMENT_NO ?? row.id,
        consignmentNo: row.CONSIGNMENT_NO,
        refNo: row.CONSIGNMENT_NO,
      })) as ConsignmentGridData[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch consignments");
    }
  }
);

export const fetchConsignmentOptions = createAsyncThunk(
  "consignment/fetchOptions",
  async (tripNo: string | undefined, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/options${buildQuery({ tripNo })}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch consignment options"));
      }
      const json = await response.json();
      return (json.data || []) as ConsignmentOption[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch consignment options");
    }
  }
);

export const fetchConsignmentHdr = createAsyncThunk(
  "consignment/fetchHdr",
  async (consignmentNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/hdr?consignmentNo=${encodeURIComponent(consignmentNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch consignment"));
      }
      const json = await response.json();
      return json.data || null;
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch consignment");
    }
  }
);

export const fetchConsignmentDtls = createAsyncThunk(
  "consignment/fetchDtls",
  async (consignmentNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/dtls?consignmentNo=${encodeURIComponent(consignmentNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch product lines"));
      }
      const json = await response.json();
      return (json.data || []) as ConsignmentDtl[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch product lines");
    }
  }
);

export const fetchConsignmentStops = createAsyncThunk(
  "consignment/fetchStops",
  async (consignmentNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/stops?consignmentNo=${encodeURIComponent(consignmentNo)}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch stops"));
      }
      const json = await response.json();
      return (json.data || []) as ConsignmentStop[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch stops");
    }
  }
);

export const fetchConsignmentFreight = createAsyncThunk(
  "consignment/fetchFreight",
  async (
    params: { bpId: number | string; tripTemplateId: number | string; truckId: number | string },
    { rejectWithValue }
  ) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/freight${buildQuery({
          bpId: String(params.bpId),
          tripTemplateId: String(params.tripTemplateId),
          truckId: String(params.truckId),
        })}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch freight"));
      }
      const json = await response.json();
      return (json.data || null) as ConsignmentFreight | null;
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch freight");
    }
  }
);

export const addConsignment = createAsyncThunk(
  "consignment/add",
  async (item: ConsignmentGridData, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/consignment-work`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save consignment"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save consignment");
    }
  }
);

export const updateConsignment = createAsyncThunk(
  "consignment/update",
  async (item: ConsignmentGridData, { rejectWithValue }) => {
    try {
      const consignmentNo = item.consignmentNo || item.CONSIGNMENT_NO || item.refNo || "";
      if (!consignmentNo) return rejectWithValue("Missing consignment number");
      const response = await fetch(
        `${API_URL}/consignment-work/${encodeURIComponent(String(consignmentNo))}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update consignment"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update consignment");
    }
  }
);

export const deleteConsignment = createAsyncThunk(
  "consignment/delete",
  async (consignmentNo: string, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/${encodeURIComponent(consignmentNo)}`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete consignment"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete consignment");
    }
  }
);

export const cancelConsignment = createAsyncThunk(
  "consignment/cancel",
  async (
    payload: { CONSIGNMENT_NO: string; REMARKS?: string | null },
    { rejectWithValue }
  ) => {
    try {
      const response = await fetch(
        `${API_URL}/consignment-work/${encodeURIComponent(payload.CONSIGNMENT_NO)}/cancel`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ REMARKS: payload.REMARKS || null }),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to cancel consignment"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to cancel consignment");
    }
  }
);

export const saveConsignmentDeliveryProof = createAsyncThunk(
  "consignment/deliveryProof",
  async (item: ConsignmentGridData, { rejectWithValue }) => {
    try {
      const consignmentNo = item.consignmentNo || item.CONSIGNMENT_NO || "";
      if (!consignmentNo) return rejectWithValue("Missing consignment number");
      const response = await fetch(
        `${API_URL}/consignment-work/${encodeURIComponent(String(consignmentNo))}/delivery`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save delivery confirmation"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save delivery confirmation");
    }
  }
);

export const addConsignmentDtl = createAsyncThunk(
  "consignment/addDtl",
  async (item: ConsignmentDtl, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/consignment-work/dtl`, {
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

export const updateConsignmentDtl = createAsyncThunk(
  "consignment/updateDtl",
  async (item: ConsignmentDtl, { rejectWithValue }) => {
    try {
      const id = item.CONSIGNMENT_DTL_ID || item.id;
      if (!id) return rejectWithValue("Missing product line id");
      const response = await fetch(`${API_URL}/consignment-work/dtl/${id}`, {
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

export const deleteConsignmentDtl = createAsyncThunk(
  "consignment/deleteDtl",
  async (id: number | string, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/consignment-work/dtl/${id}`, {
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

export const addConsignmentStop = createAsyncThunk(
  "consignment/addStop",
  async (item: ConsignmentStop, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/consignment-work/stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save stop"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save stop");
    }
  }
);

export const updateConsignmentStop = createAsyncThunk(
  "consignment/updateStop",
  async (item: ConsignmentStop, { rejectWithValue }) => {
    try {
      const id = item.STOP_ID || item.id;
      if (!id) return rejectWithValue("Missing stop id");
      const response = await fetch(`${API_URL}/consignment-work/stop/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update stop"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update stop");
    }
  }
);

export const deleteConsignmentStop = createAsyncThunk(
  "consignment/deleteStop",
  async (id: number | string, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/consignment-work/stop/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete stop"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete stop");
    }
  }
);

const consignmentSlice = createSlice({
  name: "consignment",
  initialState,
  reducers: {
    clearConsignmentError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConsignments.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchConsignments.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchConsignments.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to fetch consignments";
      })
      .addCase(addConsignment.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(addConsignment.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(addConsignment.rejected, (state, action) => {
        state.saving = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to save consignment";
      })
      .addCase(updateConsignment.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(updateConsignment.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(updateConsignment.rejected, (state, action) => {
        state.saving = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to update consignment";
      })
      .addCase(deleteConsignment.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to delete consignment";
      })
      .addCase(cancelConsignment.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to cancel consignment";
      })
      .addCase(saveConsignmentDeliveryProof.rejected, (state, action) => {
        state.error =
          (action.payload as string) ||
          action.error.message ||
          "Failed to save delivery confirmation";
      })
      .addCase(addConsignmentDtl.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to save product line";
      })
      .addCase(updateConsignmentDtl.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to update product line";
      })
      .addCase(deleteConsignmentDtl.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to delete product line";
      })
      .addCase(addConsignmentStop.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to save stop";
      })
      .addCase(updateConsignmentStop.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to update stop";
      })
      .addCase(deleteConsignmentStop.rejected, (state, action) => {
        state.error = (action.payload as string) || action.error.message || "Failed to delete stop";
      });
  },
});

export const { clearConsignmentError } = consignmentSlice.actions;
export default consignmentSlice.reducer;
