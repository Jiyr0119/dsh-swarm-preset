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
