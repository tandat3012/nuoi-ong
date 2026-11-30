// Launch separately without changing .env files. Stop with Ctrl+C.
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../../../..');
const dotenv = require(path.join(root, 'api/node_modules/dotenv'));
const env = dotenv.parse(fs.readFileSync(path.join(root, 'api/.env')));
if (!env.CLERK_SECRET_KEY?.startsWith('sk_test_') || !env.CLERK_PUBLISHABLE_KEY?.startsWith('pk_test_')) throw Error('Development keys required');
Object.assign(process.env, {
  NEXT_PUBLIC_API_URL: 'http://127.0.0.1:5051',
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: env.CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: env.CLERK_SECRET_KEY,
  NEXT_TELEMETRY_DISABLED: '1',
});
process.chdir(path.join(root, 'web'));
const cli = path.join(root, 'web/node_modules/next/dist/bin/next');
process.argv = [process.execPath, cli, 'dev', '--hostname', 'localhost', '--port', '3000'];
require(cli);
