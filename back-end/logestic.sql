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

/* ============================== 4. SHOW ============================ */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_TRIP]
    @STATUS    VARCHAR(20) = NULL,   -- ALL / CF (draft) / CL (completed)
    @TRUCK_ID  INT         = NULL,
    @FROM_DATE DATETIME    = NULL,
    @TO_DATE   DATETIME    = NULL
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
    WHERE (
            @STATUS IS NULL OR LTRIM(RTRIM(@STATUS)) = ''
            OR UPPER(@STATUS) = 'ALL'
            OR (UPPER(@STATUS) = 'CF' AND H.STATUS_ENTRY = 'CF')
            OR (UPPER(@STATUS) = 'CL' AND H.STATUS_ENTRY = 'CL')
          )
      AND (@TRUCK_ID  IS NULL OR H.TRUCK_ID = @TRUCK_ID)
      AND (@FROM_DATE IS NULL OR H.TRIP_DATE >= @FROM_DATE)
      AND (@TO_DATE   IS NULL OR H.TRIP_DATE < DATEADD(DAY, 1, @TO_DATE))
    ORDER BY H.TRIP_DATE DESC, H.SNO DESC;
END
GO

/* ============================ 5. GET HDR =========================== */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_TRIP_HDR]
    @TRIP_NO VARCHAR(50)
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
    WHERE H.TRIP_NO = @TRIP_NO;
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

    INSERT INTO [VMaster].[TBL_TRUCK_TRIP_HDR]
    (
        TRIP_NO, TRIP_DATE, TRUCK_ID, DRIVER_EMP_ID, DRIVER_NAME, DRIVER_PHONE,
        TRIP_TEMPLATE_ID, FROM_LOCATION_ID, TO_LOCATION_ID, DESTINATION, PURPOSE,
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
        @OUT_TIME, @OUT_ODOMETER, @OUT_FUEL_LEVEL,
        @IN_TIME, @IN_ODOMETER, @IN_FUEL_LEVEL,
        CASE WHEN @IN_ODOMETER IS NOT NULL AND @OUT_ODOMETER IS NOT NULL
             THEN @IN_ODOMETER - @OUT_ODOMETER ELSE NULL END,
        ISNULL(@STATUS_ID, 2), ISNULL(NULLIF(@STATUS_ENTRY, ''), 'CF'), @REMARKS, @LINK_ID,
        @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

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

    BEGIN TRANSACTION;

    DELETE FROM [VMaster].[TBL_TRUCK_TRIP_DTL] WHERE TRIP_NO = @TRIP_NO;
    DELETE FROM [VMaster].[TBL_TRUCK_TRIP_HDR] WHERE TRIP_NO = @TRIP_NO;

    COMMIT TRANSACTION;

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
