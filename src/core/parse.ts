import type { Hypergraph, ProbeFile, ProbeInstance, RawNode, NodeType } from './types'

export interface ValidationError {
  path: string
  message: string
}

export interface ParseResult<T> {
  data: T
  errors: ValidationError[]
}

const TOP_LEVEL_KNOWN = new Set([
  'domain',
  'version',
  'nodes',
  'prerequisites',
  'task_family_hyperedges',
  'metrics',
])

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function loadHypergraph(raw: unknown): ParseResult<Hypergraph> {
  const errors: ValidationError[] = []

  if (!isPlainObject(raw)) {
    errors.push({ path: '', message: 'expected an object at the top level' })
    return { data: emptyGraph(), errors }
  }

  const domain = typeof raw.domain === 'string' ? raw.domain : ''
  if (!domain) errors.push({ path: 'domain', message: 'missing or not a string' })

  const version = typeof raw.version === 'string' ? raw.version : 'v1'

  const nodes: Record<string, RawNode> = {}
  if (!isPlainObject(raw.nodes)) {
    errors.push({ path: 'nodes', message: 'missing or not an object' })
  } else {
    for (const [id, val] of Object.entries(raw.nodes)) {
      if (!isPlainObject(val)) {
        errors.push({ path: `nodes.${id}`, message: 'must be an object' })
        continue
      }
      const t: NodeType =
        val.type === 'concept' || val.type === 'skill' ? val.type : 'skill'
      if (val.type !== 'concept' && val.type !== 'skill') {
        errors.push({
          path: `nodes.${id}.type`,
          message: `must be "concept" or "skill" (got ${JSON.stringify(val.type)})`,
        })
      }
      const name = typeof val.name === 'string' ? val.name : ''
      if (!name) errors.push({ path: `nodes.${id}.name`, message: 'must be a non-empty string' })

      let diff = 1
      if (
        typeof val.difficulty_instance === 'number' &&
        Number.isInteger(val.difficulty_instance) &&
        val.difficulty_instance >= 1 &&
        val.difficulty_instance <= 5
      ) {
        diff = val.difficulty_instance
      } else {
        errors.push({
          path: `nodes.${id}.difficulty_instance`,
          message: `must be integer in 1..5 (got ${JSON.stringify(val.difficulty_instance)})`,
        })
      }

      nodes[id] = {
        type: t,
        name,
        difficulty_instance: diff,
        difficulty_rationale:
          typeof val.difficulty_rationale === 'string' ? val.difficulty_rationale : undefined,
      }
    }
  }

  const prerequisites: Record<string, string[]> = {}
  if (raw.prerequisites !== undefined) {
    if (!isPlainObject(raw.prerequisites)) {
      errors.push({ path: 'prerequisites', message: 'must be an object' })
    } else {
      for (const [child, val] of Object.entries(raw.prerequisites)) {
        if (!Array.isArray(val) || !val.every((x) => typeof x === 'string')) {
          errors.push({
            path: `prerequisites.${child}`,
            message: 'must be an array of strings',
          })
          continue
        }
        if (!(child in nodes)) {
          errors.push({
            path: `prerequisites.${child}`,
            message: `child id "${child}" is not declared in nodes`,
          })
          continue
        }
        const parents: string[] = []
        for (const p of val as string[]) {
          if (p === child) {
            errors.push({
              path: `prerequisites.${child}`,
              message: `self-loop "${child}" → "${child}" is not allowed`,
            })
            continue
          }
          if (!(p in nodes)) {
            errors.push({
              path: `prerequisites.${child}`,
              message: `parent id "${p}" is not declared in nodes`,
            })
            continue
          }
          if (!parents.includes(p)) parents.push(p)
        }
        prerequisites[child] = parents
      }
    }
  }

  const task_family_hyperedges: Record<string, string[]> = {}
  if (raw.task_family_hyperedges !== undefined) {
    if (!isPlainObject(raw.task_family_hyperedges)) {
      errors.push({ path: 'task_family_hyperedges', message: 'must be an object' })
    } else {
      for (const [tf, val] of Object.entries(raw.task_family_hyperedges)) {
        if (!Array.isArray(val) || !val.every((x) => typeof x === 'string')) {
          errors.push({
            path: `task_family_hyperedges["${tf}"]`,
            message: 'must be an array of strings',
          })
          continue
        }
        const members: string[] = []
        for (const m of val as string[]) {
          if (!(m in nodes)) {
            errors.push({
              path: `task_family_hyperedges["${tf}"]`,
              message: `member id "${m}" is not declared in nodes`,
            })
            continue
          }
          if (!members.includes(m)) members.push(m)
        }
        task_family_hyperedges[tf] = members
      }
    }
  }

  const passThrough: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (!TOP_LEVEL_KNOWN.has(k)) passThrough[k] = v
  }

  return {
    data: { domain, version, nodes, prerequisites, task_family_hyperedges, passThrough },
    errors,
  }
}

export function loadProbeFile(raw: unknown): ParseResult<ProbeFile> {
  const errors: ValidationError[] = []
  if (!isPlainObject(raw)) {
    errors.push({ path: '', message: 'expected an object at the top level' })
    return { data: { probes: [], passThrough: {} }, errors }
  }
  const probesRaw = raw.probes
  if (!Array.isArray(probesRaw)) {
    errors.push({ path: 'probes', message: 'expected an array under "probes"' })
    return { data: { probes: [], passThrough: {} }, errors }
  }
  const probes: ProbeInstance[] = []
  probesRaw.forEach((entry, idx) => {
    if (!isPlainObject(entry)) {
      errors.push({ path: `probes[${idx}]`, message: 'must be an object' })
      return
    }
    const skill_id = typeof entry.skill_id === 'string' ? entry.skill_id : ''
    const problem = typeof entry.problem === 'string' ? entry.problem : ''
    const answer = entry.answer === undefined ? '' : String(entry.answer)
    if (!skill_id || !problem) {
      errors.push({
        path: `probes[${idx}]`,
        message: 'missing required fields skill_id/problem',
      })
      return
    }
    probes.push({
      probe_id: typeof entry.probe_id === 'string' ? entry.probe_id : `probe_${idx}`,
      domain: typeof entry.domain === 'string' ? entry.domain : '',
      skill_id,
      skill_name: typeof entry.skill_name === 'string' ? entry.skill_name : undefined,
      variant: typeof entry.variant === 'string' ? entry.variant : undefined,
      problem,
      answer,
      solution_brief:
        typeof entry.solution_brief === 'string' ? entry.solution_brief : undefined,
      declared_difficulty:
        typeof entry.declared_difficulty === 'number' ? entry.declared_difficulty : undefined,
      difficulty_observed:
        typeof entry.difficulty_observed === 'number' ? entry.difficulty_observed : undefined,
      difficulty_match:
        typeof entry.difficulty_match === 'boolean' ? entry.difficulty_match : undefined,
      load_note: typeof entry.load_note === 'string' ? entry.load_note : undefined,
    })
  })
  const passThrough: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (k !== 'probes') passThrough[k] = v
  }
  return { data: { probes, passThrough }, errors }
}

export function emptyGraph(): Hypergraph {
  return {
    domain: '',
    version: 'v1',
    nodes: {},
    prerequisites: {},
    task_family_hyperedges: {},
    passThrough: {},
  }
}

/** Group probes by skill_id for fast lookup in the sidebar. */
export function indexProbesBySkill(file: ProbeFile): Record<string, ProbeInstance[]> {
  const out: Record<string, ProbeInstance[]> = {}
  for (const p of file.probes) {
    if (!out[p.skill_id]) out[p.skill_id] = []
    out[p.skill_id].push(p)
  }
  return out
}
