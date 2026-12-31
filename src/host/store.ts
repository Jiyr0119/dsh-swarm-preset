/**
 * Per-session formation state.
 *
 * The direction is a plugin-owned, session-scoped JSON document. It is not
 * written to the DSH session log: the platform does not let third-party plugins
 * append event types, and the direction is a UI/prompt overlay rather than a
 * durable task ledger. The prompt section reads this file synchronously; the
 * command/tool writes it atomically.
 *
 * Explicit seat bindings live next to it in `<stem>.seats.json` (same 0600 /
 * atomic-write rules); they only record which started direct subagent the lead
 * attached to a seat, never the full subagent roster.
 *
 * The latest `swarm_receipt` delivery receipt lives beside them in
 * `<stem>.receipt.json` (same 0600 / atomic-write rules, same per-session
 * queue); a missing or malformed receipt file reads as "no receipt".
 */
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  parseDeliveryReceipt,
  parseStoredFormation,
  type DeliveryReceipt,
  type SeatBinding,
} from '../shared'

export type { SeatBinding } from '../shared'

export interface StoredFormation {
  readonly direction: string
  readonly updatedAt: string
  readonly source: 'user' | 'tool'
  readonly note?: string
}

/** On-disk shape of `<stem>.seats.json`. */
export interface StoredSeats {
  readonly version: 1
  readonly direction: string
  readonly bindings: readonly SeatBinding[]
}

/** On-disk shape of `<stem>.receipt.json` (the latest receipt only). */
export interface StoredReceipt {
  readonly version: 1
  readonly receipt: DeliveryReceipt
}

/** Outcome of an atomic tool write (`swarm_form`): confirmed, or refused because the user owns a different direction. */
export type ToolDirectionWriteResult =
  | {
    readonly ok: true
    readonly state: StoredFormation
    readonly source: StoredFormation['source']
    readonly keptUser: boolean
  }
  | { readonly ok: false; readonly previousDirection: string }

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

function parseBinding(value: unknown): SeatBinding | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  if (typeof raw.seatId !== 'string' || raw.seatId.trim() === '') return undefined
  if (typeof raw.agentName !== 'string' || raw.agentName.trim() === '') return undefined
  if (typeof raw.boundAt !== 'string' || raw.boundAt.trim() === '') return undefined
  return { seatId: raw.seatId, agentName: raw.agentName, boundAt: raw.boundAt }
}

/** Parse a seats file defensively; any malformed structure means "no bindings". */
function parseStoredSeats(value: unknown): SeatBinding[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return []
  const raw = value as Record<string, unknown>
  if (!Array.isArray(raw.bindings)) return []
  if (raw.direction !== undefined && typeof raw.direction !== 'string') return []
  const bindings: SeatBinding[] = []
  for (const item of raw.bindings) {
    const parsed = parseBinding(item)
    if (parsed === undefined) return []
    bindings.push(parsed)
  }
  return bindings
}

/** Parse a receipt file defensively; any missing or malformed structure means "no receipt". */
function parseStoredReceipt(value: unknown): DeliveryReceipt | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (raw.version !== 1) return null
  return parseDeliveryReceipt(raw.receipt)
}

export class FormationStore {
  readonly dir: string
  /** Per-session serialization for direction writes and seat-binding read-modify-write. */
  private readonly sessionQueues = new Map<string, Promise<void>>()

  /** Run one state change after earlier changes for the same session (in this process). */
  private enqueue<T>(sessionId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.sessionQueues.get(sessionId) ?? Promise.resolve()
    const run = previous.catch(() => {}).then(task)
    this.sessionQueues.set(sessionId, run.then(() => undefined, () => undefined))
    return run
  }

  constructor(dir: string = defaultFormationDir()) {
    this.dir = dir
  }

  /** Absolute path for one session's formation. */
  fileFor(sessionId: string): string {
    return join(this.dir, `${formationStem(sessionId)}.json`)
  }

  /** Absolute path for one session's seat bindings (same directory as the direction journal). */
  seatsFileFor(sessionId: string): string {
    return join(this.dir, `${formationStem(sessionId)}.seats.json`)
  }

  /** Absolute path for one session's latest delivery receipt (same directory as the direction journal). */
  receiptFileFor(sessionId: string): string {
    return join(this.dir, `${formationStem(sessionId)}.receipt.json`)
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

  /** Read one session's seat bindings synchronously; missing or malformed means none. */
  readSeatsSync(sessionId: string): SeatBinding[] {
    try {
      return parseStoredSeats(JSON.parse(readFileSync(this.seatsFileFor(sessionId), 'utf8')))
    } catch {
      return []
    }
  }

  /** Read one session's seat bindings asynchronously; missing or malformed means none. */
  async readSeats(sessionId: string): Promise<SeatBinding[]> {
    try {
      return parseStoredSeats(JSON.parse(await readFile(this.seatsFileFor(sessionId), 'utf8')))
    } catch {
      return []
    }
  }

  /** Read one session's latest delivery receipt synchronously; missing or malformed means null. */
  readReceiptSync(sessionId: string): DeliveryReceipt | null {
    try {
      return parseStoredReceipt(JSON.parse(readFileSync(this.receiptFileFor(sessionId), 'utf8')))
    } catch {
      return null
    }
  }

  /** Read one session's latest delivery receipt asynchronously; missing or malformed means null. */
  async readReceipt(sessionId: string): Promise<DeliveryReceipt | null> {
    try {
      return parseStoredReceipt(JSON.parse(await readFile(this.receiptFileFor(sessionId), 'utf8')))
    } catch {
      return null
    }
  }

  /**
   * Atomically write (overwrite) one session's latest delivery receipt. The
   * receipt is re-validated by the shared strict parser first, so a malformed
   * receipt is never persisted; the write shares the per-session queue with
   * direction/seat writes.
   */
  async writeReceipt(sessionId: string, receipt: DeliveryReceipt): Promise<DeliveryReceipt> {
    const parsed = parseDeliveryReceipt(receipt)
    if (parsed === null) throw new Error('invalid delivery receipt: summary/acceptance/verification/gaps/createdAt/direction are required and bounded')
    const state: StoredReceipt = { version: 1, receipt: parsed }
    await this.enqueue(sessionId, () => this.writeAtomic(this.receiptFileFor(sessionId), `${JSON.stringify(state, null, 2)}\n`))
    return parsed
  }

  /** Atomically write one session's seat bindings for the given direction. */
  async writeSeats(sessionId: string, direction: string, bindings: readonly SeatBinding[]): Promise<void> {
    const state: StoredSeats = {
      version: 1,
      direction,
      bindings: bindings.map((binding) => ({
        seatId: binding.seatId,
        agentName: binding.agentName,
        boundAt: binding.boundAt,
      })),
    }
    await this.writeAtomic(this.seatsFileFor(sessionId), `${JSON.stringify(state, null, 2)}\n`)
  }

  /**
   * Bind one seat, replacing any binding for the same seat or the same agent name.
   * The read-modify-write runs in a per-session queue so concurrent `swarm_seat`
   * calls in one process never drop each other's bindings. It also re-checks the
   * current direction inside the queue so an in-flight binding cannot be written
   * back after a direction switch.
   */
  async bindSeat(sessionId: string, direction: string, binding: SeatBinding): Promise<SeatBinding> {
    await this.enqueue(sessionId, async () => {
      const current = this.readSync(sessionId)
      if (current !== null && current.direction !== direction) {
        throw new Error(`the swarm direction changed to "${current.direction}" while binding seat "${binding.seatId}"; retry with the current direction`)
      }
      const existing = await this.readSeats(sessionId)
      const kept = existing.filter((item) => item.seatId !== binding.seatId && item.agentName !== binding.agentName)
      await this.writeSeats(sessionId, direction, [...kept, binding])
    })
    return binding
  }

  /** Atomically write one session's direction. */
  async write(sessionId: string, direction: string, source: StoredFormation['source'], note?: string): Promise<StoredFormation> {
    return this.enqueue(sessionId, () => this.writeUnqueued(sessionId, direction, source, note))
  }

  /**
   * Atomically write a direction chosen by the `swarm_form` tool.
   *
   * A direction the user set with `/swarm direction` is authoritative: a
   * different requested direction is refused without touching the journal, and
   * the same direction is confirmed with `source: 'user'` (the user's note is
   * kept when the tool passes none). Read, check and write run inside one
   * per-session queue task, so a concurrent `/swarm direction` can never be
   * overwritten between the check and the write.
   */
  async writeFromTool(sessionId: string, direction: string, note?: string): Promise<ToolDirectionWriteResult> {
    return this.enqueue(sessionId, async (): Promise<ToolDirectionWriteResult> => {
      const previous = this.readSync(sessionId)
      if (previous !== null && previous.source === 'user' && previous.direction !== direction) {
        return { ok: false, previousDirection: previous.direction }
      }
      const keptUser = previous !== null && previous.source === 'user'
      const source: StoredFormation['source'] = keptUser ? 'user' : 'tool'
      const trimmed = typeof note === 'string' ? note.trim() : ''
      const effectiveNote = trimmed === '' ? (keptUser ? previous?.note : undefined) : trimmed
      const state = await this.writeUnqueued(sessionId, direction, source, effectiveNote)
      return { ok: true, state, source, keptUser }
    })
  }

  private async writeUnqueued(
    sessionId: string,
    direction: string,
    source: StoredFormation['source'],
    note?: string,
  ): Promise<StoredFormation> {
    const previous = this.readSync(sessionId)
    const state: StoredFormation = {
      direction,
      updatedAt: new Date().toISOString(),
      source,
      ...note === undefined || note.trim() === '' ? {} : { note: note.trim() },
    }
    await this.writeAtomic(this.fileFor(sessionId), `${JSON.stringify(state, null, 2)}\n`)
    // Seat bindings belong to one direction. Changing the direction invalidates
    // them so an explicit binding from an earlier selection cannot outrank a new
    // name-convention binding when the user switches back later.
    if (previous?.direction !== direction) {
      try {
        await unlink(this.seatsFileFor(sessionId))
      } catch {
        /* no stale binding file */
      }
    }
    return state
  }

  private async writeAtomic(target: string, content: string): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    // The random suffix keeps two near-simultaneous writes in one process (for
    // example a command and a tool call on the same session) off the same temp path.
    const temp = `${target}.new-${process.pid}-${Date.now()}-${randomBytes(6).toString('hex')}`
    try {
      await writeFile(temp, content, { encoding: 'utf8', mode: 0o600 })
      await rename(temp, target)
    } catch (error) {
      try {
        await unlink(temp)
      } catch {
        /* the temp file was never created or is already gone */
      }
      throw error
    }
  }
}
