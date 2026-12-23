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

There are two passwords. The first time the app opens it asks you to choose both; they are
stored as salted hashes in the database, and the full login can change them later from the
**Passwords** button. (Optionally, `OFFICE_FULL_PASSWORD` and `OFFICE_STAFF_PASSWORD` environment
variables in Vercel override them.)

| Login | Who | Sees |
|-------|-----|------|
| Full access | Owner and accounts | Everything, including Bookkeeping, Budgets and every € amount. |
| Staff | Management and office staff | Projects, time sheets, site log, materials, suppliers, people, with **no** Bookkeeping or Budgets pages and no € amounts (contract value, hourly cost, labour cost, material cost). |

The server enforces this: staff logins never receive financial data, cannot read or write
Bookkeeping or Budgets, and when staff edit a project, person or material the stored €
amounts are kept. Each person also types their name, which is saved on records they add.

Records are stored in Upstash Redis as `office:<collection>` hashes, one field per record, so
two people saving different records at once never overwrite each other. The app refreshes every
30 seconds and when it comes back into view, and keeps a copy on the device to open offline.

To lock someone out, change the passwords from the **Passwords** button; everyone signs in again
with the new ones. The API is one serverless function, `api/office.js`.

## Cashflow link

The full login has a **Cashflow** button. Paste the connector link from the Cashflow app
(Settings → Claude connector → Copy link) once. After that every expense saved in Bookkeeping is
sent to the Cashflow app by itself: paid ones as money out, unpaid or part-paid ones as payables
due on their date (gross, net + VAT). Editing or deleting the expense here updates it there.
Revenue is not sent; it is entered in Cashflow by hand. The Office app is the master for these
expenses, so change them here, not in Cashflow. **Send all expenses** pushes everything again
(safe to repeat, nothing is duplicated). The link is stored on the server only.

In the other direction, a planned payable in Cashflow can be paid with **Paid, send to Office**. It
arrives here as a Paid expense in Bookkeeping (added by "Cashflow app") and goes on to Zoho Books.
This works as soon as the link above is connected.

## Zoho Books link

The full login has a **Zoho Books** button. Connect once with a Zoho **Self Client** (the screen
lists the steps and the scope to paste), then choose which Zoho Books account each Bookkeeping
category posts to and which bank or cash account expenses are paid from. After that:

- a **Paid** expense is created in Zoho Books as an Expense;
- an **Unpaid** or **Part paid** one as a Bill from the supplier (so it needs a supplier name);
- marking that expense Paid later records a payment against the Bill;
- the invoice / receipt no. becomes the reference (or bill number), for the accountant to match;
- VAT is matched to a Zoho tax by its rate; if none matches, the gross amount is sent with a note;
- editing or deleting the expense here updates or deletes the Zoho Books entry this link made. If
  Zoho Books refuses (a locked period, a paid bill), the app says so and the entry is fixed there.

Revenue is not sent. An expense whose category has no account chosen is not sent until one is;
**Send unsent expenses** catches up. The client secret and token are stored on the server only.

## Deploy it (one time, about 10 minutes, free)

1. **Vercel:** https://vercel.com → **Add New… → Project** → import this `gc-office` repository → **Deploy**
   (no settings to change).
2. **Database:** in the new project open **Storage → Create Database → Upstash for Redis** (free plan)
   → connect it to this project. Vercel adds the connection variables by itself.
3. **Redeploy** once (Deployments → ⋯ → Redeploy) so the app picks up the database.
4. Open `https://<project-name>.vercel.app` straight away. It asks you to choose the full-access
   and staff passwords, then sign in with the full-access one and add your projects and people.

Give staff the address and the staff password; give accounts the full-access password. They can install it from the browser's install
icon (Chrome/Edge on Windows or Mac) or Safari's Add to Dock.
