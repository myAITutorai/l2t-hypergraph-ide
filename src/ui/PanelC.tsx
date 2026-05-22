import { useMemo } from 'react'
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useGraphStore } from '../store/graphStore'

type DivCategory = 'deep_light' | 'shallow_heavy' | 'neutral'

interface Point extends Record<string, unknown> {
  id: string
  name: string
  type: string
  depth: number
  difficulty: number
  /** jittered position for plotting only */
  px: number
  py: number
  category: DivCategory
}

function classify(depth: number, difficulty: number): DivCategory {
  if (depth >= 3 && difficulty <= 2) return 'deep_light'
  if (depth <= 2 && difficulty >= 4) return 'shallow_heavy'
  return 'neutral'
}

function deterministicJitter(id: string, magnitude = 0.18): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((Math.abs(h) % 1000) / 500 - 1) * magnitude
}

function renderTooltip(props: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: Point }>
}) {
  if (!props.active || !props.payload || props.payload.length === 0) return null
  const p = props.payload[0]?.payload
  if (!p) return null
  return (
    <div className="rounded border border-slate-300 bg-white px-3 py-2 text-xs shadow">
      <div className="font-mono text-[10px] text-slate-500">{p.id}</div>
      <div className="font-medium text-slate-900">{p.name}</div>
      <div className="mt-1 text-slate-700">
        depth = {p.depth} · difficulty = {p.difficulty} · {p.type}
      </div>
      <div className="mt-0.5 text-slate-500">
        {p.category === 'deep_light'
          ? 'deep-light (deep dependency, low load)'
          : p.category === 'shallow_heavy'
            ? 'shallow-heavy (shallow dependency, high load)'
            : 'on / near diagonal'}
      </div>
    </div>
  )
}

function pointFromScatterClick(arg: unknown): Point | null {
  if (arg && typeof arg === 'object' && 'payload' in arg) {
    const p = (arg as { payload?: Point }).payload
    if (p && typeof p === 'object' && 'id' in p) return p
  }
  return null
}

export function PanelC() {
  const graph = useGraphStore((s) => s.graph)
  const metrics = useGraphStore((s) => s.metrics)
  const selectNode = useGraphStore((s) => s.selectNode)

  const { points, maxDepth } = useMemo(() => {
    const pts: Point[] = []
    for (const [id, node] of Object.entries(graph.nodes)) {
      const depth = metrics.depths[id] ?? 0
      const difficulty = node.difficulty_instance
      pts.push({
        id,
        name: node.name,
        type: node.type,
        depth,
        difficulty,
        px: depth + deterministicJitter(id + '_x'),
        py: difficulty + deterministicJitter(id + '_y'),
        category: classify(depth, difficulty),
      })
    }
    return { points: pts, maxDepth: metrics.maxDepth }
  }, [graph.nodes, metrics.depths, metrics.maxDepth])

  if (points.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-50 text-slate-400">
        Load a hypergraph to see the divergence plot.
      </div>
    )
  }

  const buckets = {
    neutral: points.filter((p) => p.category === 'neutral'),
    deep_light: points.filter((p) => p.category === 'deep_light'),
    shallow_heavy: points.filter((p) => p.category === 'shallow_heavy'),
  }

  // Diagonal "expected" line: difficulty rises with depth. Just to visualise the diagonal.
  const xDomain = [-0.4, Math.max(maxDepth + 0.4, 4.4)]
  const yDomain = [0.6, 5.4]

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">
          Divergence: dependency depth × difficulty
        </h3>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <Legend dotClass="bg-slate-400" label="on / near diagonal" />
          <Legend dotClass="bg-sky-500" label="deep-light (depth ≥ 3, diff ≤ 2)" />
          <Legend dotClass="bg-rose-500" label="shallow-heavy (depth ≤ 2, diff ≥ 4)" />
        </div>
      </div>
      <div className="min-h-0 flex-1 rounded-md border border-slate-200 bg-white">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 20, right: 30, bottom: 40, left: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              type="number"
              dataKey="px"
              domain={xDomain}
              ticks={Array.from({ length: Math.max(maxDepth + 1, 5) }, (_, i) => i)}
              label={{
                value: 'dependency depth (computed)',
                position: 'insideBottom',
                offset: -20,
                style: { fill: '#475569', fontSize: 12 },
              }}
              tick={{ fill: '#475569', fontSize: 12 }}
              allowDecimals={false}
              tickFormatter={(v: number) => String(Math.round(v))}
            />
            <YAxis
              type="number"
              dataKey="py"
              domain={yDomain}
              ticks={[1, 2, 3, 4, 5]}
              label={{
                value: 'difficulty_instance',
                angle: -90,
                position: 'insideLeft',
                offset: 10,
                style: { fill: '#475569', fontSize: 12 },
              }}
              tick={{ fill: '#475569', fontSize: 12 }}
              tickFormatter={(v: number) => String(Math.round(v))}
            />
            <Tooltip content={renderTooltip} cursor={{ strokeDasharray: '3 3' }} />
            <Scatter
              name="neutral"
              data={buckets.neutral}
              fill="#94a3b8"
              shape="circle"
              onClick={(p) => {
                const pt = pointFromScatterClick(p)
                if (pt) selectNode(pt.id)
              }}
            />
            <Scatter
              name="deep-light"
              data={buckets.deep_light}
              fill="#0ea5e9"
              shape="circle"
              onClick={(p) => {
                const pt = pointFromScatterClick(p)
                if (pt) selectNode(pt.id)
              }}
            />
            <Scatter
              name="shallow-heavy"
              data={buckets.shallow_heavy}
              fill="#f43f5e"
              shape="circle"
              onClick={(p) => {
                const pt = pointFromScatterClick(p)
                if (pt) selectNode(pt.id)
              }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Points are jittered by a deterministic per-id offset to reveal overlapping skills; exact values
        appear in the tooltip. Click a point to select its node in the sidebar.
      </p>
    </div>
  )
}

function Legend({ dotClass, label }: { dotClass: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass}`} />
      <span>{label}</span>
    </span>
  )
}
