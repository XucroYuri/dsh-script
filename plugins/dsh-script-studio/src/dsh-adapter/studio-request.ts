import { HOST_CONTRACT_VERSION, type HostActor, type HostInvocation, type HostResponseEnvelope, type HostSuccessResult } from '@script-studio/contracts/host'
import type { ApiError, GetProjectHierarchyResponse } from '@script-studio/contracts/dto'
import { DEV_HOST, DEV_ACTOR, DEV_PROJECT_ID } from './dev-fixture.js'
import { HOST_ROUTE } from './routes.js'

export type CreateSeason = Extract<HostInvocation, { operation: 'create-season' }>
export type CreatedSeason = Extract<HostSuccessResult, { operation: 'create-season' }>

type Command<Operation extends HostInvocation['operation']> = Omit<Extract<HostInvocation, { operation: Operation }>, 'requestId'> & { operation: Operation }
const actor = DEV_ACTOR as HostActor
const projectId = DEV_PROJECT_ID as GetProjectHierarchyResponse['project']['id']

export class StudioRequestError extends Error {
  constructor(readonly code: ApiError['code'] | 'incompatible') { super(code) }
}

function requestId(): string {
  // getRandomValues is available on hosts opened over a local HTTP address.
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, '0')).join('')
}

export async function invokeStudio<Operation extends HostInvocation['operation']>(command: Command<Operation>, signal?: AbortSignal): Promise<Extract<HostSuccessResult, { operation: Operation }>> {
  const timeout = AbortSignal.timeout(12_000)
  const id = requestId()
  const response = await fetch(HOST_ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ contractVersion: HOST_CONTRACT_VERSION, host: DEV_HOST, invocation: { ...command, requestId: id } }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  const body = await response.json() as HostResponseEnvelope
  if (body.contractVersion?.split('.')[0] !== HOST_CONTRACT_VERSION.split('.')[0]) throw new StudioRequestError('incompatible')
  if (body.requestId !== id) throw new Error('Unexpected Host response ID')
  if (body.ok === false) throw new StudioRequestError(body.error.code)
  if (body.ok !== true || !response.ok || body.result.operation !== command.operation) throw new Error('Unexpected Host response')
  return body.result as Extract<HostSuccessResult, { operation: Operation }>
}

export async function readStudio(signal: AbortSignal) {
  const negotiated = await invokeStudio({ operation: 'capabilities' }, signal)
  if (negotiated.capabilities.hierarchyRead !== true) return { hierarchy: null, canCreate: false }
  const { hierarchy } = await invokeStudio({ operation: 'get-project-hierarchy', actor, payload: { projectId } }, signal)
  if (hierarchy.project.id !== DEV_PROJECT_ID || hierarchy.team.id !== DEV_ACTOR.teamId || !Array.isArray(hierarchy.seasons) || !Array.isArray(hierarchy.episodes)) {
    throw new Error('Unexpected example project')
  }
  return {
    hierarchy,
    canCreate: negotiated.capabilities.commandCreateSeason === true && hierarchy.project.medium === 'episodic' &&
      [hierarchy.team, hierarchy.ip, hierarchy.project].every(item => item.status === 'active'),
  }
}

export function seasonCommand(hierarchy: GetProjectHierarchyResponse, title: string, firstEpisodeTitle: string): Omit<CreateSeason, 'requestId'> {
  const id = requestId()
  return {
    operation: 'create-season', actor,
    payload: {
      projectId: hierarchy.project.id,
      seasonId: `season-${id}` as CreateSeason['payload']['seasonId'],
      firstEpisodeId: `episode-${id}` as CreateSeason['payload']['firstEpisodeId'],
      title, firstEpisodeTitle, expectedProjectRevision: hierarchy.project.revision,
      idempotencyKey: id as CreateSeason['payload']['idempotencyKey'],
      requestHash: id as CreateSeason['payload']['requestHash'],
    },
  }
}

export function applyCreatedSeason(hierarchy: GetProjectHierarchyResponse, result: CreatedSeason, command: Omit<CreateSeason, 'requestId'>): GetProjectHierarchyResponse | null {
  const { payload } = command
  const { season, episode, projectRevision } = result
  if (season.id !== payload.seasonId || episode.id !== payload.firstEpisodeId || season.projectId !== payload.projectId ||
      episode.projectId !== payload.projectId || episode.seasonId !== season.id || season.title !== payload.title || episode.title !== payload.firstEpisodeTitle ||
      projectRevision !== payload.expectedProjectRevision + 1) {
    throw new Error('Unexpected created season')
  }
  if (hierarchy.seasons.some(row => row.id === season.id)) return hierarchy
  if (hierarchy.project.revision !== payload.expectedProjectRevision) return null
  return {
    ...hierarchy,
    project: { ...hierarchy.project, revision: projectRevision },
    seasons: [...hierarchy.seasons, season],
    episodes: [...hierarchy.episodes, episode],
  }
}
