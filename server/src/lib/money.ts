// Money is stored and computed entirely in integer cents.
// Only format at the UI edge to prevent floating-point drift.

export function toCents(dollars: number): number {
  return Math.round(dollars * 100)
}

export function fromCents(cents: number): number {
  return cents / 100
}

export function addCents(...amounts: number[]): number {
  return amounts.reduce((sum, n) => sum + n, 0)
}

export function subtractCents(a: number, b: number): number {
  return a - b
}

export function scaleCents(cents: number, factor: number): number {
  return Math.round(cents * factor)
}

// Safe integer parsing from user-supplied dollar strings like "$1,234.56"
export function parseDollarString(raw: string): number {
  const cleaned = raw.replace(/[$,\s]/g, '')
  const dollars = parseFloat(cleaned)
  if (!isFinite(dollars)) throw new Error(`Cannot parse money value: "${raw}"`)
  return toCents(dollars)
}
