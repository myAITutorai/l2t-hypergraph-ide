import { describe, it, expect } from 'vitest'
import probabilityRaw from '../../fixtures/probability.json'
import controlRaw from '../../fixtures/control.json'
import { loadHypergraph } from '../parse'
import { computeMetrics } from '../metrics'
import { serializeGraph } from '../serialize'

const FIXTURES: [string, unknown][] = [
  ['probability', probabilityRaw],
  ['control', controlRaw],
]

describe('export → reparse roundtrip', () => {
  for (const [name, raw] of FIXTURES) {
    it(`${name}: graph survives export and yields identical metrics`, () => {
      const { data: g1, errors: e1 } = loadHypergraph(raw)
      expect(e1).toEqual([])
      const m1 = computeMetrics(g1)
      const exported = serializeGraph(g1, m1)
      const { data: g2, errors: e2 } = loadHypergraph(exported)
      expect(e2).toEqual([])
      expect(Object.keys(g2.nodes).sort()).toEqual(Object.keys(g1.nodes).sort())
      expect(g2.prerequisites).toEqual(g1.prerequisites)
      expect(g2.task_family_hyperedges).toEqual(g1.task_family_hyperedges)
      for (const id of Object.keys(g1.nodes)) {
        expect(g2.nodes[id].type).toBe(g1.nodes[id].type)
        expect(g2.nodes[id].name).toBe(g1.nodes[id].name)
        expect(g2.nodes[id].difficulty_instance).toBe(g1.nodes[id].difficulty_instance)
        expect(g2.nodes[id].difficulty_rationale).toBe(g1.nodes[id].difficulty_rationale)
      }
      const m2 = computeMetrics(g2)
      expect(m2.maxDepth).toBe(m1.maxDepth)
      expect(m2.acyclic).toBe(m1.acyclic)
      expect(m2.spearman).toBeCloseTo(m1.spearman, 9)
      expect(m2.inversions).toEqual(m1.inversions)
      expect(m2.divergent.deepLight).toEqual(m1.divergent.deepLight)
      expect(m2.divergent.shallowHeavy).toEqual(m1.divergent.shallowHeavy)
      expect(m2.uncovered).toEqual(m1.uncovered)
    })
  }
})
