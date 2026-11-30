const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../../..');
const {Pool}=require(path.join(root,'api/node_modules/pg'));
const env=require(path.join(root,'api/node_modules/dotenv')).parse(fs.readFileSync(path.join(root,'api/.env')));
const receiptId='72ba3bcd-f7d1-4ea7-987c-eff4d800cca3';
async function read(database){
 const url=new URL(env.DATABASE_URL);
 if(!['localhost','127.0.0.1'].includes(url.hostname)||url.port!=='5436')throw Error('Unexpected DB target');
 url.pathname=`/${database}`;
 const pool=new Pool({connectionString:url.href});const c=await pool.connect();
 try{
  await c.query('BEGIN READ ONLY');const q=async(sql,args)=>(await c.query(sql,args)).rows;
  const receipts=await q('SELECT id,status,note,updated_at FROM stock_receipts WHERE note LIKE $1 ORDER BY created_at',['QA-MOB006-RUN7-20261128%']);
  const lines=receipts.length?await q('SELECT i.code,ri.quantity,ri.location_id,ri.asset_code FROM stock_receipt_items ri JOIN items i ON i.id=ri.item_id WHERE ri.stock_receipt_id=$1 ORDER BY i.code',[receiptId]):[];
  const audit=receipts.length?await q('SELECT action,count(*)::int AS count FROM audit_logs WHERE entity_id=$1 GROUP BY action ORDER BY action',[receiptId]):[];
  const receiptLedger=receipts.length?await q('SELECT count(*)::int AS count FROM inventory_transactions WHERE source_id=$1',[receiptId]):[];
  const transfers=await q('SELECT id,status,resolution FROM stock_transfers WHERE note=$1',['QA-MOB009-20261128']);
  const transferLedger=transfers.length?await q('SELECT transaction_type,quantity_change FROM inventory_transactions WHERE source_id=$1 ORDER BY created_at,id',[transfers[0].id]):[];
  await c.query('COMMIT');return {database,receipts,lines,audit,receiptLedger,transfers,transferLedger};
 }finally{c.release();await pool.end();}
}
(async()=>{
 const qa=await read('nuoi_ong_qa_mobile'),original=await read('nuoi_ong_local');
 assert.equal(qa.receipts.length,1);assert.equal(qa.receipts[0].id,receiptId);assert.equal(qa.receipts[0].status,'PENDING_APPROVAL');
 assert.equal(qa.lines.find(x=>x.code==='SURV-078')?.quantity,'6.000');
 assert.equal(qa.lines.find(x=>x.code==='SURV-001')?.location_id,'a3c1dee2-4bac-4504-8320-7b965436a6a4');
 assert.equal(qa.audit.find(x=>x.action==='SUBMIT')?.count,1);assert.equal(qa.receiptLedger[0].count,0);
 assert.equal(qa.transfers.length,1);assert.equal(qa.transfers[0].status,'CONFIRMED');assert.equal(qa.transfers[0].resolution,'RETURN_TO_SOURCE');
 assert.deepEqual(qa.transferLedger.map(x=>[x.transaction_type,x.quantity_change]),[['TRANSFER_OUT','-10.000'],['TRANSFER_IN','8.000'],['RETURN_IN','2.000']]);
 assert.equal(original.receipts.length,0);assert.equal(original.transfers.length,0);
 const result={at:new Date().toISOString(),assertions:'PASS',qa,original};
 fs.writeFileSync(path.join(__dirname,'run7-final-checks.redacted.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({assertions:result.assertions,qaReceiptStatus:qa.receipts[0].status,quantity:qa.lines.find(x=>x.code==='SURV-078').quantity,submitAuditCount:qa.audit.find(x=>x.action==='SUBMIT').count,qaTransferStatus:qa.transfers[0].status,originalFixtureCounts:{receipts:original.receipts.length,transfers:original.transfers.length}},null,2));
})().catch(e=>{console.error(JSON.stringify({error:e.name,code:e.code}));process.exitCode=1;});
