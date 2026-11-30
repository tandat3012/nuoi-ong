const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../../..');
const {Pool}=require(path.join(root,'api/node_modules/pg'));
const env=require(path.join(root,'api/node_modules/dotenv')).parse(fs.readFileSync(path.join(root,'api/.env')));
async function read(database){
 const url=new URL(env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(url.hostname)||url.port!=='5436')throw Error('Unexpected target');url.pathname=`/${database}`;
 const pool=new Pool({connectionString:url.href});const c=await pool.connect();
 try{await c.query('BEGIN READ ONLY');const q=async(sql,args)=>(await c.query(sql,args)).rows;
 const receipts=await q('SELECT id,status,note FROM stock_receipts WHERE note LIKE $1',['QA-MOB006-20261128%']);
 const transfers=await q('SELECT id,status,resolution FROM stock_transfers WHERE note=$1',['QA-MOB009-20261128']);
 const balances=await q(`SELECT w.code,sum(b.quantity_on_hand)::text AS quantity FROM inventory_balances b JOIN warehouses w ON w.id=b.warehouse_id JOIN items i ON i.id=b.item_id JOIN farms f ON f.id=b.farm_id WHERE f.code=$1 AND i.code=$2 GROUP BY w.code ORDER BY w.code`,['FARM-DEMO','SURV-078']);
 const audit=receipts.length?await q('SELECT action,count(*)::int AS count FROM audit_logs WHERE entity_id=$1 GROUP BY action ORDER BY action',[receipts[0].id]):[];
 const ledger=transfers.length?await q('SELECT transaction_type,quantity_change FROM inventory_transactions WHERE source_id=$1 ORDER BY created_at,id',[transfers[0].id]):[];
 await c.query('COMMIT');return {database,receipts,transfers,balances,audit,ledger};
 }finally{c.release();await pool.end();}
}
(async()=>{const qa=await read('nuoi_ong_qa_mobile'),original=await read('nuoi_ong_local');
 assert.equal(qa.receipts.length,1);assert.equal(qa.receipts[0].status,'PENDING_APPROVAL');assert.equal(qa.receipts[0].note,'QA-MOB006-20261128-EDITED');assert.equal(qa.audit.find(a=>a.action==='SUBMIT')?.count,1);
 assert.equal(qa.transfers.length,1);assert.equal(qa.transfers[0].status,'CONFIRMED');assert.equal(qa.transfers[0].resolution,'RETURN_TO_SOURCE');assert.deepEqual(qa.ledger.map(l=>[l.transaction_type,l.quantity_change]),[['TRANSFER_OUT','-10.000'],['TRANSFER_IN','8.000'],['RETURN_IN','2.000']]);
 assert.equal(qa.balances.find(b=>b.code==='WH-FIELD')?.quantity,'186.000');assert.equal(qa.balances.find(b=>b.code==='WH-MAIN')?.quantity,'8.000');
 assert.equal(original.receipts.length,0);assert.equal(original.transfers.length,0);assert.equal(original.balances.find(b=>b.code==='WH-FIELD')?.quantity,'194.000');
 const result={at:new Date().toISOString(),assertions:'PASS',qa,original};fs.writeFileSync(path.join(__dirname,'final-checks.redacted.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(JSON.stringify({error:e.name,code:e.code}));process.exitCode=1;});
