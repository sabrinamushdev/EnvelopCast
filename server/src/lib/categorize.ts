export interface CategoryRule {
  id: string
  envelopeId: string
  // Predicates: all present conditions must match (AND logic)
  payeePattern?: string   // regex applied to payee (case-insensitive)
  minAmountCents?: number
  maxAmountCents?: number
  // Rule priority — higher wins when multiple rules match
  priority: number
}

export interface CategorizationInput {
  payee: string
  amountCents: number
}

export interface CategorizationResult {
  envelopeId: string | null
  ruleId: string | null
  confidence: 'rule' | 'heuristic' | 'uncategorized'
}

// Returns a curried predicate for a rule — compiled once, reused per row.
function buildPredicate(rule: CategoryRule): (input: CategorizationInput) => boolean {
  const payeeRegex = rule.payeePattern ? new RegExp(rule.payeePattern, 'i') : null

  return (input) => {
    if (payeeRegex && !payeeRegex.test(input.payee)) return false
    if (rule.minAmountCents != null && input.amountCents < rule.minAmountCents) return false
    if (rule.maxAmountCents != null && input.amountCents > rule.maxAmountCents) return false
    return true
  }
}

export function buildCategorizer(rules: CategoryRule[]) {
  // Compile predicates once; sort descending by priority so first match wins highest-priority rule
  const compiled = rules
    .map((rule) => ({ rule, test: buildPredicate(rule) }))
    .sort((a, b) => b.rule.priority - a.rule.priority)

  return function categorize(input: CategorizationInput): CategorizationResult {
    for (const { rule, test } of compiled) {
      if (test(input)) {
        return { envelopeId: rule.envelopeId, ruleId: rule.id, confidence: 'rule' }
      }
    }

    // Heuristic fallback: keyword scan on payee for common merchant categories
    const envelopeId = heuristicGuess(input.payee)
    if (envelopeId) {
      return { envelopeId, ruleId: null, confidence: 'heuristic' }
    }

    return { envelopeId: null, ruleId: null, confidence: 'uncategorized' }
  }
}

// Rough keyword heuristics — caller maps these slugs to actual envelope IDs in context
const HEURISTIC_KEYWORDS: Array<{ pattern: RegExp; slug: string }> = [
  { pattern: /grocery|safeway|kroger|whole foods|trader joe|publix|aldi|wegmans/i, slug: 'groceries' },
  { pattern: /restaurant|cafe|pizza|burger|sushi|mcdonald|starbucks|chipotle|panera|doordash|uber eats|grubhub/i, slug: 'dining' },
  { pattern: /\bamazon\b|walmart|target|costco|ebay|etsy/i, slug: 'shopping' },
  { pattern: /netflix|hulu|spotify|disney|hbo|apple tv|prime video|youtube premium/i, slug: 'subscriptions' },
  { pattern: /\buber\b|\blyft\b|taxi|transit|\bmta\b|\bbart\b|metro|gas station|shell|chevron|\bbp\b|exxon/i, slug: 'transport' },
  { pattern: /\bcvs\b|walgreens|rite aid|pharmacy|clinic|doctor|hospital|dental|vision/i, slug: 'health' },
  { pattern: /rent|mortgage|\bhoa\b|electric|comcast|at&t|verizon/i, slug: 'housing' },
]

function heuristicGuess(payee: string): string | null {
  for (const { pattern, slug } of HEURISTIC_KEYWORDS) {
    if (pattern.test(payee)) return slug
  }
  return null
}
