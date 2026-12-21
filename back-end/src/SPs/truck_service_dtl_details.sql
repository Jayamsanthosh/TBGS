/* =====================================================================
   truck_service_dtl_details.sql
   Truck Service Job Card - product / work line details
   ---------------------------------------------------------------------
   Adds the work line detail columns to the job card detail table
   (TBL_TRUCK_SERVICE_JOB_CARD_DTL):
     WORK_DESCRIPTION  - work / part description
     PRODUCT_CODE      - product code (auto filled from product master)
     REQUIRED_QUANTITY - required quantity (numeric)
     AVAILABLE_STOCK   - available stock (auto / editable)
     UNIT              - unit of measure (auto filled from UOM master)
     ESTIMATED_PRICE   - estimated unit price
     TOTAL_AMOUNT      - estimated price x required quantity
   All nullable so existing lines stay valid.
   ===================================================================== */
USE [TBGS];
GO
SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'WORK_DESCRIPTION') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD WORK_DESCRIPTION VARCHAR(500) NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'PRODUCT_CODE') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD PRODUCT_CODE VARCHAR(100) NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'REQUIRED_QUANTITY') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD REQUIRED_QUANTITY INT NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'AVAILABLE_STOCK') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD AVAILABLE_STOCK DECIMAL(18,2) NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'UNIT') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD UNIT VARCHAR(50) NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'ESTIMATED_PRICE') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD ESTIMATED_PRICE DECIMAL(18,2) NULL;
GO
IF COL_LENGTH('VMaster.TBL_TRUCK_SERVICE_JOB_CARD_DTL', 'TOTAL_AMOUNT') IS NULL
    ALTER TABLE [VMaster].[TBL_TRUCK_SERVICE_JOB_CARD_DTL] ADD TOTAL_AMOUNT DECIMAL(18,2) NULL;
GO
