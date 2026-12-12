import sql from "mssql";
import { getPool } from "../config/db";
import { parseSprocResult, pickResultRow } from "../utils/sprocResult";

export interface TruckTripHdrData {
  SNO?: number;
  TRIP_NO?: string;
  TRIP_DATE?: Date | string | null;
  TRUCK_ID?: number | null;
  DRIVER_EMP_ID?: number | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  TRIP_TEMPLATE_ID?: number | null;
  FROM_LOCATION_ID?: number | null;
  TO_LOCATION_ID?: number | null;
  DESTINATION?: string | null;
  PURPOSE?: string | null;
  OUT_TIME?: Date | string | null;
  OUT_ODOMETER?: number | string | null;
  OUT_FUEL_LEVEL?: number | string | null;
  IN_TIME?: Date | string | null;
  IN_ODOMETER?: number | string | null;
  IN_FUEL_LEVEL?: number | string | null;
  STATUS_ID?: number | null;
  STATUS_ENTRY?: string | null;
  REMARKS?: string | null;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
  ROLE?: string;
}

export interface TruckTripDtlData {
  TRIP_DTL_ID?: number;
  TRIP_NO?: string;
  LINE_NO?: number | null;
  MOVEMENT_TYPE?: "OUT" | "IN" | string;
  PRODUCT_ID?: number | null;
  UOM_ID?: number | null;
  QUANTITY?: number | string | null;
  REMARKS?: string | null;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

const toDateTime = (value?: Date | string | null): Date | null => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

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

const serializeHdr = (row: any) =>
  row
    ? {
        ...row,
        id: row.SNO,
        tripNo: row.TRIP_NO,
        refNo: row.TRIP_NO,
      }
    : null;

export const getAllTruckTripsService = async (filters: {
  status?: string;
  truckId?: number | string;
  fromDate?: string;
  toDate?: string;
}) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("STATUS", sql.VarChar(20), filters.status || null)
      .input("TRUCK_ID", sql.Int, toInt(filters.truckId))
      .input("FROM_DATE", sql.DateTime, toDateTime(filters.fromDate))
      .input("TO_DATE", sql.DateTime, toDateTime(filters.toDate))
      .execute("VMaster.SHOW_TRUCK_TRIP");

    return (result.recordset || []).map(serializeHdr);
  } catch (error) {
    console.error("SHOW_TRUCK_TRIP SP error:", error);
    throw error;
  }
};

export const getTruckTripHdrService = async (tripNo: string) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), tripNo)
      .execute("VMaster.GET_TRUCK_TRIP_HDR");

    return serializeHdr(result.recordset?.[0]);
  } catch (error) {
    console.error("GET_TRUCK_TRIP_HDR SP error:", error);
    throw error;
  }
};

/* Trucks for the trip form, with the driver resolved from the active
   Driver-Truck Master Mapping (latest effective assignment). The truck
   master driver is only a fallback for trucks without a mapping, because
   it is a cached copy that can lag behind the mapping page. */
export const getTruckTripTruckOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool.request().query(`
      SELECT
          T.TRUCK_ID,
          T.TRUCK_NO,
          COALESCE(M.DRIVER_EMP_ID, T.DRIVER_EMP_ID) AS DRIVER_EMP_ID,
          CASE
              WHEN M.DRIVER_EMP_ID IS NULL OR M.DRIVER_EMP_ID = T.DRIVER_EMP_ID
                  THEN COALESCE(D.DRIVER_FULL_NAME, T.DRIVER_NAME)
              ELSE D.DRIVER_FULL_NAME
          END AS DRIVER_NAME,
          CASE
              WHEN M.DRIVER_EMP_ID IS NULL OR M.DRIVER_EMP_ID = T.DRIVER_EMP_ID
                  THEN COALESCE(D.PHONE_NUMBER, T.DRIVER_PHONE_NO)
              ELSE D.PHONE_NUMBER
          END AS DRIVER_PHONE
      FROM VMaster.TBL_TRUCK_MASTER_HDR T
      OUTER APPLY (
          SELECT TOP 1
                 MM.SNO,
                 MM.DRIVER_EMP_ID
          FROM VMaster.TBL_DRIVER_TRUCK_MASTER_MAPPING MM
          WHERE MM.TRUCK_ID = T.TRUCK_ID
            AND MM.STATUS_MASTER = 'AC'
            AND (MM.EFFECTIVE_FROM IS NULL OR MM.EFFECTIVE_FROM <= GETDATE())
          ORDER BY MM.EFFECTIVE_FROM DESC, MM.SNO DESC
      ) M
      LEFT JOIN VMaster.TBL_DRIVER_MASTER_HDR D
          ON D.DRIVER_EMP_ID = COALESCE(M.DRIVER_EMP_ID, T.DRIVER_EMP_ID)
      WHERE UPPER(ISNULL(T.STATUS_MASTER, '')) <> 'IN'
      ORDER BY T.TRUCK_NO;
    `);

    return (result.recordset || []).map((row: any) => ({
      TRUCK_ID: row.TRUCK_ID,
      TRUCK_NO: row.TRUCK_NO,
      DRIVER_EMP_ID: row.DRIVER_EMP_ID,
      DRIVER_NAME: row.DRIVER_NAME,
      DRIVER_PHONE: row.DRIVER_PHONE,
    }));
  } catch (error) {
    console.error("Truck trip truck options query error:", error);
    throw error;
  }
};

export const getTruckTripDtlsService = async (tripNo: string) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), tripNo)
      .execute("VMaster.GET_TRUCK_TRIP_DTL");

    return (result.recordset || []).map((row: any) => ({
      ...row,
      id: row.TRIP_DTL_ID,
    }));
  } catch (error) {
    console.error("GET_TRUCK_TRIP_DTL SP error:", error);
    throw error;
  }
};

export const saveTruckTripService = async (data: TruckTripHdrData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const request = pool.request();
    request.output("TRIP_NO", sql.VarChar(50));
    request.input("TRIP_DATE", sql.DateTime, toDateTime(data.TRIP_DATE));
    request.input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID));
    request.input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID));
    request.input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null);
    request.input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null);
    request.input("TRIP_TEMPLATE_ID", sql.Int, toInt(data.TRIP_TEMPLATE_ID));
    request.input("FROM_LOCATION_ID", sql.Int, toInt(data.FROM_LOCATION_ID));
    request.input("TO_LOCATION_ID", sql.Int, toInt(data.TO_LOCATION_ID));
    request.input("DESTINATION", sql.VarChar(200), data.DESTINATION || null);
    request.input("PURPOSE", sql.VarChar(500), data.PURPOSE || null);
    request.input("OUT_TIME", sql.DateTime, toDateTime(data.OUT_TIME));
    request.input("OUT_ODOMETER", sql.Decimal(18, 2), toDecimal(data.OUT_ODOMETER));
    request.input("OUT_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.OUT_FUEL_LEVEL));
    request.input("IN_TIME", sql.DateTime, toDateTime(data.IN_TIME));
    request.input("IN_ODOMETER", sql.Decimal(18, 2), toDecimal(data.IN_ODOMETER));
    request.input("IN_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.IN_FUEL_LEVEL));
    request.input("REMARKS", sql.VarChar(500), data.REMARKS || null);
    request.input("STATUS_ID", sql.Int, toInt(data.STATUS_ID) ?? 2);
    request.input("STATUS_ENTRY", sql.VarChar(20), data.STATUS_ENTRY || "CF");
    request.input("USER", sql.VarChar(50), data.USER || "Admin");
    request.input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB");
    request.input("LINK_ID", sql.Int, toInt(data.LINK_ID));

    const result = await request.execute("VMaster.SAVE_TRUCK_TRIP_HDR");
    const { message, data: savedTripNo } = parseSprocResult(
      pickResultRow(result),
      "Failed to save truck trip"
    );

    return {
      message: message || "Truck trip saved successfully",
      TRIP_NO: savedTripNo || result.output?.TRIP_NO,
    };
  } catch (error) {
    console.error("SAVE_TRUCK_TRIP_HDR SP error:", error);
    throw error;
  }
};

export const updateTruckTripService = async (data: TruckTripHdrData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), data.TRIP_NO ?? null)
      .input("TRIP_DATE", sql.DateTime, toDateTime(data.TRIP_DATE))
      .input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID))
      .input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID))
      .input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null)
      .input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null)
      .input("TRIP_TEMPLATE_ID", sql.Int, toInt(data.TRIP_TEMPLATE_ID))
      .input("FROM_LOCATION_ID", sql.Int, toInt(data.FROM_LOCATION_ID))
      .input("TO_LOCATION_ID", sql.Int, toInt(data.TO_LOCATION_ID))
      .input("DESTINATION", sql.VarChar(200), data.DESTINATION || null)
      .input("PURPOSE", sql.VarChar(500), data.PURPOSE || null)
      .input("OUT_TIME", sql.DateTime, toDateTime(data.OUT_TIME))
      .input("OUT_ODOMETER", sql.Decimal(18, 2), toDecimal(data.OUT_ODOMETER))
      .input("OUT_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.OUT_FUEL_LEVEL))
      .input("IN_TIME", sql.DateTime, toDateTime(data.IN_TIME))
      .input("IN_ODOMETER", sql.Decimal(18, 2), toDecimal(data.IN_ODOMETER))
      .input("IN_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.IN_FUEL_LEVEL))
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .execute("VMaster.UPDATE_TRUCK_TRIP_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update truck trip"
    );

    return { message: message || "Truck trip updated successfully" };
  } catch (error) {
    console.error("UPDATE_TRUCK_TRIP_HDR SP error:", error);
    throw error;
  }
};

export const deleteTruckTripService = async (
  tripNo: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), tripNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.DELETE_TRUCK_TRIP_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete truck trip"
    );

    return { message: message || "Truck trip deleted successfully" };
  } catch (error) {
    console.error("DELETE_TRUCK_TRIP_HDR SP error:", error);
    throw error;
  }
};

export const saveTruckTripDtlService = async (data: TruckTripDtlData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), data.TRIP_NO ?? null)
      .input("LINE_NO", sql.Int, toInt(data.LINE_NO))
      .input("MOVEMENT_TYPE", sql.VarChar(10), data.MOVEMENT_TYPE ?? null)
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("UOM_ID", sql.Int, toInt(data.UOM_ID))
      .input("QUANTITY", sql.Decimal(15, 3), toDecimal(data.QUANTITY))
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .execute("VMaster.SAVE_TRUCK_TRIP_DTL");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to save product line"
    );

    return {
      message: message || "Product line saved successfully",
      TRIP_DTL_ID: savedId,
    };
  } catch (error) {
    console.error("SAVE_TRUCK_TRIP_DTL SP error:", error);
    throw error;
  }
};

export const updateTruckTripDtlService = async (data: TruckTripDtlData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_DTL_ID", sql.Int, toInt(data.TRIP_DTL_ID))
      .input("LINE_NO", sql.Int, toInt(data.LINE_NO))
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("UOM_ID", sql.Int, toInt(data.UOM_ID))
      .input("QUANTITY", sql.Decimal(15, 3), toDecimal(data.QUANTITY))
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_TRUCK_TRIP_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update product line"
    );

    return { message: message || "Product line updated successfully" };
  } catch (error) {
    console.error("UPDATE_TRUCK_TRIP_DTL SP error:", error);
    throw error;
  }
};

export const deleteTruckTripDtlService = async (id: number) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_DTL_ID", sql.Int, id)
      .execute("VMaster.DELETE_TRUCK_TRIP_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete product line"
    );

    return { message: message || "Product line deleted successfully" };
  } catch (error) {
    console.error("DELETE_TRUCK_TRIP_DTL SP error:", error);
    throw error;
  }
};

export const submitTruckTripService = async (
  tripNo: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRIP_NO", sql.VarChar(50), tripNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .input("STATUS_ID", sql.Int, 7)
      .execute("VMaster.SUBMIT_TRUCK_TRIP");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to submit truck trip"
    );

    return { message: message || "Truck trip submitted successfully" };
  } catch (error) {
    console.error("SUBMIT_TRUCK_TRIP SP error:", error);
    throw error;
  }
};
