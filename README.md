# envelope-cast

Most budgeting apps tell you what you spent. This one tells you what you can safely spend **next**.

Envelope budgeting splits your income into purpose-driven buckets — Groceries, Rent, Subscriptions — so money has a job before it leaves your account. envelope-cast adds a **forward-looking cash-flow forecast** on top: import your bank CSV, define what bills recur when, and see a projected 30/60/90-day balance chart plus a "safe to spend" figure that accounts for everything coming due.

---

## What was the hard part

Three pieces of logic that aren't just CRUD:

**1. Recurrence engine (`server/src/lib/recurrence.ts`)**
A generator that yields future occurrence dates for daily/weekly/biweekly/monthly/yearly rules. It fast-forwards to the first date on or after a `from` boundary without materializing the full series — callers pull exactly what they need. The tricky bit: parsing ISO date strings as local noon (not UTC midnight) to prevent timezone offsets from crossing date boundaries on `addMonths`.

**2. Cash-flow forecast (`server/src/lib/forecast.ts`)**
Simulates daily balances forward by walking all active recurrence generators in lock-step across the horizon. Pure function — no I/O, no mutation of input — so it's trivially testable. Produces per-envelope balance snapshots per day, total income/expense projections, and a "safe to spend" figure (the minimum projected total balance across the window). Also computes per-envelope burn-down: days until each envelope goes negative given the last 30 days of actual spend rate.

**3. Streaming CSV import + rule-based auto-categorizer (`server/src/streams/csvImport.ts`, `server/src/lib/categorize.ts`)**
Large bank CSVs stream through a Node `pipeline` (no full-file buffering) with per-bank adapter normalization (Chase, Bank of America, Wells Fargo). Each row is auto-categorized using user-defined regex rules (compiled once via curried predicates, sorted by priority) with keyword heuristic fallback. A two-step preview → confirm flow lets the user fix any misclassifications before persisting.

---

## Architecture

```
client (React + Vite)          server (Node/Express)
───────────────────            ──────────────────────────────
AuthPage                       POST /api/auth/login|register
AccountsPage                   GET/POST/PATCH/DELETE /api/accounts
EnvelopesPage                  GET/POST/PATCH/DELETE /api/envelopes
TransactionsPage               GET/POST/PATCH /api/transactions
ImportPage ─────── text/csv ──► POST /api/import/preview
                                POST /api/import/confirm
ForecastPage ◄── JSON ─────── GET  /api/forecast?horizon=30|60|90
ReportsPage                    GET  /api/reports/spending|trends|budget-vs-actual
RulesPage                      GET/POST/DELETE /api/rules/category|recurring

Server libs (pure, no I/O):
  lib/money.ts          Integer-cent arithmetic
  lib/recurrence.ts     Generator-based date expansion
  lib/forecast.ts       Daily balance simulation
  lib/categorize.ts     Rule engine + heuristic fallback

Data flow:
  CSV → streamImport → NormalizedRow[] → categorize() → preview response
  preview + user overrides → confirm → SQLite (better-sqlite3)
  recurring_rules + balances → buildForecast() → ForecastSummary
```

See [architecture.md](architecture.md) for the Mermaid diagram.

---

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Recharts |
| Backend | Node 20+, Express, TypeScript |
| Database | SQLite via better-sqlite3 |
| Auth | bcryptjs + JWT |
| CSV parsing | csv-parse (streaming) |
| Date math | date-fns |
| Testing | Vitest |

---

## Quick start

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env
#    Edit JWT_SECRET to something real

# 3. Seed with demo data
npm run seed

# 4. Run
npm run dev
```

- **Client:** http://localhost:5173
- **API:** http://localhost:3001
- **Demo login:** demo@envelope-cast.dev / password123

---

## Tests

```bash
npm test              # 40 unit tests covering money math, recurrence, categorizer, forecast
```

Tests live in `server/src/lib/*.test.ts` — they cover the interesting logic only, not glue code.

---

## Project structure

```
envelope-cast/
├── server/
│   └── src/
│       ├── lib/           # Pure logic: money, recurrence, forecast, categorize
│       ├── importers/     # Per-bank CSV adapters (Chase, BofA, Wells Fargo)
│       ├── streams/       # Streaming CSV import pipeline
│       ├── routes/        # Express route handlers
│       ├── middleware/     # Auth guard, error handler
│       └── db/            # SQLite setup + schema
└── client/
    └── src/
        ├── features/      # Page components (accounts, envelopes, import, forecast, reports, rules)
        ├── components/    # Shell, Modal, EmptyState
        ├── hooks/         # useAsync
        ├── lib/           # api.ts (typed fetch client), format.ts, uuid.ts
        └── store/         # useAuthStore
```
