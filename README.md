# L2T Hypergraph IDE

A browser-only editor for the **typed prerequisite-plus-task-family hypergraphs**
used in the L2T (Learn-to-Think) Pilot 1 experiment. Load a graph JSON, inspect
the DAG and its set-membership bipartite layer side by side, edit by direct
manipulation, validate against the acceptance checklist live, and export the
result.

> 🌐 **Live**: <https://hypergraph.learntothink.app>
> *(works in any modern desktop browser — no backend, nothing is uploaded)*

---

## Heads-up — this is an experimental tool

We built this in-house to support a specific research workflow. **We are not
full-time frontend engineers**, and the codebase reflects that: small, focused,
honest about its bounds.

If you spot something weird, want a nicer interaction, or have ideas for the
visualisation — **please open an issue or send a PR**. We will be very grateful.
Especially welcome:

- UX polish for non-technical users (our methodology expert is the primary user)
- Better keyboard shortcuts and accessibility
- A tasteful dark theme
- PNG / SVG export per panel (currently nice-to-have, not implemented)
- Bug reports from real graphs

The graph data model and metric definitions, on the other hand, are spec-bound —
they back a published research workflow, so behaviour changes there need a
methodology discussion first.

---

## What it does

Three panels, one shared graph state, live metrics on every edit:

| Panel | Shows | Editable? |
|---|---|---|
| **Dependencies** | Prerequisite DAG, laid out by topological depth (L0 at top) | ✓ nodes, ✓ edges (with cycle prevention) |
| **Hyperedges** | Set-membership bipartite map (nodes ↔ task families) | ✓ create / rename / delete family, ✓ toggle members |
| **Divergence** | Scatter of dependency depth × difficulty, with deep-light / shallow-heavy nodes colour-coded | read-only |

The right sidebar always shows live metrics (Spearman ρ, order inversions,
divergent counts, max depth, acyclic, hyperedge coverage) and a go/no-go
acceptance checklist that switches between **dependency-rich** and **flat
control** thresholds.

Integrity guarantees enforced by the UI:

- Edges that would create a cycle are rejected with the offending path shown.
- Deleting a node cascades through prerequisites and hyperedges — no dangling refs.
- `difficulty_instance` is constrained to integers 1–5, node ids must be unique,
  no self-loops, no duplicate hyperedge members.
- Exports run a final integrity check before downloading.

Undo / redo with `Ctrl/⌘+Z` and `Ctrl/⌘+Shift+Z`.

---

## Quick start

```bash
git clone https://github.com/learntothink-app/l2t-hypergraph-ide.git
cd l2t-hypergraph-ide
npm install
npm run dev          # http://localhost:5173/
```

Then click **Load graph** and pick one of the sample fixtures from
`src/fixtures/` (`probability.json` or `control.json`). Optionally **Load probes**
and pick `probe_instances.json` to see worked-example problems per skill in the
sidebar.

Other scripts:

```bash
npm run build        # production build to dist/
npm test             # vitest run (metrics, integrity, store, roundtrip)
npm run test:watch
```

---

## Stack

- **React 19** + **TypeScript** + **Vite**
- **@xyflow/react** for the DAG canvas (drag, edge creation by handles, zoom/pan)
- **Recharts** for the divergence scatter
- **Tailwind CSS v4** for styling
- **Zustand** for the graph store
- **react-resizable-panels** for the splitters
- **Vitest** for tests

---

## Project layout

```
src/
├── core/            # pure functions, no React
│   ├── types.ts
│   ├── parse.ts        # JSON load + schema validation
│   ├── metrics.ts      # depth, Spearman, inversions, divergent, acyclic
│   ├── integrity.ts    # cycle precheck, cascade delete, export-time validation
│   ├── serialize.ts    # export to the same JSON shape, preserves passthrough
│   └── __tests__/
├── store/
│   └── graphStore.ts   # Zustand: graph + selection + history (undo/redo)
├── ui/
│   ├── App.tsx
│   ├── TopBar.tsx
│   ├── Sidebar.tsx
│   ├── PanelA.tsx      # Dependencies (DAG)
│   ├── PanelB.tsx      # Hyperedges (bipartite)
│   ├── PanelC.tsx      # Divergence (scatter)
│   ├── AboutDialog.tsx
│   ├── flash.ts
│   └── layout.ts
└── fixtures/        # sample JSON graphs + probe instances
```

---

## Data model

The JSON we load and save is exactly the shape used in the L2T research
workflow. Any extra top-level fields (e.g. `acceptance_checklist`,
`changes_from_v1`, `feedback_applied`) are preserved as-is on export.

```json
{
  "domain": "string",
  "version": "string",
  "nodes": {
    "node_id": {
      "type": "concept" | "skill",
      "name": "string",
      "difficulty_instance": 1,
      "difficulty_rationale": "string (optional)",
      "dependency_depth": 0
    }
  },
  "prerequisites": { "child_id": ["parent_id_1", "parent_id_2"] },
  "task_family_hyperedges": { "TF01 family name": ["node_id_1", "node_id_2"] },
  "metrics": { }
}
```

`dependency_depth` and `metrics` in the input are informational — the app
**always recomputes them** for display and on export.

---

## Methodology references

We did not invent the way hypergraphs are drawn — we follow the established
hypergraph literature:

- **[HyperNetX](https://github.com/pnnl/HyperNetX)** (PNNL) — reference data
  model and the bipartite set-membership rendering used in the *Hyperedges*
  panel. Hyperedges are sets of nodes; drawing them as a separate bipartite
  layer (instead of as tangled pairwise arrows) is the standard, readable
  convention.
- **[Hypergraphx (HGX)](https://github.com/HGX-Team/hypergraphx)** — reference
  for hypergraph metrics and layout ideas.

We do **not** depend on or port code from these libraries — the app is
browser-only React/TypeScript. They are cited only as the source of standard
conventions.

The prerequisite layer is an ordinary DAG and uses standard graph algorithms
(longest-path topological levelling for the layout, DFS cycle detection for
the integrity check).

---

## Contributing

Issues and pull requests welcome. Some easy starting points:

- Try the live build with your own hypergraph JSON and report what feels off.
- Implement a panel for PNG / SVG export (Panel A, B, C each into the
  paper-ready format).
- Improve keyboard navigation in the bipartite panel.
- Translate the UI strings to other languages (currently English-only).

Before opening a PR:

```bash
npm test       # all 38 tests should pass
npm run build  # typescript must be clean
```

If your change touches metrics, **add a test** against the sample fixtures —
the known good values are ρ ≈ 0.412, max depth = 4, 3 deep-light, 3
shallow-heavy for `probability.json`.

---

## License

MIT — see [LICENSE](LICENSE).
