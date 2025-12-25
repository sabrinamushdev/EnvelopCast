# Architecture — envelope-cast

## Module diagram

```mermaid
graph TD
    subgraph Client["Client (React + Vite :5173)"]
        AuthPage
        EnvelopesPage
        AccountsPage
        TransactionsPage
        ImportPage
        ForecastPage
        ReportsPage
        RulesPage
        api["lib/api.ts\n(typed fetch client)"]
    end

    subgraph Server["Server (Express :3001)"]
        direction TB
        auth["POST /auth"]
        accounts["CRUD /accounts"]
        envelopes["CRUD /envelopes"]
        transactions["CRUD /transactions"]
        importRoute["POST /import/preview\nPOST /import/confirm"]
        forecastRoute["GET /forecast"]
        reportsRoute["GET /reports/*"]
        rulesRoute["CRUD /rules/*"]

        subgraph Libs["Pure libs (no I/O)"]
            money["lib/money.ts\ncent arithmetic"]
            recurrence["lib/recurrence.ts\ngenerator-based date expansion"]
            forecast["lib/forecast.ts\ndaily balance simulation"]
            categorize["lib/categorize.ts\nrule engine + heuristic fallback"]
        end

        subgraph Import["Import pipeline"]
            adapters["importers/\nChase · BofA · WellsFargo"]
            stream["streams/csvImport.ts\nNode pipeline (backpressure)"]
        end

        db["SQLite (better-sqlite3)"]
    end

    Client -- "Bearer JWT\nJSON / text/csv" --> Server
    api --> auth & accounts & envelopes & transactions & importRoute & forecastRoute & reportsRoute & rulesRoute

    importRoute --> stream --> adapters
    importRoute --> categorize
    forecastRoute --> recurrence
    forecastRoute --> forecast
    forecastRoute --> money

    auth & accounts & envelopes & transactions & importRoute & reportsRoute & rulesRoute --> db
```

## Data model

```mermaid
erDiagram
    users {
        text id PK
        text email
        text password_hash
    }
    accounts {
        text id PK
        text user_id FK
        text name
        text type
        integer balance_cents
    }
    envelopes {
        text id PK
        text user_id FK
        text name
        integer allocated_cents
        integer balance_cents
        integer rollover
    }
    transactions {
        text id PK
        text user_id FK
        text account_id FK
        text envelope_id FK
        text date
        text payee
        integer amount_cents
        text categorization
        text import_batch
    }
    category_rules {
        text id PK
        text user_id FK
        text envelope_id FK
        text payee_pattern
        integer min_amount_cents
        integer max_amount_cents
        integer priority
    }
    recurring_rules {
        text id PK
        text user_id FK
        text envelope_id FK
        text payee
        integer amount_cents
        text frequency
        text start_date
        text end_date
    }
    allocations {
        text id PK
        text user_id FK
        text envelope_id FK
        integer amount_cents
        text month
    }

    users ||--o{ accounts : owns
    users ||--o{ envelopes : owns
    users ||--o{ transactions : owns
    accounts ||--o{ transactions : contains
    envelopes ||--o{ transactions : categorizes
    envelopes ||--o{ category_rules : has
    envelopes ||--o{ recurring_rules : has
    envelopes ||--o{ allocations : has
```

## Key design decisions

**Money in integer cents end-to-end.** All arithmetic uses `lib/money.ts` (integer addition, rounding). Floating-point formatting happens only at the UI edge via `Intl.NumberFormat`. This prevents drift across recurring monthly totals.

**Forecast is a pure function.** `buildForecast()` takes current balances and recurring rules, simulates forward, and returns a summary — no database reads inside. This keeps it fast, testable with vitest, and deterministic for a given snapshot of state.

**Recurrence generator is lazy.** `occurrences()` yields dates on demand rather than materializing a full list. This matters for daily rules over long horizons (366 items for a year), and makes the API composable: callers filter, take, or collect as needed.

**CSV import is two-step.** `preview` streams and auto-categorizes without persisting anything. `confirm` persists within a transaction with user overrides applied. This prevents partial imports and gives the user a review step for any mis-categorizations, which is the primary UX value prop of the import feature.

**Adapters are plain objects.** Each bank adapter (`chase.ts`, `bofa.ts`, `wellsfargo.ts`) is a `BankAdapter` value (not a class hierarchy) with a `headerSignature` and a `parseRow` function. Auto-detection scans adapter signatures against the CSV's first row. Adding a new bank is one file + one entry in `importers/index.ts`.
