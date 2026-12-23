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
//
// Cashflow link (full login only). Expenses saved in Bookkeeping are sent on to
// the Cashflow app, so they are typed once. Revenue is not sent.
//   POST { cashflowLink: '<Cashflow connector address>' } -> connects ('' disconnects)
//   POST { cashflowStatus: true }                         -> { linked }
//   POST { cashflowResync: true }                         -> sends every expense again
//
// Zoho Books link (full login only), see _zoho.js. Expenses also go to Zoho
// Books: paid as an Expense, unpaid as a Bill. Revenue is not sent.
//   POST { zoho: { action: 'status' | 'connect' | 'org' | 'map' | 'backfill' | 'disconnect', ... } }
// The address holds the Cashflow account id, so it is kept in office:config
// (never sent to any browser) and is not part of the settings list.
import { timingSafeEqual, createHash, scryptSync, randomBytes } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { makeZoho, ZohoError } from './_zoho.js';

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
// ---- Cashflow link ----
const CF_CATS = { Labour: 'Wages', Subcontract: 'Subcontractors', Transport: 'Vehicles', Fuel: 'Vehicles', 'Permits & fees': 'Overheads' };
const num = (v) => Number(v) || 0;
// One Bookkeeping record as the Cashflow app expects it. Anything that is not
// an expense is sent as a removal, so changing a record to Revenue takes it out.
function cfEntry(id, rec, projects) {
  if (!rec || rec.kind !== 'Expense') return { id, deleted: true };
  const p = projects && rec.project ? projects[rec.project] : null;
  const name = [p && (p.code || p.name), rec.party, rec.desc].map((v) => String(v || '').trim()).filter(Boolean).join(' · ') || rec.category || 'Expense';
  return {
    id,
    date: rec.date,
    amount: Math.round((num(rec.net) + num(rec.vat)) * 100) / 100,
    name,
    category: CF_CATS[rec.category] || rec.category || 'Expenses',
    paid: !(rec.status === 'Unpaid' || rec.status === 'Part paid'),
  };
}
function cfParse(address) {
  let u;
  try { u = new URL(String(address).trim()); } catch { return null; }
  const m = u.pathname.match(/[a-f0-9]{64}/);
  if (u.protocol !== 'https:' || !m) return null;
  return { url: u.origin + '/api/cashflow-account', acct: m[0] };
}
async function cfCall(link, init) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 6000);
  try {
    return await fetch(link.url, { ...init, signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'X-Account': link.acct } });
  } finally { clearTimeout(t); }
}
// Returns 'off' (not connected), 'sent' or 'failed'. Never throws: a Cashflow
// problem must not stop the record being saved here.
async function cfSend(entries) {
  try {
    const cfg = await loadCfg();
    if (!cfg || !cfg.cashflow) return 'off';
    const r = await cfCall(cfg.cashflow, { method: 'POST', body: JSON.stringify({ office: entries }) });
    return r.ok ? 'sent' : 'failed';
  } catch (err) {
    console.error('cashflow send failed', err && err.name);
    return 'failed';
  }
}
// ---- Expenses arriving from Cashflow ----
// A planned payable paid in the Cashflow app is recorded here as a Paid
// expense. The Cashflow server calls with X-Cashflow-Account; only the account
// this app is linked to is accepted.
//   POST { fromCashflow: { list: true } }  -> { projects: [{ id, name }], categories }
//   POST { fromCashflow: { expense } }     -> { entry, zoho }  (entry = what Cashflow records)
// The record id comes from the payable id, so a repeated call never adds a second one.
const COST_CATS = ['Materials', 'Labour', 'Subcontract', 'Plant & tools', 'Transport', 'Fuel', 'Permits & fees', 'Overheads', 'Other'];
const METHODS = ['Bank transfer', 'Card', 'Cash', 'Cheque', 'Direct debit'];
async function fromCashflow(req, res) {
  const cfg = await loadCfg(true);
  if (req.method !== 'POST' || !cfg || !cfg.cashflow || !same(req.headers['x-cashflow-account'], cfg.cashflow.acct)) {
    return res.status(403).json({ error: 'Not linked' });
  }
  const b = (await readBody(req)).fromCashflow || {};
  const projects = parseAll(await kv.hgetall(key('projects')));
  if (b.list) {
    const list = Object.entries(projects).map(([id, p]) => ({ id, name: [p.code, p.name].filter(Boolean).join(' · ') || id }));
    list.sort((x, y) => x.name.localeCompare(y.name));
    return res.status(200).json({ projects: list, categories: COST_CATS, methods: METHODS });
  }
  const e = b.expense || {};
  const id = recId('cf_' + String(e.payableId || ''));
  const text = (v, n) => String(v || '').trim().slice(0, n);
  const net = Math.round(num(e.net) * 100) / 100, vat = Math.round(num(e.vat) * 100) / 100;
  if (!id || !e.payableId || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) || !COST_CATS.includes(e.category) || !(net > 0) || vat < 0) {
    return res.status(400).json({ error: 'Bad expense' });
  }
  if (e.project && !projects[e.project]) return res.status(400).json({ error: 'Unknown project' });
  let rec = parse(await kv.hget(key('txns'), id));
  if (!rec) {
    const now = new Date().toISOString();
    rec = {
      date: e.date, kind: 'Expense', project: e.project || '', category: e.category, party: text(e.party, 200), ref: text(e.ref, 50),
      desc: text(e.desc, 300), net, vat, status: 'Paid', method: METHODS.includes(e.method) ? e.method : 'Bank transfer', notes: '',
      created: now, createdBy: 'Cashflow app', updated: now, updatedBy: 'Cashflow app',
    };
    await kv.hset(key('txns'), { [id]: JSON.stringify(rec) });
    await kv.hset(VER, { txns: stamp() });
  }
  const zb = await zoho.send(id, rec, rec.project ? projects[rec.project] : null);
  // Cashflow records the entry itself, in the same write that removes the payable.
  return res.status(200).json({ entry: cfEntry(id, rec, projects), zoho: zb });
}
const zoho = makeZoho({ kv, loadCfg: (fresh) => loadCfg(fresh), saveCfg: (cfg) => saveCfg(cfg) });
const parseAll = (hash) => Object.fromEntries(Object.entries(hash || {}).map(([id, v]) => [id, parse(v)]).filter(([, r]) => r));

const parse = (v) => { try { const r = typeof v === 'string' ? JSON.parse(v) : v; return r && typeof r === 'object' ? r : null; } catch { return null; } };
function strip(col, rec) {
  const out = { ...rec };
  for (const f of MONEY_FIELDS[col] || []) delete out[f];
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.headers['x-cashflow-account']) return await fromCashflow(req, res);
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
        const keep = (await loadCfg(true)) || {};
        await saveCfg({ ...keep, full: sealed(p.full), staff: sealed(p.staff), at: Date.now() });
        return res.status(200).json({ ok: true });
      }
      if (body.zoho) {
        if (role !== 'full') return res.status(403).json({ error: 'Full access only' });
        const a = body.zoho;
        try {
          if (a.action === 'status') return res.status(200).json(await zoho.status());
          if (a.action === 'connect') return res.status(200).json(await zoho.connect(a));
          if (a.action === 'org') return res.status(200).json(await zoho.setOrg(a.org));
          if (a.action === 'map') return res.status(200).json(await zoho.setMap(a));
          if (a.action === 'disconnect') return res.status(200).json(await zoho.disconnect());
          if (a.action === 'backfill') {
            const [txns, projects] = await Promise.all([kv.hgetall(key('txns')), kv.hgetall(key('projects'))]);
            return res.status(200).json(await zoho.backfill(parseAll(txns), parseAll(projects)));
          }
          return res.status(400).json({ error: 'Unknown action' });
        } catch (err) {
          if (!(err instanceof ZohoError)) { console.error('zoho setup', err && err.name); return res.status(502).json({ error: 'Could not reach Zoho Books' }); }
          return res.status(err.zoho === 'input' ? 400 : err.zoho === 'auth' ? 422 : 502).json({ error: String(err.message).slice(0, 200) });
        }
      }
      if (body.cashflowLink !== undefined || body.cashflowStatus || body.cashflowResync) {
        if (role !== 'full') return res.status(403).json({ error: 'Full access only' });
        const cfg = (await loadCfg(true)) || {};
        if (body.cashflowStatus) return res.status(200).json({ linked: !!cfg.cashflow });
        if (body.cashflowLink !== undefined) {
          if (!String(body.cashflowLink).trim()) {
            delete cfg.cashflow;
            await saveCfg(cfg);
            return res.status(200).json({ linked: false });
          }
          const link = cfParse(body.cashflowLink);
          if (!link) return res.status(400).json({ error: 'Not a Cashflow address' });
          let ok = false;
          try { const r = await cfCall(link, { method: 'GET' }); ok = r.ok && !!(await r.json()).data; } catch { ok = false; }
          if (!ok) return res.status(422).json({ error: 'Cashflow did not answer for that address' });
          cfg.cashflow = link;
          await saveCfg(cfg);
          return res.status(200).json({ linked: true });
        }
        if (!cfg.cashflow) return res.status(409).json({ error: 'Not connected' });
        const [txns, projects] = await Promise.all([kv.hgetall(key('txns')), kv.hgetall(key('projects'))]);
        const pr = parseAll(projects);
        const entries = Object.entries(parseAll(txns)).filter(([, r]) => r.kind === 'Expense').map(([id, r]) => cfEntry(id, r, pr));
        const sent = entries.length ? await cfSend(entries) : 'sent';
        return res.status(sent === 'sent' ? 200 : 502).json({ cashflow: sent, count: entries.length });
      }
      const col = OFFICE_COLS.includes(body.col) ? body.col : null;
      const id = recId(body.id);
      if (!col || !id) return res.status(400).json({ error: 'Bad record' });
      if (role !== 'full' && (FULL_ONLY_COLS.includes(col) || FULL_WRITE_COLS.includes(col))) return res.status(403).json({ error: 'Full access only' });
      if (body.delete) {
        await kv.hdel(key(col), id);
        await kv.hset(VER, { [col]: stamp() });
        if (col !== 'txns') return res.status(200).json({ ok: true });
        const [cashflow, zb] = await Promise.all([cfSend([{ id, deleted: true }]), zoho.drop(id)]);
        return res.status(200).json({ ok: true, cashflow, zoho: zb });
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
      let cashflow, zb;
      if (col === 'txns') {
        const cfg = await loadCfg();
        const pid = cfg && (cfg.cashflow || cfg.zoho) && rec.kind === 'Expense' && recId(rec.project);
        const p = pid ? parse(await kv.hget(key('projects'), pid)) : null;
        [cashflow, zb] = await Promise.all([
          cfg && cfg.cashflow ? cfSend([cfEntry(id, rec, p ? { [rec.project]: p } : null)]) : 'off',
          zoho.send(id, rec, p),
        ]);
      }
      return res.status(200).json({ ok: true, at: Date.now(), cashflow, zoho: zb });
    }

    res.setHeader('Allow', 'GET, POST, PUT, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('office error', err);
    return res.status(500).json({ error: 'Sync failed' });
  }
}
