import { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import { ToolRuntime } from '@deepseek-ai/dsh-tools'
import { HOST_CONTRACT_VERSION, type HostResponseEnvelope } from '@script-studio/contracts/host'
import { DomainError } from '@script-studio/domain'
import { describe, expect, it, vi } from 'vitest'
import { apply, inject, parseHostRequest, type ScriptStudioHostService } from '../src/dsh-adapter/host.js'

const host = { kind: 'dsh' as const, name: 'DeepSeek Harness', hostVersion: '0.1.0-rc.7', hostInstanceId: 'test-host', adapterVersion: '0.1.0' }
const actor = { teamId: 'team-1' as never, memberId: 'member-writer' as never, role: 'writer' as const }

describe('DSH Host Contract request parser', () => {
  it('parses a capabilities request without inventing an actor', () => {
    expect(parseHostRequest({ contractVersion: HOST_CONTRACT_VERSION, host, invocation: { requestId: 'req-1', operation: 'capabilities' } })).toEqual({
      contractVersion: HOST_CONTRACT_VERSION,
      host,
      invocation: { requestId: 'req-1', operation: 'capabilities' },
    })
  })

  it('parses the mutating operation with branded identity fields', () => {
    const request = parseHostRequest({
      contractVersion: HOST_CONTRACT_VERSION,
      host,
      invocation: {
        requestId: 'req-2',
        operation: 'create-season',
        actor,
        payload: {
          projectId: 'project-1', seasonId: 'season-2', title: '第二季', firstEpisodeId: 'episode-2', firstEpisodeTitle: '第一集',
          expectedProjectRevision: 1, idempotencyKey: 'idempotency-2', requestHash: 'hash-2',
        },
      },
    })
    expect(request.invocation.operation).toBe('create-season')
    if (request.invocation.operation === 'create-season') expect(request.invocation.payload.expectedProjectRevision).toBe(1)
  })

  it('rejects a Codex envelope at the DSH boundary', () => {
    expect(() => parseHostRequest({ contractVersion: HOST_CONTRACT_VERSION, host: { ...host, kind: 'codex' }, invocation: { requestId: 'req-3', operation: 'capabilities' } })).toThrow(DomainError)
  })
})

const capabilities = 'script_studio_capabilities'
const read = 'script_studio_get_project_hierarchy'
const create = 'script_studio_create_season'

async function withToolHost(run: (tools: ToolRuntime, service: ScriptStudioHostService) => Promise<void>) {
  const ctx = new Context()
  ctx.provide('systemPrompt', { tools: () => () => {} })
  ctx.provide('webServer', { register: () => () => {} })
  const runtime = ctx.plugin(ToolRuntime)
  const plugin = ctx.plugin({ apply, inject })
  try {
    await runtime.await()
    await plugin.await()
    const tools = ctx.get('tools')
    const service = ctx.get('scriptStudioHost')
    if (!tools || !service) throw new Error('Tool and Script Studio services must be composed')
    await run(tools, service)
  } finally {
    await plugin.dispose()
    await runtime.dispose()
  }
}

function toolCall(tools: ToolRuntime, name: string, callId: string, args: Record<string, unknown> = {}) {
  return tools.execute({ callId: CallId(callId), name, arguments: args, signal: new AbortController().signal })
}

async function invokeTool(...call: Parameters<typeof toolCall>): Promise<HostResponseEnvelope> {
  const response = await toolCall(...call)
  if (response.isError || typeof response.value !== 'string') throw new Error(JSON.stringify(response))
  return JSON.parse(response.value) as HostResponseEnvelope
}

const explicit = {
  projectId: 'project-1', seasonId: 'season-2', title: '第二季', firstEpisodeId: 'episode-2', firstEpisodeTitle: '第一集',
  expectedProjectRevision: 1, idempotencyKey: 'explicit-key', requestHash: 'explicit-hash',
}

describe('DSH registered Script Studio tools', () => {
  it('supports no-argument reads and creates the next season with zero or one title', () => withToolHost(async tools => {
    const schemas = tools.schemas()
    expect(schemas.map(schema => schema.name)).toEqual([capabilities, read, create])
    for (const schema of schemas) expect(schema.parameters.required ?? []).toEqual([])
    expect(await invokeTool(tools, capabilities, 'caps')).toMatchObject({ ok: true, result: { capabilities: {
      hierarchyRead: true, commandCreateSeason: true, authSession: false, eventStream: false,
    } } })
    expect(await invokeTool(tools, read, 'before')).toMatchObject({ ok: true, result: { hierarchy: { project: { id: 'project-1', revision: 1 } } } })
    expect(await invokeTool(tools, create, 'add-default')).toMatchObject({ ok: true, result: {
      season: { title: '第 2 季', position: 2 }, episode: { title: '第一集', position: 1 }, projectRevision: 2,
    } })
    expect(await invokeTool(tools, create, 'add-titled', { firstEpisodeTitle: '归港' })).toMatchObject({ ok: true, result: {
      season: { title: '第 3 季', position: 3 }, episode: { title: '归港', position: 1 }, projectRevision: 3,
    } })
    const hierarchy = await invokeTool(tools, read, 'after')
    expect(hierarchy).toMatchObject({ ok: true, result: { hierarchy: { seasons: [{ position: 1 }, { position: 2 }, { position: 3 }] } } })
    await withToolHost(async separateTools => {
      expect(await invokeTool(separateTools, read, 'separate')).toMatchObject({ ok: true, result: { hierarchy: { project: { revision: 1 } } } })
    })
  }))

  it('replays the same host call after a lost response and treats a new call as a new addition', () => withToolHost(async (tools, service) => {
    const invoke = service.invoke.bind(service)
    let committed: HostResponseEnvelope | undefined
    const transported = vi.spyOn(service, 'invoke').mockImplementation(async invocation => {
      const response = await invoke(invocation)
      if (invocation.operation === 'create-season' && !committed) {
        committed = response
        throw new Error('Response lost after commit')
      }
      return response
    })
    try {
      expect(await toolCall(tools, create, 'lost-response')).toMatchObject({ isError: true })
      expect(committed).toMatchObject({ ok: true, result: { projectRevision: 2 } })
      expect(await invokeTool(tools, create, 'lost-response')).toMatchObject({ ok: true, result: (committed as Extract<HostResponseEnvelope, { ok: true }>).result })
      expect(await invokeTool(tools, create, 'next-command')).toMatchObject({ ok: true, result: { season: { position: 3 }, projectRevision: 3 } })
    } finally {
      transported.mockRestore()
    }
  }))

  it('keeps legacy explicit replay semantics and stable Host errors', () => withToolHost(async tools => {
    const written = await invokeTool(tools, create, 'explicit', explicit)
    expect(written).toMatchObject({ ok: true, result: { season: { id: 'season-2' }, projectRevision: 2 } })
    expect(await invokeTool(tools, create, 'explicit-replay', explicit)).toMatchObject(written.ok ? { ok: true, result: written.result } : written)
    expect(await invokeTool(tools, create, 'changed-hash', { ...explicit, requestHash: 'other-hash' })).toMatchObject({ ok: false, error: { code: 'revision-conflict' } })
    expect(await invokeTool(tools, create, 'stale-revision', { ...explicit, idempotencyKey: 'new-key' })).toMatchObject({ ok: false, error: { code: 'revision-conflict' } })
    expect(await invokeTool(tools, create, 'unknown-project', { projectId: 'missing' })).toMatchObject({ ok: false, error: { code: 'not-found' } })
    expect(await toolCall(tools, create, 'invalid-args', { firstEpisodeTitle: 42 })).toMatchObject({ isError: true, error: { info: { code: 'INVALID_ARGS' } } })
  }))
})
