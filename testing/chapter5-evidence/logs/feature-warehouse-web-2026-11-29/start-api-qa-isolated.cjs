// Start the QA API against its own PostgreSQL container without changing api/.env.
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
if (!['localhost', '127.0.0.1'].includes(databaseUrl.hostname)) {
  throw new Error('QA API requires a local PostgreSQL database');
}
databaseUrl.port = '5437';
databaseUrl.hostname = '127.0.0.1';
databaseUrl.pathname = '/nuoi_ong_qa_mobile';

Object.assign(process.env, env, {
  DATABASE_URL: databaseUrl.href,
  PORT: '5051',
  PUSH_WORKER_ENABLED: 'false',
});
process.chdir(api);

const cli = path.join(api, 'node_modules/@nestjs/cli/bin/nest');
process.argv = [process.execPath, cli, 'start', '--watch'];
console.log('Starting isolated QA API on port 5051 with nuoi_ong_qa_mobile at localhost:5437; push worker disabled.');
require(cli);
