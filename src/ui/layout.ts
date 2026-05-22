/**
 * Auto-layout: place nodes in horizontal bands by topological level.
 * L0 at top, deeper levels below; each level is centred horizontally
 * within the widest level's footprint.
 */
export interface XY {
  x: number
  y: number
}

export interface LayoutOpts {
  yStep: number
  xStep: number
  topPad: number
  leftPad: number
}

const DEFAULT_OPTS: LayoutOpts = {
  yStep: 150,
  xStep: 250,
  topPad: 40,
  leftPad: 40,
}

export function computeAutoLayout(
  levels: Record<number, string[]>,
  optsIn: Partial<LayoutOpts> = {},
): Record<string, XY> {
  const opts: LayoutOpts = { ...DEFAULT_OPTS, ...optsIn }
  const out: Record<string, XY> = {}
  const widths = Object.values(levels).map((ids) => ids.length)
  const maxWidth = widths.length > 0 ? Math.max(...widths) : 0
  const totalWidth = Math.max(0, (maxWidth - 1) * opts.xStep)
  for (const [d, ids] of Object.entries(levels)) {
    const y = opts.topPad + Number(d) * opts.yStep
    const w = Math.max(0, (ids.length - 1) * opts.xStep)
    const startX = opts.leftPad + (totalWidth - w) / 2
    ids.forEach((id, i) => {
      out[id] = { x: startX + i * opts.xStep, y }
    })
  }
  return out
}
