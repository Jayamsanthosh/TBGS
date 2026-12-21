/* =====================================================================
   truck_service_job_card_status.sql
   Truck Service Job Card - Job Card Status list
   ---------------------------------------------------------------------
   1. Adds JOB_CARD_STATUS to TBL_TRUCK_SERVICE_JOB_CARD_HDR. This is the
      operational status of the work (Open / Inspection / In Progress /
      Waiting for Spare Parts / Waiting for Repair / Completed / Closed)
      and is independent of STATUS_ENTRY (the approval workflow).
   2. Seeds the list options in TBL_STATUS_MASTER under the category
      TRUCK_SERVICE_JOB_CARD so they can be maintained from Status Master
      and are exposed through /status-master/load?category=TRUCK_SERVICE_JOB_CARD.
   Safe to re-run.
   ===================================================================== */
USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_HDR', 'JOB_CARD_STATUS') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR] ADD JOB_CARD_STATUS VARCHAR(50) NULL;
GO

UPDATE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_HDR]
SET JOB_CARD_STATUS = 'OPEN'
WHERE JOB_CARD_STATUS IS NULL OR LTRIM(RTRIM(JOB_CARD_STATUS)) = '';
GO

DECLARE @STATUSES TABLE
(
    STATUS_CODE   VARCHAR(30),
    STATUS_NAME   VARCHAR(100),
    DESCRIPTION   VARCHAR(500),
    SORT_ORDER    INT
);

INSERT INTO @STATUSES (STATUS_CODE, STATUS_NAME, DESCRIPTION, SORT_ORDER) VALUES
    ('OPEN',                  'Open',                   'Job card created and awaiting inspection',        1),
    ('INSPECTION',            'Inspection',             'Vehicle inspection in progress',                  2),
    ('IN_PROGRESS',           'In Progress',            'Service work is in progress',                     3),
    ('WAITING_SPARE_PARTS',   'Waiting for Spare Parts','Waiting for spare parts availability',            4),
    ('WAITING_REPAIR',        'Waiting for Repair',     'Waiting for repair work to be carried out',       5),
    ('COMPLETED',             'Completed',              'Service work completed',                          6),
    ('CLOSED',                'Closed',                 'Job card closed',                                 7);

INSERT INTO [VMaster].[TBL_STATUS_MASTER]
(
    STATUS_CODE, STATUS_NAME, STATUS_CATEGORY, DESCRIPTION, SORT_ORDER,
    REMARKS, STATUS_MASTER,
    CREATED_BY, CREATED_DATE, CREATED_MAC_ADDRESS,
    MODIFIED_BY, MODIFIED_DATE, MODIFIED_MAC_ADDRESS,
    LINK_ID
)
SELECT
    S.STATUS_CODE, S.STATUS_NAME, 'TRUCK_SERVICE_JOB_CARD', S.DESCRIPTION, S.SORT_ORDER,
    NULL, 'ACTIVE',
    'System', GETDATE(), 'WEB',
    'System', GETDATE(), 'WEB',
    259
FROM @STATUSES S
WHERE NOT EXISTS (
    SELECT 1 FROM [VMaster].[TBL_STATUS_MASTER] SM
    WHERE SM.STATUS_CATEGORY = 'TRUCK_SERVICE_JOB_CARD'
      AND SM.STATUS_CODE = S.STATUS_CODE
);
GO
