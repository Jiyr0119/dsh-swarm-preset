/**
 * Shared shapes for the Swarm Formation plugin (Host + Client).
 *
 * One DSH session has one locked Agent preset (the "mode") and one runtime
 * "direction" (the formation playbook). The UI never lists subagent names or
 * live status: that remains the platform's own 子智能体 section.
 */
export const PACKAGE_NAME = '@jiyr0119/dsh-swarm-preset'
export const SWARM_NAMESPACE = 'jiyr0119SwarmFormation'
export const SWARM_TAB_ID = 'dsh-swarm-formation'
export const SWARM_TAB_KIND = 'dsh-swarm-formation'
export const SWARM_SECTION_ID = 'swarm-formation'
export const SWARM_COMMAND = 'swarm'
export const SWARM_TOOL_NAME = 'swarm_form'
export const SWARM_PRESETS = ['swarm-lite', 'swarm', 'swarm-pro'] as const

export type SwarmPreset = typeof SWARM_PRESETS[number]

export interface RoleSpec {
  readonly name: string
  readonly model: string
  readonly effort: string
  readonly write: string
}

export interface StageSpec {
  readonly name: string
  readonly roles: readonly RoleSpec[]
}

export interface DirectionSpec {
  readonly id: string
  readonly name: string
  readonly short: string
  readonly description: string
  readonly formation: string
  readonly stages: readonly StageSpec[]
  readonly gates: readonly string[]
  readonly writePolicy: string
  readonly writeScopes: readonly string[]
  readonly modelPolicy: string
  readonly outputs: readonly string[]
  readonly leadGuidance: string
}

export interface ModeSpec {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly order: number
  readonly verification?: string
  readonly budget?: {
    readonly direct?: number
    readonly default?: readonly number[]
    readonly complex?: readonly number[]
    readonly max?: number
  }
}

export interface DirectionSummary {
  readonly id: string
  readonly name: string
  readonly short: string
}

export interface FormationSnapshot {
  /** Whether the current session uses one of the three swarm presets. */
  readonly swarm: boolean
  /** Current Agent preset id, when the Host can read it. */
  readonly preset: string | null
  /** Current mode metadata. */
  readonly mode: ModeSpec | null
  /** Current direction playbook, or null when the session has not chosen one. */
  readonly direction: DirectionSpec | null
  readonly updatedAt?: string
  readonly source?: 'user' | 'tool'
  readonly note?: string
  readonly directions: readonly DirectionSummary[]
  /** Only present when the Host can read the preset list (for error messages). */
  readonly availableModes?: readonly string[]
  /** Optional aggregate count from the platform's subagent catalog; never names. */
  readonly subagentCount?: number | null
}

export function isSwarmPreset(preset: string | null | undefined): preset is SwarmPreset {
  return typeof preset === 'string' && (SWARM_PRESETS as readonly string[]).includes(preset)
}

export function findDirection(directions: readonly DirectionSpec[], id: string | null | undefined): DirectionSpec | null {
  if (typeof id !== 'string') return null
  return directions.find((direction) => direction.id === id) ?? null
}

export function findMode(modes: readonly ModeSpec[], id: string | null | undefined): ModeSpec | null {
  if (typeof id !== 'string') return null
  return modes.find((mode) => mode.id === id) ?? null
}

/** Build the concise system-prompt section for one direction and mode. */
export function directionPrompt(direction: DirectionSpec, mode: ModeSpec | null): string {
  const lines: string[] = [
    `当前蜂群编队：${direction.name}（${direction.id}）${mode === null ? '' : ` · 模式 ${mode.name}`}`,
    `阵型：${direction.formation}`,
    direction.description,
    `交付物：${direction.outputs.join('；')}`,
    `必须闸门：${direction.gates.join('；')}`,
    `写域：${direction.writeScopes.join('；')}`,
    `模型策略：${direction.modelPolicy}`,
    '席位（建议由主理人写入 subagent 简报/参数；不是运行时强制）：',
  ]
  for (const stage of direction.stages) {
    lines.push(`- ${stage.name}：${stage.roles.map((role) => `${role.name}(${role.model}/${role.effort}/${role.write})`).join('、')}`)
  }
  lines.push(`主理人指引：${direction.leadGuidance}`)
  lines.push('这是编队计划，不是实际子代理名单；实时成员与状态看平台「子智能体」分栏。方向切换只影响后续步骤，不会自动取消或重启已有子代理。')
  return lines.join('\n')
}

/** Parse a stored journal object defensively. */
export function parseStoredFormation(value: unknown): { direction: string; updatedAt: string; source: 'user' | 'tool'; note?: string } | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.direction !== 'string' || raw.direction === '') return null
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString()
  const source = raw.source === 'tool' ? 'tool' : 'user'
  return {
    direction: raw.direction,
    updatedAt,
    source,
    ...typeof raw.note === 'string' && raw.note.trim() !== '' ? { note: raw.note.trim() } : {},
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function parseMode(value: unknown): ModeSpec | null | undefined {
  if (value === null) return null
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.description !== 'string') return undefined
  if (typeof raw.order !== 'number') return undefined
  if (raw.verification !== undefined && typeof raw.verification !== 'string') return undefined
  if (raw.budget !== undefined) {
    const budget = asRecord(raw.budget)
    if (budget === null) return undefined
    for (const key of ['direct', 'max'] as const) {
      if (budget[key] !== undefined && typeof budget[key] !== 'number') return undefined
    }
    for (const key of ['default', 'complex'] as const) {
      const ranges = budget[key]
      if (ranges !== undefined && (!Array.isArray(ranges) || !ranges.every((item) => typeof item === 'number'))) return undefined
    }
  }
  return raw as unknown as ModeSpec
}

function parseRole(value: unknown): RoleSpec | undefined {
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (typeof raw.name !== 'string' || typeof raw.model !== 'string' || typeof raw.effort !== 'string' || typeof raw.write !== 'string') {
    return undefined
  }
  return raw as unknown as RoleSpec
}

function parseStage(value: unknown): StageSpec | undefined {
  const raw = asRecord(value)
  if (raw === null || typeof raw.name !== 'string' || !Array.isArray(raw.roles)) return undefined
  const roles = raw.roles.map(parseRole)
  if (roles.some((role) => role === undefined)) return undefined
  return { name: raw.name, roles: roles as RoleSpec[] }
}

function parseDirection(value: unknown): DirectionSpec | null | undefined {
  if (value === null) return null
  const raw = asRecord(value)
  if (raw === null) return undefined
  for (const key of ['id', 'name', 'short', 'description', 'formation', 'writePolicy', 'modelPolicy', 'leadGuidance'] as const) {
    if (typeof raw[key] !== 'string') return undefined
  }
  for (const key of ['gates', 'writeScopes', 'outputs'] as const) {
    if (!isStringArray(raw[key])) return undefined
  }
  if (!Array.isArray(raw.stages)) return undefined
  const stages = raw.stages.map(parseStage)
  if (stages.some((stage) => stage === undefined)) return undefined
  return { ...raw, stages: stages as StageSpec[] } as unknown as DirectionSpec
}

function parseDirectionSummaries(value: unknown): DirectionSummary[] | undefined {
  if (!Array.isArray(value)) return undefined
  const summaries: DirectionSummary[] = []
  for (const item of value) {
    const raw = asRecord(item)
    if (raw === null) return undefined
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.short !== 'string') return undefined
    summaries.push({ id: raw.id, name: raw.name, short: raw.short })
  }
  return summaries
}

/** Parse a Host snapshot and validate its shape before it reaches the renderer. */
export function parseFormationSnapshot(text: string): FormationSnapshot | null {
  try {
    const value = asRecord(JSON.parse(text))
    if (value === null || typeof value.swarm !== 'boolean') return null
    if (value.preset !== null && typeof value.preset !== 'string') return null
    const mode = parseMode(value.mode)
    if (mode === undefined) return null
    const direction = parseDirection(value.direction)
    if (direction === undefined) return null
    const directions = parseDirectionSummaries(value.directions)
    if (directions === undefined) return null
    if (value.updatedAt !== undefined && typeof value.updatedAt !== 'string') return null
    if (value.source !== undefined && value.source !== 'user' && value.source !== 'tool') return null
    if (value.note !== undefined && typeof value.note !== 'string') return null
    if (value.availableModes !== undefined && !isStringArray(value.availableModes)) return null
    if (value.subagentCount !== undefined && value.subagentCount !== null && typeof value.subagentCount !== 'number') return null
    return {
      swarm: value.swarm,
      preset: value.preset,
      mode,
      direction,
      directions,
      ...value.updatedAt === undefined ? {} : { updatedAt: value.updatedAt },
      ...value.source === undefined ? {} : { source: value.source },
      ...value.note === undefined ? {} : { note: value.note },
      ...value.availableModes === undefined ? {} : { availableModes: value.availableModes },
      ...value.subagentCount === undefined ? {} : { subagentCount: value.subagentCount },
    }
  } catch {
    return null
  }
}
