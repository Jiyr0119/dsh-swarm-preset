/**
 * Client-side access to the `jiyr0119SwarmFormation` Remote namespace.
 *
 * Third-party namespaces are not statically known to the client bundle, so this plugin
 * mounts its own Host-for-Client contribution with `ctx.remote.$mount()`. Once mounted,
 * the namespace appears as `ctx.remote[SWARM_NAMESPACE]`. The descriptor is handwritten
 * in the same shape as the generated Typert descriptors: a strict codec per parameter
 * and for the result, plus the declared cancellation signal.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/remote
 */
import {
  PACKAGE_NAME,
  SWARM_NAMESPACE,
  parseFormationSnapshot,
  type FormationSnapshot,
} from '../shared'

/** One Remote failure as it crosses the wire. */
export interface RemoteFailureLike {
  readonly code?: string
  readonly message?: string
}

/** Wire envelope of one unary Remote call. */
export type RemoteResultLike<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error?: RemoteFailureLike }

/** A strict codec: the shape must match generated output. */
export interface StrictCodec<Value = unknown> {
  readonly mode: 'strict'
  readonly typeSymbol: string
  readonly create: () => { parse(value: unknown): Value }
  readonly description?: string
}

/** The mounted namespace face. */
export interface SwarmFormationFace {
  formation(sessionId: string, signal?: AbortSignal): Promise<RemoteResultLike<unknown>>
}

/** Structural subset of `ctx.remote` used by this plugin. */
export interface RemoteLike {
  $mount(contribution: unknown): Promise<() => Promise<void>>
  readonly [SWARM_NAMESPACE]?: SwarmFormationFace
}

/** Outcome of one read, flattened for rendering. */
export type FormationOutcome =
  | { readonly ok: true; readonly snapshot: FormationSnapshot }
  | { readonly ok: false; readonly code: string; readonly error: string }

function strictCodec<Value>(
  typeSymbol: string,
  parse: (value: unknown) => Value,
  description?: string,
): StrictCodec<Value> {
  return {
    mode: 'strict',
    typeSymbol,
    create: () => ({ parse }),
    ...description === undefined ? {} : { description },
  }
}

const STRING_CODEC = strictCodec<string>(
  `${PACKAGE_NAME}#${SWARM_NAMESPACE}/formation:sessionId`,
  (value) => {
    if (typeof value !== 'string') throw new TypeError('sessionId must be a string')
    return value
  },
  'target session id; the gateway authorizes the call against this session.',
)

const RESULT_CODEC = strictCodec<string>(
  `${PACKAGE_NAME}#${SWARM_NAMESPACE}/formation:result`,
  (value) => {
    if (typeof value !== 'string') throw new TypeError('formation result must be a string')
    return value
  },
  'formation snapshot as JSON.',
)

/** The contribution the browser half mounts. */
export const SWARM_CONTRIBUTION = {
  package: PACKAGE_NAME,
  descriptors: [
    {
      id: `${PACKAGE_NAME}#${SWARM_NAMESPACE}/formation`,
      service: SWARM_NAMESPACE,
      namespace: SWARM_NAMESPACE,
      method: 'formation',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'sessionId', wire: 'sessionId', source: 'json', codec: STRING_CODEC }],
      cancellation: { parameter: 'signal' },
      result: RESULT_CODEC,
      description: 'Read one conversation\'s swarm mode and formation direction.',
    },
  ],
} as const

/**
 * Call `formation(sessionId)` and parse the snapshot. Never throws: the panel renders a
 * retry line instead of a crashed tab or section.
 * @param face - mounted namespace face, or null while the contribution is mounting.
 * @param sessionId - target session; empty is reported, not defaulted.
 * @returns the parsed snapshot or a named failure.
 */
export async function callFormation(
  face: SwarmFormationFace | null,
  sessionId: string,
): Promise<FormationOutcome> {
  if (face === null) return { ok: false, code: 'no-remote', error: 'the swarm formation channel is not available yet' }
  if (typeof sessionId !== 'string' || sessionId === '') {
    return { ok: false, code: 'no-session', error: 'no conversation selected' }
  }
  try {
    const result = await face.formation(sessionId)
    if (result.ok !== true) {
      return { ok: false, code: result.error?.code ?? 'remote', error: result.error?.message ?? 'the Host refused the read' }
    }
    if (typeof result.value !== 'string') return { ok: false, code: 'bad-response', error: 'the Host returned a non-string formation snapshot' }
    const snapshot = parseFormationSnapshot(result.value)
    if (snapshot === null) return { ok: false, code: 'bad-response', error: 'the formation snapshot could not be parsed' }
    return { ok: true, snapshot }
  } catch (error) {
    return { ok: false, code: 'local-error', error: String((error as Error)?.message ?? error) }
  }
}
