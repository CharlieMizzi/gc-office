// Zoho Books link for GC Projects Office (not a route: the underscore keeps
// Vercel from serving it). Expenses saved in Bookkeeping are sent on to Zoho
// Books so the accountant can check them against the receipts:
//   Paid expense              -> an Expense in Zoho Books
//   Unpaid / part-paid        -> a Bill from the supplier
//   Bill later marked Paid    -> a vendor payment against that Bill
// Revenue is never sent. The Office app is the master: editing or deleting an
// expense here updates or deletes what this link created in Zoho Books.
//
// What is stored, all server-side only:
//   office:config .zoho  { dc, clientId, clientSecret, refresh, org, orgName,
//                          paidThrough, map: { <Office category>: <account id> },
//                          taxes: [{ id, pct }] }
//   office:zohotoken     { t, exp }   short-lived access token
//   office:zoho          hash: <Bookkeeping record id> -> { type, id, vendor, payment }
const DCS = { eu: 'eu', com: 'com', in: 'in', 'com.au': 'com.au', jp: 'jp', ca: 'ca', sa: 'sa' };
export const ZOHO_SCOPE = 'ZohoBooks.expenses.ALL,ZohoBooks.bills.ALL,ZohoBooks.vendorpayments.ALL,ZohoBooks.contacts.ALL,ZohoBooks.settings.READ,ZohoBooks.accountants.READ';
const TOKEN = 'office:zohotoken';
const LINKS = 'office:zoho';
const num = (v) => Number(v) || 0;
const r2 = (v) => Math.round(num(v) * 100) / 100;
const parse = (v) => { try { const r = typeof v === 'string' ? JSON.parse(v) : v; return r && typeof r === 'object' ? r : null; } catch { return null; } };

class ZohoError extends Error {
  constructor(message, code, status) { super(message); this.zoho = code; this.status = status; }
}
// Zoho ids can be longer than JavaScript can hold as a number. If one ever
// arrives unquoted, keep it exact by reading it as text.
const readJson = (text) => { try { return JSON.parse(String(text).replace(/("\w*_id"\s*:\s*)(\d{16,})/g, '$1"$2"')); } catch { return {}; } };
// True when Zoho says the entry is no longer there (someone removed it in Zoho Books).
const gone = (err) => err instanceof ZohoError && (err.status === 404 || /does ?n.t exist|not exist|invalid value passed for \w*_id/i.test(err.message));

async function timed(url, init, ms = 7000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(t); }
}

export function makeZoho({ kv, loadCfg, saveCfg }) {
  const accounts = (z) => `https://accounts.zoho.${z.dc}`;
  const books = (z) => `https://www.zohoapis.${z.dc}/books/v3`;

  async function tokenCall(z, params) {
    const r = await timed(`${accounts(z)}/oauth/v2/token?${new URLSearchParams(params)}`, { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error || !j.access_token) throw new ZohoError(j.error || 'token ' + r.status, 'auth');
    return j;
  }
  async function accessToken(z, fresh) {
    if (!fresh) {
      const c = parse(await kv.get(TOKEN));
      if (c && c.t && c.exp > Date.now() + 60000) return c.t;
    }
    const j = await tokenCall(z, { refresh_token: z.refresh, client_id: z.clientId, client_secret: z.clientSecret, grant_type: 'refresh_token' });
    await kv.set(TOKEN, JSON.stringify({ t: j.access_token, exp: Date.now() + (num(j.expires_in) || 3600) * 1000 }));
    return j.access_token;
  }
  // One Zoho Books call. Retries once with a new token if the old one was refused.
  async function call(z, method, path, body, query) {
    for (const fresh of [false, true]) {
      const qs = new URLSearchParams({ ...(z.org ? { organization_id: z.org } : {}), ...(query || {}) });
      const r = await timed(`${books(z)}${path}?${qs}`, {
        method,
        headers: { Authorization: 'Zoho-oauthtoken ' + (await accessToken(z, fresh)), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (r.status === 401 && !fresh) continue;
      const j = readJson(await r.text().catch(() => ''));
      if (!r.ok || (j.code !== undefined && j.code !== 0)) throw new ZohoError(j.message || 'Zoho Books ' + r.status, j.code ?? r.status, r.status);
      return j;
    }
    throw new ZohoError('Zoho Books refused the sign-in', 'auth');
  }

  const getZ = async (fresh) => { const cfg = await loadCfg(fresh); return cfg && cfg.zoho ? cfg.zoho : null; };
  async function putZ(z) {
    const cfg = (await loadCfg(true)) || {};
    if (z) cfg.zoho = z; else delete cfg.zoho;
    await saveCfg(cfg);
  }
  const getLink = async (id) => parse(await kv.hget(LINKS, id));
  const setLink = (id, link) => kv.hset(LINKS, { [id]: JSON.stringify(link) });
  const delLink = (id) => kv.hdel(LINKS, id);

  // ---- setup ----
  async function connect({ dc, clientId, clientSecret, code }) {
    const z = { dc: DCS[dc] || 'eu', clientId: String(clientId || '').trim(), clientSecret: String(clientSecret || '').trim() };
    if (!z.clientId || !z.clientSecret || !String(code || '').trim()) throw new ZohoError('Missing details', 'input');
    const j = await tokenCall(z, { grant_type: 'authorization_code', client_id: z.clientId, client_secret: z.clientSecret, code: String(code).trim() });
    if (!j.refresh_token) throw new ZohoError('Zoho did not return a lasting token', 'auth');
    z.refresh = j.refresh_token;
    await kv.set(TOKEN, JSON.stringify({ t: j.access_token, exp: Date.now() + (num(j.expires_in) || 3600) * 1000 }));
    const orgs = (await call(z, 'GET', '/organizations')).organizations || [];
    if (orgs.length === 1) { z.org = String(orgs[0].organization_id); z.orgName = orgs[0].name || ''; }
    z.map = {};
    await putZ(z);
    return status();
  }
  async function status() {
    const z = await getZ(true);
    if (!z) return { linked: false, scope: ZOHO_SCOPE };
    if (!z.org) {
      const orgs = (await call(z, 'GET', '/organizations')).organizations || [];
      return { linked: true, orgs: orgs.map((o) => ({ id: String(o.organization_id), name: o.name || '' })) };
    }
    const [coa, tx] = await Promise.all([call(z, 'GET', '/chartofaccounts'), call(z, 'GET', '/settings/taxes')]);
    const list = (coa.chartofaccounts || []).filter((a) => a.is_active !== false).map((a) => ({ id: String(a.account_id), name: a.account_name || '', type: a.account_type || '' }));
    const taxes = (tx.taxes || []).map((t) => ({ id: String(t.tax_id), pct: num(t.tax_percentage), name: t.tax_name || '' }));
    return { linked: true, org: z.org, orgName: z.orgName || '', accounts: list, taxes, map: z.map || {}, paidThrough: z.paidThrough || '' };
  }
  async function setOrg(id) {
    const z = await getZ(true);
    if (!z) throw new ZohoError('Not connected', 'input');
    const orgs = (await call(z, 'GET', '/organizations')).organizations || [];
    const o = orgs.find((x) => String(x.organization_id) === String(id));
    if (!o) throw new ZohoError('Unknown organisation', 'input');
    z.org = String(o.organization_id); z.orgName = o.name || '';
    await putZ(z);
    return status();
  }
  async function setMap({ map, paidThrough }) {
    const z = await getZ(true);
    if (!z || !z.org) throw new ZohoError('Not connected', 'input');
    const clean = {};
    for (const [k, v] of Object.entries(map || {})) if (/^\d{1,30}$/.test(String(v))) clean[String(k).slice(0, 60)] = String(v);
    z.map = clean;
    z.paidThrough = /^\d{1,30}$/.test(String(paidThrough || '')) ? String(paidThrough) : '';
    const tx = await call(z, 'GET', '/settings/taxes');
    z.taxes = (tx.taxes || []).map((t) => ({ id: String(t.tax_id), pct: num(t.tax_percentage) }));
    await putZ(z);
    return { ok: true };
  }
  async function disconnect() { await putZ(null); await kv.set(TOKEN, JSON.stringify({})); return { linked: false }; }

  // ---- sending ----
  // The Zoho tax whose rate matches VAT / net (within 0.15 of a point), if any.
  function taxFor(z, rec) {
    const net = num(rec.net), vat = num(rec.vat);
    if (!(vat > 0) || !(net > 0)) return null;
    const pct = (vat / net) * 100;
    return (z.taxes || []).filter((t) => t.pct > 0).find((t) => Math.abs(t.pct - pct) <= 0.15) || null;
  }
  async function vendorId(z, name) {
    const found = (await call(z, 'GET', '/contacts', null, { contact_name: name, contact_type: 'vendor' })).contacts || [];
    const hit = found.find((c) => String(c.contact_name || '').trim().toLowerCase() === name.toLowerCase());
    if (hit) return String(hit.contact_id);
    const made = await call(z, 'POST', '/contacts', { contact_name: name, contact_type: 'vendor' });
    return String(made.contact.contact_id);
  }
  function describe(rec, project, extra) {
    return [project && (project.code || project.name), rec.desc, extra].map((v) => String(v || '').trim()).filter(Boolean).join(' | ').slice(0, 500);
  }
  function expenseBody(z, rec, project, account, vendor) {
    const tax = taxFor(z, rec);
    const vat = num(rec.vat);
    const body = {
      account_id: account,
      paid_through_account_id: z.paidThrough,
      date: rec.date,
      amount: r2(num(rec.net) + vat),
      reference_number: String(rec.ref || '').slice(0, 50),
      description: describe(rec, project, vat > 0 && !tax ? `VAT EUR ${r2(vat).toFixed(2)} not coded` : ''),
    };
    if (tax) { body.tax_id = tax.id; body.is_inclusive_tax = true; }
    if (vendor) body.vendor_id = vendor;
    return body;
  }
  function billBody(z, id, rec, project, account, vendor) {
    const tax = taxFor(z, rec);
    const vat = num(rec.vat);
    const line = { account_id: account, description: describe(rec, project, ''), quantity: 1, rate: tax ? r2(rec.net) : r2(num(rec.net) + vat) };
    if (tax) line.tax_id = tax.id;
    return {
      vendor_id: vendor,
      bill_number: String(rec.ref || '').trim().slice(0, 50) || 'OFF-' + id,
      date: rec.date,
      due_date: rec.date,
      is_inclusive_tax: false,
      notes: vat > 0 && !tax ? `VAT EUR ${r2(vat).toFixed(2)} not coded` : '',
      line_items: [line],
    };
  }

  // Remove whatever this link created for one record. Throws if Zoho refuses.
  // If the entry was already removed in Zoho Books, that is the wanted result.
  async function remove(z, id, link) {
    try {
      if (link.type === 'expense') await call(z, 'DELETE', `/expenses/${link.id}`);
      else await call(z, 'DELETE', `/bills/${link.id}`);
    } catch (err) { if (!gone(err)) throw err; }
    await delLink(id);
  }

  // Send one Bookkeeping record. Returns { state, why? } and never throws:
  //   off       not connected            sent     created / updated / removed
  //   setup     connected but an account still has to be chosen (why names it)
  //   supplier  an unpaid expense needs a supplier name to become a Bill
  //   failed    Zoho Books refused or could not be reached (why = its message)
  async function send(id, rec, project) {
    let z;
    try {
      z = await getZ();
      if (!z || !z.refresh) return { state: 'off' };
      let link = await getLink(id);
      const isExpense = rec && rec.kind === 'Expense' && r2(num(rec.net) + num(rec.vat)) > 0;
      if (!isExpense) {
        if (link) await remove(z, id, link);
        return { state: link ? 'sent' : 'none' };
      }
      if (!z.org) return { state: 'setup', why: 'organisation' };
      const account = (z.map || {})[rec.category];
      if (!account) return { state: 'setup', why: rec.category || 'category' };
      if (!z.paidThrough) return { state: 'setup', why: 'paid from account' };
      const paid = !(rec.status === 'Unpaid' || rec.status === 'Part paid');
      const party = String(rec.party || '').trim().slice(0, 200);

      // An entry removed by hand in Zoho Books is made again from this record.
      const lost = async (err) => { if (!gone(err)) throw err; await delLink(id); link = null; };
      if (link && link.type === 'bill' && !link.payment) {
        try { await call(z, 'PUT', `/bills/${link.id}`, billBody(z, id, rec, project, account, link.vendor)); } catch (err) { await lost(err); }
      }
      if (link && link.type === 'bill') {
        if (paid && !link.payment) {
          const pay = await call(z, 'POST', '/vendorpayments', {
            vendor_id: link.vendor, date: rec.date, amount: r2(num(rec.net) + num(rec.vat)),
            paid_through_account_id: z.paidThrough, reference_number: String(rec.ref || '').slice(0, 50),
            bills: [{ bill_id: link.id, amount_applied: r2(num(rec.net) + num(rec.vat)) }],
          });
          const p = pay.vendorpayment || pay.payment || {};
          await setLink(id, { ...link, payment: String(p.payment_id || 'yes') });
        }
        // A bill already paid in Zoho Books is left as it is: changing it is the accountant's call.
        return { state: 'sent', note: link.payment ? 'paid bill left unchanged' : undefined };
      }
      if (link && link.type === 'expense') {
        if (paid) {
          try {
            await call(z, 'PUT', `/expenses/${link.id}`, expenseBody(z, rec, project, account, link.vendor || (party ? await vendorId(z, party) : '')));
            return { state: 'sent' };
          } catch (err) { await lost(err); }
        } else await remove(z, id, link); // was paid, now unpaid: becomes a Bill below
      }
      if (paid) {
        const vendor = party ? await vendorId(z, party) : '';
        const made = await call(z, 'POST', '/expenses', expenseBody(z, rec, project, account, vendor));
        await setLink(id, { type: 'expense', id: String(made.expense.expense_id), vendor });
        return { state: 'sent' };
      }
      if (!party) return { state: 'supplier' };
      const vendor = await vendorId(z, party);
      const made = await call(z, 'POST', '/bills', billBody(z, id, rec, project, account, vendor));
      await setLink(id, { type: 'bill', id: String(made.bill.bill_id), vendor });
      return { state: 'sent' };
    } catch (err) {
      console.error('zoho send failed', err && (err.zoho || err.name), err && err.message);
      return { state: 'failed', why: err instanceof ZohoError ? String(err.message).slice(0, 200) : 'Could not reach Zoho Books' };
    }
  }
  // Called when a Bookkeeping record is deleted.
  async function drop(id) {
    try {
      const z = await getZ();
      if (!z || !z.refresh) return { state: 'off' };
      const link = await getLink(id);
      if (!link) return { state: 'none' };
      await remove(z, id, link);
      return { state: 'sent' };
    } catch (err) {
      console.error('zoho delete failed', err && (err.zoho || err.name), err && err.message);
      return { state: 'failed', why: err instanceof ZohoError ? String(err.message).slice(0, 200) : 'Could not reach Zoho Books' };
    }
  }
  // Send expenses that have never been sent, a few per call so one request
  // stays short. Returns how many went, how many are left and any problems.
  async function backfill(txns, projects, batch = 8) {
    const links = (await kv.hgetall(LINKS)) || {};
    const todo = Object.entries(txns).filter(([id, r]) => r.kind === 'Expense' && !links[id]);
    let sent = 0;
    const problems = [];
    for (const [id, rec] of todo.slice(0, batch)) {
      const out = await send(id, rec, rec.project ? projects[rec.project] : null);
      if (out.state === 'sent') sent++;
      else problems.push({ id, state: out.state, why: out.why || '' });
    }
    return { sent, left: Math.max(0, todo.length - batch), problems };
  }

  return { connect, status, setOrg, setMap, disconnect, send, drop, backfill, ZohoError };
}
export { ZohoError };
