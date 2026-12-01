const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const express=require("express");
const jwt=require("jsonwebtoken");

const directory=fs.mkdtempSync(path.join(os.tmpdir(),"magic-eye-collections-"));
process.env.DB_FILE=path.join(directory,"collections.db");
process.env.JWT_SECRET="collections-test-secret-with-at-least-32-characters";
process.env.ADMIN_USER="collections-admin";
process.env.ADMIN_PASS="CollectionsAdminPassword123";
process.env.NODE_ENV="test";

const db=require("../db");
const admin=db.get("SELECT id,token_version FROM users WHERE username=?",[process.env.ADMIN_USER]);
const userId=db.run(
  "INSERT INTO users (username,password,role,branch_id,is_active,token_version) VALUES (?,?,?,?,1,0)",
  ["collections-accountant","unused","accountant",1]
).lastInsertRowid;
db.run("INSERT INTO branches (id,code,name,is_active,is_default) VALUES (2,'COLL-2','Collections Branch 2',1,0)");
const token=jwt.sign({id:userId,token_version:0},process.env.JWT_SECRET,{algorithm:"HS256",expiresIn:"1h"});
const adminToken=jwt.sign({id:admin.id,token_version:Number(admin.token_version||0)},process.env.JWT_SECRET,{algorithm:"HS256",expiresIn:"1h"});

const {createInstallmentSchedule}=require("../utils/installmentCollections");
const {applyInstallmentPayment}=require("../utils/installmentPayment");
const today=db.get("SELECT date('now','localtime') AS today").today;
const yesterday=db.get("SELECT date('now','localtime','-1 day') AS yesterday").yesterday;
const contractId=Number(db.run(
  "INSERT INTO installments (customer_name,phone,product_name,total,paid,remaining,months,branch_id) VALUES (?,?,?,?,?,?,?,1)",
  ["Overdue Customer","01000000000","Test Product",100,0,100,2]
).lastInsertRowid);
const otherBranchId=Number(db.run(
  "INSERT INTO installments (customer_name,product_name,total,paid,remaining,months,branch_id) VALUES ('Other Branch','Other Product',80,0,80,2,2)"
).lastInsertRowid);
db.transaction(()=>{
  createInstallmentSchedule(db,db.get("SELECT * FROM installments WHERE id=?",[contractId]),yesterday);
  createInstallmentSchedule(db,db.get("SELECT * FROM installments WHERE id=?",[otherBranchId]),yesterday);
}).immediate();
applyInstallmentPayment(db.raw,contractId,30,1,{createdBy:userId});

const app=express();
app.use(express.json());
app.use("/api/installments",require("../routes/installmentCollectionsRoutes"));
let server,baseUrl;
test.before(async()=>{
  await new Promise((resolve,reject)=>{
    server=app.listen(0,"127.0.0.1",resolve);
    server.once("error",reject);
  });
  baseUrl="http://127.0.0.1:"+server.address().port+"/api/installments";
});

test("collections summary is branch-scoped and reconciles due, overdue, and dated collections",async()=>{
  const response=await fetch(baseUrl+"/collections/summary",{headers:{authorization:"Bearer "+token}});
  const body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));
  assert.equal(body.summary.remaining,100);
  assert.equal(body.summary.due,20);
  assert.equal(body.summary.overdue,20);
  assert.equal(body.summary.collectedToday,30);
  assert.equal(body.alerts.length,1);
  assert.equal(body.alerts[0].id,contractId);
  assert.equal(body.alerts[0].overdueAmount,20);
});

test("payment history is available only inside the authenticated branch",async()=>{
  const own=await fetch(baseUrl+"/"+contractId+"/payments",{headers:{authorization:"Bearer "+token}});
  const ownBody=await own.json();
  assert.equal(own.status,200);
  assert.equal(ownBody.data.length,1);
  assert.equal(ownBody.data[0].amount,30);
  const other=await fetch(baseUrl+"/"+otherBranchId+"/payments",{headers:{authorization:"Bearer "+token}});
  assert.equal(other.status,404);
});

test("administrator can configure a legacy contract schedule exactly once",async()=>{
  const legacyId=Number(db.run(
    "INSERT INTO installments (customer_name,product_name,total,paid,remaining,months,branch_id) VALUES ('Legacy Contract','Legacy Product',90,0,90,3,1)"
  ).lastInsertRowid);
  const response=await fetch(baseUrl+"/"+legacyId+"/schedule",{
    method:"POST",
    headers:{authorization:"Bearer "+adminToken,"content-type":"application/json"},
    body:JSON.stringify({firstDueDate:"2027-01-31"})
  });
  const body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));
  assert.equal(body.schedule.firstDueDate,"2027-01-31");
  assert.deepEqual(
    db.query("SELECT due_date,amount FROM installment_schedule WHERE installment_id=? ORDER BY sequence_no",[legacyId]),
    [
      {due_date:"2027-01-31",amount:30},
      {due_date:"2027-02-28",amount:30},
      {due_date:"2027-03-31",amount:30}
    ]
  );
  const duplicate=await fetch(baseUrl+"/"+legacyId+"/schedule",{
    method:"POST",
    headers:{authorization:"Bearer "+adminToken,"content-type":"application/json"},
    body:JSON.stringify({firstDueDate:"2027-02-01"})
  });
  assert.equal(duplicate.status,409);
});

test.after(async()=>{
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  if(db.raw?.open)db.raw.close();
  fs.rmSync(directory,{recursive:true,force:true});
});
