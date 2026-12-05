import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import axe from 'axe-core'
import { chromium, firefox, webkit } from 'playwright'
import { withInstalledStudio } from '../scripts/studio-harness.mjs'

const hostRoute = '**/api/script-studio/v1/host'
const entryName = '剧本工作室'
const closeName = '关闭剧本工作室'
const screenshotDir = process.env.SCRIPT_STUDIO_SCREENSHOTS
const engines = { chromium, firefox, webkit }
const engineName = process.env.SCRIPT_STUDIO_BROWSER ?? 'chromium'
const engine = engines[engineName]
assert(engine, `Unknown browser ${engineName}`)

const entry = page => page.getByRole('button', { name: entryName, exact: true })
const drawer = page => page.getByRole('dialog', { name: entryName, exact: true })
const close = page => drawer(page).getByRole('button', { name: closeName })
const action = page => drawer(page).getByRole('button', { name: /^添加第 \d+ 季$/ })
const checkVisible = locator => locator.waitFor({ state: 'visible' })
const requestOperation = route => route.request().postDataJSON().invocation.operation

async function visit(page, url) {
  // A fresh rc.7 browser profile gets the host's developer notice and optional provider setup.
  const intro = page.getByRole('dialog', { name: '内测声明' })
  const setup = page.getByRole('dialog', { name: '添加一个 API Key 开始使用' })
  await page.addLocatorHandler(intro, () => intro.getByRole('button', { name: '继续' }).click())
  await page.addLocatorHandler(setup, () => setup.getByRole('button', { name: '稍后配置' }).click())
  await page.goto(url)
  await page.locator('.script-studio__drawer').waitFor({ state: 'attached' })
}

async function open(page) {
  const sidebar = page.getByRole('button', { name: /open sidebar|show sidebar|打开侧(?:边)?栏|展开侧(?:边)?栏/i }).first()
  if (!await entry(page).isVisible()) await sidebar.click({ timeout: 5000 })
  await entry(page).click()
  await checkVisible(drawer(page))
  await checkVisible(drawer(page).getByRole('heading', { name: '潮汐尽头' }))
}

async function recordLayout(page, options) {
  const metrics = await drawer(page).evaluate(dialog => {
    const rect = dialog.getBoundingClientRect()
    const close = dialog.querySelector('.script-studio__close').getBoundingClientRect()
    const surface = dialog.querySelector('.script-studio__body')
    const outside = document.elementFromPoint(1, 1)
    const parent = dialog.parentElement
    return {
      bounds: { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom },
      viewport: [window.innerWidth, window.innerHeight],
      noDocumentOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      noDrawerOverflow: surface.scrollWidth <= surface.clientWidth + 1,
      closeTarget: [close.width, close.height],
      noOutsideInterception: !!outside && !parent.contains(outside) && getComputedStyle(parent).pointerEvents === 'none',
      background: getComputedStyle(dialog).backgroundColor,
      transition: getComputedStyle(dialog).transitionDuration,
      transform: getComputedStyle(dialog).transform,
    }
  })
  assert(metrics.noDocumentOverflow && metrics.noDrawerOverflow, JSON.stringify(metrics))
  assert(metrics.closeTarget.every(value => value >= 44), JSON.stringify(metrics))
  assert(metrics.noOutsideInterception, JSON.stringify(metrics))
  assert(metrics.bounds.x >= -1 && metrics.bounds.right <= metrics.viewport[0] + 1, JSON.stringify(metrics))
  assert(metrics.bounds.y >= -1 && metrics.bounds.bottom <= metrics.viewport[1] + 1, JSON.stringify(metrics))
  if (options.reducedMotion === 'reduce') {
    assert(metrics.transition.split(',').every(duration => parseFloat(duration) === 0))
    assert.equal(metrics.transform, 'none')
  }
  const channels = metrics.background.match(/[\d.]+/g)?.slice(0, 3).map(Number)
  const luma = channels?.reduce((sum, value) => sum + value, 0) / 3
  assert(options.colorScheme === 'dark' ? luma < 128 : luma >= 128, `Unexpected theme ${metrics.background}`)
  return metrics
}

async function audit(page, name) {
  await page.evaluate(axe.source)
  const violations = await page.evaluate(async () => (await window.axe.run('.script-studio__drawer', {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(issue => ({ id: issue.id, targets: issue.nodes.map(node => node.target) })))
  assert.deepEqual(violations, [], `${name} accessibility violations`)
}

async function exercise(page) {
  const panel = drawer(page)
  const summary = panel.getByText('自定义标题', { exact: true })
  const title = panel.getByRole('textbox', { name: '季名称' })
  await summary.click()
  await title.fill('海岸来信')
  await title.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  if (await entry(page).isVisible()) assert(await entry(page).evaluate(button => button === document.activeElement))
  await open(page)
  await checkVisible(title)
  assert.equal(await title.inputValue(), '海岸来信')
  await page.waitForFunction(() => document.querySelector('.script-studio__primary')?.getAttribute('aria-disabled') === 'false')

  let loseAcknowledgement = true
  const writes = []
  const interception = async route => {
    if (requestOperation(route) !== 'create-season') return route.continue()
    writes.push(route.request().postDataJSON().invocation.payload)
    if (!loseAcknowledgement) return route.continue()
    loseAcknowledgement = false
    const confirmed = await route.fetch()
    assert(confirmed.ok())
    await route.abort('connectionreset')
  }
  await page.route(hostRoute, interception)
  try {
    await action(page).click()
    await checkVisible(panel.getByText('还未确认添加结果。重试会继续同一次操作。'))
    await panel.getByRole('button', { name: '重试添加' }).click()
    await checkVisible(panel.getByText('已添加“海岸来信”及第一集。'))
    assert.equal(await panel.getByText(/第 2 季.*海岸来信/).count(), 1)
    assert.deepEqual(writes, [writes[0], writes[0]])
  } finally {
    await page.unroute(hostRoute, interception)
  }
}

function withLongStructure(result) {
  const { project, seasons, episodes } = result.hierarchy
  const seasonCount = 180
  const episodeCount = 30
  result.hierarchy.seasons = Array.from({ length: seasonCount }, (_, index) => ({
    ...seasons[0], id: `season-bench-${index + 1}`, title: `${'长篇剧集 '.repeat(8)}${index + 1}`, position: index + 1,
  }))
  result.hierarchy.episodes = result.hierarchy.seasons.flatMap(season => Array.from({ length: episodeCount }, (_, index) => ({
    ...episodes[0], id: `${season.id}-episode-${index + 1}`, title: `分集 ${index + 1}`, seasonId: season.id, projectId: project.id,
    position: index + 1, storyOrder: (season.position - 1) * episodeCount + index + 1,
  })))
}

async function measure(page) {
  let hierarchyReady = 0
  await page.route(hostRoute, async route => {
    if (requestOperation(route) !== 'get-project-hierarchy') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    withLongStructure(body.result)
    hierarchyReady++
    await route.fulfill({ response, json: body })
  })
  await open(page)
  await checkVisible(drawer(page).getByRole('button', { name: '查看更早的季' }))
  await drawer(page).getByRole('button', { name: '显示更多分集' }).first().click()
  assert.equal(await drawer(page).locator('.script-studio__episodes').first().locator('li').count(), 30)
  await drawer(page).getByRole('button', { name: '查看更早的季' }).click()
  assert.equal(await drawer(page).locator('.script-studio__list > li').count(), 48)

  const report = await page.evaluate(async () => {
    const layer = document.querySelector('.script-studio__layer')
    const panel = layer.querySelector('section[role="dialog"]')
    const scroller = panel.querySelector('.script-studio__body')
    const toggle = document.querySelector('.script-studio__entry')
    const frame = () => new Promise(done => requestAnimationFrame(done))
    const frames = []
    const idle = []
    const longTasks = []
    const observer = PerformanceObserver.supportedEntryTypes.includes('longtask')
      ? new PerformanceObserver(list => longTasks.push(...list.getEntries().map(entry => entry.duration))) : null
    observer?.observe({ type: 'longtask' })
    let previous = await frame()
    for (let i = 0; i < 24; i++) {
      const now = await frame()
      idle.push(now - previous)
      previous = now
    }
    for (let i = 0; i < 96; i++) {
      if ([1, 6, 19, 24, 39, 44, 59, 64].includes(i)) toggle.click()
      scroller.scrollTop += 26
      const now = await frame()
      frames.push(now - previous)
      previous = now
    }
    observer?.disconnect()
    const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
    const idleMedian = percentile(idle, .5)
    return {
      samples: frames.length,
      idleMedianMs: idleMedian,
      p50Ms: percentile(frames, .5),
      p95Ms: percentile(frames, .95),
      maxMs: Math.max(...frames),
      missedVsync: frames.filter(time => time > 1.5 * idleMedian).length,
      longTasksMs: observer ? longTasks : null,
      finalOpen: panel.dataset.open === 'true' && !panel.inert,
    }
  })
  assert(report.finalOpen, JSON.stringify(report))
  assert(hierarchyReady > 0)
  assert(report.p95Ms < 50 && report.missedVsync <= report.samples / 3, `Long list frame budget exceeded: ${JSON.stringify(report)}`)
  return report
}

await withInstalledStudio(async ({ url }) => {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true })
  const browser = await engine.launch({ executablePath: process.env.SCRIPT_STUDIO_BROWSER_EXECUTABLE || undefined })
  const results = []
  const scenarios = [
    { name: 'wide-light', viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'no-preference' },
    { name: 'narrow-dark', viewport: { width: 720, height: 700 }, colorScheme: 'dark', reducedMotion: 'no-preference' },
    { name: 'phone-dark-reduced', viewport: { width: 375, height: 667 }, colorScheme: 'dark', reducedMotion: 'reduce', hasTouch: true },
  ]
  try {
    for (const [index, { name, ...options }] of scenarios.entries()) {
      const page = await browser.newPage({ ...options, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' })
      await visit(page, url)
      await open(page)
      // Take geometry after the entering surface settles, including on a reduced-motion device.
      await page.locator('.script-studio__drawer').evaluate(async panel => Promise.allSettled(panel.getAnimations().map(animation => animation.finished)))
      results.push({ name, ...await recordLayout(page, options) })
      await audit(page, name)
      if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `${engineName}-${name}.png`) })
      if (index === 0) await exercise(page)
      await close(page).click()
      await drawer(page).waitFor({ state: 'hidden' })
      assert.equal(await page.locator('.script-studio__drawer').evaluate(panel => panel.inert && getComputedStyle(panel).pointerEvents === 'none'), true)
      await page.close()
    }
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } })
    await visit(page, url)
    const frames = await measure(page)
    console.log(JSON.stringify({ ok: true, engine: engineName, browserVersion: browser.version(), tested: results, frameSchedule: frames }))
    await page.close()
  } finally {
    await browser.close()
  }
})
