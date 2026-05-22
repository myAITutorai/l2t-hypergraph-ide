import { useCallback, useEffect, useMemo } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Handle,
  Position,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useGraphStore } from '../store/graphStore'
import { showFlash } from './flash'
import type { NodeType } from '../core/types'

interface HyperNodeData extends Record<string, unknown> {
  label: string
  type: NodeType
  difficulty: number
  depth: number
  colorBy: 'type' | 'difficulty'
}

const DIFF_COLORS: Record<number, string> = {
  1: '#dcfce7', // green-100
  2: '#ecfccb', // lime-100
  3: '#fef9c3', // yellow-100
  4: '#ffedd5', // orange-100
  5: '#fee2e2', // red-100
}

function HyperNode({ id, data, selected }: NodeProps<Node<HyperNodeData>>) {
  const bg =
    data.colorBy === 'difficulty'
      ? DIFF_COLORS[data.difficulty] ?? '#f1f5f9'
      : data.type === 'concept'
        ? '#bae6fd' // sky-200
        : '#ddd6fe' // violet-200

  return (
    <div
      className={`rounded-md border px-3 py-2 text-xs shadow-sm transition ${
        selected ? 'border-violet-600 ring-2 ring-violet-400' : 'border-slate-400'
      }`}
      style={{ background: bg, minWidth: 180, maxWidth: 220 }}
    >
      <Handle type="target" position={Position.Top} style={{ background: '#64748b' }} />
      <div className="font-mono text-[10px] text-slate-600">{id}</div>
      <div className="leading-tight font-medium text-slate-900">{data.label}</div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-700">
        <span className="rounded bg-white/70 px-1 py-0.5">L{data.depth}</span>
        <span className="rounded bg-white/70 px-1 py-0.5">diff {data.difficulty}</span>
        <span className="rounded bg-white/70 px-1 py-0.5">{data.type}</span>
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: '#64748b' }} />
    </div>
  )
}

const nodeTypes = { hyper: HyperNode }

export function PanelA() {
  const graph = useGraphStore((s) => s.graph)
  const metrics = useGraphStore((s) => s.metrics)
  const colorBy = useGraphStore((s) => s.colorBy)
  const selectedId = useGraphStore((s) => s.selectedId)
  const layoutVersion = useGraphStore((s) => s.layoutVersion)
  const selectNode = useGraphStore((s) => s.selectNode)
  const setNodePosition = useGraphStore((s) => s.setNodePosition)
  const resetLayout = useGraphStore((s) => s.resetLayout)
  const setColorBy = useGraphStore((s) => s.setColorBy)
  const addEdgeAction = useGraphStore((s) => s.addEdge)
  const deleteEdge = useGraphStore((s) => s.deleteEdge)
  const setFlash = useGraphStore((s) => s.setFlash)

  // Local, React-Flow-managed node state. We hand-sync `data` from the store
  // and commit positions back to the store *only* on drag stop, so the live
  // drag stays at 60fps without round-tripping through Zustand.
  const [rfNodes, setRfNodes, onNodesChangeRF] = useNodesState<Node<HyperNodeData>>([])

  // Sync data fields (and node identity set) from the store. Positions for
  // already-mounted nodes are preserved from the local rfNodes (so an in-flight
  // store update can't snap a dragged node back).
  useEffect(() => {
    setRfNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]))
      const storePositions = useGraphStore.getState().nodePositions
      return Object.entries(graph.nodes).map(([id, n]) => {
        const existing = prevById.get(id)
        return {
          id,
          type: 'hyper' as const,
          position: existing?.position ?? storePositions[id] ?? { x: 0, y: 0 },
          data: {
            label: n.name,
            type: n.type,
            difficulty: n.difficulty_instance,
            depth: metrics.depths[id] ?? 0,
            colorBy,
          },
          selected: id === selectedId,
        }
      })
    })
  }, [graph.nodes, metrics.depths, colorBy, selectedId, setRfNodes])

  // Sync positions when an *external* layout operation runs (file load,
  // Auto-layout button, undo/redo). Per-pixel drag updates do NOT bump
  // layoutVersion, so this effect leaves drags alone.
  useEffect(() => {
    const storePositions = useGraphStore.getState().nodePositions
    setRfNodes((prev) =>
      prev.map((n) => ({ ...n, position: storePositions[n.id] ?? n.position })),
    )
  }, [layoutVersion, setRfNodes])

  const handleNodesChange = useCallback(
    (changes: NodeChange<Node<HyperNodeData>>[]) => {
      onNodesChangeRF(changes)
      for (const ch of changes) {
        if (ch.type === 'position' && ch.dragging === false && ch.position) {
          setNodePosition(ch.id, ch.position)
        }
      }
    },
    [onNodesChangeRF, setNodePosition],
  )

  const edges = useMemo<Edge[]>(() => {
    const out: Edge[] = []
    for (const [child, parents] of Object.entries(graph.prerequisites)) {
      for (const p of parents) {
        out.push({
          id: `${p}→${child}`,
          source: p,
          target: child,
          markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: '#64748b' },
          style: { stroke: '#64748b', strokeWidth: 1.2 },
        })
      }
    }
    return out
  }, [graph.prerequisites])

  const empty = rfNodes.length === 0

  return (
    <div className="relative h-full w-full bg-slate-50">
      <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-md border border-slate-200 bg-white/90 px-2 py-1 text-[10px] text-slate-500 shadow-sm">
        Prerequisite DAG — laid out by topological depth (L0 at top).
      </div>
      {empty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-400">
          Load a hypergraph JSON to begin.
        </div>
      )}
      <ReactFlow
        nodes={rfNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        onNodesChange={handleNodesChange}
        onNodeClick={(_, n) => selectNode(n.id)}
        onPaneClick={() => selectNode(null)}
        proOptions={{ hideAttribution: true }}
        nodesDraggable
        nodesConnectable
        elementsSelectable
        deleteKeyCode={['Delete', 'Backspace']}
        connectionRadius={32}
        isValidConnection={(c) => !!c.source && !!c.target && c.source !== c.target}
        onConnect={(conn: Connection) => {
          if (!conn.source || !conn.target) return
          const err = addEdgeAction(conn.source, conn.target)
          if (err) showFlash(setFlash, err, 'error')
        }}
        onEdgesDelete={(eds) => {
          for (const e of eds) deleteEdge(e.source, e.target)
        }}
      >
        <Background gap={20} size={1} color="#e2e8f0" />
        <MiniMap pannable zoomable className="!bg-white" />
        <Controls />
      </ReactFlow>
      <div className="absolute top-3 left-3 z-10 flex gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs shadow-sm">
        <button
          type="button"
          onClick={resetLayout}
          className="rounded px-2 py-1 hover:bg-slate-100"
        >
          Auto-layout
        </button>
        <div className="my-0.5 h-4 w-px bg-slate-200" />
        <div className="flex items-center gap-1 text-slate-600">
          <span>Color:</span>
          <button
            type="button"
            className={`rounded px-2 py-0.5 ${colorBy === 'type' ? 'bg-violet-100 text-violet-900' : 'hover:bg-slate-100'}`}
            onClick={() => setColorBy('type')}
          >
            type
          </button>
          <button
            type="button"
            className={`rounded px-2 py-0.5 ${colorBy === 'difficulty' ? 'bg-violet-100 text-violet-900' : 'hover:bg-slate-100'}`}
            onClick={() => setColorBy('difficulty')}
          >
            difficulty
          </button>
        </div>
      </div>
      <FlashOverlay />
    </div>
  )
}

function FlashOverlay() {
  const flash = useGraphStore((s) => s.flash)
  const setFlash = useGraphStore((s) => s.setFlash)

  useEffect(() => {
    if (!flash) return
    const ms = Math.max(0, flash.expiresAt - Date.now())
    const t = window.setTimeout(() => {
      const cur = useGraphStore.getState().flash
      if (cur && cur.expiresAt === flash.expiresAt) setFlash(null)
    }, ms)
    return () => window.clearTimeout(t)
  }, [flash, setFlash])

  if (!flash) return null
  return (
    <div
      className={`absolute right-4 bottom-4 z-20 max-w-md rounded-md border px-3 py-2 text-sm shadow-md ${
        flash.kind === 'error'
          ? 'border-rose-300 bg-rose-50 text-rose-900'
          : 'border-sky-300 bg-sky-50 text-sky-900'
      }`}
      role="alert"
    >
      <div className="flex items-start gap-2">
        <span className="font-semibold">
          {flash.kind === 'error' ? 'Rejected' : 'Info'}:
        </span>
        <span className="flex-1">{flash.message}</span>
        <button
          type="button"
          className="-mr-1 -mt-0.5 px-1 leading-none text-slate-400 hover:text-slate-700"
          onClick={() => setFlash(null)}
        >
          ×
        </button>
      </div>
    </div>
  )
}
