const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const dotenv = require(path.join(root, 'api/node_modules/dotenv'));
const { Pool } = require(path.join(root, 'api/node_modules/pg'));
const { createClerkClient } = require(path.join(root, 'api/node_modules/@clerk/backend'));
const tag = process.argv[3] === 'fault' ? 'QA-MOB006-RUN7-20261128' : 'QA-MOB006-20261128';
const base = 'http://127.0.0.1:5051/api/v1';
const logPath = path.join(__dirname, process.argv[3] === 'fault' ? 'receipt-006-run7-api-db.redacted.json' : 'receipt-006-api-db.redacted.json');
async function main() {
  const mode = process.argv[2];
  if (!['setup', 'readback'].includes(mode)) throw Error('Expected setup/readback');
  const env = dotenv.parse(fs.readFileSync(path.join(root, 'api/.env')));
  if (!env.CLERK_SECRET_KEY?.startsWith('sk_test_')) throw Error('Development key required');
  const url = new URL(env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.port !== '5436') throw Error('Unexpected DB target');
  url.pathname = '/nuoi_ong_qa_mobile';
  const pool = new Pool({ connectionString: url.href });
  const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY, publishableKey: env.CLERK_PUBLISHABLE_KEY, telemetry: { disabled: true } });
  const log = fs.existsSync(logPath) ? JSON.parse(fs.readFileSync(logPath)) : { tag, database: 'nuoi_ong_qa_mobile', events: [] };
  try {
    const { rows: [actor] } = await pool.query(`SELECT u.auth_provider_user_id AS clerk_id, f.id AS farm_id FROM users u
      JOIN farm_members fm ON fm.user_id=u.id JOIN farms f ON f.id=fm.farm_id WHERE u.full_name=$1 AND f.code=$2`, ['Quốc Khánh', 'FARM-DEMO']);
    const sessions = await clerk.sessions.getSessionList({ userId: actor.clerk_id, status: 'active', limit: 1 });
    if (!sessions.data[0]) throw Error('Employee session required');
    const token = (await clerk.sessions.getToken(sessions.data[0].id)).jwt;
    async function api(method, endpoint, body) {
      const res = await fetch(`${base}${endpoint}?farmId=${actor.farm_id}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const data = await res.json();
      log.events.push({ at: new Date().toISOString(), method, endpoint, request: body, status: res.status, response: data });
      fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
      if (!res.ok) throw Error(`API ${res.status}`);
      return data;
    }
    const { rows: existing } = await pool.query('SELECT id FROM stock_receipts WHERE farm_id=$1 AND note LIKE $2 ORDER BY created_at', [actor.farm_id, `${tag}%`]);
    if (existing.length > 1) throw Error('Multiple test fixtures; manual review required');
    let id = existing[0]?.id;
    if (mode === 'setup' && !id) {
      const { rows: [warehouse] } = await pool.query('SELECT id FROM warehouses WHERE farm_id=$1 AND code=$2', [actor.farm_id, 'WH-FIELD']);
      const { rows: items } = await pool.query('SELECT id,code FROM items WHERE farm_id=$1 AND code=ANY($2::text[])', [actor.farm_id, ['SURV-078','SURV-001']]);
      if (items.length !== 2) throw Error('Missing fixture items');
      const { rows: [location] } = await pool.query('SELECT id FROM locations WHERE warehouse_id=$1 AND code=$2', [warehouse.id, 'LOC-FIELD-A']);
      if (!location) throw Error('Missing QA location');
      const body = { warehouseId: warehouse.id, receiptDate: '2026-11-28', note: `${tag}-INITIAL`, items: [
        { itemId: items.find(i=>i.code==='SURV-078').id, quantity: '5', unitPrice: '0' },
        { itemId: items.find(i=>i.code==='SURV-001').id, quantity: '1', unitPrice: '0', assetCode: `${tag}-AST-01`, locationId: location.id },
      ] };
      const response = await api('POST', '/stock-receipts', body);
      id = response.data.receipt.id;
      log.fixtureId = id;
    }
    if (!id) throw Error('Fixture missing');
    const data = await api('GET', `/stock-receipts/${id}`);
    const { rows: ledger } = await pool.query('SELECT count(*)::int AS transactions FROM inventory_transactions WHERE source_id=$1', [id]);
    const { rows: dbReceipt } = await pool.query('SELECT id,status,note,updated_at FROM stock_receipts WHERE id=$1', [id]);
    const { rows: lines } = await pool.query('SELECT i.code,ri.quantity,ri.location_id,ri.asset_code FROM stock_receipt_items ri JOIN items i ON i.id=ri.item_id WHERE ri.stock_receipt_id=$1 ORDER BY i.code', [id]);
    log.events.push({ at: new Date().toISOString(), kind: 'DB_READ_ONLY', receipt: dbReceipt, lines, ledger });
    fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
    console.log(JSON.stringify({ fixtureId: id, receipt: dbReceipt[0], lines, ledger, apiStatus: data.data.receipt.status }, null, 2));
  } finally { await pool.end(); }
}
main().catch(e => { console.error(JSON.stringify({ error: e.message?.startsWith('API ') ? e.message : e.name, code: e.code })); process.exitCode = 1; });
