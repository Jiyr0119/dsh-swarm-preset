/**
 * Per-session formation state.
 *
 * The direction is a plugin-owned, session-scoped JSON document. It is not
 * written to the DSH session log: the platform does not let third-party plugins
 * append event types, and the direction is a UI/prompt overlay rather than a
 * durable task ledger. The prompt section reads this file synchronously; the
 * command/tool writes it atomically.
 */
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseStoredFormation } from '../shared'

export interface StoredFormation {
  readonly direction: string
  readonly updatedAt: string
  readonly source: 'user' | 'tool'
  readonly note?: string
}

/** Default directory: `<DSH_HOME>/swarm-formation`, or `~/.dsh/swarm-formation`. */
export function defaultFormationDir(): string {
  const home = process.env.DSH_HOME
  let root: string
  if (typeof home === 'string' && home.trim() !== '') {
    const trimmed = home.trim()
    root = trimmed === '~'
      ? homedir()
      : trimmed.startsWith('~/')
        ? join(homedir(), trimmed.slice(2))
        : trimmed
  } else {
    root = join(homedir(), '.dsh')
  }
  return resolve(root, 'swarm-formation')
}

/** Stable, filesystem-safe file name for a session id. */
export function formationStem(sessionId: string): string {
  const safe = sessionId.replace(/[^A-Za-z0-9._-]/gu, '_').slice(0, 80) || 'anonymous'
  const digest = createHash('sha256').update(sessionId).digest('hex').slice(0, 12)
  return `${safe}-${digest}`
}

export class FormationStore {
  readonly dir: string

  constructor(dir: string = defaultFormationDir()) {
    this.dir = dir
  }

  /** Absolute path for one session's formation. */
  fileFor(sessionId: string): string {
    return join(this.dir, `${formationStem(sessionId)}.json`)
  }

  /** Read one session's state; missing or malformed files mean "no direction". */
  readSync(sessionId: string): StoredFormation | null {
    try {
      return parseStoredFormation(JSON.parse(readFileSync(this.fileFor(sessionId), 'utf8')))
    } catch {
      return null
    }
  }

  /** Read one session's state asynchronously. */
  async read(sessionId: string): Promise<StoredFormation | null> {
    try {
      return parseStoredFormation(JSON.parse(await readFile(this.fileFor(sessionId), 'utf8')))
    } catch {
      return null
    }
  }

  /** Atomically write one session's direction. */
  async write(sessionId: string, direction: string, source: StoredFormation['source'], note?: string): Promise<StoredFormation> {
    const state: StoredFormation = {
      direction,
      updatedAt: new Date().toISOString(),
      source,
      ...note === undefined || note.trim() === '' ? {} : { note: note.trim() },
    }
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    const target = this.fileFor(sessionId)
    // The random suffix keeps two near-simultaneous writes in one process (for
    // example a command and a tool call on the same session) off the same temp path.
    const temp = `${target}.new-${process.pid}-${Date.now()}-${randomBytes(6).toString('hex')}`
    try {
      await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temp, target)
    } catch (error) {
      try {
        await unlink(temp)
      } catch {
        /* the temp file was never created or is already gone */
      }
      throw error
    }
    return state
  }
}
