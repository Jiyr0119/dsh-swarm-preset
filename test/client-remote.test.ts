import { describe, expect, it } from 'vitest'
import { callFormation, type SwarmFormationFace } from '../src/client/remote'

const snapshot = {
  swarm: true,
  preset: 'swarm',
  mode: null,
  direction: null,
  directions: [{ id: 'research', name: '研究取证', short: 'Research' }],
  availableModes: ['swarm-lite', 'swarm', 'swarm-pro'],
  subagentCount: null,
}

const fullSnapshot = {
  swarm: true,
  preset: 'swarm-pro',
  mode: null,
  direction: {
    id: 'build',
    name: '工程交付',
    short: 'Build',
    description: '架构先行，按互不重叠的写域并行实现。',
    formation: '架构 → 并行实现 → 集成 → 验收',
    stages: [{
      name: '实现',
      roles: [{ id: 'build-impl-a', name: '实现 A', model: '主模型', effort: 'high', write: '写域：backend/**' }],
    }],
    gates: ['构建通过'],
    writePolicy: '按写域分开',
    writeScopes: ['实现 A：backend/**'],
    modelPolicy: '实现用主模型',
    outputs: ['diff 与变更说明'],
    leadGuidance: '先定架构/接口。',
  },
  directions: [{ id: 'build', name: '工程交付', short: 'Build' }],
  availableModes: ['swarm-lite', 'swarm', 'swarm-pro'],
  subagentCount: 3,
  subagentRunning: 1,
  runtimeCapacity: { running: 2, limit: 12 },
  seatAssignments: [
    { seatId: 'build-impl-a', agentId: 'a1', agentName: 'build-impl-a', source: 'name', boundAt: '2026-01-01T00:00:00.000Z' },
    { seatId: 'build-impl-b', agentId: 'a2', agentName: 'worker-b', source: 'tool', boundAt: '2026-01-01T00:00:01.000Z' },
  ],
  runtimeCatalog: 'partial',
  runtimeObservedAt: '2026-01-01T00:00:02.000Z',
}

function faceOf(result: unknown): SwarmFormationFace {
  return { formation: async () => result as never }
}

describe('callFormation', () => {
  it('parses a successful snapshot', async () => {
    const outcome = await callFormation(faceOf({ ok: true, value: JSON.stringify(snapshot) }), 's1')
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.snapshot.swarm).toBe(true)
      expect(outcome.snapshot.preset).toBe('swarm')
    }
  })

  it('keeps a legacy minimal snapshot parseable and omits absent runtime fields', async () => {
    const outcome = await callFormation(faceOf({ ok: true, value: JSON.stringify(snapshot) }), 's1')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshot.subagentCount).toBeNull()
    expect(outcome.snapshot.subagentRunning).toBeUndefined()
    expect(outcome.snapshot.runtimeCapacity).toBeUndefined()
    expect(outcome.snapshot.seatAssignments).toBeUndefined()
    expect(outcome.snapshot.runtimeCatalog).toBeUndefined()
    expect(outcome.snapshot.runtimeObservedAt).toBeUndefined()
  })

  it('parses and preserves runtime aggregates, seat assignments and role ids', async () => {
    const outcome = await callFormation(faceOf({ ok: true, value: JSON.stringify(fullSnapshot) }), 's1')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshot).toMatchObject({
      subagentCount: 3,
      subagentRunning: 1,
      runtimeCapacity: { running: 2, limit: 12 },
      seatAssignments: fullSnapshot.seatAssignments,
      runtimeCatalog: 'partial',
      runtimeObservedAt: '2026-01-01T00:00:02.000Z',
    })
    expect(outcome.snapshot.direction?.stages[0].roles[0].id).toBe('build-impl-a')
  })

  it('accepts explicit null runtime fields and up to 64 seat assignments', async () => {
    const assignments = Array.from({ length: 64 }, (_, index) => ({
      seatId: `seat-${index}`,
      agentId: `a-${index}`,
      agentName: `seat-${index}`,
      source: 'tool' as const,
      boundAt: '2026-01-01T00:00:00.000Z',
    }))
    const value = {
      ...snapshot,
      subagentCount: 0,
      subagentRunning: null,
      runtimeCapacity: null,
      seatAssignments: assignments,
      runtimeCatalog: null,
      runtimeObservedAt: null,
    }
    const outcome = await callFormation(faceOf({ ok: true, value: JSON.stringify(value) }), 's1')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshot.subagentCount).toBe(0)
    expect(outcome.snapshot.subagentRunning).toBeNull()
    expect(outcome.snapshot.runtimeCapacity).toBeNull()
    expect(outcome.snapshot.seatAssignments).toEqual(assignments)
    expect(outcome.snapshot.runtimeCatalog).toBeNull()
    expect(outcome.snapshot.runtimeObservedAt).toBeNull()
  })

  it('rejects malformed runtime fields instead of partially accepting them', async () => {
    const badSeat = { seatId: 'build-impl-a', agentId: 'a1', agentName: 'build-impl-a', source: 'name', boundAt: 't' }
    const bad: unknown[] = [
      { ...fullSnapshot, seatAssignments: 'nope' },
      { ...fullSnapshot, seatAssignments: null },
      { ...fullSnapshot, seatAssignments: [{ ...badSeat, source: 'guess' }] },
      { ...fullSnapshot, seatAssignments: [{ ...badSeat, agentName: '' }] },
      { ...fullSnapshot, seatAssignments: [{ ...badSeat, boundAt: 42 }] },
      { ...fullSnapshot, seatAssignments: Array.from({ length: 65 }, (_, index) => ({ ...badSeat, seatId: `seat-${index}`, agentId: `a-${index}` })) },
      { ...fullSnapshot, runtimeCapacity: { running: 1 } },
      { ...fullSnapshot, runtimeCapacity: { running: -1, limit: 4 } },
      { ...fullSnapshot, runtimeCapacity: { running: 1, limit: '12' } },
      { ...fullSnapshot, runtimeCapacity: 'nope' },
      { ...fullSnapshot, runtimeCatalog: 'broken' },
      { ...fullSnapshot, runtimeObservedAt: 123 },
      { ...fullSnapshot, subagentRunning: '1' },
      { ...fullSnapshot, subagentRunning: -1 },
      { ...fullSnapshot, subagentCount: -1 },
      {
        ...fullSnapshot,
        direction: {
          ...fullSnapshot.direction,
          stages: [{ name: '实现', roles: [{ id: '', name: '实现 A', model: '主模型', effort: 'high', write: '只读' }] }],
        },
      },
      {
        ...fullSnapshot,
        direction: {
          ...fullSnapshot.direction,
          stages: [{ name: '实现', roles: [{ id: 7, name: '实现 A', model: '主模型', effort: 'high', write: '只读' }] }],
        },
      },
    ]
    for (const candidate of bad) {
      expect(await callFormation(faceOf({ ok: true, value: JSON.stringify(candidate) }), 's1'))
        .toMatchObject({ ok: false, code: 'bad-response' })
    }
  })

  it('reports a missing Remote channel and a missing session without throwing', async () => {
    expect(await callFormation(null, 's1')).toMatchObject({ ok: false, code: 'no-remote' })
    expect(await callFormation(faceOf({ ok: true, value: '{}' }), '')).toMatchObject({ ok: false, code: 'no-session' })
  })

  it('passes through Host errors and rejects unparseable or missing values', async () => {
    expect(await callFormation(faceOf({ ok: false, error: { code: 'session/not-found', message: 'nope' } }), 's1'))
      .toMatchObject({ ok: false, code: 'session/not-found', error: 'nope' })
    expect(await callFormation(faceOf({ ok: true, value: 42 }), 's1')).toMatchObject({ ok: false, code: 'bad-response' })
    expect(await callFormation(faceOf({ ok: true, value: 'not json' }), 's1')).toMatchObject({ ok: false, code: 'bad-response' })
    expect(await callFormation(faceOf({ ok: true, value: '{"preset":"swarm"}' }), 's1'))
      .toMatchObject({ ok: false, code: 'bad-response' })
  })

  it('turns a thrown call into a local error', async () => {
    const face: SwarmFormationFace = {
      formation: async () => { throw new Error('socket closed') },
    }
    expect(await callFormation(face, 's1')).toMatchObject({ ok: false, code: 'local-error', error: 'socket closed' })
  })
})
