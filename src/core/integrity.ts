import type { Hypergraph } from './types'
import { buildChildMap } from './metrics'

/**
 * Check whether adding the prerequisite edge `parent → child`
 * (i.e. "parent is a prerequisite of child") would create a cycle
 * in the current graph. Returns the cycle path
 * `[parent, child, …, parent]` if so, otherwise null.
 *
 * Rationale: a cycle would arise iff a path already exists from
 * `child` back to `parent` along the existing parent → child edges.
 * We BFS along those edges from `child` and look for `parent`.
 */
export function wouldCreateCycle(
  graph: Hypergraph,
  parent: string,
  child: string,
): string[] | null {
  if (parent === child) return [parent, parent]
  if (!(parent in graph.nodes) || !(child in graph.nodes)) return null
  // Edge already exists? Adding it again is a no-op but not a cycle.
  if ((graph.prerequisites[child] ?? []).includes(parent)) return null

  const childMap = buildChildMap(graph)
  const cameFrom = new Map<string, string>()
  const visited = new Set<string>([child])
  const queue: string[] = [child]

  while (queue.length > 0) {
    const cur = queue.shift() as string
    for (const next of childMap[cur] ?? []) {
      if (visited.has(next)) continue
      cameFrom.set(next, cur)
      if (next === parent) {
        // Reconstruct child → … → parent via cameFrom.
        const path: string[] = [parent]
        let cursor: string | undefined = parent
        while (cursor !== undefined && cursor !== child) {
          cursor = cameFrom.get(cursor)
          if (cursor === undefined) break
          path.unshift(cursor)
        }
        // path is now [child, …, parent].
        // The cycle introduced by the proposed edge parent → child is
        // parent → child → … → parent.
        return [parent, ...path]
      }
      visited.add(next)
      queue.push(next)
    }
  }
  return null
}

/**
 * Remove a node and all references to it: from `prerequisites` (both
 * as child key and as a value in any parent list) and from every
 * `task_family_hyperedges` entry. Returns a new graph.
 */
export function deleteNodeCascade(graph: Hypergraph, id: string): Hypergraph {
  if (!(id in graph.nodes)) return graph

  const nodes = { ...graph.nodes }
  delete nodes[id]

  const prerequisites: Record<string, string[]> = {}
  for (const [child, parents] of Object.entries(graph.prerequisites)) {
    if (child === id) continue
    const filtered = parents.filter((p) => p !== id)
    if (filtered.length > 0) prerequisites[child] = filtered
  }

  const task_family_hyperedges: Record<string, string[]> = {}
  for (const [tf, members] of Object.entries(graph.task_family_hyperedges)) {
    task_family_hyperedges[tf] = members.filter((m) => m !== id)
  }

  return { ...graph, nodes, prerequisites, task_family_hyperedges }
}

/**
 * Final, strict integrity check used right before export. Catches anything
 * that the live UI guards somehow let slip through.
 */
export function validateIntegrity(graph: Hypergraph): string[] {
  const errors: string[] = []
  const ids = new Set(Object.keys(graph.nodes))

  for (const [id, node] of Object.entries(graph.nodes)) {
    if (!node.name) errors.push(`node "${id}" has empty name`)
    if (
      !Number.isInteger(node.difficulty_instance) ||
      node.difficulty_instance < 1 ||
      node.difficulty_instance > 5
    ) {
      errors.push(
        `node "${id}".difficulty_instance must be integer 1..5 (got ${String(node.difficulty_instance)})`,
      )
    }
    if (node.type !== 'concept' && node.type !== 'skill') {
      errors.push(`node "${id}".type must be "concept" or "skill"`)
    }
  }

  for (const [child, parents] of Object.entries(graph.prerequisites)) {
    if (!ids.has(child)) errors.push(`prerequisites refers to unknown child "${child}"`)
    const seen = new Set<string>()
    for (const p of parents) {
      if (p === child) errors.push(`self-loop on "${child}"`)
      if (!ids.has(p)) errors.push(`prerequisites["${child}"] refers to unknown parent "${p}"`)
      if (seen.has(p)) errors.push(`prerequisites["${child}"] has duplicate parent "${p}"`)
      seen.add(p)
    }
  }

  for (const [tf, members] of Object.entries(graph.task_family_hyperedges)) {
    const seen = new Set<string>()
    for (const m of members) {
      if (!ids.has(m)) errors.push(`hyperedge "${tf}" refers to unknown node "${m}"`)
      if (seen.has(m)) errors.push(`hyperedge "${tf}" has duplicate member "${m}"`)
      seen.add(m)
    }
  }

  return errors
}
