/**
 * The `swarm_form` tool (choose a direction), the `swarm_seat` tool (explicitly
 * bind a started direct subagent to a seat of the current direction) and the
 * `swarm_receipt` tool (write the lead's delivery receipt).
 */
import {
  MAX_RECEIPT_ACCEPTANCE,
  MAX_RECEIPT_CRITERION,
  MAX_RECEIPT_EVIDENCE,
  MAX_RECEIPT_GAP,
  MAX_RECEIPT_GAPS,
  MAX_RECEIPT_SUMMARY,
  MAX_RECEIPT_VERIFICATION,
  SWARM_RECEIPT_TOOL_NAME,
  SWARM_SEAT_TOOL_NAME,
  SWARM_TOOL_NAME,
  findDirection,
  isSwarmPreset,
  isValidSeatId,
  type DeliveryReceipt,
  type DirectionSpec,
  type ModeSpec,
  type ReceiptItem,
  type ReceiptStatus,
  type SeatBinding,
} from '../shared'
import type { FormationStore } from './store'

/** Fixed note accompanying the compact `swarm_form` result: the playbook arrives via the prompt. */
export const SWARM_FORM_PLAYBOOK_NOTE = '完整 playbook（阶段/席位/闸门/写域/主理人指引）已注入下一轮系统提示段；本轮无需重复。'

const textOutput = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: unknown) => [
    { type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) },
  ],
}

/** One tool definition, typed loosely because the platform injects the typed API. */
export interface SwarmTool {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: typeof textOutput
  readonly host: 'independent'
  execute(args: unknown, exec: unknown): Promise<string>
}

function sessionOf(exec: unknown, toolName: string = SWARM_TOOL_NAME): string {
  const agent = (exec as { agent?: { id?: unknown } } | undefined)?.agent
  if (typeof agent?.id === 'string' && agent.id !== '') return agent.id
  throw new Error(`${toolName} needs a calling conversation`)
}

/** Optional caller checks so the global tool does nothing outside a swarm root. */
export interface SwarmToolOptions {
  /** Current preset for the calling agent's session; the Host passes the projection. */
  readonly presetOf?: (session: unknown) => string | null
}

interface AgentWithSession {
  readonly id?: unknown
  readonly session?: {
    readonly header?: { readonly origin?: unknown; readonly agentPreset?: unknown }
  }
}

/** Build the tool; directions and modes are immutable package data. */
export function createSwarmFormTool(
  store: FormationStore,
  directions: readonly DirectionSpec[],
  _modes: readonly ModeSpec[],
  options: SwarmToolOptions = {},
): SwarmTool {
  const ids = directions.map((direction) => direction.id)
  return {
    name: SWARM_TOOL_NAME,
    description:
      'Choose or confirm the current conversation\'s swarm formation direction (research/build/review/ops/strategy/independent). '
      + 'Call it at the start of a substantive task when no direction is set; the selected direction injects the formation playbook into the next system prompt. '
      + 'A direction the user set with /swarm direction is authoritative: swarm_form may only confirm the same direction (keeping the user source) and cannot override a different user-selected direction; ask the user to switch with /swarm direction. '
      + 'The result only confirms the selection (source, direction id/name/description/formation, updatedAt, note, effect): the full playbook (stages, seats, gates, write scopes, lead guidance) is injected into the next system prompt section, so do not expect or repeat it here. '
      + 'A direction is a plan, not a list of subagents.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['direction'],
      properties: {
        direction: {
          type: 'string',
          enum: ids,
          description: 'Formation direction id. research=多来源取证; build=工程交付; review=审查审计; ops=排障应急; strategy=方案决策; independent=独立作答/盲评.',
        },
        note: {
          type: 'string',
          description: 'Optional short note about why this direction was chosen.',
        },
      },
    },
    output: textOutput,
    host: 'independent',
    async execute(args, exec): Promise<string> {
      const agent = (exec as { agent?: AgentWithSession } | undefined)?.agent
      const session = agent?.session
      if (session === undefined) {
        throw new Error('swarm_form needs a calling conversation with a session')
      }
      const origin = session.header?.origin
      if (origin === 'subagent' || origin === 'side') {
        throw new Error('swarm_form is only available to the main agent of a swarm-mode conversation; subagents follow the lead brief')
      }
      const preset = options.presetOf?.(session)
        ?? (typeof session.header?.agentPreset === 'string' ? session.header.agentPreset : null)
      if (!isSwarmPreset(preset)) {
        throw new Error(`swarm_form is only available in swarm mode conversations (current preset: ${preset ?? 'unknown'})`)
      }
      const input = (args ?? {}) as Record<string, unknown>
      const id = typeof input.direction === 'string' ? input.direction.trim() : ''
      const direction = directions.find((item) => item.id === id)
      if (direction === undefined) {
        throw new Error(`unknown direction "${id}"; use one of: ${ids.join(', ')}`)
      }
      const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : ''
      const sessionId = sessionOf(exec)
      // User priority is enforced atomically by the store: the read, the
      // check and the write share one per-session queue task, so a concurrent
      // `/swarm direction` cannot be overwritten between the check and the
      // write. The tool may confirm the same user direction (keeping
      // `source: 'user'`) but never override a different one.
      const outcome = await store.writeFromTool(sessionId, direction.id, note === '' ? undefined : note)
      if (!outcome.ok) {
        throw new Error(
          `the current direction "${outcome.previousDirection}" was set by the user via /swarm direction; swarm_form cannot override it. `
          + `Ask the user to switch with /swarm direction ${direction.id} (or another direction id).`,
        )
      }
      const { state: stored, source, keptUser } = outcome
      return JSON.stringify({
        ok: true,
        source,
        direction: {
          id: direction.id,
          name: direction.name,
          description: direction.description,
          formation: direction.formation,
        },
        updatedAt: stored.updatedAt,
        note: stored.note ?? null,
        effect: keptUser
          ? 'Confirms the direction already set by the user (source stays user). Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.'
          : 'Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.',
        playbook: SWARM_FORM_PLAYBOOK_NOTE,
      })
    },
  }
}

/** Structural Host context used to read the official `subagents` service. */
export interface SwarmSeatRuntimeContext {
  get(name: string): unknown
}

/** Optional caller checks and runtime access for `swarm_seat`. */
export interface SwarmSeatToolOptions extends SwarmToolOptions {
  /**
   * Host context used to read the platform's `subagents` service. The tool validates
   * the agent name against `listDescendants` before persisting a binding; without the
   * context (or service) it refuses rather than recording an unverified binding.
   */
  readonly hostCtx?: SwarmSeatRuntimeContext
}

interface SubagentsLike {
  listDescendants?(rootSessionId: string, signal?: AbortSignal): unknown
}

function seatIdsOf(direction: DirectionSpec): string[] {
  const ids: string[] = []
  for (const stage of direction.stages) {
    for (const role of stage.roles) {
      if (typeof role.id === 'string' && role.id !== '' && !ids.includes(role.id)) ids.push(role.id)
    }
  }
  return ids
}

/** Whether a catalog row is a direct child of `sessionId` (deeper descendants do not count). */
function isDirectChildRow(row: unknown, sessionId: string): row is { name?: unknown; depth?: unknown; parentId?: unknown; kind?: unknown } {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return false
  const raw = row as Record<string, unknown>
  if (raw.kind === 'diagnostic') return false
  return raw.depth === 1 || raw.parentId === sessionId
}

/** Build the explicit seat-binding tool. Directions are immutable package data. */
export function createSwarmSeatTool(
  store: FormationStore,
  directions: readonly DirectionSpec[],
  options: SwarmSeatToolOptions = {},
): SwarmTool {
  return {
    name: SWARM_SEAT_TOOL_NAME,
    description:
      'Explicitly bind one seat of the current swarm direction to a started direct subagent '
      + '(call it after subagent / subagent_fork returns the agent name). '
      + 'The seat id is the role.id from the current direction playbook injected into your system prompt (or from /swarm status). '
      + 'This is a naming/registration convention for the formation panel, not a platform enforcement: '
      + 'it records the binding for this session only, never stops or changes the subagent, '
      + 'and never guesses bindings from a subagent description.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['seat', 'agent'],
      properties: {
        seat: {
          type: 'string',
          description: '当前方向的席位 id（见系统提示段中的方向 playbook 或 /swarm status 的 role.id）',
        },
        agent: {
          type: 'string',
          description: '子代理 name（subagent / subagent_fork 返回）',
        },
      },
    },
    output: textOutput,
    host: 'independent',
    async execute(args, exec): Promise<string> {
      const agentRef = (exec as { agent?: AgentWithSession } | undefined)?.agent
      const session = agentRef?.session
      if (session === undefined) {
        throw new Error('swarm_seat needs a calling conversation with a session')
      }
      const origin = session.header?.origin
      if (origin === 'subagent' || origin === 'side') {
        throw new Error('swarm_seat is only available to the main agent of a swarm-mode conversation; subagents follow the lead brief')
      }
      const preset = options.presetOf?.(session)
        ?? (typeof session.header?.agentPreset === 'string' ? session.header.agentPreset : null)
      if (!isSwarmPreset(preset)) {
        throw new Error(`swarm_seat is only available in swarm mode conversations (current preset: ${preset ?? 'unknown'})`)
      }
      const sessionId = sessionOf(exec, SWARM_SEAT_TOOL_NAME)
      const state = await store.read(sessionId)
      if (state === null) {
        throw new Error('no swarm direction is selected for this conversation; call swarm_form(direction) or /swarm direction <id> before binding seats')
      }
      const direction = findDirection(directions, state.direction)
      if (direction === null) {
        throw new Error(`current direction "${state.direction}" is not recognized; choose one with swarm_form(direction) or /swarm direction <id>`)
      }

      const input = (args ?? {}) as Record<string, unknown>
      const seats = seatIdsOf(direction)
      const seat = typeof input.seat === 'string' ? input.seat.trim() : ''
      if (seat === '') {
        throw new Error(`seat is required; valid seats for ${direction.id}: ${seats.join(', ')}`)
      }
      if (!seats.includes(seat)) {
        throw new Error(`unknown seat "${seat}" for direction ${direction.id}; valid seats: ${seats.join(', ')}`)
      }
      const agentName = typeof input.agent === 'string' ? input.agent.trim() : ''
      if (agentName === '') {
        throw new Error('agent is required: pass the name returned by subagent / subagent_fork')
      }
      if (agentName === 'lead') {
        throw new Error('agent name "lead" is reserved for the main agent; bind a subagent name instead')
      }
      if (!isValidSeatId(agentName)) {
        throw new Error(`agent name "${agentName}" must match ^[a-z][a-z0-9-]{0,31}$; pass the exact name returned by subagent / subagent_fork`)
      }

      // Validate against the official subagent catalog: the agent must be a started
      // direct child of this conversation. No catalog means no unverified binding.
      let subagents: SubagentsLike | undefined
      try {
        const service = options.hostCtx?.get('subagents')
        if (service !== null && (typeof service === 'object' || typeof service === 'function')) {
          subagents = service as SubagentsLike
        }
      } catch {
        subagents = undefined
      }
      if (subagents === undefined || typeof subagents.listDescendants !== 'function') {
        throw new Error('cannot verify subagents right now: the platform subagent catalog is unavailable; start the subagent with subagent / subagent_fork and retry')
      }
      let rows: unknown
      try {
        const signal = (exec as { signal?: AbortSignal } | undefined)?.signal
        rows = await Promise.resolve(subagents.listDescendants.call(subagents, sessionId, signal))
      } catch {
        throw new Error('cannot verify subagents right now: the platform subagent catalog failed; retry after the subagent starts')
      }
      if (!Array.isArray(rows)) {
        throw new Error('cannot verify subagents right now: the platform subagent catalog returned no list; retry after the subagent starts')
      }
      const found = rows.some((row) => isDirectChildRow(row, sessionId) && row.name === agentName)
      if (!found) {
        throw new Error(`no started direct subagent named "${agentName}" was found in this conversation; pass the exact name returned by subagent / subagent_fork (wait until it has started, then retry)`)
      }

      const boundAt = new Date().toISOString()
      const binding: SeatBinding = { seatId: seat, agentName, boundAt }
      // One binding per seat and per agent: drop the old entries with the same seat or
      // the same agent name, then append the new binding. The store serializes the
      // read-modify-write per session so concurrent calls do not lose bindings.
      await store.bindSeat(sessionId, direction.id, binding)
      return JSON.stringify({
        ok: true,
        seatId: seat,
        agentName,
        boundAt,
        source: 'tool',
        effect: '本会话内生效；面板会把该子代理显示在席位旁；实时状态仍看官方子智能体分栏。',
      }, null, 2)
    },
  }
}

const RECEIPT_STATUSES: readonly ReceiptStatus[] = ['covered', 'partial', 'uncovered']
const RECEIPT_INPUT_KEYS = ['summary', 'acceptance', 'verification', 'gaps'] as const
const RECEIPT_ITEM_KEYS = ['criterion', 'evidence', 'status'] as const

function receiptFieldError(message: string): Error {
  return new Error(`swarm_receipt: ${message}`)
}

/** Validate one trimmed, non-empty, bounded string argument for the receipt tool. */
function receiptText(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string') {
    throw receiptFieldError(`${field} must be a non-empty string (max ${max} characters); pass the lead's own summary/evidence text`)
  }
  const trimmed = value.trim()
  if (trimmed === '') {
    throw receiptFieldError(`${field} must not be empty; provide the concrete ${field} text`)
  }
  if (trimmed.length > max) {
    throw receiptFieldError(`${field} is too long (${trimmed.length} > ${max} characters after trim); shorten it and call swarm_receipt again`)
  }
  return trimmed
}

/** Validate the acceptance list (1–12 items with criterion/evidence/status). */
function receiptAcceptance(value: unknown): ReceiptItem[] {
  if (!Array.isArray(value)) {
    throw receiptFieldError(`acceptance must be an array of 1–${MAX_RECEIPT_ACCEPTANCE} items ({criterion, evidence, status})`)
  }
  if (value.length < 1 || value.length > MAX_RECEIPT_ACCEPTANCE) {
    throw receiptFieldError(`acceptance must contain 1–${MAX_RECEIPT_ACCEPTANCE} items (got ${value.length}); list each acceptance criterion once`)
  }
  const items: ReceiptItem[] = []
  for (let index = 0; index < value.length; index++) {
    const raw = value[index]
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw receiptFieldError(`acceptance[${index}] must be an object {criterion, evidence, status}`)
    }
    const entry = raw as Record<string, unknown>
    for (const key of Object.keys(entry)) {
      if (!(RECEIPT_ITEM_KEYS as readonly string[]).includes(key)) {
        throw receiptFieldError(`acceptance[${index}] has unknown field "${key}"; allowed fields: ${RECEIPT_ITEM_KEYS.join(', ')}`)
      }
    }
    for (const key of RECEIPT_ITEM_KEYS) {
      if (!(key in entry)) throw receiptFieldError(`acceptance[${index}].${key} is required`)
    }
    const criterion = receiptText(entry.criterion, `acceptance[${index}].criterion`, MAX_RECEIPT_CRITERION)
    const evidence = receiptText(entry.evidence, `acceptance[${index}].evidence`, MAX_RECEIPT_EVIDENCE)
    const status = entry.status
    if (typeof status !== 'string' || !(RECEIPT_STATUSES as readonly string[]).includes(status)) {
      throw receiptFieldError(`acceptance[${index}].status must be one of: ${RECEIPT_STATUSES.join(', ')}`)
    }
    items.push({ criterion, evidence, status: status as ReceiptStatus })
  }
  return items
}

/**
 * Build the `swarm_receipt` tool: the root lead writes the delivery receipt
 * (summary, acceptance items with evidence and status, independent verification,
 * known gaps). It is self-report plus evidence, never an automatic pass; the
 * latest receipt overwrites the previous one. Root-only visibility is wired in
 * `src/index.ts`; the tool body re-checks caller origin and preset.
 */
export function createSwarmReceiptTool(
  store: FormationStore,
  options: SwarmToolOptions = {},
): SwarmTool {
  return {
    name: SWARM_RECEIPT_TOOL_NAME,
    description:
      'Write the delivery receipt before handing off results (call it at the end of a substantive task). '
      + 'The receipt is the lead\'s self-report: summary, acceptance items each with criterion + concrete evidence + status (covered/partial/uncovered), '
      + 'optional independent verification (or what was not independently verified), and optional known gaps. '
      + 'It does not automatically pass or fail the delivery, and does not change the direction or subagents. '
      + 'Each call overwrites the previous receipt in this conversation (only the latest is kept and shown).',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['summary', 'acceptance'],
      properties: {
        summary: {
          type: 'string',
          minLength: 1,
          maxLength: MAX_RECEIPT_SUMMARY,
          description: `交付摘要（非空，≤${MAX_RECEIPT_SUMMARY} 字符）：完成了什么、结果在哪里、是否可交付。`,
        },
        acceptance: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_RECEIPT_ACCEPTANCE,
          description: `验收项（1–${MAX_RECEIPT_ACCEPTANCE} 项）：逐条写验收标准、对应证据与状态。`,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['criterion', 'evidence', 'status'],
            properties: {
              criterion: {
                type: 'string',
                minLength: 1,
                maxLength: MAX_RECEIPT_CRITERION,
                description: `验收标准（非空，≤${MAX_RECEIPT_CRITERION} 字符）。`,
              },
              evidence: {
                type: 'string',
                minLength: 1,
                maxLength: MAX_RECEIPT_EVIDENCE,
                description: `证据（非空，≤${MAX_RECEIPT_EVIDENCE} 字符）：文件/测试/命令/提交等可核对的事实，不写空泛保证。`,
              },
              status: {
                type: 'string',
                enum: [...RECEIPT_STATUSES],
                description: 'covered=已满足并有证据；partial=部分满足；uncovered=未满足或未验证。',
              },
            },
          },
        },
        verification: {
          type: 'string',
          maxLength: MAX_RECEIPT_VERIFICATION,
          description: `可选：独立验证做了什么、结果如何；未验证项也写在这里（≤${MAX_RECEIPT_VERIFICATION} 字符）。省略或空串视为 null。`,
        },
        gaps: {
          type: 'array',
          maxItems: MAX_RECEIPT_GAPS,
          description: `可选：已知缺口/未验证项（0–${MAX_RECEIPT_GAPS} 条，每条非空、≤${MAX_RECEIPT_GAP} 字符）。`,
          items: { type: 'string', minLength: 1, maxLength: MAX_RECEIPT_GAP },
        },
      },
    },
    output: textOutput,
    host: 'independent',
    async execute(args, exec): Promise<string> {
      const agentRef = (exec as { agent?: AgentWithSession } | undefined)?.agent
      const session = agentRef?.session
      if (session === undefined) {
        throw new Error('swarm_receipt needs a calling conversation with a session')
      }
      const origin = session.header?.origin
      if (origin === 'subagent' || origin === 'side') {
        throw new Error('swarm_receipt is only available to the main agent of a swarm-mode conversation; subagents report to the lead instead of writing the delivery receipt')
      }
      const preset = options.presetOf?.(session)
        ?? (typeof session.header?.agentPreset === 'string' ? session.header.agentPreset : null)
      if (!isSwarmPreset(preset)) {
        throw new Error(`swarm_receipt is only available in swarm mode conversations (current preset: ${preset ?? 'unknown'})`)
      }
      const sessionId = sessionOf(exec, SWARM_RECEIPT_TOOL_NAME)
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        throw receiptFieldError('arguments must be an object with summary and acceptance')
      }
      const input = args as Record<string, unknown>
      for (const key of Object.keys(input)) {
        if (!(RECEIPT_INPUT_KEYS as readonly string[]).includes(key)) {
          throw receiptFieldError(`unknown field "${key}"; allowed fields: ${RECEIPT_INPUT_KEYS.join(', ')}`)
        }
      }
      if (!('summary' in input)) throw receiptFieldError('summary is required (non-empty summary of what was delivered)')
      if (!('acceptance' in input)) throw receiptFieldError('acceptance is required (1–12 items with criterion, evidence and status)')
      const summary = receiptText(input.summary, 'summary', MAX_RECEIPT_SUMMARY)
      const acceptance = receiptAcceptance(input.acceptance)
      let verification: string | null = null
      if (input.verification !== undefined && input.verification !== null) {
        if (typeof input.verification !== 'string') {
          throw receiptFieldError(`verification must be a string (max ${MAX_RECEIPT_VERIFICATION} characters) or omitted`)
        }
        const trimmed = input.verification.trim()
        if (trimmed.length > MAX_RECEIPT_VERIFICATION) {
          throw receiptFieldError(`verification is too long (${trimmed.length} > ${MAX_RECEIPT_VERIFICATION} characters after trim); shorten it and call swarm_receipt again`)
        }
        verification = trimmed === '' ? null : trimmed
      }
      let gaps: string[] = []
      if (input.gaps !== undefined && input.gaps !== null) {
        if (!Array.isArray(input.gaps)) {
          throw receiptFieldError(`gaps must be an array of 0–${MAX_RECEIPT_GAPS} non-empty strings`)
        }
        if (input.gaps.length > MAX_RECEIPT_GAPS) {
          throw receiptFieldError(`gaps has too many items (${input.gaps.length} > ${MAX_RECEIPT_GAPS}); list only the important gaps`)
        }
        gaps = input.gaps.map((gap, index) => receiptText(gap, `gaps[${index}]`, MAX_RECEIPT_GAP))
      }
      // Current journal direction (or null when none): the receipt records which
      // direction it was written under; it never changes the journal.
      let direction: string | null = null
      try {
        direction = (await store.read(sessionId))?.direction ?? null
      } catch {
        direction = null
      }
      const receipt: DeliveryReceipt = {
        summary,
        acceptance,
        verification,
        gaps,
        createdAt: new Date().toISOString(),
        direction,
      }
      const stored = await store.writeReceipt(sessionId, receipt)
      return JSON.stringify({
        ok: true,
        receipt: stored,
        effect: '回执已写入本会话（最新一份覆盖上一份）；它是主理人自报+证据，不自动判定通过，也不改变编队方向或子代理。',
      })
    },
  }
}
