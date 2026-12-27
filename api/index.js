// Vercel function. vercel.json sends every /api/* request here.
import { makePool } from '../server/db.js';
import { nodeApp, httpHandler } from '../server/node.js';
let handler;
export default (req, res) => {
  if (!handler) { const pool = makePool(); handler = httpHandler(nodeApp((t, p) => pool.query(t, p))); }
  return handler(req, res);
};
