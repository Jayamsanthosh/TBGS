import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { API_URL } from "./config";

export interface FuelEntry {
  id?: number;
  FUEL_ENTRY_ID?: number;
  FUEL_DATETIME?: string;
  TRUCK_ID?: number;
  TRUCK_NO?: string;
  DRIVER_EMP_ID?: number | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  FUEL_TYPE_ID?: number | null;
  FUEL_TYPE_NAME?: string | null;
  FUEL_STATION_ID?: number | null;
  FUEL_STATION_NAME?: string | null;
  COUNTRY_ID?: number | null;
  COUNTRY_NAME?: string | null;
  REGION_ID?: number | null;
  REGION_NAME?: string | null;
  DISTRICT_ID?: number | null;
  DISTRICT_NAME?: string | null;
  FUEL_LTR?: number | string;
  ODOMETER?: number | string | null;
  STATUS?: number;
  LINK_ID?: number | null;
  CREATED_BY?: string;
  CREATED_DATE?: string;
  MODIFIED_BY?: string;
  MODIFIED_DATE?: string;
}

export interface FuelEntryPayload {
  FUEL_ENTRY_ID?: number;
  id?: number;
  FUEL_DATETIME?: string | null;
  TRUCK_ID?: number | string | null;
  DRIVER_EMP_ID?: number | string | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  FUEL_TYPE_ID?: number | string | null;
  FUEL_STATION_ID?: number | string | null;
  COUNTRY_ID?: number | string | null;
  REGION_ID?: number | string | null;
  DISTRICT_ID?: number | string | null;
  FUEL_LTR?: number | string | null;
  ODOMETER?: number | string | null;
  LINK_ID?: number | null;
  STATUS?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

interface FuelEntryState {
  items: FuelEntry[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: FuelEntryState = {
  items: [],
  loading: false,
  saving: false,
  error: null,
};

const readError = async (response: Response, fallback: string) => {
  const data = await response.json().catch(() => ({}));
  return data.message || fallback;
};

export const fetchFuelEntries = createAsyncThunk(
  "fuelEntry/fetchAll",
  async (status: string = "ALL", { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/fuel?status=${encodeURIComponent(status || "ALL")}`
      );
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to fetch fuel entries"));
      }
      const json = await response.json();
      return (json.data || []).map((row: any) => ({
        ...row,
        id: row.FUEL_ENTRY_ID ?? row.id,
      })) as FuelEntry[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch fuel entries");
    }
  }
);

export const addFuelEntry = createAsyncThunk(
  "fuelEntry/add",
  async (payload: FuelEntryPayload, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/fuel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to save fuel entry"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to save fuel entry");
    }
  }
);

export const updateFuelEntry = createAsyncThunk(
  "fuelEntry/update",
  async (payload: FuelEntryPayload, { rejectWithValue }) => {
    try {
      const id = payload.FUEL_ENTRY_ID ?? payload.id;
      if (!id) return rejectWithValue("Missing fuel entry id");

      const response = await fetch(`${API_URL}/fuel/${encodeURIComponent(String(id))}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to update fuel entry"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update fuel entry");
    }
  }
);

export const deleteFuelEntry = createAsyncThunk(
  "fuelEntry/delete",
  async (id: number | string, { rejectWithValue }) => {
    try {
      const response = await fetch(`${API_URL}/fuel/${encodeURIComponent(String(id))}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        return rejectWithValue(await readError(response, "Failed to delete fuel entry"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to delete fuel entry");
    }
  }
);

const fuelEntrySlice = createSlice({
  name: "fuelEntry",
  initialState,
  reducers: {
    clearFuelEntryError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFuelEntries.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchFuelEntries.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchFuelEntries.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to fetch fuel entries";
      })
      .addCase(addFuelEntry.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(addFuelEntry.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(addFuelEntry.rejected, (state, action) => {
        state.saving = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to save fuel entry";
      })
      .addCase(updateFuelEntry.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(updateFuelEntry.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(updateFuelEntry.rejected, (state, action) => {
        state.saving = false;
        state.error =
          (action.payload as string) || action.error.message || "Failed to update fuel entry";
      })
      .addCase(deleteFuelEntry.rejected, (state, action) => {
        state.error =
          (action.payload as string) || action.error.message || "Failed to delete fuel entry";
      });
  },
});

export const { clearFuelEntryError } = fuelEntrySlice.actions;
export default fuelEntrySlice.reducer;
