import type { Hypergraph } from './types'
import type { Metrics } from './metrics'
import { validateIntegrity } from './integrity'

/** Build the JSON-serialisable object that the UI exports. Preserves any
 *  non-spec top-level fields that were present in the loaded file. */
export function serializeGraph(graph: Hypergraph, metrics: Metrics): Record<string, unknown> {
  const nodes: Record<string, Record<string, unknown>> = {}
  for (const [id, n] of Object.entries(graph.nodes)) {
    const out: Record<string, unknown> = {
      type: n.type,
      name: n.name,
      difficulty_instance: n.difficulty_instance,
      dependency_depth: metrics.depths[id] ?? 0,
    }
    if (n.difficulty_rationale) out.difficulty_rationale = n.difficulty_rationale
    nodes[id] = out
  }

  // Topological order (stable: by (depth, id))
  const ordered = Object.entries(metrics.depths)
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id)

  return {
    ...graph.passThrough,
    domain: graph.domain,
    version: graph.version,
    node_count: Object.keys(graph.nodes).length,
    nodes,
    prerequisites: graph.prerequisites,
    task_family_hyperedges: graph.task_family_hyperedges,
    topological_levels: Object.fromEntries(
      Object.entries(metrics.levels).map(([d, ids]) => [`L${d}`, [...ids].sort()]),
    ),
    topological_order: ordered,
    metrics: {
      spearman_depth_difficulty: Number(metrics.spearman.toFixed(3)),
      order_inversions_pct_ignore_ties: Number(metrics.inversions.pct.toFixed(1)),
      order_inversions_raw: {
        discordant_pairs: metrics.inversions.discordantPairs,
        comparable_untied_pairs: metrics.inversions.comparableUntiedPairs,
      },
      max_dependency_depth: metrics.maxDepth,
      dag_acyclic: metrics.acyclic,
      divergent_nodes_definition:
        'deep_light: depth >= 3 and difficulty <= 2; shallow_heavy: depth <= 2 and difficulty >= 4',
      deep_light_nodes: metrics.divergent.deepLight,
      shallow_heavy_nodes: metrics.divergent.shallowHeavy,
      divergent_node_count:
        metrics.divergent.deepLight.length + metrics.divergent.shallowHeavy.length,
      task_family_node_coverage: {
        uncovered_nodes: metrics.uncovered,
      },
    },
  }
}

export function safeFilename(domain: string, version: string): string {
  const dom = domain.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  const ver = version.replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 30)
  const base = dom || 'hypergraph'
  return `${base}_${ver || 'v1'}.json`
}

export function downloadJSON(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  // Revoke after the click is processed.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export interface ExportPreflight {
  ok: boolean
  errors: string[]
}

export function preflightExport(graph: Hypergraph): ExportPreflight {
  const errors = validateIntegrity(graph)
  return { ok: errors.length === 0, errors }
}
