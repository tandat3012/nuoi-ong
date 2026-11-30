// QA-only fault proxy. Never logs headers, bodies or tokens; target is fixed to local QA API.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const fixtureId = '72ba3bcd-f7d1-4ea7-987c-eff4d800cca3';
const targetPath = `/api/v1/stock-receipts/${fixtureId}`;
const logPath = path.join(__dirname, 'receipt-006-run7-proxy.redacted.json');
const state = { fixtureId, target: '127.0.0.1:5051', proxy: '127.0.0.1:5052', blockingPatch: true, events: [] };
function record(event) {
  state.events.push({ at: new Date().toISOString(), ...event });
  fs.writeFileSync(logPath, JSON.stringify(state, null, 2));
}
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/__qa/allow' && request.method === 'POST') {
    state.blockingPatch = false;
    record({ kind: 'ALLOW_PATCH' });
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end('{"ok":true}');
    request.resume();
    return;
  }
  const isFixture = pathname === targetPath || pathname === `${targetPath}/submit`;
  if (isFixture && request.method !== 'GET') record({ method: request.method, path: pathname, action: request.method === 'PATCH' && state.blockingPatch ? 'INJECT_503' : 'FORWARD' });
  if (pathname === targetPath && request.method === 'PATCH' && state.blockingPatch) {
    request.resume();
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end('{"message":"QA: lưu nháp tạm thời thất bại"}');
    return;
  }
  const forwarded = http.request({ hostname: '127.0.0.1', port: 5051, path: request.url, method: request.method, headers: request.headers }, upstream => {
    if (isFixture && request.method !== 'GET') record({ method: request.method, path: pathname, upstreamStatus: upstream.statusCode });
    response.writeHead(upstream.statusCode, upstream.headers);
    upstream.pipe(response);
  });
  forwarded.on('error', () => {
    response.writeHead(502, { 'Content-Type': 'application/json' });
    response.end('{"message":"QA proxy upstream unavailable"}');
  });
  request.pipe(forwarded);
});
server.listen(5052, '127.0.0.1', () => {
  record({ kind: 'START' });
  console.log('QA receipt fault proxy listening on 127.0.0.1:5052');
});
