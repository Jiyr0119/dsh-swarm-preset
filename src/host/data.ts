/** Load the package's static mode/direction data. */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import type { DirectionSpec, ModeSpec } from '../shared'

const here = dirname(fileURLToPath(import.meta.url))

/** Try both the bundled `lib/index.js` location and the source/test location. */
function findFile(name: string): string {
  const candidates = [
    resolve(here, '..', name),       // lib/index.js -> package root
    resolve(here, '..', '..', name), // src/host/data.ts -> package root
    resolve(here, name),             // package root (if inlined)
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error(`cannot find ${name} next to ${here}`)
}

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(findFile(name), 'utf8'))
}

/** Load and lightly validate modes.json. */
export function loadModes(): ModeSpec[] {
  const raw = readJson('modes.json') as { modes?: unknown }
  if (!Array.isArray(raw.modes)) throw new Error('modes.json has no modes array')
  const modes = raw.modes.filter((mode): mode is ModeSpec => {
    if (mode === null || typeof mode !== 'object') return false
    const item = mode as Record<string, unknown>
    return typeof item.id === 'string' && typeof item.name === 'string' && typeof item.order === 'number'
  })
  if (modes.length === 0) throw new Error('modes.json has no valid modes')
  return modes
}

/** Load and lightly validate directions.json. */
export function loadDirections(): DirectionSpec[] {
  const raw = readJson('directions.json') as { directions?: unknown }
  if (!Array.isArray(raw.directions)) throw new Error('directions.json has no directions array')
  const directions = raw.directions.filter((direction): direction is DirectionSpec => {
    if (direction === null || typeof direction !== 'object') return false
    const item = direction as Record<string, unknown>
    return typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.stages) && typeof item.leadGuidance === 'string'
  })
  if (directions.length === 0) throw new Error('directions.json has no valid directions')
  return directions
}

/** Resolve the package root directory (for diagnostics/tests). */
export function packageRoot(): string {
  return findFile('directions.json') && resolve(findFile('directions.json'), '..')
}
