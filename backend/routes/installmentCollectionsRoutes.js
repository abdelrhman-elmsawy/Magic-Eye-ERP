"use strict";
const router=require("express").Router();
const db=require("../db");
const auth=require("../middleware/auth");
const admin=require("../middleware/admin");
const branchContext=require("../middleware/branchContext");
const {requireResource,requirePage}=require("../middleware/authorizeResource");
const logActivity=require("../utils/logger");
const {createInstallmentSchedule,addMonthsClamped}=require("../utils/installmentCollections");

function emit(req){
  const io=req.app.get("io");
  const {emitToBranch}=require("../utils/branchSocket");
  emitToBranch(io,req.branchId,"installmentsUpdated");
  emitToBranch(io,req.branchId,"dashboardUpdated");
}

router.get("/collections/summary",auth,branchContext,requireResource("installments"),requirePage("installments"),(req,res)=>{
  try{
    const today=db.get("SELECT date('now','localtime') AS today").today;
    const summary=db.get(`
      SELECT
        (SELECT COUNT(*) FROM installments WHERE branch_id=? AND remaining>0) AS activeContracts,
        (SELECT ROUND(COALESCE(SUM(remaining),0),2) FROM installments WHERE branch_id=?) AS remaining,
        (SELECT ROUND(COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM installment_schedule s WHERE s.installment_id=i.id) THEN i.remaining ELSE 0 END),0),2) FROM installments i WHERE branch_id=?) AS scheduledRemaining,
        (SELECT ROUND(COALESCE(SUM(CASE WHEN NOT EXISTS(SELECT 1 FROM installment_schedule s WHERE s.installment_id=i.id) THEN i.remaining ELSE 0 END),0),2) FROM installments i WHERE branch_id=?) AS unscheduledRemaining,
        (SELECT ROUND(COALESCE(SUM(amount-paid_amount),0),2) FROM installment_schedule WHERE branch_id=? AND due_date<=?) AS due,
        (SELECT ROUND(COALESCE(SUM(amount-paid_amount),0),2) FROM installment_schedule WHERE branch_id=? AND due_date<?) AS overdue,
        (SELECT ROUND(COALESCE(SUM(amount-paid_amount),0),2) FROM installment_schedule WHERE branch_id=? AND due_date=?) AS dueToday,
        (SELECT ROUND(COALESCE(SUM(amount-paid_amount),0),2) FROM installment_schedule WHERE branch_id=? AND due_date>? AND due_date<=date(?,'+7 days')) AS dueNext7Days
    `,[req.branchId,req.branchId,req.branchId,req.branchId,req.branchId,today,req.branchId,today,req.branchId,today,req.branchId,today,today]);
    const collected=db.get(`
      SELECT
        ROUND(COALESCE(SUM(CASE WHEN payment_date=date('now','localtime') THEN amount ELSE 0 END),0),2) AS collectedToday,
        ROUND(COALESCE(SUM(CASE WHEN strftime('%Y-%m',payment_date)=strftime('%Y-%m','now','localtime') THEN amount ELSE 0 END),0),2) AS collectedThisMonth,
        ROUND(COALESCE(SUM(amount),0),2) AS datedCollections
      FROM installment_payments
      WHERE branch_id=? AND payment_date IS NOT NULL AND payment_type<>'legacy_opening_balance'
    `,[req.branchId]);
    const reconciliation=db.get(`
      SELECT
        COUNT(*) AS scheduleReconciliationIssues,
        ROUND(COALESCE(SUM(ABS(
          ROUND(i.remaining,2) - ROUND(COALESCE((
            SELECT SUM(s.amount-s.paid_amount)
            FROM installment_schedule s
            WHERE s.installment_id=i.id AND s.branch_id=i.branch_id
          ),0),2)
        )),0),2) AS scheduleBalanceVariance
      FROM installments i
      WHERE i.branch_id=?
        AND EXISTS(SELECT 1 FROM installment_schedule s WHERE s.installment_id=i.id)
        AND ABS(ROUND(i.remaining,2)-ROUND(COALESCE((
          SELECT SUM(s.amount-s.paid_amount)
          FROM installment_schedule s
          WHERE s.installment_id=i.id AND s.branch_id=i.branch_id
        ),0),2))>0.01
    `,[req.branchId]);
    const alerts=db.query(`
      SELECT i.id,i.customer_name,i.phone,i.product_name,
        ROUND(SUM(CASE WHEN s.due_date<? THEN s.amount-s.paid_amount ELSE 0 END),2) AS overdueAmount,
        ROUND(SUM(CASE WHEN s.due_date>=? THEN s.amount-s.paid_amount ELSE 0 END),2) AS dueSoonAmount,
        MIN(s.due_date) AS nextDueDate,
        COUNT(*) AS upcomingInstallments
      FROM installment_schedule s
      JOIN installments i ON i.id=s.installment_id AND i.branch_id=s.branch_id
      WHERE s.branch_id=? AND s.due_date<=date(?,'+7 days') AND s.amount>s.paid_amount
      GROUP BY i.id,i.customer_name,i.phone,i.product_name
      ORDER BY overdueAmount DESC,nextDueDate ASC LIMIT 50
    `,[today,today,req.branchId,today]);
    return res.json({success:true,asOfDate:today,summary:{...summary,...collected,...reconciliation},alerts});
  }catch(error){
    console.error("Collections summary error:",error);
    return res.status(500).json({success:false,message:"Failed to load collections summary"});
  }
});

router.get("/:id/payments",auth,branchContext,requireResource("installments"),requirePage("installments"),(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({success:false,message:"Invalid installment id"});
  const contract=db.get("SELECT id FROM installments WHERE id=? AND branch_id=?",[id,req.branchId]);
  if(!contract)return res.status(404).json({success:false,message:"Installment not found"});
  const rows=db.query(`
    SELECT id,amount,payment_date AS paymentDate,payment_type AS paymentType,note,created_at AS createdAt
    FROM installment_payments WHERE installment_id=? AND branch_id=?
    ORDER BY CASE WHEN payment_date IS NULL THEN 1 ELSE 0 END,payment_date DESC,id DESC
  `,[id,req.branchId]);
  return res.json({success:true,data:rows});
});

router.post("/:id/schedule",auth,branchContext,admin,requirePage("installments"),(req,res)=>{
  try{
    const id=Number(req.params.id);
    if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({success:false,message:"Invalid installment id"});
    const contract=db.get("SELECT * FROM installments WHERE id=? AND branch_id=?",[id,req.branchId]);
    if(!contract)return res.status(404).json({success:false,message:"Installment not found"});
    const today=db.get("SELECT date('now','localtime') AS today").today;
    const firstDueDate=req.body.firstDueDate||addMonthsClamped(today,1);
    const result=db.transaction(()=>createInstallmentSchedule(db,contract,firstDueDate)).immediate();
    logActivity(req.user,"CONFIGURE_INSTALLMENT_SCHEDULE","ID "+id+" first due "+result.firstDueDate,req.ip,req.branchId);
    emit(req);
    return res.json({success:true,schedule:result,message:"Installment schedule configured"});
  }catch(error){
    return res.status(error.status||500).json({success:false,message:error.status?error.message:"Failed to configure installment schedule"});
  }
});
module.exports=router;
