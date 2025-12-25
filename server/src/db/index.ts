import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdirSync } from 'node:fs'

const __dirname = dirname(fileURLToPath(import.meta.url))

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (_db) return _db

  const dbPath = process.env['DATABASE_URL'] ?? './data/envelope-cast.db'
  mkdirSync(dirname(dbPath), { recursive: true })

  _db = new Database(dbPath)

  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8')
  _db.exec(schema)

  return _db
}
