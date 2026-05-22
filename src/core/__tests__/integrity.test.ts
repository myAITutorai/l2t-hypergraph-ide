import { describe, it, expect } from 'vitest'
import probabilityRaw from '../../fixtures/probability.json'
import { loadHypergraph } from '../parse'
import { deleteNodeCascade, validateIntegrity, wouldCreateCycle } from '../integrity'

const { data: graph } = loadHypergraph(probabilityRaw)

describe('wouldCreateCycle', () => {
  it('re-adding an existing edge is a no-op (not a cycle)', () => {
    expect(wouldCreateCycle(graph, 'sample_space', 'prob_as_ratio')).toBeNull()
  })

  it('reverse of an existing edge creates a cycle', () => {
    const c = wouldCreateCycle(graph, 'prob_as_ratio', 'sample_space')
    expect(c).not.toBeNull()
    expect(c![0]).toBe('prob_as_ratio')
    expect(c![c!.length - 1]).toBe('prob_as_ratio')
    expect(c).toContain('sample_space')
  })

  it('long indirect reverse (bayes → sample_space) is a cycle', () => {
    const c = wouldCreateCycle(graph, 'bayes', 'sample_space')
    expect(c).not.toBeNull()
    expect(c![0]).toBe('bayes')
    expect(c![c!.length - 1]).toBe('bayes')
    // It should pass through prob_as_ratio on its way back to bayes
    expect(c).toContain('prob_as_ratio')
  })

  it('unrelated edge (between two roots\' subgraphs) does NOT create a cycle', () => {
    // multiplication_principle has descendants {factorial, permutations, combinations, ...}
    // event_set_ops has descendants like complement, mut_excl_add, conditional_prob, ...
    // These two subtrees do not converge back, so no cycle.
    expect(wouldCreateCycle(graph, 'multiplication_principle', 'event_set_ops')).toBeNull()
  })

  it('self-loop rejected', () => {
    expect(wouldCreateCycle(graph, 'sample_space', 'sample_space')).toEqual([
      'sample_space',
      'sample_space',
    ])
  })
})

describe('deleteNodeCascade', () => {
  it('removes the node and all references from prerequisites and hyperedges', () => {
    const after = deleteNodeCascade(graph, 'prob_as_ratio')
    expect('prob_as_ratio' in after.nodes).toBe(false)
    // No remaining prerequisite mentions it as parent or child.
    for (const [, parents] of Object.entries(after.prerequisites)) {
      expect(parents).not.toContain('prob_as_ratio')
    }
    expect('prob_as_ratio' in after.prerequisites).toBe(false)
    for (const members of Object.values(after.task_family_hyperedges)) {
      expect(members).not.toContain('prob_as_ratio')
    }
    expect(validateIntegrity(after)).toEqual([])
  })

  it('no-op for unknown id', () => {
    const after = deleteNodeCascade(graph, 'no_such_node')
    expect(after).toBe(graph)
  })
})

describe('validateIntegrity', () => {
  it('clean fixture passes', () => {
    expect(validateIntegrity(graph)).toEqual([])
  })
})
