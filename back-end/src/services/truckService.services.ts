import sql from "mssql";
import { getPool } from "../config/db";
import { parseSprocResult, pickResultRow } from "../utils/sprocResult";
import { toSqlDateTime, nowSqlDateTime } from "../utils/sqlDateTime";

export interface TruckServiceJobCardHdrData {
  SNO?: number;
  JC_NO?: string;
  JC_DATE?: Date | string | null;
  REPORTED_TIME?: Date | string | null;
  TRUCK_ID?: number | string | null;
  DRIVER_EMP_ID?: number | string | null;
  DRIVER_NAME?: string | null;
  DRIVER_PHONE?: string | null;
  ODOMETER?: number | string | null;
  SERVICE_TYPE_ID?: number | string | null;
  PROBLEM?: string | null;
  REMARKS?: string | null;
  STATUS_ENTRY?: string | null;
  JOB_CARD_STATUS?: string | null;
  LINK_ID?: number | null;
  /* Job Card Basic Details */
  SERVICE_PRIORITY_ID?: number | string | null;
  EXPECTED_COMPLETION_DATE?: Date | string | null;
  CURRENT_FUEL_LEVEL?: number | string | null;
  /* Inspection Condition(s) */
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
  /* Service Work Details */
  WORK_CATEGORY?: string | null;
  WORK_DESCRIPTION?: string | null;
  WORK_MECHANIC?: string | null;
  LABOUR_HOURS?: number | null;
  WORK_REMARKS?: string | null;
  /* Service Completion Details */
  SERVICE_REPLACED_PARTS?: string | null;
  TOTAL_SPARE_PARTS_COST?: number | string | null;
  OTHER_CHARGES?: number | string | null;
  FINAL_INSPECTION_REMARKS?: string | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

export interface TruckServiceJobCardDtlData {
  id?: number;
  JC_DTL_ID?: number;
  JC_NO?: string;
  LINE_NO?: number | null;
  PRODUCT_ID?: number | string | null;
  PRODUCT_NAME?: string | null;
  PRODUCT_AMOUNT?: number | string | null;
  OLD_SERIAL_NO?: string | null;
  NEW_SERIAL_NO?: string | null;
  CHANGED_BY_EMP_ID?: number | string | null;
  CHANGED_BY_NAME?: string | null;
  CHANGED_DATE?: Date | string | null;
  REASON?: string | null;
  REMARKS?: string | null;
  WORK_DESCRIPTION?: string | null;
  PRODUCT_CODE?: string | null;
  REQUIRED_QUANTITY?: number | string | null;
  AVAILABLE_STOCK?: number | string | null;
  UNIT?: string | null;
  ESTIMATED_PRICE?: number | string | null;
  TOTAL_AMOUNT?: number | string | null;
  LINK_ID?: number | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

export interface TruckServiceCompleteData {
  SERVICE_DONE_DATE?: Date | string | null;
  SERVICE_DONE_ODOMETER?: number | string | null;
  WORK_DONE?: string | null;
  SERVICED_BY_EMP_ID?: number | string | null;
  SERVICE_COST?: number | string | null;
  NEXT_SERVICE_DUE_KM?: number | string | null;
  NEXT_SERVICE_DUE_DATE?: Date | string | null;
  SERVICE_REMARKS?: string | null;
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

/* Total Amount is always quantity x estimated price, computed with integer
   paise/cents so no floating point drift is stored. PRODUCT_AMOUNT mirrors
   TOTAL_AMOUNT for backward compatibility. */
const withLineTotal = (
  data: TruckServiceJobCardDtlData
): TruckServiceJobCardDtlData => {
  const qty = toInt(data.REQUIRED_QUANTITY);
  const price = toDecimal(data.ESTIMATED_PRICE);
  if (qty === null || price === null || qty < 0 || price < 0) return data;
  const total = ((qty * Math.round(price * 100)) / 100).toFixed(2);
  return { ...data, TOTAL_AMOUNT: total, PRODUCT_AMOUNT: total };
};

const serializeHdr = (row: any) =>
  row
    ? {
        ...row,
        id: row.SNO,
        jcNo: row.JC_NO,
        refNo: row.JC_NO,
      }
    : null;

export const getAllTruckServiceJobCardsService = async (filters: {
  status?: string;
  truckId?: number | string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  empId?: number | null;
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
      .input("SEARCH", sql.VarChar(200), filters.search || null)
      .input("EMP_ID", sql.Int, toInt(filters.empId))
      .execute("VMaster.SHOW_TRUCK_SERVICE_JOB_CARDS");

    return (result.recordset || []).map(serializeHdr);
  } catch (error) {
    console.error("SHOW_TRUCK_SERVICE_JOB_CARDS SP error:", error);
    throw error;
  }
};

export const getTruckServiceJobCardHdrService = async (
  jcNo: string,
  empId?: number | null
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("EMP_ID", sql.Int, toInt(empId))
      .execute("VMaster.GET_TRUCK_SERVICE_JOB_CARD_HDR");

    return serializeHdr(result.recordset?.[0]);
  } catch (error) {
    console.error("GET_TRUCK_SERVICE_JOB_CARD_HDR SP error:", error);
    throw error;
  }
};

export const getTruckServiceJobCardDtlsService = async (jcNo: string) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .execute("VMaster.GET_TRUCK_SERVICE_JOB_CARD_DTL");

    return (result.recordset || []).map((row: any) => ({
      ...row,
      id: row.SNO,
    }));
  } catch (error) {
    console.error("GET_TRUCK_SERVICE_JOB_CARD_DTL SP error:", error);
    throw error;
  }
};

export const saveTruckServiceJobCardService = async (
  data: TruckServiceJobCardHdrData
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const request = pool.request();
    request.output("JC_NO", sql.VarChar(50));
    request.input("JC_DATE", sql.DateTime, toDateTime(data.JC_DATE));
    request.input("REPORTED_TIME", sql.DateTime, toDateTime(data.REPORTED_TIME));
    request.input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID));
    request.input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID));
    request.input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null);
    request.input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null);
    request.input("ODOMETER", sql.Decimal(18, 2), toDecimal(data.ODOMETER));
    request.input("SERVICE_TYPE_ID", sql.Int, toInt(data.SERVICE_TYPE_ID));
    request.input("PROBLEM", sql.VarChar(1000), data.PROBLEM || null);
    request.input("REMARKS", sql.VarChar(1000), data.REMARKS || null);
    request.input("JOB_CARD_STATUS", sql.VarChar(50), data.JOB_CARD_STATUS || null);
    request.input("SERVICE_PRIORITY_ID", sql.Int, toInt(data.SERVICE_PRIORITY_ID));
    request.input("EXPECTED_COMPLETION_DATE", sql.DateTime, toDateTime(data.EXPECTED_COMPLETION_DATE));
    request.input("CURRENT_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.CURRENT_FUEL_LEVEL));
    request.input("INSPECTION_ENGINE_CONDITION", sql.VarChar(100), data.INSPECTION_ENGINE_CONDITION || null);
    request.input("INSPECTION_BRAKE_CONDITION", sql.VarChar(100), data.INSPECTION_BRAKE_CONDITION || null);
    request.input("INSPECTION_TYRE_CONDITION", sql.VarChar(100), data.INSPECTION_TYRE_CONDITION || null);
    request.input("INSPECTION_BATTERY_CONDITION", sql.VarChar(100), data.INSPECTION_BATTERY_CONDITION || null);
    request.input("INSPECTION_CLUTCH_CONDITION", sql.VarChar(100), data.INSPECTION_CLUTCH_CONDITION || null);
    request.input("INSPECTION_GEARBOX_CONDITION", sql.VarChar(100), data.INSPECTION_GEARBOX_CONDITION || null);
    request.input("INSPECTION_SUSPENSION_CONDITION", sql.VarChar(100), data.INSPECTION_SUSPENSION_CONDITION || null);
    request.input("INSPECTION_LIGHTS_CONDITION", sql.VarChar(100), data.INSPECTION_LIGHTS_CONDITION || null);
    request.input("INSPECTION_OIL_LEVEL", sql.VarChar(100), data.INSPECTION_OIL_LEVEL || null);
    request.input("INSPECTION_COOLANT_LEVEL", sql.VarChar(100), data.INSPECTION_COOLANT_LEVEL || null);
    request.input("INSPECTION_REMARKS", sql.VarChar(500), data.INSPECTION_REMARKS || null);
    request.input("INSPECTION_CONDITION", sql.VarChar(20), data.INSPECTION_CONDITION || null);
    request.input("WORK_CATEGORY", sql.VarChar(100), data.WORK_CATEGORY || null);
    request.input("WORK_DESCRIPTION", sql.VarChar(500), data.WORK_DESCRIPTION || null);
    request.input("WORK_MECHANIC", sql.VarChar(100), data.WORK_MECHANIC || null);
    request.input("LABOUR_HOURS", sql.Int, toInt(data.LABOUR_HOURS));
    request.input("WORK_REMARKS", sql.VarChar(500), data.WORK_REMARKS || null);
    request.input("SERVICE_REPLACED_PARTS", sql.VarChar(500), data.SERVICE_REPLACED_PARTS || null);
    request.input("TOTAL_SPARE_PARTS_COST", sql.Decimal(18, 2), toDecimal(data.TOTAL_SPARE_PARTS_COST));
    request.input("OTHER_CHARGES", sql.Decimal(18, 2), toDecimal(data.OTHER_CHARGES));
    request.input("FINAL_INSPECTION_REMARKS", sql.VarChar(500), data.FINAL_INSPECTION_REMARKS || null);
    request.input("USER", sql.VarChar(50), data.USER || "Admin");
    request.input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB");
    request.input("LINK_ID", sql.Int, toInt(data.LINK_ID));

    const result = await request.execute("VMaster.SAVE_TRUCK_SERVICE_JOB_CARD_HDR");
    const { message, data: savedJcNo } = parseSprocResult(
      pickResultRow(result),
      "Failed to save job card"
    );

    return {
      message: message || "Job card saved successfully",
      JC_NO: savedJcNo || result.output?.JC_NO,
    };
  } catch (error) {
    console.error("SAVE_TRUCK_SERVICE_JOB_CARD_HDR SP error:", error);
    throw error;
  }
};

export const updateTruckServiceJobCardService = async (
  data: TruckServiceJobCardHdrData
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), data.JC_NO ?? null)
      .input("JC_DATE", sql.DateTime, toDateTime(data.JC_DATE))
      .input("REPORTED_TIME", sql.DateTime, toDateTime(data.REPORTED_TIME))
      .input("TRUCK_ID", sql.Int, toInt(data.TRUCK_ID))
      .input("DRIVER_EMP_ID", sql.Int, toInt(data.DRIVER_EMP_ID))
      .input("DRIVER_NAME", sql.VarChar(100), data.DRIVER_NAME || null)
      .input("DRIVER_PHONE", sql.VarChar(50), data.DRIVER_PHONE || null)
      .input("ODOMETER", sql.Decimal(18, 2), toDecimal(data.ODOMETER))
      .input("SERVICE_TYPE_ID", sql.Int, toInt(data.SERVICE_TYPE_ID))
      .input("PROBLEM", sql.VarChar(1000), data.PROBLEM || null)
      .input("REMARKS", sql.VarChar(1000), data.REMARKS || null)
      .input("JOB_CARD_STATUS", sql.VarChar(50), data.JOB_CARD_STATUS || null)
      .input("SERVICE_PRIORITY_ID", sql.Int, toInt(data.SERVICE_PRIORITY_ID))
      .input("EXPECTED_COMPLETION_DATE", sql.DateTime, toDateTime(data.EXPECTED_COMPLETION_DATE))
      .input("CURRENT_FUEL_LEVEL", sql.Decimal(5, 2), toDecimal(data.CURRENT_FUEL_LEVEL))
      .input("INSPECTION_ENGINE_CONDITION", sql.VarChar(100), data.INSPECTION_ENGINE_CONDITION || null)
      .input("INSPECTION_BRAKE_CONDITION", sql.VarChar(100), data.INSPECTION_BRAKE_CONDITION || null)
      .input("INSPECTION_TYRE_CONDITION", sql.VarChar(100), data.INSPECTION_TYRE_CONDITION || null)
      .input("INSPECTION_BATTERY_CONDITION", sql.VarChar(100), data.INSPECTION_BATTERY_CONDITION || null)
      .input("INSPECTION_CLUTCH_CONDITION", sql.VarChar(100), data.INSPECTION_CLUTCH_CONDITION || null)
      .input("INSPECTION_GEARBOX_CONDITION", sql.VarChar(100), data.INSPECTION_GEARBOX_CONDITION || null)
      .input("INSPECTION_SUSPENSION_CONDITION", sql.VarChar(100), data.INSPECTION_SUSPENSION_CONDITION || null)
      .input("INSPECTION_LIGHTS_CONDITION", sql.VarChar(100), data.INSPECTION_LIGHTS_CONDITION || null)
      .input("INSPECTION_OIL_LEVEL", sql.VarChar(100), data.INSPECTION_OIL_LEVEL || null)
      .input("INSPECTION_COOLANT_LEVEL", sql.VarChar(100), data.INSPECTION_COOLANT_LEVEL || null)
      .input("INSPECTION_REMARKS", sql.VarChar(500), data.INSPECTION_REMARKS || null)
      .input("INSPECTION_CONDITION", sql.VarChar(20), data.INSPECTION_CONDITION || null)
      .input("WORK_CATEGORY", sql.VarChar(100), data.WORK_CATEGORY || null)
      .input("WORK_DESCRIPTION", sql.VarChar(500), data.WORK_DESCRIPTION || null)
      .input("WORK_MECHANIC", sql.VarChar(100), data.WORK_MECHANIC || null)
      .input("LABOUR_HOURS", sql.Int, toInt(data.LABOUR_HOURS))
      .input("WORK_REMARKS", sql.VarChar(500), data.WORK_REMARKS || null)
      .input("SERVICE_REPLACED_PARTS", sql.VarChar(500), data.SERVICE_REPLACED_PARTS || null)
      .input("TOTAL_SPARE_PARTS_COST", sql.Decimal(18, 2), toDecimal(data.TOTAL_SPARE_PARTS_COST))
      .input("OTHER_CHARGES", sql.Decimal(18, 2), toDecimal(data.OTHER_CHARGES))
      .input("FINAL_INSPECTION_REMARKS", sql.VarChar(500), data.FINAL_INSPECTION_REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .execute("VMaster.UPDATE_TRUCK_SERVICE_JOB_CARD_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update job card"
    );

    return { message: message || "Job card updated successfully" };
  } catch (error) {
    console.error("UPDATE_TRUCK_SERVICE_JOB_CARD_HDR SP error:", error);
    throw error;
  }
};

export const deleteTruckServiceJobCardService = async (
  jcNo: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.DELETE_TRUCK_SERVICE_JOB_CARD_HDR");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete job card"
    );

    return { message: message || "Job card deleted successfully" };
  } catch (error) {
    console.error("DELETE_TRUCK_SERVICE_JOB_CARD_HDR SP error:", error);
    throw error;
  }
};

export const saveTruckServiceJobCardDtlService = async (
  data: TruckServiceJobCardDtlData
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");
  data = withLineTotal(data);

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), data.JC_NO ?? null)
      .input("LINE_NO", sql.Int, toInt(data.LINE_NO))
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("PRODUCT_NAME", sql.VarChar(200), data.PRODUCT_NAME || null)
      .input("PRODUCT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.PRODUCT_AMOUNT))
      .input("OLD_SERIAL_NO", sql.VarChar(100), data.OLD_SERIAL_NO || null)
      .input("NEW_SERIAL_NO", sql.VarChar(100), data.NEW_SERIAL_NO || null)
      .input("CHANGED_BY_EMP_ID", sql.Int, toInt(data.CHANGED_BY_EMP_ID))
      .input("CHANGED_BY_NAME", sql.VarChar(150), data.CHANGED_BY_NAME || null)
      .input("CHANGED_DATE", sql.DateTime, toDateTime(data.CHANGED_DATE))
      .input("REASON", sql.VarChar(500), data.REASON || null)
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("WORK_DESCRIPTION", sql.VarChar(500), data.WORK_DESCRIPTION || null)
      .input("PRODUCT_CODE", sql.VarChar(100), data.PRODUCT_CODE || null)
      .input("REQUIRED_QUANTITY", sql.Int, toInt(data.REQUIRED_QUANTITY))
      .input("AVAILABLE_STOCK", sql.Decimal(18, 2), toDecimal(data.AVAILABLE_STOCK))
      .input("UNIT", sql.VarChar(50), data.UNIT || null)
      .input("ESTIMATED_PRICE", sql.Decimal(18, 2), toDecimal(data.ESTIMATED_PRICE))
      .input("TOTAL_AMOUNT", sql.Decimal(18, 2), toDecimal(data.TOTAL_AMOUNT))
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .input("LINK_ID", sql.Int, toInt(data.LINK_ID))
      .execute("VMaster.SAVE_TRUCK_SERVICE_JOB_CARD_DTL");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to save product change"
    );

    return {
      message: message || "Product change saved successfully",
      JC_DTL_ID: savedId,
    };
  } catch (error) {
    console.error("SAVE_TRUCK_SERVICE_JOB_CARD_DTL SP error:", error);
    throw error;
  }
};

export const updateTruckServiceJobCardDtlService = async (
  data: TruckServiceJobCardDtlData
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");
  data = withLineTotal(data);

  try {
    const result = await pool
      .request()
      .input("JC_DTL_ID", sql.Int, toInt(data.JC_DTL_ID ?? data.id))
      .input("PRODUCT_ID", sql.Int, toInt(data.PRODUCT_ID))
      .input("PRODUCT_NAME", sql.VarChar(200), data.PRODUCT_NAME || null)
      .input("PRODUCT_AMOUNT", sql.Decimal(18, 2), toDecimal(data.PRODUCT_AMOUNT))
      .input("OLD_SERIAL_NO", sql.VarChar(100), data.OLD_SERIAL_NO || null)
      .input("NEW_SERIAL_NO", sql.VarChar(100), data.NEW_SERIAL_NO || null)
      .input("CHANGED_BY_EMP_ID", sql.Int, toInt(data.CHANGED_BY_EMP_ID))
      .input("CHANGED_BY_NAME", sql.VarChar(150), data.CHANGED_BY_NAME || null)
      .input("CHANGED_DATE", sql.DateTime, toDateTime(data.CHANGED_DATE))
      .input("REASON", sql.VarChar(500), data.REASON || null)
      .input("REMARKS", sql.VarChar(500), data.REMARKS || null)
      .input("WORK_DESCRIPTION", sql.VarChar(500), data.WORK_DESCRIPTION || null)
      .input("PRODUCT_CODE", sql.VarChar(100), data.PRODUCT_CODE || null)
      .input("REQUIRED_QUANTITY", sql.Int, toInt(data.REQUIRED_QUANTITY))
      .input("AVAILABLE_STOCK", sql.Decimal(18, 2), toDecimal(data.AVAILABLE_STOCK))
      .input("UNIT", sql.VarChar(50), data.UNIT || null)
      .input("ESTIMATED_PRICE", sql.Decimal(18, 2), toDecimal(data.ESTIMATED_PRICE))
      .input("TOTAL_AMOUNT", sql.Decimal(18, 2), toDecimal(data.TOTAL_AMOUNT))
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.UPDATE_TRUCK_SERVICE_JOB_CARD_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to update product change"
    );

    return { message: message || "Product change updated successfully" };
  } catch (error) {
    console.error("UPDATE_TRUCK_SERVICE_JOB_CARD_DTL SP error:", error);
    throw error;
  }
};

export const updateTruckServiceJobCardDtlSerialService = async (
  id: number,
  oldSerialNo: string | null,
  newSerialNo: string | null,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_DTL_ID", sql.Int, id)
      .input("OLD_SERIAL_NO", sql.VarChar(100), oldSerialNo)
      .input("NEW_SERIAL_NO", sql.VarChar(100), newSerialNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.UPDATE_TRUCK_SERVICE_JOB_CARD_DTL_SERIAL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to save serial numbers"
    );

    return { message: message || "Serial numbers saved successfully" };
  } catch (error) {
    console.error("UPDATE_TRUCK_SERVICE_JOB_CARD_DTL_SERIAL SP error:", error);
    throw error;
  }
};

export const deleteTruckServiceJobCardDtlService = async (id: number) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_DTL_ID", sql.Int, id)
      .execute("VMaster.DELETE_TRUCK_SERVICE_JOB_CARD_DTL");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete product change"
    );

    return { message: message || "Product change deleted successfully" };
  } catch (error) {
    console.error("DELETE_TRUCK_SERVICE_JOB_CARD_DTL SP error:", error);
    throw error;
  }
};

export const submitTruckServiceJobCardService = async (
  jcNo: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.SUBMIT_TRUCK_SERVICE_JOB_CARD");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to submit job card"
    );

    return { message: message || "Job card submitted for approval" };
  } catch (error) {
    console.error("SUBMIT_TRUCK_SERVICE_JOB_CARD SP error:", error);
    throw error;
  }
};

export const approveTruckServiceJobCardService = async (
  jcNo: string,
  approverEmpId: number | string | null,
  remarks: string | null,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("APPROVER_EMP_ID", sql.Int, toInt(approverEmpId))
      .input("REMARKS", sql.VarChar(500), remarks || null)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.APPROVE_TRUCK_SERVICE_JOB_CARD");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to approve job card"
    );

    return { message: message || "Job card approved successfully" };
  } catch (error) {
    console.error("APPROVE_TRUCK_SERVICE_JOB_CARD SP error:", error);
    throw error;
  }
};

export const rejectTruckServiceJobCardService = async (
  jcNo: string,
  approverEmpId: number | string | null,
  remarks: string,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("APPROVER_EMP_ID", sql.Int, toInt(approverEmpId))
      .input("REMARKS", sql.VarChar(500), remarks)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.REJECT_TRUCK_SERVICE_JOB_CARD");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to reject job card"
    );

    return { message: message || "Job card rejected" };
  } catch (error) {
    console.error("REJECT_TRUCK_SERVICE_JOB_CARD SP error:", error);
    throw error;
  }
};

export const completeTruckServiceJobCardService = async (
  jcNo: string,
  data: TruckServiceCompleteData,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .input("SERVICE_DONE_DATE", sql.DateTime, toDateTime(data.SERVICE_DONE_DATE))
      .input(
        "SERVICE_DONE_ODOMETER",
        sql.Decimal(18, 2),
        toDecimal(data.SERVICE_DONE_ODOMETER)
      )
      .input("WORK_DONE", sql.VarChar(2000), data.WORK_DONE || null)
      .input("SERVICED_BY_EMP_ID", sql.Int, toInt(data.SERVICED_BY_EMP_ID))
      .input("SERVICE_COST", sql.Decimal(18, 2), toDecimal(data.SERVICE_COST))
      .input(
        "NEXT_SERVICE_DUE_KM",
        sql.Decimal(18, 2),
        toDecimal(data.NEXT_SERVICE_DUE_KM)
      )
      .input(
        "NEXT_SERVICE_DUE_DATE",
        sql.DateTime,
        toDateTime(data.NEXT_SERVICE_DUE_DATE)
      )
      .input("SERVICE_REMARKS", sql.VarChar(1000), data.SERVICE_REMARKS || null)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.COMPLETE_TRUCK_SERVICE_JOB_CARD");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to complete service"
    );

    return { message: message || "Service completed successfully" };
  } catch (error) {
    console.error("COMPLETE_TRUCK_SERVICE_JOB_CARD SP error:", error);
    throw error;
  }
};

/* Trucks for the service form, with the driver resolved from the active
   Driver-Truck Master Mapping and the latest trip odometer for convenience. */
export const getTruckServiceTruckOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool.request().query(`
      SELECT
          T.TRUCK_ID,
          T.TRUCK_NO,
          T.TRUCK_TYPE_ID,
          TT.TRUCK_TYPE_NAME,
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
          END AS DRIVER_PHONE,
          L.LAST_ODOMETER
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
      LEFT JOIN VMaster.TBL_TRUCK_TYPE_MASTER TT
          ON TT.TRUCK_TYPE_ID = T.TRUCK_TYPE_ID
      OUTER APPLY (
          SELECT TOP 1
                 COALESCE(IN_ODOMETER, OUT_ODOMETER) AS LAST_ODOMETER
          FROM VMaster.TBL_TRUCK_TRIP_HDR TH
          WHERE TH.TRUCK_ID = T.TRUCK_ID
            AND COALESCE(TH.IN_ODOMETER, TH.OUT_ODOMETER) IS NOT NULL
          ORDER BY TH.TRIP_DATE DESC, TH.SNO DESC
      ) L
      WHERE UPPER(ISNULL(T.STATUS_MASTER, '')) <> 'IN'
      ORDER BY T.TRUCK_NO;
    `);

    return (result.recordset || []).map((row: any) => ({
      TRUCK_ID: row.TRUCK_ID,
      TRUCK_NO: row.TRUCK_NO,
      TRUCK_TYPE_ID: row.TRUCK_TYPE_ID,
      TRUCK_TYPE_NAME: row.TRUCK_TYPE_NAME,
      DRIVER_EMP_ID: row.DRIVER_EMP_ID,
      DRIVER_NAME: row.DRIVER_NAME,
      DRIVER_PHONE: row.DRIVER_PHONE,
      LAST_ODOMETER: row.LAST_ODOMETER,
    }));
  } catch (error) {
    console.error("Truck service truck options query error:", error);
    throw error;
  }
};

export const getTruckServiceProductOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const result = await pool.request().query(`
    SELECT
        P.PRODUCT_ID,
        P.PRODUCT_NAME,
        P.TBS_PRODUCT_NAME AS PRODUCT_CODE,
        U.UOM_NAME AS UNIT,
        S.AVAILABLE_STOCK,
        P.PRODUCTION_COST AS ESTIMATED_PRICE
    FROM VMaster.TBL_PRODUCT_MASTER P
    LEFT JOIN VMaster.TBL_UOM_MASTER U
        ON U.UOM_ID = P.UOM_ID
    OUTER APPLY (
        SELECT SUM(ISNULL(OS.QTY, 0)) AS AVAILABLE_STOCK
        FROM VMaster.TBL_PRODUCT_OPENING_STOCK OS
        WHERE OS.PRODUCT_ID = P.PRODUCT_ID
    ) S
    WHERE UPPER(ISNULL(P.STATUS_MASTER, 'AC')) <> 'IN'
    ORDER BY P.PRODUCT_NAME;
  `);

  return result.recordset || [];
};

export const getTruckServiceEmployeeOptionsService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const result = await pool.request().query(`
    SELECT
        EMP_ID,
        LTRIM(RTRIM(
            ISNULL(INT_TITLES + ' ', '') +
            ISNULL(FIRST_NAME + ' ', '') +
            ISNULL(MIDDLE_NAME + ' ', '') +
            ISNULL(LAST_NAME, '')
        )) AS EMP_NAME
    FROM VPayEntries.NEW_EMPLOYEE_DATABASE
    WHERE UPPER(ISNULL(STATUS_MASTER, 'AC')) <> 'IN'
    ORDER BY EMP_ID;
  `);

  return (result.recordset || []).map((row: any) => ({
    EMP_ID: row.EMP_ID,
    EMP_NAME:
      String(row.EMP_NAME || "").trim() || `EMP ${row.EMP_ID ?? ""}`.trim(),
  }));
};

export const getTruckServiceTypesService = async () => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const result = await pool.request().query(`
    SELECT SERVICE_TYPE_ID, SERVICE_TYPE_NAME
    FROM VMaster.TBL_TRUCK_SERVICE_TYPE_MASTER
    WHERE UPPER(ISNULL(STATUS_MASTER, 'AC')) <> 'IN'
    ORDER BY SERVICE_TYPE_NAME;
  `);

  return result.recordset || [];
};

export const getTruckServiceInstalledProductsService = async (
  truckId?: number | string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("TRUCK_ID", sql.Int, toInt(truckId))
      .execute("VMaster.SHOW_TRUCK_INSTALLED_PRODUCTS");

    return result.recordset || [];
  } catch (error) {
    console.error("SHOW_TRUCK_INSTALLED_PRODUCTS SP error:", error);
    throw error;
  }
};

/* ------------------------------------------------------------------ */
/* Before / After Service Photos                                       */
/* ------------------------------------------------------------------ */

export interface TruckServiceJobCardPhotoData {
  SNO?: number;
  JC_NO?: string;
  PHOTO_TYPE?: string | null;
  FILE_NAME?: string | null;
  CONTENT_TYPE?: string | null;
  CONTENT_DATA?: string | Buffer | null;
  REMARKS?: string | null;
  USER?: string;
  MAC_ADDRESS?: string;
}

const toBase64 = (value: any): string | null => {
  if (value === undefined || value === null) return null;
  if (Buffer.isBuffer(value)) return value.toString("base64");
  if (typeof value === "string") return value;
  return null;
};

export const getTruckServiceJobCardPhotosService = async (jcNo: string) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), jcNo)
      .execute("VMaster.SHOW_TRUCK_SERVICE_JOB_CARD_PHOTOS");

    return (result.recordset || []).map((row: any) => ({
      ...row,
      id: row.SNO,
    }));
  } catch (error) {
    console.error("SHOW_TRUCK_SERVICE_JOB_CARD_PHOTOS SP error:", error);
    throw error;
  }
};

export const getTruckServiceJobCardPhotoService = async (sno: number) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("SNO", sql.Int, sno)
      .execute("VMaster.GET_TRUCK_SERVICE_JOB_CARD_PHOTO");

    const row = result.recordset?.[0] || null;
    if (!row) return null;
    return {
      ...row,
      id: row.SNO,
      CONTENT_DATA: toBase64(row.CONTENT_DATA),
    };
  } catch (error) {
    console.error("GET_TRUCK_SERVICE_JOB_CARD_PHOTO SP error:", error);
    throw error;
  }
};

export const saveTruckServiceJobCardPhotoService = async (
  data: TruckServiceJobCardPhotoData
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("JC_NO", sql.VarChar(50), data.JC_NO || null)
      .input("PHOTO_TYPE", sql.VarChar(10), data.PHOTO_TYPE || null)
      .input("FILE_NAME", sql.VarChar(255), data.FILE_NAME || null)
      .input("CONTENT_TYPE", sql.VarChar(100), data.CONTENT_TYPE || null)
      .input(
        "CONTENT_DATA",
        sql.VarBinary(sql.MAX),
        typeof data.CONTENT_DATA === "string" && data.CONTENT_DATA !== ""
          ? Buffer.from(data.CONTENT_DATA, "base64")
          : (data.CONTENT_DATA ?? null)
      )
      .input("REMARKS", sql.VarChar(200), data.REMARKS || null)
      .input("USER", sql.VarChar(50), data.USER || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), data.MAC_ADDRESS || "WEB")
      .execute("VMaster.SAVE_TRUCK_SERVICE_JOB_CARD_PHOTO");

    const { message, data: savedId } = parseSprocResult(
      pickResultRow(result),
      "Failed to upload photo"
    );

    return {
      message: message || "Photo uploaded successfully",
      SNO: savedId,
    };
  } catch (error) {
    console.error("SAVE_TRUCK_SERVICE_JOB_CARD_PHOTO SP error:", error);
    throw error;
  }
};

export const deleteTruckServiceJobCardPhotoService = async (
  sno: number,
  user: string,
  macAddress: string
) => {
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  try {
    const result = await pool
      .request()
      .input("SNO", sql.Int, sno)
      .input("USER", sql.VarChar(50), user || "Admin")
      .input("MAC_ADDRESS", sql.VarChar(50), macAddress || "WEB")
      .execute("VMaster.DELETE_TRUCK_SERVICE_JOB_CARD_PHOTO");

    const { message } = parseSprocResult(
      pickResultRow(result),
      "Failed to delete photo"
    );

    return { message: message || "Photo removed successfully" };
  } catch (error) {
    console.error("DELETE_TRUCK_SERVICE_JOB_CARD_PHOTO SP error:", error);
    throw error;
  }
};
