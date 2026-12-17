// GC Projects Office — shared team data, one record per Redis hash field.
// Served at /api/office.
//
// The client hashes (team email + ":" + team password) into a 64-hex account
// id and sends it as the X-Account header; the raw password never reaches
// the server. Everyone on the team signs in with the same pair.
//   GET                                  -> { data: { <col>: [records] }, at }
//   POST { col, id, data }               -> stores one record
//   POST { col, id, delete: true }       -> removes one record
// Records are stored one per field, so two people saving different records
// at the same time never overwrite each other.
import { Redis } from '@upstash/redis';

// Find the Redis REST URL/token however the database was connected
// (Vercel KV uses KV_REST_API_*, Upstash uses UPSTASH_REDIS_REST_*).
function resolveRedis() {
  const env = process.env;
  const find = (re) => { for (const k of Object.keys(env)) if (re.test(k) && env[k]) return env[k]; return undefined; };
  return {
    url: env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || find(/REST_API_URL$/i) || find(/UPSTASH.*URL$/i),
    token: env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || find(/REST_API_TOKEN$/i) || find(/UPSTASH.*TOKEN$/i),
  };
}
const kv = new Redis(resolveRedis());

async function readBody(req) {
  if (req.body) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const OFFICE_COLS = ['projects', 'people', 'txns', 'field', 'mgmt', 'logs', 'materials', 'budget', 'suppliers'];
const MAX_RECORD = 64 * 1024;
const key = (acct, col) => `office:${acct}:${col}`;
const acctId = (v) => (/^[a-f0-9]{64}$/.test(String(v || '').trim()) ? String(v).trim() : null);
const recId = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v || '')) ? String(v) : null);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  try {
    if (req.method === 'GET') {
      const acct = acctId(req.headers['x-account'] || q.acct);
      if (!acct) return res.status(401).json({ error: 'Bad account' });
      const hashes = await Promise.all(OFFICE_COLS.map((c) => kv.hgetall(key(acct, c))));
      const data = {};
      OFFICE_COLS.forEach((c, i) => {
        data[c] = Object.entries(hashes[i] || {}).map(([id, v]) => {
          try { const r = typeof v === 'string' ? JSON.parse(v) : v; return r && typeof r === 'object' ? { ...r, id } : null; }
          catch { return null; }
        }).filter(Boolean);
      });
      return res.status(200).json({ data, at: Date.now() });
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const body = await readBody(req);
      const acct = acctId(req.headers['x-account'] || body.acct);
      if (!acct) return res.status(401).json({ error: 'Bad account' });
      const col = OFFICE_COLS.includes(body.col) ? body.col : null;
      const id = recId(body.id);
      if (!col || !id) return res.status(400).json({ error: 'Bad record' });
      if (body.delete) {
        await kv.hdel(key(acct, col), id);
        return res.status(200).json({ ok: true });
      }
      const data = body.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Missing data' });
      const json = JSON.stringify(data);
      if (json.length > MAX_RECORD) return res.status(413).json({ error: 'Too large' });
      await kv.hset(key(acct, col), { [id]: json });
      return res.status(200).json({ ok: true, at: Date.now() });
    }

    res.setHeader('Allow', 'GET, POST, PUT, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('office error', err);
    return res.status(500).json({ error: 'Sync failed' });
  }
}
