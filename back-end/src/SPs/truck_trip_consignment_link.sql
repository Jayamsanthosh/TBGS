/* =====================================================================
   truck_trip_consignment_link.sql
   Links Truck Trip Log to Consignment Work.
   ---------------------------------------------------------------------
   - Adds VMaster.TBL_TRUCK_TRIP_HDR.CONSIGNMENT_NO (nullable, unique when
     present -> one trip per consignment).
   - Redefines the trip SPs so the consignment number is saved, shown and
     validated, and so the consignment status is synced from the trip:
        OUT time + odometer saved  -> consignment Dispatched (DP)
        Inward submitted (CL)      -> consignment Delivered  (DL)
        Draft trip deleted         -> consignment back to Draft (DR)
   Run after logestic.sql and consignment_work.sql.
   Safe to re-run.
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ---------------------- 1. COLUMN / KEY / INDEX -------------------- */
IF COL_LENGTH('VMaster.TBL_TRUCK_TRIP_HDR', 'CONSIGNMENT_NO') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_TRIP_HDR] ADD CONSIGNMENT_NO VARCHAR(50) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_TRUCK_TRIP_HDR_CONSIGNMENT')
    ALTER TABLE [VMaster].[TBL_TRUCK_TRIP_HDR]
        ADD CONSTRAINT FK_TRUCK_TRIP_HDR_CONSIGNMENT
        FOREIGN KEY (CONSIGNMENT_NO)
        REFERENCES [VMaster].[TBL_CONSIGNMENT_HDR] (CONSIGNMENT_NO);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_TRIP_HDR')
      AND name = 'UX_TRUCK_TRIP_HDR_CONSIGNMENT'
)
    CREATE UNIQUE INDEX UX_TRUCK_TRIP_HDR_CONSIGNMENT
        ON [VMaster].[TBL_TRUCK_TRIP_HDR] (CONSIGNMENT_NO)
        WHERE CONSIGNMENT_NO IS NOT NULL;
GO

/* ============================== 2. SHOW ============================ */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_TRIP]
    @STATUS    VARCHAR(20) = NULL,
    @TRUCK_ID  INT         = NULL,
    @FROM_DATE DATETIME    = NULL,
    @TO_DATE   DATETIME    = NULL,
    /* Employee scope: NULL = every trip, otherwise only the trips driven by
       that employee or booked against a consignment assigned to them. */
    @EMP_ID    INT         = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        H.SNO,
        H.TRIP_NO,
        H.TRIP_DATE,
        H.TRUCK_ID,
        T.TRUCK_NO,
        H.DRIVER_EMP_ID,
        COALESCE(D.DRIVER_FULL_NAME, H.DRIVER_NAME, T.DRIVER_NAME) AS DRIVER_FULL_NAME,
        H.DRIVER_NAME,
        H.DRIVER_PHONE,
        H.TRIP_TEMPLATE_ID,
        TT.TRIP_TEMPLATE_NAME,
        H.FROM_LOCATION_ID,
        FL.LOCATION_NAME AS FROM_LOCATION_NAME,
        H.TO_LOCATION_ID,
        TL.LOCATION_NAME AS TO_LOCATION_NAME,
        H.DESTINATION,
        H.PURPOSE,
        H.CONSIGNMENT_NO,
        CNG.CUSTOMER_BP_ID,
        CBP.BP_NAME AS CUSTOMER_NAME,
        (SELECT COUNT(1) FROM [VMaster].[TBL_CONSIGNMENT_STOP] CS1
         WHERE CS1.CONSIGNMENT_NO = H.CONSIGNMENT_NO) AS CONSIGNMENT_STOP_COUNT,
        STUFF((
            SELECT ', ' + CBP2.BP_NAME
            FROM [VMaster].[TBL_CONSIGNMENT_STOP] CS2
            INNER JOIN [VMaster].[TBL_BUSINESS_PARTNER_MASTER] CBP2 ON CBP2.BP_ID = CS2.CUSTOMER_BP_ID
            WHERE CS2.CONSIGNMENT_NO = H.CONSIGNMENT_NO
            GROUP BY CBP2.BP_NAME
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS CONSIGNMENT_CUSTOMER_LIST,
        CNG.CONSIGNEE_NAME,
        CNG.CONSIGNEE_PHONE,
        CNG.EXPECTED_DELIVERY,
        CNG.STATUS_ENTRY AS CONSIGNMENT_STATUS,
        H.OUT_TIME,
        H.OUT_ODOMETER,
        H.OUT_FUEL_LEVEL,
        H.IN_TIME,
        H.IN_ODOMETER,
        H.IN_FUEL_LEVEL,
        H.TOTAL_KM,
        H.STATUS_ID,
        S.STATUS_NAME,
        H.STATUS_ENTRY,
        H.REMARKS,
        (SELECT COUNT(1) FROM [VMaster].[TBL_TRUCK_TRIP_DTL] D1
         WHERE D1.TRIP_NO = H.TRIP_NO AND D1.MOVEMENT_TYPE = 'OUT') AS OUT_LINE_COUNT,
        (SELECT COUNT(1) FROM [VMaster].[TBL_TRUCK_TRIP_DTL] D2
         WHERE D2.TRIP_NO = H.TRIP_NO AND D2.MOVEMENT_TYPE = 'IN')  AS IN_LINE_COUNT,
        H.CREATED_BY,
        H.CREATED_DATE,
        H.MODIFIED_BY,
        H.MODIFIED_DATE
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR] H
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr]      T  ON T.TRUCK_ID = H.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR]     D  ON D.DRIVER_EMP_ID = H.DRIVER_EMP_ID
    LEFT JOIN [VMaster].[TBL_TRIP_TEMPLATE_MASTER]  TT ON TT.TRIP_TEMPLATE_ID = H.TRIP_TEMPLATE_ID
    LEFT JOIN [VMaster].[TBL_LOCATION_MASTER]       FL ON FL.LOCATION_ID = H.FROM_LOCATION_ID
    LEFT JOIN [VMaster].[TBL_LOCATION_MASTER]       TL ON TL.LOCATION_ID = H.TO_LOCATION_ID
    LEFT JOIN [VMaster].[TBL_STATUS_MASTER]         S  ON S.STATUS_ID = H.STATUS_ID
    LEFT JOIN [VMaster].[TBL_CONSIGNMENT_HDR]       CNG ON CNG.CONSIGNMENT_NO = H.CONSIGNMENT_NO
    LEFT JOIN [VMaster].[TBL_BUSINESS_PARTNER_MASTER] CBP ON CBP.BP_ID = CNG.CUSTOMER_BP_ID
    WHERE (
            @STATUS IS NULL OR LTRIM(RTRIM(@STATUS)) = ''
            OR UPPER(@STATUS) = 'ALL'
            OR (UPPER(@STATUS) = 'CF' AND H.STATUS_ENTRY = 'CF')
            OR (UPPER(@STATUS) = 'CL' AND H.STATUS_ENTRY = 'CL')
          )
      AND (@TRUCK_ID  IS NULL OR H.TRUCK_ID = @TRUCK_ID)
      AND (@FROM_DATE IS NULL OR H.TRIP_DATE >= @FROM_DATE)
      AND (@TO_DATE   IS NULL OR H.TRIP_DATE < DATEADD(DAY, 1, @TO_DATE))
      AND (
            @EMP_ID IS NULL
            OR H.DRIVER_EMP_ID = @EMP_ID
            OR EXISTS (
                SELECT 1 FROM [VMaster].[TBL_CONSIGNMENT_HDR] C
                WHERE C.CONSIGNMENT_NO = H.CONSIGNMENT_NO
                  AND (C.DRIVER_EMP_ID = @EMP_ID OR C.ASSIGNED_EMP_ID = @EMP_ID)
            )
          )
    ORDER BY H.TRIP_DATE DESC, H.SNO DESC;
END
GO

/* ============================ 3. GET HDR =========================== */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_TRIP_HDR]
    @TRIP_NO VARCHAR(50),
    @EMP_ID  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        H.SNO,
        H.TRIP_NO,
        H.TRIP_DATE,
        H.TRUCK_ID,
        T.TRUCK_NO,
        H.DRIVER_EMP_ID,
        COALESCE(D.DRIVER_FULL_NAME, H.DRIVER_NAME, T.DRIVER_NAME) AS DRIVER_FULL_NAME,
        H.DRIVER_NAME,
        H.DRIVER_PHONE,
        H.TRIP_TEMPLATE_ID,
        TT.TRIP_TEMPLATE_NAME,
        H.FROM_LOCATION_ID,
        FL.LOCATION_NAME AS FROM_LOCATION_NAME,
        H.TO_LOCATION_ID,
        TL.LOCATION_NAME AS TO_LOCATION_NAME,
        H.DESTINATION,
        H.PURPOSE,
        H.CONSIGNMENT_NO,
        CNG.CUSTOMER_BP_ID,
        CBP.BP_NAME AS CUSTOMER_NAME,
        (SELECT COUNT(1) FROM [VMaster].[TBL_CONSIGNMENT_STOP] CS1
         WHERE CS1.CONSIGNMENT_NO = H.CONSIGNMENT_NO) AS CONSIGNMENT_STOP_COUNT,
        STUFF((
            SELECT ', ' + CBP2.BP_NAME
            FROM [VMaster].[TBL_CONSIGNMENT_STOP] CS2
            INNER JOIN [VMaster].[TBL_BUSINESS_PARTNER_MASTER] CBP2 ON CBP2.BP_ID = CS2.CUSTOMER_BP_ID
            WHERE CS2.CONSIGNMENT_NO = H.CONSIGNMENT_NO
            GROUP BY CBP2.BP_NAME
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS CONSIGNMENT_CUSTOMER_LIST,
        CNG.CONSIGNEE_NAME,
        CNG.CONSIGNEE_PHONE,
        CNG.CONSIGNEE_ADDRESS,
        CNG.EXPECTED_DELIVERY,
        CNG.STATUS_ENTRY AS CONSIGNMENT_STATUS,
        H.OUT_TIME,
        H.OUT_ODOMETER,
        H.OUT_FUEL_LEVEL,
        H.IN_TIME,
        H.IN_ODOMETER,
        H.IN_FUEL_LEVEL,
        H.TOTAL_KM,
        H.STATUS_ID,
        S.STATUS_NAME,
        H.STATUS_ENTRY,
        H.REMARKS,
        H.LINK_ID,
        H.CREATED_BY,
        H.CREATED_DATE,
        H.MODIFIED_BY,
        H.MODIFIED_DATE
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR] H
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr]      T  ON T.TRUCK_ID = H.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR]     D  ON D.DRIVER_EMP_ID = H.DRIVER_EMP_ID
    LEFT JOIN [VMaster].[TBL_TRIP_TEMPLATE_MASTER]  TT ON TT.TRIP_TEMPLATE_ID = H.TRIP_TEMPLATE_ID
    LEFT JOIN [VMaster].[TBL_LOCATION_MASTER]       FL ON FL.LOCATION_ID = H.FROM_LOCATION_ID
    LEFT JOIN [VMaster].[TBL_LOCATION_MASTER]       TL ON TL.LOCATION_ID = H.TO_LOCATION_ID
    LEFT JOIN [VMaster].[TBL_STATUS_MASTER]         S  ON S.STATUS_ID = H.STATUS_ID
    LEFT JOIN [VMaster].[TBL_CONSIGNMENT_HDR]       CNG ON CNG.CONSIGNMENT_NO = H.CONSIGNMENT_NO
    LEFT JOIN [VMaster].[TBL_BUSINESS_PARTNER_MASTER] CBP ON CBP.BP_ID = CNG.CUSTOMER_BP_ID
    WHERE H.TRIP_NO = @TRIP_NO
      AND (
            @EMP_ID IS NULL
            OR H.DRIVER_EMP_ID = @EMP_ID
            OR EXISTS (
                SELECT 1 FROM [VMaster].[TBL_CONSIGNMENT_HDR] C
                WHERE C.CONSIGNMENT_NO = H.CONSIGNMENT_NO
                  AND (C.DRIVER_EMP_ID = @EMP_ID OR C.ASSIGNED_EMP_ID = @EMP_ID)
            )
          );
END
GO

/* ========================== 4. SAVE HEADER ========================= */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_TRUCK_TRIP_HDR]
(
    @TRIP_NO              VARCHAR(50) OUTPUT,
    @TRIP_DATE            DATETIME,
    @TRUCK_ID             INT,
    @DRIVER_EMP_ID        INT           = NULL,
    @DRIVER_NAME          VARCHAR(100)  = NULL,
    @DRIVER_PHONE         VARCHAR(50)   = NULL,
    @TRIP_TEMPLATE_ID     INT           = NULL,
    @FROM_LOCATION_ID     INT           = NULL,
    @TO_LOCATION_ID       INT           = NULL,
    @DESTINATION          VARCHAR(200)  = NULL,
    @PURPOSE              VARCHAR(500)  = NULL,
    @CONSIGNMENT_NO       VARCHAR(50)   = NULL,
    @OUT_TIME             DATETIME      = NULL,
    @OUT_ODOMETER         DECIMAL(18,2) = NULL,
    @OUT_FUEL_LEVEL       DECIMAL(5,2)  = NULL,
    @IN_TIME              DATETIME      = NULL,
    @IN_ODOMETER          DECIMAL(18,2) = NULL,
    @IN_FUEL_LEVEL        DECIMAL(5,2)  = NULL,
    @REMARKS              VARCHAR(500)  = NULL,
    @STATUS_ID            INT           = 2,
    @STATUS_ENTRY         VARCHAR(20)   = 'CF',
    @USER                 VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS          VARCHAR(50)   = 'WEB',
    @LINK_ID              INT           = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @OUT_FUEL_LEVEL IS NOT NULL AND (@OUT_FUEL_LEVEL < 0 OR @OUT_FUEL_LEVEL > 100)
    BEGIN
        SELECT 'Error' AS STATUS, 'Out Fuel Level must be between 0 and 100.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_FUEL_LEVEL IS NOT NULL AND (@IN_FUEL_LEVEL < 0 OR @IN_FUEL_LEVEL > 100)
    BEGIN
        SELECT 'Error' AS STATUS, 'In Fuel Level must be between 0 and 100.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_ODOMETER IS NOT NULL AND @OUT_ODOMETER IS NOT NULL AND @IN_ODOMETER < @OUT_ODOMETER
    BEGIN
        SELECT 'Error' AS STATUS, 'In Speedometer reading cannot be less than Out Speedometer reading.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_TIME IS NOT NULL AND @OUT_TIME IS NOT NULL AND @IN_TIME < @OUT_TIME
    BEGIN
        SELECT 'Error' AS STATUS, 'In Time cannot be earlier than Out Time.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @TRIP_NO IS NULL OR LTRIM(RTRIM(@TRIP_NO)) = ''
    BEGIN
        EXEC [VMaster].[SP_GENERATE_TRUCK_TRIP_REF_NO] @TRIP_NO OUTPUT;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Trip No already exists.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @CONSIGNMENT_NO IS NOT NULL AND LTRIM(RTRIM(@CONSIGNMENT_NO)) = ''
        SET @CONSIGNMENT_NO = NULL;

    IF @CONSIGNMENT_NO IS NOT NULL
    BEGIN
        IF NOT EXISTS (
            SELECT 1 FROM [VMaster].[TBL_CONSIGNMENT_HDR]
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO AND STATUS_ENTRY IN ('DR', 'DP')
        )
        BEGIN
            SELECT 'Error' AS STATUS, 'Selected consignment is not available (cancelled or delivered).' AS MESSAGE, '' AS DATA;
            RETURN;
        END

        IF EXISTS (
            SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO AND TRIP_NO <> @TRIP_NO
        )
        BEGIN
            SELECT 'Error' AS STATUS, 'This consignment is already linked to another truck trip.' AS MESSAGE, '' AS DATA;
            RETURN;
        END
    END

    IF EXISTS (
        SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
        WHERE TRUCK_ID = @TRUCK_ID AND STATUS_ENTRY <> 'CL'
          AND (@CONSIGNMENT_NO IS NULL OR CONSIGNMENT_NO <> @CONSIGNMENT_NO)
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'This truck already has an open trip. Close it before starting another.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    INSERT INTO [VMaster].[TBL_TRUCK_TRIP_HDR]
    (
        TRIP_NO, TRIP_DATE, TRUCK_ID, DRIVER_EMP_ID, DRIVER_NAME, DRIVER_PHONE,
        TRIP_TEMPLATE_ID, FROM_LOCATION_ID, TO_LOCATION_ID, DESTINATION, PURPOSE,
        CONSIGNMENT_NO,
        OUT_TIME, OUT_ODOMETER, OUT_FUEL_LEVEL,
        IN_TIME, IN_ODOMETER, IN_FUEL_LEVEL, TOTAL_KM,
        STATUS_ID, STATUS_ENTRY, REMARKS, LINK_ID,
        CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @TRIP_NO, ISNULL(@TRIP_DATE, GETDATE()), @TRUCK_ID, @DRIVER_EMP_ID, @DRIVER_NAME, @DRIVER_PHONE,
        @TRIP_TEMPLATE_ID, @FROM_LOCATION_ID, @TO_LOCATION_ID, @DESTINATION, @PURPOSE,
        @CONSIGNMENT_NO,
        @OUT_TIME, @OUT_ODOMETER, @OUT_FUEL_LEVEL,
        @IN_TIME, @IN_ODOMETER, @IN_FUEL_LEVEL,
        CASE WHEN @IN_ODOMETER IS NOT NULL AND @OUT_ODOMETER IS NOT NULL
             THEN @IN_ODOMETER - @OUT_ODOMETER ELSE NULL END,
        ISNULL(@STATUS_ID, 2), ISNULL(NULLIF(@STATUS_ENTRY, ''), 'CF'), @REMARKS, @LINK_ID,
        @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    IF @CONSIGNMENT_NO IS NOT NULL
        EXEC [VMaster].[SYNC_CONSIGNMENT_FROM_TRIP] @TRIP_NO, @USER, @MAC_ADDRESS;

    SELECT '' AS STATUS, 'Truck trip saved successfully.' AS MESSAGE, @TRIP_NO AS DATA;
END
GO

/* ========================= 5. UPDATE HEADER ======================== */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_TRUCK_TRIP_HDR]
(
    @TRIP_NO              VARCHAR(50),
    @TRIP_DATE            DATETIME,
    @TRUCK_ID             INT,
    @DRIVER_EMP_ID        INT           = NULL,
    @DRIVER_NAME          VARCHAR(100)  = NULL,
    @DRIVER_PHONE         VARCHAR(50)   = NULL,
    @TRIP_TEMPLATE_ID     INT           = NULL,
    @FROM_LOCATION_ID     INT           = NULL,
    @TO_LOCATION_ID       INT           = NULL,
    @DESTINATION          VARCHAR(200)  = NULL,
    @PURPOSE              VARCHAR(500)  = NULL,
    @CONSIGNMENT_NO       VARCHAR(50)   = NULL,
    @OUT_TIME             DATETIME      = NULL,
    @OUT_ODOMETER         DECIMAL(18,2) = NULL,
    @OUT_FUEL_LEVEL       DECIMAL(5,2)  = NULL,
    @IN_TIME              DATETIME      = NULL,
    @IN_ODOMETER          DECIMAL(18,2) = NULL,
    @IN_FUEL_LEVEL        DECIMAL(5,2)  = NULL,
    @REMARKS              VARCHAR(500)  = NULL,
    @USER                 VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS          VARCHAR(50)   = 'WEB',
    @LINK_ID              INT           = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @OLD_CONSIGNMENT_NO VARCHAR(50);

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck trip not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO AND STATUS_ENTRY = 'CL')
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted truck trip cannot be edited.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @OUT_FUEL_LEVEL IS NOT NULL AND (@OUT_FUEL_LEVEL < 0 OR @OUT_FUEL_LEVEL > 100)
    BEGIN
        SELECT 'Error' AS STATUS, 'Out Fuel Level must be between 0 and 100.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_FUEL_LEVEL IS NOT NULL AND (@IN_FUEL_LEVEL < 0 OR @IN_FUEL_LEVEL > 100)
    BEGIN
        SELECT 'Error' AS STATUS, 'In Fuel Level must be between 0 and 100.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_ODOMETER IS NOT NULL AND @OUT_ODOMETER IS NOT NULL AND @IN_ODOMETER < @OUT_ODOMETER
    BEGIN
        SELECT 'Error' AS STATUS, 'In Speedometer reading cannot be less than Out Speedometer reading.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_TIME IS NOT NULL AND @OUT_TIME IS NOT NULL AND @IN_TIME < @OUT_TIME
    BEGIN
        SELECT 'Error' AS STATUS, 'In Time cannot be earlier than Out Time.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @CONSIGNMENT_NO IS NOT NULL AND LTRIM(RTRIM(@CONSIGNMENT_NO)) = ''
        SET @CONSIGNMENT_NO = NULL;

    SELECT @OLD_CONSIGNMENT_NO = CONSIGNMENT_NO
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
    WHERE TRIP_NO = @TRIP_NO;

    /* The outward lines were prefilled from the consignment, so changing it
       after the truck has left would leave the wrong goods on the trip. */
    IF ISNULL(@CONSIGNMENT_NO, '') <> ISNULL(@OLD_CONSIGNMENT_NO, '')
       AND EXISTS (
            SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
            WHERE TRIP_NO = @TRIP_NO
              AND (OUT_TIME IS NOT NULL OR OUT_ODOMETER IS NOT NULL)
       )
    BEGIN
        SELECT 'Error' AS STATUS, 'The consignment cannot be changed after the outward movement is saved.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @CONSIGNMENT_NO IS NOT NULL
    BEGIN
        IF NOT EXISTS (
            SELECT 1 FROM [VMaster].[TBL_CONSIGNMENT_HDR]
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO AND STATUS_ENTRY IN ('DR', 'DP')
        )
        BEGIN
            SELECT 'Error' AS STATUS, 'Selected consignment is not available (cancelled or delivered).' AS MESSAGE, '' AS DATA;
            RETURN;
        END

        IF EXISTS (
            SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO AND TRIP_NO <> @TRIP_NO
        )
        BEGIN
            SELECT 'Error' AS STATUS, 'This consignment is already linked to another truck trip.' AS MESSAGE, '' AS DATA;
            RETURN;
        END
    END

    /* One open trip per truck, exactly as enforced when a trip is created. */
    IF EXISTS (
        SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
        WHERE TRUCK_ID = @TRUCK_ID AND STATUS_ENTRY <> 'CL' AND TRIP_NO <> @TRIP_NO
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'This truck already has an open trip. Close it before starting another.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_TRIP_HDR]
    SET TRIP_DATE            = ISNULL(@TRIP_DATE, TRIP_DATE),
        TRUCK_ID             = @TRUCK_ID,
        DRIVER_EMP_ID        = @DRIVER_EMP_ID,
        DRIVER_NAME          = @DRIVER_NAME,
        DRIVER_PHONE         = @DRIVER_PHONE,
        TRIP_TEMPLATE_ID     = @TRIP_TEMPLATE_ID,
        FROM_LOCATION_ID     = @FROM_LOCATION_ID,
        TO_LOCATION_ID       = @TO_LOCATION_ID,
        DESTINATION          = @DESTINATION,
        PURPOSE              = @PURPOSE,
        CONSIGNMENT_NO       = @CONSIGNMENT_NO,
        OUT_TIME             = @OUT_TIME,
        OUT_ODOMETER         = @OUT_ODOMETER,
        OUT_FUEL_LEVEL       = @OUT_FUEL_LEVEL,
        IN_TIME              = @IN_TIME,
        IN_ODOMETER          = @IN_ODOMETER,
        IN_FUEL_LEVEL        = @IN_FUEL_LEVEL,
        TOTAL_KM             = CASE WHEN @IN_ODOMETER IS NOT NULL AND @OUT_ODOMETER IS NOT NULL
                                    THEN @IN_ODOMETER - @OUT_ODOMETER ELSE NULL END,
        REMARKS              = @REMARKS,
        LINK_ID              = @LINK_ID,
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE TRIP_NO = @TRIP_NO;

    /* Changing the linked consignment releases the old job back to Draft. */
    IF @OLD_CONSIGNMENT_NO IS NOT NULL
       AND (@CONSIGNMENT_NO IS NULL OR @CONSIGNMENT_NO <> @OLD_CONSIGNMENT_NO)
    BEGIN
        UPDATE [VMaster].[TBL_CONSIGNMENT_HDR]
        SET STATUS_ENTRY         = CASE WHEN STATUS_ENTRY = 'CN' THEN 'CN' ELSE 'DR' END,
            ACTUAL_DEPARTURE     = NULL,
            START_ODOMETER       = NULL,
            OUT_FUEL_LEVEL       = NULL,
            ACTUAL_DELIVERY      = NULL,
            END_ODOMETER         = NULL,
            IN_FUEL_LEVEL        = NULL,
            TOTAL_KM             = NULL,
            MODIFIED_BY          = @USER,
            MODIFIED_DATE        = GETDATE(),
            MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
        WHERE CONSIGNMENT_NO = @OLD_CONSIGNMENT_NO
          AND STATUS_ENTRY <> 'CN';

        UPDATE [VMaster].[TBL_CONSIGNMENT_STOP]
        SET STOP_STATUS          = 'PL',
            ACTUAL_TIME          = NULL,
            MODIFIED_BY          = @USER,
            MODIFIED_DATE        = GETDATE(),
            MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
        WHERE CONSIGNMENT_NO = @OLD_CONSIGNMENT_NO
          AND STOP_STATUS = 'DL';

        INSERT INTO [VMaster].[TBL_CONSIGNMENT_STATUS_LOG]
            (CONSIGNMENT_NO, OLD_STATUS, NEW_STATUS, SOURCE, REMARKS, CHANGED_BY, CHANGED_DATE, MAC_ADDRESS)
        VALUES
            (@OLD_CONSIGNMENT_NO, 'DP', 'DR', 'TRIP', 'Unlinked from truck trip ' + @TRIP_NO, @USER, GETDATE(), @MAC_ADDRESS);
    END

    IF @CONSIGNMENT_NO IS NOT NULL
        EXEC [VMaster].[SYNC_CONSIGNMENT_FROM_TRIP] @TRIP_NO, @USER, @MAC_ADDRESS;

    SELECT '' AS STATUS, 'Truck trip updated successfully.' AS MESSAGE, @TRIP_NO AS DATA;
END
GO

/* ========================= 6. DELETE HEADER ======================== */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_TRUCK_TRIP_HDR]
    @TRIP_NO VARCHAR(50),
    @USER VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @CONSIGNMENT_NO VARCHAR(50),
            @OLD_CONSIGNMENT_STATUS VARCHAR(20),
            @NEW_CONSIGNMENT_STATUS VARCHAR(20);

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck trip not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO AND STATUS_ENTRY = 'CL')
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted truck trip cannot be deleted.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    SELECT @CONSIGNMENT_NO = NULLIF(LTRIM(RTRIM(CONSIGNMENT_NO)), '')
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
    WHERE TRIP_NO = @TRIP_NO;

    IF @CONSIGNMENT_NO IS NOT NULL
    BEGIN
        SELECT @OLD_CONSIGNMENT_STATUS = STATUS_ENTRY
        FROM [VMaster].[TBL_CONSIGNMENT_HDR]
        WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO;

        SET @NEW_CONSIGNMENT_STATUS = CASE WHEN @OLD_CONSIGNMENT_STATUS = 'CN' THEN 'CN' ELSE 'DR' END;
    END

    BEGIN TRANSACTION;

    DELETE FROM [VMaster].[TBL_TRUCK_TRIP_DTL] WHERE TRIP_NO = @TRIP_NO;
    DELETE FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO;

    COMMIT TRANSACTION;

    IF @CONSIGNMENT_NO IS NOT NULL AND @OLD_CONSIGNMENT_STATUS IS NOT NULL
    BEGIN
        IF @OLD_CONSIGNMENT_STATUS <> 'CN'
        BEGIN
            UPDATE [VMaster].[TBL_CONSIGNMENT_HDR]
            SET STATUS_ENTRY         = 'DR',
                ACTUAL_DEPARTURE     = NULL,
                START_ODOMETER       = NULL,
                OUT_FUEL_LEVEL       = NULL,
                ACTUAL_DELIVERY      = NULL,
                END_ODOMETER         = NULL,
                IN_FUEL_LEVEL        = NULL,
                TOTAL_KM             = NULL,
                MODIFIED_BY          = @USER,
                MODIFIED_DATE        = GETDATE(),
                MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO
              AND STATUS_ENTRY <> 'CN';

            UPDATE [VMaster].[TBL_CONSIGNMENT_STOP]
            SET STOP_STATUS          = 'PL',
                ACTUAL_TIME          = NULL,
                MODIFIED_BY          = @USER,
                MODIFIED_DATE        = GETDATE(),
                MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
            WHERE CONSIGNMENT_NO = @CONSIGNMENT_NO
              AND STOP_STATUS = 'DL';
        END

        IF @OLD_CONSIGNMENT_STATUS <> @NEW_CONSIGNMENT_STATUS
        BEGIN
            INSERT INTO [VMaster].[TBL_CONSIGNMENT_STATUS_LOG]
                (CONSIGNMENT_NO, OLD_STATUS, NEW_STATUS, SOURCE, REMARKS, CHANGED_BY, CHANGED_DATE, MAC_ADDRESS)
            VALUES
                (@CONSIGNMENT_NO, @OLD_CONSIGNMENT_STATUS, @NEW_CONSIGNMENT_STATUS, 'TRIP',
                 'Linked truck trip ' + @TRIP_NO + ' deleted', @USER, GETDATE(), @MAC_ADDRESS);
        END
    END

    SELECT '' AS STATUS, 'Truck trip deleted successfully.' AS MESSAGE, @TRIP_NO AS DATA;
END
GO

/* ============================ 7. SUBMIT ============================ */
CREATE OR ALTER PROCEDURE [VMaster].[SUBMIT_TRUCK_TRIP]
    @TRIP_NO     VARCHAR(50),
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB',
    @STATUS_ID   INT         = 7
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @OUT_TIME DATETIME, @OUT_ODO DECIMAL(18,2), @OUT_FUEL DECIMAL(5,2),
            @IN_TIME  DATETIME, @IN_ODO  DECIMAL(18,2), @IN_FUEL  DECIMAL(5,2),
            @ENTRY    VARCHAR(20);

    SELECT @OUT_TIME = OUT_TIME, @OUT_ODO = OUT_ODOMETER, @OUT_FUEL = OUT_FUEL_LEVEL,
           @IN_TIME  = IN_TIME,  @IN_ODO  = IN_ODOMETER,  @IN_FUEL  = IN_FUEL_LEVEL,
           @ENTRY    = STATUS_ENTRY
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
    WHERE TRIP_NO = @TRIP_NO;

    IF @@ROWCOUNT = 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck trip not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @ENTRY = 'CL'
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck trip is already submitted.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @OUT_TIME IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Out Time is required before submitting.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @OUT_ODO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Out Speedometer reading is required before submitting.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @OUT_FUEL IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Out Fuel Level is required before submitting.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_DTL]
                   WHERE TRIP_NO = @TRIP_NO AND MOVEMENT_TYPE = 'OUT')
    BEGIN
        SELECT 'Error' AS STATUS, 'At least one Outward product line is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF ( @IN_TIME IS NOT NULL OR @IN_ODO IS NOT NULL OR @IN_FUEL IS NOT NULL
         OR EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_DTL]
                    WHERE TRIP_NO = @TRIP_NO AND MOVEMENT_TYPE = 'IN') )
       AND ( @IN_TIME IS NULL OR @IN_ODO IS NULL OR @IN_FUEL IS NULL )
    BEGIN
        SELECT 'Error' AS STATUS, 'Enter Inward Date/Time, Speedometer and Fuel Level together, or leave all inward details empty.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_ODO IS NOT NULL AND @IN_ODO < @OUT_ODO
    BEGIN
        SELECT 'Error' AS STATUS, 'In Speedometer reading cannot be less than Out Speedometer reading.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @IN_TIME IS NOT NULL AND @IN_TIME < @OUT_TIME
    BEGIN
        SELECT 'Error' AS STATUS, 'In Time cannot be earlier than Out Time.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_TRIP_HDR]
    SET TOTAL_KM             = CASE WHEN @IN_ODO IS NOT NULL THEN @IN_ODO - @OUT_ODO ELSE NULL END,
        STATUS_ID            = ISNULL(@STATUS_ID, 7),
        STATUS_ENTRY         = 'CL',
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE TRIP_NO = @TRIP_NO;

    UPDATE [VMaster].[TBL_TRUCK_TRIP_DTL]
    SET STATUS_ENTRY         = 'CL',
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE TRIP_NO = @TRIP_NO;

    EXEC [VMaster].[SYNC_CONSIGNMENT_FROM_TRIP] @TRIP_NO, @USER, @MAC_ADDRESS;

    SELECT '' AS STATUS, 'Truck trip submitted successfully.' AS MESSAGE, @TRIP_NO AS DATA;
END
GO
