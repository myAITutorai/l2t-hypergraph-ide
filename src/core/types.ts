export type NodeType = 'concept' | 'skill'

export interface RawNode {
  type: NodeType
  name: string
  difficulty_instance: number
  difficulty_rationale?: string
  /** Present in some files; we always recompute and ignore the stored value. */
  dependency_depth?: number
}

export interface Hypergraph {
  domain: string
  version: string
  nodes: Record<string, RawNode>
  /** child_id → list of parent (prerequisite) ids */
  prerequisites: Record<string, string[]>
  task_family_hyperedges: Record<string, string[]>
  /** Any extra top-level fields from the source file are preserved here verbatim. */
  passThrough: Record<string, unknown>
}

export interface ProbeInstance {
  probe_id: string
  domain: string
  skill_id: string
  skill_name?: string
  variant?: string
  problem: string
  answer: string
  solution_brief?: string
  declared_difficulty?: number
  difficulty_observed?: number
  difficulty_match?: boolean
  load_note?: string
}

export interface ProbeFile {
  version?: string
  probes: ProbeInstance[]
  passThrough: Record<string, unknown>
}

export type Mode = 'dependency' | 'control'
