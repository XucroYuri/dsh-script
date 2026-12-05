import { describe, expect, it } from 'vitest'
import { HOST_CONTRACT_VERSION, type HostIdentity, type HostInvocation } from '@script-studio/contracts/host'
import { asEpisodeId, asIdempotencyKey, asIpId, asMemberId, asProjectId, asRequestHash, asSeasonId, asTeamId, type ProjectHierarchy } from '@script-studio/domain'
import { DevHostApi } from '../src/index.js'

function fixture(team = 'team-1', project = 'project-1', writer = 'member-writer') {
  const teamId = asTeamId(team), ipId = asIpId('ip-1'), projectId = asProjectId(project), seasonId = asSeasonId('season-1')
  const hierarchy: ProjectHierarchy = {
    team: { id: teamId, name: '第一工作室', status: 'active', revision: 1 },
    ip: { id: ipId, teamId, name: '潮汐 IP', status: 'active', revision: 1 },
    project: { id: projectId, teamId, ipId, title: '潮汐尽头', medium: 'episodic', status: 'active', revision: 1 },
    seasons: [{ id: seasonId, projectId, title: '第一季', position: 1, status: 'active', revision: 1, system: false }],
    episodes: [{ id: asEpisodeId('episode-1'), projectId, seasonId, title: '第一集', position: 1, storyOrder: 1, status: 'draft', revision: 1, primary: false, currentDraftVersionId: null, currentApprovedVersionId: null }],
    sequences: [], scenes: [], beats: [],
  }
  const member = { teamId, memberId: asMemberId(writer), role: 'writer' as const, status: 'active' as const }
  return { hierarchy, member }
}

type Fixture = ReturnType<typeof fixture>

function hostApi(...values: Fixture[]) {
  return new DevHostApi({ hierarchies: values.map(value => value.hierarchy), members: values.map(value => value.member) })
}

const host: HostIdentity = { kind: 'codex', name: 'Codex', hostVersion: '0.150.1', hostInstanceId: 'test', adapterVersion: '0.1.0' }

type CreateSeasonInvocation = Extract<HostInvocation, { operation: 'create-season' }>

function createRequest(value: Fixture): CreateSeasonInvocation {
  return {
    requestId: 'create-season',
    operation: 'create-season',
    actor: value.member,
    payload: {
      projectId: value.hierarchy.project.id,
      seasonId: asSeasonId('season-2'),
      title: '第二季',
      firstEpisodeId: asEpisodeId('episode-2'),
      firstEpisodeTitle: '第一集',
      expectedProjectRevision: 1,
      idempotencyKey: asIdempotencyKey('create:season-2'),
      requestHash: asRequestHash('request-season-2'),
    },
  }
}

function invoke(api: DevHostApi, invocation: HostInvocation) {
  return api.handle({ contractVersion: HOST_CONTRACT_VERSION, host, invocation })
}

function readProject(api: DevHostApi, value: Fixture) {
  return invoke(api, { requestId: 'read', operation: 'get-project-hierarchy', actor: value.member, payload: { projectId: value.hierarchy.project.id } })
}

describe('DevHostApi contract boundary', () => {
  it('fails closed on an unsupported major Host Contract', async () => {
    const value = fixture()
    const api = hostApi(value)
    const response = await api.handle({ contractVersion: '2.0.0', host, invocation: { requestId: 'unsupported-1', operation: 'capabilities' } })
    expect(response).toMatchObject({ ok: false, contractVersion: HOST_CONTRACT_VERSION, error: { code: 'validation', requestId: 'unsupported-1' } })
  })

  it('rejects a host actor whose claimed role does not match Team membership', async () => {
    const value = fixture()
    const api = hostApi(value)
    const response = await api.handle({
      contractVersion: HOST_CONTRACT_VERSION,
      host,
      invocation: {
        requestId: 'role-spoof-1', operation: 'get-project-hierarchy',
        actor: { teamId: value.hierarchy.team.id, memberId: value.member.memberId, role: 'admin' },
        payload: { projectId: value.hierarchy.project.id },
      },
    })
    expect(response).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })

  it.each([
    { title: '另一季' },
    { firstEpisodeTitle: '另一集' },
    { seasonId: asSeasonId('different-season') },
    { firstEpisodeId: asEpisodeId('different-episode') },
    { expectedProjectRevision: 2 },
    { requestHash: asRequestHash('different-request') },
  ] satisfies Partial<CreateSeasonInvocation['payload']>[])('rejects a completed key after changing %o', async change => {
    const value = fixture()
    const api = hostApi(value)
    const invocation = createRequest(value)
    const first = await invoke(api, invocation)
    expect(first).toMatchObject({ ok: true, result: { projectRevision: 2 } })
    const conflict = await invoke(api, { ...invocation, payload: { ...invocation.payload, ...change } })
    expect(conflict).toMatchObject({ ok: false, error: { code: 'revision-conflict' } })
    expect(await invoke(api, invocation)).toEqual(first)
    expect(await readProject(api, value)).toMatchObject({ ok: true, result: { hierarchy: { project: { revision: 2 } } } })
  })

  it('replays the canonical command after checking the caller may still write', async () => {
    const value = fixture()
    const viewer = { ...value.member, memberId: asMemberId('member-viewer'), role: 'viewer' as const }
    const api = new DevHostApi({ hierarchies: [value.hierarchy], members: [value.member, viewer] })
    const invocation = createRequest(value)
    const first = await invoke(api, invocation)
    const retry = { ...invocation, requestId: 'retry', payload: {
      ...invocation.payload, firstEpisodeTitle: ' 第一集 ', title: '\t第二季\n',
    } }
    expect(first).toMatchObject({ ok: true, result: { season: { title: '第二季' }, episode: { title: '第一集' }, projectRevision: 2 } })
    expect(await invoke(api, retry)).toEqual({ ...first, requestId: 'retry' })
    expect(await invoke(api, { ...retry, actor: viewer })).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })

  it('looks up colon-bearing Team and Project IDs as separate components', async () => {
    const first = fixture('team:pilot', 'project')
    const second = fixture('team', 'pilot:project')
    const api = hostApi(first, second)
    for (const value of [first, second]) {
      expect(await readProject(api, value)).toMatchObject({ ok: true, result: { hierarchy: {
        team: { id: value.hierarchy.team.id }, project: { id: value.hierarchy.project.id },
      } } })
    }
    const invocation = createRequest(first)
    expect(await invoke(api, { ...invocation, actor: second.member })).toMatchObject({ ok: false, error: { code: 'not-found' } })
  })

  it('looks up colon-bearing Team and member IDs as separate components', async () => {
    const first = fixture('team:pilot', 'first-project', 'writer')
    const second = fixture('team', 'second-project', 'pilot:writer')
    const api = hostApi(first, second)
    expect(await readProject(api, first)).toMatchObject({ ok: true })
    expect(await readProject(api, second)).toMatchObject({ ok: true })
  })

  it('records independent commands whose Project and key contain separator characters', async () => {
    const first = fixture('team', 'project')
    const second = fixture('team', 'project:create-season:pilot')
    const api = hostApi(first, second)
    const firstCommand = createRequest(first)
    firstCommand.payload.idempotencyKey = asIdempotencyKey('pilot:create-season:create:season-2')
    const commands = [firstCommand, createRequest(second)]
    for (const invocation of commands) {
      const result = await invoke(api, invocation)
      expect(result).toMatchObject({ ok: true, result: { projectRevision: 2, season: { projectId: invocation.payload.projectId } } })
      expect(await invoke(api, invocation)).toEqual(result)
    }
    for (const value of [first, second]) {
      expect(await readProject(api, value)).toMatchObject({ ok: true, result: { hierarchy: { project: { revision: 2 } } } })
    }
  })

  it('keeps both the saved hierarchy and the replay independent of a returned success object', async () => {
    const value = fixture()
    const api = hostApi(value)
    const invocation = createRequest(value)
    const response = await invoke(api, invocation)
    if (!response.ok || response.result.operation !== 'create-season') throw new Error('Expected a Season to be created')
    response.result.season.title = 'local edit'
    expect(await invoke(api, invocation)).toMatchObject({ result: { season: { title: '第二季' } } })
    expect(await readProject(api, value)).toMatchObject({ result: { hierarchy: { seasons: [{}, { title: '第二季' }] } } })
  })

  it('commits only one competing revision and lets the rejected key be retried', async () => {
    const value = fixture()
    const api = hostApi(value)
    const first = createRequest(value)
    const second: CreateSeasonInvocation = { ...first, payload: {
      ...first.payload, seasonId: asSeasonId('season-3'), firstEpisodeId: asEpisodeId('episode-3'),
      idempotencyKey: asIdempotencyKey('create:season-3'),
    } }
    const results = await Promise.all([invoke(api, first), invoke(api, second)])
    expect(results).toMatchObject([{ ok: true, result: { projectRevision: 2 } }, { ok: false, error: { code: 'revision-conflict' } }])
    const retried = await invoke(api, { ...second, payload: { ...second.payload, expectedProjectRevision: 2 } })
    expect(retried).toMatchObject({ ok: true, result: { projectRevision: 3, season: { position: 3 }, episode: { storyOrder: 3 } } })
  })
})
