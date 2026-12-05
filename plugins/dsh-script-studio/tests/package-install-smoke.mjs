import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packAdapter } from '../scripts/pack-audit.mjs'

const composition = fileURLToPath(new URL('./composition-smoke.mjs', import.meta.url))
const supplied = process.env.SCRIPT_STUDIO_INSTALL_SPEC
const packageDir = supplied ? undefined : await mkdtemp(join(tmpdir(), 'script-studio-package-'))
try {
  const tarball = supplied ? resolve(supplied) : join(packageDir, packAdapter(packageDir).filename)
  if (!tarball.endsWith('.tgz') || !(await stat(tarball)).isFile()) throw new Error(`Expected an exact .tgz file: ${tarball}`)
  const result = spawnSync(process.execPath, [composition], {
    env: { ...process.env, SCRIPT_STUDIO_INSTALL_SPEC: tarball }, stdio: 'inherit',
  })
  if (result.status !== 0) throw result.error || new Error(`Exact tarball composition failed (${result.signal || result.status})`)
  console.log(JSON.stringify({ ok: true, artifact: basename(tarball), exactTarballInstalled: true, reinstalled: true }))
} finally {
  if (packageDir) await rm(packageDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 })
}
