import { webcrypto } from 'node:crypto'
import { CodexScriptStudioAdapter } from '../src/index.ts'
import { createDevHostTools, createStage2DevHostFixture } from '@script-studio/application'
import { HOST_CONTRACT_VERSION, type HostResponseEnvelope } from '@script-studio/contracts/host'

type JsonRpcId = string | number | null
type JsonRpcRequest = { jsonrpc: '2.0'; id?: JsonRpcId; method: string; params?: Record<string, unknown> }
type JsonRpcResponse = { jsonrpc: '2.0'; id: JsonRpcId; result?: unknown; error?: { code: number; message: string; data?: unknown } }

const fixture = createStage2DevHostFixture()
const adapter = new CodexScriptStudioAdapter(fixture.api, {
  hostVersion: '0.150.1',
  hostInstanceId: 'codex-mcp-stdio',
  adapterVersion: '0.1.0',
})

const invokeTool = createDevHostTools(adapter, fixture, webcrypto)
const TOOLS = [
  {
    name: 'script_studio_capabilities', operation: 'capabilities',
    description: 'Check which Script Studio operations are available in this local example.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
  },
  {
    name: 'script_studio_get_project_hierarchy', operation: 'get-project-hierarchy',
    description: 'Read the current local example project and its seasons and episodes. Call with {}.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { projectId: { type: 'string', minLength: 1 } } },
  },
  {
    name: 'script_studio_create_season', operation: 'create-season',
    description: 'Add the next season and its first episode to this local example. Call with {} or just the titles the author supplied.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', minLength: 1 },
        firstEpisodeTitle: { type: 'string', minLength: 1 },
        projectId: { type: 'string', minLength: 1 },
        seasonId: { type: 'string', minLength: 1 },
        firstEpisodeId: { type: 'string', minLength: 1 },
        expectedProjectRevision: { type: 'integer', minimum: 1 },
        idempotencyKey: { type: 'string', minLength: 1 },
        requestHash: { type: 'string', minLength: 1 },
      },
    },
  },
] as const

function textResult(response: HostResponseEnvelope): { content: [{ type: 'text'; text: string }]; isError?: boolean } {
  return response.ok
    ? { content: [{ type: 'text', text: JSON.stringify(response.result) }] }
    : { content: [{ type: 'text', text: JSON.stringify({ code: response.error.code, message: response.error.message, requestId: response.error.requestId }) }], isError: true }
}

async function handle(request: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  if (request.method.startsWith('notifications/')) return null
  if (request.id === undefined) return null
  try {
    switch (request.method) {
      case 'initialize':
        return { jsonrpc: '2.0', id: request.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'script-studio', version: HOST_CONTRACT_VERSION } } }
      case 'ping':
        return { jsonrpc: '2.0', id: request.id, result: {} }
      case 'tools/list':
        return { jsonrpc: '2.0', id: request.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } }
      case 'tools/call': {
        const params = request.params ?? {}
        const name = typeof params.name === 'string' ? params.name : ''
        const tool = TOOLS.find(candidate => candidate.name === name)
        if (!tool) return { jsonrpc: '2.0', id: request.id, error: { code: -32602, message: `Unknown tool: ${name}` } }
        const args = params.arguments === undefined ? {} : params.arguments
        const response = await invokeTool(tool.operation, args, JSON.stringify(request.id))
        return { jsonrpc: '2.0', id: request.id, result: textResult(response) }
      }
      default:
        return { jsonrpc: '2.0', id: request.id, error: { code: -32601, message: `Method not found: ${request.method}` } }
    }
  } catch (cause) {
    return { jsonrpc: '2.0', id: request.id, error: { code: -32602, message: cause instanceof Error ? cause.message : String(cause) } }
  }
}

function write(response: JsonRpcResponse): void {
  process.stdout.write(`${JSON.stringify(response)}\n`)
}

let buffer = ''
let queue = Promise.resolve()
process.stdin.setEncoding('utf8')
process.stdin.on('data', chunk => {
  buffer += chunk
  const lines = buffer.split('\n')
  buffer = lines.pop() ?? ''
  for (const line of lines) {
    if (!line.trim()) continue
    queue = queue.then(async () => {
      let request: JsonRpcRequest
      try { request = JSON.parse(line) as JsonRpcRequest }
      catch { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return }
      const response = await handle(request)
      if (response) write(response)
    })
  }
})
process.stdin.on('end', () => { void queue })
