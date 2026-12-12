import { createSlice, createAsyncThunk, type PayloadAction } from "@reduxjs/toolkit";
import { API_URL } from "./config";

/**
 * Shared conversation state for the document entry screens.
 *
 * Every thread is keyed by `module::refNo`, not held in one flat list. That
 * matters because a page can have the inline Conversation tab and the row
 * dialog open at the same time for different documents; keyed threads stop one
 * document's replies from appearing under another.
 */
export type DocumentConversationModule =
  | "purchase-request"
  | "purchase-order"
  | "purchase-grn"
  | "opening-stock"
  | "truck-trip-log";

export interface DocumentConversationData {
  id?: number;
  CONVERSATION_ID?: number;
  LINK_PAGES_ID?: number | null;
  PAGE_REF_NO?: string | null;
  RESPONSE_EMP_ID?: number | null;
  RESPONSE_EMP_NAME?: string | null;
  DISCUSSION_DETAILS?: string | null;
  RESPONSE_STATUS?: string | null;
  STATUS_ENTRY?: string | null;
  REMARKS?: string | null;
  RESPONSE_DATE?: string | null;
  CREATED_DATE?: string | null;
  CREATED_BY?: string | null;
  MODIFIED_BY?: string | null;
  MODIFIED_DATE?: string | null;
}

export interface DocumentConversationThread {
  items: DocumentConversationData[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

interface DocumentConversationState {
  threads: Record<string, DocumentConversationThread>;
  statusesByModule: Record<string, string[]>;
}

const initialState: DocumentConversationState = {
  threads: {},
  statusesByModule: {},
};

const EMPTY_THREAD: DocumentConversationThread = {
  items: [],
  loading: false,
  saving: false,
  error: null,
};

/** Stable key for one document's thread. */
export const documentConversationKey = (
  module: DocumentConversationModule,
  refNo: string
) => `${module}::${String(refNo ?? "").trim()}`;

export const selectDocumentConversation = (
  state: any,
  module: DocumentConversationModule,
  refNo: string
): DocumentConversationThread =>
  state?.documentConversation?.threads?.[documentConversationKey(module, refNo)] ??
  EMPTY_THREAD;

export const selectDocumentConversationStatuses = (
  state: any,
  module: DocumentConversationModule
): string[] => state?.documentConversation?.statusesByModule?.[module] ?? [];

const errorText = async (response: Response, fallback: string) => {
  const data = await response.json().catch(() => ({}));
  return data?.message || fallback;
};

interface FetchArgs {
  module: DocumentConversationModule;
  refNo: string;
  statusEntry?: string;
}

interface AddArgs {
  module: DocumentConversationModule;
  refNo: string;
  payload: DocumentConversationData;
}

interface UpdateArgs {
  module: DocumentConversationModule;
  refNo: string;
  id: number;
  payload: DocumentConversationData;
}

interface DeleteArgs {
  module: DocumentConversationModule;
  refNo: string;
  id: number;
}

export const fetchDocumentConversations = createAsyncThunk<
  DocumentConversationData[],
  FetchArgs,
  { rejectValue: string }
>(
  "documentConversation/fetchAll",
  async (params, { rejectWithValue }) => {
    try {
      const q = new URLSearchParams();
      if (params.statusEntry) q.set("statusEntry", params.statusEntry);
      const qs = q.toString();
      const response = await fetch(
        `${API_URL}/document-conversation/${params.module}/ref/${encodeURIComponent(
          params.refNo
        )}${qs ? `?${qs}` : ""}`
      );
      if (!response.ok) {
        return rejectWithValue(await errorText(response, "Failed to fetch the conversation"));
      }
      const json = await response.json();
      return (json.data || []) as DocumentConversationData[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch the conversation");
    }
  }
);

export const fetchDocumentConversationStatuses = createAsyncThunk<
  string[],
  { module: DocumentConversationModule },
  { rejectValue: string }
>(
  "documentConversation/fetchStatuses",
  async ({ module }, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/document-conversation/${module}/statuses`
      );
      if (!response.ok) {
        return rejectWithValue(await errorText(response, "Failed to fetch response statuses"));
      }
      const json = await response.json();
      return (json.data || []) as string[];
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to fetch response statuses");
    }
  }
);

export const addDocumentConversation = createAsyncThunk<
  any,
  AddArgs,
  { rejectValue: string }
>("documentConversation/add", async ({ module, payload }, { rejectWithValue }) => {
  try {
    const response = await fetch(`${API_URL}/document-conversation/${module}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return rejectWithValue(await errorText(response, "Failed to save the conversation"));
    }
    return await response.json();
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to save the conversation");
  }
});

export const updateDocumentConversation = createAsyncThunk<
  any,
  UpdateArgs,
  { rejectValue: string }
>(
  "documentConversation/update",
  async ({ module, id, payload }, { rejectWithValue }) => {
    try {
      const response = await fetch(
        `${API_URL}/document-conversation/${module}/row/${id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!response.ok) {
        return rejectWithValue(await errorText(response, "Failed to update the conversation"));
      }
      return await response.json();
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update the conversation");
    }
  }
);

/* No user or role is sent: the server reads the session. */
export const deleteDocumentConversation = createAsyncThunk<
  any,
  DeleteArgs,
  { rejectValue: string }
>("documentConversation/delete", async ({ module, id }, { rejectWithValue }) => {
  try {
    const response = await fetch(
      `${API_URL}/document-conversation/${module}/row/${id}`,
      { method: "DELETE" }
    );
    if (!response.ok) {
      return rejectWithValue(await errorText(response, "Failed to delete the conversation"));
    }
    return await response.json();
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to delete the conversation");
  }
});

const threadOf = (
  state: DocumentConversationState,
  module: DocumentConversationModule,
  refNo: string
): DocumentConversationThread => {
  const key = documentConversationKey(module, refNo);
  if (!state.threads[key]) {
    state.threads[key] = { items: [], loading: false, saving: false, error: null };
  }
  return state.threads[key];
};

const conversationSlice = createSlice({
  name: "documentConversation",
  initialState,
  reducers: {
    clearDocumentConversationError(
      state,
      action: PayloadAction<{ module: DocumentConversationModule; refNo: string }>
    ) {
      threadOf(state, action.payload.module, action.payload.refNo).error = null;
    },
    resetDocumentConversationThread(
      state,
      action: PayloadAction<{ module: DocumentConversationModule; refNo: string }>
    ) {
      delete state.threads[
        documentConversationKey(action.payload.module, action.payload.refNo)
      ];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDocumentConversations.pending, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.loading = true;
        thread.error = null;
        /* The thread being replaced belongs to another document, so it is
           cleared here rather than left on screen until the new rows land. */
        thread.items = [];
      })
      .addCase(fetchDocumentConversations.fulfilled, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.loading = false;
        thread.items = action.payload;
      })
      .addCase(fetchDocumentConversations.rejected, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.loading = false;
        thread.error =
          action.payload ||
          action.error.message ||
          "Failed to fetch the conversation";
      })
      .addCase(fetchDocumentConversationStatuses.fulfilled, (state, action) => {
        state.statusesByModule[action.meta.arg.module] = action.payload;
      })
      .addCase(addDocumentConversation.pending, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.saving = true;
        thread.error = null;
      })
      .addCase(addDocumentConversation.fulfilled, (state, action) => {
        threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        ).saving = false;
      })
      .addCase(addDocumentConversation.rejected, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.saving = false;
        thread.error =
          action.payload ||
          action.error.message ||
          "Failed to save the conversation";
      })
      .addCase(updateDocumentConversation.pending, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.saving = true;
        thread.error = null;
      })
      .addCase(updateDocumentConversation.fulfilled, (state, action) => {
        threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        ).saving = false;
      })
      .addCase(updateDocumentConversation.rejected, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.saving = false;
        thread.error =
          action.payload ||
          action.error.message ||
          "Failed to update the conversation";
      })
      .addCase(deleteDocumentConversation.pending, (state, action) => {
        threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        ).saving = true;
      })
      .addCase(deleteDocumentConversation.fulfilled, (state, action) => {
        threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        ).saving = false;
      })
      .addCase(deleteDocumentConversation.rejected, (state, action) => {
        const thread = threadOf(
          state,
          action.meta.arg.module,
          action.meta.arg.refNo
        );
        thread.saving = false;
        thread.error =
          action.payload ||
          action.error.message ||
          "Failed to delete the conversation";
      });
  },
});

export const {
  clearDocumentConversationError,
  resetDocumentConversationThread,
} = conversationSlice.actions;
export default conversationSlice.reducer;
