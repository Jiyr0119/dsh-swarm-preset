import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FormationStore, defaultFormationDir, formationStem } from '../src/host/store'
import { loadDirections, loadModes } from '../src/host/data'
import {
  SWARM_FORM_PLAYBOOK_NOTE,
  createSwarmFormTool,
  createSwarmReceiptTool,
  createSwarmSeatTool,
} from '../src/host/tools'
import { createSwarmCommand } from '../src/host/command'
import { createSwarmPromptSections, isSwarmRootSession, presetOfSession, usagePrompt } from '../src/host/prompt'
import { SwarmFormationService, collectRuntime } from '../src/host/remote'
import {
  ROOT_CATALOG_PROJECTION_KEYS,
  SEAT_PROJECTION_KEYS,
  collectAgentRuntime,
  collectSeatRuntime,
} from '../src/host/seat-runtime'
import {
  MAX_AGENT_NODES,
  MAX_RECEIPT_ACCEPTANCE,
  MAX_RECEIPT_CRITERION,
  MAX_RECEIPT_EVIDENCE,
  MAX_RECEIPT_GAP,
  MAX_RECEIPT_GAPS,
  MAX_RECEIPT_SUMMARY,
  MAX_RECEIPT_VERIFICATION,
  MAX_SEAT_RUNTIME,
  SWARM_PRESETS,
  SWARM_RECEIPT_TOOL_NAME,
  directionPrompt,
  findDirection,
  findMode,
  isSwarmPreset,
  parseDeliveryReceipt,
  parseFormationSnapshot,
  type AgentNode,
  type DeliveryReceipt,
  type ReceiptItem,
  type SeatAssignment,
  type SeatRuntime,
} from '../src/shared'

const dirs: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'swarm-formation-test-'))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const modes = loadModes()
const directions = loadDirections()
const SEAT_ID = /^[a-z][a-z0-9-]{0,31}$/

const expectedSeatIds: Record<string, string[]> = {
  research: ['research-src-a', 'research-src-b', 'research-fact-check', 'research-devil', 'research-synth'],
  build: ['build-arch', 'build-impl-a', 'build-impl-b', 'build-integrate', 'build-verify'],
  review: ['review-logic', 'review-security', 'review-perf', 'review-devil', 'review-verdict'],
  ops: ['ops-timeline', 'ops-logs', 'ops-hypothesis', 'ops-mitigate', 'ops-verify'],
  strategy: ['strategy-option-a', 'strategy-option-b', 'strategy-cost', 'strategy-devil', 'strategy-synth'],
  independent: ['independent-answer-a', 'independent-answer-b', 'independent-answer-c', 'independent-diff', 'independent-synth'],
}

describe('package data', () => {
  it('loads exactly the two modes and six directions', () => {
    expect(modes.map((mode) => mode.id)).toEqual(['swarm', 'swarm-pro'])
    expect(directions.map((direction) => direction.id)).toEqual([
      'research', 'build', 'review', 'ops', 'strategy', 'independent',
    ])
    for (const direction of directions) {
      const roles = direction.stages.flatMap((stage) => stage.roles)
      expect(roles.length).toBeGreaterThan(0)
      for (const role of roles) {
        expect(role.name.trim()).not.toBe('')
        expect(role.model.trim()).not.toBe('')
        expect(role.effort.trim()).not.toBe('')
        expect(role.write.trim()).not.toBe('')
        expect(role.write).not.toMatch(/^$/)
      }
    }
  })

  it('gives all 30 roles a unique, valid, non-lead seat id in stage order', () => {
    const roles = directions.flatMap((direction) => direction.stages.flatMap((stage) => stage.roles))
    expect(roles).toHaveLength(30)
    const ids = roles.map((role) => role.id)
    expect(ids).toEqual(expect.arrayContaining(Object.values(expectedSeatIds).flat()))
    expect(new Set(ids).size).toBe(30)
    for (const id of ids) {
      expect(typeof id).toBe('string')
      expect(id).toMatch(SEAT_ID)
      expect(id).not.toBe('lead')
    }
    for (const direction of directions) {
      const directionRoles = direction.stages.flatMap((stage) => stage.roles)
      expect(directionRoles.map((role) => role.id)).toEqual(expectedSeatIds[direction.id])
      for (const role of directionRoles) {
        expect(role.id?.trim()).not.toBe('')
        expect(role.name.trim()).not.toBe('')
        expect(role.model.trim()).not.toBe('')
        expect(role.effort.trim()).not.toBe('')
        expect(role.write.trim()).not.toBe('')
      }
    }
  })

  it('validates presets and finds directions', () => {
    expect(SWARM_PRESETS).toEqual(['swarm', 'swarm-pro'])
    expect(isSwarmPreset('swarm')).toBe(true)
    expect(isSwarmPreset('swarm-pro')).toBe(true)
    // The removed lightweight preset is not a swarm preset anymore.
    expect(isSwarmPreset('swarm-lite')).toBe(false)
    expect(isSwarmPreset('standard')).toBe(false)
    expect(isSwarmPreset(null)).toBe(false)
    expect(findDirection(directions, 'review')?.name).toBe('审查审计')
    expect(findDirection(directions, 'nope')).toBeNull()
  })

  it('parses a Host snapshot defensively', () => {
    const minimal = JSON.stringify({ swarm: true, preset: 'swarm', mode: null, direction: null, directions: [] })
    expect(parseFormationSnapshot(minimal)?.swarm).toBe(true)
    const plain = JSON.stringify({ swarm: false, preset: 'standard', mode: null, direction: null, directions: [] })
    expect(parseFormationSnapshot(plain)?.swarm).toBe(false)
    expect(parseFormationSnapshot('{"swarm":true,"preset":"swarm"}')).toBeNull()
    expect(parseFormationSnapshot('{"swarm":true,"preset":"swarm","mode":null,"direction":{"id":"x"},"directions":[]}')).toBeNull()
    expect(parseFormationSnapshot('{"preset":"swarm"}')).toBeNull()
    expect(parseFormationSnapshot('not json')).toBeNull()
  })
})

describe('formation prompt', () => {
  it('contains the direction, seats, gates and the non-cancellation rule', () => {
    const direction = findDirection(directions, 'independent')
    expect(direction).not.toBeNull()
    const text = directionPrompt(direction!, findMode(modes, 'swarm-pro'))
    expect(text).toContain('独立作答')
    expect(text).toContain('作答 A')
    expect(text).toContain('差异 / 反方')
    expect(text).toContain('席位（建议由主理人写入 subagent 简报/参数；不是运行时强制）')
    expect(text).toContain('独立模型/high/只读')
    expect(text).toContain('互不可见')
    expect(text).toContain('不会自动取消或重启已有子代理')
    expect(text).toContain('蜂群 · 专业模式')
    expect(text).toContain('席位 independent-answer-a')
    expect(text).toContain('席位 independent-diff，独立模型/high/只读')
    expect(text).toContain('计划闸门（提示词约束，不阻断、不自动验收）：互不可见；独立作答；差异与共识')
    expect(text).not.toContain('必须闸门')
    expect(text).toContain('席位归位：直属子代理归位时，在 subagent/subagent_fork 的 name 参数用席位 id')
    expect(text).toContain('小写字母/数字/连字符')
    expect(text).toContain('swarm_seat(seat, agent)')
    expect(text).toContain('这是命名/登记约定，不是平台强制；不会按描述猜测归位。')
    // The boundary now describes the read-only overview (all descendants, ≤32)
    // and no longer claims an aggregates-only panel or a dsh-context tab.
    expect(text).toContain('编队总览只读展示全部后代（≤32，含未归位/嵌套）')
    expect(text).toContain('不显示阶段进度、不提供停止/控制')
    expect(text).toContain('实时成员与控制看官方「子智能体」分栏')
    expect(text).toContain('席位 model/effort 建议用于 spawn；fork 在标准 preset 下未启用路由字段')
    expect(text).not.toContain('执行态只做聚合')
    expect(text).not.toContain('dsh-context')
    // Prompt budget: every direction with the pro mode stays within 875 chars.
    for (const item of directions) {
      const prompt = directionPrompt(item, findMode(modes, 'swarm-pro'))
      expect(prompt.length, item.id).toBeLessThanOrEqual(875)
    }

    const review = directionPrompt(findDirection(directions, 'review')!, findMode(modes, 'swarm-pro'))
    expect(review).toContain('逻辑 / 兼容（席位 review-logic，独立模型/medium/只读）')
    expect(review).toContain('独立裁决（席位 review-verdict，独立模型/high/只读）')
    expect(review).toContain('计划闸门（提示词约束，不阻断、不自动验收）：问题按严重度分级；至少一个独立裁决；只读')
  })

  it('usage text mentions the direction tool and the mode budget', () => {
    const text = usagePrompt(findMode(modes, 'swarm'))
    expect(text).toContain('swarm_form')
    expect(text).toContain('/swarm direction')
    expect(text).toContain('swarm_form 不能覆盖（只能确认同方向）')
    expect(text).toContain('12')
    expect(text).toContain('不能热切换')
    expect(text).not.toContain('蜂群模式（蜂群模式）')
    expect(text).toContain('计划闸门与席位配置是提示词/计划要求，不是平台门禁；分派子代理时按方向席位 id 命名（或随后调用 swarm_seat 登记），编队面板会把已归位成员显示在对应席位旁。')
    expect(text).toContain('模板岗位与派员预算是两套口径')
    expect(text).toContain('额外角色不参与席位归位统计')
    expect(text).toContain('不要为了展示而虚构子代理')
    // Lightweight-mode residue is gone; the two remaining modes are named.
    expect(text).not.toContain('轻量')
    expect(text).not.toContain('swarm-lite')
    expect(text).toContain('模式（swarm / swarm-pro）在会话创建时选定，不能热切换。')
    // The delivery receipt requirement is part of the usage prompt.
    expect(text).toContain('交付前调用 swarm_receipt 写回执（摘要、验收项+证据+状态、独立验证/未验证项）；回执是自报+证据，不自动判定通过。')
    // Token budget: the usage prompt stays compact — measured 831 chars for
    // swarm and 844 for swarm-pro (old: 742 / 770). Deltas: +65 receipt line,
    // +52 swarm_form confirmation note, +1 newline, shorter template/mode lines
    // (−38 / −13) and the updated modes.json descriptions (+22 / +7). Budget: ≤900.
    expect(text.length).toBeLessThanOrEqual(900)
  })
})

describe('FormationStore', () => {
  it('writes and reads one session state with restrictive permissions', async () => {
    const dir = tempDir()
    const store = new FormationStore(dir)
    expect(store.readSync('s1')).toBeNull()
    const stored = await store.write('s1', 'research', 'user', '  because  ')
    expect(stored).toMatchObject({ direction: 'research', source: 'user', note: 'because' })
    expect(store.readSync('s1')).toMatchObject({ direction: 'research', source: 'user', note: 'because' })
    expect(await store.read('s1')).toMatchObject({ direction: 'research' })
    expect(statSync(store.fileFor('s1')).mode & 0o777).toBe(0o600)
  })

  it('treats a malformed file as no direction', () => {
    const dir = tempDir()
    const store = new FormationStore(dir)
    writeFileSync(store.fileFor('s1'), '{not json', 'utf8')
    expect(store.readSync('s1')).toBeNull()
  })

  it('writes and reads seat bindings atomically with restrictive permissions', async () => {
    const dir = join(tempDir(), 'nested')
    const store = new FormationStore(dir)
    expect(store.readSeatsSync('s1')).toEqual([])
    expect(await store.readSeats('s1')).toEqual([])
    const bindings = [
      { seatId: 'research-src-a', agentName: 'research-src-a', boundAt: '2026-01-01T00:00:00.000Z' },
      { seatId: 'research-fact-check', agentName: 'worker-1', boundAt: '2026-01-01T00:00:01.000Z' },
    ]
    await store.writeSeats('s1', 'research', bindings)
    expect(store.readSeatsSync('s1')).toEqual(bindings)
    expect(await store.readSeats('s1')).toEqual(bindings)
    const file = store.seatsFileFor('s1')
    expect(file).not.toBe(store.fileFor('s1'))
    expect(file.endsWith('.seats.json')).toBe(true)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(statSync(dir).mode & 0o777).toBe(0o700)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ version: 1, direction: 'research', bindings })
    expect(readdirSync(dir).filter((name) => name.includes('.new-'))).toEqual([])
    // The direction journal is a separate file and is untouched by seat writes.
    expect(await store.read('s1')).toBeNull()
  })

  it('drops seat bindings when the direction changes and keeps them on a same-direction refresh', async () => {
    const store = new FormationStore(tempDir())
    await store.write('s1', 'build', 'user')
    await store.bindSeat('s1', 'build', { seatId: 'build-impl-a', agentName: 'build-impl-a', boundAt: '2026-01-01T00:00:00.000Z' })
    expect(store.readSeatsSync('s1')).toHaveLength(1)
    await store.write('s1', 'build', 'user', 'refresh note')
    expect(store.readSeatsSync('s1')).toHaveLength(1)
    await store.write('s1', 'review', 'user')
    expect(store.readSeatsSync('s1')).toEqual([])
  })

  it('serializes direction switches with in-flight seat bindings and rejects stale bindings', async () => {
    const store = new FormationStore(tempDir())
    await store.write('s1', 'build', 'user')
    const binding = store.bindSeat('s1', 'build', { seatId: 'build-impl-a', agentName: 'build-impl-a', boundAt: '2026-01-01T00:00:00.000Z' })
    const switching = store.write('s1', 'review', 'user')
    await Promise.allSettled([binding, switching])
    expect(store.readSync('s1')?.direction).toBe('review')
    expect(store.readSeatsSync('s1')).toEqual([])
    await expect(store.bindSeat('s1', 'build', { seatId: 'build-impl-a', agentName: 'build-impl-a', boundAt: '2026-01-01T00:00:00.000Z' }))
      .rejects.toThrow(/direction changed/)
    expect(store.readSeatsSync('s1')).toEqual([])
  })

  it('serializes concurrent bindSeat calls so neither binding is lost', async () => {
    const store = new FormationStore(tempDir())
    await store.write('s1', 'build', 'user')
    await Promise.all([
      store.bindSeat('s1', 'build', { seatId: 'build-impl-a', agentName: 'build-impl-a', boundAt: '2026-01-01T00:00:00.000Z' }),
      store.bindSeat('s1', 'build', { seatId: 'build-impl-b', agentName: 'build-impl-b', boundAt: '2026-01-01T00:00:01.000Z' }),
    ])
    expect(store.readSeatsSync('s1').map((binding) => binding.seatId).sort()).toEqual(['build-impl-a', 'build-impl-b'])
  })

  it('treats missing or malformed seats files as no bindings', async () => {
    const dir = tempDir()
    const store = new FormationStore(dir)
    expect(store.readSeatsSync('missing')).toEqual([])
    expect(await store.readSeats('missing')).toEqual([])

    writeFileSync(store.seatsFileFor('bad-json'), '{not json', 'utf8')
    expect(store.readSeatsSync('bad-json')).toEqual([])

    writeFileSync(store.seatsFileFor('bad-shape'), JSON.stringify({ version: 1, direction: 'research', bindings: 'nope' }), 'utf8')
    expect(store.readSeatsSync('bad-shape')).toEqual([])

    writeFileSync(store.seatsFileFor('bad-binding'), JSON.stringify({
      version: 1,
      direction: 'research',
      bindings: [{ seatId: 'research-src-a' }],
    }), 'utf8')
    expect(store.readSeatsSync('bad-binding')).toEqual([])
    expect(await store.readSeats('bad-binding')).toEqual([])

    writeFileSync(store.seatsFileFor('bad-direction'), JSON.stringify({
      version: 1,
      direction: 42,
      bindings: [{ seatId: 'research-src-a', agentName: 'research-src-a', boundAt: '2026-01-01T00:00:00.000Z' }],
    }), 'utf8')
    expect(store.readSeatsSync('bad-direction')).toEqual([])
  })

  it('atomically enforces user priority for tool writes (writeFromTool)', async () => {
    const store = new FormationStore(tempDir())
    // No state → a tool write creates source='tool'.
    expect(await store.writeFromTool('s1', 'build', ' from tool ')).toMatchObject({
      ok: true,
      source: 'tool',
      keptUser: false,
    })
    expect(store.readSync('s1')).toMatchObject({ direction: 'build', source: 'tool', note: 'from tool' })

    // tool → tool may switch.
    expect(await store.writeFromTool('s1', 'review')).toMatchObject({ ok: true, source: 'tool', keptUser: false })
    expect(store.readSync('s1')).toMatchObject({ direction: 'review', source: 'tool' })

    // A user-selected direction is authoritative: a different tool request is
    // refused without touching the journal.
    await store.write('s1', 'ops', 'user', 'user note')
    const before = readFileSync(store.fileFor('s1'), 'utf8')
    expect(await store.writeFromTool('s1', 'build', 'try override')).toEqual({ ok: false, previousDirection: 'ops' })
    expect(readFileSync(store.fileFor('s1'), 'utf8')).toBe(before)
    expect(store.readSync('s1')).toMatchObject({ direction: 'ops', source: 'user', note: 'user note' })

    // Confirming the same user direction succeeds, keeps source='user' and keeps
    // the user's note when the tool passes none.
    expect(await store.writeFromTool('s1', 'ops')).toMatchObject({ ok: true, source: 'user', keptUser: true })
    expect(store.readSync('s1')).toMatchObject({ direction: 'ops', source: 'user', note: 'user note' })
  })

  it('maps unsafe session ids to safe file names', () => {
    const stem = formationStem('../a/b c')
    expect(stem).not.toContain('/')
    expect(stem).not.toContain(' ')
    expect(formationStem('../a/b c')).toBe(stem)
    expect(formationStem('other')).not.toBe(stem)
  })

  it('defaults under DSH_HOME and falls back to ~/.dsh', () => {
    const old = process.env.DSH_HOME
    try {
      process.env.DSH_HOME = '/tmp/swarm-home'
      expect(defaultFormationDir()).toBe('/tmp/swarm-home/swarm-formation')
      delete process.env.DSH_HOME
      expect(defaultFormationDir().endsWith('/.dsh/swarm-formation')).toBe(true)
    } finally {
      if (old === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = old
    }
  })

  it('expands a tilde in DSH_HOME instead of writing a literal ~ directory', () => {
    const old = process.env.DSH_HOME
    try {
      process.env.DSH_HOME = '~/my-dsh'
      expect(defaultFormationDir()).toBe(join(homedir(), 'my-dsh', 'swarm-formation'))
    } finally {
      if (old === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = old
    }
  })
})

function agentOf(sessionId: string, session: Record<string, unknown>): Record<string, unknown> {
  return { id: sessionId, session }
}

function fakeHost(services: Record<string, unknown>): { get(name: string): unknown } {
  return { get: (name: string) => services[name] }
}

const signal = new AbortController().signal

describe('collectRuntime', () => {
  it('aggregates counts, running status, capacity, name-based seats and every descendant as an agent node', async () => {
    const store = new FormationStore(tempDir())
    const rows = [
      { kind: 'child', id: 'c1', name: 'research-src-a', depth: 1, parentId: 'root', activity: 'inactive', hasChildren: true },
      { kind: 'child', id: 'c2', name: 'helper-x', depth: 1, parentId: 'root', activity: 'running' },
      { kind: 'child', id: 'c3', name: 'research-src-b', depth: 2, parentId: 'c1', activity: 'inactive' },
      { id: 'c4', name: 'legacy', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'c5', name: 'research-fact-check', parentId: 'root' },
      { kind: 'diagnostic', id: 'd1', parentId: 'c1', depth: 2, reason: 'truncated' },
    ]
    const live: Record<string, { id?: string; status: string }> = {
      root: { id: 'root', status: 'idle' },
      c1: { status: 'running' },
      c2: { status: 'idle' },
      c3: { status: 'running' },
      c4: { status: 'idle' },
      c5: { status: 'idle' },
    }
    const listDescendants = vi.fn(async (_root: string, _signal?: AbortSignal) => rows)
    const capacityOf = vi.fn((root: { id?: string }) => ({ running: root.id === 'root' ? 5 : 0, limit: 12 }))
    const host = fakeHost({
      subagents: { listDescendants, capacityOf },
      agents: { get: (id: string) => live[id] },
    })
    const direction = findDirection(directions, 'research')!
    const result = await collectRuntime(host, 'root', direction, signal, { store })
    expect(listDescendants).toHaveBeenCalledWith('root', signal)
    expect(result.subagentCount).toBe(5)
    // activity does not mean running; agents.get(id).status === 'running' does. Depth-2 children still count.
    expect(result.subagentRunning).toBe(2)
    expect(result.runtimeCapacity).toEqual({ running: 5, limit: 12 })
    expect(capacityOf).toHaveBeenCalledWith(live.root)
    // One diagnostic row downgrades the catalog to partial.
    expect(result.runtimeCatalog).toBe('partial')
    expect(typeof result.runtimeObservedAt).toBe('string')
    expect(Number.isNaN(Date.parse(result.runtimeObservedAt!))).toBe(false)
    // Direct children (depth 1, or parentId === sessionId without depth) named like a
    // seat are assigned; the depth-2 seat-named child is not.
    expect(result.seatAssignments).toEqual([
      { seatId: 'research-src-a', agentId: 'c1', agentName: 'research-src-a', source: 'name', boundAt: result.runtimeObservedAt },
      { seatId: 'research-fact-check', agentId: 'c5', agentName: 'research-fact-check', source: 'name', boundAt: result.runtimeObservedAt },
    ])
    // Unmatched names never enter seatAssignments/seatRuntime, but every real
    // descendant (assigned, unassigned, nested, legacy) is exposed as an agent
    // node in catalog order; the diagnostic row is excluded.
    expect(JSON.stringify(result.seatAssignments)).not.toContain('helper-x')
    expect(JSON.stringify(result.seatRuntime)).not.toContain('helper-x')
    expect(result.agentNodes?.map((node) => [
      node.agentId,
      node.agentName,
      node.parentId,
      node.depth,
      node.seatId,
      node.seatSource,
    ])).toEqual([
      ['c1', 'research-src-a', 'root', 1, 'research-src-a', 'name'],
      ['c2', 'helper-x', 'root', 1, null, null],
      ['c3', 'research-src-b', 'c1', 2, null, null],
      ['c4', 'legacy', 'root', 1, null, null],
      // No depth on this row → depth falls back to 1 and parentId falls back to the root session.
      ['c5', 'research-fact-check', 'root', 1, 'research-fact-check', 'name'],
    ])
    // Node runtime comes from the same sources: live agent status and residency.
    expect(result.agentNodes?.map((node) => [node.agentId, node.running, node.live])).toEqual([
      ['c1', true, true],
      ['c2', false, true],
      ['c3', true, true],
      ['c4', false, true],
      ['c5', false, true],
    ])
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('diagnostic')
    expect(serialized).not.toContain('d1')
  })

  it('prefers explicit swarm_seat bindings over the name convention and only binds direct children', async () => {
    const store = new FormationStore(tempDir())
    await store.writeSeats('root', 'build', [
      { seatId: 'build-impl-a', agentName: 'worker-1', boundAt: '2026-01-02T03:04:05.000Z' },
      { seatId: 'build-verify', agentName: 'deep-1', boundAt: '2026-01-02T03:04:06.000Z' },
      { seatId: 'research-src-a', agentName: 'worker-1', boundAt: '2026-01-02T03:04:07.000Z' },
    ])
    const rows = [
      { kind: 'child', id: 'a1', name: 'worker-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a2', name: 'build-impl-a', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a3', name: 'build-arch', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a4', name: 'deep-1', depth: 2, parentId: 'a1' },
    ]
    const live: Record<string, { id?: string; status: string }> = {
      root: { id: 'root', status: 'idle' },
      a1: { status: 'running' },
      a2: { status: 'running' },
      a3: { status: 'idle' },
      a4: { status: 'running' },
    }
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 2, limit: 12 }) },
      agents: { get: (id: string) => live[id] },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal, { store })
    expect(result.subagentCount).toBe(4)
    expect(result.subagentRunning).toBe(3)
    expect(result.runtimeCatalog).toBe('ok')
    expect(result.seatAssignments).toEqual([
      { seatId: 'build-arch', agentId: 'a3', agentName: 'build-arch', source: 'name', boundAt: result.runtimeObservedAt },
      { seatId: 'build-impl-a', agentId: 'a1', agentName: 'worker-1', source: 'tool', boundAt: '2026-01-02T03:04:05.000Z' },
    ])
    // a2 is named like the seat, but the explicit binding takes build-impl-a and the
    // name convention never overrides it. a4/binding build-verify are not direct children.
    const serialized = JSON.stringify(result.seatAssignments)
    expect(serialized).not.toContain('a2')
    expect(serialized).not.toContain('a4')
    expect(serialized).not.toContain('build-verify')
  })

  it('recomputes name-convention bindings from the catalog when a direction is switched back', async () => {
    const store = new FormationStore(tempDir())
    const rows = [
      { kind: 'child', id: 'n1', name: 'build-impl-a', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'n2', name: 'review-logic', depth: 1, parentId: 'root' },
    ]
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 1, limit: 8 }) },
      agents: { get: (id: string) => id === 'root' ? { id: 'root', status: 'idle' } : { status: 'idle' } },
    })
    await store.write('root', 'build', 'user')
    const build = findDirection(directions, 'build')!
    const review = findDirection(directions, 'review')!
    expect((await collectRuntime(host, 'root', build, signal, { store })).seatAssignments?.map((item) => item.seatId))
      .toEqual(['build-impl-a'])
    await store.write('root', 'review', 'user')
    expect((await collectRuntime(host, 'root', review, signal, { store })).seatAssignments?.map((item) => item.seatId))
      .toEqual(['review-logic'])
    // Switching back re-binds the existing seat-named child from the catalog even
    // though the stored explicit bindings were cleared by the direction change.
    await store.write('root', 'build', 'user')
    const revived = await collectRuntime(host, 'root', build, signal, { store })
    expect(revived.seatAssignments?.map((item) => item.seatId)).toEqual(['build-impl-a'])
    expect(revived.seatAssignments?.[0]?.source).toBe('name')
  })

  it('degrades to unavailable/null when the subagent catalog is missing or throws', async () => {
    const direction = findDirection(directions, 'ops')!
    const store = new FormationStore(tempDir())

    const noService = await collectRuntime(
      fakeHost({ agents: { get: () => ({ status: 'running' }) } }),
      'root',
      direction,
      signal,
      { store },
    )
    expect(noService).toMatchObject({
      subagentCount: null,
      subagentRunning: null,
      runtimeCapacity: null,
      seatAssignments: [],
      runtimeCatalog: 'unavailable',
    })
    expect(typeof noService.runtimeObservedAt).toBe('string')
    expect(noService.runtimeObservedAt).not.toBe('')

    const listDescendants = vi.fn(async () => { throw new Error('catalog exploded') })
    const failing = await collectRuntime(
      fakeHost({
        subagents: { listDescendants, capacityOf: () => ({ running: 2, limit: 6 }) },
        agents: { get: (id: string) => id === 'root' ? { id: 'root', status: 'idle' } : { status: 'running' } },
      }),
      'root',
      direction,
      signal,
      { store },
    )
    expect(listDescendants).toHaveBeenCalledWith('root', signal)
    expect(failing).toMatchObject({
      subagentCount: null,
      subagentRunning: null,
      seatAssignments: [],
      runtimeCatalog: 'unavailable',
    })
    // Capacity is read independently from capacityOf; a catalog failure does not fake counts.
    expect(failing.runtimeCapacity).toEqual({ running: 2, limit: 6 })
  })

  it('reports an unknown running count (null) when a live-agent status cannot be read', async () => {
    const direction = findDirection(directions, 'ops')!
    const store = new FormationStore(tempDir())
    const rows = [
      { kind: 'child', id: 'c1', name: 'helper-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'c2', name: 'helper-2', depth: 1, parentId: 'root' },
    ]
    const base = {
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 1, limit: 8 }) },
    }
    const throwing = await collectRuntime(
      fakeHost({
        ...base,
        agents: {
          get: (id: string) => {
            if (id === 'c1') throw new Error('agent down')
            return { status: 'idle' }
          },
        },
      }),
      'root', direction, signal, { store },
    )
    expect(throwing.subagentCount).toBe(2)
    expect(throwing.runtimeCatalog).toBe('ok')
    // A failed read must not look like "0 running".
    expect(throwing.subagentRunning).toBeNull()

    const weird = await collectRuntime(
      fakeHost({
        ...base,
        agents: { get: (id: string) => id === 'root' ? { status: 'idle' } : { status: 'paused' } },
      }),
      'root', direction, signal, { store },
    )
    expect(weird.subagentRunning).toBeNull()
  })

  it('does not touch runtime services for non-swarm sessions', async () => {
    const store = new FormationStore(tempDir())
    const get = vi.fn(() => { throw new Error('runtime services must not be read') })
    const result = await collectRuntime({ get }, 'root', findDirection(directions, 'build'), signal, { store, swarm: false })
    expect(result).toEqual({ subagentCount: null })
    expect(get).not.toHaveBeenCalled()
  })

  it('reports an ok catalog with no assignments when nothing matches the current direction', async () => {
    const store = new FormationStore(tempDir())
    const rows = [
      { kind: 'child', id: 'x1', name: 'nobody', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'x2', name: 'build-impl-a', depth: 1, parentId: 'root' },
    ]
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 12 }) },
      agents: { get: (id: string) => id === 'root' ? { id: 'root', status: 'idle' } : { status: 'idle' } },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'review'), signal, { store })
    expect(result).toMatchObject({
      subagentCount: 2,
      subagentRunning: 0,
      runtimeCatalog: 'ok',
      runtimeCapacity: { running: 0, limit: 12 },
      seatAssignments: [],
    })
    // The current direction has no matching seats, but the catalog children
    // still appear as unassigned agent nodes; no name enters seatAssignments.
    expect(JSON.stringify(result.seatAssignments)).not.toContain('nobody')
    expect(JSON.stringify(result.seatAssignments)).not.toContain('build-impl-a')
    expect(result.agentNodes?.map((node) => [node.agentId, node.agentName, node.seatId, node.seatSource])).toEqual([
      ['x1', 'nobody', null, null],
      ['x2', 'build-impl-a', null, null],
    ])

    // Without a selected direction the catalog is still aggregated, but no seat is
    // assigned and no agentNodes are built or collected.
    const noDirection = await collectRuntime(host, 'root', null, signal, { store })
    expect(noDirection).toMatchObject({
      subagentCount: 2,
      runtimeCatalog: 'ok',
      seatAssignments: [],
    })
    expect(noDirection.seatRuntime).toEqual([])
    expect('agentNodes' in noDirection).toBe(false)
    // The three cost fields follow the same presence rule as agentNodes.
    expect('leadTokens' in noDirection).toBe(false)
    expect('leadCacheReadTokens' in noDirection).toBe(false)
    expect('childrenCacheReadTokens' in noDirection).toBe(false)

    // An invalid capacity shape becomes null instead of leaking NaN/negative values.
    const badCapacity = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: () => [], capacityOf: () => ({ running: -1, limit: 4 }) },
        agents: { get: () => ({ status: 'idle' }) },
      }),
      'root',
      findDirection(directions, 'review'),
      signal,
    )
    expect(badCapacity.runtimeCapacity).toBeNull()
    expect(badCapacity.subagentCount).toBe(0)
    expect(badCapacity.seatAssignments).toEqual([])
    expect(badCapacity.agentNodes).toEqual([])
  })
})

describe('formation snapshot runtime merge', () => {
  function serviceOf(store: FormationStore, host: { get(name: string): unknown }) {
    // The Remote base constructor needs a full Cordis context; only formation()'s
    // fields are exercised here, so bind them on a prototype instance.
    return Object.assign(Object.create(SwarmFormationService.prototype), {
      host,
      store,
      modes,
      directions,
    }) as { formation(sessionId: string, abort: AbortSignal): Promise<string> }
  }

  it('includes runtime aggregates and seat assignments for a swarm root', async () => {
    const store = new FormationStore(tempDir())
    await store.write('root-1', 'build', 'user')
    const session = { header: { agentPreset: 'swarm' } }
    const services: Record<string, unknown> = {
      sessions: { get: (id: string) => id === 'root-1' ? session : undefined },
      agentPresets: { presetForSession: (candidate: unknown) => candidate === session ? 'swarm' : null },
      subagents: {
        listDescendants: async () => [{ kind: 'child', id: 'a1', name: 'build-arch', depth: 1, parentId: 'root-1' }],
        capacityOf: () => ({ running: 1, limit: 12 }),
      },
      agents: { get: (id: string) => id === 'a1' ? { status: 'running' } : { id, status: 'idle' } },
    }
    const snapshot = parseFormationSnapshot(await serviceOf(store, fakeHost(services)).formation('root-1', signal))
    expect(snapshot).not.toBeNull()
    expect(snapshot).toMatchObject({
      swarm: true,
      subagentCount: 1,
      subagentRunning: 1,
      runtimeCapacity: { running: 1, limit: 12 },
      runtimeCatalog: 'ok',
    })
    expect(snapshot?.direction?.id).toBe('build')
    expect(snapshot?.seatAssignments).toEqual([
      { seatId: 'build-arch', agentId: 'a1', agentName: 'build-arch', source: 'name', boundAt: expect.any(String) },
    ])
    // The assigned seat also gets a runtime entry; only the readable live agent
    // status is known here, every unreadable field stays null.
    const observedAt = Date.parse(snapshot!.runtimeObservedAt!)
    expect(snapshot?.seatRuntime).toEqual([{
      seatId: 'build-arch',
      agentId: 'a1',
      agentName: 'build-arch',
      running: true,
      live: true,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      // The seat is running, so the timeline ends at the shared observation time.
      timelineEnd: observedAt,
    }])
    expect(typeof snapshot?.runtimeObservedAt).toBe('string')
  })

  it('keeps the legacy shape for non-swarm sessions and never reads runtime services', async () => {
    const store = new FormationStore(tempDir())
    const services: Record<string, unknown> = {
      sessions: { get: () => ({ header: { agentPreset: 'standard' } }) },
      agentPresets: { presetForSession: () => 'standard' },
      subagents: { listDescendants: () => { throw new Error('runtime catalog must not be read') } },
    }
    const snapshot = parseFormationSnapshot(await serviceOf(store, fakeHost(services)).formation('root-2', signal))
    expect(snapshot).toMatchObject({ swarm: false, subagentCount: null })
    expect(snapshot?.subagentRunning).toBeUndefined()
    expect(snapshot?.runtimeCapacity).toBeUndefined()
    expect(snapshot?.seatAssignments).toBeUndefined()
    expect(snapshot?.seatRuntime).toBeUndefined()
    expect(snapshot?.runtimeCatalog).toBeUndefined()
    expect(snapshot?.runtimeObservedAt).toBeUndefined()
  })

  it('includes the latest delivery receipt (null when none) and the lead cost fields only with a direction', async () => {
    const store = new FormationStore(tempDir())
    await store.write('root-3', 'build', 'user')
    const session = { header: { agentPreset: 'swarm' } }
    const host = fakeHost({
      sessions: { get: (id: string) => id === 'root-3' ? session : undefined },
      agentPresets: { presetForSession: (candidate: unknown) => candidate === session ? 'swarm' : null },
    })
    const service = serviceOf(store, host)

    // No receipt yet: the snapshot carries receipt: null explicitly (new Host),
    // and the cost fields are present-but-null because a direction is selected
    // while no runtime service is readable.
    const none = parseFormationSnapshot(await service.formation('root-3', signal))
    expect(none).not.toBeNull()
    expect('receipt' in none!).toBe(true)
    expect(none?.receipt).toBeNull()
    expect(none?.direction?.id).toBe('build')
    expect(none?.leadTokens).toBeNull()
    expect(none?.leadCacheReadTokens).toBeNull()
    expect(none?.childrenCacheReadTokens).toBeNull()

    // The latest written receipt reaches the snapshot; a later write overwrites it.
    const receipt = receiptFixture({ direction: 'build' })
    await store.writeReceipt('root-3', receipt)
    const withReceipt = parseFormationSnapshot(await service.formation('root-3', signal))
    expect(withReceipt?.receipt).toEqual(receipt)
    const latest = receiptFixture({
      summary: '最新交付回执',
      acceptance: [receiptItem({ criterion: '最终验收', evidence: '最终证据', status: 'covered' })],
      verification: null,
      gaps: [],
      createdAt: '2026-01-04T00:00:00.000Z',
      direction: null,
    })
    await store.writeReceipt('root-3', latest)
    const updated = parseFormationSnapshot(await service.formation('root-3', signal))
    expect(updated?.receipt).toEqual(latest)

    // A non-swarm session still carries receipt: null and omits the cost fields
    // (no direction → the same presence rule as agentNodes).
    const plain = { header: { agentPreset: 'standard' } }
    const plainService = serviceOf(store, fakeHost({
      sessions: { get: () => plain },
      agentPresets: { presetForSession: () => 'standard' },
    }))
    const plainSnapshot = parseFormationSnapshot(await plainService.formation('root-4', signal))
    expect(plainSnapshot?.swarm).toBe(false)
    expect(plainSnapshot?.receipt).toBeNull()
    expect('leadTokens' in plainSnapshot!).toBe(false)
    expect('leadCacheReadTokens' in plainSnapshot!).toBe(false)
    expect('childrenCacheReadTokens' in plainSnapshot!).toBe(false)
  })
})

describe('swarm_form tool', () => {
  const root = agentOf('root-s1', { header: { agentPreset: 'swarm' } })

  it('writes the direction and returns a compact confirmation; the playbook is injected via the next prompt', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    expect(tool.name).toBe('swarm_form')
    expect(tool.host).toBe('independent')
    expect(tool.parameters).toMatchObject({ required: ['direction'] })
    // The description tells the model the playbook arrives via the prompt and
    // the result only confirms the selection (no repeated stages/gates).
    expect(tool.description).toContain('injected into the next system prompt')
    expect(tool.description).toContain('The result only confirms the selection')
    expect(tool.description).toContain('cannot override')
    const raw = await tool.execute({ direction: 'review', note: 'audit' }, { agent: root })
    const result = JSON.parse(raw)
    const review = findDirection(directions, 'review')!
    expect(result).toEqual({
      ok: true,
      source: 'tool',
      direction: {
        id: 'review',
        name: review.name,
        description: review.description,
        formation: review.formation,
      },
      updatedAt: expect.any(String),
      note: 'audit',
      effect: 'Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.',
      playbook: SWARM_FORM_PLAYBOOK_NOTE,
    })
    // The compact result no longer repeats the playbook that the next system
    // prompt section already carries (stages, seats, gates, write scopes, guidance).
    expect(Object.keys(result.direction).sort()).toEqual(['description', 'formation', 'id', 'name'])
    for (const key of ['stages', 'gates', 'writePolicy', 'writeScopes', 'modelPolicy', 'outputs', 'leadGuidance']) {
      expect(key in result.direction).toBe(false)
      expect(key in result).toBe(false)
    }
    expect(raw).not.toContain('\n')
    expect(result.playbook).toContain('完整 playbook')
    expect(result.playbook).toContain('已注入下一轮系统提示段')
    // The playbook the tool no longer returns is still available from the prompt builder.
    const prompt = directionPrompt(review, findMode(modes, 'swarm'))
    expect(prompt).toContain(review.leadGuidance)
    expect(prompt).toContain(review.gates.join('；'))
    expect(store.readSync('root-s1')).toMatchObject({ direction: 'review', source: 'tool', note: 'audit' })
  })

  it('rejects unknown directions, non-swarm sessions and subagents', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    await expect(tool.execute({ direction: 'nope' }, { agent: root })).rejects.toThrow(/unknown direction/)
    await expect(tool.execute({ direction: 'build' }, {
      agent: agentOf('plain', { header: { agentPreset: 'standard' } }),
    })).rejects.toThrow(/only available in swarm mode/)
    await expect(tool.execute({ direction: 'build' }, {
      agent: agentOf('child', { header: { origin: 'subagent', agentPreset: 'swarm' } }),
    })).rejects.toThrow(/main agent/)
    await expect(tool.execute({ direction: 'build' }, {
      agent: agentOf('unknown', { header: {} }),
    })).rejects.toThrow(/only available in swarm mode/)
    expect(store.readSync('plain')).toBeNull()
    expect(store.readSync('child')).toBeNull()
    expect(store.readSync('unknown')).toBeNull()
  })

  it('never overrides a direction the user set with /swarm direction, but may confirm it and keep source=user', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    // The description must not promise an unconditional override.
    expect(tool.description).toContain('cannot override')
    expect(tool.description).toContain('/swarm direction')

    const userAgent = agentOf('user-root', { header: { agentPreset: 'swarm' } })
    await store.write('user-root', 'review', 'user', 'user picked')
    const before = readFileSync(store.fileFor('user-root'), 'utf8')
    await expect(tool.execute({ direction: 'build', note: 'try override' }, { agent: userAgent }))
      .rejects.toThrow(/set by the user via \/swarm direction/)
    // Refusal leaves the journal byte-for-byte unchanged (direction, source, note).
    expect(readFileSync(store.fileFor('user-root'), 'utf8')).toBe(before)
    expect(store.readSync('user-root')).toMatchObject({ direction: 'review', source: 'user', note: 'user picked' })

    // Confirming the same user-selected direction succeeds and keeps source=user
    // (and the user's note when the tool passes none).
    const confirmed = JSON.parse(await tool.execute({ direction: 'review' }, { agent: userAgent }))
    expect(confirmed.ok).toBe(true)
    expect(confirmed.direction.id).toBe('review')
    expect(confirmed.source).toBe('user')
    expect(confirmed.effect).toContain('source stays user')
    expect(store.readSync('user-root')).toMatchObject({ direction: 'review', source: 'user', note: 'user picked' })
    expect(JSON.parse(readFileSync(store.fileFor('user-root'), 'utf8')).source).toBe('user')

    // A tool-selected direction can still be switched by a later tool call.
    const toolAgent = agentOf('tool-root', { header: { agentPreset: 'swarm' } })
    const first = JSON.parse(await tool.execute({ direction: 'build' }, { agent: toolAgent }))
    expect(first.ok).toBe(true)
    expect(first.source).toBe('tool')
    expect(store.readSync('tool-root')).toMatchObject({ direction: 'build', source: 'tool' })
    const second = JSON.parse(await tool.execute({ direction: 'ops' }, { agent: toolAgent }))
    expect(second.direction.id).toBe('ops')
    expect(store.readSync('tool-root')).toMatchObject({ direction: 'ops', source: 'tool' })
  })

  it('refuses a tool write when a queued user /swarm direction lands first (no TOCTOU override)', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    const raceAgent = agentOf('race-root', { header: { agentPreset: 'swarm' } })
    // Queue the user's write first without awaiting it, then invoke the tool.
    // Both go through the same per-session queue, so the tool's atomic
    // read-check-write must see the user direction and refuse.
    const userWrite = store.write('race-root', 'review', 'user', 'user raced')
    const toolCall = tool.execute({ direction: 'build' }, { agent: raceAgent })
    await expect(toolCall).rejects.toThrow(/set by the user via \/swarm direction/)
    await userWrite
    expect(store.readSync('race-root')).toMatchObject({ direction: 'review', source: 'user', note: 'user raced' })
  })

  it('lets a later user /swarm direction win over an earlier tool write', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    const raceAgent = agentOf('race2-root', { header: { agentPreset: 'swarm' } })
    const toolCall = tool.execute({ direction: 'build' }, { agent: raceAgent })
    const userWrite = store.write('race2-root', 'review', 'user')
    expect(JSON.parse(await toolCall)).toMatchObject({ ok: true, source: 'tool', direction: { id: 'build' } })
    await userWrite
    expect(store.readSync('race2-root')).toMatchObject({ direction: 'review', source: 'user' })
  })
})

describe('swarm_seat tool', () => {
  const root = agentOf('seat-root', { header: { agentPreset: 'swarm' } })
  const presetOf = (session: unknown): string | null =>
    ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null)
  const rows = [
    { kind: 'child', id: 'c1', name: 'build-arch', depth: 1, parentId: 'seat-root' },
    { kind: 'child', id: 'c2', name: 'build-impl-a', depth: 1, parentId: 'seat-root' },
    { kind: 'child', id: 'c3', name: 'build-impl-b', depth: 1, parentId: 'seat-root' },
    { kind: 'child', id: 'c4', name: 'deep-agent', depth: 2, parentId: 'c1' },
  ]
  function runtimeHost(overrides: { rows?: unknown[]; fail?: boolean } = {}) {
    return {
      get: (name: string) => name === 'subagents' ? {
        listDescendants: async () => {
          if (overrides.fail === true) throw new Error('catalog down')
          return overrides.rows ?? rows
        },
      } : undefined,
    }
  }
  async function preparedStore(): Promise<{ store: FormationStore; dir: string }> {
    const dir = tempDir()
    const store = new FormationStore(dir)
    await store.write('seat-root', 'build', 'user')
    return { store, dir }
  }

  it('binds a started direct subagent to a seat and persists the binding', async () => {
    const { store } = await preparedStore()
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    expect(tool.name).toBe('swarm_seat')
    expect(tool.host).toBe('independent')
    expect(tool.parameters).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['seat', 'agent'],
      properties: {
        seat: { type: 'string' },
        agent: { type: 'string' },
      },
    })
    expect(tool.parameters).not.toMatchObject({ properties: { note: expect.anything() } })
    const result = JSON.parse(await tool.execute(
      { seat: 'build-impl-a', agent: 'build-impl-a' },
      { agent: root },
    ))
    expect(result).toMatchObject({
      ok: true,
      seatId: 'build-impl-a',
      agentName: 'build-impl-a',
      source: 'tool',
      effect: '本会话内生效；面板会把该子代理显示在席位旁；实时状态仍看官方子智能体分栏。',
    })
    expect(typeof result.boundAt).toBe('string')
    const bindings = store.readSeatsSync('seat-root')
    expect(bindings).toEqual([{ seatId: 'build-impl-a', agentName: 'build-impl-a', boundAt: result.boundAt }])
    expect(JSON.parse(readFileSync(store.seatsFileFor('seat-root'), 'utf8'))).toEqual({
      version: 1,
      direction: 'build',
      bindings,
    })
  })

  it('replaces bindings for the same seat or the same agent name', async () => {
    const { store } = await preparedStore()
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    await tool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root })
    await tool.execute({ seat: 'build-impl-a', agent: 'build-impl-b' }, { agent: root })
    expect(store.readSeatsSync('seat-root').map((binding) => [binding.seatId, binding.agentName]))
      .toEqual([['build-impl-a', 'build-impl-b']])
    await tool.execute({ seat: 'build-arch', agent: 'build-impl-b' }, { agent: root })
    expect(store.readSeatsSync('seat-root').map((binding) => [binding.seatId, binding.agentName]))
      .toEqual([['build-arch', 'build-impl-b']])
  })

  it('keeps both bindings when two swarm_seat calls run concurrently', async () => {
    const { store } = await preparedStore()
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    await Promise.all([
      tool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root }),
      tool.execute({ seat: 'build-impl-b', agent: 'build-impl-b' }, { agent: root }),
    ])
    expect(store.readSeatsSync('seat-root').map((binding) => binding.seatId).sort())
      .toEqual(['build-impl-a', 'build-impl-b'])
  })

  it('rejects empty/unknown seats and invalid agent names before touching storage', async () => {
    const { store } = await preparedStore()
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    await expect(tool.execute({}, { agent: root })).rejects.toThrow(/seat is required/)
    await expect(tool.execute({ seat: 'nope', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/unknown seat "nope" for direction build/)
    await expect(tool.execute({ seat: 'research-src-a', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/unknown seat "research-src-a" for direction build/)
    await expect(tool.execute({ seat: 'build-impl-a' }, { agent: root })).rejects.toThrow(/agent is required/)
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'lead' }, { agent: root })).rejects.toThrow(/reserved/)
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'Bad_Name' }, { agent: root })).rejects.toThrow(/must match/)
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: {} }))
      .rejects.toThrow(/needs a calling conversation/)
    expect(store.readSeatsSync('seat-root')).toEqual([])
  })

  it('requires a current direction and refuses non-swarm or subagent callers', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/no swarm direction is selected/)

    const { store: prepared } = await preparedStore()
    const preparedTool = createSwarmSeatTool(prepared, directions, { presetOf, hostCtx: runtimeHost() })
    await expect(preparedTool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, {
      agent: agentOf('plain-root', { header: { agentPreset: 'standard' } }),
    })).rejects.toThrow(/only available in swarm mode/)
    await expect(preparedTool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, {
      agent: agentOf('child-root', { header: { origin: 'subagent', agentPreset: 'swarm' } }),
    })).rejects.toThrow(/main agent/)
    await expect(preparedTool.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, {
      agent: agentOf('side-root', { header: { origin: 'side', agentPreset: 'swarm' } }),
    })).rejects.toThrow(/main agent/)
    expect(prepared.readSeatsSync('seat-root')).toEqual([])
  })

  it('refuses to bind when the catalog is unavailable or the child is not a started direct subagent', async () => {
    const { store } = await preparedStore()
    const missing = createSwarmSeatTool(store, directions, { presetOf, hostCtx: { get: () => undefined } })
    await expect(missing.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/subagent catalog is unavailable/)
    const noHost = createSwarmSeatTool(store, directions, { presetOf })
    await expect(noHost.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/subagent catalog is unavailable/)
    const failing = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost({ fail: true }) })
    await expect(failing.execute({ seat: 'build-impl-a', agent: 'build-impl-a' }, { agent: root }))
      .rejects.toThrow(/subagent catalog failed/)
    const tool = createSwarmSeatTool(store, directions, { presetOf, hostCtx: runtimeHost() })
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'ghost' }, { agent: root }))
      .rejects.toThrow(/no started direct subagent named "ghost"/)
    await expect(tool.execute({ seat: 'build-impl-a', agent: 'deep-agent' }, { agent: root }))
      .rejects.toThrow(/no started direct subagent named "deep-agent"/)
    expect(store.readSeatsSync('seat-root')).toEqual([])
  })
})

describe('/swarm command', () => {
  const presetSwarm = (): string => 'swarm'

  it('starts with no direction, lists directions and switches', async () => {
    const store = new FormationStore(tempDir())
    const command = createSwarmCommand(store, directions, modes, { presetOf: presetSwarm })
    const initial = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: 'status' })
    expect(initial.kind).toBe('success')
    expect(initial.text).toContain('当前方向：未选择')
    const bare = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: '' })
    expect(bare.kind).toBe('success')
    expect(bare.text).toContain('当前模式：蜂群模式')

    const list = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: 'list' })
    expect(list.text).toContain('independent')
    expect(list.text).toContain('research')

    const selected = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: 'direction review' })
    expect(selected.kind).toBe('success')
    expect(selected.text).toContain('审查审计')
    expect(selected.text).toContain('不会自动取消或重启')
    expect(selected.text).toContain('计划闸门（提示词要求）：问题按严重度分级、至少一个独立裁决、只读')
    expect(selected.text).not.toContain('必须闸门')
    expect(store.readSync('cmd-s1')).toMatchObject({ direction: 'review', source: 'user' })

    const status = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: 'status' })
    expect(status.text).toContain('当前方向：审查审计')
    expect(status.text).toContain('计划闸门（提示词要求）：问题按严重度分级、至少一个独立裁决、只读')
    expect(status.text).not.toContain('必须闸门')
    expect(status.text).toContain('逻辑 / 兼容(review-logic，独立模型/medium)')
    expect(status.text).toContain('安全(review-security，独立模型/high)')
    expect(status.text).toContain('独立裁决(review-verdict，独立模型/high)')
  })

  it('reports invalid input and refuses direction changes outside swarm mode', async () => {
    const store = new FormationStore(tempDir())
    const command = createSwarmCommand(store, directions, modes, { presetOf: presetSwarm })
    const missing = await command.handler({ agent: { id: 'cmd-s2' }, rawInput: 'direction' })
    expect(missing.kind).toBe('error')
    const unknown = await command.handler({ agent: { id: 'cmd-s2' }, rawInput: 'direction nope' })
    expect(unknown.kind).toBe('error')
    const help = await command.handler({ agent: { id: 'cmd-s2' }, rawInput: 'help' })
    expect(help.text).toContain('direction <id>')
    expect(help.text).toContain('swarm / swarm-pro')
    expect(help.text).not.toContain('轻量')

    const plain = createSwarmCommand(store, directions, modes, { presetOf: () => 'standard' })
    const refused = await plain.handler({ agent: { id: 'cmd-s3' }, rawInput: 'direction build' })
    expect(refused.kind).toBe('error')
    expect(refused.text).toContain('不是蜂群模式')
    expect(store.readSync('cmd-s3')).toBeNull()

    const unknownMode = createSwarmCommand(store, directions, modes, { presetOf: () => null })
    const unknownRefused = await unknownMode.handler({ agent: { id: 'cmd-s4' }, rawInput: 'direction build' })
    expect(unknownRefused.kind).toBe('error')
    expect(unknownRefused.text).toContain('不是蜂群模式')
    expect(store.readSync('cmd-s4')).toBeNull()

    const fromChild = createSwarmCommand(store, directions, modes, {
      presetOf: presetSwarm,
      originOf: () => 'subagent',
    })
    const childRefused = await fromChild.handler({ agent: { id: 'cmd-s5' }, rawInput: 'direction build' })
    expect(childRefused.kind).toBe('error')
    expect(childRefused.text).toContain('主会话')
    expect(store.readSync('cmd-s5')).toBeNull()
  })
})

describe('dynamic system prompt sections', () => {
  const sessionPresets = new WeakMap<object, string>()
  const ctx = {
    get(name: string): unknown {
      if (name === 'agentPresets') {
        return { presetForSession: (session: object) => sessionPresets.get(session) ?? null }
      }
      return undefined
    },
  } as unknown as Context

  function sections(store: FormationStore) {
    return createSwarmPromptSections({
      presetOf: (session) => presetOfSession(ctx, session),
      store,
      modes,
      directions,
    })
  }

  it('renders usage only for the root of a swarm session', () => {
    const store = new FormationStore(tempDir())
    const list = sections(store)
    const usage = list.find((section) => section.name === 'swarm-formation:usage')
    const direction = list.find((section) => section.name === 'swarm-formation:direction')
    expect(usage?.order).toBe(15000)
    expect(direction?.order).toBe(15010)

    const swarmSession = { header: { agentPreset: 'swarm' } }
    sessionPresets.set(swarmSession, 'swarm')
    expect(usage?.text({ agent: { id: 'p1', session: swarmSession } })).toContain('swarm_form')
    expect(usage?.text({ agent: { id: 'p1', session: swarmSession } })).toContain('swarm_receipt')
    expect(usage?.text({ agent: { id: 'c1', session: { header: { origin: 'subagent', agentPreset: 'swarm' } } } })).toBe('')
    expect(usage?.text({ agent: { id: 'side1', session: { header: { origin: 'side', agentPreset: 'swarm' } } } })).toBe('')
    expect(usage?.text({ agent: { id: 'plain', session: { header: { agentPreset: 'standard' } } } })).toBe('')
  })

  it('renders the selected direction, switches it and retires it when there is none', async () => {
    const store = new FormationStore(tempDir())
    const list = sections(store)
    const direction = list.find((section) => section.name === 'swarm-formation:direction')!
    const swarmSession = { header: { agentPreset: 'swarm' } }
    sessionPresets.set(swarmSession, 'swarm')
    const agent = { id: 'p2', session: swarmSession }

    expect(direction.text({ agent })).toBe('')
    await store.write('p2', 'research', 'tool')
    const research = direction.text({ agent })
    expect(research).toContain('研究取证')
    expect(research).toContain('证据矩阵')
    expect(research).toContain('主理人指引')

    await store.write('p2', 'build', 'user')
    const build = direction.text({ agent })
    expect(build).toContain('工程交付')
    expect(build).not.toContain('研究取证')

    await store.write('p2', 'nope', 'user')
    expect(direction.text({ agent })).toBe('')

    await store.write('p2', 'review', 'user')
    expect(direction.text({ agent: { id: 'p2', session: { header: { origin: 'subagent', agentPreset: 'swarm' } } } })).toBe('')
  })

  it('prefers the live agentPresets projection over the creation header', () => {
    const store = new FormationStore(tempDir())
    const usage = sections(store).find((section) => section.name === 'swarm-formation:usage')!
    const switched = { header: { agentPreset: 'standard' } }
    sessionPresets.set(switched, 'swarm')
    expect(usage.text({ agent: { id: 'p3', session: switched } })).toContain('蜂群模式')

    const locked = { header: { agentPreset: 'standard' } }
    sessionPresets.set(locked, 'standard')
    expect(usage.text({ agent: { id: 'p4', session: locked } })).toBe('')
  })

  it('classifies only the root of a swarm session as a swarm root', () => {
    const root = { header: { agentPreset: 'swarm' } }
    sessionPresets.set(root, 'swarm')
    expect(isSwarmRootSession(ctx, root)).toBe(true)
    expect(isSwarmRootSession(ctx, { header: { origin: 'subagent', agentPreset: 'swarm' } })).toBe(false)
    expect(isSwarmRootSession(ctx, { header: { origin: 'side', agentPreset: 'swarm' } })).toBe(false)
    expect(isSwarmRootSession(ctx, { header: { agentPreset: 'standard' } })).toBe(false)
    expect(isSwarmRootSession(ctx, null)).toBe(false)
  })
})

describe('generated patch', () => {
  it('declares the two mode presets (no lightweight preset) plus the Host row', () => {
    const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
    expect(patch.match(/- id: preset-(?:swarm-lite|swarm|swarm-pro)\b/g)).toHaveLength(2)
    expect(patch).not.toContain('- id: preset-swarm-lite')
    expect(patch).toContain('- id: preset-swarm')
    expect(patch).toContain('- id: preset-swarm-pro')
    expect(patch).not.toContain('- id: preset-standard')
    expect(patch).toContain([
      '- id: swarm-formation',
      "      name: '@jiyr0119/dsh-swarm-preset'",
    ].join('\n'))
  })
})

function seatRuntimeFixture(overrides: Partial<SeatRuntime> = {}): SeatRuntime {
  return {
    seatId: 'build-impl-a',
    agentId: 'c1',
    agentName: 'build-impl-a',
    running: true,
    live: true,
    tokens: 400,
    steps: 5,
    turns: 2,
    durationMs: 6000,
    createdAt: 1_700_000_000_000,
    lastTurnEndedAt: null,
    lastTurnCompleted: null,
    activeSince: 1_700_000_008_000,
    model: 'model-new',
    provider: 'prov-b',
    effort: 'high',
    inherited: false,
    inheritedEventCount: 0,
    timelineEnd: 1_700_000_010_000,
    ...overrides,
  }
}

const SNAPSHOT_BASE = { swarm: true, preset: 'swarm', mode: null, direction: null, directions: [] }

function snapshotWithRuntime(seatRuntime: unknown): string {
  return JSON.stringify({ ...SNAPSHOT_BASE, seatRuntime })
}

describe('seatRuntime snapshot parsing', () => {
  it('parses and passes through a valid seatRuntime array (up to 16) and keeps old minimal snapshots valid', () => {
    const first = seatRuntimeFixture()
    const second = seatRuntimeFixture({
      seatId: 'build-impl-b',
      agentId: 'c2',
      agentName: 'worker-b',
      running: false,
      live: false,
      lastTurnEndedAt: 1_700_000_009_000,
      lastTurnCompleted: true,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: 1_700_000_009_000,
    })
    expect(parseFormationSnapshot(snapshotWithRuntime([first, second]))?.seatRuntime).toEqual([first, second])
    expect(parseFormationSnapshot(snapshotWithRuntime([]))?.seatRuntime).toEqual([])
    const sixteen = Array.from({ length: MAX_SEAT_RUNTIME }, (_, index) => seatRuntimeFixture({
      seatId: `seat-${index}`,
      agentId: `a-${index}`,
    }))
    expect(parseFormationSnapshot(snapshotWithRuntime(sixteen))?.seatRuntime).toHaveLength(MAX_SEAT_RUNTIME)
    const legacy = parseFormationSnapshot(JSON.stringify(SNAPSHOT_BASE))
    expect(legacy).not.toBeNull()
    expect(legacy?.seatRuntime).toBeUndefined()
  })

  it('rejects any malformed seatRuntime item or list by rejecting the whole snapshot', () => {
    const base = seatRuntimeFixture() as unknown as Record<string, unknown>
    const without = (key: string): Record<string, unknown> => {
      const copy = { ...base }
      delete copy[key]
      return copy
    }
    const bad: unknown[] = [
      null,
      'nope',
      {},
      [null],
      ['nope'],
      [{}],
      [without('seatId')],
      [without('agentId')],
      [without('agentName')],
      [without('running')],
      [without('live')],
      [without('inherited')],
      [without('lastTurnCompleted')],
      [without('tokens')],
      [without('steps')],
      [without('turns')],
      [without('durationMs')],
      [without('createdAt')],
      [without('lastTurnEndedAt')],
      [without('activeSince')],
      [without('inheritedEventCount')],
      [without('timelineEnd')],
      [without('model')],
      [without('provider')],
      [without('effort')],
      [{ ...base, seatId: '' }],
      [{ ...base, seatId: '   ' }],
      [{ ...base, agentId: '' }],
      [{ ...base, agentName: 7 }],
      [{ ...base, running: 'running' }],
      [{ ...base, running: 1 }],
      [{ ...base, live: 'true' }],
      [{ ...base, inherited: 'false' }],
      [{ ...base, lastTurnCompleted: 0 }],
      [{ ...base, tokens: -1 }],
      [{ ...base, tokens: 1.5 }],
      [{ ...base, tokens: '400' }],
      [{ ...base, steps: 1.5 }],
      [{ ...base, steps: -1 }],
      [{ ...base, turns: 2.5 }],
      [{ ...base, durationMs: -1 }],
      [{ ...base, durationMs: 1.5 }],
      [{ ...base, createdAt: 1.5 }],
      [{ ...base, createdAt: -1 }],
      [{ ...base, lastTurnEndedAt: -5 }],
      [{ ...base, lastTurnEndedAt: 1.5 }],
      [{ ...base, activeSince: -1 }],
      [{ ...base, activeSince: 1.5 }],
      [{ ...base, inheritedEventCount: -1 }],
      [{ ...base, inheritedEventCount: 1.5 }],
      [{ ...base, timelineEnd: -1 }],
      [{ ...base, timelineEnd: 1.5 }],
      [{ ...base, model: 1 }],
      [{ ...base, provider: [] }],
      [{ ...base, effort: {} }],
      Array.from({ length: MAX_SEAT_RUNTIME + 1 }, (_, index) => ({
        ...base,
        seatId: `seat-${index}`,
        agentId: `a-${index}`,
      })),
    ]
    for (const seatRuntime of bad) {
      expect(parseFormationSnapshot(snapshotWithRuntime(seatRuntime)), JSON.stringify(seatRuntime)).toBeNull()
    }
  })
})

function agentNodeFixture(overrides: Partial<AgentNode> = {}): AgentNode {
  return {
    agentId: 'n1',
    agentName: 'build-impl-a',
    parentId: 'root',
    depth: 1,
    seatId: 'build-impl-a',
    seatSource: 'name',
    running: true,
    live: true,
    tokens: 400,
    steps: 5,
    turns: 2,
    durationMs: 6000,
    createdAt: 1_700_000_000_000,
    lastTurnEndedAt: null,
    lastTurnCompleted: null,
    activeSince: 1_700_000_008_000,
    model: 'model-new',
    provider: 'prov-b',
    effort: 'high',
    inherited: false,
    inheritedEventCount: 0,
    timelineEnd: 1_700_000_010_000,
    ...overrides,
  }
}

function snapshotWithAgentNodes(agentNodes: unknown): string {
  return JSON.stringify({ ...SNAPSHOT_BASE, agentNodes })
}

describe('agentNodes snapshot parsing', () => {
  it('parses and passes through a valid agentNodes array (up to 32) and keeps old minimal snapshots valid', () => {
    const first = agentNodeFixture()
    const second = agentNodeFixture({
      agentId: 'n2',
      agentName: 'worker-2',
      parentId: null,
      depth: 2,
      seatId: null,
      seatSource: null,
      running: false,
      live: false,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: 1_700_000_005_000,
      lastTurnCompleted: true,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: 1_700_000_005_000,
    })
    expect(parseFormationSnapshot(snapshotWithAgentNodes([first, second]))?.agentNodes).toEqual([first, second])
    expect(parseFormationSnapshot(snapshotWithAgentNodes([]))?.agentNodes).toEqual([])
    const maxNodes = Array.from({ length: MAX_AGENT_NODES }, (_, index) => agentNodeFixture({
      agentId: `a-${index}`,
      agentName: `n-${index}`,
      seatId: null,
      seatSource: null,
    }))
    expect(parseFormationSnapshot(snapshotWithAgentNodes(maxNodes))?.agentNodes).toHaveLength(MAX_AGENT_NODES)
    // A root-like node (parentId null, depth 0, seat null/null) with every optional
    // runtime field explicitly null is valid; a tool seat is a valid seat source.
    const bare = agentNodeFixture({
      agentId: 'root-ish',
      agentName: 'lead',
      parentId: null,
      depth: 0,
      seatId: null,
      seatSource: null,
      running: null,
      live: null,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    })
    const tool = agentNodeFixture({ agentId: 'n3', agentName: 'worker-3', seatId: 'build-impl-b', seatSource: 'tool' })
    expect(parseFormationSnapshot(snapshotWithAgentNodes([bare, tool]))?.agentNodes).toEqual([bare, tool])
    // Legacy snapshots without agentNodes remain valid and keep the field absent.
    const legacy = parseFormationSnapshot(JSON.stringify(SNAPSHOT_BASE))
    expect(legacy).not.toBeNull()
    expect(legacy?.agentNodes).toBeUndefined()
  })

  it('rejects any malformed agentNodes item or list by rejecting the whole snapshot', () => {
    const base = agentNodeFixture() as unknown as Record<string, unknown>
    const without = (key: string): Record<string, unknown> => {
      const copy = { ...base }
      delete copy[key]
      return copy
    }
    const bad: unknown[] = [
      null,
      'nope',
      {},
      42,
      [null],
      ['nope'],
      [{}],
      [without('agentId')],
      [without('agentName')],
      [without('parentId')],
      [without('depth')],
      [without('seatId')],
      [without('seatSource')],
      [without('running')],
      [without('live')],
      [without('tokens')],
      [without('steps')],
      [without('turns')],
      [without('durationMs')],
      [without('createdAt')],
      [without('lastTurnEndedAt')],
      [without('lastTurnCompleted')],
      [without('activeSince')],
      [without('model')],
      [without('provider')],
      [without('effort')],
      [without('inherited')],
      [without('inheritedEventCount')],
      [without('timelineEnd')],
      [{ ...base, agentId: '' }],
      [{ ...base, agentId: '   ' }],
      [{ ...base, agentId: 5 }],
      [{ ...base, agentName: '' }],
      [{ ...base, agentName: '   ' }],
      [{ ...base, agentName: null }],
      [{ ...base, parentId: '' }],
      [{ ...base, parentId: '   ' }],
      [{ ...base, parentId: false }],
      [{ ...base, depth: -1 }],
      [{ ...base, depth: 1.5 }],
      [{ ...base, depth: '1' }],
      [{ ...base, depth: null }],
      // seatId and seatSource must be set or null together.
      [{ ...base, seatId: null }],
      [{ ...base, seatSource: null }],
      [{ ...base, seatSource: 'guess' }],
      [{ ...base, seatSource: 1 }],
      [{ ...base, seatId: 'Build_Impl_A' }],
      [{ ...base, seatId: '' }],
      [{ ...base, seatId: 5 }],
      [{ ...base, running: 'running' }],
      [{ ...base, running: 1 }],
      [{ ...base, live: 'true' }],
      [{ ...base, inherited: 'false' }],
      [{ ...base, lastTurnCompleted: 0 }],
      [{ ...base, tokens: -1 }],
      [{ ...base, tokens: 1.5 }],
      [{ ...base, tokens: '400' }],
      [{ ...base, steps: 1.5 }],
      [{ ...base, steps: -1 }],
      [{ ...base, turns: 2.5 }],
      [{ ...base, durationMs: -1 }],
      [{ ...base, durationMs: 1.5 }],
      [{ ...base, createdAt: -1 }],
      [{ ...base, createdAt: 1.5 }],
      [{ ...base, lastTurnEndedAt: -5 }],
      [{ ...base, lastTurnEndedAt: 1.5 }],
      [{ ...base, activeSince: -1 }],
      [{ ...base, activeSince: 1.5 }],
      [{ ...base, inheritedEventCount: -1 }],
      [{ ...base, inheritedEventCount: 1.5 }],
      [{ ...base, timelineEnd: -1 }],
      [{ ...base, timelineEnd: 1.5 }],
      [{ ...base, model: 1 }],
      [{ ...base, provider: [] }],
      [{ ...base, effort: {} }],
      Array.from({ length: MAX_AGENT_NODES + 1 }, (_, index) => ({
        ...base,
        agentId: `a-${index}`,
        agentName: `n-${index}`,
        seatId: null,
        seatSource: null,
      })),
    ]
    for (const agentNodes of bad) {
      expect(parseFormationSnapshot(snapshotWithAgentNodes(agentNodes)), JSON.stringify(agentNodes)).toBeNull()
    }
  })
})

describe('collectSeatRuntime', () => {
  const observedAtMs = 1_700_000_010_000
  const zeroUsage = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  const RUNTIME_KEYS = [
    'seatId',
    'agentId',
    'agentName',
    'running',
    'live',
    'tokens',
    'steps',
    'turns',
    'durationMs',
    'createdAt',
    'lastTurnEndedAt',
    'lastTurnCompleted',
    'activeSince',
    'model',
    'provider',
    'effort',
    'inherited',
    'inheritedEventCount',
    'timelineEnd',
  ].sort()
  const disposeKey = (Symbol as unknown as { dispose: symbol }).dispose

  function allNullRuntime(seat: { seatId: string; agentId: string; agentName: string }): SeatRuntime {
    return {
      seatId: seat.seatId,
      agentId: seat.agentId,
      agentName: seat.agentName,
      running: null,
      live: null,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    }
  }

  function seat(seatId: string, agentId: string, agentName = seatId): SeatAssignment {
    return { seatId, agentId, agentName, source: 'name', boundAt: '2026-01-01T00:00:00.000Z' }
  }

  it('reads live sessions and agents, sums tokens and derives duration/model/timeline (fixture A)', async () => {
    const runningSession = {
      header: { id: 'c1', createdAt: 1_700_000_000_000, isSeeded: false },
      inheritedEventCount: 0,
    }
    const idleSession = {
      header: { id: 'c2', createdAt: 1_700_000_001_000, isSeeded: false },
      inheritedEventCount: 0,
    }
    const projectionsBySession = new Map<unknown, unknown>([
      [runningSession, {
        asOfSeq: 9,
        values: {
          tokenUsage: { uncachedInputTokens: 120, outputTokens: 30, cacheReadTokens: 200, cacheWriteTokens: 50 },
          sessionStats: { turns: 2, steps: 5, llmMs: 1, toolMs: 2, ttftMs: 3, ttftSteps: 4, decodeMs: 5, decodeTokens: 6 },
          subagentTiming: { settledMs: 4000, active: { since: 1_700_000_008_000, through: 1_700_000_009_000 } },
          modelSelection: {
            lastUsed: { provider: 'prov-old', model: 'model-old', reasoningEffort: 'low' },
            next: { provider: 'prov-b', model: 'model-new', reasoningEffort: 'high' },
          },
          agentPreset: 'swarm',
        },
        meta: {},
      }],
      [idleSession, {
        asOfSeq: 4,
        values: {
          tokenUsage: { uncachedInputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
          sessionStats: { turns: 1, steps: 3 },
          subagentTiming: { settledMs: 5000, lastTurnCompleted: true, lastTurnEndedAt: 1_700_000_007_000 },
          modelSelection: { lastUsed: { provider: 'prov-used', model: 'model-used' }, next: null },
        },
        meta: {},
      }],
    ])
    const getProjections = vi.fn((session: unknown, _keys?: readonly string[]) => projectionsBySession.get(session))
    const sessionsGet = vi.fn((id: string) => id === 'c1' ? runningSession : id === 'c2' ? idleSession : undefined)
    const agentsGet = vi.fn((id: string) => ({ c1: { status: 'running' }, c2: { status: 'idle' } } as Record<string, unknown>)[id])
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: agentsGet },
      sessionProjections: { getProjections },
    })
    const result = await collectSeatRuntime(
      host,
      'root',
      [seat('build-impl-a', 'c1'), seat('build-impl-b', 'c2')],
      observedAtMs,
      signal,
    )
    expect(getProjections).toHaveBeenCalledTimes(2)
    for (const call of getProjections.mock.calls) {
      expect(call[1]).toEqual([...SEAT_PROJECTION_KEYS])
    }
    expect(result).toEqual([
      {
        seatId: 'build-impl-a',
        agentId: 'c1',
        agentName: 'build-impl-a',
        running: true,
        live: true,
        tokens: 400,
        steps: 5,
        turns: 2,
        durationMs: 6000,
        createdAt: 1_700_000_000_000,
        lastTurnEndedAt: null,
        lastTurnCompleted: null,
        activeSince: 1_700_000_008_000,
        model: 'model-new',
        provider: 'prov-b',
        effort: 'high',
        inherited: false,
        inheritedEventCount: 0,
        timelineEnd: observedAtMs,
      },
      {
        seatId: 'build-impl-b',
        agentId: 'c2',
        agentName: 'build-impl-b',
        running: false,
        live: true,
        tokens: 15,
        steps: 3,
        turns: 1,
        durationMs: 5000,
        createdAt: 1_700_000_001_000,
        lastTurnEndedAt: 1_700_000_007_000,
        lastTurnCompleted: true,
        activeSince: null,
        model: 'model-used',
        provider: 'prov-used',
        effort: null,
        inherited: false,
        inheritedEventCount: 0,
        timelineEnd: 1_700_000_007_000,
      },
    ])
    // Own headers carry createdAt, so the root catalog is never consulted.
    expect(sessionsGet).not.toHaveBeenCalledWith('root')
  })

  it('batches cold headers once, reads the projection cache, and deep-reads only incomplete seats (fixture B)', async () => {
    const header1 = { id: 'cold-1', createdAt: 1_700_000_002_000, isSeeded: false }
    const header2 = { id: 'cold-2', createdAt: 1_700_000_003_000, isSeeded: false }
    const sessionsGet = vi.fn((_id: string) => undefined)
    const agentsGet = vi.fn((_id: string) => undefined)
    const filterSessions = vi.fn(async (_filters: unknown, _signal?: AbortSignal) => [
      { header: header1, live: false, persisted: true },
      { header: header2, live: false, persisted: true },
    ])
    const getProjectionsFromCache = vi.fn((header: unknown) => {
      if (header === header1) {
        return {
          values: {
            sessionStats: { turns: 1, steps: 2 },
            modelSelection: { lastUsed: { provider: 'prov-cache', model: 'model-cache' }, next: null },
            // Closed turn without an end time: triggers the deep read even though
            // all three core keys would otherwise be present.
            subagentTiming: { settledMs: 900, lastTurnCompleted: true },
          },
        }
      }
      return {
        values: {
          tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 },
          sessionStats: { turns: 2, steps: 4 },
          subagentTiming: { settledMs: 700, lastTurnCompleted: true, lastTurnEndedAt: 1_700_000_004_000 },
          modelSelection: { lastUsed: null, next: { provider: 'prov-next', model: 'model-next', reasoningEffort: 'medium' } },
        },
      }
    })
    const data1 = { kind: 'cold-data-1' }
    const deepValues = {
      tokenUsage: { uncachedInputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40 },
      sessionStats: { turns: 3, steps: 6 },
      subagentTiming: { settledMs: 1200, lastTurnCompleted: true, lastTurnEndedAt: 1_700_000_005_000 },
      modelSelection: { lastUsed: { provider: 'prov-deep', model: 'model-deep' }, next: null },
    }
    const getProjections = vi.fn((subject: unknown) => {
      if (subject === data1) return { values: deepValues }
      throw new Error('unexpected projection subject')
    })
    const dispose = vi.fn()
    const observeSession = vi.fn(async (id: string, _options?: { signal?: AbortSignal; projectionMode?: 'all' | 'none' }) => {
      if (id !== 'cold-1') throw new Error('a complete cache read must not be observed')
      return { header: header1, inheritedEventCount: 0, data: data1, [disposeKey]: dispose }
    })
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: agentsGet },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections, getProjectionsFromCache },
    })
    const result = await collectSeatRuntime(
      host,
      'root',
      [seat('build-impl-a', 'cold-1'), seat('build-impl-b', 'cold-2', 'worker-b')],
      observedAtMs,
      signal,
    )
    expect(filterSessions).toHaveBeenCalledTimes(1)
    expect(filterSessions).toHaveBeenCalledWith([{ kind: 'id', values: ['cold-1', 'cold-2'] }], signal)
    expect(getProjectionsFromCache).toHaveBeenCalledTimes(2)
    expect(getProjectionsFromCache).toHaveBeenCalledWith(header1, [...SEAT_PROJECTION_KEYS], { acceptLowerFormatVersion: true })
    expect(getProjectionsFromCache).toHaveBeenCalledWith(header2, [...SEAT_PROJECTION_KEYS], { acceptLowerFormatVersion: true })
    // Only cold-1 needed the live observation; cold-2's cache view was complete.
    expect(observeSession).toHaveBeenCalledTimes(1)
    expect(observeSession).toHaveBeenCalledWith('cold-1', { signal, projectionMode: 'none' })
    expect(getProjections).toHaveBeenCalledTimes(1)
    expect(getProjections).toHaveBeenCalledWith(data1, [...SEAT_PROJECTION_KEYS])
    expect(dispose).toHaveBeenCalledTimes(1)
    // Both headers carried createdAt, so the root catalog was not read.
    expect(sessionsGet).not.toHaveBeenCalledWith('root')
    expect(result).toEqual([
      {
        seatId: 'build-impl-a',
        agentId: 'cold-1',
        agentName: 'build-impl-a',
        running: false,
        live: false,
        // The deep read supplies tokenUsage and overrides the partial cache.
        tokens: 100,
        steps: 6,
        turns: 3,
        durationMs: 1200,
        createdAt: 1_700_000_002_000,
        lastTurnEndedAt: 1_700_000_005_000,
        lastTurnCompleted: true,
        activeSince: null,
        model: 'model-deep',
        provider: 'prov-deep',
        effort: null,
        inherited: false,
        inheritedEventCount: 0,
        timelineEnd: 1_700_000_005_000,
      },
      {
        seatId: 'build-impl-b',
        agentId: 'cold-2',
        agentName: 'worker-b',
        running: false,
        live: false,
        tokens: 10,
        steps: 4,
        turns: 2,
        durationMs: 700,
        createdAt: 1_700_000_003_000,
        lastTurnEndedAt: 1_700_000_004_000,
        lastTurnCompleted: true,
        activeSince: null,
        model: 'model-next',
        provider: 'prov-next',
        effort: 'medium',
        inherited: false,
        // No observation ran for cold-2, so the exact inherited prefix is unknown.
        inheritedEventCount: null,
        timelineEnd: 1_700_000_004_000,
      },
    ])
  })

  it('marks fork-inherited seats from header.isSeeded and keeps inherited totals with the own createdAt', async () => {
    const forkSession = {
      header: { id: 'fork-1', createdAt: 1_700_000_006_000, isSeeded: true },
      inheritedEventCount: 12,
    }
    const getProjections = vi.fn((_session: unknown) => ({
      values: {
        tokenUsage: { uncachedInputTokens: 1000, outputTokens: 500, cacheReadTokens: 2000, cacheWriteTokens: 0 },
        sessionStats: { turns: 7, steps: 15 },
        subagentTiming: {
          settledMs: 2500,
          active: { since: 1_700_000_009_000, through: 1_700_000_009_500 },
          lastTurnCompleted: false,
        },
        modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
      },
    }))
    const sessionsGet = vi.fn((id: string) => id === 'fork-1' ? forkSession : undefined)
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: (id: string) => id === 'fork-1' ? { status: 'running' } : undefined },
      sessionProjections: { getProjections },
    })
    const result = await collectSeatRuntime(host, 'root', [seat('build-impl-a', 'fork-1')], observedAtMs, signal)
    expect(getProjections).toHaveBeenCalledTimes(1)
    expect(result[0]).toMatchObject({
      running: true,
      live: true,
      // Fork totals include the inherited parent history, exactly as projected.
      tokens: 3500,
      steps: 15,
      turns: 7,
      inherited: true,
      inheritedEventCount: 12,
      // Creation time stays the child's own header, not the root catalog.
      createdAt: 1_700_000_006_000,
      durationMs: 3500,
      activeSince: 1_700_000_009_000,
      lastTurnCompleted: false,
      lastTurnEndedAt: null,
      timelineEnd: observedAtMs,
    })
    expect(sessionsGet).not.toHaveBeenCalledWith('root')
  })

  it('derives inherited from the observation prefix only when the header flag is unreadable', async () => {
    const header = { id: 'cold-fork', createdAt: 1_700_000_002_000 }
    const data = { kind: 'obs-data' }
    const dispose = vi.fn()
    const getProjectionsFromCache = vi.fn(() => undefined)
    const getProjections = vi.fn((subject: unknown) => {
      if (subject === data) {
        return {
          values: {
            tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 },
            sessionStats: { turns: 1, steps: 1 },
            subagentTiming: { settledMs: 100, lastTurnCompleted: true, lastTurnEndedAt: 1_700_000_001_500 },
          },
        }
      }
      return { values: {} }
    })
    const observeSession = vi.fn(async () => ({ header, inheritedEventCount: 4, data, [disposeKey]: dispose }))
    const host = fakeHost({
      sessions: { get: () => undefined },
      agents: { get: () => undefined },
      sessionQuery: {
        filterSessions: async () => [{ header, live: false, persisted: true }],
        observeSession,
      },
      sessionProjections: { getProjections, getProjectionsFromCache },
    })
    const result = await collectSeatRuntime(host, 'root', [seat('build-impl-a', 'cold-fork')], observedAtMs, signal)
    expect(observeSession).toHaveBeenCalledWith('cold-fork', { signal, projectionMode: 'none' })
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(result[0]).toMatchObject({
      running: false,
      live: false,
      inherited: true,
      inheritedEventCount: 4,
      tokens: 10,
      steps: 1,
      turns: 1,
      durationMs: 100,
      timelineEnd: 1_700_000_001_500,
    })

    // A header without the flag and a zero inherited prefix → unknown (null), never false.
    const zeroHeader = { id: 'cold-zero', createdAt: 1_700_000_002_000 }
    const zeroDispose = vi.fn()
    const zeroHost = fakeHost({
      sessions: { get: () => undefined },
      agents: { get: () => undefined },
      sessionQuery: {
        filterSessions: async () => [{ header: zeroHeader, live: false, persisted: true }],
        observeSession: async () => ({ header: zeroHeader, inheritedEventCount: 0, data: {}, [disposeKey]: zeroDispose }),
      },
      sessionProjections: {
        getProjections: () => ({
          values: {
            tokenUsage: zeroUsage,
            sessionStats: { turns: 0, steps: 0 },
            subagentTiming: { settledMs: 0 },
          },
        }),
        getProjectionsFromCache: () => undefined,
      },
    })
    const zeroResult = await collectSeatRuntime(zeroHost, 'root', [seat('build-impl-a', 'cold-zero')], observedAtMs, signal)
    expect(zeroDispose).toHaveBeenCalledTimes(1)
    expect(zeroResult[0]).toMatchObject({
      inherited: null,
      inheritedEventCount: 0,
      tokens: 0,
      steps: 0,
      turns: 0,
      durationMs: 0,
      timelineEnd: null,
    })
  })

  it('keeps cached data and falls back to catalog/header when observe fails, without throwing', async () => {
    const header1 = { id: 'cold-1', createdAt: 1_700_000_001_000, isSeeded: false }
    // No createdAt / isSeeded here: both createdAt and inherited must fall back.
    const header2 = { id: 'cold-2' }
    const rootSession = { header: { id: 'root', createdAt: 1, isSeeded: false } }
    const sessionsGet = vi.fn((id: string) => id === 'root' ? rootSession : undefined)
    const getProjections = vi.fn((subject: unknown) => {
      if (subject === rootSession) {
        return {
          values: {
            subagentCatalog: [
              { id: 'cold-2', createdAt: 1_700_000_008_000, mode: 'one-shot', name: 'unmatched-name' },
              { id: 'cold-1', createdAt: 1_700_000_099_000, mode: 'one-shot' },
              { id: 'never-assigned', createdAt: 1_700_000_077_000, mode: 'continuable', label: 'x', name: 'ghost-agent' },
            ],
          },
        }
      }
      throw new Error('a failed observation must not read projections')
    })
    const getProjectionsFromCache = vi.fn((header: unknown) => {
      if (header === header1) {
        return {
          values: {
            sessionStats: { turns: 1, steps: 2 },
            modelSelection: { lastUsed: { provider: 'prov-cache', model: 'model-cache' }, next: null },
            subagentTiming: { settledMs: 500, lastTurnCompleted: true },
          },
        }
      }
      return undefined
    })
    const observeSession = vi.fn(async (_id: string, _options?: { signal?: AbortSignal; projectionMode?: 'all' | 'none' }) => {
      throw new Error('observe exploded')
    })
    const filterSessions = vi.fn(async () => [
      { header: header1, live: false, persisted: true },
      { header: header2, live: false, persisted: true },
    ])
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: () => undefined },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections, getProjectionsFromCache },
    })
    const result = await collectSeatRuntime(
      host,
      'root',
      [seat('build-impl-a', 'cold-1'), seat('build-impl-b', 'cold-2')],
      observedAtMs,
      signal,
    )
    expect(observeSession).toHaveBeenCalledTimes(2)
    for (const call of observeSession.mock.calls) {
      expect(call[1]).toEqual({ signal, projectionMode: 'none' })
    }
    // Catalog read once for cold-2 (cold-1 had its own createdAt).
    expect(sessionsGet).toHaveBeenCalledWith('root')
    expect(getProjections).toHaveBeenCalledTimes(1)
    expect(getProjections).toHaveBeenCalledWith(rootSession, ['subagentCatalog'])
    expect(result[0]).toEqual({
      seatId: 'build-impl-a',
      agentId: 'cold-1',
      agentName: 'build-impl-a',
      running: false,
      live: false,
      tokens: null,
      steps: 2,
      turns: 1,
      durationMs: 500,
      createdAt: 1_700_000_001_000,
      lastTurnEndedAt: null,
      lastTurnCompleted: true,
      activeSince: null,
      model: 'model-cache',
      provider: 'prov-cache',
      effort: null,
      inherited: false,
      inheritedEventCount: null,
      timelineEnd: null,
    })
    expect(result[1]).toEqual({
      seatId: 'build-impl-b',
      agentId: 'cold-2',
      agentName: 'build-impl-b',
      running: false,
      live: false,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: 1_700_000_008_000,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    })
    expect(JSON.stringify(result)).not.toContain('ghost-agent')
    expect(JSON.stringify(result)).not.toContain('unmatched-name')
    expect(JSON.stringify(result)).not.toContain('never-assigned')
  })

  it('degrades to null when services are missing or fail instead of faking false values', async () => {
    const assignment = seat('build-impl-a', 'c1')
    const empty = allNullRuntime(assignment)
    expect(await collectSeatRuntime(undefined, 'root', [assignment], observedAtMs, signal)).toEqual([empty])
    expect(await collectSeatRuntime(fakeHost({}), 'root', [assignment], observedAtMs, signal)).toEqual([empty])

    const allFail = fakeHost({
      sessions: { get: () => { throw new Error('sessions down') } },
      agents: { get: () => { throw new Error('agents down') } },
      sessionQuery: {
        filterSessions: () => { throw new Error('query down') },
        observeSession: () => { throw new Error('observe down') },
      },
      sessionProjections: {
        getProjections: () => { throw new Error('projection down') },
        getProjectionsFromCache: () => { throw new Error('cache down') },
      },
    })
    expect(await collectSeatRuntime(allFail, 'root', [assignment], observedAtMs, signal)).toEqual([empty])

    // sessions is available and reports no live session, but agents is missing:
    // neither `live` nor `running` may be reported as false.
    const sessionsOnly = fakeHost({
      sessions: { get: () => undefined },
      sessionQuery: { filterSessions: async () => [] },
      sessionProjections: {
        getProjections: () => ({ values: {} }),
        getProjectionsFromCache: () => undefined,
      },
    })
    expect((await collectSeatRuntime(sessionsOnly, 'root', [assignment], observedAtMs, signal))[0]).toEqual({
      ...empty,
      live: null,
      running: null,
    })

    // Both primary services are available and clearly report nothing → explicit false.
    const bothEmpty = fakeHost({
      sessions: { get: () => undefined },
      agents: { get: () => undefined },
    })
    expect((await collectSeatRuntime(bothEmpty, 'root', [assignment], observedAtMs, signal))[0]).toMatchObject({
      live: false,
      running: false,
      tokens: null,
      steps: null,
      createdAt: null,
      inherited: null,
      timelineEnd: null,
    })

    // A live agent with an unrecognized status: live=true, running unknown (null).
    const unknownStatus = fakeHost({
      sessions: { get: () => ({ header: { createdAt: 1000, isSeeded: false } }) },
      agents: { get: () => ({ status: 'paused' }) },
    })
    expect((await collectSeatRuntime(unknownStatus, 'root', [assignment], observedAtMs, signal))[0]).toMatchObject({
      live: true,
      running: null,
      createdAt: 1000,
      inherited: false,
    })

    // No sessions service but a live agent: live is proven true, running is readable.
    const agentOnly = fakeHost({ agents: { get: () => ({ status: 'running' }) } })
    expect((await collectSeatRuntime(agentOnly, 'root', [assignment], observedAtMs, signal))[0]).toMatchObject({
      live: true,
      running: true,
      tokens: null,
      createdAt: null,
      inherited: null,
    })
  })

  it('returns one runtime per assigned seat in order, dedupes seat ids and never leaks other names', async () => {
    const sessions: Record<string, unknown> = {
      'c-assigned-a': { header: { id: 'c-assigned-a', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 },
      'c-assigned-b': { header: { id: 'c-assigned-b', createdAt: 2000, isSeeded: false }, inheritedEventCount: 0 },
      'c-unassigned': { header: { id: 'c-unassigned', createdAt: 3000, isSeeded: false }, inheritedEventCount: 0 },
    }
    const sessionsGet = vi.fn((id: string) => sessions[id])
    const agentsGet = vi.fn((id: string) => sessions[id] === undefined ? undefined : { status: 'idle' })
    const host = fakeHost({ sessions: { get: sessionsGet }, agents: { get: agentsGet } })
    const result = await collectSeatRuntime(
      host,
      'root',
      [
        seat('build-impl-a', 'c-assigned-a'),
        // Same seat id again: ignored, so its duplicate agent is never read.
        { seatId: 'build-impl-a', agentId: 'c-duplicate', agentName: 'dup-name', source: 'tool', boundAt: 't' },
        seat('build-impl-b', 'c-assigned-b', 'worker-b'),
      ],
      observedAtMs,
      signal,
    )
    expect(result.map((item) => [item.seatId, item.agentId, item.agentName])).toEqual([
      ['build-impl-a', 'c-assigned-a', 'build-impl-a'],
      ['build-impl-b', 'c-assigned-b', 'worker-b'],
    ])
    for (const item of result) {
      expect(Object.keys(item).sort()).toEqual(RUNTIME_KEYS)
    }
    expect(result[0]).toMatchObject({ running: false, live: true, tokens: null, createdAt: 1000, inherited: false, timelineEnd: null })
    expect(result[1]).toMatchObject({ running: false, live: true, tokens: null, createdAt: 2000, inherited: false, timelineEnd: null })
    expect(sessionsGet).not.toHaveBeenCalledWith('c-duplicate')
    expect(sessionsGet).not.toHaveBeenCalledWith('c-unassigned')
    expect(sessionsGet).not.toHaveBeenCalledWith('root')
    expect(agentsGet).not.toHaveBeenCalledWith('c-duplicate')
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('dup-name')
    expect(serialized).not.toContain('c-unassigned')
    expect(serialized).not.toContain('c-assigned-c')
  })

  it('returns [] for empty assignments without touching any service', async () => {
    const get = vi.fn(() => { throw new Error('empty input must not read services') })
    expect(await collectSeatRuntime({ get }, 'root', [], observedAtMs, signal)).toEqual([])
    expect(get).not.toHaveBeenCalled()
  })

  it('stops further reads once the signal is aborted and never throws', async () => {
    // Aborted before entry: no service is touched, but every seat still gets an entry.
    const preAborted = new AbortController()
    preAborted.abort()
    const get = vi.fn(() => { throw new Error('aborted read must not touch services') })
    const assignment = seat('build-impl-a', 'c1')
    expect(await collectSeatRuntime({ get }, 'root', [assignment], observedAtMs, preAborted.signal))
      .toEqual([allNullRuntime(assignment)])
    expect(get).not.toHaveBeenCalled()

    // Aborted while the batch header read is in flight: sync lookups already made
    // are kept, but no cache read, deep read or catalog read follows.
    const controller = new AbortController()
    const header = { id: 'c1', createdAt: 1000, isSeeded: false }
    const filterSessions = vi.fn(async () => {
      controller.abort()
      return [{ header, live: false, persisted: true }]
    })
    const getProjectionsFromCache = vi.fn(() => ({ values: {} }))
    const observeSession = vi.fn(async () => ({}))
    const host = fakeHost({
      sessions: { get: () => undefined },
      agents: { get: () => undefined },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections: () => ({ values: {} }), getProjectionsFromCache },
    })
    const result = await collectSeatRuntime(host, 'root', [assignment], observedAtMs, controller.signal)
    expect(filterSessions).toHaveBeenCalledWith([{ kind: 'id', values: ['c1'] }], controller.signal)
    expect(getProjectionsFromCache).not.toHaveBeenCalled()
    expect(observeSession).not.toHaveBeenCalled()
    expect(result[0]).toEqual({
      ...allNullRuntime(assignment),
      live: false,
      running: false,
      createdAt: 1000,
      inherited: false,
    })
  })

  it('derives duration and timeline end only from settledMs, a finite active.since and lastTurnEndedAt', async () => {
    const s1 = { header: { id: 'c1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const s2 = { header: { id: 'c2', createdAt: 2000, isSeeded: false }, inheritedEventCount: 0 }
    const s3 = { header: { id: 'c3', createdAt: 3000, isSeeded: false }, inheritedEventCount: 0 }
    const projections = new Map<unknown, unknown>([
      [s1, {
        values: {
          tokenUsage: zeroUsage,
          sessionStats: { turns: 1, steps: 1 },
          // Running, but the active block has no finite since: never use `through`.
          subagentTiming: { settledMs: 1000, active: { through: 1_700_000_009_000 } },
        },
      }],
      [s2, {
        values: {
          tokenUsage: zeroUsage,
          sessionStats: { turns: 1, steps: 1 },
          // Not running, yet an active block is present: no elapsed time, no now/through.
          subagentTiming: { settledMs: 1000, active: { since: 1_700_000_008_000, through: 1_700_000_009_500 } },
        },
      }],
      [s3, {
        values: {
          tokenUsage: zeroUsage,
          sessionStats: { turns: 1, steps: 1 },
          // Running with a previously closed turn: endedAt wins over observedAtMs.
          subagentTiming: {
            settledMs: 1000,
            active: { since: 1_700_000_008_000, through: 1_700_000_009_500 },
            lastTurnEndedAt: 1_700_000_005_000,
            lastTurnCompleted: true,
          },
        },
      }],
    ])
    const statuses: Record<string, string> = { c1: 'running', c2: 'idle', c3: 'running' }
    const host = fakeHost({
      sessions: { get: (id: string) => ({ c1: s1, c2: s2, c3: s3 } as Record<string, unknown>)[id] },
      agents: { get: (id: string) => ({ status: statuses[id] }) },
      sessionProjections: { getProjections: (session: unknown) => projections.get(session) },
    })
    const result = await collectSeatRuntime(
      host,
      'root',
      [seat('build-impl-a', 'c1'), seat('build-impl-b', 'c2'), seat('build-impl-c', 'c3')],
      observedAtMs,
      signal,
    )
    expect(result[0]).toMatchObject({
      running: true,
      durationMs: 1000,
      activeSince: null,
      lastTurnEndedAt: null,
      timelineEnd: observedAtMs,
    })
    expect(result[1]).toMatchObject({
      running: false,
      durationMs: 1000,
      activeSince: 1_700_000_008_000,
      lastTurnEndedAt: null,
      timelineEnd: null,
    })
    expect(result[2]).toMatchObject({
      running: true,
      durationMs: 3000,
      activeSince: 1_700_000_008_000,
      lastTurnEndedAt: 1_700_000_005_000,
      lastTurnCompleted: true,
      timelineEnd: 1_700_000_005_000,
    })
  })
})

describe('collectRuntime seatRuntime integration', () => {
  it('reads runtime for unassigned descendants into agentNodes while keeping seatRuntime []', async () => {
    const store = new FormationStore(tempDir())
    const rows = [{ kind: 'child', id: 'x1', name: 'nobody', depth: 1, parentId: 'root' }]
    const reads: string[] = []
    const host = {
      get: (name: string) => {
        reads.push(name)
        if (name === 'subagents') return { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 8 }) }
        if (name === 'agents') return { get: () => ({ status: 'idle' }) }
        if (name === 'sessions' || name === 'sessionQuery' || name === 'sessionProjections') {
          throw new Error('runtime services are down')
        }
        return undefined
      },
    }
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal, { store })
    expect(result.runtimeCatalog).toBe('ok')
    expect(result.seatAssignments).toEqual([])
    expect(result.seatRuntime).toEqual([])
    // Agent-node runtime is collected even when no seat is assigned; a throwing
    // service only blanks the affected fields (null, never a fake 0).
    expect(reads).toContain('sessions')
    expect(reads).toContain('sessionQuery')
    expect(reads).toContain('sessionProjections')
    // The root tokenUsage read is attempted but the service throws → lead and
    // children cache-read totals stay null instead of faking 0.
    expect(result.leadTokens).toBeNull()
    expect(result.leadCacheReadTokens).toBeNull()
    expect(result.childrenCacheReadTokens).toBeNull()
    expect(JSON.stringify(result.seatAssignments)).not.toContain('nobody')
    expect(JSON.stringify(result.seatRuntime)).not.toContain('nobody')
    expect(result.agentNodes).toEqual([{
      agentId: 'x1',
      agentName: 'nobody',
      parentId: 'root',
      depth: 1,
      seatId: null,
      seatSource: null,
      running: false,
      live: true,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    }])

    // Catalog unavailable: seatAssignments and seatRuntime are both empty,
    // agentNodes is omitted and no node projection service is queried. The only
    // guarded read is the root tokenUsage projection (for the lead totals).
    const unread: string[] = []
    const failingHost = {
      get: (name: string) => {
        unread.push(name)
        if (name === 'subagents') {
          return {
            listDescendants: async () => { throw new Error('catalog down') },
            capacityOf: () => ({ running: 0, limit: 8 }),
          }
        }
        if (name === 'agents') return { get: () => ({ status: 'idle' }) }
        if (name === 'sessions' || name === 'sessionQuery' || name === 'sessionProjections') {
          throw new Error('seat projection services must not be read when the catalog is unavailable')
        }
        return undefined
      },
    }
    const unavailable = await collectRuntime(failingHost, 'root', findDirection(directions, 'build'), signal, { store })
    expect(unavailable.runtimeCatalog).toBe('unavailable')
    expect(unavailable.subagentCount).toBeNull()
    expect(unavailable.seatAssignments).toEqual([])
    expect(unavailable.seatRuntime).toEqual([])
    expect('agentNodes' in unavailable).toBe(false)
    expect(unread).toContain('sessions')
    expect(unread).toContain('sessionProjections')
    expect(unread).not.toContain('sessionQuery')
    expect(unavailable.leadTokens).toBeNull()
    expect(unavailable.leadCacheReadTokens).toBeNull()
    expect(unavailable.childrenCacheReadTokens).toBeNull()
  })

  it('emits one all-null runtime per assigned seat when every seat service is unavailable', async () => {
    const rows = [{ kind: 'child', id: 'a1', name: 'build-arch', depth: 1, parentId: 'root' }]
    const host = fakeHost({ subagents: { listDescendants: async () => rows } })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(result.runtimeCatalog).toBe('ok')
    expect(result.seatAssignments).toEqual([
      { seatId: 'build-arch', agentId: 'a1', agentName: 'build-arch', source: 'name', boundAt: result.runtimeObservedAt },
    ])
    expect(result.seatRuntime).toEqual([
      {
        seatId: 'build-arch',
        agentId: 'a1',
        agentName: 'build-arch',
        running: null,
        live: null,
        tokens: null,
        steps: null,
        turns: null,
        durationMs: null,
        createdAt: null,
        lastTurnEndedAt: null,
        lastTurnCompleted: null,
        activeSince: null,
        model: null,
        provider: null,
        effort: null,
        inherited: null,
        inheritedEventCount: null,
        timelineEnd: null,
      },
    ])
    // The all-null runtime still satisfies the strict snapshot contract.
    const snapshot = parseFormationSnapshot(JSON.stringify({
      swarm: true,
      preset: 'swarm',
      mode: null,
      direction: null,
      directions: [],
      ...result,
    }))
    expect(snapshot?.seatRuntime).toHaveLength(1)
    expect(snapshot?.seatRuntime?.[0].tokens).toBeNull()
  })

  it('wires the live seat runtime through collectRuntime with one shared observation timestamp', async () => {
    const before = Date.now()
    const createdAt = before - 5000
    const activeSince = before - 1000
    const rows = [{ kind: 'child', id: 'a1', name: 'build-arch', depth: 1, parentId: 'root' }]
    const rootSession = { header: { id: 'root', agentPreset: 'swarm' } }
    const childSession = { header: { id: 'a1', createdAt, isSeeded: false }, inheritedEventCount: 0 }
    const getProjections = vi.fn((session: unknown, _keys?: readonly string[]) => {
      if (session === rootSession) {
        // Root tokenUsage read for the lead totals (separate from the catalog read).
        return {
          values: {
            tokenUsage: { uncachedInputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40 },
          },
        }
      }
      if (session !== childSession) return { values: {} }
      return {
        values: {
          tokenUsage: { uncachedInputTokens: 5, outputTokens: 6, cacheReadTokens: 7, cacheWriteTokens: 8 },
          sessionStats: { turns: 1, steps: 2 },
          subagentTiming: { settledMs: 300, active: { since: activeSince, through: activeSince + 100 } },
          modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
        },
      }
    })
    const host = fakeHost({
      agents: {
        get: (id: string) => id === 'root' ? { status: 'idle' } : id === 'a1' ? { status: 'running' } : undefined,
      },
      sessions: { get: (id: string) => id === 'root' ? rootSession : id === 'a1' ? childSession : undefined },
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 1, limit: 8 }) },
      sessionProjections: { getProjections },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    const after = Date.now()
    const observedAt = Date.parse(result.runtimeObservedAt!)
    expect(observedAt).toBeGreaterThanOrEqual(before)
    expect(observedAt).toBeLessThanOrEqual(after)
    // Once for the child seat projections, once for the root tokenUsage totals.
    expect(getProjections).toHaveBeenCalledTimes(2)
    expect(getProjections).toHaveBeenCalledWith(childSession, [...SEAT_PROJECTION_KEYS])
    expect(getProjections).toHaveBeenCalledWith(rootSession, ['tokenUsage'])
    // Lead = sum of the root's four buckets (100) with cacheReadTokens alone (30);
    // children = the selected node's cacheReadTokens (7).
    expect(result.leadTokens).toBe(100)
    expect(result.leadCacheReadTokens).toBe(30)
    expect(result.childrenCacheReadTokens).toBe(7)
    expect(result.seatRuntime).toHaveLength(1)
    expect(result.seatRuntime![0]).toEqual({
      seatId: 'build-arch',
      agentId: 'a1',
      agentName: 'build-arch',
      running: true,
      live: true,
      tokens: 26,
      steps: 2,
      turns: 1,
      durationMs: 300 + Math.max(0, observedAt - activeSince),
      createdAt,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince,
      model: 'm',
      provider: 'p',
      effort: null,
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: observedAt,
    })
    const snapshot = parseFormationSnapshot(JSON.stringify({
      swarm: true,
      preset: 'swarm',
      mode: null,
      direction: null,
      directions: [],
      ...result,
    }))
    expect(snapshot?.seatRuntime?.[0].timelineEnd).toBe(observedAt)
    expect(snapshot?.seatRuntime?.[0].durationMs).toBe(300 + Math.max(0, observedAt - activeSince))
    expect(snapshot?.leadTokens).toBe(100)
    expect(snapshot?.leadCacheReadTokens).toBe(30)
    expect(snapshot?.childrenCacheReadTokens).toBe(7)
  })
})

describe('collectRuntime agentNodes', () => {
  it('emits every descendant (assigned, unassigned and nested) with seat mapping and runtime from one collection pass', async () => {
    const store = new FormationStore(tempDir())
    await store.writeSeats('root', 'build', [
      { seatId: 'build-impl-a', agentName: 'worker-1', boundAt: '2026-01-02T03:04:05.000Z' },
    ])
    const rows = [
      { kind: 'child', id: 'a1', name: 'worker-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a2', name: 'build-arch', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a3', name: 'helper-x', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'a4', name: 'deep-1', depth: 2, parentId: 'a1' },
      { kind: 'child', id: 'a5', name: 'build-verify', depth: 3, parentId: 'a4' },
      { kind: 'diagnostic', id: 'd1', name: 'truncated-branch', depth: 2, parentId: 'a1', reason: 'truncated' },
    ]
    const a1Session = {
      header: { id: 'a1', createdAt: 1000, isSeeded: false },
      inheritedEventCount: 0,
    }
    const a2Session = {
      header: { id: 'a2', createdAt: 1100, isSeeded: false },
      inheritedEventCount: 0,
    }
    const rootSession = { header: { id: 'root' } }
    // a3 is a direct child with no own creation time: the root catalog (which in
    // the platform only lists direct children) is its createdAt fallback. Nested
    // a4/a5 are not in the root catalog; their own cold headers carry createdAt.
    const a3Header = { id: 'a3', isSeeded: true }
    const a4Header = { id: 'a4', createdAt: 1300 }
    const a5Header = { id: 'a5', createdAt: 1400 }
    const projections = new Map<unknown, unknown>([
      [a1Session, {
        values: {
          tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 },
          sessionStats: { turns: 2, steps: 3 },
          subagentTiming: { settledMs: 500, active: { since: 2000, through: 2500 } },
          modelSelection: {
            lastUsed: { provider: 'p-old', model: 'm-old' },
            next: { provider: 'p', model: 'm', reasoningEffort: 'high' },
          },
        },
      }],
      [a2Session, {
        values: {
          tokenUsage: { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
          sessionStats: { turns: 0, steps: 0 },
          subagentTiming: { settledMs: 0, lastTurnCompleted: true, lastTurnEndedAt: 1500 },
          modelSelection: { lastUsed: { provider: 'p2', model: 'm2' }, next: null },
        },
      }],
      [rootSession, {
        values: {
          subagentCatalog: [
            { id: 'a1', createdAt: 900, mode: 'one-shot' },
            { id: 'a2', createdAt: 950, mode: 'one-shot' },
            { id: 'a3', createdAt: 1200, mode: 'continuable' },
          ],
        },
      }],
    ])
    const liveSessions: Record<string, unknown> = { root: rootSession, a1: a1Session, a2: a2Session }
    const sessionsGet = vi.fn((id: string) => liveSessions[id])
    const statuses: Record<string, string | undefined> = { root: 'idle', a1: 'running', a2: 'idle' }
    const agentsGet = vi.fn((id: string) => statuses[id] === undefined ? undefined : { status: statuses[id] })
    const filterSessions = vi.fn(async (_filters: unknown, _signal?: AbortSignal) => [
      { header: a3Header, live: false, persisted: true },
      { header: a4Header, live: false, persisted: true },
      { header: a5Header, live: false, persisted: true },
    ])
    const getProjectionsFromCache = vi.fn((header: unknown) => {
      if (header !== a3Header) return undefined
      return {
        values: {
          tokenUsage: { uncachedInputTokens: 5, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
          sessionStats: { turns: 1, steps: 1 },
          subagentTiming: { settledMs: 100, lastTurnCompleted: true, lastTurnEndedAt: 1400 },
          modelSelection: { lastUsed: { provider: 'p3', model: 'm3' }, next: null },
        },
      }
    })
    const getProjections = vi.fn((subject: unknown, keys?: readonly string[]) => {
      if (subject === rootSession && keys?.includes('tokenUsage')) {
        // The root tokenUsage read for the lead totals (catalog read is separate).
        return {
          values: {
            tokenUsage: { uncachedInputTokens: 100, outputTokens: 50, cacheReadTokens: 25, cacheWriteTokens: 5 },
          },
        }
      }
      return projections.get(subject)
    })
    const observeSession = vi.fn(async () => { throw new Error('observation not expected') })
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: agentsGet },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections, getProjectionsFromCache },
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 1, limit: 8 }) },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal, { store })
    const observedAt = Date.parse(result.runtimeObservedAt!)

    expect(result.subagentCount).toBe(5)
    expect(result.subagentRunning).toBe(1)
    expect(result.runtimeCatalog).toBe('partial')
    // Lead totals come from the root's tokenUsage projection (four buckets = 180,
    // cache reads alone = 25). Nested a4/a5 have unknown cache reads, so the
    // children cache-read total is unknown (null), never a partial sum.
    expect(result.leadTokens).toBe(180)
    expect(result.leadCacheReadTokens).toBe(25)
    expect(result.childrenCacheReadTokens).toBeNull()

    // Existing seat behavior is unchanged: only direct, matched children; role order;
    // explicit binding wins over the name convention.
    expect(result.seatAssignments).toEqual([
      { seatId: 'build-arch', agentId: 'a2', agentName: 'build-arch', source: 'name', boundAt: result.runtimeObservedAt },
      { seatId: 'build-impl-a', agentId: 'a1', agentName: 'worker-1', source: 'tool', boundAt: '2026-01-02T03:04:05.000Z' },
    ])
    const a1State = {
      running: true,
      live: true,
      tokens: 10,
      steps: 3,
      turns: 2,
      durationMs: 500 + Math.max(0, observedAt - 2000),
      createdAt: 1000,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: 2000,
      model: 'm',
      provider: 'p',
      effort: 'high',
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: observedAt,
    }
    const a2State = {
      running: false,
      live: true,
      tokens: 0,
      steps: 0,
      turns: 0,
      durationMs: 0,
      createdAt: 1100,
      lastTurnEndedAt: 1500,
      lastTurnCompleted: true,
      activeSince: null,
      model: 'm2',
      provider: 'p2',
      effort: null,
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: 1500,
    }
    // seatRuntime keeps its assignment order and shape (a2 then a1, not catalog order).
    expect(result.seatRuntime).toEqual([
      { seatId: 'build-arch', agentId: 'a2', agentName: 'build-arch', ...a2State },
      { seatId: 'build-impl-a', agentId: 'a1', agentName: 'worker-1', ...a1State },
    ])

    // Every descendant is a node in catalog order: assigned, unassigned, nested and
    // a deep seat-named child that is not a direct child (so not seated).
    expect(result.agentNodes).toEqual([
      { agentId: 'a1', agentName: 'worker-1', parentId: 'root', depth: 1, seatId: 'build-impl-a', seatSource: 'tool', ...a1State },
      { agentId: 'a2', agentName: 'build-arch', parentId: 'root', depth: 1, seatId: 'build-arch', seatSource: 'name', ...a2State },
      {
        agentId: 'a3',
        agentName: 'helper-x',
        parentId: 'root',
        depth: 1,
        seatId: null,
        seatSource: null,
        running: false,
        live: false,
        tokens: 5,
        steps: 1,
        turns: 1,
        durationMs: 100,
        createdAt: 1200,
        lastTurnEndedAt: 1400,
        lastTurnCompleted: true,
        activeSince: null,
        model: 'm3',
        provider: 'p3',
        effort: null,
        inherited: true,
        // The cache view has no observation prefix, so the exact inherited count is unknown.
        inheritedEventCount: null,
        timelineEnd: 1400,
      },
      {
        agentId: 'a4',
        agentName: 'deep-1',
        parentId: 'a1',
        depth: 2,
        seatId: null,
        seatSource: null,
        running: false,
        live: false,
        tokens: null,
        steps: null,
        turns: null,
        durationMs: null,
    // Nested node: no projections (cache miss, deep reads are seat-only), but its
    // own cold header provides createdAt; the root catalog never lists grandchildren.
        createdAt: 1300,
        lastTurnEndedAt: null,
        lastTurnCompleted: null,
        activeSince: null,
        model: null,
        provider: null,
        effort: null,
        inherited: null,
        inheritedEventCount: null,
        timelineEnd: null,
      },
      {
        agentId: 'a5',
        agentName: 'build-verify',
        parentId: 'a4',
        depth: 3,
        seatId: null,
        seatSource: null,
        running: false,
        live: false,
        tokens: null,
        steps: null,
        turns: null,
        durationMs: null,
        createdAt: 1400,
        lastTurnEndedAt: null,
        lastTurnCompleted: null,
        activeSince: null,
        model: null,
        provider: null,
        effort: null,
        inherited: null,
        inheritedEventCount: null,
        timelineEnd: null,
      },
    ])
    expect(JSON.stringify(result.agentNodes)).not.toContain('truncated-branch')

    // One collection pass: each node/seat session and agent is read once, and the
    // assigned seats reuse the node runtimes instead of triggering a second pass.
    expect(sessionsGet.mock.calls.filter(([id]) => id === 'a1')).toHaveLength(1)
    expect(sessionsGet.mock.calls.filter(([id]) => id === 'a2')).toHaveLength(1)
    expect(filterSessions).toHaveBeenCalledTimes(1)
    expect(filterSessions).toHaveBeenCalledWith([{ kind: 'id', values: ['a3', 'a4', 'a5'] }], signal)
    // a1, a2, root catalog and root tokenUsage: four projection reads in total.
    expect(getProjections).toHaveBeenCalledTimes(4)
    expect(getProjections).toHaveBeenCalledWith(a1Session, [...SEAT_PROJECTION_KEYS])
    expect(getProjections).toHaveBeenCalledWith(a2Session, [...SEAT_PROJECTION_KEYS])
    expect(getProjections).toHaveBeenCalledWith(rootSession, [...ROOT_CATALOG_PROJECTION_KEYS])
    expect(getProjections).toHaveBeenCalledWith(rootSession, ['tokenUsage'])
    // a3 (direct child, no own createdAt) uses the root catalog fallback; nested
    // a4/a5 are cache misses whose headers (from filterSessions) carry createdAt.
    expect(getProjectionsFromCache).toHaveBeenCalledTimes(3)
    expect(getProjectionsFromCache).toHaveBeenCalledWith(a3Header, [...SEAT_PROJECTION_KEYS], { acceptLowerFormatVersion: true })
    expect(getProjectionsFromCache).toHaveBeenCalledWith(a4Header, [...SEAT_PROJECTION_KEYS], { acceptLowerFormatVersion: true })
    expect(getProjectionsFromCache).toHaveBeenCalledWith(a5Header, [...SEAT_PROJECTION_KEYS], { acceptLowerFormatVersion: true })
    expect(observeSession).not.toHaveBeenCalled()

    // The full runtime result satisfies the strict snapshot contract.
    const snapshot = parseFormationSnapshot(JSON.stringify({ ...SNAPSHOT_BASE, ...result }))
    expect(snapshot).not.toBeNull()
    expect(snapshot?.agentNodes).toEqual(result.agentNodes)
    expect(snapshot?.seatRuntime).toEqual(result.seatRuntime)
    expect(snapshot?.seatAssignments).toEqual(result.seatAssignments)
    expect(snapshot?.leadTokens).toBe(180)
    expect(snapshot?.leadCacheReadTokens).toBe(25)
    expect(snapshot?.childrenCacheReadTokens).toBeNull()
  })

  it('truncates agentNodes to MAX_AGENT_NODES in catalog order while counts and seat runtime stay truthful', async () => {
    const rows = Array.from({ length: 40 }, (_, index) => ({
      kind: 'child',
      id: `n${index + 1}`,
      name: `worker-${index + 1}`,
      depth: 1,
      parentId: 'root',
    }))
    // Seated child at catalog position 35: beyond the node cap, still a real seat.
    rows[34] = { kind: 'child', id: 'n35', name: 'build-verify', depth: 1, parentId: 'root' }
    const agentsGet = vi.fn((id: string) => id === 'root' ? { status: 'idle' } : { status: 'idle' })
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 40 }) },
      agents: { get: agentsGet },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    // Counts are the real total. The assigned seat beyond the cap is kept (with
    // its ancestors) and the remaining slots fill in catalog order; output stays
    // in catalog order.
    expect(result.subagentCount).toBe(40)
    expect(result.agentNodes).toHaveLength(MAX_AGENT_NODES)
    expect(result.agentNodes?.map((node) => node.agentId)).toEqual([
      ...rows.slice(0, MAX_AGENT_NODES - 1).map((row) => row.id),
      'n35',
    ])
    expect(result.agentNodes?.find((node) => node.agentId === 'n35')).toMatchObject({
      agentName: 'build-verify',
      seatId: 'build-verify',
      seatSource: 'name',
    })
    // The client detects truncation via subagentCount > agentNodes.length.
    expect(result.subagentCount! > result.agentNodes!.length).toBe(true)
    // The seated child beyond the cap is still assigned and still has its runtime.
    expect(result.seatAssignments).toEqual([
      { seatId: 'build-verify', agentId: 'n35', agentName: 'build-verify', source: 'name', boundAt: result.runtimeObservedAt },
    ])
    expect(result.seatRuntime).toHaveLength(1)
    expect(result.seatRuntime?.[0]).toMatchObject({
      seatId: 'build-verify',
      agentId: 'n35',
      agentName: 'build-verify',
      running: false,
      live: true,
      tokens: null,
      timelineEnd: null,
    })
    // The beyond-cap seat is read for runtime too (33 unique agent ids: 32 nodes + n35).
    expect(agentsGet.mock.calls.filter(([id]) => id === 'n35')).toHaveLength(2)
    const snapshot = parseFormationSnapshot(JSON.stringify({ ...SNAPSHOT_BASE, ...result }))
    expect(snapshot?.agentNodes).toHaveLength(MAX_AGENT_NODES)
    expect(snapshot?.subagentCount).toBe(40)
  })

  it('prefers running nodes and their ancestors under the cap while preserving catalog order', async () => {
    const rows: unknown[] = Array.from({ length: 34 }, (_, index) => ({
      kind: 'child',
      id: `n${index + 1}`,
      name: `worker-${index + 1}`,
      depth: 1,
      parentId: 'root',
    }))
    rows.push(
      { kind: 'child', id: 'deep-parent', name: 'deep-parent', depth: 2, parentId: 'n1', activity: 'inactive' },
      { kind: 'child', id: 'deep-child', name: 'deep-child', depth: 3, parentId: 'deep-parent' },
    )
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 1, limit: 40 }) },
      agents: {
        get: (id: string) => id === 'root' ? { status: 'idle' } : id === 'deep-child' ? { status: 'running' } : { status: 'idle' },
      },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(result.subagentCount).toBe(36)
    expect(result.agentNodes).toHaveLength(MAX_AGENT_NODES)
    // Running deep-child and its parent deep-parent are prioritized (with n1's
    // ancestor already in the fill); the rest fill in catalog order.
    expect(result.agentNodes?.map((node) => node.agentId)).toEqual([
      ...rows.slice(0, MAX_AGENT_NODES - 2).map((row) => (row as { id: string }).id),
      'deep-parent',
      'deep-child',
    ])
    const byId = new Map(result.agentNodes!.map((node) => [node.agentId, node]))
    expect(byId.get('deep-child')).toMatchObject({
      parentId: 'deep-parent',
      depth: 3,
      running: true,
      live: true,
      timelineEnd: Date.parse(result.runtimeObservedAt!),
    })
    // Its ancestor chain is present, so no selection-induced orphan edge.
    expect(byId.get('deep-parent')).toMatchObject({ parentId: 'n1', depth: 2, running: false, live: true })
    expect(byId.get('n1')).toBeDefined()
    expect(result.agentNodes?.[0]?.agentId).toBe('n1')
    expect(result.subagentRunning).toBe(1)
  })

  it('honestly degrades: partial catalog, unidentifiable rows, placeholder names and an empty catalog', async () => {
    const rows: unknown[] = [
      { kind: 'diagnostic', id: 'd1', name: 'diag', depth: 1, parentId: 'root' },
      { kind: 'child', name: 'no-id', depth: 1, parentId: 'root' },
      { kind: 'child', id: '', name: 'empty-id', depth: 1, parentId: 'root' },
      { kind: 'child', id: '   ', name: 'blank-id', depth: 1, parentId: 'root' },
      // UUID-shaped id with no name/label/path: identity stays the id, the display
      // name must be the fixed placeholder (never the raw session id).
      { kind: 'child', id: '3a69e22f-19a2-4c3e-9b1e-222222222222' },
      { kind: 'child', id: 'ok-2', name: '   ', depth: 1.5, parentId: '   ' },
      { kind: 'child', id: 'ok-3', name: 'named-3', depth: 2 },
      { kind: 'child', id: 'ok-4', name: 'dup-first', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'ok-4', name: 'dup-second', depth: 1, parentId: 'root' },
    ]
    const result = await collectRuntime(
      fakeHost({ subagents: { listDescendants: async () => rows } }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(result.runtimeCatalog).toBe('partial')
    // The three rows without a usable id still count in subagentCount but cannot become nodes.
    expect(result.subagentCount).toBe(8)
    expect(result.agentNodes?.map((node) => [
      node.agentId,
      node.agentName,
      node.parentId,
      node.depth,
      node.seatId,
      node.seatSource,
      node.running,
      node.live,
      node.tokens,
    ])).toEqual([
      // Missing name/label/path → fixed placeholder, not the raw session id; missing depth/parent → depth 1 + root.
      ['3a69e22f-19a2-4c3e-9b1e-222222222222', '未命名成员', 'root', 1, null, null, null, null, null],
      // Blank name → placeholder; invalid depth 1.5 → 1; blank parent → root session.
      ['ok-2', '未命名成员', 'root', 1, null, null, null, null, null],
      // depth 2 with no parentId → parentId stays null (no root fallback for nested).
      ['ok-3', 'named-3', null, 2, null, null, null, null, null],
      // Duplicate id keeps the first row.
      ['ok-4', 'dup-first', 'root', 1, null, null, null, null, null],
    ])
    // The unnamed node still enters the graph with its real identity, but the
    // display name never equals (or embeds) the raw id.
    const unnamed = result.agentNodes?.find((node) => node.agentId === '3a69e22f-19a2-4c3e-9b1e-222222222222')
    expect(unnamed?.agentName).toBe('未命名成员')
    expect(unnamed?.agentName).not.toBe(unnamed?.agentId)
    expect(unnamed?.agentName).not.toContain('3a69e22f')
    // No runtime service is available → every runtime field stays null, never 0/false.
    for (const node of result.agentNodes!) {
      expect(node).toMatchObject({
        running: null,
        live: null,
        tokens: null,
        steps: null,
        turns: null,
        durationMs: null,
        createdAt: null,
        lastTurnEndedAt: null,
        lastTurnCompleted: null,
        activeSince: null,
        model: null,
        provider: null,
        effort: null,
        inherited: null,
        inheritedEventCount: null,
        timelineEnd: null,
      })
    }
    expect(result.seatAssignments).toEqual([])
    expect(result.seatRuntime).toEqual([])
    expect(JSON.stringify(result)).not.toContain('diag')

    // Empty catalog → agentNodes: [] and no node/query service is touched; the
    // only attempted read is the guarded root tokenUsage projection (which throws
    // here → null lead totals). An ok catalog with truly zero descendants totals 0
    // cache-read tokens (not a fabricated sum).
    const reads: string[] = []
    const empty = await collectRuntime({
      get: (name: string) => {
        reads.push(name)
        if (name === 'subagents') return { listDescendants: async () => [] }
        if (name === 'agents' || name === 'sessions' || name === 'sessionQuery' || name === 'sessionProjections') {
          throw new Error('empty catalog must not read runtime services')
        }
        return undefined
      },
    }, 'root', findDirection(directions, 'build'), signal)
    expect(empty.agentNodes).toEqual([])
    expect(empty.runtimeCatalog).toBe('ok')
    expect(empty.subagentCount).toBe(0)
    expect(reads).toContain('sessions')
    expect(reads).toContain('sessionProjections')
    expect(reads).not.toContain('sessionQuery')
    expect(empty.leadTokens).toBeNull()
    expect(empty.leadCacheReadTokens).toBeNull()
    expect(empty.childrenCacheReadTokens).toBe(0)
  })

  it('keeps unreadable projection fields null instead of faking zero', async () => {
    const rows = [
      { kind: 'child', id: 'p1', name: 'partial-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'p2', name: 'partial-2', depth: 1, parentId: 'root' },
    ]
    const s1 = { header: { id: 'p1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const s2 = { header: { id: 'p2', createdAt: 1100, isSeeded: false }, inheritedEventCount: 0 }
    const projections = new Map<unknown, unknown>([
      [s1, {
        values: {
          // tokenUsage is missing → tokens null (not 0); the other projections still apply.
          sessionStats: { turns: 1, steps: 2 },
          subagentTiming: { settledMs: 0, lastTurnCompleted: true, lastTurnEndedAt: 1200 },
          modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
        },
      }],
      [s2, {
        values: {
          // One missing token bucket → the four-bucket sum is unknown (null).
          tokenUsage: { uncachedInputTokens: 5, outputTokens: 6 },
          // Malformed stats/timing are ignored field-by-field, never coerced to 0.
          sessionStats: { turns: 1.5, steps: -1 },
          subagentTiming: { settledMs: -5 },
        },
      }],
    ])
    const host = fakeHost({
      subagents: { listDescendants: async () => rows },
      sessions: { get: (id: string) => ({ p1: s1, p2: s2 } as Record<string, unknown>)[id] },
      sessionProjections: { getProjections: (subject: unknown) => projections.get(subject) },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(result.agentNodes?.[0]).toMatchObject({
      agentId: 'p1',
      running: null,
      live: true,
      tokens: null,
      steps: 2,
      turns: 1,
      durationMs: 0,
      createdAt: 1000,
      lastTurnEndedAt: 1200,
      lastTurnCompleted: true,
      activeSince: null,
      model: 'm',
      provider: 'p',
      effort: null,
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: 1200,
    })
    expect(result.agentNodes?.[1]).toMatchObject({
      agentId: 'p2',
      running: null,
      live: true,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: 1100,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: null,
    })
    const snapshot = parseFormationSnapshot(JSON.stringify({ ...SNAPSHOT_BASE, ...result }))
    expect(snapshot?.agentNodes?.[1].tokens).toBeNull()
  })

  it('keeps agentNodes absent when the catalog is unreadable, even if seats exist', async () => {
    const store = new FormationStore(tempDir())
    await store.writeSeats('root', 'build', [
      { seatId: 'build-impl-a', agentName: 'worker-1', boundAt: '2026-01-02T03:04:05.000Z' },
    ])
    const result = await collectRuntime(
      fakeHost({
        subagents: {
          listDescendants: async () => { throw new Error('catalog exploded') },
          capacityOf: () => ({ running: 0, limit: 8 }),
        },
        agents: { get: () => ({ status: 'idle' }) },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
      { store },
    )
    expect(result.runtimeCatalog).toBe('unavailable')
    expect(result.subagentCount).toBeNull()
    expect(result.seatAssignments).toEqual([])
    expect(result.seatRuntime).toEqual([])
    expect('agentNodes' in result).toBe(false)
  })

  it('limits deep reads to assigned seats, keeps external nodes unknown and falls back to label/path names', async () => {
    const rows = [
      { kind: 'child', id: 's1', name: 'build-arch', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'u1', name: 'helper', label: 'Helper Label', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'e1', name: 'ext-1', mode: 'external', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'l1', label: 'Label Only', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'p1', path: 'parent/Path Only', depth: 1, parentId: 'root' },
    ]
    const s1Header = { id: 's1', createdAt: 1000, isSeeded: false }
    const u1Header = { id: 'u1' }
    const filterSessions = vi.fn(async (_filters: unknown, _signal?: AbortSignal) => [
      { header: s1Header, live: false, persisted: true },
      { header: u1Header, live: false, persisted: true },
    ])
    const getProjectionsFromCache = vi.fn((header: unknown) => {
      if (header === s1Header) return { values: { sessionStats: { turns: 1, steps: 2 } } }
      if (header === u1Header) return { values: { sessionStats: { turns: 1, steps: 2 } } }
      return undefined
    })
    const data1 = { kind: 'obs-data' }
    const getProjections = vi.fn((subject: unknown, _keys?: readonly string[]) => {
      if (subject === data1) {
        return {
          values: {
            tokenUsage: { uncachedInputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40 },
            sessionStats: { turns: 3, steps: 6 },
            subagentTiming: { settledMs: 1200, lastTurnCompleted: true, lastTurnEndedAt: 1500 },
            modelSelection: { lastUsed: { provider: 'p-deep', model: 'm-deep' }, next: null },
          },
        }
      }
      return { values: {} }
    })
    const observeSession = vi.fn(async (id: string, _options?: { signal?: AbortSignal; projectionMode?: 'all' | 'none' }) => {
      if (id !== 's1') throw new Error('unassigned nodes must not be deep-read')
      return { header: s1Header, inheritedEventCount: 0, data: data1 }
    })
    const host = fakeHost({
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 8 }) },
      sessions: { get: () => undefined },
      agents: { get: () => undefined },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections, getProjectionsFromCache },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(filterSessions).toHaveBeenCalledWith([{ kind: 'id', values: ['s1', 'u1', 'e1', 'l1', 'p1'] }], signal)
    // Only the assigned cold seat is deep-read; the unassigned cold node stays cache-only.
    expect(observeSession).toHaveBeenCalledTimes(1)
    expect(observeSession).toHaveBeenCalledWith('s1', { signal, projectionMode: 'none' })
    const byId = new Map(result.agentNodes!.map((node) => [node.agentId, node]))
    expect(byId.get('s1')).toMatchObject({
      seatId: 'build-arch',
      seatSource: 'name',
      running: false,
      live: false,
      tokens: 100,
      steps: 6,
      turns: 3,
      durationMs: 1200,
      createdAt: 1000,
      lastTurnEndedAt: 1500,
      lastTurnCompleted: true,
      model: 'm-deep',
      provider: 'p-deep',
      inherited: false,
      inheritedEventCount: 0,
      timelineEnd: 1500,
    })
    expect(byId.get('u1')).toMatchObject({
      agentName: 'helper',
      seatId: null,
      seatSource: null,
      running: false,
      live: false,
      // Cache-only: missing tokenUsage/timing/model fields stay null, never 0.
      tokens: null,
      steps: 2,
      turns: 1,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      model: null,
      provider: null,
      timelineEnd: null,
    })
    // External node: no local Session/Agent → running/live unknown (null), never false.
    expect(byId.get('e1')).toMatchObject({
      agentId: 'e1',
      agentName: 'ext-1',
      running: null,
      live: null,
      tokens: null,
      steps: null,
      createdAt: null,
      timelineEnd: null,
    })
    // Display name falls back to label/path when the catalog name is missing.
    expect(byId.get('l1')?.agentName).toBe('Label Only')
    expect(byId.get('p1')?.agentName).toBe('parent/Path Only')
    for (const id of ['e1', 'l1', 'p1']) {
      const node = byId.get(id)!
      expect(node.tokens).toBeNull()
      expect(node.steps).toBeNull()
      expect(node.turns).toBeNull()
      expect(node.durationMs).toBeNull()
      expect(node.createdAt).toBeNull()
    }
    // An external node is never counted as a locally running agent.
    expect(result.subagentRunning).toBe(0)
    // The external node is still valid under the strict snapshot contract.
    const snapshot = parseFormationSnapshot(JSON.stringify({ ...SNAPSHOT_BASE, ...result }))
    expect(snapshot?.agentNodes).toEqual(result.agentNodes)
    expect(snapshot?.agentNodes?.find((node) => node.agentId === 'e1')).toMatchObject({ running: null, live: null })
  })

  it('omits agentNodes and skips node projection reads when no direction is selected, then recovers once one is chosen', async () => {
    const rows = [{ kind: 'child', id: 'n1', name: 'helper-1', depth: 1, parentId: 'root' }]
    const reads: string[] = []
    const host = {
      get: (name: string) => {
        reads.push(name)
        if (name === 'subagents') return { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 8 }) }
        if (name === 'agents') return { get: () => ({ status: 'idle' }) }
        if (name === 'sessions' || name === 'sessionQuery' || name === 'sessionProjections') {
          throw new Error(`${name} must not be read without a direction`)
        }
        return undefined
      },
    }
    const noDirection = await collectRuntime(host, 'root', null, signal)
    expect(noDirection).toMatchObject({
      subagentCount: 1,
      subagentRunning: 0,
      runtimeCapacity: { running: 0, limit: 8 },
      runtimeCatalog: 'ok',
      seatAssignments: [],
      seatRuntime: [],
    })
    expect('agentNodes' in noDirection).toBe(false)
    expect(reads).toContain('subagents')
    expect(reads).toContain('agents')
    expect(reads).not.toContain('sessions')
    expect(reads).not.toContain('sessionQuery')
    expect(reads).not.toContain('sessionProjections')

    // Once a direction is selected the same catalog yields agent nodes and the
    // node runtime is read; a missing service only blanks fields.
    const withDirection = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(withDirection.agentNodes).toEqual([{
      agentId: 'n1',
      agentName: 'helper-1',
      parentId: 'root',
      depth: 1,
      seatId: null,
      seatSource: null,
      running: false,
      live: true,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    }])
    expect(reads).toContain('sessions')
    expect(reads).toContain('sessionQuery')
    expect(reads).toContain('sessionProjections')
    // Every service is down here, so the cost fields are present but null.
    expect(withDirection.leadTokens).toBeNull()
    expect(withDirection.leadCacheReadTokens).toBeNull()
    expect(withDirection.childrenCacheReadTokens).toBeNull()
  })
})

describe('collectAgentRuntime', () => {
  it('dedupes agent ids in input order, skips empty ids and short-circuits empty/aborted input', async () => {
    const observedAtMs = 1_700_000_010_000
    const get = vi.fn(() => { throw new Error('must not read services') })
    expect(await collectAgentRuntime({ get }, 'root', [], observedAtMs, signal)).toEqual([])
    expect(await collectAgentRuntime({ get }, 'root', ['', ''], observedAtMs, signal)).toEqual([])
    expect(get).not.toHaveBeenCalled()

    const preAborted = new AbortController()
    preAborted.abort()
    const emptyState = {
      cacheReadTokens: null,
      running: null,
      live: null,
      tokens: null,
      steps: null,
      turns: null,
      durationMs: null,
      createdAt: null,
      lastTurnEndedAt: null,
      lastTurnCompleted: null,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: null,
    }
    expect(await collectAgentRuntime({ get }, 'root', ['c1', 'c2'], observedAtMs, preAborted.signal)).toEqual([
      { agentId: 'c1', ...emptyState },
      { agentId: 'c2', ...emptyState },
    ])
    expect(get).not.toHaveBeenCalled()

    // Dedupe in input order; one read per unique id.
    const sessionsGet = vi.fn((id: string) => id === 'c1' ? { header: { id: 'c1', createdAt: 1000, isSeeded: false } } : undefined)
    const result = await collectAgentRuntime(
      fakeHost({ sessions: { get: sessionsGet }, agents: { get: () => ({ status: 'idle' }) } }),
      'root',
      ['c1', '', 'c2', 'c1'],
      observedAtMs,
      signal,
    )
    expect(result.map((entry) => entry.agentId)).toEqual(['c1', 'c2'])
    expect(sessionsGet.mock.calls.map(([id]) => id)).toEqual(['c1', 'c2'])
    expect(result[0]).toMatchObject({ agentId: 'c1', running: false, live: true, createdAt: 1000, inherited: false })
    expect(result[1]).toMatchObject({ agentId: 'c2', running: false, live: true, createdAt: null, inherited: null })
  })
})

// ---------------------------------------------------------------------------
// v0.9.0 Host additions: session cost fields and the delivery receipt.
// ---------------------------------------------------------------------------

function receiptItem(overrides: Partial<ReceiptItem> = {}): ReceiptItem {
  return { criterion: '验收标准', evidence: '证据：测试输出', status: 'covered', ...overrides }
}

function receiptFixture(overrides: Partial<DeliveryReceipt> = {}): DeliveryReceipt {
  return {
    summary: '交付实现与验证',
    acceptance: [
      receiptItem({ criterion: '测试通过', evidence: 'pnpm exec vitest run: 81 passed' }),
      receiptItem({ criterion: '文档更新', evidence: '待 lead 合并', status: 'uncovered' }),
    ],
    verification: '独立复核未运行',
    gaps: ['文档未更新'],
    createdAt: '2026-01-02T03:04:05.000Z',
    direction: 'build',
    ...overrides,
  }
}

const ROOT_TOKEN_USAGE = { uncachedInputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40 }

describe('collectRuntime session cost fields', () => {
  it('reports the lead four-bucket total (cache reads included) and the sum of selected children cache reads', async () => {
    const rows = [
      { kind: 'child', id: 'c1', name: 'build-arch', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'c2', name: 'helper', depth: 1, parentId: 'root' },
    ]
    const s1 = { header: { id: 'c1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const s2 = { header: { id: 'c2', createdAt: 1100, isSeeded: false }, inheritedEventCount: 0 }
    const rootSession = { header: { id: 'root', agentPreset: 'swarm' } }
    const projections = new Map<unknown, unknown>([
      [s1, {
        values: {
          tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 },
          sessionStats: { turns: 1, steps: 1 },
          subagentTiming: { settledMs: 100, lastTurnCompleted: true, lastTurnEndedAt: 1500 },
          modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
        },
      }],
      [s2, {
        values: {
          tokenUsage: { uncachedInputTokens: 5, outputTokens: 6, cacheReadTokens: 7, cacheWriteTokens: 8 },
          sessionStats: { turns: 1, steps: 1 },
          subagentTiming: { settledMs: 100, lastTurnCompleted: true, lastTurnEndedAt: 1600 },
          modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
        },
      }],
    ])
    const getProjections = vi.fn((subject: unknown, keys?: readonly string[]) => {
      if (subject === rootSession) {
        if (keys?.includes('tokenUsage')) return { values: { tokenUsage: ROOT_TOKEN_USAGE } }
        return { values: {} }
      }
      return projections.get(subject)
    })
    const sessionsGet = vi.fn((id: string) => id === 'root' ? rootSession : id === 'c1' ? s1 : id === 'c2' ? s2 : undefined)
    const host = fakeHost({
      sessions: { get: sessionsGet },
      agents: { get: () => ({ status: 'idle' }) },
      sessionProjections: { getProjections },
      subagents: { listDescendants: async () => rows, capacityOf: () => ({ running: 0, limit: 8 }) },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    // Lead: 10 + 20 + 30 + 40 = 100; cacheReadTokens alone = 30.
    expect(result.leadTokens).toBe(100)
    expect(result.leadCacheReadTokens).toBe(30)
    // Children: c1 cacheReadTokens 3 + c2 cacheReadTokens 7 = 10. The existing
    // per-node `tokens` contract is untouched (c1: 1+2+3+4 = 10; c2: 5+6+7+8 = 26).
    expect(result.childrenCacheReadTokens).toBe(10)
    expect(result.agentNodes?.map((node) => [node.agentId, node.tokens])).toEqual([['c1', 10], ['c2', 26]])
    // Internal cacheReadTokens must not leak onto the public AgentNode shape.
    for (const node of result.agentNodes ?? []) expect('cacheReadTokens' in node).toBe(false)
    // Cost fields do not change the snapshot's receipt handling: collectRuntime
    // never produces a receipt (formation() adds it).
    expect('receipt' in result).toBe(false)
    // Root tokenUsage is read once from the live projection; children read once each.
    expect(getProjections).toHaveBeenCalledTimes(3)
    expect(getProjections).toHaveBeenCalledWith(rootSession, ['tokenUsage'])
    expect(sessionsGet.mock.calls.filter(([id]) => id === 'root')).toHaveLength(1)
    // The strict snapshot parser accepts the full runtime cost fields.
    const snapshot = parseFormationSnapshot(JSON.stringify({ ...SNAPSHOT_BASE, direction: findDirection(directions, 'build'), ...result }))
    expect(snapshot).toMatchObject({ leadTokens: 100, leadCacheReadTokens: 30, childrenCacheReadTokens: 10 })
  })

  it('still reports the lead totals when the catalog is unavailable, with children null', async () => {
    const rootSession = { header: { id: 'root' } }
    const host = fakeHost({
      sessions: { get: (id: string) => id === 'root' ? rootSession : undefined },
      sessionProjections: {
        getProjections: (subject: unknown, keys?: readonly string[]) =>
          subject === rootSession && keys?.includes('tokenUsage')
            ? { values: { tokenUsage: ROOT_TOKEN_USAGE } }
            : undefined,
      },
      subagents: {
        listDescendants: async () => { throw new Error('catalog down') },
        capacityOf: () => ({ running: 0, limit: 8 }),
      },
      agents: { get: () => ({ status: 'idle' }) },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(result.runtimeCatalog).toBe('unavailable')
    expect('agentNodes' in result).toBe(false)
    expect(result.leadTokens).toBe(100)
    expect(result.leadCacheReadTokens).toBe(30)
    expect(result.childrenCacheReadTokens).toBeNull()
  })

  it('keeps each cost field null when its own source is missing, unreadable or malformed, without affecting the other', async () => {
    const rows = [{ kind: 'child', id: 'c1', name: 'helper-1', depth: 1, parentId: 'root' }]
    const childSession = { header: { id: 'c1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const childProjection = {
      values: {
        tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 4, cacheWriteTokens: 0 },
        sessionStats: { turns: 1, steps: 1 },
        subagentTiming: { settledMs: 10, lastTurnCompleted: true, lastTurnEndedAt: 1000 },
        modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
      },
    }

    // No sessions/sessionProjections services at all → every cost field is null.
    const noServices = await collectRuntime(
      fakeHost({ subagents: { listDescendants: async () => rows }, agents: { get: () => ({ status: 'idle' }) } }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(noServices.leadTokens).toBeNull()
    expect(noServices.leadCacheReadTokens).toBeNull()
    expect(noServices.childrenCacheReadTokens).toBeNull()

    // Root unreadable (sessions.get returns nothing for root) while the child is
    // live and readable → lead null, children total still numeric (4).
    const rootMissing = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: async () => rows },
        agents: { get: () => ({ status: 'idle' }) },
        sessions: { get: (id: string) => id === 'c1' ? childSession : undefined },
        sessionProjections: { getProjections: (subject: unknown) => subject === childSession ? childProjection : undefined },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(rootMissing.leadTokens).toBeNull()
    expect(rootMissing.leadCacheReadTokens).toBeNull()
    expect(rootMissing.childrenCacheReadTokens).toBe(4)

    // Root tokenUsage missing one bucket: the four-bucket total is unknown (null),
    // but cacheReadTokens itself is still a readable value (7).
    const partialRoot = { header: { id: 'root' } }
    const partial = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: async () => [] },
        sessions: { get: (id: string) => id === 'root' ? partialRoot : undefined },
        sessionProjections: {
          getProjections: (subject: unknown) =>
            subject === partialRoot
              ? { values: { tokenUsage: { uncachedInputTokens: 5, outputTokens: 6, cacheReadTokens: 7 } } }
              : undefined,
        },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(partial.leadTokens).toBeNull()
    expect(partial.leadCacheReadTokens).toBe(7)
    // An ok catalog with truly zero descendants is a truthful 0 (not a fabricated sum).
    expect(partial.childrenCacheReadTokens).toBe(0)

    // The root tokenUsage read throws while child reads succeed → lead null,
    // children total still 4 (the failure is isolated to its own fields).
    const rootFails = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: async () => rows },
        agents: { get: () => ({ status: 'idle' }) },
        sessions: { get: (id: string) => id === 'root' ? { header: { id: 'root' } } : id === 'c1' ? childSession : undefined },
        sessionProjections: {
          getProjections: (subject: unknown, keys?: readonly string[]) => {
            if (keys?.length === 1 && keys[0] === 'tokenUsage') throw new Error('root projection down')
            return subject === childSession ? childProjection : undefined
          },
        },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(rootFails.leadTokens).toBeNull()
    expect(rootFails.leadCacheReadTokens).toBeNull()
    expect(rootFails.childrenCacheReadTokens).toBe(4)

    // Malformed root tokenUsage (negative cacheReadTokens) → both lead fields null.
    const malformedRoot = { header: { id: 'root' } }
    const malformed = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: async () => [] },
        sessions: { get: (id: string) => id === 'root' ? malformedRoot : undefined },
        sessionProjections: {
          getProjections: (subject: unknown) =>
            subject === malformedRoot
              ? { values: { tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: -3, cacheWriteTokens: 4 } } }
              : undefined,
        },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(malformed.leadTokens).toBeNull()
    expect(malformed.leadCacheReadTokens).toBeNull()
  })

  it('children cache-read total: sum when all selected nodes are numeric, null when any is unknown', async () => {
    const rows = [
      { kind: 'child', id: 'c1', name: 'helper-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'c2', name: 'helper-2', depth: 1, parentId: 'root' },
    ]
    const s1 = { header: { id: 'c1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const s2 = { header: { id: 'c2', createdAt: 1100, isSeeded: false }, inheritedEventCount: 0 }
    const rootSession = { header: { id: 'root' } }
    const projection = (cacheReadTokens: number | undefined, cacheWriteTokens: number | undefined = 0): unknown => ({
      values: {
        tokenUsage: {
          uncachedInputTokens: 1,
          outputTokens: 2,
          ...cacheReadTokens === undefined ? {} : { cacheReadTokens },
          cacheWriteTokens,
        },
        sessionStats: { turns: 1, steps: 1 },
        subagentTiming: { settledMs: 10, lastTurnCompleted: true, lastTurnEndedAt: 1000 },
        modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
      },
    })
    async function run(p1: unknown, p2: unknown): Promise<number | null> {
      const map = new Map<unknown, unknown>([[s1, p1], [s2, p2]])
      return (await collectRuntime(
        fakeHost({
          subagents: { listDescendants: async () => rows },
          agents: { get: () => ({ status: 'idle' }) },
          sessions: { get: (id: string) => id === 'root' ? rootSession : id === 'c1' ? s1 : id === 'c2' ? s2 : undefined },
          sessionProjections: {
            getProjections: (subject: unknown, keys?: readonly string[]) =>
              subject === rootSession
                ? { values: { tokenUsage: ROOT_TOKEN_USAGE } }
                : map.get(subject),
          },
        }),
        'root',
        findDirection(directions, 'build'),
        signal,
      )).childrenCacheReadTokens ?? null
    }
    // All numeric → sum (3 + 7 = 10).
    expect(await run(projection(3), projection(7))).toBe(10)
    // One node with zero cache reads is still a numeric value (0 + 7 = 7).
    expect(await run(projection(0), projection(7))).toBe(7)
    // One node missing cacheReadTokens → unknown (null), never a partial sum.
    expect(await run(projection(3), projection(undefined))).toBeNull()
    // One node with malformed (negative) cacheReadTokens → unknown.
    expect(await run(projection(3), projection(-2))).toBeNull()
    // A non-local (external) node has no readable projection → unknown.
    const externalRows = [
      { kind: 'child', id: 'c1', name: 'helper-1', depth: 1, parentId: 'root' },
      { kind: 'child', id: 'e1', name: 'ext-1', mode: 'external', depth: 1, parentId: 'root' },
    ]
    const external = await collectRuntime(
      fakeHost({
        subagents: { listDescendants: async () => externalRows },
        agents: { get: () => ({ status: 'idle' }) },
        sessions: { get: (id: string) => id === 'root' ? rootSession : id === 'c1' ? s1 : undefined },
        sessionProjections: {
          getProjections: (subject: unknown) =>
            subject === rootSession
              ? { values: { tokenUsage: ROOT_TOKEN_USAGE } }
              : subject === s1
                ? projection(3)
                : undefined,
        },
      }),
      'root',
      findDirection(directions, 'build'),
      signal,
    )
    expect(external.agentNodes?.map((node) => node.agentId)).toEqual(['c1', 'e1'])
    expect(external.childrenCacheReadTokens).toBeNull()
  })

  it('reads the root tokenUsage only from the live projection, never from private logs or a root deep read', async () => {
    const rows = [{ kind: 'child', id: 'c1', name: 'helper-1', depth: 1, parentId: 'root' }]
    const rootSession = { header: { id: 'root' } }
    const childSession = { header: { id: 'c1', createdAt: 1000, isSeeded: false }, inheritedEventCount: 0 }
    const getProjections = vi.fn((subject: unknown, keys?: readonly string[]) => {
      if (subject === rootSession) return { values: { tokenUsage: ROOT_TOKEN_USAGE } }
      return {
        values: {
          tokenUsage: { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 4, cacheWriteTokens: 0 },
          sessionStats: { turns: 1, steps: 1 },
          subagentTiming: { settledMs: 10, lastTurnCompleted: true, lastTurnEndedAt: 1000 },
          modelSelection: { lastUsed: { provider: 'p', model: 'm' }, next: null },
        },
      }
    })
    const observeSession = vi.fn(async () => { throw new Error('root/child observation must not be used here') })
    const filterSessions = vi.fn(async () => [])
    const getProjectionsFromCache = vi.fn(() => undefined)
    const sessionsGet = vi.fn((id: string) => id === 'root' ? rootSession : id === 'c1' ? childSession : undefined)
    const host = fakeHost({
      subagents: { listDescendants: async () => rows },
      agents: { get: () => ({ status: 'idle' }) },
      sessions: { get: sessionsGet },
      sessionQuery: { filterSessions, observeSession },
      sessionProjections: { getProjections, getProjectionsFromCache },
    })
    const result = await collectRuntime(host, 'root', findDirection(directions, 'build'), signal)
    expect(result.leadTokens).toBe(100)
    expect(result.leadCacheReadTokens).toBe(30)
    expect(result.childrenCacheReadTokens).toBe(4)
    // The root is read through sessions.get + getProjections(root, ['tokenUsage']) only.
    expect(sessionsGet.mock.calls.filter(([id]) => id === 'root')).toHaveLength(1)
    expect(getProjections).toHaveBeenCalledWith(rootSession, ['tokenUsage'])
    expect(observeSession).not.toHaveBeenCalled()
    expect(filterSessions).not.toHaveBeenCalled()
    expect(getProjectionsFromCache).not.toHaveBeenCalled()
  })
})

describe('session cost fields snapshot parsing', () => {
  const base = { swarm: true, preset: 'swarm', mode: null, direction: null, directions: [] }

  it('keeps old snapshots without cost fields valid and passes numbers/null through', () => {
    const legacy = parseFormationSnapshot(JSON.stringify(base))
    expect(legacy).not.toBeNull()
    expect('leadTokens' in legacy!).toBe(false)
    expect('leadCacheReadTokens' in legacy!).toBe(false)
    expect('childrenCacheReadTokens' in legacy!).toBe(false)

    const filled = parseFormationSnapshot(JSON.stringify({
      ...base,
      leadTokens: 100,
      leadCacheReadTokens: 30,
      childrenCacheReadTokens: 10,
    }))
    expect(filled).toMatchObject({ leadTokens: 100, leadCacheReadTokens: 30, childrenCacheReadTokens: 10 })

    const nulls = parseFormationSnapshot(JSON.stringify({
      ...base,
      leadTokens: null,
      leadCacheReadTokens: null,
      childrenCacheReadTokens: null,
    }))
    expect(nulls).toMatchObject({ leadTokens: null, leadCacheReadTokens: null, childrenCacheReadTokens: null })

    const zeros = parseFormationSnapshot(JSON.stringify({
      ...base,
      leadTokens: 0,
      leadCacheReadTokens: 0,
      childrenCacheReadTokens: 0,
    }))
    expect(zeros).toMatchObject({ leadTokens: 0, leadCacheReadTokens: 0, childrenCacheReadTokens: 0 })
  })

  it('rejects any malformed cost field by rejecting the whole snapshot', () => {
    const badValues: unknown[] = [-1, 1.5, '5', true, {}, [], 'null']
    for (const key of ['leadTokens', 'leadCacheReadTokens', 'childrenCacheReadTokens'] as const) {
      for (const value of badValues) {
        expect(parseFormationSnapshot(JSON.stringify({ ...base, [key]: value }))).toBeNull()
      }
    }
    // Non-finite JSON numbers (1e999 → Infinity) are rejected too.
    expect(parseFormationSnapshot(
      '{"swarm":true,"preset":"swarm","mode":null,"direction":null,"directions":[],"leadTokens":1e999}',
    )).toBeNull()
    expect(parseFormationSnapshot(
      '{"swarm":true,"preset":"swarm","mode":null,"direction":null,"directions":[],"childrenCacheReadTokens":1e999}',
    )).toBeNull()
  })
})

describe('delivery receipts in FormationStore', () => {
  it('writes and reads the latest receipt atomically with restrictive permissions', async () => {
    const dir = tempDir()
    const store = new FormationStore(dir)
    expect(store.readReceiptSync('s1')).toBeNull()
    expect(await store.readReceipt('s1')).toBeNull()

    const first = receiptFixture()
    const stored = await store.writeReceipt('s1', first)
    expect(stored).toEqual(first)
    expect(await store.readReceipt('s1')).toEqual(first)
    expect(store.readReceiptSync('s1')).toEqual(first)
    expect(store.receiptFileFor('s1')).toBe(join(dir, `${formationStem('s1')}.receipt.json`))
    expect(statSync(store.receiptFileFor('s1')).mode & 0o777).toBe(0o600)
    expect(JSON.parse(readFileSync(store.receiptFileFor('s1'), 'utf8'))).toEqual({ version: 1, receipt: first })
    // No temp file is left behind after the atomic rename.
    expect(readdirSync(dir).filter((name) => name.includes('.new-'))).toEqual([])

    // A later write overwrites the previous receipt (only the latest is kept).
    const second = receiptFixture({
      summary: '第二次交付',
      acceptance: [receiptItem({ criterion: '新验收项', evidence: '新证据', status: 'partial' })],
      verification: null,
      gaps: [],
      createdAt: '2026-01-03T00:00:00.000Z',
      direction: null,
    })
    await store.writeReceipt('s1', second)
    expect(await store.readReceipt('s1')).toEqual(second)
    expect(store.readReceiptSync('s1')?.summary).toBe('第二次交付')
    expect(JSON.parse(readFileSync(store.receiptFileFor('s1'), 'utf8')).receipt.summary).toBe('第二次交付')
  })

  it('treats missing, malformed or invalid receipt files as no receipt', async () => {
    const dir = tempDir()
    const store = new FormationStore(dir)
    expect(store.readReceiptSync('missing')).toBeNull()
    expect(await store.readReceipt('missing')).toBeNull()

    const receipt = receiptFixture()
    await store.writeReceipt('bad', receipt)
    writeFileSync(store.receiptFileFor('bad'), '{not json')
    expect(store.readReceiptSync('bad')).toBeNull()
    expect(await store.readReceipt('bad')).toBeNull()
    // Wrong wrapper version.
    writeFileSync(store.receiptFileFor('bad'), JSON.stringify({ version: 2, receipt }))
    expect(await store.readReceipt('bad')).toBeNull()
    // Malformed receipt inside the wrapper.
    writeFileSync(store.receiptFileFor('bad'), JSON.stringify({ version: 1, receipt: { ...receipt, acceptance: [] } }))
    expect(await store.readReceipt('bad')).toBeNull()
    // A raw receipt without the wrapper is not the stored shape.
    writeFileSync(store.receiptFileFor('bad'), JSON.stringify(receipt))
    expect(await store.readReceipt('bad')).toBeNull()

    // writeReceipt refuses an invalid receipt and never persists it.
    await expect(store.writeReceipt('bad', { ...receipt, summary: '   ' }))
      .rejects.toThrow(/invalid delivery receipt/)
    expect(store.readReceiptSync('bad')).toBeNull()
  })

  it('serializes concurrent receipt writes in the per-session queue', async () => {
    const store = new FormationStore(tempDir())
    const first = receiptFixture({ summary: 'first' })
    const second = receiptFixture({ summary: 'second' })
    const [a, b] = await Promise.all([
      store.writeReceipt('s1', first),
      store.writeReceipt('s1', second),
    ])
    expect(a.summary).toBe('first')
    expect(b.summary).toBe('second')
    expect(store.readReceiptSync('s1')?.summary).toBe('second')
  })
})

describe('swarm_receipt tool', () => {
  const root = agentOf('receipt-root', { header: { agentPreset: 'swarm' } })
  const presetOf = (session: unknown): string | null =>
    ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null)
  function setup(): { store: FormationStore; tool: ReturnType<typeof createSwarmReceiptTool> } {
    const store = new FormationStore(tempDir())
    return { store, tool: createSwarmReceiptTool(store, { presetOf }) }
  }
  const okItem = { criterion: 'c', evidence: 'e', status: 'covered' }

  it('exposes the strict schema and writes the latest receipt with the current direction', async () => {
    const { store, tool } = setup()
    expect(tool.name).toBe(SWARM_RECEIPT_TOOL_NAME)
    expect(tool.name).toBe('swarm_receipt')
    expect(tool.host).toBe('independent')
    expect(tool.parameters).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['summary', 'acceptance'],
      properties: {
        summary: { type: 'string' },
        acceptance: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_RECEIPT_ACCEPTANCE,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['criterion', 'evidence', 'status'],
            properties: {
              criterion: { type: 'string' },
              evidence: { type: 'string' },
              status: { type: 'string', enum: ['covered', 'partial', 'uncovered'] },
            },
          },
        },
        verification: { type: 'string' },
        gaps: { type: 'array', maxItems: MAX_RECEIPT_GAPS, items: { type: 'string' } },
      },
    })
    expect(tool.description).toContain('self-report')
    expect(tool.description).toContain('overwrites the previous receipt')
    expect(tool.description).toContain('does not automatically pass')

    await store.write('receipt-root', 'build', 'user')
    const raw = await tool.execute({
      summary: '  完成 Host 契约与测试  ',
      acceptance: [
        { criterion: ' 测试通过 ', evidence: ' vitest: 81 passed ', status: 'covered' },
        { criterion: '文档', evidence: '交给 lead', status: 'partial' },
        { criterion: '独立复核', evidence: '尚未运行', status: 'uncovered' },
      ],
      verification: ' 独立 reviewer 未运行 ',
      gaps: [' 文档未更新 '],
    }, { agent: root })
    // Compact single-line JSON keeps the tool result small.
    expect(raw).not.toContain('\n')
    const result = JSON.parse(raw)
    expect(result.ok).toBe(true)
    expect(result.effect).toContain('不自动判定通过')
    expect(result.receipt).toEqual({
      summary: '完成 Host 契约与测试',
      acceptance: [
        { criterion: '测试通过', evidence: 'vitest: 81 passed', status: 'covered' },
        { criterion: '文档', evidence: '交给 lead', status: 'partial' },
        { criterion: '独立复核', evidence: '尚未运行', status: 'uncovered' },
      ],
      verification: '独立 reviewer 未运行',
      gaps: ['文档未更新'],
      createdAt: expect.any(String),
      direction: 'build',
    })
    expect(Number.isNaN(Date.parse(result.receipt.createdAt))).toBe(false)
    // The receipt is persisted beside the journal and readable synchronously.
    expect(store.readReceiptSync('receipt-root')).toEqual(result.receipt)
    expect(JSON.parse(readFileSync(store.receiptFileFor('receipt-root'), 'utf8'))).toEqual({
      version: 1,
      receipt: result.receipt,
    })

    // No direction selected → direction null; verification omitted → null; gaps omitted → [].
    const loose = agentOf('receipt-loose', { header: { agentPreset: 'swarm-pro' } })
    const noDirection = JSON.parse(await tool.execute({
      summary: '独立作答',
      acceptance: [{ criterion: '作答完整', evidence: '答案 A/B/C', status: 'covered' }],
    }, { agent: loose }))
    expect(noDirection.receipt).toMatchObject({
      summary: '独立作答',
      verification: null,
      gaps: [],
      direction: null,
    })
    // A blank verification collapses to null; explicit empty gaps stay [].
    const blankVerification = JSON.parse(await tool.execute({
      summary: '空验证',
      acceptance: [{ criterion: 'c', evidence: 'e', status: 'uncovered' }],
      verification: '   ',
      gaps: [],
    }, { agent: loose }))
    expect(blankVerification.receipt.verification).toBeNull()
    expect(blankVerification.receipt.gaps).toEqual([])

    // The latest call overwrites the previous receipt (only one is kept).
    const overwritten = JSON.parse(await tool.execute({
      summary: '覆盖后的交付',
      acceptance: [receiptItem({ criterion: 'c2', evidence: 'e2' })],
    }, { agent: loose }))
    expect(overwritten.receipt.summary).toBe('覆盖后的交付')
    expect(store.readReceiptSync('receipt-loose')?.summary).toBe('覆盖后的交付')
    expect(readdirSync(store.dir).filter((name) => name.endsWith('.receipt.json'))).toHaveLength(2)
  })

  it('is root-only: refuses non-swarm, subagent and side callers without writing', async () => {
    const { store, tool } = setup()
    const payload = { summary: 's', acceptance: [okItem] }
    await expect(tool.execute(payload, { agent: {} })).rejects.toThrow(/needs a calling conversation/)
    await expect(tool.execute(payload, { agent: agentOf('plain-r', { header: { agentPreset: 'standard' } }) }))
      .rejects.toThrow(/only available in swarm mode/)
    await expect(tool.execute(payload, { agent: agentOf('child-r', { header: { origin: 'subagent', agentPreset: 'swarm' } }) }))
      .rejects.toThrow(/main agent/)
    await expect(tool.execute(payload, { agent: agentOf('side-r', { header: { origin: 'side', agentPreset: 'swarm-pro' } }) }))
      .rejects.toThrow(/main agent/)
    expect(store.readReceiptSync('plain-r')).toBeNull()
    expect(store.readReceiptSync('child-r')).toBeNull()
    expect(store.readReceiptSync('side-r')).toBeNull()
    expect(readdirSync(store.dir).filter((name) => name.endsWith('.receipt.json'))).toEqual([])
  })

  it('rejects malformed payloads with actionable errors and writes nothing', async () => {
    const { store, tool } = setup()
    await store.write('receipt-root', 'build', 'user')
    const base = { summary: 'ok', acceptance: [okItem] }
    const cases: Array<[unknown, RegExp]> = [
      [null, /arguments must be an object/],
      ['nope', /arguments must be an object/],
      [[], /arguments must be an object/],
      [{ ...base, extra: 1 }, /unknown field "extra"/],
      [{ acceptance: [okItem] }, /summary is required/],
      [{ summary: 'ok' }, /acceptance is required/],
      [{ ...base, summary: '' }, /summary must not be empty/],
      [{ ...base, summary: '   ' }, /summary must not be empty/],
      [{ ...base, summary: 7 }, /summary must be a non-empty string/],
      [{ ...base, summary: 'x'.repeat(MAX_RECEIPT_SUMMARY + 1) }, /summary is too long/],
      [{ ...base, acceptance: [] }, /acceptance must contain 1–12 items/],
      [{ ...base, acceptance: 'nope' }, /acceptance must be an array/],
      [{ ...base, acceptance: Array.from({ length: MAX_RECEIPT_ACCEPTANCE + 1 }, () => okItem) }, /acceptance must contain 1–12 items/],
      [{ ...base, acceptance: [null] }, /acceptance\[0\] must be an object/],
      [{ ...base, acceptance: [{ evidence: 'e', status: 'covered' }] }, /acceptance\[0\]\.criterion is required/],
      [{ ...base, acceptance: [{ criterion: 'c', status: 'covered' }] }, /acceptance\[0\]\.evidence is required/],
      [{ ...base, acceptance: [{ criterion: 'c', evidence: 'e' }] }, /acceptance\[0\]\.status is required/],
      [{ ...base, acceptance: [{ ...okItem, extra: 1 }] }, /unknown field "extra"/],
      [{ ...base, acceptance: [{ ...okItem, criterion: '  ' }] }, /criterion must not be empty/],
      [{ ...base, acceptance: [{ ...okItem, evidence: '' }] }, /evidence must not be empty/],
      [{ ...base, acceptance: [{ ...okItem, criterion: 'x'.repeat(MAX_RECEIPT_CRITERION + 1) }] }, /criterion is too long/],
      [{ ...base, acceptance: [{ ...okItem, evidence: 'x'.repeat(MAX_RECEIPT_EVIDENCE + 1) }] }, /evidence is too long/],
      [{ ...base, acceptance: [{ ...okItem, status: 'done' }] }, /status must be one of/],
      [{ ...base, verification: 5 }, /verification must be a string/],
      [{ ...base, verification: 'x'.repeat(MAX_RECEIPT_VERIFICATION + 1) }, /verification is too long/],
      [{ ...base, gaps: 'nope' }, /gaps must be an array/],
      [{ ...base, gaps: Array.from({ length: MAX_RECEIPT_GAPS + 1 }, () => 'g') }, /gaps has too many items/],
      [{ ...base, gaps: [''] }, /gaps\[0\] must not be empty/],
      [{ ...base, gaps: ['x'.repeat(MAX_RECEIPT_GAP + 1)] }, /gaps\[0\] is too long/],
    ]
    for (const [args, pattern] of cases) {
      await expect(tool.execute(args, { agent: root }), JSON.stringify(args)?.slice(0, 80)).rejects.toThrow(pattern)
    }
    // No failed call wrote a receipt.
    expect(store.readReceiptSync('receipt-root')).toBeNull()
    expect(readdirSync(store.dir).filter((name) => name.endsWith('.receipt.json'))).toEqual([])
  })
})

describe('delivery receipt snapshot parsing', () => {
  const base = { swarm: true, preset: 'swarm', mode: null, direction: null, directions: [] }

  it('accepts valid receipts, explicit null and legacy absence, and trims text', () => {
    const receipt = receiptFixture()
    expect(parseFormationSnapshot(JSON.stringify({ ...base, receipt }))?.receipt).toEqual(receipt)
    expect(parseFormationSnapshot(JSON.stringify({ ...base, receipt: null }))?.receipt).toBeNull()
    const legacy = parseFormationSnapshot(JSON.stringify(base))
    expect(legacy).not.toBeNull()
    expect('receipt' in legacy!).toBe(false)

    // The parser trims text so the client sees canonical values; blank
    // verification collapses to null.
    const padded = parseFormationSnapshot(JSON.stringify({
      ...base,
      receipt: {
        summary: ' 摘要 ',
        acceptance: [{ criterion: ' 标准 ', evidence: ' 证据 ', status: 'partial' }],
        verification: '  ',
        gaps: [' 缺口 '],
        createdAt: ' 2026-01-02T03:04:05.000Z ',
        direction: null,
      },
    }))
    expect(padded?.receipt).toEqual({
      summary: '摘要',
      acceptance: [{ criterion: '标准', evidence: '证据', status: 'partial' }],
      verification: null,
      gaps: ['缺口'],
      createdAt: '2026-01-02T03:04:05.000Z',
      direction: null,
    })
    // Direct parser agreement on a valid fixture.
    expect(parseDeliveryReceipt(receipt)).toEqual(receipt)
    expect(parseDeliveryReceipt(null)).toBeNull()
  })

  it('rejects any malformed receipt by rejecting the whole snapshot', () => {
    const receipt = receiptFixture() as unknown as Record<string, unknown>
    const item = { criterion: 'c', evidence: 'e', status: 'covered' }
    const without = (target: Record<string, unknown>, key: string): Record<string, unknown> => {
      const copy = { ...target }
      delete copy[key]
      return copy
    }
    const bad: unknown[] = [
      'nope',
      [],
      42,
      // Missing required receipt fields.
      ...['summary', 'acceptance', 'verification', 'gaps', 'createdAt', 'direction'].map((key) => without(receipt, key)),
      // summary: non-empty, ≤2000.
      { ...receipt, summary: '' },
      { ...receipt, summary: '   ' },
      { ...receipt, summary: 7 },
      { ...receipt, summary: 'x'.repeat(MAX_RECEIPT_SUMMARY + 1) },
      // acceptance: 1–12 objects with criterion/evidence/status.
      { ...receipt, acceptance: null },
      { ...receipt, acceptance: 'nope' },
      { ...receipt, acceptance: [] },
      { ...receipt, acceptance: Array.from({ length: MAX_RECEIPT_ACCEPTANCE + 1 }, () => item) },
      { ...receipt, acceptance: [null] },
      { ...receipt, acceptance: ['nope'] },
      { ...receipt, acceptance: [without(item, 'criterion')] },
      { ...receipt, acceptance: [without(item, 'evidence')] },
      { ...receipt, acceptance: [without(item, 'status')] },
      { ...receipt, acceptance: [{ ...item, criterion: '' }] },
      { ...receipt, acceptance: [{ ...item, criterion: '   ' }] },
      { ...receipt, acceptance: [{ ...item, criterion: 'x'.repeat(MAX_RECEIPT_CRITERION + 1) }] },
      { ...receipt, acceptance: [{ ...item, evidence: '' }] },
      { ...receipt, acceptance: [{ ...item, evidence: 'x'.repeat(MAX_RECEIPT_EVIDENCE + 1) }] },
      { ...receipt, acceptance: [{ ...item, status: 'done' }] },
      { ...receipt, acceptance: [{ ...item, status: 1 }] },
      // verification: string|null, ≤1000.
      { ...receipt, verification: 5 },
      { ...receipt, verification: {} },
      { ...receipt, verification: 'x'.repeat(MAX_RECEIPT_VERIFICATION + 1) },
      // gaps: 0–12 non-empty strings, ≤300.
      { ...receipt, gaps: null },
      { ...receipt, gaps: 'nope' },
      { ...receipt, gaps: Array.from({ length: MAX_RECEIPT_GAPS + 1 }, () => 'gap') },
      { ...receipt, gaps: [''] },
      { ...receipt, gaps: ['   '] },
      { ...receipt, gaps: [1] },
      { ...receipt, gaps: ['x'.repeat(MAX_RECEIPT_GAP + 1)] },
      // createdAt: non-empty string; direction: string|null.
      { ...receipt, createdAt: '' },
      { ...receipt, createdAt: '   ' },
      { ...receipt, createdAt: 7 },
      { ...receipt, createdAt: null },
      { ...receipt, direction: 7 },
      { ...receipt, direction: {} },
    ]
    for (const candidate of bad) {
      const label = JSON.stringify(candidate)?.slice(0, 120)
      expect(parseFormationSnapshot(JSON.stringify({ ...base, receipt: candidate })), label).toBeNull()
    }
    // Null verification, empty gaps, and null direction are all valid.
    const minimal = {
      summary: 's',
      acceptance: [item],
      verification: null,
      gaps: [],
      createdAt: '2026-01-02T03:04:05.000Z',
      direction: null,
    }
    expect(parseFormationSnapshot(JSON.stringify({ ...base, receipt: minimal }))?.receipt).toEqual(minimal)
  })
})
