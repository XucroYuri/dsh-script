import assert from 'node:assert/strict'
import { withInstalledStudio } from '../scripts/studio-harness.mjs'

const reinstall = Boolean(process.env.SCRIPT_STUDIO_INSTALL_SPEC)
await withInstalledStudio(async ({ url, installation, harnessVersion, adapterVersion }) => {
  const home = await fetch(url)
  assert.ok(home.ok && (await home.text()).includes('@script-studio/dsh-adapter'), 'Client missing from Harness web composition')

  const host = { kind: 'dsh', name: 'DeepSeek Harness', hostVersion: harnessVersion, hostInstanceId: 'composition', adapterVersion }
  const actor = { teamId: 'team-1', memberId: 'member-writer', role: 'writer' }
  const request = async invocation => {
    const response = await fetch(`${url}/api/script-studio/v1/host`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contractVersion: '1.0.0', host, invocation }),
    })
    const envelope = await response.json()
    assert.ok(response.ok && envelope.ok, JSON.stringify(envelope))
    assert.equal(envelope.result.operation, invocation.operation)
    return envelope.result
  }
  await request({ requestId: 'composition-capabilities', operation: 'capabilities' })
  const { hierarchy } = await request({ requestId: 'composition-hierarchy', operation: 'get-project-hierarchy', actor, payload: { projectId: 'project-1' } })
  assert.equal(hierarchy.seasons.length, 1, `Expected fresh in-memory example on installation ${installation}`)
  const created = await request({ requestId: 'composition-create', operation: 'create-season', actor, payload: {
    projectId: 'project-1', seasonId: 'season-smoke', title: '第二季', firstEpisodeId: 'episode-smoke', firstEpisodeTitle: '第一集',
    expectedProjectRevision: hierarchy.project.revision, idempotencyKey: 'composition-create', requestHash: 'composition-hash',
  } })
  assert.equal(created.season.id, 'season-smoke')
  const tool = await fetch(`${url}/api/script-studio/v1/tool-smoke`)
  const body = await tool.json()
  assert.ok(tool.ok && body.ok && body.toolName === 'script_studio_capabilities', JSON.stringify(body))
  const result = JSON.parse(body.value)
  assert.equal(result.result.host.adapterVersion, adapterVersion)
}, { reinstall })

console.log(JSON.stringify({ ok: true, clientCompositionReady: true, hostRouteReady: true, toolRegistryReady: true, uninstallPreservedProfile: true, reinstalled: reinstall }))
