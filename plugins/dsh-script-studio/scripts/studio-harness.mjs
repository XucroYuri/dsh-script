import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { runNpm } from '../../../packages/bundle/scripts/npm-cli.mjs'

const exec = promisify(execFile)
const plugin = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(await readFile(join(plugin, 'package.json'), 'utf8'))
const harnessVersion = pkg.dependencies['@deepseek-ai/dsh-host-webserver']

function resolveDshBin() {
  if (process.env.SCRIPT_STUDIO_DSH_BIN) return resolve(process.env.SCRIPT_STUDIO_DSH_BIN)
  const npmRoot = runNpm(['root', '--global'], { encoding: 'utf8' })
  if (npmRoot.status !== 0) throw npmRoot.error || new Error(npmRoot.stderr || 'npm root --global failed')
  return join(npmRoot.stdout.trim(), '@deepseek-ai', 'dsh', 'lib', 'bin.js')
}

function waitForUrl(child) {
  return new Promise((resolveUrl, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for Harness web URL\n${output}`)), 45_000)
    const inspect = chunk => {
      output = (output + chunk.toString()).slice(-8000)
      const match = output.match(/dsh web:\s+(http:\/\/127\.0\.0\.1:\d+)/)
      if (match) { clearTimeout(timer); resolveUrl(match[1]) }
    }
    child.stdout.on('data', inspect)
    child.stderr.on('data', inspect)
    child.once('error', error => { clearTimeout(timer); reject(error) })
    child.once('close', code => { clearTimeout(timer); reject(new Error(`Harness web exited (${code})\n${output}`)) })
  })
}

async function stop(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  const closed = once(child, 'close')
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
  child.kill('SIGTERM')
  try { await closed } finally { clearTimeout(timer) }
}

export async function withInstalledStudio(check, { reinstall = false } = {}) {
  const source = resolve(process.env.SCRIPT_STUDIO_INSTALL_SPEC || plugin)
  const isDirectory = (await stat(source)).isDirectory()
  const bin = resolveDshBin()
  const temporaryRoot = resolve(process.env.SCRIPT_STUDIO_TEST_TMP || tmpdir())
  await mkdir(temporaryRoot, { recursive: true })
  const home = await mkdtemp(join(temporaryRoot, 'script-studio-dsh-'))
  const profile = join(home, 'profiles', 'web')
  const env = { ...process.env, DSH_HOME: home, DSH_TELEMETRY_MODE: 'DISABLED' }
  const run = args => exec(process.execPath, [bin, ...args], { cwd: home, env, timeout: 300_000 })
  const bundles = async () => JSON.parse(await readFile(join(profile, 'package.json'), 'utf8')).dsh.profile.bundles
  try {
    assert.equal((await run(['--version'])).stdout.trim(), harnessVersion, 'Unexpected Harness version')
    await mkdir(profile, { recursive: true })
    // rc.7 forwards plugin arguments through cmd.exe on Windows. A profile-relative
    // package spec also handles spaces in both the checkout and the source .tgz.
    const spec = isDirectory ? 'link:studio-source' : 'file:studio.tgz'
    if (isDirectory) await symlink(source, join(profile, 'studio-source'), 'junction')
    else await copyFile(source, join(profile, 'studio.tgz'))
    const marker = join(profile, 'profile-preservation.txt')
    await writeFile(marker, 'keep\n')
    for (let installation = 1; installation <= (reinstall ? 2 : 1); installation++) {
      await run(['plugin', '--profile', 'web', 'add', `${pkg.name}@${spec}`])
      assert.ok((await bundles()).includes(pkg.name), 'Bundle missing from profile')
      const installed = JSON.parse(await readFile(join(profile, 'node_modules', pkg.name, 'package.json'), 'utf8'))
      assert.equal(installed.name, pkg.name)
      assert.equal(installed.version, pkg.version)
      const dump = await run(['--profile', 'web', '--dump-config'])
      assert.ok(dump.stdout.includes(`name: '${pkg.name}'`), 'Host missing from composed config')
      const server = spawn(process.execPath, [bin, '--profile', 'web', '--port', '0'], { cwd: home, env, stdio: ['ignore', 'pipe', 'pipe'] })
      try {
        const url = await waitForUrl(server)
        await check({ url, installation, harnessVersion, adapterVersion: installed.version })
      } finally {
        await stop(server)
      }
      await run(['plugin', '--profile', 'web', 'remove', pkg.name])
      assert.ok(!(await bundles()).includes(pkg.name), 'Bundle still active after removal')
      assert.equal(await readFile(marker, 'utf8'), 'keep\n', 'Unrelated profile data changed')
    }
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 })
  }
}
