import { useRef, useState } from 'react'
import { useGraphStore } from '../store/graphStore'
import { loadHypergraph, loadProbeFile } from '../core/parse'
import {
  downloadJSON,
  preflightExport,
  safeFilename,
  serializeGraph,
} from '../core/serialize'
import { showFlash } from './flash'
import { AboutDialog } from './AboutDialog'

function FileButton({
  label,
  onFile,
}: {
  label: string
  onFile: (text: string, filename: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          const text = await f.text()
          onFile(text, f.name)
          e.target.value = ''
        }}
      />
    </>
  )
}

export function TopBar() {
  const setGraph = useGraphStore((s) => s.setGraph)
  const setProbes = useGraphStore((s) => s.setProbes)
  const setLoadErrors = useGraphStore((s) => s.setLoadErrors)
  const setFlash = useGraphStore((s) => s.setFlash)
  const graph = useGraphStore((s) => s.graph)
  const metrics = useGraphStore((s) => s.metrics)
  const undo = useGraphStore((s) => s.undo)
  const redo = useGraphStore((s) => s.redo)
  const pastLen = useGraphStore((s) => s.history.past.length)
  const futureLen = useGraphStore((s) => s.history.future.length)
  const [aboutOpen, setAboutOpen] = useState(false)

  const doExport = () => {
    const pre = preflightExport(graph)
    if (!pre.ok) {
      showFlash(
        setFlash,
        `Cannot export — fix these integrity errors first:\n${pre.errors.join('\n')}`,
        'error',
        10_000,
      )
      return
    }
    if (Object.keys(graph.nodes).length === 0) {
      showFlash(setFlash, 'Nothing to export — load or build a graph first.', 'error')
      return
    }
    const json = JSON.stringify(serializeGraph(graph, metrics), null, 2)
    downloadJSON(json, safeFilename(graph.domain || 'hypergraph', graph.version))
    showFlash(setFlash, 'Exported.', 'info', 3000)
  }

  const handleGraph = (text: string, filename: string) => {
    try {
      const raw = JSON.parse(text)
      const { data, errors } = loadHypergraph(raw)
      setGraph(data)
      setLoadErrors(
        'graph',
        errors.map((e) => `${e.path}: ${e.message}`),
      )
      if (errors.length > 0) {
        console.warn(`Loaded ${filename} with ${errors.length} validation warnings`, errors)
      }
    } catch (err) {
      setLoadErrors('graph', [
        `JSON parse failed: ${err instanceof Error ? err.message : String(err)}`,
      ])
    }
  }

  const handleProbes = (text: string, filename: string) => {
    try {
      const raw = JSON.parse(text)
      const { data, errors } = loadProbeFile(raw)
      setProbes(data)
      setLoadErrors(
        'probes',
        errors.map((e) => `${e.path}: ${e.message}`),
      )
      if (errors.length > 0) {
        console.warn(`Loaded ${filename} with ${errors.length} validation warnings`, errors)
      }
    } catch (err) {
      setLoadErrors('probes', [
        `JSON parse failed: ${err instanceof Error ? err.message : String(err)}`,
      ])
    }
  }

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-2">
      <div className="font-semibold tracking-tight text-slate-900">L2T Hypergraph IDE</div>
      <div className="mx-3 h-5 w-px bg-slate-200" />
      <FileButton label="Load graph" onFile={handleGraph} />
      <FileButton label="Load probes" onFile={handleProbes} />
      <button
        type="button"
        onClick={doExport}
        disabled={Object.keys(graph.nodes).length === 0}
        className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
          Object.keys(graph.nodes).length === 0
            ? 'cursor-not-allowed border-slate-300 bg-white text-slate-400'
            : 'border-violet-600 bg-violet-600 text-white hover:bg-violet-700'
        }`}
      >
        Export
      </button>
      <button
        type="button"
        onClick={undo}
        disabled={pastLen === 0}
        className={`rounded-md border px-2 py-1.5 text-sm font-medium ${
          pastLen === 0
            ? 'cursor-not-allowed border-slate-300 bg-white text-slate-400'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
        title={`Undo (Ctrl/⌘+Z) — ${pastLen} step(s) available`}
      >
        ↶
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={futureLen === 0}
        className={`rounded-md border px-2 py-1.5 text-sm font-medium ${
          futureLen === 0
            ? 'cursor-not-allowed border-slate-300 bg-white text-slate-400'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
        title={`Redo (Ctrl/⌘+Shift+Z) — ${futureLen} step(s) available`}
      >
        ↷
      </button>
      <div className="ml-auto flex items-center gap-2 text-sm text-slate-600">
        {graph.domain ? (
          <>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
              {graph.version}
            </span>
            <span className="max-w-md truncate" title={graph.domain}>
              {graph.domain}
            </span>
          </>
        ) : (
          <span className="text-slate-400">No graph loaded</span>
        )}
        <button
          type="button"
          onClick={() => setAboutOpen(true)}
          className="ml-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          title="About this tool"
        >
          About
        </button>
      </div>
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </header>
  )
}
