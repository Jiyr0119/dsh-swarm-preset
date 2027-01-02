/**
 * Pure planning-layer models for the formation charts (no React, no DOM).
 *
 * Everything the sidebar draws for the plan layer is derived here first, so the SVG
 * stage flow, the access/model composition bars, the budget ruler and the constraint
 * rails can be unit-tested without rendering. The React components in `PlanCharts.tsx`
 * only translate these models into styled elements; they never invent numbers or
 * wording.
 *
 * Honesty boundaries encoded here:
 * - The stage flow is derived from `direction.stages` and each role's `write` field;
 *   gates and verification requirements are never painted onto stages.
 * - No progress, completion or "current stage" is derived anywhere.
 * - Budget numbers stay "提示词建议，非硬并发"; over/under-plan hints are neutral text,
 *   never errors.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/planModel
 */
import type { DirectionSpec, ModeSpec, RoleSpec, SeatAssignment, StageSpec } from '../shared'
import { TYPE } from './typography'

/**
 * SVG stage-flow type roles derived from the shared 6-size / 3-weight scale:
 * stage names 14/600, node names 13/600, metadata and labels 12/400–600. Integer
 * line steps (20 / 17 / 16 / 18) keep CJK lines breathable without shrinking text.
 */
const SVG_STAGE_NAME = { fontSize: TYPE.card.fontSize, fontWeight: TYPE.card.fontWeight }
const SVG_NODE_NAME = { fontSize: TYPE.name.fontSize, fontWeight: TYPE.name.fontWeight }
const SVG_META = { fontSize: TYPE.meta.fontSize, fontWeight: TYPE.meta.fontWeight }
const SVG_FIELD = { fontSize: TYPE.field.fontSize, fontWeight: TYPE.field.fontWeight }
const SVG_LABEL = { fontSize: TYPE.label.fontSize, fontWeight: TYPE.label.fontWeight }
const SVG_STEP = { stageName: 20, name: 17, meta: 16, sourceChip: 18 } as const

export type AccessKind = 'write' | 'read' | 'other'

export interface Access {
  readonly kind: AccessKind
  /** Display text carrying the R/W marker in words, never color alone. */
  readonly text: string
}

/** Classify `role.write` into W (write), R (read-only) or a neutral other label. */
export function accessOf(write: string): Access {
  const raw = typeof write === 'string' ? write.trim() : ''
  if (raw === '只读') return { kind: 'read', text: 'R 只读' }
  if (raw.startsWith('写域')) {
    const scope = raw.replace(/^写域/u, '').replace(/^[：:]\s*/u, '').trim()
    return { kind: 'write', text: scope === '' ? 'W（见原文）' : `W ${scope}` }
  }
  return { kind: 'other', text: `· ${raw === '' ? '未声明' : raw}` }
}

export function seatIdOf(role: RoleSpec): string | undefined {
  return typeof role.id === 'string' && role.id.trim() !== '' ? role.id.trim() : undefined
}

export function sourceLabel(source: SeatAssignment['source']): string {
  return source === 'name' ? '命名归位' : '登记归位'
}

/** Strength level derived from the raw effort wording: low 1 / medium 2 / high 3. */
export function effortLevel(effort: string): number {
  const value = typeof effort === 'string' ? effort.trim().toLowerCase() : ''
  if (value === 'low') return 1
  if (value === 'medium') return 2
  if (value === 'high') return 3
  return 0
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function slotsOf(direction: DirectionSpec): number {
  return direction.stages.reduce((count, stage) => count + stage.roles.length, 0)
}

/** Widest stage = suggested parallel width of the plan. */
export function parallelWidth(direction: DirectionSpec): number {
  return direction.stages.reduce((widest, stage) => Math.max(widest, stage.roles.length), 0)
}

export function budgetText(mode: ModeSpec | null, kind: 'default' | 'complex' | 'max'): string {
  const budget = mode?.budget
  if (budget === undefined) return '—'
  if (kind === 'max') return budget.max === undefined ? '—' : String(budget.max)
  const values = kind === 'default' ? budget.default : budget.complex
  return Array.isArray(values) ? values.join('–') : '—'
}

export function verificationText(mode: ModeSpec | null): string | null {
  const value = mode?.verification
  if (value === undefined || value === '') return null
  if (value === 'required') return '强制独立验收 + 反方'
  if (value === 'recommended') return '建议独立验收'
  if (value === 'optional') return '验收可选'
  return value
}

/** Short KPI wording for the verification requirement. */
export function verificationShort(mode: ModeSpec | null): string | null {
  const value = mode?.verification
  if (value === undefined || value === '') return null
  if (value === 'required') return '强制'
  if (value === 'recommended') return '建议'
  if (value === 'optional') return '可选'
  return value
}

/** 0 (unknown) .. 3 (required): optional=1, recommended=2, required=3. */
export function verificationLevel(mode: ModeSpec | null): number {
  const value = mode?.verification
  if (value === 'optional') return 1
  if (value === 'recommended') return 2
  if (value === 'required') return 3
  return 0
}

/** Visible meter caption, e.g. `建议（2/3 级）`. */
export function verificationMeterLabel(mode: ModeSpec | null): string {
  const short = verificationShort(mode)
  if (short === null) return '未声明（0/3 级）'
  return `${short}（${verificationLevel(mode)}/3 级）`
}

/** R/W counts across all planned seats. */
export function accessCounts(direction: DirectionSpec): { read: number; write: number; other: number } {
  let read = 0
  let write = 0
  let other = 0
  for (const stage of direction.stages) {
    for (const role of stage.roles) {
      const kind = accessOf(role.write).kind
      if (kind === 'write') write += 1
      else if (kind === 'read') read += 1
      else other += 1
    }
  }
  return { read, write, other }
}

/** Human-readable access mix of one stage. */
export function stageAccessSummary(stage: StageSpec): string {
  const kinds = stage.roles.map((role) => accessOf(role.write).kind)
  const read = kinds.filter((kind) => kind === 'read').length
  const write = kinds.filter((kind) => kind === 'write').length
  const other = kinds.filter((kind) => kind === 'other').length
  const parts: string[] = []
  if (read > 0) parts.push(read === stage.roles.length ? '只读' : `只读 ${read}`)
  if (write > 0) parts.push(write === stage.roles.length ? '写域' : `写域 ${write}`)
  if (other > 0) parts.push(other === stage.roles.length ? '其他写域' : `其他写域 ${other}`)
  return parts.join(' / ')
}

export function stageHasWrite(stage: StageSpec): boolean {
  return stage.roles.some((role) => accessOf(role.write).kind === 'write')
}

/** One planned seat with an id, in role order. Extra roles without ids cannot bind. */
export interface PlannedSeat {
  readonly seatId: string
  readonly role: RoleSpec
  readonly stageIndex: number
  readonly stageName: string
  readonly access: Access
}

/** Seats that can bind / be tracked, in role order, one entry per unique seat id. */
export function plannedSeats(direction: DirectionSpec): PlannedSeat[] {
  const seen = new Set<string>()
  const out: PlannedSeat[] = []
  direction.stages.forEach((stage, stageIndex) => {
    for (const role of stage.roles) {
      const seatId = seatIdOf(role)
      if (seatId === undefined || seen.has(seatId)) continue
      seen.add(seatId)
      out.push({ seatId, role, stageIndex, stageName: stage.name, access: accessOf(role.write) })
    }
  })
  return out
}

/**
 * Planned seats vs. the mode budget, stated neutrally: templates are a reference
 * baseline and the budget is a prompt suggestion, never a hard floor or cap. Only
 * the two shipped modes (standard / professional) have tailored wording.
 */
export function budgetExplanation(direction: DirectionSpec, mode: ModeSpec | null, preset: string | null): string[] {
  const slots = slotsOf(direction)
  const id = mode?.id ?? preset ?? ''
  const max = mode?.budget?.max
  const range = Array.isArray(mode?.budget?.default) ? mode.budget.default : undefined
  const low = typeof range?.[0] === 'number' ? range[0] : undefined
  const high = typeof range?.[1] === 'number' ? range[1] : undefined
  const complex = Array.isArray(mode?.budget?.complex) ? mode.budget.complex : undefined
  const complexLow = typeof complex?.[0] === 'number' ? complex[0] : undefined
  const complexHigh = typeof complex?.[1] === 'number' ? complex[1] : undefined
  const lines = ['模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。']
  if (low === undefined || high === undefined) return lines
  const rangeText = `${low}–${high}`
  const complexText = complexLow !== undefined && complexHigh !== undefined ? `${complexLow}–${complexHigh}` : '—'
  const maxText = typeof max === 'number' ? String(max) : '—'
  if (id === 'swarm-pro') {
    // No floor / "至少 N" wording: under the regular band is a neutral observation.
    if (slots < low) {
      lines.push(`模板 ${slots} 岗低于专业常规区间 ${rangeText}：可按任务规模增派视角（不强制补员；复杂 ${complexText}，上限 ${maxText}）。`)
    } else if (slots > high && typeof max === 'number' && slots <= max) {
      lines.push(`模板 ${slots} 岗高于专业常规区间 ${rangeText}，仍在提示词上限 ${max} 内（中性提示）。`)
    } else if (typeof max === 'number' && slots > max) {
      lines.push(`模板 ${slots} 岗超过提示词上限 ${max}（中性提示，非硬限制）。`)
    } else {
      lines.push(`模板 ${slots} 岗在专业常规区间 ${rangeText} 内。`)
    }
  } else if (id === 'swarm') {
    if (slots >= low && slots <= high) {
      lines.push(`模板 ${slots} 岗在标准预算 ${rangeText} 内。`)
    } else if (slots < low) {
      lines.push(`模板 ${slots} 岗低于常规区间 ${rangeText}（中性提示：模板岗位可拆分/复用）。`)
    } else if (typeof max === 'number' && slots > max) {
      lines.push(`模板 ${slots} 岗超过提示词上限 ${max}（中性提示，非硬限制）。`)
    } else if (typeof max === 'number') {
      lines.push(`模板 ${slots} 岗高于常规区间 ${rangeText}，仍在提示词上限 ${max} 内（中性提示）。`)
    }
  } else if (typeof max === 'number' && slots > max) {
    lines.push(`模板 ${slots} 岗超过提示词上限 ${max}（中性提示，非硬限制）。`)
  } else if (slots >= low && slots <= high && (id === '' || id === 'swarm')) {
    lines.push(`模板 ${slots} 岗在标准预算 ${low}–${high} 内。`)
  }
  return lines
}

/** Short neutral hint for the compact summary (never an error tone). */
export interface BudgetHintCapacity {
  readonly running: number
  readonly limit: number
}

export function budgetHint(
  mode: ModeSpec | null,
  preset: string | null,
  slots: number,
  capacity?: BudgetHintCapacity | null,
): string | null {
  const id = mode?.id ?? preset ?? ''
  const max = mode?.budget?.max
  const low = mode?.budget?.default?.[0]
  if (id !== 'swarm-pro') return null
  // Neutral statement only: no "至少 N / 补至" floor. The standard mode has no hint.
  if (typeof low === 'number' && slots < low) {
    const complex = budgetText(mode, 'complex')
    const cap = capacity !== undefined
      && capacity !== null
      && typeof capacity.running === 'number'
      && Number.isFinite(capacity.running)
      && typeof capacity.limit === 'number'
      && Number.isFinite(capacity.limit)
      && capacity.limit > 0
      ? `；Host 并发 ${capacity.running}/${capacity.limit}`
      : ''
    return `专业模式：复杂 ${complex}，上限 ${typeof max === 'number' ? max : '—'}${cap}`
  }
  return null
}

// ---------------------------------------------------------------------------
// Access composition / model composition
// ---------------------------------------------------------------------------

export function percentOf(count: number, total: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(total) || total <= 0) return 0
  return Math.round((count / total) * 100)
}

export interface AccessMixGroup {
  readonly key: AccessKind
  readonly label: string
  readonly count: number
  readonly percent: number
}

export interface AccessMix {
  readonly total: number
  /** W and R are always listed (even at 0); "other" only when present. */
  readonly groups: readonly AccessMixGroup[]
}

const ACCESS_LABELS: Record<AccessKind, string> = {
  write: 'W 写域',
  read: 'R 只读',
  other: '其他',
}

export function accessMix(direction: DirectionSpec): AccessMix {
  const counts = accessCounts(direction)
  const total = counts.write + counts.read + counts.other
  const groups: AccessMixGroup[] = [
    { key: 'write', label: ACCESS_LABELS.write, count: counts.write, percent: percentOf(counts.write, total) },
    { key: 'read', label: ACCESS_LABELS.read, count: counts.read, percent: percentOf(counts.read, total) },
  ]
  if (counts.other > 0) {
    groups.push({ key: 'other', label: ACCESS_LABELS.other, count: counts.other, percent: percentOf(counts.other, total) })
  }
  return { total, groups }
}

/** Visible legend item, e.g. `W 写域 3 · 60%`. */
export function accessMixLegend(group: AccessMixGroup): string {
  return `${group.label} ${group.count} · ${group.percent}%`
}

export function accessMixAriaLabel(mix: AccessMix): string {
  return `读写构成：${mix.groups.map((group) => `${group.label} ${group.count} 席（${group.percent}%）`).join('；')}`
}

export type ModelGroupKey = 'primary' | 'independent' | 'light' | 'other'

export interface ModelMixGroup {
  readonly key: ModelGroupKey
  readonly label: string
  readonly count: number
  readonly percent: number
  /** Original model names bundled into this group (only "other" can hold several). */
  readonly names: readonly string[]
}

export interface ModelMix {
  readonly total: number
  readonly groups: readonly ModelMixGroup[]
}

const FIXED_MODEL_GROUPS = [
  { key: 'primary', label: '主模型', model: '主模型' },
  { key: 'independent', label: '独立模型', model: '独立模型' },
  { key: 'light', label: '轻量', model: '轻量' },
] as const

/**
 * Group roles by model: 主模型 → 独立模型 → 轻量 → 其他. The first three match
 * exactly; every other model name is folded into 其他 while keeping its original name.
 */
export function modelMix(direction: DirectionSpec): ModelMix {
  const counts = new Map<string, number>()
  const order: string[] = []
  let total = 0
  for (const stage of direction.stages) {
    for (const role of stage.roles) {
      const name = typeof role.model === 'string' && role.model !== '' ? role.model : '未声明'
      if (!counts.has(name)) order.push(name)
      counts.set(name, (counts.get(name) ?? 0) + 1)
      total += 1
    }
  }
  const groups: ModelMixGroup[] = []
  for (const fixed of FIXED_MODEL_GROUPS) {
    const count = counts.get(fixed.model) ?? 0
    if (count === 0) continue
    groups.push({
      key: fixed.key,
      label: fixed.label,
      count,
      percent: percentOf(count, total),
      names: [fixed.model],
    })
  }
  const otherNames = order.filter((name) => !FIXED_MODEL_GROUPS.some((fixed) => fixed.model === name))
  if (otherNames.length > 0) {
    const count = otherNames.reduce((sum, name) => sum + (counts.get(name) ?? 0), 0)
    groups.push({
      key: 'other',
      label: '其他',
      count,
      percent: percentOf(count, total),
      names: otherNames,
    })
  }
  return { total, groups }
}

/** Visible legend item, e.g. `主模型 4 · 80%` or `其他 1 · 100%（自定义模型）`. */
export function modelMixLegend(group: ModelMixGroup): string {
  const base = `${group.label} ${group.count} · ${group.percent}%`
  if (group.key === 'other' && group.names.length > 0) return `${base}（${group.names.join('、')}）`
  return base
}

export function modelMixAriaLabel(mix: ModelMix): string {
  const parts = mix.groups.map((group) => (group.key === 'other'
    ? `其他 ${group.count} 席（${group.percent}%：${group.names.join('、')}）`
    : `${group.label} ${group.count} 席（${group.percent}%）`))
  return `模型分布：${parts.join('；')}`
}

// ---------------------------------------------------------------------------
// Budget ruler (plan vs. budget)
// ---------------------------------------------------------------------------

export interface BudgetRulerBand {
  readonly low: number
  readonly high: number
  /** 0..1 position along the shared 0..max axis. */
  readonly start: number
  readonly end: number
}

export type BudgetRulerStatus = 'within' | 'above' | 'below' | 'outside' | 'unknown'

export interface BudgetRulerModel {
  readonly max: number
  readonly slots: number
  readonly regular: BudgetRulerBand | null
  readonly complex: BudgetRulerBand | null
  /** 0..1 marker position; an over-cap plan sits at the right edge. */
  readonly markerPercent: number
  readonly status: BudgetRulerStatus
  /** `true` when the plan exceeds the prompt cap (neutral hint only). */
  readonly overflow: boolean
  readonly hint: string | null
  readonly statusText: string
  readonly texts: {
    readonly plan: string
    readonly regular: string | null
    readonly complex: string | null
    readonly max: string
  }
  readonly ariaLabel: string
}

function bandOf(values: readonly number[] | undefined, max: number): BudgetRulerBand | null {
  if (!Array.isArray(values) || values.length < 2) return null
  const first = values[0]
  const second = values[1]
  if (typeof first !== 'number' || typeof second !== 'number') return null
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null
  const low = Math.min(first, second)
  const high = Math.max(first, second)
  const start = clamp01(low / max)
  const end = clamp01(high / max)
  return { low, high, start, end: Math.max(start, end) }
}

/**
 * Plan seats against the mode budget on a shared 0..max axis. Returns null when the
 * mode has no positive `max` (the ruler is not drawn at all).
 */
export function budgetRulerModel(direction: DirectionSpec, mode: ModeSpec | null, preset: string | null = null): BudgetRulerModel | null {
  const max = mode?.budget?.max
  if (typeof max !== 'number' || !Number.isFinite(max) || max <= 0) return null
  const slots = slotsOf(direction)
  const id = mode?.id ?? preset ?? ''
  const regular = bandOf(mode?.budget?.default, max)
  const complex = bandOf(mode?.budget?.complex, max)
  let status: BudgetRulerStatus = 'unknown'
  if (slots > max) status = 'above'
  else if (regular !== null && slots < regular.low) status = 'below'
  else if (regular !== null && slots > regular.high) status = 'outside'
  else if (regular !== null) status = 'within'

  let hint: string | null = null
  if (slots > max) {
    hint = `计划 ${slots} 席 > 提示词上限 ${max}：提示词建议，非硬限制。`
  } else if (id === 'swarm-pro' && regular !== null && slots < regular.low) {
    // Neutral: no floor / "最低 N / 补至" wording for the professional mode.
    hint = `计划 ${slots} 席低于专业常规区间 ${regular.low}–${regular.high}：可按任务规模增派视角（不强制补员，非硬限制）。`
  } else if (id === 'swarm-pro' && regular !== null && slots > regular.high && slots <= max) {
    hint = `计划 ${slots} 席高于专业常规区间 ${regular.low}–${regular.high}，仍在提示词上限 ${max} 内（中性提示）。`
  } else if (id === 'swarm-pro' && regular !== null) {
    hint = `计划 ${slots} 席落在专业常规区间 ${regular.low}–${regular.high} 内。`
  } else if (id === 'swarm' && regular !== null && slots >= regular.low && slots <= regular.high) {
    hint = `计划 ${slots} 席落在常规区间 ${regular.low}–${regular.high} 内。`
  } else if (id === 'swarm' && regular !== null && slots > regular.high && slots <= max) {
    hint = `计划 ${slots} 席高于常规区间 ${regular.low}–${regular.high}，仍在提示词上限 ${max} 内（中性提示）。`
  } else if (id === 'swarm' && regular !== null && slots < regular.low) {
    hint = `计划 ${slots} 席低于常规区间 ${regular.low}–${regular.high}（中性提示：模板岗位可拆分/复用）。`
  }

  const statusText = status === 'above'
    ? '计划超过上限（中性提示）'
    : status === 'below'
      ? '计划低于常规下限（中性提示）'
      : status === 'within'
        ? '计划在常规区间内'
        : status === 'outside'
          ? '计划不在常规区间内'
          : ''

  const regularText = regular === null ? null : `常规 ${regular.low}–${regular.high}`
  const complexText = complex === null ? null : `复杂 ${complex.low}–${complex.high}`
  const parts = [
    `计划 vs 预算：计划 ${slots} 席`,
    `常规 ${budgetText(mode, 'default')}`,
    `复杂 ${budgetText(mode, 'complex')}`,
    `上限 ${max}`,
  ]
  if (statusText !== '') parts.push(statusText)
  if (hint !== null) parts.push(hint)

  return {
    max,
    slots,
    regular,
    complex,
    markerPercent: clamp01(slots / max),
    status,
    overflow: slots > max,
    hint,
    statusText,
    texts: {
      plan: `计划 ${slots} 席`,
      regular: regularText,
      complex: complexText,
      max: `上限 ${max}`,
    },
    ariaLabel: parts.join('；'),
  }
}

// ---------------------------------------------------------------------------
// Gates / constraint overview
// ---------------------------------------------------------------------------

export interface GateRailItem {
  readonly index: number
  readonly code: string
  readonly text: string
}

export interface GateRailModel {
  readonly count: number
  readonly items: readonly GateRailItem[]
  readonly note: string
  readonly ariaLabel: string
}

export const GATE_NOTE = '仅清单与计数：无阶段/席位归属，不映射阶段流，不显示通过状态。'

/** Gate list + count only: no stage/seat attribution and no pass/block status. */
export function gateRailModel(direction: DirectionSpec): GateRailModel {
  const items: GateRailItem[] = direction.gates.map((text, index) => ({
    index: index + 1,
    code: `G${index + 1}`,
    text,
  }))
  const list = items.length === 0 ? '（无）' : items.map((item) => `${item.code} ${item.text}`).join('；')
  return {
    count: items.length,
    items,
    note: GATE_NOTE,
    ariaLabel: `计划闸门清单：共 ${items.length} 项：${list}；${GATE_NOTE}`,
  }
}

export interface ConstraintOverviewModel {
  readonly gates: {
    readonly count: number
    readonly items: readonly string[]
    readonly value: string
    readonly ariaLabel: string
  }
  readonly verification: {
    readonly level: number
    readonly short: string
    readonly label: string
    readonly value: string
    readonly ariaLabel: string
  }
  readonly write: {
    readonly write: number
    readonly read: number
    readonly other: number
    readonly value: string
    readonly ariaLabel: string
  }
  readonly outputs: {
    readonly count: number
    readonly items: readonly string[]
    readonly value: string
    readonly ariaLabel: string
  }
}

/** Compact 4-cell summary of gates / verification / write scopes / outputs. */
export function constraintOverviewModel(direction: DirectionSpec, mode: ModeSpec | null): ConstraintOverviewModel {
  const counts = accessCounts(direction)
  const level = verificationLevel(mode)
  const short = verificationShort(mode) ?? '—'
  const label = verificationMeterLabel(mode)
  const writeValue = `W${counts.write} · R${counts.read}${counts.other > 0 ? ` · 其他${counts.other}` : ''}`
  const gateCount = direction.gates.length
  const outputCount = direction.outputs.length
  return {
    gates: {
      count: gateCount,
      items: direction.gates,
      value: `${gateCount} 项`,
      ariaLabel: `约束总览 · 计划闸门：${gateCount} 项（仅清单与计数，不映射阶段流）`,
    },
    verification: {
      level,
      short,
      label,
      value: short,
      ariaLabel: `约束总览 · 验收要求：${label}；可选=1 级 / 建议=2 级 / 强制=3 级`,
    },
    write: {
      ...counts,
      value: writeValue,
      ariaLabel: `约束总览 · 写域边界：W 写域 ${counts.write} 席，R 只读 ${counts.read} 席${counts.other > 0 ? `，其他 ${counts.other} 席` : ''}`,
    },
    outputs: {
      count: outputCount,
      items: direction.outputs,
      value: `${outputCount} 项`,
      ariaLabel: `约束总览 · 交付物：${outputCount} 项（编号清单）`,
    },
  }
}

// ---------------------------------------------------------------------------
// SVG text measurement / wrapping and stage-flow layout
// ---------------------------------------------------------------------------

export const STAGE_FLOW_FALLBACK_WIDTH = 440
export const STAGE_FLOW_WIDE_MIN_WIDTH = 400
export const STAGE_FLOW_MAX_WIDE_STAGES = 4
export const STAGE_FLOW_MAX_WIDE_ROLES = 3

const CJK_CHAR = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/u
const NARROW_CHARS = new Set([...'ilI|!.,:;\'"'])
const SLIM_CHARS = new Set([...'ftr-*/()[]'])
const WIDE_CHARS = new Set([...'mwMW'])
const BREAK_SPACE = /\s/u
const BREAK_SYMBOLS = new Set([...'/\\-*·,;:、，；：()[]（）'])

/** Conservative glyph advance for the UI sans / mono stacks at a given font size. */
export function estimateTextWidth(text: string, fontSize: number, mono = false): number {
  let total = 0
  for (const char of text) {
    if (CJK_CHAR.test(char)) total += fontSize
    else if (mono) total += fontSize * 0.6
    else if (BREAK_SPACE.test(char)) total += fontSize * 0.3
    else if (NARROW_CHARS.has(char)) total += fontSize * 0.3
    else if (SLIM_CHARS.has(char)) total += fontSize * 0.38
    else if (WIDE_CHARS.has(char)) total += fontSize * 0.86
    else if (char >= '0' && char <= '9') total += fontSize * 0.58
    else if (char >= 'A' && char <= 'Z') total += fontSize * 0.68
    else if (char >= 'a' && char <= 'z') total += fontSize * 0.55
    else total += fontSize * 0.6
  }
  return total
}

export interface WrapSvgTextOptions {
  readonly mono?: boolean
}

/**
 * Wrap text to a pixel width for SVG `<tspan>`s. Never clips: long tokens are split
 * by code point, spaces and common separators are preferred as break points, and a
 * single line that fits is returned verbatim.
 */
export function wrapSvgText(text: string, maxWidth: number, fontSize: number = TYPE.meta.fontSize, options: WrapSvgTextOptions = {}): string[] {
  const source = typeof text === 'string' ? text : ''
  if (source === '') return ['']
  const limit = Number.isFinite(maxWidth) && maxWidth > 0 ? maxWidth : source.length * fontSize
  const mono = options.mono === true
  if (!source.includes('\n') && estimateTextWidth(source, fontSize, mono) <= limit) return [source]

  const lines: string[] = []
  const paragraphs = source.split('\n')
  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      lines.push('')
      continue
    }
    let line = ''
    let spaceBreak = 0
    const width = (value: string): number => estimateTextWidth(value, fontSize, mono)
    const noteChar = (char: string): void => {
      if (BREAK_SPACE.test(char)) spaceBreak = line.length
    }
    // Last separator (`-`, `/`, `·`, …) in the line; prefer one that leaves at least two
    // characters on the next line so an id like `build-impl-a` splits as `build-` / `impl-a`.
    const pickSeparator = (value: string): number => {
      let last = 0
      let balanced = 0
      for (let i = 0; i < value.length; i += 1) {
        if (!BREAK_SYMBOLS.has(value[i] ?? '')) continue
        last = i + 1
        if (value.length - (i + 1) >= 2) balanced = i + 1
      }
      return balanced > 0 ? balanced : last
    }
    const pushHead = (): void => {
      let cut = line.length
      // Prefer a break after a separator (`-`, `/`, `·`, …) inside a word; otherwise only
      // take a space break when it does not leave a nearly empty first line.
      const separatorCut = pickSeparator(line)
      if (separatorCut > 0 && separatorCut < line.length) cut = separatorCut
      else if (spaceBreak > 0 && spaceBreak < line.length && width(line.slice(0, spaceBreak)) >= limit * 0.35) cut = spaceBreak
      const head = line.slice(0, cut).replace(/\s+$/u, '')
      const tail = line.slice(cut).replace(/^\s+/u, '')
      if (head !== '') lines.push(head)
      line = tail
      // Recompute the last space break opportunity in the carried tail.
      spaceBreak = 0
      for (let i = 0; i < line.length; i += 1) {
        if (BREAK_SPACE.test(line[i] ?? '')) spaceBreak = i + 1
      }
    }
    for (const char of paragraph) {
      if (line !== '' && width(line + char) > limit) pushHead()
      line += char
      noteChar(char)
    }
    if (line !== '') {
      const trimmed = line.replace(/\s+$/u, '')
      if (trimmed !== '') lines.push(trimmed)
    }
  }
  return lines.length === 0 ? [''] : lines
}

export type StageFlowLayoutKind = 'wide' | 'narrow'
export type StageFlowColor = 'text' | 'muted' | 'accent'
export type StageFlowRunRole =
  | 'stage-number'
  | 'stage-name'
  | 'parallel'
  | 'name'
  | 'access'
  | 'model'
  | 'seat'
  | 'binding'
  | 'unbound'
  | 'source'

export interface StageFlowTextRun {
  readonly text: string
  readonly x: number
  readonly top: number
  readonly fontSize: number
  readonly fontWeight: number
  readonly color: StageFlowColor
  readonly role: StageFlowRunRole
  readonly anchor?: 'start' | 'middle' | 'end'
  readonly mono?: boolean
}

export interface StageFlowNodeLines {
  readonly name: readonly string[]
  readonly access: readonly string[]
  readonly model: readonly string[]
  readonly seatId: readonly string[]
  readonly binding: readonly string[]
  readonly source: string | null
}

export interface StageFlowNodeLayout {
  readonly key: string
  readonly stageIndex: number
  readonly roleName: string
  readonly seatId?: string
  readonly accessKind: AccessKind
  readonly accessText: string
  readonly bound: boolean
  readonly agentName?: string
  readonly sourceLabel?: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly lines: StageFlowNodeLines
  readonly runs: readonly StageFlowTextRun[]
  readonly sourceBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null
}

export interface StageFlowStageLayout {
  readonly index: number
  readonly number: string
  readonly name: string
  readonly parallel: number
  readonly accessSummary: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** Wide layout: the stage column background. Narrow layout: null. */
  readonly column: { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly rx: number } | null
  /** Narrow layout: stage header band background. Wide layout: null. */
  readonly band: { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly rx: number } | null
  readonly dot: { readonly cx: number; readonly cy: number; readonly r: number } | null
  readonly runs: readonly StageFlowTextRun[]
}

export type StageConnectorKind = 'fanOut' | 'merge' | 'direct' | 'bus'

export interface StageFlowConnectorLayout {
  readonly from: number
  readonly to: number
  readonly fromCount: number
  readonly toCount: number
  readonly kind: StageConnectorKind
  /** Human wording, e.g. `扇出（1→2）`. */
  readonly label: string
  readonly paths: readonly string[]
  readonly arrows: readonly { readonly x: number; readonly y: number; readonly direction: 'right' | 'down' }[]
  readonly bus: { readonly x: number; readonly y1: number; readonly y2: number } | null
}

export interface StageFlowLayout {
  readonly layout: StageFlowLayoutKind
  readonly width: number
  readonly height: number
  readonly label: string
  readonly stages: readonly StageFlowStageLayout[]
  readonly nodes: readonly StageFlowNodeLayout[]
  readonly connectors: readonly StageFlowConnectorLayout[]
  readonly rails: readonly { readonly x: number; readonly y1: number; readonly y2: number }[]
}

/** Wide layout only when there is room and the plan is simple enough. */
export function chooseStageFlowLayout(direction: DirectionSpec, width: number, fallback = STAGE_FLOW_FALLBACK_WIDTH): StageFlowLayoutKind {
  const available = Number.isFinite(width) && width > 0 ? width : fallback
  const stages = direction.stages.length
  const widest = direction.stages.reduce((max, stage) => Math.max(max, stage.roles.length), 0)
  if (available >= STAGE_FLOW_WIDE_MIN_WIDTH && stages > 0 && stages <= STAGE_FLOW_MAX_WIDE_STAGES && widest <= STAGE_FLOW_MAX_WIDE_ROLES) {
    return 'wide'
  }
  return 'narrow'
}

export function flowConnectorKind(prevCount: number, nextCount: number): StageConnectorKind {
  if (prevCount === 1 && nextCount > 1) return 'fanOut'
  if (prevCount > 1 && nextCount === 1) return 'merge'
  if (prevCount === nextCount) return 'direct'
  return 'bus'
}

/** Meaning of a stage connector; fan-out and merge are derived from stage widths. */
export function connectorLabel(kind: StageConnectorKind, prevCount: number, nextCount: number): string {
  if (kind === 'fanOut') return `扇出（1→${nextCount}）`
  if (kind === 'merge') return `汇流（${prevCount}→1）`
  if (kind === 'direct') return prevCount === 1 ? '直连（1→1）' : `直连（同宽逐席对连，${prevCount}→${nextCount}）`
  return `并行总线（${prevCount}→${nextCount} 分支/汇流）`
}

function bindingMaps(direction: DirectionSpec, assignments: readonly SeatAssignment[]): Map<string, SeatAssignment> {
  const planned = new Set(plannedSeats(direction).map((seat) => seat.seatId))
  const bySeat = new Map<string, SeatAssignment>()
  for (const assignment of assignments) {
    if (typeof assignment.seatId !== 'string' || assignment.seatId === '') continue
    if (typeof assignment.agentId !== 'string' || assignment.agentId === '') continue
    if (!planned.has(assignment.seatId)) continue
    if (!bySeat.has(assignment.seatId)) bySeat.set(assignment.seatId, assignment)
  }
  return bySeat
}

/** Complete accessible description of the stage flow (stages, seats, R/W, bindings, links). */
export function stageFlowAriaLabel(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
  kind: StageFlowLayoutKind = 'wide',
): string {
  const bySeat = bindingMaps(direction, assignments)
  let total = 0
  const stageParts: string[] = []
  direction.stages.forEach((stage, index) => {
    total += stage.roles.length
    const seatParts = stage.roles.map((role) => {
      const access = accessOf(role.write)
      const seatId = seatIdOf(role)
      const assignment = seatId === undefined ? undefined : bySeat.get(seatId)
      const binding = assignment === undefined
        ? '未归位'
        : `已归位${assignment.agentName === '' ? '' : ` · ${assignment.agentName}`}，${sourceLabel(assignment.source)}`
      const idPart = seatId === undefined ? '' : `席位 ${seatId}，`
      return `${role.name}（${idPart}${access.text}，${binding}）`
    }).join('、')
    const accessSummary = stageAccessSummary(stage)
    const summary = accessSummary === '' ? '' : `，${accessSummary}`
    stageParts.push(`${pad2(index + 1)} ${stage.name}（并行宽 ${stage.roles.length}${summary}）：${seatParts}`)
  })
  const connections: string[] = []
  for (let index = 0; index + 1 < direction.stages.length; index += 1) {
    const prev = direction.stages[index]?.roles.length ?? 0
    const next = direction.stages[index + 1]?.roles.length ?? 0
    connections.push(`${pad2(index + 1)}→${pad2(index + 2)} ${connectorLabel(flowConnectorKind(prev, next), prev, next)}`)
  }
  const head = `阶段流（${kind === 'wide' ? '宽布局' : '窄布局'}）：共 ${direction.stages.length} 阶段 ${total} 席`
  const body = stageParts.length === 0 ? '' : `；${stageParts.join('；')}`
  const links = connections.length === 0 ? '' : `；阶段连接：${connections.join('；')}`
  return `${head}${body}${links}。`
}

interface NodeContent {
  readonly lines: StageFlowNodeLines
  readonly runs: StageFlowTextRun[]
  readonly height: number
  readonly sourceBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null
  readonly access: Access
  readonly seatId?: string
  readonly bound: boolean
  readonly agentName?: string
  readonly sourceLabel?: string
}

// Node padding and the wide gap are tuned so the widest 12px metadata line
// (`已归位 · 实现甲`, 86.4px) stays on one line at the 440px fallback width:
// (440 − 3×10) / 4 − 4 − 2×5 = 88.5px inner. Narrow layouts are wider still.
const NODE_PAD_X = 5
const NODE_PAD_Y = 7
const NODE_GAP = 6
const STAGE_PAD_X = 2
const STAGE_PAD_Y = 6
const WIDE_GAP = 10
const RAIL_X = 14
const RAIL_DOT_R = 11
const NARROW_CONTENT_LEFT = 36
const NARROW_GAP = 22

function nodeContent(role: RoleSpec, assignment: SeatAssignment | undefined, width: number): NodeContent {
  const inner = Math.max(24, width - NODE_PAD_X * 2)
  const access = accessOf(role.write)
  const seatId = seatIdOf(role)
  const runs: StageFlowTextRun[] = []
  let top = NODE_PAD_Y
  const pushLines = (
    lines: readonly string[],
    meta: { fontSize: number; fontWeight: number; color: StageFlowColor; role: StageFlowRunRole; lineHeight: number; mono?: boolean; gapAfter: number },
  ): void => {
    for (const line of lines) {
      runs.push({
        text: line,
        x: NODE_PAD_X,
        top,
        fontSize: meta.fontSize,
        fontWeight: meta.fontWeight,
        color: meta.color,
        role: meta.role,
        ...meta.mono === true ? { mono: true } : {},
      })
      top += meta.lineHeight
    }
    top += meta.gapAfter
  }
  const nameLines = wrapSvgText(role.name, inner, SVG_NODE_NAME.fontSize)
  pushLines(nameLines, { ...SVG_NODE_NAME, color: 'text', role: 'name', lineHeight: SVG_STEP.name, gapAfter: 3 })
  const accessLines = wrapSvgText(access.text, inner, SVG_FIELD.fontSize)
  pushLines(accessLines, {
    ...SVG_FIELD,
    color: access.kind === 'write' ? 'text' : 'muted',
    role: 'access',
    lineHeight: SVG_STEP.meta,
    gapAfter: 2,
  })
  const modelLines = wrapSvgText(`${role.model} · ${role.effort}`, inner, SVG_META.fontSize)
  pushLines(modelLines, { ...SVG_META, color: 'muted', role: 'model', lineHeight: SVG_STEP.meta, gapAfter: 2 })
  const seatIdLines = seatId === undefined ? [] : wrapSvgText(seatId, inner, SVG_FIELD.fontSize, { mono: true })
  if (seatIdLines.length > 0) {
    pushLines(seatIdLines, { ...SVG_FIELD, color: 'muted', role: 'seat', lineHeight: SVG_STEP.meta, gapAfter: 3, mono: true })
  }
  let bindingLines: string[]
  let source: string | null = null
  let sourceBox: NodeContent['sourceBox'] = null
  if (assignment === undefined) {
    bindingLines = ['未归位']
    pushLines(bindingLines, { ...SVG_FIELD, color: 'muted', role: 'unbound', lineHeight: SVG_STEP.meta, gapAfter: 0 })
  } else {
    bindingLines = wrapSvgText(assignment.agentName === '' ? '已归位' : `已归位 · ${assignment.agentName}`, inner, SVG_LABEL.fontSize)
    pushLines(bindingLines, { ...SVG_LABEL, color: 'accent', role: 'binding', lineHeight: SVG_STEP.meta, gapAfter: 2 })
    source = sourceLabel(assignment.source)
    const chipWidth = Math.min(inner, estimateTextWidth(source, SVG_FIELD.fontSize) + 10)
    sourceBox = { x: NODE_PAD_X, y: top, width: chipWidth, height: SVG_STEP.sourceChip }
    runs.push({ text: source, x: NODE_PAD_X + 5, top: top + 3, ...SVG_FIELD, color: 'muted', role: 'source' })
    top += SVG_STEP.sourceChip
  }
  return {
    lines: { name: nameLines, access: accessLines, model: modelLines, seatId: seatIdLines, binding: bindingLines, source },
    runs,
    height: top + NODE_PAD_Y,
    sourceBox,
    access,
    ...seatId === undefined ? {} : { seatId },
    bound: assignment !== undefined,
    ...assignment === undefined ? {} : { agentName: assignment.agentName, sourceLabel: sourceLabel(assignment.source) },
  }
}

function placeNode(
  role: RoleSpec,
  assignment: SeatAssignment | undefined,
  stageIndex: number,
  x: number,
  y: number,
  width: number,
): StageFlowNodeLayout {
  const content = nodeContent(role, assignment, width)
  const runs = content.runs.map((run) => ({ ...run, x: run.x + x, top: run.top + y }))
  const sourceBox = content.sourceBox === null
    ? null
    : { ...content.sourceBox, x: content.sourceBox.x + x, y: content.sourceBox.y + y }
  return {
    key: `${stageIndex}:${content.seatId ?? role.name}`,
    stageIndex,
    roleName: role.name,
    ...content.seatId === undefined ? {} : { seatId: content.seatId },
    accessKind: content.access.kind,
    accessText: content.access.text,
    bound: content.bound,
    ...content.agentName === undefined ? {} : { agentName: content.agentName },
    ...content.sourceLabel === undefined ? {} : { sourceLabel: content.sourceLabel },
    x,
    y,
    width,
    height: content.height,
    lines: content.lines,
    runs,
    sourceBox,
  }
}

interface PlacedNode extends StageFlowNodeLayout {
  readonly role: RoleSpec
}

function buildWide(direction: DirectionSpec, bySeat: Map<string, SeatAssignment>, width: number): {
  stages: StageFlowStageLayout[]
  nodes: StageFlowNodeLayout[]
  connectors: StageFlowConnectorLayout[]
  height: number
} {
  const count = direction.stages.length
  const colWidth = (width - WIDE_GAP * (count - 1)) / count
  const nodeWidth = colWidth - STAGE_PAD_X * 2
  const inner = Math.max(24, nodeWidth - NODE_PAD_X * 2)
  const stageTop = 2
  const built: Array<{ stage: StageFlowStageLayout; nodes: PlacedNode[]; bottom: number }> = []
  for (let index = 0; index < count; index += 1) {
    const stage = direction.stages[index] as StageSpec
    const stageX = index * (colWidth + WIDE_GAP)
    const nodeX = stageX + STAGE_PAD_X
    const textX = nodeX + NODE_PAD_X
    const headerRight = stageX + colWidth - STAGE_PAD_X - NODE_PAD_X
    const numberRun: StageFlowTextRun = {
      text: pad2(index + 1),
      x: textX,
      top: stageTop + STAGE_PAD_Y + 2,
      ...SVG_LABEL,
      color: 'accent',
      role: 'stage-number',
      mono: true,
    }
    const parallelRun: StageFlowTextRun = {
      text: `×${stage.roles.length}`,
      x: headerRight,
      top: stageTop + STAGE_PAD_Y + 2,
      ...SVG_LABEL,
      color: stageHasWrite(stage) ? 'text' : 'muted',
      role: 'parallel',
      anchor: 'end',
      mono: true,
    }
    const nameLines = wrapSvgText(stage.name, inner, SVG_STAGE_NAME.fontSize)
    const nameRuns: StageFlowTextRun[] = []
    let nameTop = stageTop + STAGE_PAD_Y + 18
    for (const line of nameLines) {
      nameRuns.push({
        text: line,
        x: textX,
        top: nameTop,
        ...SVG_STAGE_NAME,
        color: 'text',
        role: 'stage-name',
      })
      nameTop += SVG_STEP.stageName
    }
    const headerRuns: StageFlowTextRun[] = [numberRun, parallelRun, ...nameRuns]
    let cursorY = Math.max(nameTop, stageTop + STAGE_PAD_Y + 34) + 2
    const nodes: PlacedNode[] = []
    for (const role of stage.roles) {
      const seatId = seatIdOf(role)
      const assignment = seatId === undefined ? undefined : bySeat.get(seatId)
      const node = placeNode(role, assignment, index, nodeX, cursorY, nodeWidth)
      nodes.push({ ...node, role })
      cursorY = node.y + node.height + NODE_GAP
    }
    const contentBottom = cursorY - NODE_GAP + STAGE_PAD_Y
    built.push({
      stage: {
        index,
        number: pad2(index + 1),
        name: stage.name,
        parallel: stage.roles.length,
        accessSummary: stageAccessSummary(stage),
        x: stageX,
        y: stageTop,
        width: colWidth,
        height: contentBottom - stageTop,
        column: null,
        band: null,
        dot: null,
        runs: headerRuns,
      },
      nodes,
      bottom: contentBottom,
    })
  }
  const maxBottom = built.reduce((max, entry) => Math.max(max, entry.bottom), stageTop)
  const stageHeight = maxBottom - stageTop
  const stages: StageFlowStageLayout[] = []
  const nodes: StageFlowNodeLayout[] = []
  for (const entry of built) {
    stages.push({
      ...entry.stage,
      height: stageHeight,
      column: { x: entry.stage.x, y: stageTop, width: entry.stage.width, height: stageHeight, rx: 8 },
    })
    nodes.push(...entry.nodes)
  }
  const connectors: StageFlowConnectorLayout[] = []
  for (let index = 0; index + 1 < count; index += 1) {
    const prevNodes = built[index]?.nodes ?? []
    const nextNodes = built[index + 1]?.nodes ?? []
    const prevStage = built[index]?.stage
    const nextStage = built[index + 1]?.stage
    if (prevNodes.length === 0 || nextNodes.length === 0 || prevStage === undefined || nextStage === undefined) continue
    const kind = flowConnectorKind(prevNodes.length, nextNodes.length)
    const busX = (prevStage.x + prevStage.width + nextStage.x) / 2
    const sources = prevNodes.map((node) => ({ x: node.x + node.width, y: node.y + node.height / 2 }))
    const targets = nextNodes.map((node) => ({ x: node.x, y: node.y + node.height / 2 }))
    const paths: string[] = []
    const arrows: { x: number; y: number; direction: 'right' | 'down' }[] = []
    const ys = [...sources.map((point) => point.y), ...targets.map((point) => point.y)]
    const yMin = Math.min(...ys)
    const yMax = Math.max(...ys)
    if (kind === 'direct' && sources.length === 1 && targets.length === 1) {
      const source = sources[0] as { x: number; y: number }
      const target = targets[0] as { x: number; y: number }
      paths.push(`M ${source.x} ${source.y} H ${busX} V ${target.y} H ${target.x}`)
      arrows.push({ x: target.x, y: target.y, direction: 'right' })
    } else if (kind === 'direct') {
      targets.forEach((target, i) => {
        const source = sources[Math.min(i, sources.length - 1)] as { x: number; y: number }
        paths.push(`M ${source.x} ${source.y} H ${busX} V ${target.y} H ${target.x}`)
        arrows.push({ x: target.x, y: target.y, direction: 'right' })
      })
    } else {
      if (kind === 'fanOut') {
        const source = sources[0] as { x: number; y: number }
        paths.push(`M ${source.x} ${source.y} H ${busX}`)
      } else {
        for (const source of sources) paths.push(`M ${source.x} ${source.y} H ${busX}`)
      }
      paths.push(`M ${busX} ${yMin} V ${yMax}`)
      for (const target of targets) {
        paths.push(`M ${busX} ${target.y} H ${target.x}`)
        arrows.push({ x: target.x, y: target.y, direction: 'right' })
      }
    }
    connectors.push({
      from: index,
      to: index + 1,
      fromCount: sources.length,
      toCount: targets.length,
      kind,
      label: connectorLabel(kind, sources.length, targets.length),
      paths,
      arrows,
      bus: { x: busX, y1: yMin, y2: yMax },
    })
  }
  return { stages, nodes, connectors, height: stageTop + stageHeight + 2 }
}

function buildNarrow(direction: DirectionSpec, bySeat: Map<string, SeatAssignment>, width: number): {
  stages: StageFlowStageLayout[]
  nodes: StageFlowNodeLayout[]
  connectors: StageFlowConnectorLayout[]
  rails: { x: number; y1: number; y2: number }[]
  height: number
} {
  const count = direction.stages.length
  const contentLeft = NARROW_CONTENT_LEFT
  const contentRight = width - 4
  const contentWidth = Math.max(80, contentRight - contentLeft)
  const columns = contentWidth >= 280 ? 2 : 1
  const nodeGap = 8
  const nodeWidth = (contentWidth - nodeGap * (columns - 1)) / columns
  const stages: StageFlowStageLayout[] = []
  const nodes: StageFlowNodeLayout[] = []
  const stageNodes: PlacedNode[][] = []
  let stageTop = 3
  for (let index = 0; index < count; index += 1) {
    const stage = direction.stages[index] as StageSpec
    const parallelRun: StageFlowTextRun = {
      text: `×${stage.roles.length}`,
      x: contentRight - 8,
      top: stageTop + 5,
      ...SVG_LABEL,
      color: stageHasWrite(stage) ? 'text' : 'muted',
      role: 'parallel',
      anchor: 'end',
      mono: true,
    }
    const nameMaxWidth = Math.max(48, contentWidth - 16 - 26)
    const nameLines = wrapSvgText(stage.name, nameMaxWidth, SVG_STAGE_NAME.fontSize)
    const nameRuns: StageFlowTextRun[] = []
    let nameTop = stageTop + 5
    for (const line of nameLines) {
      nameRuns.push({
        text: line,
        x: contentLeft + 8,
        top: nameTop,
        ...SVG_STAGE_NAME,
        color: 'text',
        role: 'stage-name',
      })
      nameTop += SVG_STEP.stageName
    }
    const bandHeight = Math.max(22, nameLines.length * SVG_STEP.stageName + 8)
    const dotCy = stageTop + 11
    const numberRun: StageFlowTextRun = {
      text: pad2(index + 1),
      x: RAIL_X,
      top: dotCy - 6,
      ...SVG_LABEL,
      color: 'accent',
      role: 'stage-number',
      anchor: 'middle',
      mono: true,
    }
    let rowTop = stageTop + bandHeight + 6
    const placed: PlacedNode[] = []
    for (let start = 0; start < stage.roles.length; start += columns) {
      const rowRoles = stage.roles.slice(start, start + columns)
      const contents = rowRoles.map((role) => {
        const seatId = seatIdOf(role)
        const assignment = seatId === undefined ? undefined : bySeat.get(seatId)
        return { role, assignment, content: nodeContent(role, assignment, nodeWidth) }
      })
      const rowHeight = contents.reduce((max, item) => Math.max(max, item.content.height), 0)
      contents.forEach((item, column) => {
        const x = contentLeft + column * (nodeWidth + nodeGap)
        const node = placeNode(item.role, item.assignment, index, x, rowTop, nodeWidth)
        placed.push({ ...node, role: item.role })
      })
      rowTop += rowHeight + NODE_GAP
    }
    const stageHeight = rowTop - NODE_GAP - stageTop
    const runs = [numberRun, ...nameRuns, parallelRun]
    const band = { x: contentLeft, y: stageTop, width: contentWidth, height: bandHeight, rx: 8 }
    const dot = { cx: RAIL_X, cy: dotCy, r: RAIL_DOT_R }
    stages.push({
      index,
      number: pad2(index + 1),
      name: stage.name,
      parallel: stage.roles.length,
      accessSummary: stageAccessSummary(stage),
      x: contentLeft,
      y: stageTop,
      width: contentWidth,
      height: stageHeight,
      column: null,
      band,
      dot,
      runs,
    })
    nodes.push(...placed)
    stageNodes.push(placed)
    stageTop = stageTop + stageHeight + NARROW_GAP
  }
  const rails: { x: number; y1: number; y2: number }[] = []
  for (let index = 0; index + 1 < stages.length; index += 1) {
    const current = stages[index]
    const next = stages[index + 1]
    if (current?.dot === null || next?.dot === null || current === undefined || next === undefined) continue
    rails.push({ x: RAIL_X, y1: current.dot.cy + current.dot.r, y2: next.dot.cy - next.dot.r })
  }
  const connectors: StageFlowConnectorLayout[] = []
  for (let index = 0; index + 1 < count; index += 1) {
    const prevNodes = stageNodes[index] ?? []
    const nextNodes = stageNodes[index + 1] ?? []
    const prevStage = stages[index]
    const nextStage = stages[index + 1]
    if (prevNodes.length === 0 || nextNodes.length === 0 || prevStage === undefined || nextStage === undefined) continue
    const kind = flowConnectorKind(prevNodes.length, nextNodes.length)
    const busY = (prevStage.y + prevStage.height + nextStage.y) / 2
    const sources = prevNodes.map((node) => ({ x: node.x + node.width / 2, y: node.y + node.height }))
    const targets = nextNodes.map((node) => ({ x: node.x + node.width / 2, y: node.y }))
    const paths: string[] = []
    const arrows: { x: number; y: number; direction: 'right' | 'down' }[] = []
    const xs = [...sources.map((point) => point.x), ...targets.map((point) => point.x)]
    const xMin = Math.min(...xs)
    const xMax = Math.max(...xs)
    if (kind === 'direct' && sources.length === 1 && targets.length === 1) {
      const source = sources[0] as { x: number; y: number }
      const target = targets[0] as { x: number; y: number }
      if (Math.abs(source.x - target.x) < 0.5) paths.push(`M ${source.x} ${source.y} V ${target.y}`)
      else paths.push(`M ${source.x} ${source.y} V ${busY} H ${target.x} V ${target.y}`)
      arrows.push({ x: target.x, y: target.y, direction: 'down' })
    } else if (kind === 'direct') {
      targets.forEach((target, i) => {
        const source = sources[Math.min(i, sources.length - 1)] as { x: number; y: number }
        if (Math.abs(source.x - target.x) < 0.5) paths.push(`M ${source.x} ${source.y} V ${target.y}`)
        else paths.push(`M ${source.x} ${source.y} V ${busY} H ${target.x} V ${target.y}`)
        arrows.push({ x: target.x, y: target.y, direction: 'down' })
      })
    } else {
      if (kind === 'fanOut') {
        const source = sources[0] as { x: number; y: number }
        paths.push(`M ${source.x} ${source.y} V ${busY}`)
      } else {
        for (const source of sources) paths.push(`M ${source.x} ${source.y} V ${busY}`)
      }
      paths.push(`M ${xMin} ${busY} H ${xMax}`)
      for (const target of targets) {
        paths.push(`M ${target.x} ${busY} V ${target.y}`)
        arrows.push({ x: target.x, y: target.y, direction: 'down' })
      }
    }
    connectors.push({
      from: index,
      to: index + 1,
      fromCount: sources.length,
      toCount: targets.length,
      kind,
      label: connectorLabel(kind, sources.length, targets.length),
      paths,
      arrows,
      bus: null,
    })
  }
  const last = stages[stages.length - 1]
  const height = last === undefined ? 0 : last.y + last.height + 4
  return { stages, nodes, connectors, rails, height }
}

/**
 * Lay out the SVG stage flow for a width. Wide layout needs ≥400px, ≤4 stages and ≤3
 * roles per stage; everything else uses the vertical rail layout. Returns null when
 * the direction has no stages (nothing is drawn).
 */
export function stageFlowLayout(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
  width: number,
): StageFlowLayout | null {
  if (direction.stages.length === 0) return null
  const available = Number.isFinite(width) && width > 0 ? Math.floor(width) : STAGE_FLOW_FALLBACK_WIDTH
  const safeWidth = Math.max(160, available)
  const kind = chooseStageFlowLayout(direction, safeWidth)
  const bySeat = bindingMaps(direction, assignments)
  const label = stageFlowAriaLabel(direction, assignments, kind)
  if (kind === 'wide') {
    const built = buildWide(direction, bySeat, safeWidth)
    return {
      layout: 'wide',
      width: safeWidth,
      height: built.height,
      label,
      stages: built.stages,
      nodes: built.nodes,
      connectors: built.connectors,
      rails: [],
    }
  }
  const built = buildNarrow(direction, bySeat, safeWidth)
  return {
    layout: 'narrow',
    width: safeWidth,
    height: built.height,
    label,
    stages: built.stages,
    nodes: built.nodes,
    connectors: built.connectors,
    rails: built.rails,
  }
}
