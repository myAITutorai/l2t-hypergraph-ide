import { useEffect } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { useGraphStore, type PanelKey } from '../store/graphStore'
import { TopBar } from './TopBar'
import { PanelA } from './PanelA'
import { PanelB } from './PanelB'
import { PanelC } from './PanelC'
import { Sidebar } from './Sidebar'

function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  if (t.isContentEditable) return true
  const tag = t.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

function useGlobalShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        useGraphStore.getState().undo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        useGraphStore.getState().redo()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}

const TABS: { key: PanelKey; label: string }[] = [
  { key: 'A', label: 'Dependencies' },
  { key: 'B', label: 'Hyperedges' },
  { key: 'C', label: 'Divergence' },
]

export function App() {
  const panel = useGraphStore((s) => s.panel)
  const setPanel = useGraphStore((s) => s.setPanel)
  useGlobalShortcuts()

  return (
    <div className="flex h-full w-full flex-col bg-slate-50">
      <TopBar />
      <main className="min-h-0 flex-1">
        <Group orientation="horizontal" id="l2t-ide-main-split" className="h-full">
          <Panel defaultSize="72%" minSize="40%">
            <section className="flex h-full min-w-0 flex-col">
              <nav className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-3">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`-mb-px border-b-2 px-3 py-2 text-sm transition ${
                      panel === t.key
                        ? 'border-violet-600 font-semibold text-violet-900'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                    onClick={() => setPanel(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </nav>
              <div className="min-h-0 flex-1">
                {panel === 'A' && <PanelA />}
                {panel === 'B' && <PanelB />}
                {panel === 'C' && <PanelC />}
              </div>
            </section>
          </Panel>
          <Separator className="resize-handle-h" />
          <Panel defaultSize="28%" minSize="18%" maxSize="50%">
            <Sidebar />
          </Panel>
        </Group>
      </main>
    </div>
  )
}
