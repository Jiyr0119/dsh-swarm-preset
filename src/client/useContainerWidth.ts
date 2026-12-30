/**
 * Measure a container's available content width with ResizeObserver.
 *
 * Falls back to the supplied width when the DOM cannot measure (jsdom, SSR, a hidden
 * tab). Only positive finite widths replace the fallback, so the stage flow never
 * collapses to 0 during a hidden-tab layout pass. A callback ref is used so the
 * observer re-attaches if the chart mounts after a render where it had nothing to draw.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/useContainerWidth
 */
import { useCallback, useEffect, useState } from 'react'

export interface ContainerWidth {
  /** Callback ref for the measured wrapper. */
  readonly ref: (node: HTMLDivElement | null) => void
  readonly width: number
}

export function useContainerWidth(fallback = 440): ContainerWidth {
  const [element, setElement] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(fallback)
  const ref = useCallback((node: HTMLDivElement | null) => {
    setElement(node)
  }, [])

  useEffect(() => {
    if (element === null) return
    const accept = (value: number | undefined): void => {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return
      const rounded = Math.round(value)
      setWidth((previous) => (previous === rounded ? previous : rounded))
    }
    const measure = (): void => {
      try {
        accept(element.getBoundingClientRect().width)
      } catch {
        // jsdom / detached node: keep the fallback.
      }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rectWidth = entry.contentRect?.width
        const boxWidth = Array.isArray(entry.contentBoxSize) ? entry.contentBoxSize[0]?.inlineSize : undefined
        accept(rectWidth ?? boxWidth)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  return { ref, width }
}
