/* =====================================================================
   truck_service_completion_serials.sql
   ---------------------------------------------------------------------
   Serial numbers are captured when the service is completed, not when
   the job card is first raised.  An approved job card is read-only for
   the regular line editor, so completion uses this dedicated proctor to
   persist the Old / New serial numbers per line before calling
   COMPLETE_TRUCK_SERVICE_JOB_CARD (which posts them to
   TBL_TRUCK_INSTALLED_PRODUCT).

   Only allowed while the job card is Approved (STATUS_ENTRY = 'AP').
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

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
