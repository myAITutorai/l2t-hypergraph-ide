import { describe, it, expect } from 'vitest'
import probabilityRaw from '../../fixtures/probability.json'
import controlRaw from '../../fixtures/control.json'
import { loadHypergraph } from '../parse'
import { computeMetrics, evaluateAcceptance, spearman } from '../metrics'

describe('probability_hypergraph_FINAL_v2.json', () => {
  const { data: graph, errors } = loadHypergraph(probabilityRaw)

  it('loads without validation errors', () => {
    expect(errors).toEqual([])
    expect(Object.keys(graph.nodes).length).toBe(24)
    expect(graph.domain).toMatch(/Counting & Probability/i)
  })

  const metrics = computeMetrics(graph)

  it('max depth = 4', () => {
    expect(metrics.maxDepth).toBe(4)
  })

  it('Spearman ρ ≈ 0.412', () => {
    expect(metrics.spearman).toBeCloseTo(0.412, 2)
  })

  it('order inversions: 46 discordant / 166 comparable ≈ 27.7%', () => {
    expect(metrics.inversions.discordantPairs).toBe(46)
    expect(metrics.inversions.comparableUntiedPairs).toBe(166)
    expect(metrics.inversions.pct).toBeCloseTo(27.7, 1)
  })

  it('deep-light = {bayes, probability_chain_rule, total_probability}', () => {
    expect(metrics.divergent.deepLight).toEqual([
      'bayes',
      'probability_chain_rule',
      'total_probability',
    ])
  })

  it('shallow-heavy = {addition_cases, combinations, restricted_counting}', () => {
    expect(metrics.divergent.shallowHeavy).toEqual([
      'addition_cases',
      'combinations',
      'restricted_counting',
    ])
  })

  it('is acyclic, has 12 task families, all nodes covered', () => {
    expect(metrics.acyclic).toBe(true)
    expect(metrics.hyperedgeCount).toBe(12)
    expect(metrics.uncovered).toEqual([])
  })

  it('dependency-mode acceptance checks all pass', () => {
    const checks = evaluateAcceptance(metrics, 'dependency')
    expect(checks.every((c) => c.passed)).toBe(true)
  })
})

describe('control_arithmetic_hypergraph_FINAL.json', () => {
  const { data: graph, errors } = loadHypergraph(controlRaw)

  it('loads without validation errors', () => {
    expect(errors).toEqual([])
    expect(Object.keys(graph.nodes).length).toBe(16)
  })

  const metrics = computeMetrics(graph)

  it('max depth = 1, 14 at L0, 2 at L1', () => {
    expect(metrics.maxDepth).toBe(1)
    expect((metrics.levels[0] ?? []).length).toBe(14)
    expect((metrics.levels[1] ?? []).length).toBe(2)
  })

  it('is acyclic, 12 task families, all covered', () => {
    expect(metrics.acyclic).toBe(true)
    expect(metrics.hyperedgeCount).toBe(12)
    expect(metrics.uncovered).toEqual([])
  })

  it('control-mode acceptance checks all pass', () => {
    const checks = evaluateAcceptance(metrics, 'control')
    expect(checks.every((c) => c.passed)).toBe(true)
  })
})

describe('spearman edge cases', () => {
  it('handles ties via averaged ranks (perfect rank order with one tie)', () => {
    // xs = [1,2,2,3], ys = [10,20,20,30] → ρ should be 1
    expect(spearman([1, 2, 2, 3], [10, 20, 20, 30])).toBeCloseTo(1, 6)
  })
  it('reverse order ⇒ -1', () => {
    expect(spearman([1, 2, 3, 4, 5], [5, 4, 3, 2, 1])).toBeCloseTo(-1, 6)
  })
  it('constant input returns 0 (denominator guard)', () => {
    expect(spearman([1, 1, 1], [1, 2, 3])).toBe(0)
  })
})
