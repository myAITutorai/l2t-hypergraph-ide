import type { Hypergraph, Mode } from './types'

export interface InversionResult {
  pct: number
  discordantPairs: number
  comparableUntiedPairs: number
}

export interface DivergentNodes {
  deepLight: string[]
  shallowHeavy: string[]
}

export interface Metrics {
  spearman: number
  inversions: InversionResult
  maxDepth: number
  nodeCount: number
  hyperedgeCount: number
  acyclic: boolean
  cyclePath: string[] | null
  divergent: DivergentNodes
  uncovered: string[]
  depths: Record<string, number>
  levels: Record<number, string[]>
}

export interface AcceptanceCheck {
  label: string
  passed: boolean
  detail: string
}

export function buildChildMap(graph: Hypergraph): Record<string, string[]> {
  const map: Record<string, string[]> = {}
  for (const id of Object.keys(graph.nodes)) map[id] = []
  for (const [child, parents] of Object.entries(graph.prerequisites)) {
    for (const p of parents) {
      if (map[p]) map[p].push(child)
    }
  }
  return map
}

export function findCycle(graph: Hypergraph): string[] | null {
  const childMap = buildChildMap(graph)
  const WHITE = 0
  const GRAY = 1
  const BLACK = 2
  const color: Record<string, number> = {}
  for (const id of Object.keys(graph.nodes)) color[id] = WHITE
  const stack: string[] = []
  const onStack = new Set<string>()

  function dfs(node: string): string[] | null {
    color[node] = GRAY
    stack.push(node)
    onStack.add(node)
    for (const ch of childMap[node] ?? []) {
      if (color[ch] === GRAY) {
        const idx = stack.indexOf(ch)
        return [...stack.slice(idx), ch]
      }
      if (color[ch] === WHITE) {
        const found = dfs(ch)
        if (found) return found
      }
    }
    color[node] = BLACK
    stack.pop()
    onStack.delete(node)
    return null
  }

  for (const id of Object.keys(graph.nodes)) {
    if (color[id] === WHITE) {
      const found = dfs(id)
      if (found) return found
    }
  }
  return null
}

export function computeDepths(graph: Hypergraph): Record<string, number> {
  const memo: Record<string, number> = {}
  const onStack = new Set<string>()

  const depth = (id: string): number => {
    if (id in memo) return memo[id]
    if (onStack.has(id)) return 0 // safety in case of an undetected cycle
    onStack.add(id)
    const parents = graph.prerequisites[id] ?? []
    let d = 0
    if (parents.length > 0) {
      let mx = -1
      for (const p of parents) {
        const pd = depth(p)
        if (pd > mx) mx = pd
      }
      d = mx + 1
    }
    onStack.delete(id)
    memo[id] = d
    return d
  }

  for (const id of Object.keys(graph.nodes)) depth(id)
  return memo
}

export function topologicalLevels(depths: Record<string, number>): Record<number, string[]> {
  const levels: Record<number, string[]> = {}
  for (const [id, d] of Object.entries(depths)) {
    if (!levels[d]) levels[d] = []
    levels[d].push(id)
  }
  for (const k of Object.keys(levels)) {
    levels[Number(k)].sort()
  }
  return levels
}

function averageRanks(arr: number[]): number[] {
  const indexed = arr.map((v, i) => ({ v, i }))
  indexed.sort((a, b) => a.v - b.v)
  const ranks = new Array<number>(arr.length).fill(0)
  let i = 0
  while (i < indexed.length) {
    let j = i
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++
    // 1-indexed: positions i+1 .. j+1, average rank = (i+1 + j+1) / 2
    const avg = (i + j + 2) / 2
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avg
    i = j + 1
  }
  return ranks
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length
  if (n < 2) return 0
  let mx = 0
  let my = 0
  for (let i = 0; i < n; i++) {
    mx += xs[i]
    my += ys[i]
  }
  mx /= n
  my /= n
  let num = 0
  let dx2 = 0
  let dy2 = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    num += dx * dy
    dx2 += dx * dx
    dy2 += dy * dy
  }
  const denom = Math.sqrt(dx2 * dy2)
  return denom === 0 ? 0 : num / denom
}

export function spearman(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 2) return 0
  return pearson(averageRanks(xs), averageRanks(ys))
}

export function orderInversions(
  depths: number[],
  difficulties: number[],
): InversionResult {
  let discordant = 0
  let comparable = 0
  for (let i = 0; i < depths.length; i++) {
    for (let j = i + 1; j < depths.length; j++) {
      const dd = Math.sign(depths[i] - depths[j])
      const dD = Math.sign(difficulties[i] - difficulties[j])
      if (dd === 0 || dD === 0) continue
      comparable++
      if (dd !== dD) discordant++
    }
  }
  return {
    pct: comparable > 0 ? (100 * discordant) / comparable : 0,
    discordantPairs: discordant,
    comparableUntiedPairs: comparable,
  }
}

export function findDivergent(
  graph: Hypergraph,
  depths: Record<string, number>,
): DivergentNodes {
  const deepLight: string[] = []
  const shallowHeavy: string[] = []
  for (const [id, node] of Object.entries(graph.nodes)) {
    const d = depths[id] ?? 0
    const diff = node.difficulty_instance
    if (d >= 3 && diff <= 2) deepLight.push(id)
    if (d <= 2 && diff >= 4) shallowHeavy.push(id)
  }
  deepLight.sort()
  shallowHeavy.sort()
  return { deepLight, shallowHeavy }
}

export function uncoveredNodes(graph: Hypergraph): string[] {
  const covered = new Set<string>()
  for (const members of Object.values(graph.task_family_hyperedges)) {
    for (const m of members) covered.add(m)
  }
  return Object.keys(graph.nodes)
    .filter((id) => !covered.has(id))
    .sort()
}

export function computeMetrics(graph: Hypergraph): Metrics {
  const cyclePath = findCycle(graph)
  const acyclic = cyclePath === null
  const depths = computeDepths(graph)
  const levels = topologicalLevels(depths)
  const ids = Object.keys(graph.nodes)
  const depthsArr = ids.map((i) => depths[i] ?? 0)
  const diffsArr = ids.map((i) => graph.nodes[i].difficulty_instance)
  return {
    spearman: spearman(depthsArr, diffsArr),
    inversions: orderInversions(depthsArr, diffsArr),
    maxDepth: ids.length > 0 ? Math.max(0, ...depthsArr) : 0,
    nodeCount: ids.length,
    hyperedgeCount: Object.keys(graph.task_family_hyperedges).length,
    acyclic,
    cyclePath,
    divergent: findDivergent(graph, depths),
    uncovered: uncoveredNodes(graph),
    depths,
    levels,
  }
}

export function evaluateAcceptance(metrics: Metrics, mode: Mode): AcceptanceCheck[] {
  if (mode === 'control') {
    const total = metrics.nodeCount
    const depth0 = (metrics.levels[0] ?? []).length
    const depth0Pct = total > 0 ? (100 * depth0) / total : 0
    let depthGe2 = 0
    for (const [d, ns] of Object.entries(metrics.levels)) {
      if (Number(d) >= 2) depthGe2 += ns.length
    }
    return [
      {
        label: '≥ 80% nodes at depth 0',
        passed: depth0Pct >= 80,
        detail: `${depth0}/${total} = ${depth0Pct.toFixed(1)}%`,
      },
      {
        label: 'max depth ≤ 1',
        passed: metrics.maxDepth <= 1,
        detail: `max depth = ${metrics.maxDepth}`,
      },
      {
        label: '0 nodes at depth ≥ 2',
        passed: depthGe2 === 0,
        detail: `${depthGe2} nodes`,
      },
    ]
  }
  return [
    {
      label: 'Spearman ρ ≤ 0.6',
      passed: metrics.spearman <= 0.6,
      detail: `ρ = ${metrics.spearman.toFixed(3)}`,
    },
    {
      label: '≥ 3 deep-light AND ≥ 3 shallow-heavy',
      passed:
        metrics.divergent.deepLight.length >= 3 &&
        metrics.divergent.shallowHeavy.length >= 3,
      detail: `deep-light = ${metrics.divergent.deepLight.length}, shallow-heavy = ${metrics.divergent.shallowHeavy.length}`,
    },
    {
      label: 'DAG is acyclic',
      passed: metrics.acyclic,
      detail: metrics.acyclic
        ? 'yes'
        : `cycle: ${metrics.cyclePath?.join(' → ') ?? '?'}`,
    },
    {
      label: 'every node covered by ≥ 1 hyperedge',
      passed: metrics.uncovered.length === 0,
      detail:
        metrics.uncovered.length === 0
          ? 'all covered'
          : `uncovered: ${metrics.uncovered.join(', ')}`,
    },
  ]
}
