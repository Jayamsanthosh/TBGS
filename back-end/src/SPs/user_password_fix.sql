/* =====================================================================
   USER PASSWORD SAFETY
   ---------------------------------------------------------------------
   The Users screen shows "Leave blank to keep current" on the password
   field, but UPDATE_USER_INFO_HDR used to write @PASSWORD straight into
   the row.  Saving any other change with the field blank therefore set
   PASSWORD = NULL, and LOGIN_USER (which compares PASSWORD = @PASSWORD)
   could never match that account again - the login page then reports
   "No access found for this username".

   Two guards:
     1. UPDATE keeps the stored password when the caller sends blank.
     2. SAVE refuses a blank password on a brand-new account.
   ===================================================================== */
ALTER PROCEDURE [VMaster].[SAVE_USER_INFO_HDR]
(
    @LOGIN_ID INT,
    @EMP_ID INT,
    @LOGIN_NAME VARCHAR(50),
    @PASSWORD VARCHAR(100),
    @ROLE VARCHAR(100),
    @MOBILE_NO VARCHAR(30),
    @MAIL_ID VARCHAR(150),
    @STOCK_SHOW_STATUS VARCHAR(10),
    @OUTSIDE_ACCESS_Y_N VARCHAR(20),
    @STATUS_MASTER VARCHAR(20),
    @REMARKS VARCHAR(1000),
    @USER VARCHAR(50),
    @MAC_ADDRESS VARCHAR(50),
    @LINK_ID INT
)
AS
BEGIN
    SET NOCOUNT ON;

    IF @PASSWORD IS NULL OR LTRIM(RTRIM(@PASSWORD)) = ''
    BEGIN
        SELECT 'error', 'Password is required for a new user', ''
        RETURN
    END

    IF EXISTS
    (
        SELECT 'CHECK EXISTS'
        FROM [VMaster].[TBL_USER_INFO_HDR]
        WHERE UPPER(LOGIN_NAME) = UPPER(@LOGIN_NAME)
    )
    BEGIN
        SELECT 'error', 'Login Name Already Exists', ''
        RETURN
    END

    INSERT INTO [VMaster].[TBL_USER_INFO_HDR]
    (
        Emp_Id,
        LOGIN_NAME,
        PASSWORD,
        ROLE,
        MOBILE_NO,
        MAIL_ID,
        STOCK_SHOW_STATUS,
        OUTSIDE_ACCESS_Y_N,
        STATUS_MASTER,
        REMARKS,
        CREATED_USER,
        CREATED_DATE,
        CREATED_MAC_ADDR,
        MODIFIED_USER,
        MODIFIED_DATE,
        MODIFIED_MAC_ADDR,
        LINK_ID
    )
    VALUES
    (
        @EMP_ID,
        @LOGIN_NAME,
        @PASSWORD,
        @ROLE,
        @MOBILE_NO,
        @MAIL_ID,
        @STOCK_SHOW_STATUS,
        @OUTSIDE_ACCESS_Y_N,
        @STATUS_MASTER,
        @REMARKS,
        @USER,
        GETDATE(),
        @MAC_ADDRESS,
        @USER,
        GETDATE(),
        @MAC_ADDRESS,
        @LINK_ID
    )

    SELECT '', 'Data Saved Successfully', SCOPE_IDENTITY()
END
GO

ALTER PROCEDURE [VMaster].[UPDATE_USER_INFO_HDR]
(
    @LOGIN_ID INT,
    @EMP_ID INT,
    @LOGIN_NAME VARCHAR(50),
    @PASSWORD VARCHAR(100),
    @ROLE VARCHAR(100),
    @MOBILE_NO VARCHAR(30),
    @MAIL_ID VARCHAR(150),
    @STOCK_SHOW_STATUS VARCHAR(10),
    @OUTSIDE_ACCESS_Y_N VARCHAR(20),
    @STATUS_MASTER VARCHAR(20),
    @REMARKS VARCHAR(1000),
    @USER VARCHAR(50),
    @MAC_ADDRESS VARCHAR(50),
    @LINK_ID INT
)
AS
BEGIN
    SET NOCOUNT ON

    IF EXISTS
    (
        SELECT 'check'
        FROM [VMaster].[TBL_USER_INFO_HDR]
        WHERE UPPER(LOGIN_NAME) = UPPER(@LOGIN_NAME)
          AND LOGIN_ID <> @LOGIN_ID
    )
    BEGIN
        SELECT 'error', 'Login Name Already Exists', ''
        RETURN
    END

    UPDATE [VMaster].[TBL_USER_INFO_HDR]
    SET
        Emp_Id = @EMP_ID,
        LOGIN_NAME = @LOGIN_NAME,
        /* Blank means "keep the current password", not "erase it". */
        PASSWORD = CASE
                       WHEN @PASSWORD IS NULL OR LTRIM(RTRIM(@PASSWORD)) = ''
                           THEN PASSWORD
                       ELSE @PASSWORD
                   END,
        ROLE = @ROLE,
        MOBILE_NO = @MOBILE_NO,
        MAIL_ID = @MAIL_ID,
        STOCK_SHOW_STATUS = @STOCK_SHOW_STATUS,
        OUTSIDE_ACCESS_Y_N = @OUTSIDE_ACCESS_Y_N,
        STATUS_MASTER = @STATUS_MASTER,
        REMARKS = @REMARKS,
        MODIFIED_USER = @USER,
        MODIFIED_DATE = GETDATE(),
        MODIFIED_MAC_ADDR = @MAC_ADDRESS,
        LINK_ID = @LINK_ID
    WHERE LOGIN_ID = @LOGIN_ID;

    SELECT '', 'Record Updated Successfully', @LOGIN_ID
END
GO
