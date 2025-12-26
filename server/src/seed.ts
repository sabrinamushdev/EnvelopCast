import { getDb } from './db/index.js'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'

const db = getDb()

const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@envelope-cast.dev')
if (existingUser) {
  console.warn('Seed already applied (demo@envelope-cast.dev exists). Run DELETE FROM users WHERE email = ? to reset.')
  process.exit(0)
}

const userId = randomUUID()
const passwordHash = await bcrypt.hash('password123', 12)

db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(userId, 'demo@envelope-cast.dev', passwordHash)

const checkingId = randomUUID()
const savingsId = randomUUID()

db.prepare('INSERT INTO accounts (id, user_id, name, type, balance_cents) VALUES (?, ?, ?, ?, ?)').run(
  checkingId, userId, 'Chase Checking', 'checking', 347822,
)
db.prepare('INSERT INTO accounts (id, user_id, name, type, balance_cents) VALUES (?, ?, ?, ?, ?)').run(
  savingsId, userId, 'Emergency Fund', 'savings', 1500000,
)

const envelopes: Array<{ name: string; allocated: number; balance: number }> = [
  { name: 'Groceries',      allocated: 60000,  balance: 32400 },
  { name: 'Dining',         allocated: 25000,  balance: 8200 },
  { name: 'Housing',        allocated: 200000, balance: 200000 },
  { name: 'Transport',      allocated: 15000,  balance: 6500 },
  { name: 'Subscriptions',  allocated: 8000,   balance: 3700 },
  { name: 'Health',         allocated: 10000,  balance: 10000 },
  { name: 'Shopping',       allocated: 20000,  balance: -4200 },
  { name: 'Savings Goal',   allocated: 50000,  balance: 50000 },
]

const envelopeIds: Record<string, string> = {}
for (const env of envelopes) {
  const id = randomUUID()
  envelopeIds[env.name] = id
  db.prepare('INSERT INTO envelopes (id, user_id, name, allocated_cents, balance_cents, rollover) VALUES (?, ?, ?, ?, ?, 1)')
    .run(id, userId, env.name, env.allocated, env.balance)
}

// Recurring rules
const recurring: Array<{
  payee: string; envelope: string; amountCents: number
  frequency: string; startDate: string
}> = [
  { payee: 'Landlord - Rent',     envelope: 'Housing',       amountCents: -200000, frequency: 'monthly',   startDate: '2025-01-01' },
  { payee: 'Employer Paycheck',   envelope: 'Savings Goal',  amountCents: 350000,  frequency: 'biweekly',  startDate: '2025-01-03' },
  { payee: 'Netflix',             envelope: 'Subscriptions', amountCents: -1599,   frequency: 'monthly',   startDate: '2025-01-15' },
  { payee: 'Spotify',             envelope: 'Subscriptions', amountCents: -999,    frequency: 'monthly',   startDate: '2025-01-22' },
  { payee: 'Gym Membership',      envelope: 'Health',        amountCents: -4500,   frequency: 'monthly',   startDate: '2025-01-01' },
  { payee: 'Electric Bill',       envelope: 'Housing',       amountCents: -8000,   frequency: 'monthly',   startDate: '2025-01-20' },
  { payee: 'Internet - Comcast',  envelope: 'Housing',       amountCents: -6900,   frequency: 'monthly',   startDate: '2025-01-10' },
]

for (const r of recurring) {
  db.prepare(`
    INSERT INTO recurring_rules (id, user_id, envelope_id, payee, amount_cents, frequency, start_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), userId, envelopeIds[r.envelope], r.payee, r.amountCents, r.frequency, r.startDate)
}

// Category rules
const categoryRules: Array<{
  envelope: string; pattern: string; priority: number
}> = [
  { envelope: 'Groceries',     pattern: 'whole foods|trader joe|safeway|kroger|publix|aldi',   priority: 10 },
  { envelope: 'Dining',        pattern: 'doordash|uber eats|grubhub|chipotle|mcdonald|panera', priority: 10 },
  { envelope: 'Subscriptions', pattern: 'netflix|hulu|spotify|disney|apple',                   priority: 10 },
  { envelope: 'Transport',     pattern: 'uber|lyft|shell|chevron|bp|exxon|mta|bart',           priority: 10 },
  { envelope: 'Health',        pattern: 'cvs|walgreens|pharmacy|clinic|doctor|dental',         priority: 10 },
  { envelope: 'Shopping',      pattern: 'amazon|target|walmart|costco',                        priority: 5  },
]

for (const r of categoryRules) {
  db.prepare(`
    INSERT INTO category_rules (id, user_id, envelope_id, payee_pattern, priority)
    VALUES (?, ?, ?, ?, ?)
  `).run(randomUUID(), userId, envelopeIds[r.envelope], r.pattern, r.priority)
}

// Realistic transactions for the last 30 days
const today = new Date()
function daysAgo(n: number) {
  const d = new Date(today)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const transactions: Array<{
  date: string; payee: string; amountCents: number; envelope: string
}> = [
  { date: daysAgo(1),  payee: 'WHOLE FOODS MARKET #452',  amountCents: -8730,  envelope: 'Groceries' },
  { date: daysAgo(2),  payee: 'CHIPOTLE MEXICAN GRILL',   amountCents: -1425,  envelope: 'Dining' },
  { date: daysAgo(3),  payee: 'NETFLIX.COM',               amountCents: -1599,  envelope: 'Subscriptions' },
  { date: daysAgo(4),  payee: 'AMAZON.COM MARKETPLACE',   amountCents: -3299,  envelope: 'Shopping' },
  { date: daysAgo(5),  payee: 'TRADER JOES #261',          amountCents: -6410,  envelope: 'Groceries' },
  { date: daysAgo(5),  payee: 'LYFT RIDE',                 amountCents: -1820,  envelope: 'Transport' },
  { date: daysAgo(7),  payee: 'DOORDASH CHIPOTLE',         amountCents: -2330,  envelope: 'Dining' },
  { date: daysAgo(8),  payee: 'SHELL GAS STATION',         amountCents: -5580,  envelope: 'Transport' },
  { date: daysAgo(10), payee: 'CVS PHARMACY #2891',        amountCents: -2415,  envelope: 'Health' },
  { date: daysAgo(10), payee: 'SAFEWAY STORES #1842',      amountCents: -9200,  envelope: 'Groceries' },
  { date: daysAgo(12), payee: 'SPOTIFY USA',               amountCents: -999,   envelope: 'Subscriptions' },
  { date: daysAgo(13), payee: 'PANERA BREAD #1029',        amountCents: -1850,  envelope: 'Dining' },
  { date: daysAgo(14), payee: 'TARGET.COM',                amountCents: -5620,  envelope: 'Shopping' },
  { date: daysAgo(15), payee: 'LANDLORD - RENT',           amountCents: -200000, envelope: 'Housing' },
  { date: daysAgo(15), payee: 'EMPLOYER PAYCHECK',         amountCents: 350000,  envelope: 'Savings Goal' },
  { date: daysAgo(17), payee: 'AMAZON PRIME',              amountCents: -1499,  envelope: 'Shopping' },
  { date: daysAgo(18), payee: 'WHOLE FOODS MARKET #452',   amountCents: -7240,  envelope: 'Groceries' },
  { date: daysAgo(19), payee: 'UBER TRIP',                 amountCents: -2150,  envelope: 'Transport' },
  { date: daysAgo(20), payee: 'COMCAST INTERNET',          amountCents: -6900,  envelope: 'Housing' },
  { date: daysAgo(21), payee: 'SUSHI RESTAURANT',          amountCents: -4800,  envelope: 'Dining' },
  { date: daysAgo(22), payee: 'WALGREENS #4521',           amountCents: -1230,  envelope: 'Health' },
  { date: daysAgo(24), payee: 'TRADER JOES #261',          amountCents: -5830,  envelope: 'Groceries' },
  { date: daysAgo(25), payee: 'BP GAS STATION',            amountCents: -4920,  envelope: 'Transport' },
  { date: daysAgo(27), payee: 'ELECTRIC COMPANY',          amountCents: -8000,  envelope: 'Housing' },
  { date: daysAgo(28), payee: 'GRUBHUB ORDER',             amountCents: -1980,  envelope: 'Dining' },
  { date: daysAgo(30), payee: 'EMPLOYER PAYCHECK',         amountCents: 350000,  envelope: 'Savings Goal' },
]

const insertTx = db.prepare(`
  INSERT INTO transactions (id, user_id, account_id, envelope_id, date, payee, amount_cents, categorization)
  VALUES (?, ?, ?, ?, ?, ?, ?, 'rule')
`)
for (const tx of transactions) {
  insertTx.run(randomUUID(), userId, checkingId, envelopeIds[tx.envelope], tx.date, tx.payee, tx.amountCents)
}

console.log('Seed complete.')
console.log('Login: demo@envelope-cast.dev / password123')
