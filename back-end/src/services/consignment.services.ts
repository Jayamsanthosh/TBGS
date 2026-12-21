import sql from "mssql";
import { getPool } from "../config/db";
import { parseSprocResult, pickResultRow } from "../utils/sprocResult";
import { toSqlDateTime, nowSqlDateTime } from "../utils/sqlDateTime";

export interface ConsignmentHdrData {
  CONSIGNMENT_ID?: number;
  CONSIGNMENT_NO?: string;
  CONSIGNMENT_DATE?: Date | string | null;
  STATUS_ENTRY?: string | null;
  CUSTOMER_BP_ID?: number | string | null;
  CONSIGNEE_NAME?: string | null;
  CONSIGNEE_PHONE?: string | null;
  CONSIGNEE_ADDRESS?: string | null;
  TRANSPORT_SERVICE_TYPE_ID?: number | string | null;
  PRIORITY?: string | null;
  TRIP_TEMPLATE_ID?: number | string | null;
  FROM_LOCATION_ID?: number | string | null;
  TO_LOCATION_ID?: number | string | null;
  DESTINATION?: string | null;
  DISTANCE_KM?: number | string | null;
  PURPOSE?: string | null;
  TRUCK_ID?: number | string | null;
  TRAILER_ID?: number | string | null;
  DRIVER_EMP_ID?: number | string | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  ASSIGNED_EMP_ID?: number | string | null;
  ASSIGNED_NAME?: string | null;
  SCHEDULED_DEPARTURE?: Date | string | null;
  EXPECTED_DELIVERY?: Date | string | null;
  PACKAGE_COUNT?: number | string | null;
  GROSS_WEIGHT?: number | string | null;
  SEAL_NO?: string | null;
  FREIGHT_AMOUNT?: number | string | null;
  CURRENCY_ID?: number | string | null;
  REFERENCE_NO?: string | null;
  REFERENCE_TYPE?: string | null;
  RECEIVER_NAME?: string | null;
  RECEIVER_PHONE?: string | null;
  RECEIVED_BY?: string | null;
  DELIVERY_CONDITION?: string | null;
  DELIVERY_REMARKS?: string | null;
  REMARKS?: string | null;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

export interface ConsignmentDtlData {
  CONSIGNMENT_DTL_ID?: number;
  CONSIGNMENT_NO?: string;
  STOP_ID?: number | string | null;
  LINE_NO?: number | null;
  PRODUCT_ID?: number | string | null;
  UOM_ID?: number | string | null;
  QUANTITY?: number | string | null;
  PACKAGE_COUNT?: number | string | null;
  WEIGHT?: number | string | null;
  REMARKS?: string | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

export interface ConsignmentStopData {
  STOP_ID?: number;
  CONSIGNMENT_NO?: string;
  STOP_SEQ?: number | null;
  CUSTOMER_BP_ID?: number | string | null;
  LOCATION_ID?: number | string | null;
  STOP_ADDRESS?: string | null;
  CONTACT_NAME?: string | null;
  CONTACT_PHONE?: string | null;
  PLANNED_TIME?: Date | string | null;
  ACTUAL_TIME?: Date | string | null;
  STOP_STATUS?: string | null;
  FREIGHT_AMOUNT?: number | string | null;
  CURRENCY_ID?: number | string | null;
  RECEIVER_NAME?: string | null;
  RECEIVER_PHONE?: string | null;
  RECEIVED_BY?: string | null;
  DELIVERY_CONDITION?: string | null;
  DELIVERY_REMARKS?: string | null;
  DELIVERY_PLACE?: string | null;
  DELIVERY_FUEL_LEVEL?: number | string | null;
  DELIVERY_ODOMETER?: number | string | null;
  POD_DATE?: Date | string | null;
  POD_BY?: string | null;
  REMARKS?: string | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

const toDateTime = (value?: Date | string | null): Date | null =>
  toSqlDateTime(value);

const toDecimal = (value?: number | string | null): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const toInt = (value?: number | string | null): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
};

const serialize = (row: any) =>
  row
    ? {
        ...row,
        id: row.CONSIGNMENT_ID ?? row.CONSIGNMENT_NO,
        consignmentNo: row.CONSIGNMENT_NO,
        refNo: row.CONSIGNMENT_NO,
      }
    : null;

export const getAllConsignmentsService = async (filters: {
  status?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  empId?: number | null;
}) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("STATUS", sql.VarChar(10), filters.status || null)
      .input("SEARCH", sql.VarChar(100), filters.search || null)
      .input("FROM_DATE", sql.DateTime, toDateTime(filters.fromDate))
      .input("TO_DATE", sql.DateTime, toDateTime(filters.toDate))
      .input("EMP_ID", sql.Int, toInt(filters.empId))
      .execute("VMaster.SHOW_CONSIGNMENT");

    return (result.recordset || []).map(serialize);
  } catch (error) {
    console.error("SHOW_CONSIGNMENT SP error:", error);
    throw error;
  }
};

export const getConsignmentHdrService = async (
  consignmentNo: string,
  empId?: number | null
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), consignmentNo)
      .input("EMP_ID", sql.Int, toInt(empId))
      .execute("VMaster.GET_CONSIGNMENT_HDR");

    return serialize(result.recordset?.[0]);
  } catch (error) {
    console.error("GET_CONSIGNMENT_HDR SP error:", error);
    throw error;
  }
};

export const getConsignmentDtlsService = async (
  consignmentNo: string,
  empId?: number | null
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), consignmentNo)
      .input("EMP_ID", sql.Int, toInt(empId))
      .execute("VMaster.GET_CONSIGNMENT_DTL");

    return (result.recordset || []).map((row: any) => ({
      ...row,
      id: row.CONSIGNMENT_DTL_ID,
    }));
  } catch (error) {
    console.error("GET_CONSIGNMENT_DTL SP error:", error);
    throw error;
  }
};

export const getConsignmentStopsService = async (
  consignmentNo: string,
  empId?: number | null
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), consignmentNo)
      .input("EMP_ID", sql.Int, toInt(empId))
      .execute("VMaster.GET_CONSIGNMENT_STOPS");

    return (result.recordset || []).map((row: any) => ({
      ...row,
      id: row.STOP_ID,
    }));
  } catch (error) {
    console.error("GET_CONSIGNMENT_STOPS SP error:", error);
    throw error;
  }
};

/* Everything the consignment form needs in one round trip. Reading the
   master tables directly keeps the page usable for users who only have the
   Consignment Work permission (no master-page access). */
export const getConsignmentFormOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool.request().query(`
      SELECT BP_ID, BP_NAME, BP_SHORT_CODE
      FROM VMaster.TBL_BUSINESS_PARTNER_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) NOT IN ('IN', 'INACTIVE')
        AND UPPER(LTRIM(RTRIM(ISNULL(BP_TYPE, '')))) = 'CUSTOMER'
      ORDER BY BP_NAME;

      SELECT
          T.TRUCK_ID,
          T.TRUCK_NO,
          T.TRAILER_ID,
          TR.TRAILER_NO,
          COALESCE(M.DRIVER_EMP_ID, T.DRIVER_EMP_ID) AS DRIVER_EMP_ID,
          COALESCE(D.DRIVER_FULL_NAME, T.DRIVER_NAME) AS DRIVER_NAME,
          COALESCE(D.PHONE_NUMBER, T.DRIVER_PHONE_NO) AS DRIVER_PHONE
      FROM VMaster.TBL_TRUCK_MASTER_HDR T
      OUTER APPLY (
          SELECT TOP 1 MM.DRIVER_EMP_ID
          FROM VMaster.TBL_DRIVER_TRUCK_MASTER_MAPPING MM
          WHERE MM.TRUCK_ID = T.TRUCK_ID
            AND MM.STATUS_MASTER = 'AC'
            AND (MM.EFFECTIVE_FROM IS NULL OR MM.EFFECTIVE_FROM <= GETDATE())
          ORDER BY MM.EFFECTIVE_FROM DESC, MM.SNO DESC
      ) M
      LEFT JOIN VMaster.TBL_DRIVER_MASTER_HDR D
          ON D.DRIVER_EMP_ID = COALESCE(M.DRIVER_EMP_ID, T.DRIVER_EMP_ID)
      LEFT JOIN VMaster.TBL_TRAILER_MASTER_HDR TR ON TR.TRAILER_ID = T.TRAILER_ID
      WHERE UPPER(ISNULL(T.STATUS_MASTER, '')) <> 'IN'
      ORDER BY T.TRUCK_NO;

      SELECT LOCATION_ID, LOCATION_NAME
      FROM VMaster.TBL_LOCATION_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY LOCATION_NAME;

      SELECT TRIP_TEMPLATE_ID, TRIP_TEMPLATE_NAME
      FROM VMaster.TBL_TRIP_TEMPLATE_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY TRIP_TEMPLATE_NAME;

      SELECT PRODUCT_ID, PRODUCT_NAME, UOM_ID
      FROM VMaster.TBL_PRODUCT_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY PRODUCT_NAME;

      SELECT UOM_ID, UOM_NAME
      FROM VMaster.TBL_UOM_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY UOM_NAME;

      SELECT TRANSPORT_SERVICE_TYPE_ID, TRANSPORT_SERVICE_TYPE_NAME
      FROM VMaster.TBL_TRANSPORT_SERVICE_TYPE_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY TRANSPORT_SERVICE_TYPE_NAME;

      SELECT CURRENCY_ID, CURRENCY_NAME
      FROM VMaster.TBL_CURRENCY_MASTER
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY CURRENCY_NAME;

      SELECT TRAILER_ID, TRAILER_NO
      FROM VMaster.TBL_TRAILER_MASTER_HDR
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
      ORDER BY TRAILER_NO;

      /* Active staff who can be assigned a consignment. Everyone except the
         transport office only ever sees the jobs assigned to their own name,
         so this is the list the "Assign To" picker offers. */
      SELECT
          E.EMP_ID,
          E.FIRST_NAME,
          E.MIDDLE_NAME,
          E.LAST_NAME,
          E.EMP_PH_NO,
          DEP.DEPARTMENT_NAME
      FROM VPayEntries.NEW_EMPLOYEE_DATABASE E
      LEFT JOIN VMaster.TBL_DEPARTMENT_MASTER DEP ON DEP.DEPARTMENT_ID = E.DEPARTMENT_ID
      WHERE UPPER(ISNULL(E.STATUS_MASTER, '')) NOT IN ('IN', 'INACTIVE')
      ORDER BY E.FIRST_NAME, E.LAST_NAME, E.EMP_ID;
    `);

    const sets = (result.recordsets || []) as any[][];
    return {
      customers: sets[0] || [],
      trucks: sets[1] || [],
      locations: sets[2] || [],
      templates: sets[3] || [],
      products: sets[4] || [],
      uoms: sets[5] || [],
      serviceTypes: sets[6] || [],
      currencies: sets[7] || [],
      trailers: sets[8] || [],
      employees: sets[9] || [],
    };
  } catch (error) {
    console.error("Consignment form options query error:", error);
    throw error;
  }
};

export const getConsignmentOptionsService = async (tripNo?: string) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), tripNo || null)
      .execute("VMaster.GET_CONSIGNMENT_OPTIONS");

    return result.recordset || [];
  } catch (error) {
    console.error("GET_CONSIGNMENT_OPTIONS SP error:", error);
    throw error;
  }
};

export const getConsignmentFreightService = async (
  bpId: number | string,
  tripTemplateId: number | string,
  truckId: number | string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("BP_ID", sql.Int, toInt(bpId))
      .input("TRIP_TEMPLATE_ID", sql.Int, toInt(tripTemplateId))
      .input("TRUCK_ID", sql.Int, toInt(truckId))
      .execute("VMaster.GET_CONSIGNMENT_FREIGHT");

    return result.recordset?.[0] || null;
  } catch (error) {
    console.error("GET_CONSIGNMENT_FREIGHT SP error:", error);
    throw error;
  }
};

export const saveConsignmentService = async (data: ConsignmentHdrData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const request = pool.request();
    request.output("CONSIGNMENT_NO", sql.VarChar(50));
    request.input("CONSIGNMENT_DATE", sql.DateTime,
      toDateTime(data.CONSIGNMENT_DATE) ?? nowSqlDateTime());
    request.input("CUSTOMER_BP_ID", sql.Int, toInt(data.CUSTOMER_BP_ID));
    request.input("CONSIGNEE_NAME", sql.VarChar(250), data.CONSIGNEE_NAME || null);
    request.input("CONSIGNEE_PHONE", sql.VarChar(50), data.CONSIGNEE_PHONE || null);
    request.input("CONSIGNEE_ADDRESS", sql.VarChar(500), data.CONSIGNEE_ADDRESS || null);
    request.input("TRANSPORT_SERVICE_TYPE_ID", sql.Int, toInt(data.TRANSPORT_SERVICE_TYPE_ID));
    request.input("PRIORITY", sql.VarChar(20), data.PRIORITY || "Normal");
    request.input("TRIP_TEMPLATE_ID", sql.Int, toInt(data.TRIP_TEMPLATE_ID));
    request.input("FROM_LOCATION_ID", sql.Int, toInt(data.FROM_LOCATION_ID));
    request.input("TO_LOCATION_ID", sql.Int, toInt(data.TO_LOCATION_ID));
    request.input("DESTINATION", sql.VarChar(200), data.DESTINATION || null);
    request.input("DISTANCE_KM", sql.Decimal(10, 2), toDecimal(data.DISTANCE_KM));
    request.input("PURPOSE", sql.VarChar(500), data.PURPOSE || null);
    request.input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID));
    request.input("TRAILER_ID", sql.Int, toInt(data.TRAILER_ID));
    request.input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID));
    request.input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null);
    request.input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null);
    request.input("ASSIGNED_EMP_ID", sql.Int, toInt(data.ASSIGNED_EMP_ID));
    request.input("ASSIGNED_NAME", sql.VarChar(100), data.ASSIGNED_NAME || null);
    request.input("SCHEDULED_DEPARTURE", sql.DateTime, toDateTime(data.SCHEDULED_DEPARTURE));
    request.input("EXPECTED_DELIVERY", sql.DateTime, toDateTime(data.EXPECTED_DELIVERY));
    request.input("PACKAGE_COUNT", sql.Int, toInt(data.PACKAGE_COUNT));
    request.input("GROSS_WEIGHT", sql.Decimal(15, 3), toDecimal(data.GROSS_WEIGHT));
    request.input("SEAL_NO", sql.VarChar(50), data.SEAL_NO || null);
    request.input("FREIGHT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.FREIGHT_AMOUNT));
    request.input("CURRENCY_ID", sql.Int, toInt(data.CURRENCY_ID));
    request.input("REFERENCE_NO", sql.VarChar(100), data.REFERENCE_NO || null);
    request.input("REFERENCE_TYPE", sql.VarChar(50), data.REFERENCE_TYPE || null);
    request.input("REMARKS", sql.VarChar(500), data.REMARKS || null);
    request.input("LINK_ID", sql.Int, toInt(data.LINK_ID));
    request.input("USER", sql.VarChar(50), data.USER || "Admin");
    request.input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB");

    const result = await request.execute("VMaster.SAVE_CONSIGNMENT_HDR");
    const { message, data: savedNo } = parseSprocResult(
      pickResultRow(result),
      "Failed to save consignment"
    );

    return {
      message: message || "Consignment saved successfully",
      CONSIGNMENT_NO: savedNo || result.output?.CONSIGNMENT_NO,
    };
  } catch (error) {
    console.error("SAVE_CONSIGNMENT_HDR SP error:", error);
    throw error;
  }
};

export const updateConsignmentService = async (data: ConsignmentHdrData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), data.CONSIGNMENT_NO ?? null)
      .input("CONSIGNMENT_DATE", sql.DateTime, toDateTime(data.CONSIGNMENT_DATE))
      .input("CUSTOMER_BP_ID", sql.Int, toInt(data.CUSTOMER_BP_ID))
      .input("CONSIGNEE_NAME", sql.VarChar(250), data.CONSIGNEE_NAME || null)
      .input("CONSIGNEE_PHONE", sql.VarChar(50), data.CONSIGNEE_PHONE || null)
      .input("CONSIGNEE_ADDRESS", sql.VarChar(500), data.CONSIGNEE_ADDRESS || null)
      .input("TRANSPORT_SERVICE_TYPE_ID", sql.Int, toInt(data.TRANSPORT_SERVICE_TYPE_ID))
      .input("PRIORITY", sql.VarChar(20), data.PRIORITY || "Normal")
      .input("TRIP_TEMPLATE_ID", sql.Int, toInt(data.TRIP_TEMPLATE_ID))
      .input("FROM_LOCATION_ID", sql.Int, toInt(data.FROM_LOCATION_ID))
      .input("TO_LOCATION_ID", sql.Int, toInt(data.TO_LOCATION_ID))
      .input("DESTINATION", sql.VarChar(200), data.DESTINATION || null)
      .input("DISTANCE_KM", sql.Decimal(10, 2), toDecimal(data.DISTANCE_KM))
      .input("PURPOSE", sql.VarChar(500), data.PURPOSE || null)
      .input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID))
      .input("TRAILER_ID", sql.Int, toInt(data.TRAILER_ID))
      .input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID))
      .input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null)
      .input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null)
      .input("ASSIGNED_EMP_ID", sql.Int, toInt(data.ASSIGNED_EMP_ID))
      .input("ASSIGNED_NAME", sql.VarChar(100), data.ASSIGNED_NAME || null)
      .input("SCHEDULED_DEPARTURE", sql.DateTime, toDateTime(data.SCHEDULED_DEPARTURE))
      .input("EXPECTED_DELIVERY", sql.DateTime, toDateTime(data.EXPECTED_DELIVERY))
      .input("PACKAGE_COUNT", sql.Int, toInt(data.PACKAGE_COUNT))
      .input("GROSS_WEIGHT", sql.Decimal(15, 3), toDecimal(data.GROSS_WEIGHT))
      .input("SEAL_NO", sql.VarChar(50), data.SEAL_NO || null)
      .input("FREIGHT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.FREIGHT_AMOUNT))
      .input("CURRENCY_ID", sql.Int, toInt(data.CURRENCY_ID))
      .input("REFERENCE_NO", sql.VarChar(100), data.REFERENCE_NO || null)
      .input("REFERENCE_TYPE", sql.VarChar(50), data.REFERENCE_TYPE || null)
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_CONSIGNMENT_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update consignment"
    );

    return { message: message || "Consignment updated successfully" };
  } catch (error) {
    console.error("UPDATE_CONSIGNMENT_HDR SP error:", error);
    throw error;
  }
};

export const deleteConsignmentService = async (
  consignmentNo: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), consignmentNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.DELETE_CONSIGNMENT_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete consignment"
    );

    return { message: message || "Consignment deleted successfully" };
  } catch (error) {
    console.error("DELETE_CONSIGNMENT_HDR SP error:", error);
    throw error;
  }
};

export const saveConsignmentDtlService = async (data: ConsignmentDtlData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), data.CONSIGNMENT_NO ?? null)
      .input("STOP_ID", sql.Int, toInt(data.STOP_ID))
      .input("LINE_NO", sql.Int, toInt(data.LINE_NO))
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("UOM_ID", sql.Int, toInt(data.UOM_ID))
      .input("QUANTITY", sql.Decimal(15, 3), toDecimal(data.QUANTITY))
      .input("PACKAGE_COUNT", sql.Int, toInt(data.PACKAGE_COUNT))
      .input("WEIGHT", sql.Decimal(15, 3), toDecimal(data.WEIGHT))
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.SAVE_CONSIGNMENT_DTL");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to save product line"
    );

    return {
      message: message || "Product line saved successfully",
      CONSIGNMENT_DTL_ID: savedId,
    };
  } catch (error) {
    console.error("SAVE_CONSIGNMENT_DTL SP error:", error);
    throw error;
  }
};

export const updateConsignmentDtlService = async (data: ConsignmentDtlData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_DTL_ID", sql.Int, toInt(data.CONSIGNMENT_DTL_ID))
      .input("STOP_ID", sql.Int, toInt(data.STOP_ID))
      .input("LINE_NO", sql.Int, toInt(data.LINE_NO))
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("UOM_ID", sql.Int, toInt(data.UOM_ID))
      .input("QUANTITY", sql.Decimal(15, 3), toDecimal(data.QUANTITY))
      .input("PACKAGE_COUNT", sql.Int, toInt(data.PACKAGE_COUNT))
      .input("WEIGHT", sql.Decimal(15, 3), toDecimal(data.WEIGHT))
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_CONSIGNMENT_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update product line"
    );

    return { message: message || "Product line updated successfully" };
  } catch (error) {
    console.error("UPDATE_CONSIGNMENT_DTL SP error:", error);
    throw error;
  }
};

export const deleteConsignmentDtlService = async (id: number) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_DTL_ID", sql.Int, id)
      .execute("VMaster.DELETE_CONSIGNMENT_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete product line"
    );

    return { message: message || "Product line deleted successfully" };
  } catch (error) {
    console.error("DELETE_CONSIGNMENT_DTL SP error:", error);
    throw error;
  }
};

/* Resolves the parent job of a stop, so the write guard never trusts a
   consignment number supplied by the caller. */
export const getStopParentNoService = async (stopId: number): Promise<string | null> => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const result = await pool
    .request()
    .input("STOP_ID", sql.Int, stopId)
    .query("SELECT CONSIGNMENT_NO FROM VMaster.TBL_CONSIGNMENT_STOP WHERE STOP_ID = @STOP_ID");

  return result.recordset?.[0]?.CONSIGNMENT_NO || null;
};

/* Current state of a stop, used to lock delivery confirmation once recorded. */
export const getStopStateService = async (
  stopId: number
): Promise<{ CONSIGNMENT_NO: string | null; STOP_STATUS: string | null; ACTUAL_TIME: Date | null } | null> => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const result = await pool
    .request()
    .input("STOP_ID", sql.Int, stopId)
    .query(`
      SELECT CONSIGNMENT_NO, STOP_STATUS, ACTUAL_TIME
      FROM VMaster.TBL_CONSIGNMENT_STOP
      WHERE STOP_ID = @STOP_ID
    `);

  return result.recordset?.[0] || null;
};

export const saveConsignmentStopService = async (data: ConsignmentStopData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), data.CONSIGNMENT_NO ?? null)
      .input("CUSTOMER_BP_ID", sql.Int, toInt(data.CUSTOMER_BP_ID))
      .input("STOP_SEQ", sql.Int, toInt(data.STOP_SEQ))
      .input("LOCATION_ID", sql.Int, toInt(data.LOCATION_ID))
      .input("STOP_ADDRESS", sql.VarChar(500), data.STOP_ADDRESS || null)
      .input("CONTACT_NAME", sql.VarChar(100), data.CONTACT_NAME || null)
      .input("CONTACT_PHONE", sql.VarChar(50), data.CONTACT_PHONE || null)
      .input("PLANNED_TIME", sql.DateTime, toDateTime(data.PLANNED_TIME))
      .input("ACTUAL_TIME", sql.DateTime, toDateTime(data.ACTUAL_TIME))
      .input("STOP_STATUS", sql.VarChar(10), data.STOP_STATUS || "PL")
      .input("FREIGHT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.FREIGHT_AMOUNT))
      .input("CURRENCY_ID", sql.Int, toInt(data.CURRENCY_ID))
      .input("RECEIVER_NAME", sql.VarChar(100), data.RECEIVER_NAME || null)
      .input("RECEIVER_PHONE", sql.VarChar(50), data.RECEIVER_PHONE || null)
      .input("RECEIVED_BY", sql.VarChar(100), data.RECEIVED_BY || null)
      .input("DELIVERY_CONDITION", sql.VarChar(50), data.DELIVERY_CONDITION || null)
      .input("DELIVERY_REMARKS", sql.VarChar(500), data.DELIVERY_REMARKS || null)
      .input("DELIVERY_PLACE", sql.VarChar(200), data.DELIVERY_PLACE || null)
      .input("DELIVERY_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.DELIVERY_FUEL_LEVEL))
      .input("DELIVERY_ODOMETER", sql.Decimal(18, 2), toDecimal(data.DELIVERY_ODOMETER))
      .input("POD_DATE", sql.DateTime, toDateTime(data.POD_DATE))
      .input("POD_BY", sql.VarChar(50), data.POD_BY || null)
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.SAVE_CONSIGNMENT_STOP");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to save stop"
    );

    return {
      message: message || "Stop saved successfully",
      STOP_ID: savedId,
    };
  } catch (error) {
    console.error("SAVE_CONSIGNMENT_STOP SP error:", error);
    throw error;
  }
};

export const updateConsignmentStopService = async (data: ConsignmentStopData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("STOP_ID", sql.Int, toInt(data.STOP_ID))
      .input("CUSTOMER_BP_ID", sql.Int, toInt(data.CUSTOMER_BP_ID))
      .input("LOCATION_ID", sql.Int, toInt(data.LOCATION_ID))
      .input("STOP_ADDRESS", sql.VarChar(500), data.STOP_ADDRESS || null)
      .input("CONTACT_NAME", sql.VarChar(100), data.CONTACT_NAME || null)
      .input("CONTACT_PHONE", sql.VarChar(50), data.CONTACT_PHONE || null)
      .input("PLANNED_TIME", sql.DateTime, toDateTime(data.PLANNED_TIME))
      .input("ACTUAL_TIME", sql.DateTime, toDateTime(data.ACTUAL_TIME))
      .input("STOP_STATUS", sql.VarChar(10), data.STOP_STATUS || "PL")
      .input("FREIGHT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.FREIGHT_AMOUNT))
      .input("CURRENCY_ID", sql.Int, toInt(data.CURRENCY_ID))
      .input("RECEIVER_NAME", sql.VarChar(100), data.RECEIVER_NAME || null)
      .input("RECEIVER_PHONE", sql.VarChar(50), data.RECEIVER_PHONE || null)
      .input("RECEIVED_BY", sql.VarChar(100), data.RECEIVED_BY || null)
      .input("DELIVERY_CONDITION", sql.VarChar(50), data.DELIVERY_CONDITION || null)
      .input("DELIVERY_REMARKS", sql.VarChar(500), data.DELIVERY_REMARKS || null)
      .input("DELIVERY_PLACE", sql.VarChar(200), data.DELIVERY_PLACE || null)
      .input("DELIVERY_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.DELIVERY_FUEL_LEVEL))
      .input("DELIVERY_ODOMETER", sql.Decimal(18, 2), toDecimal(data.DELIVERY_ODOMETER))
      .input("POD_DATE", sql.DateTime, toDateTime(data.POD_DATE))
      .input("POD_BY", sql.VarChar(50), data.POD_BY || null)
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_CONSIGNMENT_STOP");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update stop"
    );

    return { message: message || "Stop updated successfully" };
  } catch (error) {
    console.error("UPDATE_CONSIGNMENT_STOP SP error:", error);
    throw error;
  }
};

export const deleteConsignmentStopService = async (id: number) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("STOP_ID", sql.Int, id)
      .execute("VMaster.DELETE_CONSIGNMENT_STOP");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete stop"
    );

    return { message: message || "Stop deleted successfully" };
  } catch (error) {
    console.error("DELETE_CONSIGNMENT_STOP SP error:", error);
    throw error;
  }
};

export const cancelConsignmentService = async (
  consignmentNo: string,
  remarks: string | null,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), consignmentNo)
      .input("REMARKS", sql.VarChar(500), remarks || null)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.CANCEL_CONSIGNMENT");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to cancel consignment"
    );

    return { message: message || "Consignment cancelled successfully" };
  } catch (error) {
    console.error("CANCEL_CONSIGNMENT SP error:", error);
    throw error;
  }
};

export const saveConsignmentDeliveryProofService = async (data: ConsignmentHdrData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("CONSIGNMENT_NO", sql.VarChar(50), data.CONSIGNMENT_NO ?? null)
      .input("RECEIVER_NAME", sql.VarChar(100), data.RECEIVER_NAME || null)
      .input("RECEIVER_PHONE", sql.VarChar(50), data.RECEIVER_PHONE || null)
      .input("RECEIVED_BY", sql.VarChar(100), data.RECEIVED_BY || null)
      .input("DELIVERY_CONDITION", sql.VarChar(50), data.DELIVERY_CONDITION || null)
      .input("DELIVERY_REMARKS", sql.VarChar(500), data.DELIVERY_REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.SAVE_CONSIGNMENT_DELIVERY_PROOF");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to save delivery confirmation"
    );

    return { message: message || "Delivery confirmation saved successfully" };
  } catch (error) {
    console.error("SAVE_CONSIGNMENT_DELIVERY_PROOF SP error:", error);
    throw error;
  }
};
