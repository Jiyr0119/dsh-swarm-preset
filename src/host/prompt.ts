/**
 * Dynamic system-prompt sections for the swarm formation.
 *
 * Two sections are registered on the Host:
 * - `swarm-formation:usage` (order 15000) tells the root agent of a swarm-mode
 *   conversation how to pick a direction, what the mode budget means and that a
 *   delivery receipt is written with `swarm_receipt` before handing off;
 * - `swarm-formation:direction` (order 15010) renders the selected direction's
 *   playbook (stages, seats, gates, write scopes, lead guidance).
 *
 * Both callbacks are synchronous (the journal is read synchronously) and render only
 * for the root agent of a swarm-mode session. Subagents and side conversations get an
 * empty string; their instructions come from the lead's brief. The sections are
 * registered independently of the Remote and tools, so a missing optional service can
 * never take the prompt overlay down with it.
 *
 * @module @jiyr0119/dsh-swarm-preset/host/prompt
 */
import type { Context } from '@deepseek-ai/cordis'
import {
  directionPrompt,
  findDirection,
  findMode,
  isSwarmPreset,
  type DirectionSpec,
  type ModeSpec,
} from '../shared'
import type { FormationStore } from './store'

export const USAGE_ORDER = 15000
export const DIRECTION_ORDER = 15010
export const RETIRE_USAGE = '本会话不再是蜂群模式，蜂群编队说明不再适用。'
export const RETIRE_DIRECTION = '之前选择的蜂群方向不再适用；以当前编队说明为准。'

interface SessionHeaderLike {
  readonly origin?: unknown
  readonly agentPreset?: unknown
}
interface SessionLike {
  readonly header?: SessionHeaderLike
}
interface AgentRef {
  readonly id?: unknown
  readonly session?: SessionLike
}
interface AgentPresetsLike {
  readonly presetForSession?: (session: unknown) => string | null
}

/** The subset of a system-prompt section definition this plugin registers. */
export interface SwarmPromptSection {
  readonly name: string
  readonly order: number
  readonly retirement: string
  readonly text: (context: { readonly agent?: unknown }) => string
}

export interface SwarmPromptOptions {
  readonly presetOf: (session: unknown) => string | null
  readonly store: FormationStore
  readonly modes: readonly ModeSpec[]
  readonly directions: readonly DirectionSpec[]
}

/** Root conversations are ordinary sessions and rewind-replacement sessions. */
export function isRootOrigin(origin: unknown): boolean {
  return origin !== 'subagent' && origin !== 'side'
}

/**
 * Current preset for a Session: the live `agentPresets` projection first (it follows a
 * blank-session preset change), the frozen creation header second.
 */
export function presetOfSession(ctx: Context, session: unknown): string | null {
  if (session === undefined || session === null) return null
  try {
    const registry = ctx.get('agentPresets') as AgentPresetsLike | undefined
    const current = registry?.presetForSession?.(session)
    if (typeof current === 'string') return current
  } catch {
    /* fall through to the creation-time header */
  }
  const headerPreset = (session as SessionLike).header?.agentPreset
  return typeof headerPreset === 'string' ? headerPreset : null
}

/** Whether a Session is a swarm-mode conversation's root agent. */
export function isSwarmRootSession(ctx: Context, session: unknown): boolean {
  if (session === undefined || session === null) return false
  if (!isRootOrigin((session as SessionLike).header?.origin)) return false
  return isSwarmPreset(presetOfSession(ctx, session))
}

/** The short instruction that makes direction selection self-enforcing. */
export function usagePrompt(mode: ModeSpec | null): string {
  const headline = mode?.name === undefined || mode.name === '蜂群模式'
    ? '当前会话处于蜂群模式。'
    : `当前会话处于蜂群模式（${mode.name}）。`
  const lines = [
    headline,
    mode?.description ?? '',
    mode?.budget?.max === undefined
      ? ''
      : `提示词预算：常规 ${Array.isArray(mode.budget.default) ? mode.budget.default.join('–') : '—'} 个、复杂 ${Array.isArray(mode.budget.complex) ? mode.budget.complex.join('–') : '—'} 个，上限 ${mode.budget.max} 个；实际并发仍受 Host 的 subagent 配置限制。`,
    '开始实质任务前，如果本会话还没有方向，先调用 swarm_form(direction, note?) 选择 research / build / review / ops / strategy / independent 之一。用户用 /swarm direction <id> 指定的方向以用户为准，swarm_form 不能覆盖（只能确认同方向），不要私自改掉。',
    '方向会注入阵型、岗位槽位、闸门、写域与席位建议（model / effort / write）；swarm_form 的返回值只确认选择，完整 playbook 在下一轮系统提示段注入，无需重复索取。按它组织子代理，但它们是建议配置，不是运行时强制。权限、审批、停止仍由 DSH 原生与人掌握，Agent 不能替人批准。',
    '计划闸门与席位配置是提示词/计划要求，不是平台门禁；分派子代理时按方向席位 id 命名（或随后调用 swarm_seat 登记），编队面板会把已归位成员显示在对应席位旁。',
    '模板岗位与派员预算是两套口径：每个方向有 5 个模板岗位（可拆分/复用）；专业模式复杂任务在 5 个模板岗位之外可补充独立验收、反方或交叉检查等额外角色；额外角色不参与席位归位统计。',
    '方向只影响后续模型步骤：切换方向不会取消或重启已经在运行的子代理。模式（swarm / swarm-pro）在会话创建时选定，不能热切换。',
    '不要为了展示而虚构子代理；实际成员与运行状态以平台「子智能体」分栏为准。',
    '交付前调用 swarm_receipt 写回执（摘要、验收项+证据+状态、独立验证/未验证项）；回执是自报+证据，不自动判定通过。',
  ]
  return lines.filter((line) => line !== '').join('\n')
}

function rootSwarmPreset(session: SessionLike | undefined, presetOf: SwarmPromptOptions['presetOf']): string | null {
  if (session === undefined) return null
  if (!isRootOrigin(session.header?.origin)) return null
  const preset = presetOf(session)
  return isSwarmPreset(preset) ? preset : null
}

/**
 * Build the two dynamic sections. Both are synchronous, safe against malformed journal
 * files, and render an empty string when the session is not a root swarm session.
 */
export function createSwarmPromptSections(options: SwarmPromptOptions): SwarmPromptSection[] {
  const { presetOf, store, modes, directions } = options

  const usage: SwarmPromptSection = {
    name: 'swarm-formation:usage',
    order: USAGE_ORDER,
    retirement: RETIRE_USAGE,
    text: ({ agent }) => {
      try {
        const session = (agent as AgentRef | undefined)?.session
        const preset = rootSwarmPreset(session, presetOf)
        if (preset === null) return ''
        return usagePrompt(findMode(modes, preset))
      } catch {
        return ''
      }
    },
  }

  const direction: SwarmPromptSection = {
    name: 'swarm-formation:direction',
    order: DIRECTION_ORDER,
    retirement: RETIRE_DIRECTION,
    text: ({ agent }) => {
      try {
        const ref = agent as AgentRef | undefined
        const session = ref?.session
        const sessionId = ref?.id
        if (typeof sessionId !== 'string' || sessionId === '') return ''
        const preset = rootSwarmPreset(session, presetOf)
        if (preset === null) return ''
        const state = store.readSync(sessionId)
        const selected = findDirection(directions, state?.direction)
        if (selected === null) return ''
        return directionPrompt(selected, findMode(modes, preset))
      } catch {
        return ''
      }
    },
  }

  return [usage, direction]
}
