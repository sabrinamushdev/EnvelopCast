import { describe, it, expect } from 'vitest'
import { buildCategorizer, type CategoryRule } from './categorize.js'

const rule = (overrides: Partial<CategoryRule> & { envelopeId: string }): CategoryRule => ({
  id: 'r1',
  priority: 0,
  ...overrides,
})

describe('buildCategorizer', () => {
  it('matches by payee regex', () => {
    const categorize = buildCategorizer([rule({ id: 'r1', envelopeId: 'grocery-env', payeePattern: 'whole foods|safeway' })])
    expect(categorize({ payee: 'WHOLE FOODS #123', amountCents: 5000 })).toMatchObject({
      envelopeId: 'grocery-env',
      confidence: 'rule',
    })
  })

  it('is case-insensitive on payee pattern', () => {
    const categorize = buildCategorizer([rule({ envelopeId: 'env1', payeePattern: 'amazon' })])
    expect(categorize({ payee: 'AMAZON.COM', amountCents: 2000 })).toMatchObject({ envelopeId: 'env1' })
  })

  it('no match returns uncategorized', () => {
    const categorize = buildCategorizer([rule({ envelopeId: 'env1', payeePattern: 'whole foods' })])
    expect(categorize({ payee: 'RANDOM PAYEE', amountCents: 500 })).toMatchObject({
      envelopeId: null,
      confidence: 'uncategorized',
    })
  })

  it('higher priority rule wins when both match', () => {
    const categorize = buildCategorizer([
      rule({ id: 'low', envelopeId: 'env-low', payeePattern: 'amazon', priority: 0 }),
      rule({ id: 'high', envelopeId: 'env-high', payeePattern: 'amazon', priority: 10 }),
    ])
    expect(categorize({ payee: 'AMAZON MARKETPLACE', amountCents: 100 })).toMatchObject({
      envelopeId: 'env-high',
      ruleId: 'high',
    })
  })

  it('filters on min amount', () => {
    const categorize = buildCategorizer([rule({ envelopeId: 'big-env', minAmountCents: 10000 })])
    expect(categorize({ payee: 'ANYTHING', amountCents: 5000 })).toMatchObject({ confidence: 'uncategorized' })
    expect(categorize({ payee: 'ANYTHING', amountCents: 10000 })).toMatchObject({ envelopeId: 'big-env' })
  })

  it('filters on max amount', () => {
    const categorize = buildCategorizer([rule({ envelopeId: 'small-env', maxAmountCents: 1000 })])
    expect(categorize({ payee: 'PAYEE', amountCents: 500 })).toMatchObject({ envelopeId: 'small-env' })
    expect(categorize({ payee: 'PAYEE', amountCents: 1001 })).toMatchObject({ confidence: 'uncategorized' })
  })

  it('falls back to heuristic when no rules match', () => {
    const categorize = buildCategorizer([])
    const result = categorize({ payee: 'Netflix Premium', amountCents: 1799 })
    expect(result.confidence).toBe('heuristic')
    expect(result.envelopeId).toBe('subscriptions')
  })

  it('heuristic matches grocery keywords', () => {
    const categorize = buildCategorizer([])
    expect(categorize({ payee: 'TRADER JOES #42', amountCents: 6000 })).toMatchObject({
      envelopeId: 'groceries',
      confidence: 'heuristic',
    })
  })
})
