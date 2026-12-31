/** `/swarm` command: inspect or switch the current conversation's formation. */
import type { DirectionSpec, ModeSpec } from '../shared'
import { findDirection, findMode, isSwarmPreset } from '../shared'
import type { FormationStore } from './store'

export interface CommandResult {
  readonly kind: 'success' | 'error'
  readonly text: string
}

export interface SwarmCommand {
  readonly name: string
  readonly description: string
  readonly input: { readonly hint: string }
  handler(invocation: { readonly agent?: { readonly id?: string }, readonly rawInput: string }): Promise<CommandResult>
}

export interface SwarmCommandOptions {
  readonly presetOf?: (sessionId: string) => string | null
  readonly originOf?: (sessionId: string) => string | undefined
}

const USAGE = [
  '蜂群编队命令：',
  '  /swarm                         查看当前模式、方向与阵型摘要',
  '  /swarm list                    列出可用的六个方向',
  '  /swarm direction <id>          切换当前会话的方向（只影响后续步骤）',
  '  /swarm help                    显示这段说明',
  '',
  '方向 id：research / build / review / ops / strategy / independent。',
  '模式（swarm / swarm-pro）在新建会话时选定，不能在这个命令里热切换。',
].join('\n')

function directionLine(direction: DirectionSpec): string {
  return `${direction.id.padEnd(11)} ${direction.name} — ${direction.formation}`
}

/** Build the command definition. */
export function createSwarmCommand(
  store: FormationStore,
  directions: readonly DirectionSpec[],
  modes: readonly ModeSpec[],
  options: SwarmCommandOptions = {},
): SwarmCommand {
  return {
    name: 'swarm',
    description: 'Inspect or switch the current swarm formation direction',
    input: { hint: 'status | list | direction <id> | help' },
    async handler(invocation): Promise<CommandResult> {
      const sessionId = invocation.agent?.id
      if (typeof sessionId !== 'string' || sessionId === '') {
        return { kind: 'error', text: '蜂群编队需要会话上下文：请在对话里使用 /swarm。' }
      }
      const preset = options.presetOf?.(sessionId) ?? null
      const request = invocation.rawInput.trim()
      const parts = request.split(/\s+/u).filter(Boolean)
      const sub = (parts[0] ?? '').toLowerCase()
      if (sub === 'help') return { kind: 'success', text: USAGE }
      if (sub === 'list') {
        return {
          kind: 'success',
          text: ['可用方向：', ...directions.map((direction) => `  ${directionLine(direction)}`)].join('\n'),
        }
      }
      if (sub === 'direction') {
        const origin = options.originOf?.(sessionId)
        if (origin === 'subagent' || origin === 'side') {
          return { kind: 'error', text: '蜂群方向只在主会话中有效；子代理或侧会话请遵循主理人的简报。' }
        }
        if (!isSwarmPreset(preset)) {
          return { kind: 'error', text: `当前会话不是蜂群模式${preset === null ? '' : `（${preset}）`}，不能设置蜂群方向。` }
        }
        const id = parts[1] ?? ''
        const direction = findDirection(directions, id)
        if (direction === null) {
          return { kind: 'error', text: `未知方向「${id || '(空)'}」。用 /swarm list 查看，或 /swarm direction research。` }
        }
        const stored = await store.write(sessionId, direction.id, 'user')
        return {
          kind: 'success',
          text: [
            `已选择蜂群方向：${direction.name}（${direction.id}）`,
            `阵型：${direction.formation}`,
            `计划闸门（提示词要求）：${direction.gates.join('、')}`,
            '只影响本会话后续模型步骤；已有子代理不会自动取消或重启。',
            `写入时间：${stored.updatedAt}`,
          ].join('\n'),
        }
      }
      if (sub === 'status' || sub === 'show' || sub === '') {
        const mode = findMode(modes, preset)
        const state = await store.read(sessionId)
        const direction = findDirection(directions, state?.direction)
        const lines = [
          `当前模式：${mode?.name ?? preset ?? '(未知)'}${isSwarmPreset(preset) ? '' : '（不是蜂群模式）'}`,
          direction === null
            ? '当前方向：未选择（让主理人调用 swarm_form，或运行 /swarm direction <id>）'
            : `当前方向：${direction.name}（${direction.id}）· ${direction.formation}`,
        ]
        if (direction !== null) {
          lines.push(`计划闸门（提示词要求）：${direction.gates.join('、')}`)
          lines.push(`写域：${direction.writeScopes.join('；')}`)
          lines.push(`席位：${direction.stages.flatMap((stage) => stage.roles.map((role) => {
            const seat = typeof role.id === 'string' && role.id !== '' ? `${role.id}，` : ''
            return `${role.name}(${seat}${role.model}/${role.effort})`
          })).join('、')}`)
        }
        if (state !== null) lines.push(`更新：${state.updatedAt} · ${state.source}`)
        return { kind: 'success', text: lines.join('\n') }
      }
      return { kind: 'error', text: `未知子命令「${sub}」。\n${USAGE}` }
    },
  }
}
