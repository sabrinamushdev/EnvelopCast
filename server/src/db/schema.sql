PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accounts (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('checking', 'savings', 'credit', 'cash')),
  currency    TEXT NOT NULL DEFAULT 'USD',
  balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS envelopes (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  allocated_cents INTEGER NOT NULL DEFAULT 0,
  balance_cents   INTEGER NOT NULL DEFAULT 0,
  rollover        INTEGER NOT NULL DEFAULT 1, -- boolean
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id    TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  envelope_id   TEXT REFERENCES envelopes(id) ON DELETE SET NULL,
  date          TEXT NOT NULL, -- 'yyyy-MM-dd'
  payee         TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL, -- negative = debit, positive = credit
  memo          TEXT,
  categorization TEXT NOT NULL DEFAULT 'uncategorized' CHECK (categorization IN ('rule', 'heuristic', 'manual', 'uncategorized')),
  raw_ref       TEXT,
  import_batch  TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_envelope   ON transactions(envelope_id);

CREATE TABLE IF NOT EXISTS category_rules (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  envelope_id     TEXT NOT NULL REFERENCES envelopes(id) ON DELETE CASCADE,
  payee_pattern   TEXT,
  min_amount_cents INTEGER,
  max_amount_cents INTEGER,
  priority        INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recurring_rules (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  envelope_id   TEXT NOT NULL REFERENCES envelopes(id) ON DELETE CASCADE,
  payee         TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL,
  frequency     TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'yearly')),
  start_date    TEXT NOT NULL,
  end_date      TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS allocations (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  envelope_id   TEXT NOT NULL REFERENCES envelopes(id) ON DELETE CASCADE,
  amount_cents  INTEGER NOT NULL,
  month         TEXT NOT NULL, -- 'yyyy-MM'
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, envelope_id, month)
);
