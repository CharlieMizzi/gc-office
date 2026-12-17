# GC Projects Office

A shared office app for the GC Projects team. It runs in any browser on Mac or Windows
(and phones), and can be installed as an app from Chrome or Edge (install icon in the
address bar) or Safari (File → Add to Dock / Share → Add to Home Screen).

It is its own app, with its own address and its own database, separate from Dawn and Cashflow.

## What it covers

| Page | What the team records |
|------|-----------------------|
| Overview | Revenue, cost, margin, budget used, who is on site today, open issues, materials due this week. |
| Projects | Code, name, client, site, status, dates, contract value. |
| Bookkeeping (full access only) | Daily expenses and revenue per project: category, supplier/client, invoice no., net, VAT, paid status. |
| Field time | Admin records each field worker's time in/out, break and project. Hours and labour cost are calculated. |
| Management time | Hours per manager, per project and activity. |
| Site log | Daily info, instructions, issues, deliveries, H&S notes per project, with status. |
| Materials & tools | What each project needs and by when, supplier, status. Late or due-this-week items are flagged. |
| Budgets (full access only) | Budget lines per project and category vs actual (expenses + labour at each person's hourly cost). |
| Suppliers | Contacts, terms, VAT no., rating. |
| People | Workers and managers with hourly cost (used for labour cost). |

A project filter at the top narrows every page to one job. Every list exports to CSV.

## Sign-in, access levels and data

There are two passwords, both set in Vercel (never in the code):

| Login | Who | Sees |
|-------|-----|------|
| `OFFICE_FULL_PASSWORD` | Owner and accounts | Everything, including Bookkeeping, Budgets and every € amount. |
| `OFFICE_STAFF_PASSWORD` | Management and office staff | Projects, time sheets, site log, materials, suppliers, people, with **no** Bookkeeping or Budgets pages and no € amounts (contract value, hourly cost, labour cost, material cost). |

The server enforces this: staff logins never receive financial data, cannot read or write
Bookkeeping or Budgets, and when staff edit a project, person or material the stored €
amounts are kept. Each person also types their name, which is saved on records they add.

Records are stored in Upstash Redis as `office:<collection>` hashes, one field per record, so
two people saving different records at once never overwrite each other. The app refreshes every
30 seconds and when it comes back into view, and keeps a copy on the device to open offline.

To lock someone out, change that password in Vercel and redeploy; everyone on that login signs
in again with the new one. The API is one serverless function, `api/office.js`.

## Deploy it (one time, about 10 minutes, free)

1. **Vercel:** https://vercel.com → **Add New… → Project** → import this `gc-office` repository → **Deploy**
   (no settings to change).
2. **Database:** in the new project open **Storage → Create Database → Upstash for Redis** (free plan)
   → connect it to this project. Vercel adds the connection variables by itself.
3. **Passwords:** Settings → Environment Variables → add `OFFICE_FULL_PASSWORD` (for you and
   accounts) and `OFFICE_STAFF_PASSWORD` (for everyone else). Use two different, strong passwords.
4. **Redeploy** once (Deployments → ⋯ → Redeploy) so the app picks up the database and passwords.
5. Open `https://<project-name>.vercel.app`, sign in with the full-access password, and add your
   projects and people.

Give staff the address and the staff password; give accounts the full-access password. They can install it from the browser's install
icon (Chrome/Edge on Windows or Mac) or Safari's Add to Dock.
