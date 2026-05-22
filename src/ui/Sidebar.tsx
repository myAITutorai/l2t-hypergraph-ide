import { useMemo, useState } from 'react'
import { useGraphStore } from '../store/graphStore'
import { evaluateAcceptance } from '../core/metrics'
import { showFlash } from './flash'
import type { NodeType } from '../core/types'

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1.5">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="font-mono text-sm text-slate-900">{value}</span>
    </div>
  )
}

function Checkmark({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="text-emerald-600">✓</span>
  ) : (
    <span className="text-rose-600">✗</span>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-[11px] tracking-wide text-slate-500 uppercase">
        {label}
      </span>
      {children}
    </label>
  )
}

const INPUT_CLASS =
  'w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-200'

function SelectedNodeEditor() {
  const graph = useGraphStore((s) => s.graph)
  const metrics = useGraphStore((s) => s.metrics)
  const selectedId = useGraphStore((s) => s.selectedId)
  const updateNode = useGraphStore((s) => s.updateNode)
  const deleteNode = useGraphStore((s) => s.deleteNode)
  const setFlash = useGraphStore((s) => s.setFlash)
  const probesBySkill = useGraphStore((s) => s.probesBySkill)

  if (!selectedId || !graph.nodes[selectedId]) {
    return <p className="text-xs text-slate-400">Click a node on the canvas to inspect or edit it.</p>
  }

  const node = graph.nodes[selectedId]
  const depth = metrics.depths[selectedId] ?? 0

  const onUpdate = (patch: Parameters<typeof updateNode>[1]) => {
    const err = updateNode(selectedId, patch)
    if (err) showFlash(setFlash, err, 'error')
  }

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-slate-500">id</div>
          <div className="truncate font-mono text-slate-900" title={selectedId}>
            {selectedId}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                `Delete node "${selectedId}"? It will be removed from all prerequisites and hyperedges.`,
              )
            ) {
              deleteNode(selectedId)
              showFlash(setFlash, `Deleted node "${selectedId}".`, 'info')
            }
          }}
          className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          Delete
        </button>
      </div>

      <Field label="name">
        <input
          className={INPUT_CLASS}
          value={node.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
        />
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <Field label="type">
          <select
            className={INPUT_CLASS}
            value={node.type}
            onChange={(e) => onUpdate({ type: e.target.value as NodeType })}
          >
            <option value="concept">concept</option>
            <option value="skill">skill</option>
          </select>
        </Field>
        <Field label={`difficulty (${node.difficulty_instance})`}>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={1}
              max={5}
              step={1}
              value={node.difficulty_instance}
              onChange={(e) => onUpdate({ difficulty_instance: Number(e.target.value) })}
              className="flex-1"
            />
            <span className="w-6 text-right font-mono">{node.difficulty_instance}</span>
          </div>
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3 text-[11px]">
        <div>
          <span className="text-slate-500">depth</span>{' '}
          <span className="font-mono text-slate-900">{depth}</span>
        </div>
        <div>
          <span className="text-slate-500">in hyperedges</span>{' '}
          <span className="font-mono text-slate-900">
            {Object.values(graph.task_family_hyperedges).filter((m) => m.includes(selectedId)).length}
          </span>
        </div>
      </div>

      <Field label="rationale">
        <textarea
          rows={3}
          className={INPUT_CLASS}
          value={node.difficulty_rationale ?? ''}
          onChange={(e) => onUpdate({ difficulty_rationale: e.target.value })}
        />
      </Field>

      {probesBySkill[selectedId]?.length ? (
        <div className="border-t border-slate-100 pt-2">
          <div className="mb-1 text-slate-500">probe instances</div>
          <ul className="space-y-2">
            {probesBySkill[selectedId].map((p) => (
              <li key={p.probe_id} className="rounded bg-slate-50 p-2">
                <div className="font-mono text-[10px] text-slate-500">
                  {p.probe_id} {p.variant ? `(variant ${p.variant})` : ''}
                </div>
                <div className="text-slate-800">{p.problem}</div>
                <div className="mt-1 text-slate-600">
                  <span className="font-semibold">answer:</span> {p.answer}
                </div>
                {p.solution_brief && (
                  <div className="mt-1 text-slate-600">
                    <span className="font-semibold">solution:</span> {p.solution_brief}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function AddNodeForm() {
  const addNode = useGraphStore((s) => s.addNode)
  const validateNewNodeId = useGraphStore((s) => s.validateNewNodeId)
  const validateDifficulty = useGraphStore((s) => s.validateDifficulty)
  const setFlash = useGraphStore((s) => s.setFlash)
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<NodeType>('skill')
  const [difficulty, setDifficulty] = useState(2)
  const [rationale, setRationale] = useState('')

  const idErr = id ? validateNewNodeId(id) : null
  const diffErr = validateDifficulty(difficulty)
  const canSubmit = !!id && !!name && !idErr && !diffErr

  const submit = () => {
    if (!canSubmit) return
    const err = addNode(id, {
      type,
      name,
      difficulty_instance: difficulty,
      difficulty_rationale: rationale || undefined,
    })
    if (err) {
      showFlash(setFlash, err, 'error')
      return
    }
    setId('')
    setName('')
    setRationale('')
  }

  return (
    <div className="space-y-2 text-xs">
      <Field label="id (immutable)">
        <input
          className={INPUT_CLASS}
          placeholder="my_new_skill"
          value={id}
          onChange={(e) => setId(e.target.value.trim())}
        />
        {idErr && <div className="mt-0.5 text-[11px] text-rose-600">{idErr}</div>}
      </Field>
      <Field label="name">
        <input
          className={INPUT_CLASS}
          placeholder="Human-readable name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="type">
          <select
            className={INPUT_CLASS}
            value={type}
            onChange={(e) => setType(e.target.value as NodeType)}
          >
            <option value="concept">concept</option>
            <option value="skill">skill</option>
          </select>
        </Field>
        <Field label={`difficulty (${difficulty})`}>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={difficulty}
            onChange={(e) => setDifficulty(Number(e.target.value))}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="rationale (optional)">
        <textarea
          rows={2}
          className={INPUT_CLASS}
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
        />
      </Field>
      <button
        type="button"
        disabled={!canSubmit}
        onClick={submit}
        className={`w-full rounded-md px-3 py-1.5 text-sm font-medium ${
          canSubmit
            ? 'bg-violet-600 text-white hover:bg-violet-700'
            : 'cursor-not-allowed bg-slate-200 text-slate-400'
        }`}
      >
        Add node
      </button>
    </div>
  )
}

export function Sidebar() {
  const metrics = useGraphStore((s) => s.metrics)
  const mode = useGraphStore((s) => s.mode)
  const setMode = useGraphStore((s) => s.setMode)
  const loadErrors = useGraphStore((s) => s.loadErrors)

  const checks = useMemo(() => evaluateAcceptance(metrics, mode), [metrics, mode])

  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto bg-white text-sm">
      {(loadErrors.graph.length > 0 || loadErrors.probes.length > 0) && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-900">
          <div className="font-semibold">Load warnings</div>
          <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-4">
            {[...loadErrors.graph, ...loadErrors.probes].slice(0, 20).map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="px-4 py-3">
        <header className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Metrics
          </h2>
          <div className="flex overflow-hidden rounded-md border border-slate-200 text-xs">
            <button
              type="button"
              className={`px-2 py-0.5 ${mode === 'dependency' ? 'bg-violet-100 text-violet-900' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
              onClick={() => setMode('dependency')}
            >
              dependency
            </button>
            <button
              type="button"
              className={`px-2 py-0.5 ${mode === 'control' ? 'bg-violet-100 text-violet-900' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
              onClick={() => setMode('control')}
            >
              control
            </button>
          </div>
        </header>
        <div className="mt-2">
          <Stat label="Spearman ρ" value={metrics.spearman.toFixed(3)} />
          <Stat
            label="Order inversions"
            value={`${metrics.inversions.pct.toFixed(1)}% (${metrics.inversions.discordantPairs}/${metrics.inversions.comparableUntiedPairs})`}
          />
          <Stat label="Max depth" value={metrics.maxDepth} />
          <Stat label="Nodes" value={metrics.nodeCount} />
          <Stat label="Hyperedges" value={metrics.hyperedgeCount} />
          <Stat label="Acyclic" value={<Checkmark ok={metrics.acyclic} />} />
          <Stat label="Deep-light" value={metrics.divergent.deepLight.length} />
          <Stat label="Shallow-heavy" value={metrics.divergent.shallowHeavy.length} />
        </div>
        {metrics.divergent.deepLight.length > 0 && (
          <div className="mt-2 text-xs">
            <div className="text-slate-500">deep-light:</div>
            <div className="font-mono text-slate-800">
              {metrics.divergent.deepLight.join(', ')}
            </div>
          </div>
        )}
        {metrics.divergent.shallowHeavy.length > 0 && (
          <div className="mt-2 text-xs">
            <div className="text-slate-500">shallow-heavy:</div>
            <div className="font-mono text-slate-800">
              {metrics.divergent.shallowHeavy.join(', ')}
            </div>
          </div>
        )}
        {metrics.uncovered.length > 0 && (
          <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
            Uncovered by hyperedges: {metrics.uncovered.join(', ')}
          </div>
        )}
      </section>

      <section className="border-t border-slate-100 px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Acceptance ({mode})
        </h2>
        <ul className="space-y-1.5">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-2 text-xs">
              <Checkmark ok={c.passed} />
              <div>
                <div className="text-slate-800">{c.label}</div>
                <div className="text-slate-500">{c.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-slate-100 px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Selected node
        </h2>
        <SelectedNodeEditor />
      </section>

      <section className="border-t border-slate-100 px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Add node
        </h2>
        <AddNodeForm />
      </section>
    </aside>
  )
}
