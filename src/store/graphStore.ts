import { create } from 'zustand'
import type { Hypergraph, Mode, ProbeFile, RawNode, NodeType } from '../core/types'
import { emptyGraph, indexProbesBySkill } from '../core/parse'
import { computeMetrics, type Metrics } from '../core/metrics'
import { wouldCreateCycle, deleteNodeCascade } from '../core/integrity'
import { computeAutoLayout, type XY } from '../ui/layout'

export type ColorBy = 'type' | 'difficulty'
export type PanelKey = 'A' | 'B' | 'C'

export interface FlashMessage {
  kind: 'error' | 'info'
  message: string
  expiresAt: number
}

interface Snapshot {
  graph: Hypergraph
  nodePositions: Record<string, XY>
}

interface History {
  past: Snapshot[]
  future: Snapshot[]
}

const HISTORY_LIMIT = 100
const ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

interface State {
  graph: Hypergraph
  metrics: Metrics
  mode: Mode
  panel: PanelKey
  colorBy: ColorBy
  selectedId: string | null
  selectedFamily: string | null
  nodePositions: Record<string, XY>
  /** Increments only on external position resets (load / auto-layout). The
   *  canvas listens to this counter to know when it must overwrite its own
   *  live positions, so per-pixel drags don't trigger re-syncs. */
  layoutVersion: number
  probes: ProbeFile | null
  probesBySkill: Record<string, ProbeFile['probes']>
  loadErrors: { graph: string[]; probes: string[] }
  flash: FlashMessage | null
  history: History

  setGraph: (g: Hypergraph) => void
  setMode: (m: Mode) => void
  setPanel: (p: PanelKey) => void
  setColorBy: (c: ColorBy) => void
  selectNode: (id: string | null) => void
  selectFamily: (tf: string | null) => void
  setNodePosition: (id: string, pos: XY) => void
  resetLayout: () => void
  setProbes: (p: ProbeFile | null) => void
  setLoadErrors: (kind: 'graph' | 'probes', errors: string[]) => void
  setFlash: (msg: FlashMessage | null) => void

  addNode: (id: string, node: RawNode, pos?: XY) => string | null
  updateNode: (id: string, patch: Partial<RawNode>) => string | null
  deleteNode: (id: string) => void
  addEdge: (parent: string, child: string) => string | null
  deleteEdge: (parent: string, child: string) => void

  addHyperedge: (name: string, members: string[]) => string | null
  renameHyperedge: (oldName: string, newName: string) => string | null
  deleteHyperedge: (name: string) => void
  toggleHyperedgeMember: (name: string, nodeId: string) => void

  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean

  validateNewNodeId: (id: string) => string | null
  validateDifficulty: (d: number) => string | null
}

function snapshotOf(s: State): Snapshot {
  return { graph: s.graph, nodePositions: s.nodePositions }
}

/** Build a Partial<State> update that records the current state into history
 *  and applies the provided patch. Clears `future` (new edit branches off). */
function withHistory(prev: State, patch: Partial<State>): Partial<State> {
  const past = [...prev.history.past, snapshotOf(prev)].slice(-HISTORY_LIMIT)
  return { ...patch, history: { past, future: [] } }
}

/** Build a graph-only Partial<State>: applies a graph mutator and recomputes metrics. */
function graphChange(prev: State, mutator: (g: Hypergraph) => Hypergraph): Partial<State> {
  const nextGraph = mutator(prev.graph)
  return { graph: nextGraph, metrics: computeMetrics(nextGraph) }
}

function guessNewNodePosition(positions: Record<string, XY>): XY {
  const entries = Object.values(positions)
  if (entries.length === 0) return { x: 200, y: 80 }
  let maxY = -Infinity
  let avgX = 0
  for (const p of entries) {
    if (p.y > maxY) maxY = p.y
    avgX += p.x
  }
  avgX /= entries.length
  return { x: avgX, y: maxY + 180 }
}

export const useGraphStore = create<State>((set, get) => ({
  graph: emptyGraph(),
  metrics: computeMetrics(emptyGraph()),
  mode: 'dependency',
  panel: 'A',
  colorBy: 'type',
  selectedId: null,
  selectedFamily: null,
  nodePositions: {},
  layoutVersion: 0,
  probes: null,
  probesBySkill: {},
  loadErrors: { graph: [], probes: [] },
  flash: null,
  history: { past: [], future: [] },

  setGraph: (g) => {
    const m = computeMetrics(g)
    const positions = computeAutoLayout(m.levels)
    set((prev) => ({
      graph: g,
      metrics: m,
      nodePositions: positions,
      layoutVersion: prev.layoutVersion + 1,
      selectedId: null,
      selectedFamily: null,
      history: { past: [], future: [] }, // new file resets history
    }))
  },
  setMode: (mode) => set({ mode }),
  setPanel: (panel) => set({ panel }),
  setColorBy: (colorBy) => set({ colorBy }),
  selectNode: (selectedId) => set({ selectedId }),
  selectFamily: (selectedFamily) => set({ selectedFamily }),
  setNodePosition: (id, pos) =>
    set((prev) =>
      withHistory(prev, {
        nodePositions: { ...prev.nodePositions, [id]: pos },
      }),
    ),
  resetLayout: () => {
    set((prev) =>
      withHistory(prev, {
        nodePositions: computeAutoLayout(prev.metrics.levels),
        layoutVersion: prev.layoutVersion + 1,
      }),
    )
  },
  setProbes: (p) =>
    set({
      probes: p,
      probesBySkill: p ? indexProbesBySkill(p) : {},
    }),
  setLoadErrors: (kind, errors) =>
    set((s) => ({ loadErrors: { ...s.loadErrors, [kind]: errors } })),
  setFlash: (flash) => set({ flash }),

  validateNewNodeId: (id) => {
    if (!id) return 'id is required'
    if (!ID_PATTERN.test(id))
      return 'id must start with a letter or underscore and contain only [A-Za-z0-9_]'
    if (id in get().graph.nodes) return `id "${id}" already exists`
    return null
  },

  validateDifficulty: (d) => {
    if (!Number.isInteger(d) || d < 1 || d > 5)
      return 'difficulty must be an integer in 1..5'
    return null
  },

  addNode: (id, node, pos) => {
    const err = get().validateNewNodeId(id) ?? get().validateDifficulty(node.difficulty_instance)
    if (err) return err
    if (node.type !== 'concept' && node.type !== 'skill')
      return 'type must be "concept" or "skill"'
    if (!node.name) return 'name is required'

    set((prev) => {
      const change = graphChange(prev, (g) => ({
        ...g,
        nodes: { ...g.nodes, [id]: { ...node } },
      }))
      const newPos = pos ?? guessNewNodePosition(prev.nodePositions)
      return withHistory(prev, {
        ...change,
        nodePositions: { ...prev.nodePositions, [id]: newPos },
        selectedId: id,
      })
    })
    return null
  },

  updateNode: (id, patch) => {
    if (!(id in get().graph.nodes)) return `unknown id "${id}"`
    if (patch.difficulty_instance !== undefined) {
      const err = get().validateDifficulty(patch.difficulty_instance)
      if (err) return err
    }
    if (patch.type !== undefined && patch.type !== 'concept' && patch.type !== 'skill')
      return 'type must be "concept" or "skill"'
    if (patch.name !== undefined && !patch.name) return 'name cannot be empty'

    const cleanPatch: Partial<RawNode> = {}
    if (patch.type !== undefined) cleanPatch.type = patch.type as NodeType
    if (patch.name !== undefined) cleanPatch.name = patch.name
    if (patch.difficulty_instance !== undefined)
      cleanPatch.difficulty_instance = patch.difficulty_instance
    if (patch.difficulty_rationale !== undefined)
      cleanPatch.difficulty_rationale = patch.difficulty_rationale

    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (g) => ({
          ...g,
          nodes: { ...g.nodes, [id]: { ...g.nodes[id], ...cleanPatch } },
        })),
      ),
    )
    return null
  },

  deleteNode: (id) => {
    if (!(id in get().graph.nodes)) return
    set((prev) => {
      const nextGraph = deleteNodeCascade(prev.graph, id)
      const positions = { ...prev.nodePositions }
      delete positions[id]
      return withHistory(prev, {
        graph: nextGraph,
        metrics: computeMetrics(nextGraph),
        nodePositions: positions,
        selectedId: prev.selectedId === id ? null : prev.selectedId,
      })
    })
  },

  addEdge: (parent, child) => {
    if (parent === child) return 'self-loops are not allowed'
    const g = get().graph
    if (!(parent in g.nodes)) return `unknown parent id "${parent}"`
    if (!(child in g.nodes)) return `unknown child id "${child}"`
    if ((g.prerequisites[child] ?? []).includes(parent)) return null
    const cycle = wouldCreateCycle(g, parent, child)
    if (cycle) {
      return `This edge would create a cycle: ${cycle.join(' → ')}`
    }
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (gg) => ({
          ...gg,
          prerequisites: {
            ...gg.prerequisites,
            [child]: [...(gg.prerequisites[child] ?? []), parent],
          },
        })),
      ),
    )
    return null
  },

  deleteEdge: (parent, child) => {
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (g) => {
          const existing = g.prerequisites[child] ?? []
          const filtered = existing.filter((p) => p !== parent)
          const next = { ...g.prerequisites }
          if (filtered.length > 0) next[child] = filtered
          else delete next[child]
          return { ...g, prerequisites: next }
        }),
      ),
    )
  },

  addHyperedge: (name, members) => {
    const trimmed = name.trim()
    if (!trimmed) return 'family name is required'
    const g = get().graph
    if (trimmed in g.task_family_hyperedges) return `family "${trimmed}" already exists`
    const seen = new Set<string>()
    const cleanMembers: string[] = []
    for (const m of members) {
      if (!(m in g.nodes)) return `unknown member id "${m}"`
      if (!seen.has(m)) {
        cleanMembers.push(m)
        seen.add(m)
      }
    }
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (gg) => ({
          ...gg,
          task_family_hyperedges: {
            ...gg.task_family_hyperedges,
            [trimmed]: cleanMembers,
          },
        })),
      ),
    )
    return null
  },

  renameHyperedge: (oldName, newName) => {
    const trimmed = newName.trim()
    if (!trimmed) return 'family name is required'
    const g = get().graph
    if (!(oldName in g.task_family_hyperedges)) return `unknown family "${oldName}"`
    if (trimmed === oldName) return null
    if (trimmed in g.task_family_hyperedges)
      return `family "${trimmed}" already exists`
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (gg) => {
          const next: Record<string, string[]> = {}
          for (const [k, v] of Object.entries(gg.task_family_hyperedges)) {
            next[k === oldName ? trimmed : k] = v
          }
          return { ...gg, task_family_hyperedges: next }
        }),
      ),
    )
    if (get().selectedFamily === oldName) set({ selectedFamily: trimmed })
    return null
  },

  deleteHyperedge: (name) => {
    if (!(name in get().graph.task_family_hyperedges)) return
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (g) => {
          const next = { ...g.task_family_hyperedges }
          delete next[name]
          return { ...g, task_family_hyperedges: next }
        }),
      ),
    )
    if (get().selectedFamily === name) set({ selectedFamily: null })
  },

  toggleHyperedgeMember: (name, nodeId) => {
    const g = get().graph
    if (!(name in g.task_family_hyperedges)) return
    if (!(nodeId in g.nodes)) return
    set((prev) =>
      withHistory(
        prev,
        graphChange(prev, (gg) => {
          const existing = gg.task_family_hyperedges[name] ?? []
          const next = existing.includes(nodeId)
            ? existing.filter((m) => m !== nodeId)
            : [...existing, nodeId]
          return {
            ...gg,
            task_family_hyperedges: { ...gg.task_family_hyperedges, [name]: next },
          }
        }),
      ),
    )
  },

  undo: () => {
    set((prev) => {
      if (prev.history.past.length === 0) return prev
      const past = [...prev.history.past]
      const snap = past.pop() as Snapshot
      const future = [...prev.history.future, snapshotOf(prev)].slice(-HISTORY_LIMIT)
      return {
        graph: snap.graph,
        metrics: computeMetrics(snap.graph),
        nodePositions: snap.nodePositions,
        layoutVersion: prev.layoutVersion + 1,
        history: { past, future },
      }
    })
  },

  redo: () => {
    set((prev) => {
      if (prev.history.future.length === 0) return prev
      const future = [...prev.history.future]
      const snap = future.pop() as Snapshot
      const past = [...prev.history.past, snapshotOf(prev)].slice(-HISTORY_LIMIT)
      return {
        graph: snap.graph,
        metrics: computeMetrics(snap.graph),
        nodePositions: snap.nodePositions,
        layoutVersion: prev.layoutVersion + 1,
        history: { past, future },
      }
    })
  },

  canUndo: () => get().history.past.length > 0,
  canRedo: () => get().history.future.length > 0,
}))
