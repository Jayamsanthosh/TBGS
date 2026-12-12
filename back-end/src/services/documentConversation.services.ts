import sql from "mssql";
import { getPool } from "../config/db";

/* Generic conversation thread for the document entry screens.
 *
 * The rows live in the shared approval table:
 *   [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
 * The owning screen is LINK_PAGES_ID and the document reference is PAGE_REF_NO,
 * so a page only ever reads its own thread.
 *
 * The caller sends a module key (never a raw link id). The link id is resolved
 * here from VMaster.TBL_LINKS_AND_PAGES.LINK_LOCATION, which keeps the page
 * identification on the server and makes a drifted client value impossible.
 *
 * Column widths taken from INFORMATION_SCHEMA, not guessed:
 *   PAGE_REF_NO 50, RESPONSE_STATUS 50, REMARKS 500, STATUS_ENTRY 20,
 *   audit columns 50, DISCUSSION_DETAILS MAX. */
const MAX_LEN = {
  PAGE_REF_NO: 50,
  RESPONSE_STATUS: 50,
  STATUS_ENTRY: 20,
  REMARKS: 500,
  USER: 50,
  ROLE: 50,
  MAC_ADDRESS: 50,
} as const;

/* The column is VARCHAR(MAX), so this is a sanity cap rather than a schema one. */
const MAX_DISCUSSION = 10000;

export type DocumentConversationModule =
  | "purchase-request"
  | "purchase-order"
  | "purchase-grn"
  | "opening-stock"
  | "truck-trip-log";

interface DocumentModuleConfig {
  /** VMaster.TBL_LINKS_AND_PAGES.LINK_LOCATION for the owning screen. */
  linkLocation: string;
  /** Used only when the link row is missing or inactive. */
  fallbackLinkId: number;
  /** Display name used in validation messages. */
  entityLabel: string;
  parentSchema: string;
  parentTable: string;
  parentRefColumn: string;
}

const MODULES: Record<DocumentConversationModule, DocumentModuleConfig> = {
  "purchase-request": {
    linkLocation: "/purchase-request",
    fallbackLinkId: 262,
    entityLabel: "Purchase Request",
    parentSchema: "VPurchase",
    parentTable: "TBL_PURCHASE_REQUEST_HDR",
    parentRefColumn: "PURCHASE_REQUEST_NO",
  },
  "purchase-order": {
    linkLocation: "/purchase-order",
    fallbackLinkId: 268,
    entityLabel: "Purchase Order",
    parentSchema: "VPurchase",
    parentTable: "TBL_PURCHASE_ORDER_HDR",
    parentRefColumn: "PURCHASE_ORDER_NO",
  },
  "purchase-grn": {
    linkLocation: "/purchase-grn",
    fallbackLinkId: 282,
    entityLabel: "Purchase GRN",
    parentSchema: "VInventory",
    parentTable: "TBL_PURCHASE_GRN_HDR",
    parentRefColumn: "PURCHASE_GRN_REF_NO",
  },
  "opening-stock": {
    linkLocation: "/opening-stock",
    fallbackLinkId: 272,
    entityLabel: "Opening Stock",
    parentSchema: "VInventory",
    parentTable: "TBL_OPENING_STOCK_HDR",
    parentRefColumn: "OPENING_STOCK_REF_NO",
  },
  "truck-trip-log": {
    linkLocation: "/truck-trip-log",
    fallbackLinkId: 293,
    entityLabel: "Truck Trip",
    parentSchema: "VMaster",
    parentTable: "TBL_TRUCK_TRIP_HDR",
    parentRefColumn: "TRIP_NO",
  },
};

export interface ConversationIdentity {
  USER?: string;
  ROLE?: string;
  MAC_ADDRESS?: string;
}

export interface DocumentConversationData {
  PAGE_REF_NO?: string | null;
  RESPONSE_EMP_ID?: number | string | null;
  DISCUSSION_DETAILS?: string | null;
  RESPONSE_STATUS?: string | null;
  STATUS_ENTRY?: string | null;
  REMARKS?: string | null;
  USER?: string | null;
  MAC_ADDRESS?: string | null;
}

const text = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
};

const badRequest = (message: string) => {
  const err: any = new Error(message);
  err.httpStatus = 400;
  return err;
};

const notFound = (message: string) => {
  const err: any = new Error(message);
  err.httpStatus = 404;
  return err;
};

const forbidden = (message: string) => {
  const err: any = new Error(message);
  err.httpStatus = 403;
  return err;
};

const fit = (value: unknown, column: keyof typeof MAX_LEN): string | null => {
  const s = text(value);
  if (s === null) return null;
  if (s.length > MAX_LEN[column]) {
    throw badRequest(`${column} must be ${MAX_LEN[column]} characters or less`);
  }
  return s;
};

const toInt = (value: unknown, label: string): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw badRequest(`${label} must be a positive whole number`);
  }
  return n;
};

const positiveId = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw badRequest("A valid conversation id is required");
  }
  return n;
};

const discussion = (value: unknown): string | null => {
  const s = text(value);
  if (s === null) return null;
  if (s.length > MAX_DISCUSSION) {
    throw badRequest(`Discussion details must be ${MAX_DISCUSSION} characters or less`);
  }
  return s;
};

const pool = () => {
  const p = getPool();
  if (!p) throw new Error("Database not connected");
  return p;
};

/** Validates a module key from the URL against the whitelist. */
export const assertDocumentConversationModule = (
  value: unknown
): DocumentConversationModule => {
  const key = String(value ?? "").trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(MODULES, key)) {
    throw badRequest("Unknown document conversation module");
  }
  return key as DocumentConversationModule;
};

const configOf = (module: DocumentConversationModule) => MODULES[module];

/* Resolving the link id is a tiny lookup but happens on every request, so the
   result is cached per module. The cache only holds ids that were read from the
   links table (or its documented fallback). */
const linkIdCache = new Map<DocumentConversationModule, number>();

export const resolveLinkPagesId = async (
  module: DocumentConversationModule
): Promise<number> => {
  const cached = linkIdCache.get(module);
  if (cached) return cached;

  const config = configOf(module);
  const result = await pool()
    .request()
    .input("LINK_LOCATION", sql.VarChar(200), config.linkLocation)
    .query(
      `SELECT TOP 1 LINK_ID
       FROM [VMaster].[TBL_LINKS_AND_PAGES]
       WHERE LOWER(LTRIM(RTRIM(LINK_LOCATION))) = LOWER(LTRIM(RTRIM(@LINK_LOCATION)))
         AND UPPER(LTRIM(RTRIM(STATUS_MASTER))) IN ('AC', 'ACTIVE')
       ORDER BY LINK_ID`
    );

  const found = Number(result.recordset?.[0]?.LINK_ID);
  const resolved = Number.isInteger(found) && found > 0 ? found : config.fallbackLinkId;
  linkIdCache.set(module, resolved);
  return resolved;
};

/* The table has a foreign key to NEW_EMPLOYEE_DATABASE, so an employee id that
   does not exist would surface as a constraint violation. Checked here so the
   caller gets a readable message instead. */
const assertEmployeeExists = async (empId: number | null) => {
  if (empId === null) return;
  const result = await pool()
    .request()
    .input("EMP_ID", sql.Int, empId)
    .query(
      "SELECT 1 AS FOUND FROM [VPayEntries].[NEW_EMPLOYEE_DATABASE] WHERE EMP_ID = @EMP_ID"
    );
  if (!result.recordset?.length) {
    throw badRequest("Response Employee does not exist");
  }
};

/* A reply only makes sense against a saved document. The table/column names are
   fixed constants from the module registry, never caller input. */
const assertDocumentExists = async (
  module: DocumentConversationModule,
  refNo: string
) => {
  const config = configOf(module);
  const result = await pool()
    .request()
    .input("PAGE_REF_NO", sql.VarChar(MAX_LEN.PAGE_REF_NO), refNo)
    .query(
      `SELECT 1 AS FOUND
       FROM [${config.parentSchema}].[${config.parentTable}]
       WHERE ${config.parentRefColumn} = @PAGE_REF_NO`
    );
  if (!result.recordset?.length) {
    throw badRequest(`${config.entityLabel} Reference No does not exist`);
  }
};

/* The employee name is three columns; CONCAT treats a NULL part as empty, so no
   ISNULL is needed. EMP_ID is the join target, so the join cannot multiply rows. */
const SELECT_COLUMNS = `
SELECT
    C.CONVERSATION_ID AS ID,
    C.CONVERSATION_ID,
    C.LINK_PAGES_ID,
    C.PAGE_REF_NO,
    C.RESPONSE_EMP_ID,
    LTRIM(RTRIM(CONCAT(E.FIRST_NAME, ' ', E.MIDDLE_NAME, ' ', E.LAST_NAME))) AS RESPONSE_EMP_NAME,
    C.DISCUSSION_DETAILS,
    C.RESPONSE_STATUS,
    CONVERT(VARCHAR(30), C.RESPONSE_DATE, 120) AS RESPONSE_DATE,
    C.REMARKS,
    C.STATUS_ENTRY,
    CONVERT(VARCHAR(30), C.CREATED_DATE, 120) AS CREATED_DATE,
    CONVERT(VARCHAR(30), C.MODIFIED_DATE, 120) AS MODIFIED_DATE,
    C.CREATED_BY,
    C.CREATED_MAC_ADDRESS,
    C.MODIFIED_BY,
    C.MODIFIED_MAC_ADDRESS
FROM [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL] C
LEFT JOIN [VPayEntries].[NEW_EMPLOYEE_DATABASE] E ON E.EMP_ID = C.RESPONSE_EMP_ID`;

export const getDocumentConversationsService = async (
  module: DocumentConversationModule,
  refNo: string,
  statusEntry?: string
) => {
  const config = configOf(module);
  const pageRefNo = fit(refNo, "PAGE_REF_NO");
  if (pageRefNo === null) throw badRequest(`${config.entityLabel} Ref No is required`);
  const status = fit(statusEntry, "STATUS_ENTRY");
  const linkPagesId = await resolveLinkPagesId(module);

  const result = await pool()
    .request()
    .input("PAGE_REF_NO", sql.VarChar(MAX_LEN.PAGE_REF_NO), pageRefNo)
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .input("STATUS_ENTRY", sql.VarChar(MAX_LEN.STATUS_ENTRY), status)
    .query(
      `${SELECT_COLUMNS}
       WHERE C.PAGE_REF_NO = @PAGE_REF_NO
         AND C.LINK_PAGES_ID = @LINK_PAGES_ID
         AND (@STATUS_ENTRY IS NULL
              OR LTRIM(RTRIM(@STATUS_ENTRY)) = ''
              OR C.STATUS_ENTRY = @STATUS_ENTRY)
       ORDER BY C.CONVERSATION_ID ASC`
    );

  return result.recordset || [];
};

export const getDocumentConversationService = async (
  module: DocumentConversationModule,
  id: number | string
) => {
  const config = configOf(module);
  const conversationId = positiveId(id);
  const linkPagesId = await resolveLinkPagesId(module);

  const result = await pool()
    .request()
    .input("CONVERSATION_ID", sql.Int, conversationId)
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .query(
      `${SELECT_COLUMNS}
       WHERE C.CONVERSATION_ID = @CONVERSATION_ID
         AND C.LINK_PAGES_ID = @LINK_PAGES_ID`
    );

  const row = result.recordset?.[0];
  if (!row) throw notFound(`${config.entityLabel} Conversation not found`);
  return row;
};

/* There is no response-status master, so the picker is fed whatever this page
   has already collected. */
export const getDocumentConversationStatusesService = async (
  module: DocumentConversationModule
) => {
  const linkPagesId = await resolveLinkPagesId(module);

  const result = await pool()
    .request()
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .query(
      `SELECT DISTINCT LTRIM(RTRIM(RESPONSE_STATUS)) AS RESPONSE_STATUS
       FROM [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
       WHERE LINK_PAGES_ID = @LINK_PAGES_ID
         AND RESPONSE_STATUS IS NOT NULL
         AND LTRIM(RTRIM(RESPONSE_STATUS)) <> ''
       ORDER BY RESPONSE_STATUS`
    );

  return (result.recordset || [])
    .map((row: any) => row.RESPONSE_STATUS)
    .filter((v: unknown): v is string => typeof v === "string" && v !== "");
};

export const saveDocumentConversationService = async (
  module: DocumentConversationModule,
  data: DocumentConversationData
) => {
  const config = configOf(module);
  const pageRefNo = fit(data.PAGE_REF_NO, "PAGE_REF_NO");
  if (pageRefNo === null) throw badRequest(`${config.entityLabel} Ref No is required`);
  const responseEmpId = toInt(data.RESPONSE_EMP_ID, "Response Employee");
  const linkPagesId = await resolveLinkPagesId(module);

  await assertEmployeeExists(responseEmpId);
  await assertDocumentExists(module, pageRefNo);

  const result = await pool()
    .request()
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .input("PAGE_REF_NO", sql.VarChar(MAX_LEN.PAGE_REF_NO), pageRefNo)
    .input("RESPONSE_EMP_ID", sql.Int, responseEmpId)
    .input(
      "DISCUSSION_DETAILS",
      sql.VarChar(MAX_DISCUSSION),
      discussion(data.DISCUSSION_DETAILS)
    )
    .input(
      "RESPONSE_STATUS",
      sql.VarChar(MAX_LEN.RESPONSE_STATUS),
      fit(data.RESPONSE_STATUS, "RESPONSE_STATUS")
    )
    .input("REMARKS", sql.VarChar(MAX_LEN.REMARKS), fit(data.REMARKS, "REMARKS"))
    .input(
      "STATUS_ENTRY",
      sql.VarChar(MAX_LEN.STATUS_ENTRY),
      fit(data.STATUS_ENTRY, "STATUS_ENTRY") || "CF"
    )
    .input("USER", sql.VarChar(MAX_LEN.USER), fit(data.USER, "USER"))
    .input(
      "MAC_ADDRESS",
      sql.VarChar(MAX_LEN.MAC_ADDRESS),
      fit(data.MAC_ADDRESS, "MAC_ADDRESS")
    )
    .query(
      `INSERT INTO [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
       (
           LINK_PAGES_ID
          ,PAGE_REF_NO
          ,RESPONSE_EMP_ID
          ,DISCUSSION_DETAILS
          ,RESPONSE_STATUS
          ,RESPONSE_DATE
          ,REMARKS
          ,STATUS_ENTRY
          ,CREATED_BY
          ,CREATED_DATE
          ,CREATED_MAC_ADDRESS
          ,MODIFIED_BY
          ,MODIFIED_DATE
          ,MODIFIED_MAC_ADDRESS
       )
       OUTPUT INSERTED.CONVERSATION_ID
       VALUES
       (
           @LINK_PAGES_ID
          ,@PAGE_REF_NO
          ,@RESPONSE_EMP_ID
          ,@DISCUSSION_DETAILS
          ,@RESPONSE_STATUS
          ,GETDATE()
          ,@REMARKS
          ,@STATUS_ENTRY
          ,@USER
          ,GETDATE()
          ,@MAC_ADDRESS
          ,@USER
          ,GETDATE()
          ,@MAC_ADDRESS
       )`
    );

  const id = Number(result.recordset?.[0]?.CONVERSATION_ID ?? 0);
  return { CONVERSATION_ID: id, message: "Conversation saved successfully" };
};

export const updateDocumentConversationService = async (
  module: DocumentConversationModule,
  id: number | string,
  data: DocumentConversationData
) => {
  const config = configOf(module);
  const conversationId = positiveId(id);
  const pageRefNo = fit(data.PAGE_REF_NO, "PAGE_REF_NO");
  if (pageRefNo === null) throw badRequest(`${config.entityLabel} Ref No is required`);
  const linkPagesId = await resolveLinkPagesId(module);

  const existing = await pool()
    .request()
    .input("CONVERSATION_ID", sql.Int, conversationId)
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .query(
      `SELECT PAGE_REF_NO
       FROM [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
       WHERE CONVERSATION_ID = @CONVERSATION_ID AND LINK_PAGES_ID = @LINK_PAGES_ID`
    );
  const row = existing.recordset?.[0];
  if (!row) throw notFound(`${config.entityLabel} Conversation not found`);

  /* A reply belongs to the document it was raised under. */
  if (String(row.PAGE_REF_NO ?? "").trim() !== pageRefNo) {
    throw badRequest(
      `Conversation cannot be moved to a different ${config.entityLabel.toLowerCase()}`
    );
  }

  /* A field that is not sent keeps its stored value; a field that is sent as an
     empty string is cleared. The two cases are told apart by the presence of
     the key, not by its value. */
  const has = (key: string) => Object.prototype.hasOwnProperty.call(data, key);

  if (has("RESPONSE_EMP_ID")) {
    await assertEmployeeExists(toInt(data.RESPONSE_EMP_ID, "Response Employee"));
  }

  const result = await pool()
    .request()
    .input("CONVERSATION_ID", sql.Int, conversationId)
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .input("PAGE_REF_NO", sql.VarChar(MAX_LEN.PAGE_REF_NO), pageRefNo)
    .input("HAS_EMP", sql.Bit, has("RESPONSE_EMP_ID") ? 1 : 0)
    .input(
      "RESPONSE_EMP_ID",
      sql.Int,
      toInt(data.RESPONSE_EMP_ID, "Response Employee")
    )
    .input("HAS_DISCUSSION", sql.Bit, has("DISCUSSION_DETAILS") ? 1 : 0)
    .input(
      "DISCUSSION_DETAILS",
      sql.VarChar(MAX_DISCUSSION),
      discussion(data.DISCUSSION_DETAILS)
    )
    .input("HAS_STATUS", sql.Bit, has("RESPONSE_STATUS") ? 1 : 0)
    .input(
      "RESPONSE_STATUS",
      sql.VarChar(MAX_LEN.RESPONSE_STATUS),
      fit(data.RESPONSE_STATUS, "RESPONSE_STATUS")
    )
    .input("HAS_ENTRY", sql.Bit, has("STATUS_ENTRY") ? 1 : 0)
    .input(
      "STATUS_ENTRY",
      sql.VarChar(MAX_LEN.STATUS_ENTRY),
      fit(data.STATUS_ENTRY, "STATUS_ENTRY")
    )
    .input("HAS_REMARKS", sql.Bit, has("REMARKS") ? 1 : 0)
    .input("REMARKS", sql.VarChar(MAX_LEN.REMARKS), fit(data.REMARKS, "REMARKS"))
    .input("USER", sql.VarChar(MAX_LEN.USER), fit(data.USER, "USER"))
    .input(
      "MAC_ADDRESS",
      sql.VarChar(MAX_LEN.MAC_ADDRESS),
      fit(data.MAC_ADDRESS, "MAC_ADDRESS")
    )
    .query(
      `UPDATE [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
       SET
            RESPONSE_EMP_ID      = CASE WHEN @HAS_EMP = 1 THEN @RESPONSE_EMP_ID ELSE RESPONSE_EMP_ID END
           ,DISCUSSION_DETAILS   = CASE WHEN @HAS_DISCUSSION = 1 THEN @DISCUSSION_DETAILS ELSE DISCUSSION_DETAILS END
           ,RESPONSE_STATUS      = CASE WHEN @HAS_STATUS = 1 THEN @RESPONSE_STATUS ELSE RESPONSE_STATUS END
           ,STATUS_ENTRY         = CASE WHEN @HAS_ENTRY = 1 AND @STATUS_ENTRY IS NOT NULL THEN @STATUS_ENTRY ELSE STATUS_ENTRY END
           ,REMARKS              = CASE WHEN @HAS_REMARKS = 1 THEN @REMARKS ELSE REMARKS END
           ,MODIFIED_BY          = @USER
           ,MODIFIED_DATE        = GETDATE()
           ,MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
       WHERE CONVERSATION_ID = @CONVERSATION_ID AND LINK_PAGES_ID = @LINK_PAGES_ID`
    );

  return {
    CONVERSATION_ID: conversationId,
    message: result.rowsAffected?.[0]
      ? "Conversation updated successfully"
      : "No conversation was updated",
  };
};

export const deleteDocumentConversationService = async (
  module: DocumentConversationModule,
  id: number | string,
  identity: ConversationIdentity
) => {
  const config = configOf(module);
  const conversationId = positiveId(id);

  /* The role comes from the session and is passed through as-is. It must never
     be defaulted to Admin, because a missing role would then delete anything. */
  const role = fit(identity.ROLE, "ROLE");
  if (role !== "Admin") {
    throw forbidden("No Rights To Delete");
  }

  const linkPagesId = await resolveLinkPagesId(module);

  const result = await pool()
    .request()
    .input("CONVERSATION_ID", sql.Int, conversationId)
    .input("LINK_PAGES_ID", sql.Int, linkPagesId)
    .query(
      `DELETE FROM [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
       WHERE CONVERSATION_ID = @CONVERSATION_ID AND LINK_PAGES_ID = @LINK_PAGES_ID`
    );

  if (!result.rowsAffected?.[0]) {
    throw notFound(`${config.entityLabel} Conversation not found`);
  }
  return { CONVERSATION_ID: conversationId, message: "Conversation deleted successfully" };
};

/* Used when a document is deleted: its thread goes with it, so no reply is left
   pointing at a document that no longer exists. Best-effort, because the header
   is already gone by the time this runs. */
export const deleteDocumentConversationsByRefService = async (
  module: DocumentConversationModule,
  refNo: string
) => {
  const pageRefNo = fit(refNo, "PAGE_REF_NO");
  if (pageRefNo === null) return 0;

  try {
    const linkPagesId = await resolveLinkPagesId(module);
    const result = await pool()
      .request()
      .input("PAGE_REF_NO", sql.VarChar(MAX_LEN.PAGE_REF_NO), pageRefNo)
      .input("LINK_PAGES_ID", sql.Int, linkPagesId)
      .query(
        `DELETE FROM [VMASTER].[TBL_TRANSACTION_APPROVAL_CONVERSATION_DTL]
         WHERE PAGE_REF_NO = @PAGE_REF_NO AND LINK_PAGES_ID = @LINK_PAGES_ID`
      );
    return result.rowsAffected?.[0] ?? 0;
  } catch (error) {
    console.error("deleteDocumentConversationsByRefService error:", error);
    return 0;
  }
};

export const conversationFieldLimits = { ...MAX_LEN, DISCUSSION_DETAILS: MAX_DISCUSSION };
