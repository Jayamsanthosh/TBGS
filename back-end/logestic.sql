/* =====================================================================
   logestic.sql
   Truck Trip Log (Truck In / Out Entry)
   ---------------------------------------------------------------------
   Tables : VMaster.TBL_TRUCK_TRIP_HDR
            VMaster.TBL_TRUCK_TRIP_DTL
   SPs    : VMaster.SP_GENERATE_TRUCK_TRIP_REF_NO
            VMaster.SHOW_TRUCK_TRIP
            VMaster.GET_TRUCK_TRIP_HDR
            VMaster.GET_TRUCK_TRIP_DTL
            VMaster.SAVE_TRUCK_TRIP_HDR
            VMaster.UPDATE_TRUCK_TRIP_HDR
            VMaster.DELETE_TRUCK_TRIP_HDR
            VMaster.SAVE_TRUCK_TRIP_DTL
            VMaster.UPDATE_TRUCK_TRIP_DTL
            VMaster.DELETE_TRUCK_TRIP_DTL
            VMaster.SUBMIT_TRUCK_TRIP
   Menu   : Masters > Fleet & Logistics > Truck Trip Log
   ---------------------------------------------------------------------
   Safe to re-run: tables are created only when missing, SPs use
   CREATE OR ALTER, and the menu insert is guarded by LINK_LOCATION.

   The trip SPs below include the Consignment Work link (CONSIGNMENT_NO
   on the header, one trip per consignment, one open trip per truck, and
   status sync DP/DL/DR). Run `consignment_work.sql` before this file on
   a fresh database; `truck_trip_consignment_link.sql` re-applies the
   same column, key and SP definitions and is safe to re-run.
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ============================ 1. HEADER ============================ */
IF OBJECT_ID('VMaster.TBL_TRUCK_TRIP_HDR', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_TRIP_HDR]
    (
        SNO                  INT IDENTITY(1,1) NOT NULL,
        TRIP_NO              VARCHAR(50)   NOT NULL,
        TRIP_DATE            DATETIME      NOT NULL CONSTRAINT DF_TRUCK_TRIP_HDR_DATE DEFAULT (GETDATE()),
        TRUCK_ID             INT           NOT NULL,
        DRIVER_EMP_ID        INT           NULL,
        DRIVER_NAME          VARCHAR(100)  NULL,
        DRIVER_PHONE         VARCHAR(50)   NULL,
        TRIP_TEMPLATE_ID     INT           NULL,
        FROM_LOCATION_ID     INT           NULL,
        TO_LOCATION_ID       INT           NULL,
        DESTINATION          VARCHAR(200)  NULL,
        PURPOSE              VARCHAR(500)  NULL,
        CONSIGNMENT_NO       VARCHAR(50)   NULL,
        OUT_TIME             DATETIME      NULL,
        OUT_ODOMETER         DECIMAL(18,2) NULL,
        OUT_FUEL_LEVEL       DECIMAL(5,2)  NULL,
        IN_TIME              DATETIME      NULL,
        IN_ODOMETER          DECIMAL(18,2) NULL,
        IN_FUEL_LEVEL        DECIMAL(5,2)  NULL,
        TOTAL_KM             DECIMAL(18,2) NULL,
        STATUS_ID            INT           NULL CONSTRAINT DF_TRUCK_TRIP_HDR_STATUS DEFAULT (2),
        STATUS_ENTRY         VARCHAR(20)   NOT NULL CONSTRAINT DF_TRUCK_TRIP_HDR_ENTRY DEFAULT ('CF'),
        REMARKS              VARCHAR(500)  NULL,
        LINK_ID              INT           NULL,
        CREATED_BY           VARCHAR(50)   NULL,
        CREATED_DATE         DATETIME      NULL,
        CREATED_MAC_ADDRESS  VARCHAR(50)   NULL,
        MODIFIED_BY          VARCHAR(50)   NULL,
        MODIFIED_DATE        DATETIME      NULL,
        MODIFIED_MAC_ADDRESS VARCHAR(50)   NULL,
        CONSTRAINT PK_TRUCK_TRIP_HDR PRIMARY KEY CLUSTERED (SNO),
        CONSTRAINT UQ_TRUCK_TRIP_HDR_NO UNIQUE (TRIP_NO),
        CONSTRAINT FK_TRUCK_TRIP_HDR_TRUCK
            FOREIGN KEY (TRUCK_ID) REFERENCES [VMaster].[TBL_TRUCK_MASTER_hdr] (TRUCK_ID),
        CONSTRAINT FK_TRUCK_TRIP_HDR_DRIVER
            FOREIGN KEY (DRIVER_EMP_ID) REFERENCES [VMaster].[TBL_DRIVER_MASTER_HDR] (DRIVER_EMP_ID),
        CONSTRAINT FK_TRUCK_TRIP_HDR_TEMPLATE
            FOREIGN KEY (TRIP_TEMPLATE_ID) REFERENCES [VMaster].[TBL_TRIP_TEMPLATE_MASTER] (TRIP_TEMPLATE_ID),
        CONSTRAINT FK_TRUCK_TRIP_HDR_FROM_LOC
            FOREIGN KEY (FROM_LOCATION_ID) REFERENCES [VMaster].[TBL_LOCATION_MASTER] (LOCATION_ID),
        CONSTRAINT FK_TRUCK_TRIP_HDR_TO_LOC
            FOREIGN KEY (TO_LOCATION_ID) REFERENCES [VMaster].[TBL_LOCATION_MASTER] (LOCATION_ID),
        CONSTRAINT CK_TRUCK_TRIP_HDR_FUEL CHECK (
            (OUT_FUEL_LEVEL IS NULL OR (OUT_FUEL_LEVEL >= 0 AND OUT_FUEL_LEVEL <= 100)) AND
            (IN_FUEL_LEVEL  IS NULL OR (IN_FUEL_LEVEL  >= 0 AND IN_FUEL_LEVEL  <= 100))
        ),
        CONSTRAINT CK_TRUCK_TRIP_HDR_ODO CHECK (
            IN_ODOMETER IS NULL OR OUT_ODOMETER IS NULL OR IN_ODOMETER >= OUT_ODOMETER
        ),
        CONSTRAINT CK_TRUCK_TRIP_HDR_TIME CHECK (
            IN_TIME IS NULL OR OUT_TIME IS NULL OR IN_TIME >= OUT_TIME
        )
    );

    PRINT 'VMaster.TBL_TRUCK_TRIP_HDR created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_TRIP_HDR already exists - skipped.';
GO

IF COL_LENGTH('VMaster.TBL_TRUCK_TRIP_HDR', 'CONSIGNMENT_NO') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_TRIP_HDR] ADD CONSIGNMENT_NO VARCHAR(50) NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_TRIP_HDR') AND name = 'UX_TRUCK_TRIP_HDR_CONSIGNMENT'
)
    CREATE UNIQUE INDEX UX_TRUCK_TRIP_HDR_CONSIGNMENT
        ON [VMaster].[TBL_TRUCK_TRIP_HDR] (CONSIGNMENT_NO)
        WHERE CONSIGNMENT_NO IS NOT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_TRIP_HDR') AND name = 'IX_TRUCK_TRIP_HDR_TRUCK_DATE'
)
    CREATE INDEX IX_TRUCK_TRIP_HDR_TRUCK_DATE
        ON [VMaster].[TBL_TRUCK_TRIP_HDR] (TRUCK_ID, TRIP_DATE);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_TRIP_HDR') AND name = 'IX_TRUCK_TRIP_HDR_STATUS'
)
    CREATE INDEX IX_TRUCK_TRIP_HDR_STATUS
        ON [VMaster].[TBL_TRUCK_TRIP_HDR] (STATUS_ENTRY, STATUS_ID);
GO

/* ============================ 2. DETAIL ============================ */
IF OBJECT_ID('VMaster.TBL_TRUCK_TRIP_DTL', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_TRIP_DTL]
    (
        TRIP_DTL_ID          INT IDENTITY(1,1) NOT NULL,
        TRIP_NO              VARCHAR(50)   NOT NULL,
        LINE_NO              INT           NOT NULL,
        MOVEMENT_TYPE        VARCHAR(10)   NOT NULL,   -- OUT = loaded when leaving, IN = loaded when returning
        PRODUCT_ID           INT           NOT NULL,
        UOM_ID               INT           NOT NULL,
        QUANTITY             DECIMAL(15,3) NOT NULL CONSTRAINT DF_TRUCK_TRIP_DTL_QTY DEFAULT (0),
        REMARKS              VARCHAR(500)  NULL,
        STATUS_ENTRY         VARCHAR(20)   NULL CONSTRAINT DF_TRUCK_TRIP_DTL_ENTRY DEFAULT ('CF'),
        LINK_ID              INT           NULL,
        CREATED_BY           VARCHAR(50)   NULL,
        CREATED_DATE         DATETIME      NULL,
        CREATED_MAC_ADDRESS  VARCHAR(50)   NULL,
        MODIFIED_BY          VARCHAR(50)   NULL,
        MODIFIED_DATE        DATETIME      NULL,
        MODIFIED_MAC_ADDRESS VARCHAR(50)   NULL,
        CONSTRAINT PK_TRUCK_TRIP_DTL PRIMARY KEY CLUSTERED (TRIP_DTL_ID),
        CONSTRAINT FK_TRUCK_TRIP_DTL_HDR
            FOREIGN KEY (TRIP_NO) REFERENCES [VMaster].[TBL_TRUCK_TRIP_HDR] (TRIP_NO),
        CONSTRAINT FK_TRUCK_TRIP_DTL_PRODUCT
            FOREIGN KEY (PRODUCT_ID) REFERENCES [VMaster].[TBL_PRODUCT_MASTER] (PRODUCT_ID),
        CONSTRAINT FK_TRUCK_TRIP_DTL_UOM
            FOREIGN KEY (UOM_ID) REFERENCES [VMaster].[TBL_UOM_MASTER] (UOM_ID),
        CONSTRAINT CK_TRUCK_TRIP_DTL_MOVEMENT CHECK (MOVEMENT_TYPE IN ('OUT', 'IN')),
        CONSTRAINT UQ_TRUCK_TRIP_DTL_LINE UNIQUE (TRIP_NO, MOVEMENT_TYPE, LINE_NO)
    );

    PRINT 'VMaster.TBL_TRUCK_TRIP_DTL created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_TRIP_DTL already exists - skipped.';
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_TRIP_DTL') AND name = 'IX_TRUCK_TRIP_DTL_NO'
)
    CREATE INDEX IX_TRUCK_TRIP_DTL_NO
        ON [VMaster].[TBL_TRUCK_TRIP_DTL] (TRIP_NO);
GO

/* ====================== 3. REF NO GENERATOR ======================= */
CREATE OR ALTER PROCEDURE [VMaster].[SP_GENERATE_TRUCK_TRIP_REF_NO]
    @TRIP_NO VARCHAR(50) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @YEAR VARCHAR(4) = CONVERT(VARCHAR(4), YEAR(GETDATE()));
    DECLARE @NEXT INT = 0;

    SELECT @NEXT = ISNULL(MAX(TRY_CONVERT(INT, RIGHT(TRIP_NO, 5))), 0) + 1
    FROM [VMaster].[TBL_TRUCK_TRIP_HDR]
    WHERE TRIP_NO LIKE 'TRIP-' + @YEAR + '-%';

    SET @TRIP_NO = 'TRIP-' + @YEAR + '-' + RIGHT('00000' + CAST(@NEXT AS VARCHAR(5)), 5);
END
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

/* ============================ 6. GET DTL =========================== */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_TRIP_DTL]
    @TRIP_NO VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        D.TRIP_DTL_ID,
        D.TRIP_NO,
        D.LINE_NO,
        D.MOVEMENT_TYPE,
        D.PRODUCT_ID,
        P.PRODUCT_NAME,
        D.UOM_ID,
        U.UOM_NAME,
        D.QUANTITY,
        D.REMARKS,
        D.STATUS_ENTRY
    FROM [VMaster].[TBL_TRUCK_TRIP_DTL] D
    LEFT JOIN [VMaster].[TBL_PRODUCT_MASTER] P ON P.PRODUCT_ID = D.PRODUCT_ID
    LEFT JOIN [VMaster].[TBL_UOM_MASTER]     U ON U.UOM_ID = D.UOM_ID
    WHERE D.TRIP_NO = @TRIP_NO
    ORDER BY CASE WHEN D.MOVEMENT_TYPE = 'OUT' THEN 0 ELSE 1 END, D.LINE_NO;
END
GO

/* ========================== 7. SAVE HEADER ========================= */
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

/* ========================= 8. UPDATE HEADER ======================== */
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

/* ========================= 9. DELETE HEADER ======================== */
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

/* =========================== 10. SAVE LINE ========================= */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_TRUCK_TRIP_DTL]
(
    @TRIP_NO        VARCHAR(50),
    @LINE_NO        INT = NULL,
    @MOVEMENT_TYPE  VARCHAR(10),
    @PRODUCT_ID     INT,
    @UOM_ID         INT,
    @QUANTITY       DECIMAL(15,3),
    @REMARKS        VARCHAR(500) = NULL,
    @USER           VARCHAR(50)  = 'Admin',
    @MAC_ADDRESS    VARCHAR(50)  = 'WEB',
    @LINK_ID        INT          = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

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

    IF UPPER(ISNULL(@MOVEMENT_TYPE, '')) NOT IN ('OUT', 'IN')
    BEGIN
        SELECT 'Error' AS STATUS, 'Movement Type must be OUT or IN.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0 OR @UOM_ID IS NULL OR @UOM_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Product and UOM are required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @LINE_NO IS NULL OR @LINE_NO <= 0
    BEGIN
        SELECT @LINE_NO = ISNULL(MAX(LINE_NO), 0) + 1
        FROM [VMaster].[TBL_TRUCK_TRIP_DTL]
        WHERE TRIP_NO = @TRIP_NO AND MOVEMENT_TYPE = UPPER(@MOVEMENT_TYPE);
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_DTL]
               WHERE TRIP_NO = @TRIP_NO AND MOVEMENT_TYPE = UPPER(@MOVEMENT_TYPE) AND LINE_NO = @LINE_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Line No already exists for this movement.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    INSERT INTO [VMaster].[TBL_TRUCK_TRIP_DTL]
    (
        TRIP_NO, LINE_NO, MOVEMENT_TYPE, PRODUCT_ID, UOM_ID, QUANTITY, REMARKS, STATUS_ENTRY,
        LINK_ID, CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @TRIP_NO, @LINE_NO, UPPER(@MOVEMENT_TYPE), @PRODUCT_ID, @UOM_ID, ISNULL(@QUANTITY, 0), @REMARKS, 'CF',
        @LINK_ID, @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    SELECT '' AS STATUS, 'Product line saved successfully.' AS MESSAGE,
           CAST(SCOPE_IDENTITY() AS VARCHAR(50)) AS DATA;
END
GO

/* ========================= 11. UPDATE LINE ========================= */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_TRUCK_TRIP_DTL]
(
    @TRIP_DTL_ID INT,
    @LINE_NO     INT = NULL,
    @PRODUCT_ID  INT,
    @UOM_ID      INT,
    @QUANTITY    DECIMAL(15,3),
    @REMARKS     VARCHAR(500) = NULL,
    @USER        VARCHAR(50)  = 'Admin',
    @MAC_ADDRESS VARCHAR(50)  = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TRIP_NO VARCHAR(50);

    SELECT @TRIP_NO = TRIP_NO FROM [VMaster].[TBL_TRUCK_TRIP_DTL] WHERE TRIP_DTL_ID = @TRIP_DTL_ID;

    IF @TRIP_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Product line not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO AND STATUS_ENTRY = 'CL')
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted truck trip cannot be edited.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0 OR @UOM_ID IS NULL OR @UOM_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Product and UOM are required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_TRIP_DTL]
    SET LINE_NO              = ISNULL(@LINE_NO, LINE_NO),
        PRODUCT_ID           = @PRODUCT_ID,
        UOM_ID               = @UOM_ID,
        QUANTITY             = ISNULL(@QUANTITY, 0),
        REMARKS              = @REMARKS,
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE TRIP_DTL_ID = @TRIP_DTL_ID;

    SELECT '' AS STATUS, 'Product line updated successfully.' AS MESSAGE,
           CAST(@TRIP_DTL_ID AS VARCHAR(50)) AS DATA;
END
GO

/* ========================= 12. DELETE LINE ========================= */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_TRUCK_TRIP_DTL]
    @TRIP_DTL_ID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TRIP_NO VARCHAR(50);

    SELECT @TRIP_NO = TRIP_NO FROM [VMaster].[TBL_TRUCK_TRIP_DTL] WHERE TRIP_DTL_ID = @TRIP_DTL_ID;

    IF @TRIP_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Product line not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO AND STATUS_ENTRY = 'CL')
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted truck trip cannot be edited.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    DELETE FROM [VMaster].[TBL_TRUCK_TRIP_DTL] WHERE TRIP_DTL_ID = @TRIP_DTL_ID;

    SELECT '' AS STATUS, 'Product line deleted successfully.' AS MESSAGE,
           CAST(@TRIP_DTL_ID AS VARCHAR(50)) AS DATA;
END
GO

/* ============================= 13. SUBMIT ========================== */
/* Submit = trip completed. Inward details are optional: when provided they
   must be complete (date/time + speedometer + fuel). Default status 7 = Closed.
   No approval workflow. */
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

/* ======================= 14. MENU + ROLE MAPPING =================== */
DECLARE @SUB_MENU_ID INT = (
    SELECT SUB_MENU_ID FROM [VMaster].[TBL_SUB_MENU]
    WHERE SUB_MENU_NAME = 'Fleet & Logistics'
);

IF @SUB_MENU_ID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE LINK_LOCATION = '/truck-trip-log')
BEGIN
    DECLARE @LINK_SEQ INT = ISNULL((
        SELECT MAX(LINK_SEQ_ID) FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE SUB_MENU_ID = @SUB_MENU_ID
    ), 0) + 1;

    INSERT INTO [VMaster].[TBL_LINKS_AND_PAGES]
    (
        SUB_MENU_ID, LINK_NAME, PAGE_ACTION, REDIRECTION_TYPE, LINK_LOCATION,
        LINK_SEQ_ID, STYLE_CSS, STATUS_MASTER, CREATED_BY, CREATED_DATE
    )
    VALUES
    (
        @SUB_MENU_ID, 'Truck Trip Log', '/truck-trip-log', 'internal', '/truck-trip-log',
        @LINK_SEQ, 'Route', 'AC', 'System', GETDATE()
    );

    DECLARE @LINK_ID INT = SCOPE_IDENTITY();

    INSERT INTO [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    (
        ROLE_ID_ROLE_TO_LINK, LINK_ID_ROLE_TO_LINK, STATUS_ROLE_TO_LINK,
        CREATED_USER_ROLE_TO_LINK, CREATED_DATE_ROLE_TO_LINK, CREATED_MAC_ADDR_ROLE_TO_LINK
    )
    SELECT R.ROLE_ID, @LINK_ID, 'AC', 'System', GETDATE(), 'WEB'
    FROM [VMaster].[TBL_ROLE_MASTER] R
    WHERE R.ROLE_NAME IN ('Admin')
      AND NOT EXISTS (
          SELECT 1 FROM [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE] X
          WHERE X.ROLE_ID_ROLE_TO_LINK = R.ROLE_ID
            AND X.LINK_ID_ROLE_TO_LINK = @LINK_ID
      );

    PRINT 'Truck Trip Log menu link added (LINK_ID = ' + CAST(@LINK_ID AS VARCHAR(10)) + ').';
END
ELSE
    PRINT 'Truck Trip Log menu link already exists or Fleet & Logistics sub menu missing.';
GO

/* =====================================================================
   15. TRUCK SERVICE JOB CARD
   ---------------------------------------------------------------------
   Tables : VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR
            VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL
            VMaster.TBL_TRUCK_SERVICE_TYPE_MASTER
            VMaster.TBL_TRUCK_INSTALLED_PRODUCT
   Flow   : DR (Draft) -> PA (Pending Approval) -> AP (Approved)
            -> CL (Completed).  RJ (Rejected) can be edited and resubmitted.
   Rule   : Service completion is allowed only from AP.  Product serial
            ledger rows are written only when the job card is completed.
   Menu   : Masters > Fleet & Logistics > Truck Service
   ---------------------------------------------------------------------
   Safe to re-run: tables/indexes are guarded, SPs use CREATE OR ALTER and
   the menu insert is guarded by LINK_LOCATION.
   ===================================================================== */

USE [TBGS];
GO

/* ===================== 15.1 SERVICE TYPE MASTER ==================== */
IF OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_TYPE_MASTER', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER]
    (
        SERVICE_TYPE_ID   INT IDENTITY(1,1) NOT NULL,
        SERVICE_TYPE_NAME VARCHAR(100) NOT NULL,
        STATUS_MASTER     VARCHAR(20)  NOT NULL CONSTRAINT DF_TRUCK_SERVICE_TYPE_STATUS DEFAULT ('AC'),
        REMARKS           VARCHAR(500) NULL,
        CREATED_BY        VARCHAR(50)  NULL,
        CREATED_DATE      DATETIME     NULL,
        MODIFIED_BY       VARCHAR(50)  NULL,
        MODIFIED_DATE     DATETIME     NULL,
        CONSTRAINT PK_TRUCK_SERVICE_TYPE_MASTER PRIMARY KEY CLUSTERED (SERVICE_TYPE_ID),
        CONSTRAINT UQ_TRUCK_SERVICE_TYPE_NAME UNIQUE (SERVICE_TYPE_NAME)
    );
    PRINT 'VMaster.TBL_TRUCK_SERVICE_TYPE_MASTER created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_SERVICE_TYPE_MASTER already exists - skipped.';
GO

IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] WHERE SERVICE_TYPE_NAME = 'General Service')
    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER]
        (SERVICE_TYPE_NAME, STATUS_MASTER, CREATED_BY, CREATED_DATE)
    VALUES ('General Service', 'AC', 'System', GETDATE());
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] WHERE SERVICE_TYPE_NAME = 'Breakdown')
    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER]
        (SERVICE_TYPE_NAME, STATUS_MASTER, CREATED_BY, CREATED_DATE)
    VALUES ('Breakdown', 'AC', 'System', GETDATE());
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] WHERE SERVICE_TYPE_NAME = 'Scheduled Maintenance')
    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER]
        (SERVICE_TYPE_NAME, STATUS_MASTER, CREATED_BY, CREATED_DATE)
    VALUES ('Scheduled Maintenance', 'AC', 'System', GETDATE());
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] WHERE SERVICE_TYPE_NAME = 'Warranty')
    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER]
        (SERVICE_TYPE_NAME, STATUS_MASTER, CREATED_BY, CREATED_DATE)
    VALUES ('Warranty', 'AC', 'System', GETDATE());
GO

/* ======================= 15.2 JOB CARD HEADER ====================== */
IF OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    (
        SNO                              INT IDENTITY(1,1) NOT NULL,
        JC_NO                            VARCHAR(50)   NOT NULL,
        JC_DATE                          DATETIME      NOT NULL CONSTRAINT DF_TRUCK_SERVICE_JC_DATE DEFAULT (GETDATE()),
        REPORTED_TIME                    DATETIME      NULL,
        TRUCK_ID                         INT           NOT NULL,
        DRIVER_EMP_ID                    INT           NULL,
        DRIVER_NAME                      VARCHAR(100)  NULL,
        DRIVER_PHONE                     VARCHAR(50)   NULL,
        ODOMETER                         DECIMAL(18,2) NULL,
        SERVICE_TYPE_ID                  INT           NULL,
        PROBLEM                          VARCHAR(1000) NOT NULL,
        REMARKS                          VARCHAR(1000) NULL,
        STATUS_ENTRY                     VARCHAR(20)   NOT NULL CONSTRAINT DF_TRUCK_SERVICE_JC_ENTRY DEFAULT ('DR'),

        /* Single-level in-app approval. The column names match the wider
           approval convention so the record can be surfaced in the central
           approval panel later without a schema change. */
        SECTION_HEAD_RESPONSE_PERSON_EMP_ID INT           NULL,
        SECTION_HEAD_RESPONSE_DATE          DATETIME      NULL,
        SECTION_HEAD_RESPONSE_STATUS        VARCHAR(50)   NULL,
        SECTION_HEAD_RESPONSE_REMARKS       VARCHAR(500)  NULL,
        FINAL_RESPONSE_PERSON               VARCHAR(50)   NULL,
        FINAL_RESPONSE_DATE                 DATETIME      NULL,
        FINAL_RESPONSE_STATUS               VARCHAR(50)   NULL,
        FINAL_RESPONSE_REMARKS              VARCHAR(500)  NULL,
        SUBMITTED_BY                        VARCHAR(50)   NULL,
        SUBMITTED_DATE                      DATETIME      NULL,

        /* Service completion */
        SERVICE_DONE_DATE        DATETIME      NULL,
        SERVICE_DONE_ODOMETER    DECIMAL(18,2) NULL,
        WORK_DONE                VARCHAR(2000) NULL,
        SERVICED_BY_EMP_ID       INT           NULL,
        SERVICE_COST             DECIMAL(18,2) NULL,
        NEXT_SERVICE_DUE_KM      DECIMAL(18,2) NULL,
        NEXT_SERVICE_DUE_DATE    DATETIME      NULL,
        SERVICE_REMARKS          VARCHAR(1000) NULL,

        LINK_ID                  INT           NULL,
        CREATED_BY               VARCHAR(50)   NULL,
        CREATED_DATE             DATETIME      NULL,
        CREATED_MAC_ADDRESS      VARCHAR(50)   NULL,
        MODIFIED_BY              VARCHAR(50)   NULL,
        MODIFIED_DATE            DATETIME      NULL,
        MODIFIED_MAC_ADDRESS     VARCHAR(50)   NULL,
        CONSTRAINT PK_TRUCK_SERVICE_JOB_CARD_HDR PRIMARY KEY CLUSTERED (SNO),
        CONSTRAINT UQ_TRUCK_SERVICE_JOB_CARD_NO UNIQUE (JC_NO),
        CONSTRAINT FK_TRUCK_SERVICE_JC_TRUCK
            FOREIGN KEY (TRUCK_ID) REFERENCES [VMaster].[TBL_TRUCK_MASTER_hdr] (TRUCK_ID),
        CONSTRAINT FK_TRUCK_SERVICE_JC_DRIVER
            FOREIGN KEY (DRIVER_EMP_ID) REFERENCES [VMaster].[TBL_DRIVER_MASTER_HDR] (DRIVER_EMP_ID),
        CONSTRAINT FK_TRUCK_SERVICE_JC_TYPE
            FOREIGN KEY (SERVICE_TYPE_ID) REFERENCES [VMaster].[TBL_TRUCK_SERVICE_TYPE_MASTER] (SERVICE_TYPE_ID)
    );
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR already exists - skipped.';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR')
      AND name = 'IX_TRUCK_SERVICE_JC_TRUCK_DATE')
    CREATE INDEX IX_TRUCK_SERVICE_JC_TRUCK_DATE
        ON [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] (TRUCK_ID, JC_DATE);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR')
      AND name = 'IX_TRUCK_SERVICE_JC_STATUS')
    CREATE INDEX IX_TRUCK_SERVICE_JC_STATUS
        ON [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] (STATUS_ENTRY, JC_DATE);
GO

/* ======================= 15.3 JOB CARD DETAIL ====================== */
IF OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
    (
        SNO                 INT IDENTITY(1,1) NOT NULL,
        JC_NO               VARCHAR(50)   NOT NULL,
        LINE_NO             INT           NOT NULL,
        PRODUCT_ID          INT           NULL,
        PRODUCT_NAME        VARCHAR(200)  NULL,
        PRODUCT_AMOUNT      DECIMAL(18,2) NULL,
        OLD_SERIAL_NO       VARCHAR(100)  NULL,
        NEW_SERIAL_NO       VARCHAR(100)  NULL,
        CHANGED_BY_EMP_ID   INT           NULL,
        CHANGED_BY_NAME     VARCHAR(150)  NULL,
        CHANGED_DATE        DATETIME      NULL,
        REASON              VARCHAR(500)  NULL,
        REMARKS             VARCHAR(500)  NULL,
        LINK_ID             INT           NULL,
        CREATED_BY          VARCHAR(50)   NULL,
        CREATED_DATE        DATETIME      NULL,
        CREATED_MAC_ADDRESS VARCHAR(50)   NULL,
        MODIFIED_BY         VARCHAR(50)   NULL,
        MODIFIED_DATE       DATETIME      NULL,
        MODIFIED_MAC_ADDRESS VARCHAR(50)  NULL,
        CONSTRAINT PK_TRUCK_SERVICE_JOB_CARD_DTL PRIMARY KEY CLUSTERED (SNO),
        CONSTRAINT UQ_TRUCK_SERVICE_JC_LINE UNIQUE (JC_NO, LINE_NO),
        CONSTRAINT FK_TRUCK_SERVICE_JC_DTL_HDR
            FOREIGN KEY (JC_NO) REFERENCES [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] (JC_NO),
        CONSTRAINT FK_TRUCK_SERVICE_JC_DTL_PRODUCT
            FOREIGN KEY (PRODUCT_ID) REFERENCES [VMaster].[TBL_PRODUCT_MASTER] (PRODUCT_ID)
    );
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL already exists - skipped.';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL')
      AND name = 'IX_TRUCK_SERVICE_JC_DTL_NO')
    CREATE INDEX IX_TRUCK_SERVICE_JC_DTL_NO
        ON [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] (JC_NO);
GO

/* =================== 15.4 INSTALLED PRODUCT LEDGER ================= */
IF OBJECT_ID('VMaster.TBL_TRUCK_INSTALLED_PRODUCT', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
    (
        SNO                 INT IDENTITY(1,1) NOT NULL,
        TRUCK_ID            INT           NOT NULL,
        PRODUCT_ID          INT           NULL,
        PRODUCT_NAME        VARCHAR(200)  NULL,
        SERIAL_NO           VARCHAR(100)  NOT NULL,
        INSTALLED_DATE      DATETIME      NULL,
        INSTALLED_BY_EMP_ID INT           NULL,
        JOB_CARD_NO         VARCHAR(50)   NULL,
        REPLACED_DATE       DATETIME      NULL,
        REPLACED_BY_EMP_ID  INT           NULL,
        REPLACEMENT_JC_NO   VARCHAR(50)   NULL,
        STATUS_MASTER       VARCHAR(20)   NOT NULL CONSTRAINT DF_TRUCK_INSTALLED_PRODUCT_STATUS DEFAULT ('AC'),
        REMARKS             VARCHAR(500)  NULL,
        CREATED_BY          VARCHAR(50)   NULL,
        CREATED_DATE        DATETIME      NULL,
        CREATED_MAC_ADDRESS VARCHAR(50)   NULL,
        MODIFIED_BY         VARCHAR(50)   NULL,
        MODIFIED_DATE       DATETIME      NULL,
        MODIFIED_MAC_ADDRESS VARCHAR(50)  NULL,
        CONSTRAINT PK_TRUCK_INSTALLED_PRODUCT PRIMARY KEY CLUSTERED (SNO),
        CONSTRAINT FK_TRUCK_INSTALLED_PRODUCT_TRUCK
            FOREIGN KEY (TRUCK_ID) REFERENCES [VMaster].[TBL_TRUCK_MASTER_hdr] (TRUCK_ID),
        CONSTRAINT FK_TRUCK_INSTALLED_PRODUCT_PRODUCT
            FOREIGN KEY (PRODUCT_ID) REFERENCES [VMaster].[TBL_PRODUCT_MASTER] (PRODUCT_ID)
    );
    PRINT 'VMaster.TBL_TRUCK_INSTALLED_PRODUCT created.';
END
ELSE
    PRINT 'VMaster.TBL_TRUCK_INSTALLED_PRODUCT already exists - skipped.';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_INSTALLED_PRODUCT')
      AND name = 'IX_TRUCK_INSTALLED_PRODUCT_TRUCK')
    CREATE INDEX IX_TRUCK_INSTALLED_PRODUCT_TRUCK
        ON [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT] (TRUCK_ID, PRODUCT_ID, STATUS_MASTER);
GO

/* One active serial number may exist only once across the fleet. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_INSTALLED_PRODUCT')
      AND name = 'UX_TRUCK_INSTALLED_PRODUCT_ACTIVE_SERIAL')
    CREATE UNIQUE INDEX UX_TRUCK_INSTALLED_PRODUCT_ACTIVE_SERIAL
        ON [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT] (SERIAL_NO)
        WHERE STATUS_MASTER = 'AC';
GO

/* --------------- 15.4b FREE-TEXT PRODUCT UPGRADE -------------------
   A part replaced during a repair is usually not in the trading
   Product Master, so the detail line carries its own product name and
   amount.  PRODUCT_ID stays for old data and is now optional; the
   installed-product ledger mirrors the typed name as well.
   Safe to re-run: every step is guarded. */
IF OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'U') IS NOT NULL
BEGIN
    IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'PRODUCT_NAME') IS NULL
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
            ADD PRODUCT_NAME VARCHAR(200) NULL;
        PRINT 'TBL_TRUCK_SERVICE_JOB_CARD_DTL.PRODUCT_NAME added.';
    END

    IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'PRODUCT_AMOUNT') IS NULL
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
            ADD PRODUCT_AMOUNT DECIMAL(18,2) NULL;
        PRINT 'TBL_TRUCK_SERVICE_JOB_CARD_DTL.PRODUCT_AMOUNT added.';
    END

    IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'CHANGED_BY_NAME') IS NULL
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
            ADD CHANGED_BY_NAME VARCHAR(150) NULL;
        PRINT 'TBL_TRUCK_SERVICE_JOB_CARD_DTL.CHANGED_BY_NAME added.';
    END

    IF EXISTS (SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL')
          AND name = 'PRODUCT_ID' AND is_nullable = 0)
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
            ALTER COLUMN PRODUCT_ID INT NULL;
        PRINT 'TBL_TRUCK_SERVICE_JOB_CARD_DTL.PRODUCT_ID is now optional.';
    END
END
GO

IF OBJECT_ID('VMaster.TBL_TRUCK_INSTALLED_PRODUCT', 'U') IS NOT NULL
BEGIN
    IF COL_LENGTH('VMaster.TBL_TRUCK_INSTALLED_PRODUCT', 'PRODUCT_NAME') IS NULL
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
            ADD PRODUCT_NAME VARCHAR(200) NULL;
        PRINT 'TBL_TRUCK_INSTALLED_PRODUCT.PRODUCT_NAME added.';
    END

    IF EXISTS (SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID('VMaster.TBL_TRUCK_INSTALLED_PRODUCT')
          AND name = 'PRODUCT_ID' AND is_nullable = 0)
    BEGIN
        ALTER TABLE [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
            ALTER COLUMN PRODUCT_ID INT NULL;
        PRINT 'TBL_TRUCK_INSTALLED_PRODUCT.PRODUCT_ID is now optional.';
    END
END
GO

/* ======================= 15.5 JC NO GENERATOR ====================== */
CREATE OR ALTER PROCEDURE [VMaster].[SP_GENERATE_TRUCK_SERVICE_JC_NO]
    @JC_NO VARCHAR(50) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @YEAR VARCHAR(4) = CONVERT(VARCHAR(4), YEAR(GETDATE()));
    DECLARE @NEXT INT = 0;

    SELECT @NEXT = ISNULL(MAX(TRY_CONVERT(INT, RIGHT(JC_NO, 5))), 0) + 1
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WITH (UPDLOCK, HOLDLOCK)
    WHERE JC_NO LIKE 'JC-' + @YEAR + '-%';

    SET @JC_NO = 'JC-' + @YEAR + '-' + RIGHT('00000' + CAST(@NEXT AS VARCHAR(5)), 5);
END
GO

/* ============================= 15.6 SHOW =========================== */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_SERVICE_JOB_CARDS]
    @STATUS    VARCHAR(20)  = NULL,
    @TRUCK_ID  INT          = NULL,
    @FROM_DATE DATETIME     = NULL,
    @TO_DATE   DATETIME     = NULL,
    @SEARCH    VARCHAR(200) = NULL,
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

/* ========================= 15.7 GET HEADER ========================= */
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

/* ========================= 15.8 GET DETAIL ========================= */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_SERVICE_JOB_CARD_DTL]
    @JC_NO VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        D.SNO,
        D.SNO AS JC_DTL_ID,
        D.JC_NO,
        D.LINE_NO,
        D.PRODUCT_ID,
        COALESCE(NULLIF(LTRIM(RTRIM(D.PRODUCT_NAME)), ''), P.PRODUCT_NAME) AS PRODUCT_NAME,
        D.PRODUCT_AMOUNT,
        D.OLD_SERIAL_NO,
        D.NEW_SERIAL_NO,
        D.CHANGED_BY_EMP_ID,
        COALESCE(
            NULLIF(LTRIM(RTRIM(D.CHANGED_BY_NAME)), ''),
            NULLIF(LTRIM(RTRIM(
                ISNULL(E.INT_TITLES + ' ', '') +
                ISNULL(E.FIRST_NAME + ' ', '') +
                ISNULL(E.MIDDLE_NAME + ' ', '') +
                ISNULL(E.LAST_NAME, '')
            )), '')
        ) AS CHANGED_BY_NAME,
        D.CHANGED_DATE,
        D.REASON,
        D.REMARKS,
        D.WORK_DESCRIPTION,
        D.PRODUCT_CODE,
        D.REQUIRED_QUANTITY,
        D.AVAILABLE_STOCK,
        D.UNIT,
        D.ESTIMATED_PRICE,
        D.TOTAL_AMOUNT,
        D.CREATED_BY,
        D.CREATED_DATE
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] D
    LEFT JOIN [VMaster].[TBL_PRODUCT_MASTER] P
        ON P.PRODUCT_ID = D.PRODUCT_ID
    LEFT JOIN [VPayEntries].[NEW_EMPLOYEE_DATABASE] E
        ON E.EMP_ID = D.CHANGED_BY_EMP_ID
    WHERE D.JC_NO = @JC_NO
    ORDER BY D.LINE_NO, D.SNO;
END
GO

/* ======================= 15.9 SAVE HEADER ========================== */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_TRUCK_SERVICE_JOB_CARD_HDR]
(
    @JC_NO             VARCHAR(50) OUTPUT,
    @JC_DATE           DATETIME      = NULL,
    @REPORTED_TIME     DATETIME      = NULL,
    @TRUCK_ID          INT,
    @DRIVER_EMP_ID     INT           = NULL,
    @DRIVER_NAME       VARCHAR(100)  = NULL,
    @DRIVER_PHONE      VARCHAR(50)   = NULL,
    @ODOMETER          DECIMAL(18,2) = NULL,
    @SERVICE_TYPE_ID   INT           = NULL,
    @PROBLEM           VARCHAR(1000),
    @REMARKS           VARCHAR(1000) = NULL,
    @JOB_CARD_STATUS   VARCHAR(50)   = NULL,
    @SERVICE_PRIORITY_ID INT = NULL,
    @EXPECTED_COMPLETION_DATE DATETIME = NULL,
    @CURRENT_FUEL_LEVEL DECIMAL(5,2) = NULL,
    @INSPECTION_ENGINE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_BRAKE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_TYRE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_BATTERY_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_CLUTCH_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_GEARBOX_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_SUSPENSION_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_LIGHTS_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_OIL_LEVEL VARCHAR(100) = NULL,
    @INSPECTION_COOLANT_LEVEL VARCHAR(100) = NULL,
    @INSPECTION_REMARKS VARCHAR(500) = NULL,
    @INSPECTION_CONDITION VARCHAR(20) = NULL,
    @WORK_CATEGORY VARCHAR(100) = NULL,
    @WORK_DESCRIPTION VARCHAR(500) = NULL,
    @WORK_MECHANIC VARCHAR(100) = NULL,
    @LABOUR_HOURS INT = NULL,
    @WORK_REMARKS VARCHAR(500) = NULL,
    @SERVICE_REPLACED_PARTS VARCHAR(500) = NULL,
    @TOTAL_SPARE_PARTS_COST DECIMAL(18,2) = NULL,
    @OTHER_CHARGES DECIMAL(18,2) = NULL,
    @FINAL_INSPECTION_REMARKS VARCHAR(500) = NULL,
    @USER              VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS       VARCHAR(50)   = 'WEB',
    @LINK_ID           INT           = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PROBLEM IS NULL OR LTRIM(RTRIM(@PROBLEM)) = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'Problem / complaint is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @ODOMETER IS NOT NULL AND @ODOMETER < 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Odometer cannot be negative.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @JC_NO IS NULL OR LTRIM(RTRIM(@JC_NO)) = ''
    BEGIN
        EXEC [VMaster].[SP_GENERATE_TRUCK_SERVICE_JC_NO] @JC_NO OUTPUT;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job Card No already exists.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    (
        JC_NO, JC_DATE, REPORTED_TIME, TRUCK_ID, DRIVER_EMP_ID, DRIVER_NAME, DRIVER_PHONE,
        ODOMETER, SERVICE_TYPE_ID, PROBLEM, REMARKS, STATUS_ENTRY, JOB_CARD_STATUS,
        SERVICE_PRIORITY_ID, EXPECTED_COMPLETION_DATE, CURRENT_FUEL_LEVEL,
        INSPECTION_ENGINE_CONDITION, INSPECTION_BRAKE_CONDITION, INSPECTION_TYRE_CONDITION,
        INSPECTION_BATTERY_CONDITION, INSPECTION_CLUTCH_CONDITION, INSPECTION_GEARBOX_CONDITION,
        INSPECTION_SUSPENSION_CONDITION, INSPECTION_LIGHTS_CONDITION, INSPECTION_OIL_LEVEL,
        INSPECTION_COOLANT_LEVEL, INSPECTION_REMARKS, INSPECTION_CONDITION,
        WORK_CATEGORY, WORK_DESCRIPTION, WORK_MECHANIC, LABOUR_HOURS, WORK_REMARKS,
        SERVICE_REPLACED_PARTS, TOTAL_SPARE_PARTS_COST, OTHER_CHARGES,
        FINAL_INSPECTION_REMARKS,
        LINK_ID, CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @JC_NO, ISNULL(@JC_DATE, GETDATE()), @REPORTED_TIME, @TRUCK_ID, @DRIVER_EMP_ID,
        @DRIVER_NAME, @DRIVER_PHONE, @ODOMETER, @SERVICE_TYPE_ID, @PROBLEM, @REMARKS, 'DR',
        ISNULL(NULLIF(LTRIM(RTRIM(@JOB_CARD_STATUS)), ''), 'OPEN'),
        @SERVICE_PRIORITY_ID, @EXPECTED_COMPLETION_DATE, @CURRENT_FUEL_LEVEL,
        @INSPECTION_ENGINE_CONDITION, @INSPECTION_BRAKE_CONDITION, @INSPECTION_TYRE_CONDITION,
        @INSPECTION_BATTERY_CONDITION, @INSPECTION_CLUTCH_CONDITION, @INSPECTION_GEARBOX_CONDITION,
        @INSPECTION_SUSPENSION_CONDITION, @INSPECTION_LIGHTS_CONDITION, @INSPECTION_OIL_LEVEL,
        @INSPECTION_COOLANT_LEVEL, @INSPECTION_REMARKS, @INSPECTION_CONDITION,
        @WORK_CATEGORY, @WORK_DESCRIPTION, @WORK_MECHANIC, @LABOUR_HOURS, @WORK_REMARKS,
        @SERVICE_REPLACED_PARTS, @TOTAL_SPARE_PARTS_COST, @OTHER_CHARGES,
        @FINAL_INSPECTION_REMARKS,
        @LINK_ID, @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    SELECT '' AS STATUS, 'Job card saved successfully.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ====================== 15.10 UPDATE HEADER ======================== */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_TRUCK_SERVICE_JOB_CARD_HDR]
(
    @JC_NO             VARCHAR(50),
    @JC_DATE           DATETIME      = NULL,
    @REPORTED_TIME     DATETIME      = NULL,
    @TRUCK_ID          INT,
    @DRIVER_EMP_ID     INT           = NULL,
    @DRIVER_NAME       VARCHAR(100)  = NULL,
    @DRIVER_PHONE      VARCHAR(50)   = NULL,
    @ODOMETER          DECIMAL(18,2) = NULL,
    @SERVICE_TYPE_ID   INT           = NULL,
    @PROBLEM           VARCHAR(1000),
    @REMARKS           VARCHAR(1000) = NULL,
    @JOB_CARD_STATUS   VARCHAR(50)   = NULL,
    @SERVICE_PRIORITY_ID INT = NULL,
    @EXPECTED_COMPLETION_DATE DATETIME = NULL,
    @CURRENT_FUEL_LEVEL DECIMAL(5,2) = NULL,
    @INSPECTION_ENGINE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_BRAKE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_TYRE_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_BATTERY_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_CLUTCH_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_GEARBOX_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_SUSPENSION_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_LIGHTS_CONDITION VARCHAR(100) = NULL,
    @INSPECTION_OIL_LEVEL VARCHAR(100) = NULL,
    @INSPECTION_COOLANT_LEVEL VARCHAR(100) = NULL,
    @INSPECTION_REMARKS VARCHAR(500) = NULL,
    @INSPECTION_CONDITION VARCHAR(20) = NULL,
    @WORK_CATEGORY VARCHAR(100) = NULL,
    @WORK_DESCRIPTION VARCHAR(500) = NULL,
    @WORK_MECHANIC VARCHAR(100) = NULL,
    @LABOUR_HOURS INT = NULL,
    @WORK_REMARKS VARCHAR(500) = NULL,
    @SERVICE_REPLACED_PARTS VARCHAR(500) = NULL,
    @TOTAL_SPARE_PARTS_COST DECIMAL(18,2) = NULL,
    @OTHER_CHARGES DECIMAL(18,2) = NULL,
    @FINAL_INSPECTION_REMARKS VARCHAR(500) = NULL,
    @USER              VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS       VARCHAR(50)   = 'WEB',
    @LINK_ID           INT           = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
               WHERE JC_NO = @JC_NO AND STATUS_ENTRY NOT IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted or completed job card cannot be edited.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PROBLEM IS NULL OR LTRIM(RTRIM(@PROBLEM)) = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'Problem / complaint is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    SET JC_DATE                         = ISNULL(@JC_DATE, JC_DATE),
        REPORTED_TIME                   = @REPORTED_TIME,
        TRUCK_ID                        = @TRUCK_ID,
        DRIVER_EMP_ID                   = @DRIVER_EMP_ID,
        DRIVER_NAME                     = @DRIVER_NAME,
        DRIVER_PHONE                    = @DRIVER_PHONE,
        ODOMETER                        = @ODOMETER,
        SERVICE_TYPE_ID                 = @SERVICE_TYPE_ID,
        PROBLEM                         = @PROBLEM,
        REMARKS                         = @REMARKS,
        STATUS_ENTRY                    = 'DR',
        JOB_CARD_STATUS                 = ISNULL(NULLIF(LTRIM(RTRIM(@JOB_CARD_STATUS)), ''), JOB_CARD_STATUS),
        SECTION_HEAD_RESPONSE_PERSON_EMP_ID = NULL,
        SECTION_HEAD_RESPONSE_DATE      = NULL,
        SECTION_HEAD_RESPONSE_STATUS    = NULL,
        SECTION_HEAD_RESPONSE_REMARKS   = NULL,
        FINAL_RESPONSE_PERSON           = NULL,
        FINAL_RESPONSE_DATE             = NULL,
        FINAL_RESPONSE_STATUS           = NULL,
        FINAL_RESPONSE_REMARKS          = NULL,
        SERVICE_PRIORITY_ID             = @SERVICE_PRIORITY_ID,
        EXPECTED_COMPLETION_DATE        = @EXPECTED_COMPLETION_DATE,
        CURRENT_FUEL_LEVEL              = @CURRENT_FUEL_LEVEL,
        INSPECTION_ENGINE_CONDITION    = @INSPECTION_ENGINE_CONDITION,
        INSPECTION_BRAKE_CONDITION     = @INSPECTION_BRAKE_CONDITION,
        INSPECTION_TYRE_CONDITION       = @INSPECTION_TYRE_CONDITION,
        INSPECTION_BATTERY_CONDITION    = @INSPECTION_BATTERY_CONDITION,
        INSPECTION_CLUTCH_CONDITION     = @INSPECTION_CLUTCH_CONDITION,
        INSPECTION_GEARBOX_CONDITION    = @INSPECTION_GEARBOX_CONDITION,
        INSPECTION_SUSPENSION_CONDITION = @INSPECTION_SUSPENSION_CONDITION,
        INSPECTION_LIGHTS_CONDITION     = @INSPECTION_LIGHTS_CONDITION,
        INSPECTION_OIL_LEVEL            = @INSPECTION_OIL_LEVEL,
        INSPECTION_COOLANT_LEVEL        = @INSPECTION_COOLANT_LEVEL,
        INSPECTION_REMARKS             = @INSPECTION_REMARKS,
        INSPECTION_CONDITION           = @INSPECTION_CONDITION,
        WORK_CATEGORY                  = @WORK_CATEGORY,
        WORK_DESCRIPTION               = @WORK_DESCRIPTION,
        WORK_MECHANIC                  = @WORK_MECHANIC,
        LABOUR_HOURS                   = @LABOUR_HOURS,
        WORK_REMARKS                   = @WORK_REMARKS,
        SERVICE_REPLACED_PARTS        = @SERVICE_REPLACED_PARTS,
        TOTAL_SPARE_PARTS_COST        = @TOTAL_SPARE_PARTS_COST,
        OTHER_CHARGES                 = @OTHER_CHARGES,
        FINAL_INSPECTION_REMARKS      = @FINAL_INSPECTION_REMARKS,
        LINK_ID                         = ISNULL(@LINK_ID, LINK_ID),
        MODIFIED_BY                     = @USER,
        MODIFIED_DATE                   = GETDATE(),
        MODIFIED_MAC_ADDRESS            = @MAC_ADDRESS
    WHERE JC_NO = @JC_NO;

    SELECT '' AS STATUS, 'Job card updated successfully.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ====================== 15.11 DELETE HEADER ======================== */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_TRUCK_SERVICE_JOB_CARD_HDR]
    @JC_NO       VARCHAR(50),
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
               WHERE JC_NO = @JC_NO AND STATUS_ENTRY NOT IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Submitted or completed job card cannot be deleted.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    DELETE FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] WHERE JC_NO = @JC_NO;
    DELETE FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO;

    SELECT '' AS STATUS, 'Job card deleted successfully.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ======================== 15.12 SAVE DETAIL ======================== */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_TRUCK_SERVICE_JOB_CARD_DTL]
(
    @JC_NO              VARCHAR(50),
    @LINE_NO            INT           = NULL,
    @PRODUCT_ID         INT           = NULL,
    @PRODUCT_NAME       VARCHAR(200)  = NULL,
    @PRODUCT_AMOUNT     DECIMAL(18,2) = NULL,
    @OLD_SERIAL_NO      VARCHAR(100)  = NULL,
    @NEW_SERIAL_NO      VARCHAR(100)  = NULL,
    @CHANGED_BY_EMP_ID  INT           = NULL,
    @CHANGED_BY_NAME    VARCHAR(150)  = NULL,
    @CHANGED_DATE       DATETIME      = NULL,
    @REASON             VARCHAR(500)  = NULL,
    @REMARKS            VARCHAR(500)  = NULL,
    @WORK_DESCRIPTION   VARCHAR(500)  = NULL,
    @PRODUCT_CODE       VARCHAR(100)  = NULL,
    @REQUIRED_QUANTITY  INT           = NULL,
    @AVAILABLE_STOCK    DECIMAL(18,2) = NULL,
    @UNIT               VARCHAR(50)   = NULL,
    @ESTIMATED_PRICE    DECIMAL(18,2) = NULL,
    @TOTAL_AMOUNT       DECIMAL(18,2) = NULL,
    @USER               VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS        VARCHAR(50)   = 'WEB',
    @LINK_ID            INT           = NULL
)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
                   WHERE JC_NO = @JC_NO AND STATUS_ENTRY IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Product changes can be edited only on a draft or rejected job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NULLIF(LTRIM(RTRIM(ISNULL(@PRODUCT_NAME, ''))), '') IS NULL
       AND (@PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0)
    BEGIN
        SELECT 'Error' AS STATUS, 'Product is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PRODUCT_AMOUNT IS NOT NULL AND @PRODUCT_AMOUNT < 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Product amount cannot be negative.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    /* Serial numbers are optional for general work lines. */

    IF NULLIF(LTRIM(RTRIM(ISNULL(@NEW_SERIAL_NO, ''))), '') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
           WHERE JC_NO = @JC_NO
             AND UPPER(LTRIM(RTRIM(NEW_SERIAL_NO))) = UPPER(LTRIM(RTRIM(@NEW_SERIAL_NO)))
       )
    BEGIN
        SELECT 'Error' AS STATUS, 'The same new serial number is already used in this job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @LINE_NO IS NULL OR @LINE_NO <= 0
    BEGIN
        SELECT @LINE_NO = ISNULL(MAX(LINE_NO), 0) + 1
        FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
        WHERE JC_NO = @JC_NO;
    END

    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
    (
        JC_NO, LINE_NO, PRODUCT_ID, PRODUCT_NAME, PRODUCT_AMOUNT,
        OLD_SERIAL_NO, NEW_SERIAL_NO,
        CHANGED_BY_EMP_ID, CHANGED_BY_NAME, CHANGED_DATE, REASON, REMARKS,
        WORK_DESCRIPTION, PRODUCT_CODE, REQUIRED_QUANTITY, AVAILABLE_STOCK, UNIT,
        ESTIMATED_PRICE, TOTAL_AMOUNT, LINK_ID,
        CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @JC_NO, @LINE_NO,
        CASE WHEN @PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0 THEN NULL ELSE @PRODUCT_ID END,
        NULLIF(LTRIM(RTRIM(@PRODUCT_NAME)), ''), @PRODUCT_AMOUNT,
        NULLIF(LTRIM(RTRIM(@OLD_SERIAL_NO)), ''),
        NULLIF(LTRIM(RTRIM(@NEW_SERIAL_NO)), ''),
        @CHANGED_BY_EMP_ID, NULLIF(LTRIM(RTRIM(@CHANGED_BY_NAME)), ''),
        @CHANGED_DATE, @REASON, @REMARKS,
        NULLIF(LTRIM(RTRIM(@WORK_DESCRIPTION)), ''), NULLIF(LTRIM(RTRIM(@PRODUCT_CODE)), ''),
        @REQUIRED_QUANTITY, @AVAILABLE_STOCK, NULLIF(LTRIM(RTRIM(@UNIT)), ''),
        @ESTIMATED_PRICE, @TOTAL_AMOUNT, @LINK_ID,
        @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    SELECT '' AS STATUS, 'Product change saved successfully.' AS MESSAGE, CAST(SCOPE_IDENTITY() AS VARCHAR(20)) AS DATA;
END
GO

/* ======================= 15.13 UPDATE DETAIL ======================= */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_TRUCK_SERVICE_JOB_CARD_DTL]
(
    @JC_DTL_ID          INT,
    @PRODUCT_ID         INT           = NULL,
    @PRODUCT_NAME       VARCHAR(200)  = NULL,
    @PRODUCT_AMOUNT     DECIMAL(18,2) = NULL,
    @OLD_SERIAL_NO      VARCHAR(100) = NULL,
    @NEW_SERIAL_NO      VARCHAR(100) = NULL,
    @CHANGED_BY_EMP_ID  INT          = NULL,
    @CHANGED_BY_NAME    VARCHAR(150) = NULL,
    @CHANGED_DATE       DATETIME     = NULL,
    @REASON             VARCHAR(500) = NULL,
    @REMARKS            VARCHAR(500) = NULL,
    @WORK_DESCRIPTION   VARCHAR(500) = NULL,
    @PRODUCT_CODE       VARCHAR(100) = NULL,
    @REQUIRED_QUANTITY  INT          = NULL,
    @AVAILABLE_STOCK    DECIMAL(18,2) = NULL,
    @UNIT               VARCHAR(50)  = NULL,
    @ESTIMATED_PRICE    DECIMAL(18,2) = NULL,
    @TOTAL_AMOUNT       DECIMAL(18,2) = NULL,
    @USER               VARCHAR(50)  = 'Admin',
    @MAC_ADDRESS        VARCHAR(50)  = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @JC_NO VARCHAR(50);
    SELECT @JC_NO = JC_NO FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] WHERE SNO = @JC_DTL_ID;

    IF @JC_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Product change line not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
                   WHERE JC_NO = @JC_NO AND STATUS_ENTRY IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Product changes can be edited only on a draft or rejected job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NULLIF(LTRIM(RTRIM(ISNULL(@PRODUCT_NAME, ''))), '') IS NULL
       AND (@PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0)
    BEGIN
        SELECT 'Error' AS STATUS, 'Product is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PRODUCT_AMOUNT IS NOT NULL AND @PRODUCT_AMOUNT < 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Product amount cannot be negative.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    /* Serial numbers are optional for general work lines. */

    IF NULLIF(LTRIM(RTRIM(ISNULL(@NEW_SERIAL_NO, ''))), '') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
           WHERE JC_NO = @JC_NO AND SNO <> @JC_DTL_ID
             AND UPPER(LTRIM(RTRIM(NEW_SERIAL_NO))) = UPPER(LTRIM(RTRIM(@NEW_SERIAL_NO)))
       )
    BEGIN
        SELECT 'Error' AS STATUS, 'The same new serial number is already used in this job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
    SET PRODUCT_ID         = CASE WHEN @PRODUCT_ID IS NULL OR @PRODUCT_ID <= 0 THEN NULL ELSE @PRODUCT_ID END,
        PRODUCT_NAME       = NULLIF(LTRIM(RTRIM(@PRODUCT_NAME)), ''),
        PRODUCT_AMOUNT     = @PRODUCT_AMOUNT,
        OLD_SERIAL_NO      = NULLIF(LTRIM(RTRIM(@OLD_SERIAL_NO)), ''),
        NEW_SERIAL_NO      = NULLIF(LTRIM(RTRIM(@NEW_SERIAL_NO)), ''),
        CHANGED_BY_EMP_ID  = @CHANGED_BY_EMP_ID,
        CHANGED_BY_NAME    = NULLIF(LTRIM(RTRIM(@CHANGED_BY_NAME)), ''),
        CHANGED_DATE       = ISNULL(@CHANGED_DATE, CHANGED_DATE),
        REASON             = @REASON,
        REMARKS            = @REMARKS,
        WORK_DESCRIPTION   = NULLIF(LTRIM(RTRIM(@WORK_DESCRIPTION)), ''),
        PRODUCT_CODE       = NULLIF(LTRIM(RTRIM(@PRODUCT_CODE)), ''),
        REQUIRED_QUANTITY  = @REQUIRED_QUANTITY,
        AVAILABLE_STOCK    = @AVAILABLE_STOCK,
        UNIT               = NULLIF(LTRIM(RTRIM(@UNIT)), ''),
        ESTIMATED_PRICE    = @ESTIMATED_PRICE,
        TOTAL_AMOUNT       = @TOTAL_AMOUNT,
        MODIFIED_BY        = @USER,
        MODIFIED_DATE      = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE SNO = @JC_DTL_ID;

    SELECT '' AS STATUS, 'Product change updated successfully.' AS MESSAGE, CAST(@JC_DTL_ID AS VARCHAR(20)) AS DATA;
END
GO

/* ======================= 15.14 DELETE DETAIL ======================= */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_TRUCK_SERVICE_JOB_CARD_DTL]
    @JC_DTL_ID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @JC_NO VARCHAR(50);
    SELECT @JC_NO = JC_NO FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] WHERE SNO = @JC_DTL_ID;

    IF @JC_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Product change line not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
                   WHERE JC_NO = @JC_NO AND STATUS_ENTRY IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Product changes can be edited only on a draft or rejected job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    DELETE FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] WHERE SNO = @JC_DTL_ID;

    SELECT '' AS STATUS, 'Product change deleted successfully.' AS MESSAGE, CAST(@JC_DTL_ID AS VARCHAR(20)) AS DATA;
END
GO

/* ============= 15.14b SAVE LINE SERIALS AT COMPLETION ============== */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_TRUCK_SERVICE_JOB_CARD_DTL_SERIAL]
(
    @JC_DTL_ID      INT,
    @OLD_SERIAL_NO  VARCHAR(100) = NULL,
    @NEW_SERIAL_NO  VARCHAR(100) = NULL,
    @USER           VARCHAR(50)  = 'Admin',
    @MAC_ADDRESS    VARCHAR(50)  = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @JC_NO VARCHAR(50);
    SELECT @JC_NO = JC_NO
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
    WHERE SNO = @JC_DTL_ID;

    IF @JC_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Product change line not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (
        SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
        WHERE JC_NO = @JC_NO AND STATUS_ENTRY = 'AP'
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'Serial numbers can be entered only on an approved job card awaiting completion.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NULLIF(LTRIM(RTRIM(ISNULL(@NEW_SERIAL_NO, ''))), '') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
           WHERE JC_NO = @JC_NO
             AND SNO <> @JC_DTL_ID
             AND UPPER(LTRIM(RTRIM(NEW_SERIAL_NO))) = UPPER(LTRIM(RTRIM(@NEW_SERIAL_NO)))
       )
    BEGIN
        SELECT 'Error' AS STATUS, 'The same new serial number is already used in this job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
    SET OLD_SERIAL_NO        = NULLIF(LTRIM(RTRIM(@OLD_SERIAL_NO)), ''),
        NEW_SERIAL_NO        = NULLIF(LTRIM(RTRIM(@NEW_SERIAL_NO)), ''),
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE SNO = @JC_DTL_ID;

    SELECT '' AS STATUS, 'Serial numbers saved successfully.' AS MESSAGE, CAST(@JC_DTL_ID AS VARCHAR(20)) AS DATA;
END
GO

/* ======================== 15.15 SUBMIT JOB CARD ==================== */
CREATE OR ALTER PROCEDURE [VMaster].[SUBMIT_TRUCK_SERVICE_JOB_CARD]
    @JC_NO       VARCHAR(50),
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
               WHERE JC_NO = @JC_NO AND STATUS_ENTRY NOT IN ('DR', 'RJ'))
    BEGIN
        SELECT 'Error' AS STATUS, 'Only a draft or rejected job card can be submitted for approval.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
               WHERE JC_NO = @JC_NO AND (PROBLEM IS NULL OR LTRIM(RTRIM(PROBLEM)) = ''))
    BEGIN
        SELECT 'Error' AS STATUS, 'Problem / complaint is required before submitting.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    SET STATUS_ENTRY = 'PA',
        SUBMITTED_BY = @USER,
        SUBMITTED_DATE = GETDATE(),
        SECTION_HEAD_RESPONSE_PERSON_EMP_ID = NULL,
        SECTION_HEAD_RESPONSE_DATE = NULL,
        SECTION_HEAD_RESPONSE_STATUS = 'Pending',
        SECTION_HEAD_RESPONSE_REMARKS = NULL,
        FINAL_RESPONSE_PERSON = NULL,
        FINAL_RESPONSE_DATE = NULL,
        FINAL_RESPONSE_STATUS = 'Pending',
        FINAL_RESPONSE_REMARKS = NULL,
        MODIFIED_BY = @USER,
        MODIFIED_DATE = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE JC_NO = @JC_NO;

    SELECT '' AS STATUS, 'Job card submitted for approval.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ======================== 15.16 APPROVE JOB CARD =================== */
CREATE OR ALTER PROCEDURE [VMaster].[APPROVE_TRUCK_SERVICE_JOB_CARD]
    @JC_NO       VARCHAR(50),
    @APPROVER_EMP_ID INT = NULL,
    @REMARKS     VARCHAR(500) = NULL,
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
                   WHERE JC_NO = @JC_NO AND STATUS_ENTRY = 'PA')
    BEGIN
        SELECT 'Error' AS STATUS, 'Only a pending job card can be approved.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    SET STATUS_ENTRY = 'AP',
        SECTION_HEAD_RESPONSE_PERSON_EMP_ID = @APPROVER_EMP_ID,
        SECTION_HEAD_RESPONSE_DATE = GETDATE(),
        SECTION_HEAD_RESPONSE_STATUS = 'Approved',
        SECTION_HEAD_RESPONSE_REMARKS = @REMARKS,
        FINAL_RESPONSE_PERSON = @USER,
        FINAL_RESPONSE_DATE = GETDATE(),
        FINAL_RESPONSE_STATUS = 'Approved',
        FINAL_RESPONSE_REMARKS = @REMARKS,
        MODIFIED_BY = @USER,
        MODIFIED_DATE = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE JC_NO = @JC_NO;

    SELECT '' AS STATUS, 'Job card approved successfully.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ========================= 15.17 REJECT JOB CARD =================== */
CREATE OR ALTER PROCEDURE [VMaster].[REJECT_TRUCK_SERVICE_JOB_CARD]
    @JC_NO       VARCHAR(50),
    @APPROVER_EMP_ID INT = NULL,
    @REMARKS     VARCHAR(500),
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;

    IF @REMARKS IS NULL OR LTRIM(RTRIM(@REMARKS)) = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'Rejection reason is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] WHERE JC_NO = @JC_NO)
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
                   WHERE JC_NO = @JC_NO AND STATUS_ENTRY = 'PA')
    BEGIN
        SELECT 'Error' AS STATUS, 'Only a pending job card can be rejected.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    SET STATUS_ENTRY = 'RJ',
        SECTION_HEAD_RESPONSE_PERSON_EMP_ID = @APPROVER_EMP_ID,
        SECTION_HEAD_RESPONSE_DATE = GETDATE(),
        SECTION_HEAD_RESPONSE_STATUS = 'Rejected',
        SECTION_HEAD_RESPONSE_REMARKS = @REMARKS,
        FINAL_RESPONSE_PERSON = @USER,
        FINAL_RESPONSE_DATE = GETDATE(),
        FINAL_RESPONSE_STATUS = 'Rejected',
        FINAL_RESPONSE_REMARKS = @REMARKS,
        MODIFIED_BY = @USER,
        MODIFIED_DATE = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE JC_NO = @JC_NO;

    SELECT '' AS STATUS, 'Job card rejected.' AS MESSAGE, @JC_NO AS DATA;
END
GO

/* ======================= 15.18 COMPLETE SERVICE ==================== */
CREATE OR ALTER PROCEDURE [VMaster].[COMPLETE_TRUCK_SERVICE_JOB_CARD]
(
    @JC_NO                   VARCHAR(50),
    @SERVICE_DONE_DATE       DATETIME,
    @SERVICE_DONE_ODOMETER   DECIMAL(18,2),
    @WORK_DONE               VARCHAR(2000),
    @SERVICED_BY_EMP_ID      INT,
    @SERVICE_COST            DECIMAL(18,2) = NULL,
    @NEXT_SERVICE_DUE_KM     DECIMAL(18,2) = NULL,
    @NEXT_SERVICE_DUE_DATE   DATETIME      = NULL,
    @SERVICE_REMARKS         VARCHAR(1000) = NULL,
    @USER                    VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS             VARCHAR(50)   = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TRUCK_ID INT, @HEADER_ODOMETER DECIMAL(18,2), @STATUS VARCHAR(20);

    SELECT @TRUCK_ID = TRUCK_ID,
           @HEADER_ODOMETER = ODOMETER,
           @STATUS = STATUS_ENTRY
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    WHERE JC_NO = @JC_NO;

    IF @TRUCK_ID IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @STATUS <> 'AP'
    BEGIN
        SELECT 'Error' AS STATUS, 'Only an approved job card can be completed.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @SERVICE_DONE_DATE IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Service date is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @SERVICE_DONE_ODOMETER IS NULL OR @SERVICE_DONE_ODOMETER < 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Service odometer is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @HEADER_ODOMETER IS NOT NULL AND @SERVICE_DONE_ODOMETER < @HEADER_ODOMETER
    BEGIN
        SELECT 'Error' AS STATUS, 'Service odometer cannot be less than the reported odometer.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @WORK_DONE IS NULL OR LTRIM(RTRIM(@WORK_DONE)) = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'Work done is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @SERVICED_BY_EMP_ID IS NULL OR @SERVICED_BY_EMP_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Serviced by is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (
        SELECT 1
        FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] D
        WHERE D.JC_NO = @JC_NO
          AND NULLIF(LTRIM(RTRIM(D.NEW_SERIAL_NO)), '') IS NOT NULL
        GROUP BY UPPER(LTRIM(RTRIM(D.NEW_SERIAL_NO)))
        HAVING COUNT(1) > 1
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'The same new serial number is used more than once in this job card.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (
        SELECT 1
        FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] D
        INNER JOIN [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT] L
            ON UPPER(LTRIM(RTRIM(L.SERIAL_NO))) = UPPER(LTRIM(RTRIM(D.NEW_SERIAL_NO)))
        WHERE D.JC_NO = @JC_NO
          AND NULLIF(LTRIM(RTRIM(D.NEW_SERIAL_NO)), '') IS NOT NULL
          AND L.STATUS_MASTER = 'AC'
          AND NOT (
              L.TRUCK_ID = @TRUCK_ID
              AND (
                  (D.PRODUCT_ID IS NOT NULL AND L.PRODUCT_ID = D.PRODUCT_ID)
                  OR (D.PRODUCT_ID IS NULL
                      AND UPPER(LTRIM(RTRIM(L.PRODUCT_NAME))) = UPPER(LTRIM(RTRIM(D.PRODUCT_NAME))))
              )
              AND UPPER(LTRIM(RTRIM(L.SERIAL_NO))) = UPPER(LTRIM(RTRIM(D.OLD_SERIAL_NO)))
          )
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'One of the new serial numbers is already installed on another truck.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @D_PRODUCT_ID INT,
                @D_PRODUCT_NAME VARCHAR(200),
                @D_OLD_SERIAL VARCHAR(100),
                @D_NEW_SERIAL VARCHAR(100),
                @D_CHANGED_BY INT;

        DECLARE detail_cursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT PRODUCT_ID,
                   NULLIF(LTRIM(RTRIM(PRODUCT_NAME)), ''),
                   NULLIF(LTRIM(RTRIM(OLD_SERIAL_NO)), ''),
                   NULLIF(LTRIM(RTRIM(NEW_SERIAL_NO)), ''),
                   CHANGED_BY_EMP_ID
            FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL]
            WHERE JC_NO = @JC_NO
            ORDER BY LINE_NO, SNO;

        OPEN detail_cursor;

        FETCH NEXT FROM detail_cursor INTO @D_PRODUCT_ID, @D_PRODUCT_NAME, @D_OLD_SERIAL, @D_NEW_SERIAL, @D_CHANGED_BY;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            IF @D_OLD_SERIAL IS NOT NULL
            BEGIN
                UPDATE [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
                SET STATUS_MASTER = 'IN',
                    REPLACED_DATE = @SERVICE_DONE_DATE,
                    REPLACED_BY_EMP_ID = @SERVICED_BY_EMP_ID,
                    REPLACEMENT_JC_NO = @JC_NO,
                    MODIFIED_BY = @USER,
                    MODIFIED_DATE = GETDATE(),
                    MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
                WHERE TRUCK_ID = @TRUCK_ID
                  AND SERIAL_NO = @D_OLD_SERIAL
                  AND (
                      (@D_PRODUCT_ID IS NOT NULL AND PRODUCT_ID = @D_PRODUCT_ID)
                      OR (@D_PRODUCT_ID IS NULL
                          AND UPPER(LTRIM(RTRIM(PRODUCT_NAME))) = UPPER(LTRIM(RTRIM(@D_PRODUCT_NAME))))
                  )
                  AND STATUS_MASTER = 'AC';
            END

            IF @D_NEW_SERIAL IS NOT NULL
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
                    WHERE SERIAL_NO = @D_NEW_SERIAL AND STATUS_MASTER = 'AC'
                )
                BEGIN
                    ROLLBACK TRANSACTION;
                    SELECT 'Error' AS STATUS, 'Serial number ' + @D_NEW_SERIAL + ' is already active.' AS MESSAGE, '' AS DATA;
                    RETURN;
                END

                INSERT INTO [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT]
                (
                    TRUCK_ID, PRODUCT_ID, PRODUCT_NAME, SERIAL_NO, INSTALLED_DATE,
                    INSTALLED_BY_EMP_ID, JOB_CARD_NO, STATUS_MASTER,
                    CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
                    MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
                )
                VALUES
                (
                    @TRUCK_ID, @D_PRODUCT_ID, @D_PRODUCT_NAME, @D_NEW_SERIAL, @SERVICE_DONE_DATE,
                    ISNULL(@D_CHANGED_BY, @SERVICED_BY_EMP_ID), @JC_NO, 'AC',
                    @USER, GETDATE(), @MAC_ADDRESS,
                    @USER, GETDATE(), @MAC_ADDRESS
                );
            END

            FETCH NEXT FROM detail_cursor INTO @D_PRODUCT_ID, @D_PRODUCT_NAME, @D_OLD_SERIAL, @D_NEW_SERIAL, @D_CHANGED_BY;
        END

        CLOSE detail_cursor;
        DEALLOCATE detail_cursor;

        UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
        SET STATUS_ENTRY = 'CL',
            JOB_CARD_STATUS = CASE
                WHEN UPPER(ISNULL(LTRIM(RTRIM(JOB_CARD_STATUS)), '')) = 'CLOSED' THEN JOB_CARD_STATUS
                ELSE 'COMPLETED'
            END,
            SERVICE_DONE_DATE = @SERVICE_DONE_DATE,
            SERVICE_DONE_ODOMETER = @SERVICE_DONE_ODOMETER,
            WORK_DONE = @WORK_DONE,
            SERVICED_BY_EMP_ID = @SERVICED_BY_EMP_ID,
            SERVICE_COST = @SERVICE_COST,
            NEXT_SERVICE_DUE_KM = @NEXT_SERVICE_DUE_KM,
            NEXT_SERVICE_DUE_DATE = @NEXT_SERVICE_DUE_DATE,
            SERVICE_REMARKS = @SERVICE_REMARKS,
            MODIFIED_BY = @USER,
            MODIFIED_DATE = GETDATE(),
            MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
        WHERE JC_NO = @JC_NO;

        COMMIT TRANSACTION;

        SELECT '' AS STATUS, 'Service completed and serial ledger updated.' AS MESSAGE, @JC_NO AS DATA;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        IF CURSOR_STATUS('local', 'detail_cursor') >= 0
        BEGIN
            CLOSE detail_cursor;
            DEALLOCATE detail_cursor;
        END
        SELECT 'Error' AS STATUS, ERROR_MESSAGE() AS MESSAGE, '' AS DATA;
    END CATCH
END
GO

/* =================== 15.19 INSTALLED PRODUCT LOOKUP ================ */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_INSTALLED_PRODUCTS]
    @TRUCK_ID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        L.SNO,
        L.TRUCK_ID,
        T.TRUCK_NO,
        L.PRODUCT_ID,
        COALESCE(NULLIF(LTRIM(RTRIM(L.PRODUCT_NAME)), ''), P.PRODUCT_NAME) AS PRODUCT_NAME,
        L.SERIAL_NO,
        L.INSTALLED_DATE,
        L.INSTALLED_BY_EMP_ID,
        LTRIM(RTRIM(
            ISNULL(IE.INT_TITLES + ' ', '') +
            ISNULL(IE.FIRST_NAME + ' ', '') +
            ISNULL(IE.MIDDLE_NAME + ' ', '') +
            ISNULL(IE.LAST_NAME, '')
        )) AS INSTALLED_BY_NAME,
        L.JOB_CARD_NO,
        L.STATUS_MASTER
    FROM [VMaster].[TBL_TRUCK_INSTALLED_PRODUCT] L
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr] T
        ON T.TRUCK_ID = L.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_PRODUCT_MASTER] P
        ON P.PRODUCT_ID = L.PRODUCT_ID
    LEFT JOIN [VPayEntries].[NEW_EMPLOYEE_DATABASE] IE
        ON IE.EMP_ID = L.INSTALLED_BY_EMP_ID
    WHERE (@TRUCK_ID IS NULL OR L.TRUCK_ID = @TRUCK_ID)
      AND L.STATUS_MASTER = 'AC'
    ORDER BY P.PRODUCT_NAME, L.SERIAL_NO;
END
GO

/* ================= 15.20 MENU + ROLE MAPPING ======================= */
DECLARE @SERVICE_SUB_MENU_ID INT = (
    SELECT SUB_MENU_ID FROM [VMaster].[TBL_SUB_MENU]
    WHERE SUB_MENU_NAME = 'Fleet & Logistics'
);

IF @SERVICE_SUB_MENU_ID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE LINK_LOCATION = '/truck-service')
BEGIN
    DECLARE @SERVICE_LINK_SEQ INT = ISNULL((
        SELECT MAX(LINK_SEQ_ID) FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE SUB_MENU_ID = @SERVICE_SUB_MENU_ID
    ), 0) + 1;

    INSERT INTO [VMaster].[TBL_LINKS_AND_PAGES]
    (
        SUB_MENU_ID, LINK_NAME, PAGE_ACTION, REDIRECTION_TYPE, LINK_LOCATION,
        LINK_SEQ_ID, STYLE_CSS, STATUS_MASTER, CREATED_BY, CREATED_DATE
    )
    VALUES
    (
        @SERVICE_SUB_MENU_ID, 'Truck Service', '/truck-service', 'internal', '/truck-service',
        @SERVICE_LINK_SEQ, 'Route', 'AC', 'System', GETDATE()
    );

    DECLARE @SERVICE_LINK_ID INT = SCOPE_IDENTITY();

    INSERT INTO [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    (
        ROLE_ID_ROLE_TO_LINK, LINK_ID_ROLE_TO_LINK, STATUS_ROLE_TO_LINK,
        CREATED_USER_ROLE_TO_LINK, CREATED_DATE_ROLE_TO_LINK, CREATED_MAC_ADDR_ROLE_TO_LINK
    )
    SELECT R.ROLE_ID, @SERVICE_LINK_ID, 'AC', 'System', GETDATE(), 'WEB'
    FROM [VMaster].[TBL_ROLE_MASTER] R
    WHERE R.ROLE_NAME IN ('Admin', 'Manager', 'super Admin', 'super Admin 02')
      AND NOT EXISTS (
          SELECT 1 FROM [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE] X
          WHERE X.ROLE_ID_ROLE_TO_LINK = R.ROLE_ID
            AND X.LINK_ID_ROLE_TO_LINK = @SERVICE_LINK_ID
      );

    PRINT 'Truck Service menu link added (LINK_ID = ' + CAST(@SERVICE_LINK_ID AS VARCHAR(10)) + ').';
END
ELSE
    PRINT 'Truck Service menu link already exists or Fleet & Logistics sub menu missing.';
GO
