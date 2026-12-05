import type { HostAdapterPort, HostInvocation, HostResponseEnvelope } from '@script-studio/contracts/host'
import { asEpisodeId, asIdempotencyKey, asProjectId, asRequestHash, asSeasonId, DomainError } from '@script-studio/domain'
import type { Stage2DevHostFixture } from './dev-host-fixture.js'

type Operation = HostInvocation['operation']
interface SeasonFields {
  title: string
  firstEpisodeTitle: string
  expectedProjectRevision: number
  seasonId: string
  firstEpisodeId: string
  idempotencyKey: string
}
type ToolArguments = Partial<SeasonFields> & { projectId?: string; requestHash?: string }
type ToolCrypto = { randomUUID(): string; subtle: Pick<SubtleCrypto, 'digest'> }

const seasonFields = ['title', 'firstEpisodeTitle', 'expectedProjectRevision', 'seasonId', 'firstEpisodeId', 'idempotencyKey'] as const
const allowed: Record<Operation, readonly string[]> = {
  capabilities: [],
  'get-project-hierarchy': ['projectId'],
  'create-season': ['projectId', ...seasonFields, 'requestHash'],
}

function parseArguments(operation: Operation, value: unknown): ToolArguments {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DomainError('validation', 'Arguments must be an object.')
  for (const [key, field] of Object.entries(value)) {
    if (!allowed[operation].includes(key)) throw new DomainError('validation', `Unexpected argument: ${key}.`)
    if (key === 'expectedProjectRevision') {
      if (typeof field !== 'number' || !Number.isSafeInteger(field) || field < 1) throw new DomainError('validation', `${key} must be a positive integer.`)
    } else if (typeof field !== 'string' || !field.trim()) {
      throw new DomainError('validation', `${key} must be a non-empty string.`)
    }
  }
  return { ...value } as ToolArguments
}

function hasSeasonFields(input: ToolArguments): input is SeasonFields & ToolArguments {
  return seasonFields.every(key => input[key] !== undefined)
}

async function hashRequest(payload: Omit<Extract<HostInvocation, { operation: 'create-season' }>['payload'], 'requestHash'>, subtle: ToolCrypto['subtle']) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const digest = await subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function createDevHostTools(
  host: Pick<HostAdapterPort, 'invoke'>,
  fixture: Pick<Stage2DevHostFixture, 'actor' | 'projectId'>,
  crypto: ToolCrypto = globalThis.crypto,
) {
  // Freeze only command inputs. Even a retry must obtain its result from the Host API.
  const frozen = new Map<string, SeasonFields>()

  return async function invokeTool(operation: Operation, rawArgs: unknown, callId: string, signal?: AbortSignal): Promise<HostResponseEnvelope> {
    signal?.throwIfAborted()
    const args = parseArguments(operation, rawArgs)
    const requestId = crypto.randomUUID()
    if (operation === 'capabilities') return host.invoke({ requestId, operation })
    const projectId = args.projectId === undefined ? fixture.projectId : asProjectId(args.projectId)
    const actor = fixture.actor
    const read: HostInvocation = { requestId, operation: 'get-project-hierarchy', actor, payload: { projectId } }
    if (operation === 'get-project-hierarchy') return host.invoke(read)

    let fields: SeasonFields
    if (hasSeasonFields(args)) {
      fields = args
    } else {
      const explicitKey = args.idempotencyKey === undefined ? undefined : asIdempotencyKey(args.idempotencyKey)
      const scope = JSON.stringify([projectId, explicitKey === undefined ? 'call' : 'key', explicitKey ?? callId])
      let defaults = frozen.get(scope)
      if (!defaults) {
        const response = await host.invoke(read)
        if (!response.ok) return response
        if (response.result.operation !== 'get-project-hierarchy') throw new Error('Unexpected Host hierarchy response.')
        const { hierarchy } = response.result
        if (hierarchy.project.id !== projectId || hierarchy.team.id !== actor.teamId) throw new Error('Unexpected Host project.')
        const id = crypto.randomUUID()
        // A concurrent retry can freeze the same call while the hierarchy is being read.
        defaults = frozen.get(scope) ?? {
          title: `第 ${hierarchy.seasons.length + 1} 季`, firstEpisodeTitle: '第一集',
          expectedProjectRevision: hierarchy.project.revision,
          seasonId: `season-${id}`, firstEpisodeId: `episode-${id}`, idempotencyKey: id,
        }
        frozen.set(scope, defaults)
      }
      fields = { ...defaults, ...args }
    }

    const payload = {
      projectId,
      seasonId: asSeasonId(fields.seasonId), title: fields.title.trim(),
      firstEpisodeId: asEpisodeId(fields.firstEpisodeId), firstEpisodeTitle: fields.firstEpisodeTitle.trim(),
      expectedProjectRevision: fields.expectedProjectRevision,
      idempotencyKey: asIdempotencyKey(fields.idempotencyKey),
    }
    const requestHash = asRequestHash(args.requestHash ?? await hashRequest(payload, crypto.subtle))
    signal?.throwIfAborted()
    return host.invoke({ requestId, operation: 'create-season', actor, payload: { ...payload, requestHash } })
  }
}
