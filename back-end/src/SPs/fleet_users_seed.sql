/* =====================================================================
   fleet_users_seed.sql
   ---------------------------------------------------------------------
   1. Role-To-Link permissions for the transport office roles:
        Manager (2), super Admin 02 (6), super Admin (8) -> Truck Trip Log
        (293), Truck Service (294), Refill Fuel (295), Consignment Work (296).
   2. Mechanic role (ROLE_ID 14): Truck Service (294) only, so a mechanic
      can open the job cards and add / edit them.
   3. Mechanic designation + employee & login "Raju".
   4. Driver employee & login "Selva" for Refill Fuel (Driver role 13
      already holds link 295; Refill Fuel writes stay Admin / Manager only).
   ---------------------------------------------------------------------
   Safe to re-run: every insert is guarded by NOT EXISTS.
   ===================================================================== */

USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

/* ---------------- 1. TRUCK TRIP LOG / REFILL FUEL ACCESS ------------ */
DECLARE @ROLE_LINKS TABLE (ROLE_ID INT, LINK_ID INT);
INSERT INTO @ROLE_LINKS (ROLE_ID, LINK_ID)
VALUES
    (2, 293), (2, 294), (2, 295), (2, 296),
    (6, 293), (6, 294), (6, 295), (6, 296),
    (8, 293), (8, 294), (8, 295), (8, 296);

INSERT INTO [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    (ROLE_ID_ROLE_TO_LINK, LINK_ID_ROLE_TO_LINK, STATUS_ROLE_TO_LINK,
     CREATED_USER_ROLE_TO_LINK, CREATED_DATE_ROLE_TO_LINK, CREATED_MAC_ADDR_ROLE_TO_LINK)
SELECT RL.ROLE_ID, RL.LINK_ID, 'AC', 'System', GETDATE(), 'WEB'
FROM @ROLE_LINKS RL
INNER JOIN [VMaster].[TBL_ROLE_MASTER] RM ON RM.ROLE_ID = RL.ROLE_ID
INNER JOIN [VMaster].[TBL_LINKS_AND_PAGES] LP ON LP.LINK_ID = RL.LINK_ID
WHERE NOT EXISTS (
    SELECT 1 FROM [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE] X
    WHERE X.ROLE_ID_ROLE_TO_LINK = RL.ROLE_ID
      AND X.LINK_ID_ROLE_TO_LINK = RL.LINK_ID
);
GO

/* ---------------- 2. MECHANIC ROLE (ROLE_ID 14) -------------------- */
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_ROLE_MASTER] WHERE ROLE_ID = 14)
BEGIN
    SET IDENTITY_INSERT [VMaster].[TBL_ROLE_MASTER] ON;
    INSERT INTO [VMaster].[TBL_ROLE_MASTER]
        (ROLE_ID, ROLE_NAME, ROLE_DESCRIPTION, REMARKS, STATUS_MASTER,
         CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
         MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS, LINK_ID)
    VALUES
        (14, 'Mechanic', 'Workshop Mechanic', 'Can add and edit truck service job cards',
         'AC', 'System', GETDATE(), 'WEB', 'System', GETDATE(), 'WEB', NULL);
    SET IDENTITY_INSERT [VMaster].[TBL_ROLE_MASTER] OFF;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    WHERE ROLE_ID_ROLE_TO_LINK = 14 AND LINK_ID_ROLE_TO_LINK = 294
)
INSERT INTO [VMaster].[TBL_ROLE_TO_LINK_AND_PAGE]
    (ROLE_ID_ROLE_TO_LINK, LINK_ID_ROLE_TO_LINK, STATUS_ROLE_TO_LINK,
     CREATED_USER_ROLE_TO_LINK, CREATED_DATE_ROLE_TO_LINK, CREATED_MAC_ADDR_ROLE_TO_LINK)
VALUES (14, 294, 'AC', 'System', GETDATE(), 'WEB');
GO

/* ---------------- 3. MECHANIC DESIGNATION (ID 11) ------------------ */
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_DESIGNATION_MASTER] WHERE DESIGNATION_ID = 11)
BEGIN
    SET IDENTITY_INSERT [VMaster].[TBL_DESIGNATION_MASTER] ON;
    INSERT INTO [VMaster].[TBL_DESIGNATION_MASTER]
        (DESIGNATION_ID, DESIGNATION_NAME, REMARKS, STATUS_MASTER,
         CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
         MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS)
    VALUES
        (11, 'Mechanic', 'Workshop Mechanic', 'AC', 'System', GETDATE(), 'WEB',
         'System', GETDATE(), 'WEB');
    SET IDENTITY_INSERT [VMaster].[TBL_DESIGNATION_MASTER] OFF;
END
GO

/* ---------------- 4. EMPLOYEES: RAJU + SELVA ----------------------- */
IF NOT EXISTS (SELECT 1 FROM [VPayEntries].[NEW_EMPLOYEE_DATABASE] WHERE EMP_ID = 1006)
BEGIN
    INSERT INTO [VPayEntries].[NEW_EMPLOYEE_DATABASE]
        (EMP_ID, INT_TITLES, FIRST_NAME, MIDDLE_NAME, LAST_NAME, DATE_OF_BIRTH,
         GENDER, DATE_OF_JOINING, COMPANY_ID, DEPARTMENT_ID, DESIGNATION_ID,
         CAMP_ID, STORE_ID, EMP_PH_NO, BASIC_SALARY, STATUS_MASTER,
         CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
         MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS)
    VALUES
        (1006, 'Mr', 'Raju', NULL, 'Mechanic', '1990-01-01', 'Male', GETDATE(),
         6, 2, 11, 1, 1, '754000106', 50000, 'AC',
         'System', GETDATE(), 'WEB', 'System', GETDATE(), 'WEB');
END
GO

IF NOT EXISTS (SELECT 1 FROM [VPayEntries].[NEW_EMPLOYEE_DATABASE] WHERE EMP_ID = 1007)
BEGIN
    INSERT INTO [VPayEntries].[NEW_EMPLOYEE_DATABASE]
        (EMP_ID, INT_TITLES, FIRST_NAME, MIDDLE_NAME, LAST_NAME, DATE_OF_BIRTH,
         GENDER, DATE_OF_JOINING, COMPANY_ID, DEPARTMENT_ID, DESIGNATION_ID,
         CAMP_ID, STORE_ID, EMP_PH_NO, BASIC_SALARY, STATUS_MASTER,
         CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
         MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS)
    VALUES
        (1007, 'Mr', 'Selva', NULL, 'Kumar', '1992-01-01', 'Male', GETDATE(),
         6, 2, 10, 1, 1, '754000107', 50000, 'AC',
         'System', GETDATE(), 'WEB', 'System', GETDATE(), 'WEB');
END
GO

/* ---------------- 5. LOGINS: RAJU + SELVA -------------------------- */
IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_USER_INFO_HDR] WHERE LOGIN_NAME = 'raju')
BEGIN
    INSERT INTO [VMaster].[TBL_USER_INFO_HDR]
        (EMP_ID, LOGIN_NAME, PASSWORD, ROLE, MOBILE_NO, MAIL_ID,
         STOCK_SHOW_STATUS, OUTSIDE_ACCESS_Y_N, STATUS_MASTER, REMARKS,
         CREATED_USER, CREATED_DATE, CREATED_MAC_ADDR, LINK_ID)
    VALUES
        (1006, 'raju', 'raju@123', 'Mechanic', '754000106', 'raju@tbgs.local',
         'YES', 'NO', 'ACTIVE', 'Workshop Mechanic', 'Admin', GETDATE(), 'WEB', 9);
END
GO

IF NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_USER_INFO_HDR] WHERE LOGIN_NAME = 'selva')
BEGIN
    INSERT INTO [VMaster].[TBL_USER_INFO_HDR]
        (EMP_ID, LOGIN_NAME, PASSWORD, ROLE, MOBILE_NO, MAIL_ID,
         STOCK_SHOW_STATUS, OUTSIDE_ACCESS_Y_N, STATUS_MASTER, REMARKS,
         CREATED_USER, CREATED_DATE, CREATED_MAC_ADDR, LINK_ID)
    VALUES
        (1007, 'selva', 'selva@123', 'Driver', '754000107', 'selva@tbgs.local',
         'YES', 'NO', 'ACTIVE', 'Refill Fuel user', 'Admin', GETDATE(), 'WEB', 9);
END
GO

/* Login -> company / camp / store mapping (needed for session context). */
DECLARE @LOGIN_ID INT, @ROLE_ID INT;

SELECT @LOGIN_ID = LOGIN_ID FROM [VMaster].[TBL_USER_INFO_HDR] WHERE LOGIN_NAME = 'raju';
SELECT @ROLE_ID = ROLE_ID FROM [VMaster].[TBL_ROLE_MASTER] WHERE ROLE_NAME = 'Mechanic';
IF @LOGIN_ID IS NOT NULL AND @ROLE_ID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_USER_TO_STORE_MAPPING] WHERE LOGIN_ID = @LOGIN_ID)
BEGIN
    INSERT INTO [VMaster].[TBL_USER_TO_STORE_MAPPING]
        (LOGIN_ID, COMPANY_ID, CAMP_ID, STORE_ID, ROLE_ID, REMARKS, STATUS_MASTER,
         CREATED_USER, CREATED_DATE, CREATED_MAC_ADDR, LINK_ID)
    VALUES
        (@LOGIN_ID, 6, 1, 1, @ROLE_ID, NULL, 'ACTIVE', 'System', GETDATE(), 'WEB', 82);
END

SELECT @LOGIN_ID = LOGIN_ID FROM [VMaster].[TBL_USER_INFO_HDR] WHERE LOGIN_NAME = 'selva';
SELECT @ROLE_ID = ROLE_ID FROM [VMaster].[TBL_ROLE_MASTER] WHERE ROLE_NAME = 'Driver';
IF @LOGIN_ID IS NOT NULL AND @ROLE_ID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM [VMaster].[TBL_USER_TO_STORE_MAPPING] WHERE LOGIN_ID = @LOGIN_ID)
BEGIN
    INSERT INTO [VMaster].[TBL_USER_TO_STORE_MAPPING]
        (LOGIN_ID, COMPANY_ID, CAMP_ID, STORE_ID, ROLE_ID, REMARKS, STATUS_MASTER,
         CREATED_USER, CREATED_DATE, CREATED_MAC_ADDR, LINK_ID)
    VALUES
        (@LOGIN_ID, 6, 1, 1, @ROLE_ID, NULL, 'ACTIVE', 'System', GETDATE(), 'WEB', 82);
END
GO
