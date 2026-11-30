// Start an isolated QA API without changing api/.env or product source.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const api = path.join(root, 'api');
const dotenv = require(path.join(api, 'node_modules/dotenv'));
const env = dotenv.parse(fs.readFileSync(path.join(api, '.env')));

if (!env.CLERK_SECRET_KEY?.startsWith('sk_test_') || !env.CLERK_PUBLISHABLE_KEY?.startsWith('pk_test_')) {
  throw new Error('QA API requires Clerk Development keys');
}
const databaseUrl = new URL(env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(databaseUrl.hostname) || databaseUrl.port !== '5436') {
  throw new Error('QA API requires the local PostgreSQL QA container on port 5436');
}
databaseUrl.pathname = '/nuoi_ong_qa_mobile';

Object.assign(process.env, env, {
  DATABASE_URL: databaseUrl.href,
  PORT: '5051',
  PUSH_WORKER_ENABLED: 'false',
});
process.chdir(api);
const cli = path.join(api, 'node_modules/@nestjs/cli/bin/nest');
process.argv = [process.execPath, cli, 'start', '--watch'];
console.log('Starting API QA on port 5051 with the local QA database target; push worker disabled.');
require(cli);
