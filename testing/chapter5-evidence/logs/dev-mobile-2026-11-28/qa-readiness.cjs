// Read-only readiness checks. Credentials and JWTs stay in memory.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const dotenv = require(path.join(root, 'api/node_modules/dotenv'));
const { Pool } = require(path.join(root, 'api/node_modules/pg'));
const { createClerkClient } = require(path.join(root, 'api/node_modules/@clerk/backend'));

async function main() {
  const env = dotenv.parse(fs.readFileSync(path.join(root, 'api/.env')));
  if (!env.CLERK_SECRET_KEY?.startsWith('sk_test_') || !env.CLERK_PUBLISHABLE_KEY?.startsWith('pk_test_')) throw Error('Development keys required');
  const url = new URL(env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.port !== '5436') throw Error('Unexpected DB host/port');
  url.pathname = '/nuoi_ong_qa_mobile';
  const pool = new Pool({ connectionString: url.href });
  const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY, publishableKey: env.CLERK_PUBLISHABLE_KEY, telemetry: { disabled: true } });
  const result = { time: new Date().toISOString(), database: 'nuoi_ong_qa_mobile', api: 'http://127.0.0.1:5051/api/v1', actors: [] };
  try {
    await pool.query('BEGIN READ ONLY');
    const { rows } = await pool.query(`SELECT DISTINCT u.auth_provider_user_id AS clerk_id, u.full_name, r.code AS role
      FROM users u JOIN farm_members fm ON fm.user_id=u.id JOIN farms f ON f.id=fm.farm_id
      JOIN farm_member_roles fmr ON fmr.farm_member_id=fm.id JOIN roles r ON r.id=fmr.role_id
      WHERE f.code=$1 AND fm.status=$2 AND u.auth_provider_user_id LIKE 'user_%'
      AND r.code IN ('EMPLOYEE','WAREHOUSE_MANAGER','FARM_OWNER')`, ['FARM-DEMO', 'ACTIVE']);
    await pool.query('COMMIT');
    for (const actor of rows) {
      const entry = { role: actor.role, name: actor.full_name };
      try {
        const sessions = await clerk.sessions.getSessionList({ userId: actor.clerk_id, status: 'active', limit: 1 });
        entry.activeSessionAvailable = sessions.data.length > 0;
        if (sessions.data[0]) {
          const token = await clerk.sessions.getToken(sessions.data[0].id);
          const response = await fetch(`${result.api}/auth/me`, { headers: { Authorization: `Bearer ${token.jwt}` }, signal: AbortSignal.timeout(15000) });
          entry.authMeStatus = response.status;
          const data = await response.json();
          if (response.ok) entry.farmMemberships = data.memberships.map(m => ({ farm: m.farm.code, roles: m.roles }));
          else entry.error = typeof data.message === 'string' ? data.message : 'API rejected request';
        }
      } catch (e) { entry.error = { name: e.name, status: e.status, codes: e.errors?.map(x => x.code) }; }
      result.actors.push(entry);
    }
    fs.writeFileSync(path.join(__dirname, 'qa-readiness.redacted.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } finally { await pool.end(); }
}
main().catch(e => { console.error(JSON.stringify({ error: e.name, code: e.code })); process.exitCode = 1; });
