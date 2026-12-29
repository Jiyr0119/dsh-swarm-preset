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

/** Parse a snapshot returned by the Host bridge. */
export function parseFormationSnapshot(text: string): FormationSnapshot | null {
  try {
    const value = JSON.parse(text) as Record<string, unknown>
    if (typeof value !== 'object' || value === null) return null
    if (typeof value.swarm !== 'boolean') return null
    return value as unknown as FormationSnapshot
  } catch {
    return null
  }
}
