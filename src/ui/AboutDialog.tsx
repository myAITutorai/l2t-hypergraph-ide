import { useEffect } from 'react'

export function AboutDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 text-sm shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id="about-title" className="text-lg font-semibold text-slate-900">
            About this tool
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mt-1 text-2xl leading-none text-slate-400 hover:text-slate-700"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <p className="mb-3 text-slate-700">
          <span className="font-semibold">L2T Hypergraph IDE.</span> A browser-only tool for
          inspecting and editing the typed prerequisite-plus-task-family hypergraphs used in
          the L2T Pilot 1 experiment. No backend, no LLM call, no autosave — load JSON,
          edit, export.
        </p>

        <h3 className="mt-4 mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Two layers, two panels
        </h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>
            <span className="font-semibold">Prerequisite DAG</span> (Panel A): ordinary
            directed acyclic graph, laid out by topological depth. Standard graph algorithms
            apply — topological leveling for the layout, DFS cycle detection for the
            integrity check.
          </li>
          <li>
            <span className="font-semibold">Task-family hyperedges</span> (Panel B): a set
            system. Each task family is a set of nodes. Drawn as a <em>bipartite</em>
            graph (nodes ↔ families) — the standard, non-tangled way to visualize
            set-membership.
          </li>
        </ul>

        <h3 className="mt-4 mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Integrity guarantees
        </h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Edges that would introduce a cycle are rejected with the offending path shown.</li>
          <li>Deleting a node cascades through prerequisites and hyperedges — no dangling refs.</li>
          <li>Difficulty is constrained to integers 1–5; ids must be unique; no self-loops.</li>
          <li>Exports run a final integrity check before downloading.</li>
        </ul>

        <h3 className="mt-4 mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Methodology references
        </h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>
            <a
              className="text-violet-700 hover:underline"
              href="https://github.com/pnnl/HyperNetX"
              target="_blank"
              rel="noreferrer"
            >
              HyperNetX
            </a>{' '}
            (PNNL) — reference data model for hypergraphs and the bipartite
            set-membership rendering used in Panel B.
          </li>
          <li>
            <a
              className="text-violet-700 hover:underline"
              href="https://github.com/HGX-Team/hypergraphx"
              target="_blank"
              rel="noreferrer"
            >
              Hypergraphx (HGX)
            </a>{' '}
            — reference for hypergraph metrics and layout ideas.
          </li>
        </ul>
        <p className="mt-2 text-[11px] text-slate-500">
          We do not depend on or port from these libraries — the app is browser-only
          React/TypeScript. They are cited only as the source of standard conventions.
        </p>

        <h3 className="mt-4 mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Stack
        </h3>
        <p className="text-slate-700">
          React 19 · TypeScript · @xyflow/react for the DAG · Recharts for the divergence
          scatter · Tailwind CSS · Zustand for state.
        </p>
      </div>
    </div>
  )
}
