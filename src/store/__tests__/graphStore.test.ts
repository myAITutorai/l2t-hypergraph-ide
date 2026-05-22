import { beforeEach, describe, expect, it } from 'vitest'
import probabilityRaw from '../../fixtures/probability.json'
import { loadHypergraph } from '../../core/parse'
import { useGraphStore } from '../graphStore'

const baseGraph = loadHypergraph(probabilityRaw).data

beforeEach(() => {
  useGraphStore.getState().setGraph(baseGraph)
})

describe('graphStore — editing actions', () => {
  it('addNode appends a node and selects it', () => {
    const err = useGraphStore.getState().addNode('new_skill', {
      type: 'skill',
      name: 'New skill',
      difficulty_instance: 3,
    })
    expect(err).toBeNull()
    const s = useGraphStore.getState()
    expect(s.graph.nodes.new_skill).toBeDefined()
    expect(s.selectedId).toBe('new_skill')
    expect(s.metrics.nodeCount).toBe(25)
  })

  it('addNode rejects duplicate id', () => {
    const err = useGraphStore.getState().addNode('bayes', {
      type: 'skill',
      name: 'X',
      difficulty_instance: 3,
    })
    expect(err).toMatch(/already exists/)
    expect(useGraphStore.getState().metrics.nodeCount).toBe(24)
  })

  it('addNode rejects invalid difficulty', () => {
    const err = useGraphStore.getState().addNode('xyz', {
      type: 'skill',
      name: 'X',
      difficulty_instance: 7,
    })
    expect(err).toMatch(/difficulty/)
  })

  it('addEdge rejects a cycle', () => {
    // bayes already depends (transitively) on sample_space.
    // Adding sample_space → bayes is fine (already implicit), but reversing
    // any existing edge creates a cycle. Reverse prob_as_ratio → sample_space.
    const err = useGraphStore
      .getState()
      .addEdge('prob_as_ratio', 'sample_space')
    expect(err).toMatch(/cycle/)
    expect(useGraphStore.getState().graph.prerequisites['sample_space']).toBeUndefined()
  })

  it('addEdge succeeds when no cycle, then deleteEdge removes it', () => {
    const err = useGraphStore.getState().addEdge('discrete_distribution', 'bayes')
    expect(err).toBeNull()
    expect(useGraphStore.getState().graph.prerequisites.bayes).toContain('discrete_distribution')
    useGraphStore.getState().deleteEdge('discrete_distribution', 'bayes')
    expect(useGraphStore.getState().graph.prerequisites.bayes).not.toContain(
      'discrete_distribution',
    )
  })

  it('deleteNode cascades through prerequisites and hyperedges', () => {
    useGraphStore.getState().deleteNode('combinations')
    const s = useGraphStore.getState()
    expect(s.graph.nodes.combinations).toBeUndefined()
    for (const parents of Object.values(s.graph.prerequisites)) {
      expect(parents).not.toContain('combinations')
    }
    for (const members of Object.values(s.graph.task_family_hyperedges)) {
      expect(members).not.toContain('combinations')
    }
  })
})

describe('graphStore — undo / redo', () => {
  it('undo reverts addNode, redo reapplies', () => {
    const { addNode, undo, redo } = useGraphStore.getState()
    addNode('temp', { type: 'skill', name: 'Temp', difficulty_instance: 2 })
    expect(useGraphStore.getState().graph.nodes.temp).toBeDefined()
    undo()
    expect(useGraphStore.getState().graph.nodes.temp).toBeUndefined()
    redo()
    expect(useGraphStore.getState().graph.nodes.temp).toBeDefined()
  })

  it('new edit after undo clears the future stack', () => {
    const { addNode, undo } = useGraphStore.getState()
    addNode('one', { type: 'skill', name: 'One', difficulty_instance: 1 })
    addNode('two', { type: 'skill', name: 'Two', difficulty_instance: 2 })
    undo() // pops "two"
    expect(useGraphStore.getState().history.future.length).toBe(1)
    addNode('three', { type: 'skill', name: 'Three', difficulty_instance: 3 })
    expect(useGraphStore.getState().history.future.length).toBe(0)
  })

  it('undo restores after a deleteNode cascade', () => {
    const before = useGraphStore.getState().graph
    useGraphStore.getState().deleteNode('combinations')
    expect(useGraphStore.getState().graph.nodes.combinations).toBeUndefined()
    useGraphStore.getState().undo()
    const after = useGraphStore.getState().graph
    expect(after.nodes.combinations).toEqual(before.nodes.combinations)
    expect(after.prerequisites).toEqual(before.prerequisites)
    expect(after.task_family_hyperedges).toEqual(before.task_family_hyperedges)
  })

  it('setGraph clears history', () => {
    useGraphStore.getState().addNode('q', { type: 'skill', name: 'q', difficulty_instance: 2 })
    expect(useGraphStore.getState().history.past.length).toBeGreaterThan(0)
    useGraphStore.getState().setGraph(baseGraph)
    expect(useGraphStore.getState().history.past.length).toBe(0)
    expect(useGraphStore.getState().history.future.length).toBe(0)
  })
})

describe('graphStore — hyperedge editing', () => {
  it('addHyperedge + toggleHyperedgeMember', () => {
    const err = useGraphStore.getState().addHyperedge('TF99 test', [])
    expect(err).toBeNull()
    useGraphStore.getState().toggleHyperedgeMember('TF99 test', 'bayes')
    expect(useGraphStore.getState().graph.task_family_hyperedges['TF99 test']).toEqual(['bayes'])
    useGraphStore.getState().toggleHyperedgeMember('TF99 test', 'bayes')
    expect(useGraphStore.getState().graph.task_family_hyperedges['TF99 test']).toEqual([])
  })

  it('renameHyperedge moves members under new name', () => {
    const oldName = 'TF06 базовая вероятность одного события'
    const members = useGraphStore.getState().graph.task_family_hyperedges[oldName]
    const err = useGraphStore.getState().renameHyperedge(oldName, 'TF06 renamed')
    expect(err).toBeNull()
    const tf = useGraphStore.getState().graph.task_family_hyperedges
    expect(tf[oldName]).toBeUndefined()
    expect(tf['TF06 renamed']).toEqual(members)
  })

  it('deleteHyperedge removes only that family', () => {
    const before = Object.keys(useGraphStore.getState().graph.task_family_hyperedges).length
    useGraphStore.getState().deleteHyperedge('TF12 распределения, ожидание, биномиальные задачи')
    const after = Object.keys(useGraphStore.getState().graph.task_family_hyperedges).length
    expect(after).toBe(before - 1)
  })
})
