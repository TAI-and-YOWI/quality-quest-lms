import { start } from './main.js';
import { ApiError } from './util.js';
async function api(method, route, body) {
  let r;
  try { r = await fetch('/api/' + route, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Quality-Quest': '1' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch { throw new ApiError(0, 'No connection. Check your internet and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, d.error || 'Something went wrong. Please try again.');
  return d;
}
start({ api, demo: false });
