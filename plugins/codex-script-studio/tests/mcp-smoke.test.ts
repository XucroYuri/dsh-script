import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')

async function startServer() {
  const entry = process.env.SCRIPT_STUDIO_MCP_TEST_ENTRY ?? resolve(root, 'mcp/server.mjs')
  const child = spawn(process.execPath, [entry, '--stdio'], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] })
  let buffer = ''
  const responses = new Map<string | number, Record<string, unknown>>()
  const waiters = new Map<string | number, (value: Record<string, unknown>) => void>()
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', chunk => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      const response = JSON.parse(line) as { id?: string | number; [key: string]: unknown }
      if (response.id === undefined) continue
      const waiter = waiters.get(response.id)
      if (waiter) { waiters.delete(response.id); waiter(response) }
      else responses.set(response.id, response)
    }
  })
  const request = (id: string, method: string, params?: Record<string, unknown>) => new Promise<Record<string, unknown>>(resolvePromise => {
    const existing = responses.get(id)
    if (existing) { responses.delete(id); resolvePromise(existing); return }
    waiters.set(id, resolvePromise)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) })}\n`)
  })
  return { child, request }
}

async function withServer(run: (request: Awaited<ReturnType<typeof startServer>>['request']) => Promise<void>) {
  const { child, request } = await startServer()
  try {
    await run(request)
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill()
      await exited
    }
  }
}

function toolResult(response: Record<string, unknown>) {
  const result = response.result as { content: [{ type: 'text'; text: string }]; isError?: boolean }
  return { isError: result.isError ?? false, value: JSON.parse(result.content[0].text) }
}

const capabilities = { name: 'script_studio_capabilities' }
const read = { name: 'script_studio_get_project_hierarchy' }
const create = { name: 'script_studio_create_season' }

const explicit = {
  projectId: 'project-1', seasonId: 'season-2', title: '第二季', firstEpisodeId: 'episode-2', firstEpisodeTitle: '第一集',
  expectedProjectRevision: 1, idempotencyKey: 'same-key', requestHash: 'hash-a',
}

describe('Codex MCP stdio server', () => {
  it('lists three tools and reads and writes the current example with optional titles', () => withServer(async request => {
    expect(await request('initialize', 'initialize')).toMatchObject({ result: { capabilities: { tools: { listChanged: false } } } })
    const listed = await request('list', 'tools/list')
    const tools = (listed.result as { tools: Array<{ name: string; inputSchema: { required?: string[] } }> }).tools
    expect(tools.map(tool => tool.name)).toEqual([capabilities.name, read.name, create.name])
    expect(tools.every(tool => (tool.inputSchema.required ?? []).length === 0)).toBe(true)
    expect(toolResult(await request('capabilities', 'tools/call', capabilities))).toMatchObject({
      isError: false, value: { capabilities: { hierarchyRead: true, commandCreateSeason: true, authSession: false, eventStream: false } },
    })
    expect(toolResult(await request('read', 'tools/call', read))).toMatchObject({
      isError: false, value: { hierarchy: { project: { id: 'project-1', revision: 1 } } },
    })
    expect(toolResult(await request('default-create', 'tools/call', { ...create, arguments: {} }))).toMatchObject({
      isError: false, value: { season: { title: '第 2 季', position: 2 }, episode: { title: '第一集', position: 1 }, projectRevision: 2 },
    })
    expect(toolResult(await request('titled-create', 'tools/call', { ...create, arguments: { title: '回潮' } }))).toMatchObject({
      isError: false, value: { season: { title: '回潮', position: 3 }, episode: { title: '第一集', position: 1 }, projectRevision: 3 },
    })
    const { value } = toolResult(await request('read-after', 'tools/call', read))
    expect(value.hierarchy.seasons.map((season: { title: string }) => season.title)).toEqual(['第一季', '第 2 季', '回潮'])
  }))

  it('replays a complete explicit command and preserves explicit revision and idempotency errors', () => withServer(async request => {
    const call = { ...create, arguments: explicit }
    const written = toolResult(await request('write', 'tools/call', call))
    expect(written).toMatchObject({ isError: false, value: { season: { id: 'season-2' }, projectRevision: 2 } })
    expect(toolResult(await request('replay', 'tools/call', call))).toEqual(written)
    for (const [id, changed] of [
      ['changed-hash', { requestHash: 'hash-b' }],
      ['changed-command', { title: '改标题' }],
      ['stale-revision', { idempotencyKey: 'new-key', seasonId: 'season-3', firstEpisodeId: 'episode-3' }],
    ] as const) {
      expect(toolResult(await request(id, 'tools/call', { ...create, arguments: { ...explicit, ...changed } }))).toMatchObject({
        isError: true, value: { code: 'revision-conflict' },
      })
    }
    expect(toolResult(await request('missing-project', 'tools/call', { ...read, arguments: { projectId: 'missing' } }))).toMatchObject({
      isError: true, value: { code: 'not-found' },
    })
  }))

  it('reuses the same prepared values when retrying a partially specified command by key', () => withServer(async request => {
    const call = { ...create, arguments: { firstEpisodeTitle: '归港', idempotencyKey: 'retry-key' } }
    const written = toolResult(await request('write', 'tools/call', call))
    expect(written).toMatchObject({ isError: false, value: { season: { title: '第 2 季' }, episode: { title: '归港' }, projectRevision: 2 } })
    expect(toolResult(await request('retry', 'tools/call', call))).toEqual(written)
    expect(toolResult(await request('different-title', 'tools/call', { ...call, arguments: { ...call.arguments, firstEpisodeTitle: '别离' } }))).toMatchObject({
      isError: true, value: { code: 'revision-conflict' },
    })
    expect(await request('blank-title', 'tools/call', { ...create, arguments: { title: '  ' } })).toMatchObject({ error: { code: -32602 } })
    const { value } = toolResult(await request('read-after', 'tools/call', read))
    expect(value.hierarchy.seasons).toHaveLength(2)
    expect(value.hierarchy.episodes).toHaveLength(2)
  }))
})
