const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../../..');
const dotenv=require(path.join(root,'api/node_modules/dotenv'));
const {Pool}=require(path.join(root,'api/node_modules/pg'));
const {createClerkClient}=require(path.join(root,'api/node_modules/@clerk/backend'));
const tag='QA-MOB009-20261128', base='http://127.0.0.1:5051/api/v1';
const logPath=path.join(__dirname,'transfer-009-api-db.redacted.json');
async function main(){
 const mode=process.argv[2]; if(!['setup','readback','resolve'].includes(mode))throw Error('Invalid mode');
 const env=dotenv.parse(fs.readFileSync(path.join(root,'api/.env')));
 if(!env.CLERK_SECRET_KEY?.startsWith('sk_test_'))throw Error('Development key required');
 const url=new URL(env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(url.hostname)||url.port!=='5436')throw Error('Unexpected DB target');
 url.pathname='/nuoi_ong_qa_mobile'; const pool=new Pool({connectionString:url.href});
 const clerk=createClerkClient({secretKey:env.CLERK_SECRET_KEY,publishableKey:env.CLERK_PUBLISHABLE_KEY,telemetry:{disabled:true}});
 const log=fs.existsSync(logPath)?JSON.parse(fs.readFileSync(logPath)):{tag,database:'nuoi_ong_qa_mobile',events:[]};
 const save=()=>fs.writeFileSync(logPath,JSON.stringify(log,null,2));
 try{
  const {rows:[farm]}=await pool.query('SELECT id FROM farms WHERE code=$1',['FARM-DEMO']);
  const {rows:warehouses}=await pool.query('SELECT id,code FROM warehouses WHERE farm_id=$1',[farm.id]);
  const {rows:[item]}=await pool.query('SELECT id FROM items WHERE farm_id=$1 AND code=$2',[farm.id,'SURV-078']);
  const source=warehouses.find(w=>w.code==='WH-FIELD').id,destination=warehouses.find(w=>w.code==='WH-MAIN').id;
  const sessions=new Map();
  async function tokenFor(role){
   if(sessions.has(role))return sessions.get(role);
   const {rows:[actor]}=await pool.query(`SELECT u.auth_provider_user_id AS clerk_id FROM users u JOIN farm_members fm ON fm.user_id=u.id JOIN farm_member_roles fmr ON fmr.farm_member_id=fm.id JOIN roles r ON r.id=fmr.role_id WHERE fm.farm_id=$1 AND r.code=$2 AND u.auth_provider_user_id LIKE 'user_%' LIMIT 1`,[farm.id,role]);
   const s=await clerk.sessions.getSessionList({userId:actor.clerk_id,status:'active',limit:1});if(!s.data[0])throw Error(`No active session for ${role}`);
   const token=(await clerk.sessions.getToken(s.data[0].id)).jwt;sessions.set(role,token);return token;
  }
  async function api(role,method,endpoint,body){
   const token=await tokenFor(role);
   const res=await fetch(`${base}${endpoint}?farmId=${farm.id}`,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
   const data=await res.json();log.events.push({at:new Date().toISOString(),role,method,endpoint,request:body,status:res.status,response:data});save();if(!res.ok)throw Error(`API ${res.status}`);return data.data;
  }
  async function snapshot(label,id){
   const {rows:balances}=await pool.query('SELECT warehouse_id,quantity_on_hand FROM inventory_balances WHERE farm_id=$1 AND item_id=$2 AND lot_id IS NULL ORDER BY warehouse_id',[farm.id,item.id]);
   const {rows:ledger}=id?await pool.query('SELECT transaction_type,warehouse_id,quantity_change,source_type,source_id FROM inventory_transactions WHERE source_id=$1 ORDER BY created_at,id',[id]):{rows:[]};
   log.events.push({at:new Date().toISOString(),kind:'DB_READ_ONLY',label,balances,ledger});save();return {balances,ledger};
  }
  const {rows:existing}=await pool.query('SELECT id,status FROM stock_transfers WHERE farm_id=$1 AND note=$2',[farm.id,tag]);if(existing.length>1)throw Error('Duplicate fixtures');
  let id=existing[0]?.id;
  if(mode==='setup'&&!id){await snapshot('before',null);const d=await api('EMPLOYEE','POST','/stock-transfers',{fromWarehouseId:source,toWarehouseId:destination,transferDate:'2026-11-28',note:tag,items:[{itemId:item.id,quantity:'10'}]});id=d.transfer.id;log.fixtureId=id;save();}
  if(!id)throw Error('Fixture missing');
  let detail=await api('EMPLOYEE','GET',`/stock-transfers/${id}`);
  if(mode==='setup'){
   if(detail.transfer.status==='DRAFT')await api('EMPLOYEE','POST',`/stock-transfers/${id}/submit`);
   detail=await api('EMPLOYEE','GET',`/stock-transfers/${id}`);
   if(detail.transfer.status==='PENDING_APPROVAL'){await api('FARM_OWNER','POST',`/stock-transfers/${id}/confirm`);await snapshot('after-dispatch',id);}
   detail=await api('EMPLOYEE','GET',`/stock-transfers/${id}`);
   if(detail.transfer.status==='IN_TRANSIT')await api('FARM_OWNER','POST',`/stock-transfers/${id}/receive`,{items:[{id:detail.items[0].id,receivedQuantity:'8',discrepancyReason:'QA: thieu 2 don vi khi van chuyen'}]});
  }
  if(mode==='resolve')await api('FARM_OWNER','POST',`/stock-transfers/${id}/resolve`,{resolution:'RETURN_TO_SOURCE',note:'QA: doi soat va hoan 2 don vi ve kho nguon'});
  detail=await api('EMPLOYEE','GET',`/stock-transfers/${id}`);const snapshotData=await snapshot(mode,id);
  console.log(JSON.stringify({id,status:detail.transfer.status,resolution:detail.transfer.resolution,lines:detail.items.map(i=>({quantity:i.quantity,received:i.receivedQuantity,reason:i.discrepancyReason})),...snapshotData},null,2));
 }finally{await pool.end();}
}
main().catch(e=>{console.error(JSON.stringify({error:e.message?.startsWith('API ')||e.message?.startsWith('No active session')?e.message:e.name,code:e.code}));process.exitCode=1;});
