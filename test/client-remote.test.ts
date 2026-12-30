import { describe, expect, it } from 'vitest'
import { callFormation, type SwarmFormationFace } from '../src/client/remote'
import { MAX_AGENT_NODES, MAX_SEAT_RUNTIME, type AgentNode } from '../src/shared'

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
  seatRuntime: [
    {
      seatId: 'build-impl-a',
      agentId: 'a1',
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
    },
    {
      seatId: 'build-impl-b',
      agentId: 'a2',
      agentName: 'worker-b',
      running: false,
      live: false,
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
  ],
  agentNodes: [
    {
      agentId: 'a1',
      agentName: 'build-impl-a',
      parentId: 'root-1',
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
    },
    {
      agentId: 'a2',
      agentName: 'worker-b',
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
      createdAt: null,
      lastTurnEndedAt: 1_700_000_009_000,
      lastTurnCompleted: true,
      activeSince: null,
      model: null,
      provider: null,
      effort: null,
      inherited: null,
      inheritedEventCount: null,
      timelineEnd: 1_700_000_009_000,
    },
  ] satisfies AgentNode[],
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
    expect(outcome.snapshot.seatRuntime).toBeUndefined()
    expect(outcome.snapshot.agentNodes).toBeUndefined()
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
      seatRuntime: fullSnapshot.seatRuntime,
      agentNodes: fullSnapshot.agentNodes,
    })
    expect(outcome.snapshot.direction?.stages[0].roles[0].id).toBe('build-impl-a')
    expect(outcome.snapshot.seatRuntime).toEqual(fullSnapshot.seatRuntime)
    expect(outcome.snapshot.agentNodes).toEqual(fullSnapshot.agentNodes)
  })

  it('parses seatRuntime entries with explicit nulls and accepts exactly 16 entries', async () => {
    const nullable = {
      seatId: 'seat-0',
      agentId: 'a-0',
      agentName: 'seat-0',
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
    const runtime = Array.from({ length: MAX_SEAT_RUNTIME }, (_, index) => ({
      ...nullable,
      seatId: `seat-${index}`,
      agentId: `a-${index}`,
      agentName: `seat-${index}`,
    }))
    const outcome = await callFormation(
      faceOf({ ok: true, value: JSON.stringify({ ...snapshot, seatRuntime: runtime }) }),
      's1',
    )
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshot.seatRuntime).toEqual(runtime)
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

  it('parses agentNodes with explicit nulls, accepts exactly 32 nodes and accepts seat-less root children', async () => {
    const nullable = {
      agentId: 'a-0',
      agentName: 'n-0',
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
    }
    const nodes = Array.from({ length: MAX_AGENT_NODES }, (_, index) => ({
      ...nullable,
      agentId: `a-${index}`,
      agentName: `n-${index}`,
    }))
    const outcome = await callFormation(
      faceOf({ ok: true, value: JSON.stringify({ ...snapshot, agentNodes: nodes }) }),
      's1',
    )
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.snapshot.agentNodes).toEqual(nodes)
    // Explicit nulls on a tool seat are valid too.
    const toolNode = { ...nullable, agentId: 't1', agentName: 'worker-t', seatId: 'build-verify', seatSource: 'tool' }
    const toolOutcome = await callFormation(
      faceOf({ ok: true, value: JSON.stringify({ ...snapshot, agentNodes: [toolNode] }) }),
      's1',
    )
    expect(toolOutcome.ok).toBe(true)
    if (toolOutcome.ok) expect(toolOutcome.snapshot.agentNodes?.[0].seatSource).toBe('tool')
  })

  it('rejects malformed runtime fields instead of partially accepting them', async () => {
    const badSeat = { seatId: 'build-impl-a', agentId: 'a1', agentName: 'build-impl-a', source: 'name', boundAt: 't' }
    const runtimeSample = fullSnapshot.seatRuntime[0] as unknown as Record<string, unknown>
    const runtimeWithout = (key: string): Record<string, unknown> => {
      const copy = { ...runtimeSample }
      delete copy[key]
      return copy
    }
    const nodeSample = fullSnapshot.agentNodes[0] as unknown as Record<string, unknown>
    const nodeWithout = (key: string): Record<string, unknown> => {
      const copy = { ...nodeSample }
      delete copy[key]
      return copy
    }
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
      { ...fullSnapshot, seatRuntime: null },
      { ...fullSnapshot, seatRuntime: 'nope' },
      { ...fullSnapshot, seatRuntime: {} },
      { ...fullSnapshot, seatRuntime: [null] },
      { ...fullSnapshot, seatRuntime: ['nope'] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, running: 'yes' }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, live: 1 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, inherited: 'false' }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, lastTurnCompleted: 0 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, tokens: -1 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, tokens: 1.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, steps: 1.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, turns: 2.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, durationMs: -1 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, createdAt: 1.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, lastTurnEndedAt: -2 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, activeSince: -1 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, activeSince: 1.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, inheritedEventCount: -1 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, timelineEnd: 1.5 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, model: 7 }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, provider: [] }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, effort: {} }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, seatId: '' }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, agentId: ' ' }] },
      { ...fullSnapshot, seatRuntime: [{ ...runtimeSample, agentName: 5 }] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('seatId')] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('running')] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('tokens')] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('activeSince')] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('model')] },
      { ...fullSnapshot, seatRuntime: [runtimeWithout('timelineEnd')] },
      {
        ...fullSnapshot,
        seatRuntime: Array.from({ length: MAX_SEAT_RUNTIME + 1 }, (_, index) => ({
          ...runtimeSample,
          seatId: `seat-${index}`,
          agentId: `a-${index}`,
        })),
      },
      { ...fullSnapshot, agentNodes: null },
      { ...fullSnapshot, agentNodes: 'nope' },
      { ...fullSnapshot, agentNodes: {} },
      { ...fullSnapshot, agentNodes: [null] },
      { ...fullSnapshot, agentNodes: ['nope'] },
      { ...fullSnapshot, agentNodes: [{}] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, agentId: '' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, agentId: '   ' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, agentId: 5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, agentName: '' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, agentName: null }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, parentId: '' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, parentId: 5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, depth: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, depth: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, depth: '1' }] },
      // seatId and seatSource must agree (both set or both null).
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, seatId: null }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, seatSource: null }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, seatId: 'Bad_Seat' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, seatSource: 'guess' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, running: 'yes' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, live: 1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, inherited: 'false' }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, lastTurnCompleted: 0 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, tokens: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, tokens: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, steps: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, turns: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, durationMs: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, createdAt: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, lastTurnEndedAt: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, activeSince: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, inheritedEventCount: -1 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, timelineEnd: 1.5 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, model: 7 }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, provider: [] }] },
      { ...fullSnapshot, agentNodes: [{ ...nodeSample, effort: {} }] },
      { ...fullSnapshot, agentNodes: [nodeWithout('agentId')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('agentName')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('parentId')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('depth')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('seatId')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('seatSource')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('running')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('live')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('tokens')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('steps')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('turns')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('durationMs')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('createdAt')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('lastTurnEndedAt')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('lastTurnCompleted')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('activeSince')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('model')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('provider')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('effort')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('inherited')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('inheritedEventCount')] },
      { ...fullSnapshot, agentNodes: [nodeWithout('timelineEnd')] },
      {
        ...fullSnapshot,
        agentNodes: Array.from({ length: MAX_AGENT_NODES + 1 }, (_, index) => ({
          ...nodeSample,
          agentId: `a-${index}`,
          agentName: `n-${index}`,
        })),
      },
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
