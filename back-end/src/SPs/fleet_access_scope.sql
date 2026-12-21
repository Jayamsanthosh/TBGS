/* =====================================================================
   fleet_access_scope.sql
   ---------------------------------------------------------------------
   1. Row-level scope for the fleet screens.  Outside the transport office
      (Admin / Manager / super Admin) a login only ever sees the work
      assigned to its own employee id.  Each SHOW / GET procedure takes an
      optional @EMP_ID: NULL means "no restriction" and is what the transport
      office sends, so managers keep the whole fleet view.
   2. Driver role (ROLE_ID 13) permission seeds for the operational Fleet &
      Logistics screens, so a driver login can open the job list, the trip
      log, Refill Fuel and Truck Service.
   ---------------------------------------------------------------------
   Safe to re-run: procedures use CREATE OR ALTER and the role links are
   guarded by (role, link).
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ===================== 1. TRUCK SERVICE (SHOW) ====================== */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_SERVICE_JOB_CARDS]
    @STATUS    VARCHAR(20)  = NULL,
    @TRUCK_ID  INT          = NULL,
    @FROM_DATE DATETIME     = NULL,
    @TO_DATE   DATETIME     = NULL,
    @SEARCH    VARCHAR(200) = NULL,
    /* Employee scope: NULL = every job card, otherwise the cards raised by /
       for that employee or for a truck mapped to them. */
    @EMP_ID    INT          = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        H.SNO,
        H.JC_NO,
        H.JC_DATE,
        H.REPORTED_TIME,
        H.TRUCK_ID,
        T.TRUCK_NO,
        TT.TRUCK_TYPE_NAME,
        H.DRIVER_EMP_ID,
        COALESCE(D.DRIVER_FULL_NAME, H.DRIVER_NAME, T.DRIVER_NAME) AS DRIVER_FULL_NAME,
        H.DRIVER_NAME,
        H.DRIVER_PHONE,
        H.ODOMETER,
        H.SERVICE_TYPE_ID,
        ST.SERVICE_TYPE_NAME,
        H.PROBLEM,
        H.REMARKS,
        H.STATUS_ENTRY,
        H.JOB_CARD_STATUS,
        H.SECTION_HEAD_RESPONSE_PERSON_EMP_ID,
        H.SECTION_HEAD_RESPONSE_DATE,
        H.SECTION_HEAD_RESPONSE_STATUS,
        H.SECTION_HEAD_RESPONSE_REMARKS,
        H.FINAL_RESPONSE_PERSON,
        H.FINAL_RESPONSE_DATE,
        H.FINAL_RESPONSE_STATUS,
        H.FINAL_RESPONSE_REMARKS,
        H.SUBMITTED_BY,
        H.SUBMITTED_DATE,
        H.SERVICE_DONE_DATE,
        H.SERVICE_DONE_ODOMETER,
        H.WORK_DONE,
        H.SERVICED_BY_EMP_ID,
        LTRIM(RTRIM(
            ISNULL(SE.INT_TITLES + ' ', '') +
            ISNULL(SE.FIRST_NAME + ' ', '') +
            ISNULL(SE.MIDDLE_NAME + ' ', '') +
            ISNULL(SE.LAST_NAME, '')
        )) AS SERVICED_BY_NAME,
        H.SERVICE_COST,
        H.NEXT_SERVICE_DUE_KM,
        H.NEXT_SERVICE_DUE_DATE,
        H.SERVICE_REMARKS,
        H.SERVICE_PRIORITY_ID,
        H.EXPECTED_COMPLETION_DATE,
        H.CURRENT_FUEL_LEVEL,
        H.INSPECTION_ENGINE_CONDITION,
        H.INSPECTION_BRAKE_CONDITION,
        H.INSPECTION_TYRE_CONDITION,
        H.INSPECTION_BATTERY_CONDITION,
        H.INSPECTION_CLUTCH_CONDITION,
        H.INSPECTION_GEARBOX_CONDITION,
        H.INSPECTION_SUSPENSION_CONDITION,
        H.INSPECTION_LIGHTS_CONDITION,
        H.INSPECTION_OIL_LEVEL,
        H.INSPECTION_COOLANT_LEVEL,
        H.INSPECTION_REMARKS,
        H.INSPECTION_CONDITION,
        H.WORK_CATEGORY,
        H.WORK_DESCRIPTION,
        H.WORK_MECHANIC,
        H.LABOUR_HOURS,
        H.WORK_REMARKS,
        H.SERVICE_REPLACED_PARTS,
        H.TOTAL_SPARE_PARTS_COST,
        H.OTHER_CHARGES,
        H.FINAL_INSPECTION_REMARKS,
        H.CREATED_BY,
        H.CREATED_DATE,
        H.MODIFIED_BY,
        H.MODIFIED_DATE,
        (SELECT COUNT(1) FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] D1
          WHERE D1.JC_NO = H.JC_NO) AS PRODUCT_LINE_COUNT
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] H
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr] T
        ON T.TRUCK_ID = H.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR] D
        ON D.DRIVER_EMP_ID = H.DRIVER_EMP_ID
    LEFT JOIN [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] ST
        ON ST.SERVICE_TYPE_ID = H.SERVICE_TYPE_ID
    LEFT JOIN [VMaster].[TBL_TRUCK_TYPE_MASTER] TT
        ON TT.TRUCK_TYPE_ID = T.TRUCK_TYPE_ID
    LEFT JOIN [VPayEntries].[NEW_EMPLOYEE_DATABASE] SE
        ON SE.EMP_ID = H.SERVICED_BY_EMP_ID
    WHERE (@STATUS IS NULL OR @STATUS = '' OR @STATUS = 'ALL' OR H.STATUS_ENTRY = @STATUS)
      AND (@TRUCK_ID IS NULL OR H.TRUCK_ID = @TRUCK_ID)
      AND (@FROM_DATE IS NULL OR H.JC_DATE >= @FROM_DATE)
      AND (@TO_DATE IS NULL OR H.JC_DATE < DATEADD(DAY, 1, @TO_DATE))
      AND (@SEARCH IS NULL OR @SEARCH = ''
           OR H.JC_NO LIKE '%' + @SEARCH + '%'
           OR T.TRUCK_NO LIKE '%' + @SEARCH + '%'
           OR COALESCE(D.DRIVER_FULL_NAME, H.DRIVER_NAME) LIKE '%' + @SEARCH + '%'
           OR H.PROBLEM LIKE '%' + @SEARCH + '%')
      AND (
            @EMP_ID IS NULL
            OR H.DRIVER_EMP_ID = @EMP_ID
            OR H.SERVICED_BY_EMP_ID = @EMP_ID
            OR EXISTS (
                SELECT 1 FROM [VMaster].[TBL_DRIVER_TRUCK_MASTER_MAPPING] MM
                WHERE MM.TRUCK_ID = H.TRUCK_ID
                  AND MM.DRIVER_EMP_ID = @EMP_ID
                  AND UPPER(ISNULL(MM.STATUS_MASTER, '')) = 'AC'
            )
          )
    ORDER BY H.JC_DATE DESC, H.SNO DESC;
END
GO

/* ====================== 2. TRUCK SERVICE (GET) ====================== */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_SERVICE_JOB_CARD_HDR]
    @JC_NO  VARCHAR(50),
    @EMP_ID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        H.SNO,
        H.JC_NO,
        H.JC_DATE,
        H.REPORTED_TIME,
        H.TRUCK_ID,
        T.TRUCK_NO,
        TT.TRUCK_TYPE_NAME,
        H.DRIVER_EMP_ID,
        COALESCE(D.DRIVER_FULL_NAME, H.DRIVER_NAME, T.DRIVER_NAME) AS DRIVER_FULL_NAME,
        H.DRIVER_NAME,
        H.DRIVER_PHONE,
        H.ODOMETER,
        H.SERVICE_TYPE_ID,
        ST.SERVICE_TYPE_NAME,
        H.PROBLEM,
        H.REMARKS,
        H.STATUS_ENTRY,
        H.JOB_CARD_STATUS,
        H.SECTION_HEAD_RESPONSE_PERSON_EMP_ID,
        H.SECTION_HEAD_RESPONSE_DATE,
        H.SECTION_HEAD_RESPONSE_STATUS,
        H.SECTION_HEAD_RESPONSE_REMARKS,
        H.FINAL_RESPONSE_PERSON,
        H.FINAL_RESPONSE_DATE,
        H.FINAL_RESPONSE_STATUS,
        H.FINAL_RESPONSE_REMARKS,
        H.SUBMITTED_BY,
        H.SUBMITTED_DATE,
        H.SERVICE_DONE_DATE,
        H.SERVICE_DONE_ODOMETER,
        H.WORK_DONE,
        H.SERVICED_BY_EMP_ID,
        LTRIM(RTRIM(
            ISNULL(SE.INT_TITLES + ' ', '') +
            ISNULL(SE.FIRST_NAME + ' ', '') +
            ISNULL(SE.MIDDLE_NAME + ' ', '') +
            ISNULL(SE.LAST_NAME, '')
        )) AS SERVICED_BY_NAME,
        H.SERVICE_COST,
        H.NEXT_SERVICE_DUE_KM,
        H.NEXT_SERVICE_DUE_DATE,
        H.SERVICE_REMARKS,
        H.SERVICE_PRIORITY_ID,
        H.EXPECTED_COMPLETION_DATE,
        H.CURRENT_FUEL_LEVEL,
        H.INSPECTION_ENGINE_CONDITION,
        H.INSPECTION_BRAKE_CONDITION,
        H.INSPECTION_TYRE_CONDITION,
        H.INSPECTION_BATTERY_CONDITION,
        H.INSPECTION_CLUTCH_CONDITION,
        H.INSPECTION_GEARBOX_CONDITION,
        H.INSPECTION_SUSPENSION_CONDITION,
        H.INSPECTION_LIGHTS_CONDITION,
        H.INSPECTION_OIL_LEVEL,
        H.INSPECTION_COOLANT_LEVEL,
        H.INSPECTION_REMARKS,
        H.INSPECTION_CONDITION,
        H.WORK_CATEGORY,
        H.WORK_DESCRIPTION,
        H.WORK_MECHANIC,
        H.LABOUR_HOURS,
        H.WORK_REMARKS,
        H.SERVICE_REPLACED_PARTS,
        H.TOTAL_SPARE_PARTS_COST,
        H.OTHER_CHARGES,
        H.FINAL_INSPECTION_REMARKS,
        H.LINK_ID,
        H.CREATED_BY,
        H.CREATED_DATE,
        H.MODIFIED_BY,
        H.MODIFIED_DATE
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] H
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr] T
        ON T.TRUCK_ID = H.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR] D
        ON D.DRIVER_EMP_ID = H.DRIVER_EMP_ID
    LEFT JOIN [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] ST
        ON ST.SERVICE_TYPE_ID = H.SERVICE_TYPE_ID
    LEFT JOIN [VMaster].[TBL_TRUCK_TYPE_MASTER] TT
        ON TT.TRUCK_TYPE_ID = T.TRUCK_TYPE_ID
    LEFT JOIN [VPayEntries].[NEW_EMPLOYEE_DATABASE] SE
        ON SE.EMP_ID = H.SERVICED_BY_EMP_ID
    WHERE H.JC_NO = @JC_NO
      AND (
            @EMP_ID IS NULL
            OR H.DRIVER_EMP_ID = @EMP_ID
            OR H.SERVICED_BY_EMP_ID = @EMP_ID
            OR EXISTS (
                SELECT 1 FROM [VMaster].[TBL_DRIVER_TRUCK_MASTER_MAPPING] MM
                WHERE MM.TRUCK_ID = H.TRUCK_ID
                  AND MM.DRIVER_EMP_ID = @EMP_ID
                  AND UPPER(ISNULL(MM.STATUS_MASTER, '')) = 'AC'
            )
          );
END
GO

/* ================= 3. DRIVER ROLE (13) LINK SEEDS ==================== */
/* Operational Fleet & Logistics screens only.  Master/configuration pages
   stay with the transport office - a driver has no business editing the
   truck, driver or price masters, and those tables are not row-scoped. */
DECLARE @LINKS TABLE (LINK_ID INT);
INSERT INTO @LINKS (LINK_ID) VALUES (296), (293), (295), (294);

INSERT INTO [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    (ROLE_ID_ROLE_TO_LINK, LINK_ID_ROLE_TO_LINK, STATUS_ROLE_TO_LINK,
     CREATED_USER_ROLE_TO_LINK, CREATED_DATE_ROLE_TO_LINK, CREATED_MAC_ADDR_ROLE_TO_LINK)
SELECT 13, L.LINK_ID, 'AC', 'System', GETDATE(), 'WEB'
FROM @LINKS L
WHERE NOT EXISTS (
    SELECT 1 FROM [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE] R
    WHERE R.ROLE_ID_ROLE_TO_LINK = 13 AND R.LINK_ID_ROLE_TO_LINK = L.LINK_ID
);
GO
