import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FormationStore, defaultFormationDir, formationStem } from '../src/host/store'
import { loadDirections, loadModes } from '../src/host/data'
import { createSwarmFormTool, createSwarmSeatTool } from '../src/host/tools'
import { createSwarmCommand } from '../src/host/command'
import { createSwarmPromptSections, isSwarmRootSession, presetOfSession, usagePrompt } from '../src/host/prompt'
import { SwarmFormationService, collectRuntime } from '../src/host/remote'
import { directionPrompt, findDirection, findMode, isSwarmPreset, parseFormationSnapshot } from '../src/shared'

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
  it('loads exactly the three modes and six directions', () => {
    expect(modes.map((mode) => mode.id)).toEqual(['swarm-lite', 'swarm', 'swarm-pro'])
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
    expect(isSwarmPreset('swarm')).toBe(true)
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
    expect(text).toContain('席位归位：需要把直属子代理归位到席位时，在 subagent/subagent_fork 的 name 参数使用席位 id')
    expect(text).toContain('swarm_seat(seat, agent)')
    expect(text).toContain('这是命名/登记约定，不是平台强制；不会按描述猜测归位。')
    expect(text).toContain('执行态只做聚合（已派/运行中/占用/已归位），不显示未归位名单、阶段进度或子代理运行状态控制')
    expect(text).toContain('实时成员与状态看平台「子智能体」分栏或 dsh-context 编队。')

    const review = directionPrompt(findDirection(directions, 'review')!, findMode(modes, 'swarm-pro'))
    expect(review).toContain('逻辑 / 兼容（席位 review-logic，独立模型/medium/只读）')
    expect(review).toContain('独立裁决（席位 review-verdict，独立模型/high/只读）')
    expect(review).toContain('计划闸门（提示词约束，不阻断、不自动验收）：问题按严重度分级；至少一个独立裁决；只读')
  })

  it('usage text mentions the direction tool and the mode budget', () => {
    const text = usagePrompt(findMode(modes, 'swarm'))
    expect(text).toContain('swarm_form')
    expect(text).toContain('/swarm direction')
    expect(text).toContain('12')
    expect(text).toContain('不能热切换')
    expect(text).not.toContain('蜂群模式（蜂群模式）')
    expect(text).toContain('计划闸门与席位配置是提示词/计划要求，不是平台门禁；分派子代理时按方向席位 id 命名（或随后调用 swarm_seat 登记），编队面板会把已归位成员显示在对应席位旁。')
    expect(text).toContain('模板岗位与派员预算是两套口径')
    expect(text).toContain('额外角色不参与席位归位统计')
    expect(text).toContain('不要为了展示而虚构子代理')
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
  it('aggregates counts, running status, capacity and name-based seats without leaking unmatched names', async () => {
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
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('helper-x')
    expect(serialized).not.toContain('research-src-b')
    expect(serialized).not.toContain('legacy')
    expect(serialized).not.toContain('diagnostic')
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
    expect(JSON.stringify(result)).not.toContain('nobody')
    expect(JSON.stringify(result)).not.toContain('build-impl-a')

    // Without a selected direction the catalog is still aggregated, but no seat is assigned.
    const noDirection = await collectRuntime(host, 'root', null, signal, { store })
    expect(noDirection).toMatchObject({
      subagentCount: 2,
      runtimeCatalog: 'ok',
      seatAssignments: [],
    })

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
    expect(snapshot?.runtimeCatalog).toBeUndefined()
    expect(snapshot?.runtimeObservedAt).toBeUndefined()
  })
})

describe('swarm_form tool', () => {
  const root = agentOf('root-s1', { header: { agentPreset: 'swarm' } })

  it('writes the direction and returns the full playbook', async () => {
    const store = new FormationStore(tempDir())
    const tool = createSwarmFormTool(store, directions, modes, {
      presetOf: (session) => ((session as { header?: { agentPreset?: string } }).header?.agentPreset ?? null),
    })
    expect(tool.name).toBe('swarm_form')
    expect(tool.host).toBe('independent')
    expect(tool.parameters).toMatchObject({ required: ['direction'] })
    const result = JSON.parse(await tool.execute({ direction: 'review', note: 'audit' }, { agent: root }))
    expect(result.ok).toBe(true)
    expect(result.direction.id).toBe('review')
    expect(result.direction.stages[0].roles[0]).toEqual(expect.objectContaining({
      id: expect.any(String), name: expect.any(String), model: expect.any(String), effort: expect.any(String), write: expect.any(String),
    }))
    expect(result.direction.leadGuidance.length).toBeGreaterThan(0)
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
  it('declares the three mode presets plus the Host row', () => {
    const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
    expect(patch.match(/- id: preset-(?:swarm-lite|swarm|swarm-pro)\b/g)).toHaveLength(3)
    expect(patch).not.toContain('- id: preset-standard')
    expect(patch).toContain([
      '- id: swarm-formation',
      "      name: '@jiyr0119/dsh-swarm-preset'",
    ].join('\n'))
  })
})
