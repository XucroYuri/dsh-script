// @vitest-environment jsdom
import { act, createElement, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import { createStage2DevHostFixture } from '@script-studio/application'
import type { HostRequestEnvelope, HostResponseEnvelope } from '@script-studio/contracts/host'
import { apply } from '../src/client.js'
import { zhCN as t } from '../src/dsh-adapter/locale.js'

interface Slot { name: string; inject: () => object; component: ComponentType<{ wide: boolean }> }
let root: Root
let container: HTMLDivElement
let fixture: ReturnType<typeof createStage2DevHostFixture>
let slots: Slot[]
let disposers: (() => void)[]
let calls: HostRequestEnvelope[]
let reply: (request: HostRequestEnvelope) => Promise<HostResponseEnvelope>

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  fixture = createStage2DevHostFixture()
  calls = []
  reply = request => fixture.api.handle(request)
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body)) as HostRequestEnvelope
    calls.push(request)
    const body = await reply(request)
    return { ok: body.ok, json: async () => body }
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  slots = []
  disposers = []
  apply({
    effect: (register: () => () => void) => { disposers.push(register()) },
    slots: { register: (definition: Omit<Slot, 'component'>, component: Slot['component']) => {
      const slot = { ...definition, component }
      slots.push(slot)
      return () => { slots.splice(slots.indexOf(slot), 1) }
    } },
  } as unknown as ClientContext)
  await act(async () => root.render(<><button>宿主输入</button>{slots.map(slot => createElement(slot.component, { ...slot.inject(), wide: true, key: slot.name }))}</>))
})
afterEach(async () => {
  await act(async () => root.unmount())
  for (const dispose of disposers) dispose()
  container.remove()
  vi.unstubAllGlobals()
})

function button(label: string) {
  const result = [...container.querySelectorAll('button')].find(node => node.textContent === label || node.getAttribute('aria-label') === label)
  if (!result) throw new Error(`Missing button ${label}`)
  return result
}
async function click(label: string) { await act(async () => button(label).click()) }
const dialog = () => container.querySelector<HTMLElement>('[role="dialog"]')!
const form = () => dialog().querySelector('form')
const field = (name: string) => form()!.elements.namedItem(name) as HTMLInputElement
async function enterTitle(value: string) {
  const input = field('seasonTitle')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const submit = () => form()!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done }); return { resolve, promise } }
const writes = () => calls.flatMap(request => request.invocation.operation === 'create-season' ? [request.invocation.payload] : [])

// Deterministic command sequences cover more interleavings than one fixed click path.
function openSequences() {
  return Array.from({ length: 16 }, (_, seed) => Array.from({ length: 4 }, (_, bit) => (seed >> bit) & 1))
}

describe('DSH local example drawer', () => {
  it('loads on first use, grants keyboard access and scopes Escape to the drawer', async () => {
    expect(slots.map(slot => slot.name)).toEqual(['sidebar.footer.action', 'shell.overlay'])
    expect(calls).toHaveLength(0)
    await click(t.entry)
    expect(document.getElementById(dialog().getAttribute('aria-labelledby')!)?.textContent).toBe(t.entry)
    expect(document.getElementById(dialog().getAttribute('aria-describedby')!)?.textContent).toBe(t.description)
    expect(dialog().hasAttribute('aria-modal')).toBe(false)
    expect(document.activeElement).toBe(button(t.close))
    for (const [target, composing] of [[button('宿主输入'), false], [button(t.close), true]] as const) {
      target.focus()
      const escape = new KeyboardEvent('keydown', { key: 'Escape', isComposing: composing, bubbles: true, cancelable: true })
      await act(async () => { target.dispatchEvent(escape) })
      expect(escape.defaultPrevented).toBe(false)
      expect(dialog().dataset.open).toBe('true')
      expect(document.activeElement).toBe(target)
    }
    await act(async () => { button(t.close).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(dialog().hasAttribute('inert')).toBe(true)
    expect(document.activeElement).toBe(button(t.entry))
  })

  it.each(openSequences().map(sequence => [sequence.join(''), sequence] as const))('keeps input, focus, and expanded semantics through sequence %s', async (_label, sequence) => {
    await click(t.entry)
    await enterTitle('潮起')
    let open = true
    for (const action of sequence) {
      if (action || !open) await click(t.entry)
      else await click(t.close)
      open = !open
      expect(button(t.entry).getAttribute('aria-expanded')).toBe(String(open))
      expect(dialog().hasAttribute('inert')).toBe(!open)
      expect(field('seasonTitle').value).toBe('潮起')
    }
    expect(writes()).toHaveLength(0)
  })

  it('retains reading context while busy and uses only the acknowledged write response', async () => {
    const waiting = deferred()
    reply = async request => { if (request.invocation.operation === 'create-season') await waiting.promise; return fixture.api.handle(request) }
    await click(t.entry)
    await act(async () => { for (let i = 0; i < 10; i++) submit() })
    expect(writes()).toHaveLength(1)
    expect(form()?.getAttribute('aria-busy')).toBe('true')
    expect(dialog().textContent).toContain('潮汐尽头')
    await click(t.close)
    await click(t.entry)
    await act(async () => { waiting.resolve(); await waiting.promise })
    expect(calls.map(call => call.invocation.operation)).toEqual(['capabilities', 'get-project-hierarchy', 'create-season'])
    expect(dialog().textContent).toContain(t.added(t.season(2)))
    expect(button(t.add(3))).toBeTruthy()
  })

  it.each(['雪', '夜班列车', 'A & B'])('freezes intent across a lost acknowledgement and reopen for %s', async title => {
    await click(t.entry)
    await enterTitle(title)
    let lose = true
    reply = async request => {
      const response = await fixture.api.handle(request)
      if (lose && request.invocation.operation === 'create-season') { lose = false; throw new Error('connection reset') }
      return response
    }
    await click(t.add(2))
    expect(dialog().textContent).toContain(t.addUnconfirmed)
    if (title === 'A & B') {
      await click(t.entry)
      await click(t.entry)
      expect(writes()).toHaveLength(1)
    } else {
      await click(t.retryAdd)
      expect(writes()).toHaveLength(2)
      expect(writes()[0]).toEqual(writes()[1])
    }
    expect(dialog().querySelectorAll('.script-studio__list > li')).toHaveLength(2)
    expect(dialog().textContent).toContain(t.added(title))
  })

  it.each(['甲', '另一份稿子'])('preserves %s for explicit confirmation after a revision conflict', async title => {
    await click(t.entry)
    await enterTitle(title)
    reply = async request => {
      if (request.invocation.operation === 'create-season' && writes().length === 1) {
        const { payload } = request.invocation
        await fixture.api.handle({ ...request, invocation: { ...request.invocation, payload: {
          ...payload, seasonId: 'season-other' as typeof payload.seasonId, firstEpisodeId: 'episode-other' as typeof payload.firstEpisodeId,
          idempotencyKey: 'other' as typeof payload.idempotencyKey, title: '他窗新季',
        } } })
      }
      return fixture.api.handle(request)
    }
    await click(t.add(2))
    expect(dialog().textContent).toContain(t.addConflict)
    expect(field('seasonTitle').value).toBe(title)
    expect(writes()).toHaveLength(1)
    await click(t.add(3))
    expect(writes()[0]?.idempotencyKey).not.toBe(writes()[1]?.idempotencyKey)
    expect(dialog().textContent).toContain(t.added(title))
  })

  it.each([['read', false, false], ['write', true, false], ['film', true, true], ['archived', true, true]] as const)('hides impossible actions for %s', async (variant, read, write) => {
    reply = async request => {
      const body = await fixture.api.handle(request)
      if (!body.ok) return body
      if (body.result.operation === 'capabilities') return { ...body, result: { ...body.result, capabilities: { ...body.result.capabilities, hierarchyRead: read, commandCreateSeason: write } } }
      if (body.result.operation === 'get-project-hierarchy') {
        if (variant === 'film') body.result.hierarchy.project.medium = 'feature-film'
        if (variant === 'archived') body.result.hierarchy.ip.status = 'archived'
      }
      return body
    }
    await click(t.entry)
    expect(calls).toHaveLength(read ? 2 : 1)
    expect(form()).toBeNull()
  })

  it.each(['网络中断', '回执缺失'])('keeps an uncertain action stable when a deferred read was scheduled (%s)', async failure => {
    vi.useFakeTimers()
    try {
      await click(t.entry)
      await click(t.close)
      await click(t.entry)
      reply = async request => {
        const result = await fixture.api.handle(request)
        if (request.invocation.operation === 'create-season') throw new Error(failure)
        return result
      }
      await click(t.add(2))
      await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
      expect(writes()).toHaveLength(1)
      expect(button(t.retryAdd)).toBeTruthy()
      expect(calls.filter(request => request.invocation.operation === 'get-project-hierarchy')).toHaveLength(1)
    } finally { vi.useRealTimers() }
  })

  it.each(['forbidden', 'not-found'] as const)('removes old content when a reopened read returns %s', async code => {
    vi.useFakeTimers()
    try {
      await click(t.entry)
      await enterTitle('下次继续')
      await click(t.close)
      reply = async request => ({ contractVersion: '1.0.0', requestId: request.invocation.requestId, ok: false, error: { code, message: 'detail', requestId: request.invocation.requestId } })
      await click(t.entry)
      await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
      expect(form()).toBeNull()
      expect(dialog().textContent).not.toContain('潮汐尽头')
      reply = request => fixture.api.handle(request)
      await click(t.retry)
      expect(field('seasonTitle').value).toBe('下次继续')
    } finally { vi.useRealTimers() }
  })

  it('shows an actionable error and retries a failed read without exposing internals', async () => {
    reply = async () => { throw new Error('private server detail') }
    await click(t.entry)
    expect(dialog().textContent).toContain(t.readError)
    expect(dialog().textContent).not.toContain('private server detail')
    reply = request => fixture.api.handle(request)
    await click(t.retry)
    expect(form()).not.toBeNull()
  })

  it.each(['2.0.0', '3.1.4', ''])('stops writing when a create response carries contract %s', async version => {
    await click(t.entry)
    await enterTitle('待核对的季')
    reply = async request => ({ ...await fixture.api.handle(request), contractVersion: version as '1.0.0' })
    const origin = version === '' ? button('宿主输入') : button(t.add(2))
    origin.focus()
    await click(t.add(2))
    expect(document.activeElement).toBe(version === '' ? origin : button(t.retry))
    expect(dialog().textContent).toContain(t.versionError)
    expect(form()).toBeNull()
    expect(dialog().textContent).not.toContain(t.retryAdd)
    await click(t.retry)
    expect(writes()).toHaveLength(1)
    reply = request => fixture.api.handle(request)
    await click(t.retry)
    expect(field('seasonTitle').value).toBe('待核对的季')
    expect(button(t.add(3))).toBeTruthy()
    expect(writes()).toHaveLength(1)
  })

  it('ignores a mismatched major and unregisters both slots', async () => {
    reply = async request => ({ ...await fixture.api.handle(request), contractVersion: '2.0.0' as '1.0.0' })
    await click(t.entry)
    expect(dialog().textContent).toContain(t.versionError)
    expect(calls).toHaveLength(1)
    for (const dispose of disposers.splice(0)) dispose()
    expect(slots).toEqual([])
  })
})
