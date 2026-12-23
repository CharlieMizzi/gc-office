// GC Projects Office — shared team data, one record per Redis hash field.
// Served at /api/office.
//
// Two logins:
//   full   the owner and accounts. Sees everything.
//   staff  everyone else. Never receives bookkeeping, budgets or any euro
//          amount: the server strips them before sending.
// The two passwords are chosen in the app the first time it opens (stored in
// Redis as salted scrypt hashes) and the full login can change them later.
// OFFICE_FULL_PASSWORD / OFFICE_STAFF_PASSWORD environment variables, if set,
// take precedence.
//   POST { setup: { full, staff } }  -> first run only: sets both passwords
//   POST { passwords: { full, staff } } (full login) -> changes them
// The client sends the password in the X-Office-Key header (HTTPS only).
//   GET                              -> { role, data: { <col>: [records] }, ver, at }
//   GET ?ver=1                       -> { role, ver }  (cheap check: one Redis command)
//   GET ?cols=a,b                    -> like GET, but only those collections
// office:ver holds a change stamp per collection, so open apps can poll
// cheaply and download only the lists that changed.
//   POST { col, id, data }           -> stores one record
//   POST { col, id, delete: true }   -> removes one record
// Records are stored one per field, so two people saving different records
// at the same time never overwrite each other.
import { timingSafeEqual, createHash, scryptSync, randomBytes } from 'node:crypto';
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

const OFFICE_COLS = ['projects', 'people', 'txns', 'field', 'mgmt', 'logs', 'materials', 'budget', 'suppliers', 'settings', 'plan', 'tasks', 'bookings', 'tools', 'toolmoves', 'phases'];
// Full access only: whole collections, and money fields inside shared ones.
const FULL_ONLY_COLS = ['txns', 'budget'];
// Staff may read these but only full access may change them (e.g. the project status list).
const FULL_WRITE_COLS = ['settings'];
const MONEY_FIELDS = { projects: ['value'], people: ['rate'], materials: ['cost'], bookings: ['cost'], tools: ['value'] };
const MAX_RECORD = 64 * 1024;
const key = (col) => `office:${col}`;
const recId = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v || '')) ? String(v) : null);

const digest = (v) => createHash('sha256').update(String(v)).digest();
const same = (a, b) => !!a && !!b && timingSafeEqual(digest(a), digest(b));
const CONFIG = 'office:config';
const VER = 'office:ver';
const stamp = () => Date.now().toString(36) + randomBytes(3).toString('hex');
// Password hashes change rarely: keep them for a minute per warm instance.
// A failed match always re-reads, so a new password works at once.
let cfgCache = null;
async function loadCfg(fresh) {
  if (!fresh && cfgCache && Date.now() - cfgCache.at < 60000) return cfgCache.v;
  const v = parse(await kv.get(CONFIG));
  cfgCache = { v, at: Date.now() };
  return v;
}
const saveCfg = async (cfg) => { await kv.set(CONFIG, JSON.stringify(cfg)); cfgCache = { v: cfg, at: Date.now() }; };
const hashPw = (pw, salt) => scryptSync(String(pw), salt, 32).toString('hex');
const sealed = (pw) => { const salt = randomBytes(16).toString('hex'); return { salt, hash: hashPw(pw, salt) }; };
const matches = (pw, rec) => !!pw && !!rec && rec.salt && timingSafeEqual(Buffer.from(hashPw(pw, rec.salt), 'hex'), Buffer.from(rec.hash, 'hex'));
const goodPw = (v) => typeof v === 'string' && v.length >= 8 && v.length <= 200;
async function roleOf(req) {
  const given = String(req.headers['x-office-key'] || '');
  const env = process.env;
  if (env.OFFICE_FULL_PASSWORD && env.OFFICE_STAFF_PASSWORD) {
    if (same(given, env.OFFICE_FULL_PASSWORD)) return 'full';
    if (same(given, env.OFFICE_STAFF_PASSWORD)) return 'staff';
    return null;
  }
  for (const fresh of [false, true]) {
    const cfg = await loadCfg(fresh);
    if (!cfg) { if (fresh) return 'setup'; continue; }
    if (matches(given, cfg.full)) return 'full';
    if (matches(given, cfg.staff)) return 'staff';
  }
  return null;
}
const parse = (v) => { try { const r = typeof v === 'string' ? JSON.parse(v) : v; return r && typeof r === 'object' ? r : null; } catch { return null; } };
function strip(col, rec) {
  const out = { ...rec };
  for (const f of MONEY_FIELDS[col] || []) delete out[f];
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const role = await roleOf(req);
    if (role === 'setup') {
      // First run: nobody has chosen the passwords yet.
      if (req.method !== 'POST') return res.status(503).json({ setup: true });
      const body = await readBody(req);
      const p = body.setup || {};
      if (!goodPw(p.full) || !goodPw(p.staff) || p.full === p.staff) return res.status(400).json({ error: 'Two different passwords of 8+ characters' });
      await saveCfg({ full: sealed(p.full), staff: sealed(p.staff), at: Date.now() });
      return res.status(200).json({ ok: true });
    }
    if (!role) return res.status(401).json({ error: 'Wrong password' });
    if (req.method === 'GET') {
      const allowed = role === 'full' ? OFFICE_COLS : OFFICE_COLS.filter((c) => !FULL_ONLY_COLS.includes(c));
      const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      // Read the stamps first: a change landing mid-read is picked up next poll.
      const all = (await kv.hgetall(VER)) || {};
      const ver = {};
      for (const c of allowed) if (all[c] != null) ver[c] = String(all[c]);
      if (q.ver) return res.status(200).json({ role, ver });
      const pick = q.cols ? String(q.cols).split(',').filter((c) => allowed.includes(c)) : null;
      const cols = pick || allowed;
      const hashes = await Promise.all(cols.map((c) => kv.hgetall(key(c))));
      const data = {};
      cols.forEach((c, i) => {
        data[c] = Object.entries(hashes[i] || {}).map(([id, v]) => {
          const r = parse(v);
          return r ? { ...(role === 'full' ? r : strip(c, r)), id } : null;
        }).filter(Boolean);
      });
      return res.status(200).json({ role, data, ver, at: Date.now() });
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const body = await readBody(req);
      if (body.passwords) {
        if (role !== 'full') return res.status(403).json({ error: 'Full access only' });
        if (process.env.OFFICE_FULL_PASSWORD) return res.status(409).json({ error: 'Passwords are set in Vercel' });
        const p = body.passwords;
        if (!goodPw(p.full) || !goodPw(p.staff) || p.full === p.staff) return res.status(400).json({ error: 'Two different passwords of 8+ characters' });
        await saveCfg({ full: sealed(p.full), staff: sealed(p.staff), at: Date.now() });
        return res.status(200).json({ ok: true });
      }
      const col = OFFICE_COLS.includes(body.col) ? body.col : null;
      const id = recId(body.id);
      if (!col || !id) return res.status(400).json({ error: 'Bad record' });
      if (role !== 'full' && (FULL_ONLY_COLS.includes(col) || FULL_WRITE_COLS.includes(col))) return res.status(403).json({ error: 'Full access only' });
      if (body.delete) {
        await kv.hdel(key(col), id);
        await kv.hset(VER, { [col]: stamp() });
        return res.status(200).json({ ok: true });
      }
      const data = body.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Missing data' });
      let rec = data;
      if (role !== 'full' && MONEY_FIELDS[col]) {
        // Staff never send money fields; keep whatever full access stored.
        const old = parse(await kv.hget(key(col), id)) || {};
        rec = strip(col, data);
        for (const f of MONEY_FIELDS[col]) if (old[f] !== undefined) rec[f] = old[f];
      }
      const json = JSON.stringify(rec);
      if (json.length > MAX_RECORD) return res.status(413).json({ error: 'Too large' });
      await kv.hset(key(col), { [id]: json });
      await kv.hset(VER, { [col]: stamp() });
      return res.status(200).json({ ok: true, at: Date.now() });
    }

    res.setHeader('Allow', 'GET, POST, PUT, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('office error', err);
    return res.status(500).json({ error: 'Sync failed' });
  }
}
