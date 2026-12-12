/* =====================================================================
   fuel_entry.sql
   Fuel Entry (litres filled against a truck / driver)
   ---------------------------------------------------------------------
   Table : VMaster.TBL_FUEL_ENTRY
   SPs   : VMaster.SHOW_FUEL_ENTRY
           VMaster.GET_FUEL_ENTRY
           VMaster.SAVE_FUEL_ENTRY
           VMaster.UPDATE_FUEL_ENTRY
           VMaster.DELETE_FUEL_ENTRY   (soft delete: STATUS = 0)
   Menu  : Masters > Fleet & Logistics > Fuel (after Truck Trip Log)
   ---------------------------------------------------------------------
   Safe to re-run: the table is created only when missing, SPs use
   CREATE OR ALTER, and the menu insert is guarded by LINK_LOCATION.
   STATUS: 1 = Active, 0 = Inactive (soft deleted).
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ============================== 1. TABLE =========================== */
IF OBJECT_ID('VMaster.TBL_FUEL_ENTRY', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_FUEL_ENTRY]
    (
        FUEL_ENTRY_ID        INT IDENTITY(1,1) NOT NULL,
        FUEL_DATETIME        DATETIME      NOT NULL CONSTRAINT DF_FUEL_ENTRY_DATETIME DEFAULT (GETDATE()),
        TRUCK_ID             INT           NOT NULL,
        DRIVER_EMP_ID        INT           NULL,
        DRIVER_NAME          VARCHAR(100)  NULL,
        DRIVER_PHONE         VARCHAR(50)   NULL,
        FUEL_LTR             DECIMAL(10,2) NOT NULL,
        STATUS               TINYINT       NOT NULL CONSTRAINT DF_FUEL_ENTRY_STATUS DEFAULT (1),
        LINK_ID              INT           NULL,
        CREATED_BY           VARCHAR(50)   NULL,
        CREATED_DATE         DATETIME      NULL,
        CREATED_MAC_ADDRESS  VARCHAR(50)   NULL,
        MODIFIED_BY          VARCHAR(50)   NULL,
        MODIFIED_DATE        DATETIME      NULL,
        MODIFIED_MAC_ADDRESS VARCHAR(50)   NULL,
        CONSTRAINT PK_FUEL_ENTRY PRIMARY KEY CLUSTERED (FUEL_ENTRY_ID),
        CONSTRAINT FK_FUEL_ENTRY_TRUCK
            FOREIGN KEY (TRUCK_ID) REFERENCES [VMaster].[TBL_TRUCK_MASTER_hdr] (TRUCK_ID),
        CONSTRAINT FK_FUEL_ENTRY_DRIVER
            FOREIGN KEY (DRIVER_EMP_ID) REFERENCES [VMaster].[TBL_DRIVER_MASTER_HDR] (DRIVER_EMP_ID),
        CONSTRAINT CK_FUEL_ENTRY_LTR CHECK (FUEL_LTR > 0),
        CONSTRAINT CK_FUEL_ENTRY_STATUS CHECK (STATUS IN (0, 1))
    );

    PRINT 'VMaster.TBL_FUEL_ENTRY created.';
END
ELSE
    PRINT 'VMaster.TBL_FUEL_ENTRY already exists - skipped.';
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_FUEL_ENTRY') AND name = 'IX_FUEL_ENTRY_DATETIME'
)
    CREATE INDEX IX_FUEL_ENTRY_DATETIME
        ON [VMaster].[TBL_FUEL_ENTRY] (FUEL_DATETIME DESC, FUEL_ENTRY_ID DESC);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_FUEL_ENTRY') AND name = 'IX_FUEL_ENTRY_TRUCK'
)
    CREATE INDEX IX_FUEL_ENTRY_TRUCK
        ON [VMaster].[TBL_FUEL_ENTRY] (TRUCK_ID, FUEL_DATETIME DESC);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('VMaster.TBL_FUEL_ENTRY') AND name = 'IX_FUEL_ENTRY_STATUS'
)
    CREATE INDEX IX_FUEL_ENTRY_STATUS
        ON [VMaster].[TBL_FUEL_ENTRY] (STATUS, FUEL_DATETIME DESC);
GO

/* ============================== 2. SHOW ============================ */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_FUEL_ENTRY]
    @STATUS VARCHAR(10) = NULL   -- ALL / 1 (Active) / 0 (Inactive)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        F.FUEL_ENTRY_ID,
        F.FUEL_DATETIME,
        F.TRUCK_ID,
        T.TRUCK_NO,
        F.DRIVER_EMP_ID,
        COALESCE(NULLIF(F.DRIVER_NAME, ''), D.DRIVER_FULL_NAME) AS DRIVER_NAME,
        COALESCE(NULLIF(F.DRIVER_PHONE, ''), D.PHONE_NUMBER) AS DRIVER_PHONE,
        F.FUEL_LTR,
        F.STATUS,
        F.LINK_ID,
        F.CREATED_BY,
        F.CREATED_DATE,
        F.MODIFIED_BY,
        F.MODIFIED_DATE
    FROM [VMaster].[TBL_FUEL_ENTRY] F
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr] T ON T.TRUCK_ID = F.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR] D ON D.DRIVER_EMP_ID = F.DRIVER_EMP_ID
    WHERE (
            @STATUS IS NULL OR LTRIM(RTRIM(@STATUS)) = '' OR UPPER(@STATUS) = 'ALL'
            OR (LTRIM(RTRIM(@STATUS)) = '1' AND F.STATUS = 1)
            OR (LTRIM(RTRIM(@STATUS)) = '0' AND F.STATUS = 0)
          )
    ORDER BY F.FUEL_DATETIME DESC, F.FUEL_ENTRY_ID DESC;
END
GO

/* ============================== 3. GET ============================= */
CREATE OR ALTER PROCEDURE [VMaster].[GET_FUEL_ENTRY]
    @FUEL_ENTRY_ID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        F.FUEL_ENTRY_ID,
        F.FUEL_DATETIME,
        F.TRUCK_ID,
        T.TRUCK_NO,
        F.DRIVER_EMP_ID,
        COALESCE(NULLIF(F.DRIVER_NAME, ''), D.DRIVER_FULL_NAME) AS DRIVER_NAME,
        COALESCE(NULLIF(F.DRIVER_PHONE, ''), D.PHONE_NUMBER) AS DRIVER_PHONE,
        F.FUEL_LTR,
        F.STATUS,
        F.LINK_ID,
        F.CREATED_BY,
        F.CREATED_DATE,
        F.MODIFIED_BY,
        F.MODIFIED_DATE
    FROM [VMaster].[TBL_FUEL_ENTRY] F
    LEFT JOIN [VMaster].[TBL_TRUCK_MASTER_hdr] T ON T.TRUCK_ID = F.TRUCK_ID
    LEFT JOIN [VMaster].[TBL_DRIVER_MASTER_HDR] D ON D.DRIVER_EMP_ID = F.DRIVER_EMP_ID
    WHERE F.FUEL_ENTRY_ID = @FUEL_ENTRY_ID;
END
GO

/* ============================== 4. SAVE ============================ */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_FUEL_ENTRY]
(
    @FUEL_DATETIME DATETIME      = NULL,
    @TRUCK_ID      INT,
    @DRIVER_EMP_ID INT           = NULL,
    @DRIVER_NAME   VARCHAR(100)  = NULL,
    @DRIVER_PHONE  VARCHAR(50)   = NULL,
    @FUEL_LTR      DECIMAL(10,2),
    @LINK_ID       INT           = NULL,
    @USER          VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS   VARCHAR(50)   = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (
        SELECT 1 FROM [VMaster].[TBL_TRUCK_MASTER_hdr]
        WHERE TRUCK_ID = @TRUCK_ID AND UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'Selected truck is not available.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @FUEL_LTR IS NULL OR @FUEL_LTR <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Fuel quantity must be greater than 0.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @FUEL_DATETIME IS NULL
        SET @FUEL_DATETIME = GETDATE();

    INSERT INTO [VMaster].[TBL_FUEL_ENTRY]
    (
        FUEL_DATETIME, TRUCK_ID, DRIVER_EMP_ID, DRIVER_NAME, DRIVER_PHONE, FUEL_LTR,
        STATUS, LINK_ID, CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @FUEL_DATETIME, @TRUCK_ID, @DRIVER_EMP_ID, @DRIVER_NAME, @DRIVER_PHONE, @FUEL_LTR,
        1, @LINK_ID, @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    SELECT '' AS STATUS, 'Fuel entry saved successfully.' AS MESSAGE,
           CAST(SCOPE_IDENTITY() AS VARCHAR(50)) AS DATA;
END
GO

/* ============================= 5. UPDATE =========================== */
CREATE OR ALTER PROCEDURE [VMaster].[UPDATE_FUEL_ENTRY]
(
    @FUEL_ENTRY_ID INT,
    @FUEL_DATETIME DATETIME      = NULL,
    @TRUCK_ID      INT,
    @DRIVER_EMP_ID INT           = NULL,
    @DRIVER_NAME   VARCHAR(100)  = NULL,
    @DRIVER_PHONE  VARCHAR(50)   = NULL,
    @FUEL_LTR      DECIMAL(10,2),
    @LINK_ID       INT           = NULL,
    @USER          VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS   VARCHAR(50)   = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_FUEL_ENTRY] WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID)
    BEGIN
        SELECT 'Error' AS STATUS, 'Fuel entry not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (
        SELECT 1 FROM [VMaster].[TBL_FUEL_ENTRY]
        WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID AND STATUS = 0
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'Inactive fuel entry cannot be edited.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @TRUCK_ID IS NULL OR @TRUCK_ID <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Truck is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF NOT EXISTS (
        SELECT 1 FROM [VMaster].[TBL_TRUCK_MASTER_hdr]
        WHERE TRUCK_ID = @TRUCK_ID AND UPPER(ISNULL(STATUS_MASTER, '')) <> 'IN'
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'Selected truck is not available.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @FUEL_LTR IS NULL OR @FUEL_LTR <= 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Fuel quantity must be greater than 0.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_FUEL_ENTRY]
    SET FUEL_DATETIME        = ISNULL(@FUEL_DATETIME, FUEL_DATETIME),
        TRUCK_ID             = @TRUCK_ID,
        DRIVER_EMP_ID        = @DRIVER_EMP_ID,
        DRIVER_NAME          = @DRIVER_NAME,
        DRIVER_PHONE         = @DRIVER_PHONE,
        FUEL_LTR             = @FUEL_LTR,
        LINK_ID              = ISNULL(@LINK_ID, LINK_ID),
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID;

    SELECT '' AS STATUS, 'Fuel entry updated successfully.' AS MESSAGE,
           CAST(@FUEL_ENTRY_ID AS VARCHAR(50)) AS DATA;
END
GO

/* ============================= 6. DELETE =========================== */
/* Soft delete only: the row is kept and STATUS is set to 0 so the
   listing can show it as Inactive. */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_FUEL_ENTRY]
    @FUEL_ENTRY_ID INT,
    @USER          VARCHAR(50) = 'Admin',
    @MAC_ADDRESS   VARCHAR(50) = 'WEB'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_FUEL_ENTRY] WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID)
    BEGIN
        SELECT 'Error' AS STATUS, 'Fuel entry not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF EXISTS (
        SELECT 1 FROM [VMaster].[TBL_FUEL_ENTRY]
        WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID AND STATUS = 0
    )
    BEGIN
        SELECT 'Error' AS STATUS, 'Fuel entry is already inactive.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_FUEL_ENTRY]
    SET STATUS               = 0,
        MODIFIED_BY          = @USER,
        MODIFIED_DATE        = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE FUEL_ENTRY_ID = @FUEL_ENTRY_ID;

    SELECT '' AS STATUS, 'Fuel entry deleted successfully.' AS MESSAGE,
           CAST(@FUEL_ENTRY_ID AS VARCHAR(50)) AS DATA;
END
GO

/* ====================== 7. MENU + ROLE MAPPING ==================== */
DECLARE @SUB_MENU_ID INT = (
    SELECT SUB_MENU_ID FROM [VMaster].[TBL_SUB_MENU]
    WHERE SUB_MENU_NAME = 'Fleet & Logistics'
);

IF @SUB_MENU_ID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE LINK_LOCATION = '/fuel')
BEGIN
    DECLARE @TRIP_SEQ INT = (
        SELECT LINK_SEQ_ID FROM [VMaster].[TBL_LINKS_AND_PAGES]
        WHERE LINK_LOCATION = '/truck-trip-log'
    );

    IF @TRIP_SEQ IS NULL
        SET @TRIP_SEQ = ISNULL((
            SELECT MAX(LINK_SEQ_ID) FROM [VMaster].[TBL_LINKS_AND_PAGES] WHERE SUB_MENU_ID = @SUB_MENU_ID
        ), 0);

    /* Keep Fuel directly below Truck Trip Log by shifting the links that
       currently follow it. */
    UPDATE [VMaster].[TBL_LINKS_AND_PAGES]
    SET LINK_SEQ_ID = LINK_SEQ_ID + 1
    WHERE SUB_MENU_ID = @SUB_MENU_ID AND LINK_SEQ_ID > @TRIP_SEQ;

    INSERT INTO [VMaster].[TBL_LINKS_AND_PAGES]
    (
        SUB_MENU_ID, LINK_NAME, PAGE_ACTION, REDIRECTION_TYPE, LINK_LOCATION,
        LINK_SEQ_ID, STYLE_CSS, STATUS_MASTER, CREATED_BY, CREATED_DATE
    )
    VALUES
    (
        @SUB_MENU_ID, 'Fuel', '/fuel', 'internal', '/fuel',
        @TRIP_SEQ + 1, 'Fuel', 'AC', 'System', GETDATE()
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

    PRINT 'Fuel menu link added (LINK_ID = ' + CAST(@LINK_ID AS VARCHAR(10)) + ').';
END
ELSE
    PRINT 'Fuel menu link already exists or Fleet & Logistics sub menu missing.';
GO
