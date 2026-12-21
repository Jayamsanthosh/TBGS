/* =====================================================================
   truck_service_photos.sql
   Truck Service Job Card - Before / After Service Photos
   ---------------------------------------------------------------------
   Stores the photos attached to a job card. The binary file is kept in
   CONTENT_DATA and is only returned by the single-photo GET procedure so
   the job card screen can list metadata without loading every image.
   Safe to re-run.
   ===================================================================== */
USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS', 'U') IS NULL
BEGIN
    CREATE TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS]
    (
        SNO                    INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        JC_NO                  VARCHAR(50)   NOT NULL,
        PHOTO_TYPE             VARCHAR(10)   NOT NULL,
        FILE_NAME              VARCHAR(255)  NOT NULL,
        CONTENT_TYPE           VARCHAR(100)  NULL,
        CONTENT_DATA           VARBINARY(MAX) NOT NULL,
        REMARKS                VARCHAR(200)  NULL,
        STATUS_MASTER          VARCHAR(20)   NOT NULL CONSTRAINT DF_TSJC_PHOTO_STATUS DEFAULT ('AC'),
        CREATED_BY             VARCHAR(50)   NULL,
        CREATED_DATE           DATETIME      NULL,
        CREATED_MAC_ADDRESS    VARCHAR(50)   NULL,
        MODIFIED_BY            VARCHAR(50)   NULL,
        MODIFIED_DATE          DATETIME      NULL,
        MODIFIED_MAC_ADDRESS   VARCHAR(50)   NULL,
        CONSTRAINT FK_TSJC_PHOTO_JC_NO FOREIGN KEY (JC_NO)
            REFERENCES [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] (JC_NO)
    );
    CREATE INDEX IX_TSJC_PHOTO_JC_NO ON [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS] (JC_NO, PHOTO_TYPE);
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS created.';
END
ELSE
BEGIN
    PRINT 'VMaster.TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS already exists - skipped.';
END
GO

/* --------------------- SHOW photos (metadata only) ---------------- */
CREATE OR ALTER PROCEDURE [VMaster].[SHOW_TRUCK_SERVICE_JOB_CARD_PHOTOS]
    @JC_NO VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        P.SNO,
        P.SNO AS PHOTO_ID,
        P.JC_NO,
        P.PHOTO_TYPE,
        P.FILE_NAME,
        P.CONTENT_TYPE,
        P.REMARKS,
        P.STATUS_MASTER,
        P.CREATED_BY,
        P.CREATED_DATE,
        P.MODIFIED_BY,
        P.MODIFIED_DATE
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS] P
    WHERE P.JC_NO = @JC_NO
      AND UPPER(ISNULL(P.STATUS_MASTER, 'AC')) <> 'IN'
    ORDER BY P.PHOTO_TYPE, P.SNO;
END
GO

/* ------------------------ GET one photo (file) --------------------- */
CREATE OR ALTER PROCEDURE [VMaster].[GET_TRUCK_SERVICE_JOB_CARD_PHOTO]
    @SNO INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        P.SNO,
        P.SNO AS PHOTO_ID,
        P.JC_NO,
        P.PHOTO_TYPE,
        P.FILE_NAME,
        P.CONTENT_TYPE,
        P.REMARKS,
        P.STATUS_MASTER,
        P.CREATED_BY,
        P.CREATED_DATE,
        P.MODIFIED_BY,
        P.MODIFIED_DATE,
        P.CONTENT_DATA
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS] P
    WHERE P.SNO = @SNO;
END
GO

/* ----------------------------- SAVE photo -------------------------- */
CREATE OR ALTER PROCEDURE [VMaster].[SAVE_TRUCK_SERVICE_JOB_CARD_PHOTO]
(
    @JC_NO        VARCHAR(50),
    @PHOTO_TYPE   VARCHAR(10),
    @FILE_NAME    VARCHAR(255),
    @CONTENT_TYPE VARCHAR(100)  = NULL,
    @CONTENT_DATA VARBINARY(MAX) = NULL,
    @REMARKS      VARCHAR(200)  = NULL,
    @USER         VARCHAR(50)   = 'Admin',
    @MAC_ADDRESS  VARCHAR(50)   = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    SET @PHOTO_TYPE = UPPER(LTRIM(RTRIM(ISNULL(@PHOTO_TYPE, ''))));
    SET @FILE_NAME = LTRIM(RTRIM(ISNULL(@FILE_NAME, '')));

    IF @JC_NO IS NULL OR LTRIM(RTRIM(@JC_NO)) = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'Job Card No is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    DECLARE @STATUS_ENTRY VARCHAR(20);
    SELECT @STATUS_ENTRY = STATUS_ENTRY
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    WHERE JC_NO = @JC_NO;

    IF @STATUS_ENTRY IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Job card not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF UPPER(ISNULL(@STATUS_ENTRY, '')) = 'CL'
    BEGIN
        SELECT 'Error' AS STATUS, 'Completed job card cannot be modified.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @PHOTO_TYPE NOT IN ('BEFORE', 'AFTER')
    BEGIN
        SELECT 'Error' AS STATUS, 'Photo type must be BEFORE or AFTER.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @FILE_NAME = ''
    BEGIN
        SELECT 'Error' AS STATUS, 'File name is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    IF @CONTENT_DATA IS NULL OR DATALENGTH(@CONTENT_DATA) = 0
    BEGIN
        SELECT 'Error' AS STATUS, 'Photo file is required.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    INSERT INTO [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS]
    (
        JC_NO, PHOTO_TYPE, FILE_NAME, CONTENT_TYPE, CONTENT_DATA, REMARKS,
        STATUS_MASTER,
        CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
        MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS
    )
    VALUES
    (
        @JC_NO, @PHOTO_TYPE, @FILE_NAME, @CONTENT_TYPE, @CONTENT_DATA, @REMARKS,
        'AC',
        @USER, GETDATE(), @MAC_ADDRESS,
        @USER, GETDATE(), @MAC_ADDRESS
    );

    DECLARE @SNO INT = SCOPE_IDENTITY();

    SELECT '' AS STATUS, 'Photo uploaded successfully.' AS MESSAGE, @SNO AS DATA;
END
GO

/* ---------------------------- DELETE photo ------------------------- */
CREATE OR ALTER PROCEDURE [VMaster].[DELETE_TRUCK_SERVICE_JOB_CARD_PHOTO]
(
    @SNO         INT,
    @USER        VARCHAR(50) = 'Admin',
    @MAC_ADDRESS VARCHAR(50) = 'WEB'
)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @JC_NO VARCHAR(50), @STATUS_ENTRY VARCHAR(20);

    SELECT @JC_NO = P.JC_NO
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS] P
    WHERE P.SNO = @SNO;

    IF @JC_NO IS NULL
    BEGIN
        SELECT 'Error' AS STATUS, 'Photo not found.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    SELECT @STATUS_ENTRY = STATUS_ENTRY
    FROM [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
    WHERE JC_NO = @JC_NO;

    IF UPPER(ISNULL(@STATUS_ENTRY, '')) = 'CL'
    BEGIN
        SELECT 'Error' AS STATUS, 'Completed job card cannot be modified.' AS MESSAGE, '' AS DATA;
        RETURN;
    END

    UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_PHOTOS]
    SET STATUS_MASTER = 'IN',
        MODIFIED_BY = @USER,
        MODIFIED_DATE = GETDATE(),
        MODIFIED_MAC_ADDRESS = @MAC_ADDRESS
    WHERE SNO = @SNO;

    SELECT '' AS STATUS, 'Photo removed successfully.' AS MESSAGE, @SNO AS DATA;
END
GO
