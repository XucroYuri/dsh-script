// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { act, createElement, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import { apply } from '../src/dsh-adapter/client.js'
import { NOVEL_API_ROUTE } from '../src/dsh-adapter/contract.js'
import { ChapterBatchesPanel } from '../src/dsh-adapter/client-batches.js'
import { MemoryBrowserPanel, type NovelClientRequest } from '../src/dsh-adapter/client-memory.js'
import { EntityRelationshipsPanel } from '../src/dsh-adapter/client-relationships.js'
import { ProjectStatisticsPanel } from '../src/dsh-adapter/client-statistics.js'
import { clientMotionStyles } from '../src/dsh-adapter/client-interaction.js'
import type { ChapterDetail, ChapterGenerationBatch, MemoryItem, WorkflowRun } from '../src/domain/model.js'
import type { EntityRelationship, EntityRelationshipEvidence } from '../src/domain/entity-relationships.js'

// Use the renderer already shipped with the Harness primitives. Stub the host controls because
// the primitives' browser entry imports CSS. The five panels and their Slot wiring are real.
const localRequire = createRequire(import.meta.url)
const hostRequire = createRequire(localRequire.resolve('@deepseek-ai/dsh-client-ui-primitives/package.json'))
const { createRoot } = hostRequire('react-dom/client') as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void }
}
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => {
  const icons = [
    'ArchiveOutline20', 'BranchOutline16', 'CheckOutline16', 'ChevronLeftOutline14', 'ChevronRightOutline14', 'CloseOutline16', 'DataOutline16', 'EditOutline16',
    'FolderClose16', 'FolderOpen16', 'FolderOpenOutline16', 'CopyOutline16', 'ListPenOutline16', 'PauseOutline16', 'PlayOutline16', 'PlusOutline16',
    'RefreshOutline16', 'SendOutline14', 'StopFill16', 'ThinkOutline16', 'UserOutline16', 'WarningOutline16',
  ]
  return {
    ...Object.fromEntries(icons.map(name => [`Icon${name}`, () => null])),
    Button: ({ variant: _variant, size: _size, icon, children, ...attrs }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string; icon?: ReactNode }) => createElement('button', { type: 'button', ...attrs }, icon, children),
    StateDot: () => null,
    Tooltip: ({ children }: { children: ReactNode }) => children,
    writeClipboard: async () => true,
  }
})

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let width: number
const date = '2026-09-01T12:00:00Z'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  width = 1440
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: width <= Number(query.match(/\d+/)?.[0]), addEventListener() {}, removeEventListener() {} }))
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => { root.unmount() })
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const match = [...scope.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === label || node.textContent?.trim() === label)
  if (!match) throw new Error(`Missing button: ${label}`)
  return match
}

async function click(label: string, scope?: ParentNode) { await act(async () => { button(label, scope).click() }) }
async function tick(ms: number) { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
async function edit(label: string, value: string) {
  const field = container.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`)!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
function chapter(id: string, revision: number, content: string): ChapterDetail {
  const versionId = `${id}-${revision}`
  return {
    id, projectId: 'p', volumeId: 'v', title: id, chapterNumber: id === 'a' ? 1 : 2, status: 'draft', revision,
    currentDraftVersionId: versionId, currentApprovedVersionId: null,
    versions: [{ id: versionId, chapterId: id, content, contentHash: versionId, origin: 'user', status: 'draft', wordCount: content.length, createdAt: date }],
  } as ChapterDetail
}
function makeRun(status: WorkflowRun['status'], chapterId = 'a'): WorkflowRun {
  return { id: 'run-a', chapterId, projectId: 'p', status, canonCandidates: [], nodes: [], errorJson: null, currentNodeKey: 'generate_draft', definition: { nodes: ['generate_draft'] }, createdAt: date } as unknown as WorkflowRun
}
function deferred<T>() { return Promise.withResolvers<T>() }
function response(value: unknown, status = 200) { return { ok: status < 400, status, json: async () => value } }

async function mountStudio(route?: (path: string, init: RequestInit) => unknown) {
  const project = { id: 'p', title: '示例项目', revision: 1, status: 'active' }
  const chapters = { a: chapter('a', 1, '窗口原稿'), b: chapter('b', 1, '另一章正文') }
  let selected: keyof typeof chapters | null = 'a'
  let runs: WorkflowRun[] = []
  const getWorkspace = () => ({ selectedProjectId: 'p', selectedChapterId: selected, selectedChapter: selected ? chapters[selected] : null, selectedProject: { project, books: [{ id: 'book', volumes: [{ id: 'v', chapters: Object.values(chapters) }] }] } })
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.slice(NOVEL_API_ROUTE.length)
    const custom = route?.(path, init)
    if (custom !== undefined) return await custom
    if (path === '/studio') return response({ projects: [{ project, chapterCount: 2 }], activeRuns: runs.filter(run => run.status === 'running'), waitingApprovalRuns: [], failedRuns: runs.filter(run => run.status === 'failed'), recentRuns: [] })
    if (path === '/workspace') {
      if (init.method === 'POST') selected = (JSON.parse(String(init.body)) as { chapterId: keyof typeof chapters | null }).chapterId
      return response(getWorkspace())
    }
    if (path.endsWith('/foundation')) return response({ readyForChapterGeneration: true, stages: [] })
    if (path.endsWith('/model-runs')) return response([])
    if (path.endsWith('/generation-sources')) return response({ status: 'unavailable' })
    if (path === '/chapters/a') return response(chapters.a)
    throw new Error(`Unexpected read: ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  const slots: Array<{ name: string; inject(): object; View: ComponentType<any> }> = []
  apply({
    effect: (register: () => void) => { register() },
    slots: { register: (slot: { name: string; inject(): object }, View: ComponentType<any>) => { slots.push({ ...slot, View }) } },
    workspaces: {},
  } as unknown as ClientContext)
  const useSessions = (select: (state: { current: string }) => string) => select({ current: 'test-session' })
  await act(async () => {
    root.render(slots.map(slot => createElement(slot.View, { ...slot.inject(), key: slot.name, wide: true, useSessions })))
  })
  return { chapters, setRuns: (next: WorkflowRun[]) => { runs = next } }
}

describe('legacy client feedback at live entry points', () => {
  it('keeps a divergent draft frozen until an explicit comparison save, including leave and a second conflict', async () => {
    const writes: Array<{ baseRevision: number; origin: string; content: string }> = []
    const studio = await mountStudio((path, init) => {
      if (path !== '/chapters/a/drafts') return undefined
      const body = JSON.parse(String(init.body)) as typeof writes[number]
      writes.push(body)
      if (body.baseRevision !== studio.chapters.a.revision) return response({ error: { code: 'revision-conflict' } }, 409)
      studio.chapters.a = chapter('a', body.baseRevision + 1, body.content)
      return response(studio.chapters.a)
    })
    await click('打开小说工作室')
    studio.chapters.a = chapter('a', 2, '他窗正文二')
    await edit('章节正文', '本地稿')
    await tick(1200)
    expect(container.textContent).toContain('自动保存已暂停')
    expect(container.querySelector('.novel-save-conflict pre')?.textContent).toBe('他窗正文二')
    await edit('章节正文', '保留本地的新修改')
    await tick(4800)
    await click('返回 DeepSeek Harness')
    expect(container.textContent).toContain('正文保存失败，已留在当前页面')
    expect(writes).toEqual([{ baseRevision: 1, origin: 'autosave', content: '本地稿' }])
    expect(JSON.parse(window.localStorage.getItem('novel-studio:chapter-recovery:v1:a')!).baseRevision).toBe(1)
    studio.chapters.a = chapter('a', 3, '他窗正文三')
    await act(async () => { container.querySelector<HTMLDetailsElement>('.novel-save-conflict details')!.open = true })
    await click('确认以本地稿保存新版本')
    expect(writes.map(write => write.baseRevision)).toEqual([1, 2])
    expect(container.querySelector('.novel-save-conflict pre')?.textContent).toBe('他窗正文三')
    expect(container.querySelector<HTMLDetailsElement>('.novel-save-conflict details')!.open).toBe(false)
    await act(async () => { container.querySelector<HTMLDetailsElement>('.novel-save-conflict details')!.open = true })
    await click('确认以本地稿保存新版本')
    expect(writes.at(-1)).toEqual({ baseRevision: 3, origin: 'user', content: '保留本地的新修改' })
    expect(window.localStorage.getItem('novel-studio:chapter-recovery:v1:a')).toBeNull()
  })

  it.each(['too long', 'storage blocked'])('reports recovery failure when the draft is %s', async condition => {
    await mountStudio()
    await click('打开小说工作室')
    if (condition === 'storage blocked') vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    await edit('章节正文', condition === 'too long' ? '字'.repeat(256_001) : '本地内容')
    expect(container.textContent).toContain('此次修改未写入浏览器恢复草稿')
    expect(window.localStorage.getItem('novel-studio:chapter-recovery:v1:a')).toBeNull()
  })

  it('preserves the mobile project tree across rapid reversal and restores its trigger', async () => {
    width = 390
    await mountStudio()
    await click('打开小说工作室')
    await click('打开项目结构')
    const tree = container.querySelector<HTMLElement>('#novel-project-tree')!
    expect(document.activeElement).toBe(tree)
    expect(tree.textContent).not.toContain('项目设置')
    const scroll = tree.querySelector<HTMLButtonElement>('button[aria-label="新建章节"]')!.parentElement!.nextElementSibling!
    scroll.scrollTop = 200
    await act(async () => { tree.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(tree.hasAttribute('inert')).toBe(true)
    expect(tree.getAttribute('aria-hidden')).toBe('true')
    expect(document.activeElement).toBe(button('打开项目结构'))
    await click('打开项目结构')
    expect(container.querySelector('#novel-project-tree')).toBe(tree)
    expect(tree.hasAttribute('inert')).toBe(false)
    expect(scroll.scrollTop).toBe(200)
    expect(document.activeElement).toBe(tree)
  })

  it('discards chapter reads that settle after a chapter switch and deduplicates slow polls', async () => {
    const late = deferred<ReturnType<typeof response>>()
    const sourceSignals: AbortSignal[] = []
    let oldModelReads = 0
    const studio = await mountStudio((path, init) => {
      if (path === '/chapters/a/model-runs') { oldModelReads += 1; return late.promise }
      if (path === '/chapters/a/generation-sources') { sourceSignals.push(init.signal!); return late.promise }
      if (path === '/chapters/b/generation-sources') return response(sourceResult('乙章实际来源'))
    })
    studio.setRuns([makeRun('running')])
    await click('打开小说工作室')
    await tick(2000)
    expect(oldModelReads).toBe(1)
    expect(sourceSignals).toHaveLength(1)
    await click('02b')
    await click('打开本章资料')
    expect(sourceSignals[0]?.aborted).toBe(true)
    expect(container.textContent).toContain('乙章实际来源')
    await act(async () => { late.resolve(response(sourceResult('甲章迟到来源'))) })
    expect(container.textContent).toContain('乙章实际来源')
    expect(container.textContent).not.toContain('甲章迟到来源')
  })

  it('keeps the model preview polling when the independent source read is slow', async () => {
    const source = deferred<ReturnType<typeof response>>()
    let modelReads = 0
    const studio = await mountStudio(path => {
      if (path === '/chapters/a/generation-sources') return source.promise
      if (path === '/chapters/a/model-runs') { modelReads += 1; return response([]) }
    })
    studio.setRuns([makeRun('running')])
    await click('打开小说工作室')
    await tick(1300)
    expect(modelReads).toBe(3)
  })

  it.each(['failed', 'succeeded'] as const)('takes a final generation read when %s and stops polling', async status => {
    let modelReads = 0
    const studio = await mountStudio(path => {
      if (path === '/chapters/a/model-runs') { modelReads += 1; return response([]) }
    })
    studio.setRuns([makeRun('running')])
    await click('打开小说工作室')
    await tick(650)
    expect(modelReads).toBe(2)
    studio.setRuns([makeRun(status)])
    await tick(250)
    expect(modelReads).toBe(3)
    await tick(3000)
    expect(modelReads).toBe(3)
  })

  it.each([2, 6])('sends a confirmed batch once across %i rapid activation events', async attempts => {
    const pending = deferred<ChapterGenerationBatch>()
    const writes: unknown[] = []
    const request = (async (path: string, init?: RequestInit) => {
      if (path.endsWith('/foundation')) return { readyForChapterGeneration: true, stages: [] }
      if (path.endsWith('/relationships/mode')) return { mode: 'off' }
      if (init?.method === 'POST') { writes.push(JSON.parse(String(init.body))); return pending.promise }
      return []
    }) as NovelClientRequest
    const render = async (projectRevision: number) => {
      await act(async () => { root.render(createElement(ChapterBatchesPanel, { projectId: 'p', projectRevision, chapters: [chapter('a', 1, '起点')], request })) })
    }
    await render(1)
    await click('新建批次')
    await act(async () => { container.querySelectorAll<HTMLInputElement>('input[name="automation-mode"]')[1]!.click() })
    await click('生成批次计划')
    await render(2)
    await act(async () => { const confirm = button('我已理解，继续'); for (let index = 0; index < attempts; index += 1) confirm.click() })
    expect(writes).toEqual([{ mode: 'continuous', automationMode: 'yolo', startChapterId: 'a', count: 5, projectRevision: 1, confirmed: true }])
    expect(button('正在建立…', container.querySelector('[role="alertdialog"]')!).disabled).toBe(true)
    await act(async () => { pending.reject(new Error('批次未建立')) })
    expect(container.textContent).toContain('批次未建立')
    expect(button('生成批次计划').disabled).toBe(false)
  })

  it('keeps new memory targeted at creation while the initial selection settles', async () => {
    const reading = deferred<MemoryItem>()
    const writes: string[] = []
    const request = (async (path: string, init?: RequestInit) => {
      if (init?.method === 'POST') { writes.push(path); return memory('new') }
      if (path.startsWith('/projects/p/memory?')) return { items: [memory('a')], total: 1, nextCursor: null, facets: {} }
      if (path.endsWith('/revisions') || path.endsWith('/conflicts')) return []
      return reading.promise
    }) as NovelClientRequest
    await act(async () => { root.render(createElement(MemoryBrowserPanel, { projectId: 'p', projectRevision: 1, request })) })
    await tick(0)
    await click('新建作者记忆')
    await act(async () => { reading.resolve(memory('a')) })
    await edit('记忆内容', '一条明确的约束')
    await click('创建记忆')
    expect(writes).toEqual(['/projects/p/memory'])
  })

  it('removes prior memory actions as soon as a new item is requested and retries its own failure', async () => {
    const second = deferred<MemoryItem>()
    let secondReads = 0
    const request = (async (path: string) => {
      if (path.startsWith('/projects/p/memory?')) return { items: [memory('a'), memory('b')], total: 2, nextCursor: null, facets: {} }
      if (path.endsWith('/revisions') || path.endsWith('/conflicts')) return []
      if (path === '/memory/a') return memory('a')
      return ++secondReads === 1 ? second.promise : memory('b')
    }) as NovelClientRequest
    await act(async () => { root.render(createElement(MemoryBrowserPanel, { projectId: 'p', projectRevision: 1, request })) })
    await tick(0)
    expect(button('修订')).toBeTruthy()
    await act(async () => { container.querySelectorAll<HTMLButtonElement>('.ns-memory__item')[1]!.click() })
    expect(container.querySelector('.ns-memory__detail-actions')).toBeNull()
    await act(async () => { second.reject(new Error('乙条目读取失败')) })
    expect(container.textContent).toContain('乙条目读取失败')
    await click('重试')
    expect(container.querySelector('.ns-memory__content pre')?.textContent).toBe('记忆 b')
  })

  it('keeps an evidence dialog tied to the opened edge and restores focus if that row disappears', async () => {
    const evidence = deferred<readonly EntityRelationshipEvidence[]>()
    const edge = { id: 'edge', projectId: 'p', sourceEntityId: 'a', targetEntityId: 'b', predicateKey: 'knows', label: '认识', category: 'other', directionality: 'directed', factLayer: 'canon', status: 'active', validFromStoryOrder: null, validToStoryOrder: null } as EntityRelationship
    const loadEvidence = vi.fn(() => evidence.promise)
    const render = (includeEdge: boolean) => act(async () => {
      const edges = includeEdge ? [edge] : []
      root.render(createElement(EntityRelationshipsPanel, { nodes: [], relationships: [], listRelationships: edges, initialMode: 'list', narrow: true, refreshing: !includeEdge, onRequestEvidence: loadEvidence }))
    })
    await render(true)
    await click('查看证据')
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!
    expect(document.activeElement).toBe(button('关闭', dialog))
    await render(false)
    expect(container.querySelector('[role="dialog"]')).toBe(dialog)
    await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(container.querySelector('[aria-label="关系查看方式"]'))
    await act(async () => { evidence.resolve([]) })
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(loadEvidence).toHaveBeenCalledOnce()
  })

  it('preserves a long statistics table through slow refresh and failure', async () => {
    const pending = deferred<unknown>()
    const totals = { runs: 1, succeededRuns: 1, failedRuns: 0, runningRuns: 0, usageReportedRuns: 1, inputTokens: 1200, outputTokens: 250, cacheReadTokens: 0, cacheWriteTokens: 0, generatedDrafts: 1, generatedWords: 450 }
    const request = vi.fn().mockResolvedValueOnce({ project: { id: 'p', title: '示例项目' }, totals, purposes: [], chapters: Array.from({ length: 320 }, (_, i) => ({ ...totals, chapterId: `chapter-${i}`, chapterNumber: i + 1, chapterTitle: `章节 ${i + 1}`, volumeTitle: '测试卷', status: 'approved', lastRunAt: date })) }).mockReturnValueOnce(pending.promise)
    await act(async () => { root.render(createElement(ProjectStatisticsPanel, { projectId: 'p', projectTitle: '示例项目', request: request as NovelClientRequest, narrow: true })) })
    const rows = container.querySelectorAll('.ns-statistics__chapter-row')
    expect(rows).toHaveLength(320)
    expect(rows[319]?.textContent).toContain('章节 320')
    expect(rows[319]?.textContent).toContain('1,450')
    await act(async () => { const refresh = button('刷新'); refresh.click(); refresh.click() })
    expect(request).toHaveBeenCalledTimes(2)
    expect(container.querySelector('.ns-statistics__chapter-row')).toBe(rows[0])
    await act(async () => { pending.reject(new Error('统计暂时不可用')) })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('统计暂时不可用')
    expect(container.querySelector('.ns-statistics__chapter-row')).toBe(rows[0])
  })

  it('declares status-independent visual timing and a reduced-motion override', () => {
    expect(clientMotionStyles).toMatch(/--novel-motion-feedback: (?:9\d|1[01]\d|120)ms/)
    expect(clientMotionStyles).toContain('--novel-motion-enter: 220ms')
    expect(clientMotionStyles).toContain('--novel-motion-exit: 160ms')
    expect(clientMotionStyles).toContain('cubic-bezier(.22,.8,.25,1)')
    for (const transition of clientMotionStyles.matchAll(/transition: ([^;]+);/g)) {
      expect(transition[1]).not.toMatch(/\b(width|height|all|color)\b/)
    }
    expect(clientMotionStyles).toMatch(/prefers-reduced-motion: reduce[\s\S]+transition: none[\s\S]+animation: none/)
  })
})

function memory(id: string): MemoryItem {
  return {
    id, projectId: 'p', sourceKey: `user:${id}`, origin: 'user', revision: 1, category: 'continuity', scope: 'project', storage: 'database', promptPolicy: 'auto', state: 'active', sources: [], recentUsages: [], createdAt: date, updatedAt: date,
    currentRevision: { id: `v-${id}`, itemId: id, content: `记忆 ${id}`, revision: 1, structuredJson: '{}', contentHash: `hash-${id}`, actor: 'user', parentRevisionId: null, provider: null, model: null, promptHash: null, createdAt: date },
  }
}

function sourceResult(label: string) {
  return { status: 'succeeded', items: [{ id: 'source', used: true, label }], truncated: false }
}
