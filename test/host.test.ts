import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it } from 'vitest'
import { FormationStore, defaultFormationDir, formationStem } from '../src/host/store'
import { loadDirections, loadModes } from '../src/host/data'
import { createSwarmFormTool } from '../src/host/tools'
import { createSwarmCommand } from '../src/host/command'
import { createSwarmPromptSections, isSwarmRootSession, presetOfSession, usagePrompt } from '../src/host/prompt'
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
  })

  it('usage text mentions the direction tool and the mode budget', () => {
    const text = usagePrompt(findMode(modes, 'swarm'))
    expect(text).toContain('swarm_form')
    expect(text).toContain('/swarm direction')
    expect(text).toContain('12')
    expect(text).toContain('不能热切换')
    expect(text).not.toContain('蜂群模式（蜂群模式）')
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
      name: expect.any(String), model: expect.any(String), effort: expect.any(String), write: expect.any(String),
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
    expect(store.readSync('cmd-s1')).toMatchObject({ direction: 'review', source: 'user' })

    const status = await command.handler({ agent: { id: 'cmd-s1' }, rawInput: 'status' })
    expect(status.text).toContain('当前方向：审查审计')
    expect(status.text).toContain('必须闸门')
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
