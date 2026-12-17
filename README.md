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
| Bookkeeping | Daily expenses and revenue per project: category, supplier/client, invoice no., net, VAT, paid status. |
| Field time | Admin records each field worker's time in/out, break and project. Hours and labour cost are calculated. |
| Management time | Hours per manager, per project and activity. |
| Site log | Daily info, instructions, issues, deliveries, H&S notes per project, with status. |
| Materials & tools | What each project needs and by when, supplier, status. Late or due-this-week items are flagged. |
| Budgets | Budget lines per project and category vs actual (expenses + labour at each person's hourly cost). |
| Suppliers | Contacts, terms, VAT no., rating. |
| People | Workers and managers with hourly cost (used for labour cost). |

A project filter at the top narrows every page to one job. Every list exports to CSV.

## Sign-in and data

Everyone signs in with the **same team email and team password**, plus their own name.
The pair is hashed on the device into an account id (the password never leaves the
device) and records are stored in the existing Vercel KV / Upstash Redis under
`office:<account>:<collection>`, one hash field per record, so two people saving
different records at once never overwrite each other. The app refreshes every 30 seconds
and when it comes back into view, and keeps a copy on the device to open offline.

Anyone who knows the team email and password can read and change the data, so pick a
strong password and change it (and re-enter it on each device) if someone leaves.
Changing it starts a fresh, empty account.

The API is one serverless function, `api/office.js`.

## Deploy it (one time, about 10 minutes, free)

1. **Vercel:** https://vercel.com → **Add New… → Project** → import this `gc-office` repository → **Deploy**
   (no settings to change).
2. **Database:** in the new project open **Storage → Create Database → Upstash for Redis** (free plan)
   → connect it to this project. Vercel adds the connection variables by itself.
3. **Redeploy** once (Deployments → ⋯ → Redeploy) so the app picks up the database.
4. Open `https://<project-name>.vercel.app`, sign in with the team email and a new team password,
   and add your projects and people.

Give the team the address and the team login. They can install it from the browser's install
icon (Chrome/Edge on Windows or Mac) or Safari's Add to Dock.
