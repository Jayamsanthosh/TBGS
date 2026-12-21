import sql from "mssql";
import { getPool } from "../config/db";
import { parseSprocResult, pickResultRow } from "../utils/sprocResult";
import { toSqlDateTime, nowSqlDateTime } from "../utils/sqlDateTime";
import { getTruckTripTruckOptionsService } from "./truckTrip.services";

export interface FuelEntryData {
  FUEL_ENTRY_ID?: number;
  FUEL_DATETIME?: Date | string | null;
  TRUCK_ID?: number | null;
  DRIVER_EMP_ID?: number | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  FUEL_LTR?: number | string | null;
  ODOMETER?: number | string | null;
  FUEL_TYPE_ID?: number | null;
  FUEL_STATION_ID?: number | null;
  COUNTRY_ID?: number | null;
  REGION_ID?: number | null;
  DISTRICT_ID?: number | null;
  STATUS?: number | null;
  LINK_ID?: number | null;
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

const serializeEntry = (row: any) =>
  row
    ? {
        ...row,
        id: row.FUEL_ENTRY_ID,
      }
    : null;

/* Driver details are snapshotted from the active Driver-Truck mapping at the
   time of the entry, so the log keeps who was driving even if the mapping is
   reassigned later. */
const resolveDriverForTruck = async (truckId?: number | string | null) => {
  const id = toInt(truckId);
  if (id === null) return null;

  const trucks = await getTruckTripTruckOptionsService();
  return trucks.find((truck: any) => Number(truck.TRUCK_ID) === id) || null;
};

/* Active fuel stations with their location ids, used by the Fuel page
   dropdown so the selected station can be filtered by country/region/district. */
export const getFuelStationOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool.request().query(`
      SELECT
        FUEL_STATIONE_ID,
        FUEL_STATIONE_NAME,
        COUNTRY_ID,
        REGION_ID,
        DISTRICT_ID
      FROM [VMaster].[TBL_FUEL_STATION_MASTER]
      WHERE UPPER(ISNULL(STATUS_MASTER, '')) NOT IN ('IN', 'INACTIVE')
      ORDER BY FUEL_STATIONE_NAME
    `);
    return result.recordset || [];
  } catch (error) {
    console.error("Fuel station options query error:", error);
    throw error;
  }
};

export const getAllFuelEntriesService = async (filters: {
  status?: string;
  empId?: number | null;
}) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const rawStatus = String(filters.status ?? "ALL").trim().toUpperCase();
  const status =
    rawStatus === "0" || rawStatus === "INACTIVE"
      ? "0"
      : rawStatus === "1" || rawStatus === "ACTIVE"
        ? "1"
        : "ALL";

  try {
    const result = await pool
      .request()
      .input("STATUS", sql.VarChar(10), status)
      .input("EMP_ID", sql.Int, toInt(filters.empId))
      .execute("VMaster.SHOW_FUEL_ENTRY");

    return (result.recordset || []).map(serializeEntry);
  } catch (error) {
    console.error("SHOW_FUEL_ENTRY SP error:", error);
    throw error;
  }
};

export const getFuelEntryByIdService = async (
  id: number,
  empId?: number | null
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("FUEL_ENTRY_ID", sql.Int, id)
      .input("EMP_ID", sql.Int, toInt(empId))
      .execute("VMaster.GET_FUEL_ENTRY");

    return serializeEntry(result.recordset?.[0]);
  } catch (error) {
    console.error("GET_FUEL_ENTRY SP error:", error);
    throw error;
  }
};

export const saveFuelEntryService = async (data: FuelEntryData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const driver = await resolveDriverForTruck(data.TRUCK_ID);

    const result = await pool
      .request()
      .input("FUEL_DATETIME", sql.DateTime, toDateTime(data.FUEL_DATETIME) ?? nowSqlDateTime())
      .input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID))
      .input("DRIVER_EMP_ID", sql.Int, toInt(driver?.DRIVER_EMP_ID ?? data.DRIVER_EMP_ID))
      .input("DRIVER_NAME", sql.VarChar(100), driver?.DRIVER_NAME || data.DRIVER_NAME || null)
      .input("DRIVER_PHONE", sql.VarChar(50), driver?.DRIVER_PHONE || data.DRIVER_PHONE || null)
      .input("FUEL_LTR", sql.Decimal(10, 2), toDecimal(data.FUEL_LTR))
      .input("ODOMETER", sql.Decimal(18, 2), toDecimal(data.ODOMETER))
      .input("FUEL_TYPE_ID", sql.Int, toInt(data.FUEL_TYPE_ID))
      .input("FUEL_STATION_ID", sql.Int, toInt(data.FUEL_STATION_ID))
      .input("COUNTRY_ID", sql.Int, toInt(data.COUNTRY_ID))
      .input("REGION_ID", sql.Int, toInt(data.REGION_ID))
      .input("DISTRICT_ID", sql.Int, toInt(data.DISTRICT_ID))
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.SAVE_FUEL_ENTRY");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to save fuel entry"
    );

    return {
      message: message || "Fuel entry saved successfully",
      FUEL_ENTRY_ID: savedId,
    };
  } catch (error) {
    console.error("SAVE_FUEL_ENTRY SP error:", error);
    throw error;
  }
};

export const updateFuelEntryService = async (data: FuelEntryData) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const driver = await resolveDriverForTruck(data.TRUCK_ID);

    const result = await pool
      .request()
      .input("FUEL_ENTRY_ID", sql.Int, toInt(data.FUEL_ENTRY_ID))
      .input("FUEL_DATETIME", sql.DateTime, toDateTime(data.FUEL_DATETIME))
      .input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID))
      .input("DRIVER_EMP_ID", sql.Int, toInt(driver?.DRIVER_EMP_ID ?? data.DRIVER_EMP_ID))
      .input("DRIVER_NAME", sql.VarChar(100), driver?.DRIVER_NAME || data.DRIVER_NAME || null)
      .input("DRIVER_PHONE", sql.VarChar(50), driver?.DRIVER_PHONE || data.DRIVER_PHONE || null)
      .input("FUEL_LTR", sql.Decimal(10, 2), toDecimal(data.FUEL_LTR))
      .input("ODOMETER", sql.Decimal(18, 2), toDecimal(data.ODOMETER))
      .input("FUEL_TYPE_ID", sql.Int, toInt(data.FUEL_TYPE_ID))
      .input("FUEL_STATION_ID", sql.Int, toInt(data.FUEL_STATION_ID))
      .input("COUNTRY_ID", sql.Int, toInt(data.COUNTRY_ID))
      .input("REGION_ID", sql.Int, toInt(data.REGION_ID))
      .input("DISTRICT_ID", sql.Int, toInt(data.DISTRICT_ID))
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_FUEL_ENTRY");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update fuel entry"
    );

    return { message: message || "Fuel entry updated successfully" };
  } catch (error) {
    console.error("UPDATE_FUEL_ENTRY SP error:", error);
    throw error;
  }
};

export const deleteFuelEntryService = async (
  id: number,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("FUEL_ENTRY_ID", sql.Int, id)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.DELETE_FUEL_ENTRY");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete fuel entry"
    );

    return { message: message || "Fuel entry deleted successfully" };
  } catch (error) {
    console.error("DELETE_FUEL_ENTRY SP error:", error);
    throw error;
  }
};
