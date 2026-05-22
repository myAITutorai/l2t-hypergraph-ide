import { useMemo, useState } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { useGraphStore } from '../store/graphStore'
import { showFlash } from './flash'

const ROW_H = 30
const COL_GAP = 220
const NODE_COL_W = 280
const TF_COL_W = 320
const TOP_PAD = 16

export function PanelB() {
  const graph = useGraphStore((s) => s.graph)
  const metrics = useGraphStore((s) => s.metrics)
  const selectedId = useGraphStore((s) => s.selectedId)
  const selectedFamily = useGraphStore((s) => s.selectedFamily)
  const selectNode = useGraphStore((s) => s.selectNode)
  const selectFamily = useGraphStore((s) => s.selectFamily)

  const nodes = useMemo(() => {
    return Object.entries(graph.nodes)
      .map(([id, n]) => ({ id, name: n.name, type: n.type, depth: metrics.depths[id] ?? 0 }))
      .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id))
  }, [graph.nodes, metrics.depths])

  const families = useMemo(() => {
    return Object.entries(graph.task_family_hyperedges)
      .map(([name, members]) => ({ name, members }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [graph.task_family_hyperedges])

  const nodeY = useMemo(() => {
    const out: Record<string, number> = {}
    nodes.forEach((n, i) => {
      out[n.id] = TOP_PAD + i * ROW_H + ROW_H / 2
    })
    return out
  }, [nodes])

  const familyY = useMemo(() => {
    const out: Record<string, number> = {}
    families.forEach((f, i) => {
      out[f.name] = TOP_PAD + i * ROW_H + ROW_H / 2
    })
    return out
  }, [families])

  const totalHeight = Math.max(nodes.length, families.length) * ROW_H + TOP_PAD * 2

  type Line = { nodeId: string; family: string }
  const lines = useMemo<Line[]>(() => {
    const out: Line[] = []
    for (const f of families) {
      for (const m of f.members) {
        if (m in nodeY) out.push({ nodeId: m, family: f.name })
      }
    }
    return out
  }, [families, nodeY])

  const isLineHighlit = (l: Line) =>
    !selectedFamily && !selectedId
      ? true
      : (selectedFamily && l.family === selectedFamily) ||
        (selectedId && l.nodeId === selectedId)

  if (nodes.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-50 text-slate-400">
        Load a hypergraph to see hyperedges.
      </div>
    )
  }

  return (
    <div className="h-full w-full bg-slate-50">
      <Group orientation="horizontal" id="l2t-ide-panelb-split" className="h-full">
        <Panel defaultSize="62%" minSize="35%">
          <div className="relative flex h-full min-w-0 flex-col overflow-auto p-4">
            <div className="mb-2 max-w-2xl text-[11px] text-slate-500">
              Bipartite set-membership view: each line means "this node belongs to this task family."
              Convention follows the HyperNetX hypergraph model — hyperedges are drawn as a separate
              bipartite layer, never as tangled pairwise arrows.
            </div>
        <div
          className="relative"
          style={{ width: NODE_COL_W + COL_GAP + TF_COL_W, height: totalHeight + 24 }}
        >
          {/* Left column: nodes */}
          <div className="absolute top-0 left-0" style={{ width: NODE_COL_W }}>
            <div className="mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Nodes ({nodes.length})
            </div>
            {nodes.map((n) => {
              const highlit = !selectedFamily && !selectedId
                ? true
                : selectedFamily
                  ? graph.task_family_hyperedges[selectedFamily]?.includes(n.id)
                  : selectedId === n.id
              const isSelected = selectedId === n.id
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectNode(isSelected ? null : n.id)}
                  className={`flex w-full items-center gap-2 truncate rounded border px-2 text-left text-xs ${
                    isSelected
                      ? 'border-violet-500 bg-violet-50 text-violet-900'
                      : highlit
                        ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                  style={{ height: ROW_H - 4, marginBottom: 4 }}
                >
                  <span
                    className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                      n.type === 'concept' ? 'bg-sky-400' : 'bg-violet-400'
                    }`}
                  />
                  <span className="truncate font-mono text-[10px] text-slate-500">{n.id}</span>
                  <span className="truncate text-slate-800">{n.name}</span>
                  <span className="ml-auto text-[10px] text-slate-500">L{n.depth}</span>
                </button>
              )
            })}
          </div>

          {/* SVG layer for bipartite edges */}
          <svg
            className="pointer-events-none absolute top-0"
            style={{ left: NODE_COL_W, width: COL_GAP, height: totalHeight + 24 }}
            width={COL_GAP}
            height={totalHeight + 24}
          >
            {lines.map((l, i) => {
              const y1 = (nodeY[l.nodeId] ?? 0) + 20 // align with header
              const y2 = (familyY[l.family] ?? 0) + 20
              const mid = COL_GAP / 2
              const d = `M 0 ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${COL_GAP} ${y2}`
              const hit = isLineHighlit(l)
              const stroke = !selectedFamily && !selectedId
                ? '#94a3b8'
                : hit
                  ? '#7c3aed'
                  : '#cbd5e1'
              return (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={hit ? 1.6 : 1}
                  opacity={!selectedFamily && !selectedId ? 0.55 : hit ? 0.85 : 0.18}
                />
              )
            })}
          </svg>

          {/* Right column: task families */}
          <div
            className="absolute top-0"
            style={{ left: NODE_COL_W + COL_GAP, width: TF_COL_W }}
          >
            <div className="mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Task families ({families.length})
            </div>
            {families.map((f) => {
              const isSelected = selectedFamily === f.name
              const highlit = !selectedFamily && !selectedId
                ? true
                : selectedId
                  ? f.members.includes(selectedId)
                  : isSelected
              return (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => selectFamily(isSelected ? null : f.name)}
                  className={`flex w-full items-center gap-2 truncate rounded border px-2 text-left text-xs ${
                    isSelected
                      ? 'border-violet-500 bg-violet-50 text-violet-900'
                      : highlit
                        ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                  style={{ height: ROW_H - 4, marginBottom: 4 }}
                  title={f.name}
                >
                  <span className="truncate">{f.name}</span>
                  <span className="ml-auto text-[10px] text-slate-500">{f.members.length}</span>
                </button>
              )
            })}
          </div>
            </div>
          </div>
        </Panel>
        <Separator className="resize-handle-h" />
        <Panel defaultSize="38%" minSize="20%" maxSize="60%">
          <FamilyEditor />
        </Panel>
      </Group>
    </div>
  )
}

function FamilyEditor() {
  const graph = useGraphStore((s) => s.graph)
  const selectedFamily = useGraphStore((s) => s.selectedFamily)
  const selectFamily = useGraphStore((s) => s.selectFamily)
  const addHyperedge = useGraphStore((s) => s.addHyperedge)
  const renameHyperedge = useGraphStore((s) => s.renameHyperedge)
  const deleteHyperedge = useGraphStore((s) => s.deleteHyperedge)
  const toggleMember = useGraphStore((s) => s.toggleHyperedgeMember)
  const setFlash = useGraphStore((s) => s.setFlash)

  const [draftName, setDraftName] = useState('')
  const [filter, setFilter] = useState('')
  const [renameVal, setRenameVal] = useState('')

  const members = selectedFamily ? graph.task_family_hyperedges[selectedFamily] ?? [] : []

  const allNodes = useMemo(() => Object.entries(graph.nodes), [graph.nodes])
  const filteredNodes = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return allNodes
    return allNodes.filter(
      ([id, n]) => id.toLowerCase().includes(q) || n.name.toLowerCase().includes(q),
    )
  }, [allNodes, filter])

  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto bg-white text-sm">
      <section className="px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Create family
        </h2>
        <div className="flex gap-2">
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="TF13 short description"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            disabled={!draftName.trim()}
            onClick={() => {
              const err = addHyperedge(draftName, [])
              if (err) showFlash(setFlash, err, 'error')
              else {
                selectFamily(draftName.trim())
                setDraftName('')
              }
            }}
            className={`rounded px-3 py-1 text-xs font-medium ${
              draftName.trim()
                ? 'bg-violet-600 text-white hover:bg-violet-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-400'
            }`}
          >
            Add
          </button>
        </div>
      </section>

      <section className="border-t border-slate-100 px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Selected family
        </h2>
        {!selectedFamily ? (
          <p className="text-xs text-slate-400">Click a family on the right to edit it.</p>
        ) : (
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <input
                value={renameVal || selectedFamily}
                onChange={(e) => setRenameVal(e.target.value)}
                onBlur={() => {
                  if (renameVal && renameVal !== selectedFamily) {
                    const err = renameHyperedge(selectedFamily, renameVal)
                    if (err) {
                      showFlash(setFlash, err, 'error')
                      setRenameVal('')
                    } else {
                      setRenameVal('')
                    }
                  } else {
                    setRenameVal('')
                  }
                }}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1"
              />
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete family "${selectedFamily}"?`)) {
                    deleteHyperedge(selectedFamily)
                  }
                }}
                className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                Delete
              </button>
            </div>
            <div className="text-slate-500">{members.length} members</div>
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="filter nodes…"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1"
            />
            <ul className="max-h-[calc(100vh-360px)] overflow-y-auto rounded border border-slate-200">
              {filteredNodes.map(([id, n]) => {
                const checked = members.includes(id)
                return (
                  <li key={id} className="flex items-center gap-2 border-b border-slate-100 px-2 py-1 last:border-b-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMember(selectedFamily, id)}
                    />
                    <span
                      className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                        n.type === 'concept' ? 'bg-sky-400' : 'bg-violet-400'
                      }`}
                    />
                    <span className="truncate font-mono text-[10px] text-slate-500">{id}</span>
                    <span className="truncate">{n.name}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>
    </aside>
  )
}
