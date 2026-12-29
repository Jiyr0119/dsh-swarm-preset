import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import type { FormationOutcome } from '../../src/client/remote'
import { loadDirections } from '../../src/host/data'
import type { DirectionSpec, FormationSnapshot } from '../../src/shared'

const directions = loadDirections()
const review = directions.find((direction) => direction.id === 'review') as DirectionSpec
const research = directions.find((direction) => direction.id === 'research') as DirectionSpec

function snapshot(overrides: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return {
    swarm: true,
    preset: 'swarm',
    mode: {
      id: 'swarm',
      name: '蜂群模式',
      description: '日常默认；实质任务 4–6 个视角。',
      order: 10,
      verification: 'recommended',
      budget: { direct: 0, default: [4, 6], complex: [6, 10], max: 12 },
    },
    direction: review,
    updatedAt: '2026-12-29T08:00:00.000Z',
    source: 'user',
    directions: directions.map((direction) => ({ id: direction.id, name: direction.name, short: direction.short })),
    availableModes: ['swarm-lite', 'swarm', 'swarm-pro'],
    subagentCount: null,
    ...overrides,
  }
}

function ok(value: FormationSnapshot): Promise<FormationOutcome> {
  return Promise.resolve({ ok: true, snapshot: value })
}

describe('FormationPanel sidebar', () => {
  it('renders the full planned formation and seat configuration', async () => {
    const formation = vi.fn(async () => ok(snapshot()))
    render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)

    expect(await screen.findByText('必须闸门')).toBeTruthy()
    expect(formation).toHaveBeenCalledWith('s1')
    expect(screen.getByText('审查审计')).toBeTruthy()
    expect(screen.getByText('蜂群模式')).toBeTruthy()
    expect(screen.getByText('独立审查 → 反方 → 裁决')).toBeTruthy()
    expect(screen.getByText('计划槽位')).toBeTruthy()
    expect(screen.getAllByText('独立审查').length).toBeGreaterThan(0)
    expect(screen.getAllByText('逻辑 / 兼容').length).toBeGreaterThan(0)
    expect(screen.getAllByText('独立模型').length).toBeGreaterThan(0)
    expect(screen.getByText('问题按严重度分级')).toBeTruthy()
    expect(screen.getByText('至少一个独立裁决')).toBeTruthy()
    expect(screen.getByText('交付物')).toBeTruthy()
    expect(screen.getAllByText('写域').length).toBeGreaterThan(0)
    expect(screen.getByText('模型策略')).toBeTruthy()
    expect(screen.getByText('席位')).toBeTruthy()
    expect(screen.getByText(/不列出子代理名字与运行状态/)).toBeTruthy()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('打开编队')).toBeNull()
  })

  it('explains a non-swarm conversation instead of fabricating a formation', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null, updatedAt: undefined, source: undefined,
    }))} variant="sidebar" />)
    expect(await screen.findByText('当前会话不是蜂群模式')).toBeTruthy()
    expect(screen.getByText(/只有以 swarm-lite \/ swarm \/ swarm-pro 创建的会话/)).toBeTruthy()
    expect(screen.queryByText('必须闸门')).toBeNull()
  })

  it('shows the available directions when none is chosen', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: null }))} variant="sidebar" />)
    expect(await screen.findByText('尚未选择方向')).toBeTruthy()
    expect(screen.getByText(/\/swarm direction <id>/)).toBeTruthy()
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('Independent · independent')).toBeTruthy()
    expect(screen.queryByText('必须闸门')).toBeNull()
  })

  it('shows the mode verification requirement, including the forced review in pro mode', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({
      preset: 'swarm-pro',
      mode: {
        id: 'swarm-pro',
        name: '蜂群 · 专业模式',
        description: '重要、跨模块、高影响任务；强制独立验收与反方视角。',
        order: 12,
        verification: 'required',
        budget: { direct: 0, default: [6, 8], complex: [8, 12], max: 16 },
      },
    }))} variant="sidebar" />)
    expect(await screen.findByText(/模式验收：强制独立验收 \+ 反方/)).toBeTruthy()
  })

  it('shows the error and recovers through retry', async () => {
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1
        ? { ok: false, code: 'remote', error: 'boom' }
        : ok(snapshot())
    })
    render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    expect(await screen.findByText(/读取编队失败：boom/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('审查审计')).toBeTruthy()
  })
})

describe('FormationPanel aside', () => {
  it('renders the compact summary and opens the full view', async () => {
    const openSidebar = vi.fn()
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot())} variant="aside" openSidebar={openSidebar} />)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    expect(screen.getByText('独立审查 → 反方 → 裁决')).toBeTruthy()
    expect(screen.getByText(/关键闸门：问题按严重度分级、至少一个独立裁决、只读/)).toBeTruthy()
    expect(screen.queryByText('必须闸门')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('shows the no-direction hint and the open button', async () => {
    const openSidebar = vi.fn()
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: null }))} variant="aside" openSidebar={openSidebar} />)
    expect(await screen.findByText('尚未选择方向。')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('closes the overlay after opening the full view', async () => {
    const openSidebar = vi.fn()
    const dismissOverlay = vi.fn()
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot())}
      variant="aside"
      presentation="overlay"
      openSidebar={openSidebar}
      dismissOverlay={dismissOverlay}
    />)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
    expect(dismissOverlay).toHaveBeenCalledTimes(1)
  })

  it('renders nothing for a non-swarm conversation', async () => {
    const { container, rerender } = render(<FormationPanel
      sessionId="s1"
      formation={() => new Promise<FormationOutcome>(() => {})}
      variant="aside"
    />)
    expect(container.textContent).toBe('')
    rerender(<FormationPanel sessionId="s2" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null,
    }))} variant="aside" />)
    await waitFor(() => expect(container.textContent).toBe(''))
  })
})

describe('FormationPanel async lifecycle', () => {
  it('drops the previous session snapshot while the next session is loading', async () => {
    let resolveSecond: ((outcome: FormationOutcome) => void) | undefined
    const first = vi.fn(async () => ok(snapshot()))
    const second = vi.fn(() => new Promise<FormationOutcome>((resolve) => { resolveSecond = resolve }))
    const { rerender } = render(<FormationPanel sessionId="s1" formation={first} variant="sidebar" />)
    expect(await screen.findByText('审查审计')).toBeTruthy()

    rerender(<FormationPanel sessionId="s2" formation={second} variant="sidebar" />)
    expect(screen.queryByText('审查审计')).toBeNull()
    expect(screen.getByText('正在读取蜂群编队…')).toBeTruthy()

    resolveSecond?.({ ok: true, snapshot: snapshot({ direction: research }) })
    expect(await screen.findByText('研究取证')).toBeTruthy()
    expect(screen.queryByText('审查审计')).toBeNull()
  })

  it('keeps the last snapshot when a poll fails and shows the refresh error', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1 ? ok(snapshot()) : { ok: false, code: 'remote', error: 'boom' }
    })
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(1)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(await screen.findByText('刷新失败，显示上次读取。')).toBeTruthy()
      expect(screen.getByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(2)
    } finally {
      view.unmount()
      cleanup()
      vi.useRealTimers()
    }
  })

  it('polls every 2.5s, pauses while hidden and refreshes when visible again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const formation = vi.fn(async (_sessionId: string) => ok(snapshot()))
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(1)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(3)
    } finally {
      view.unmount()
      cleanup()
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })
})
