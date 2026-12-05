import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packAdapter } from './pack-audit.mjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const workspace = resolve(root, '../..')
const [mode, directory] = process.argv.slice(2)
if (!['pack', 'verify'].includes(mode) || !directory) throw new Error('Usage: node preview-package.mjs <pack|verify> <artifact directory>')
const output = resolve(directory)
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
assert.equal(pkg.name, '@script-studio/dsh-adapter')
assert.match(pkg.version, /^\d+\.\d+\.\d+-preview\.\d+$/, 'Expected a local preview version')
const tag = `script-studio-v${pkg.version}`
const artifact = `script-studio-dsh-adapter-${pkg.version}.tgz`
const git = (...args) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' }).trim()
const gitCommit = git('rev-parse', 'HEAD')
if (process.env.GITHUB_SHA) assert.equal(git('rev-parse', `${process.env.GITHUB_SHA}^{commit}`), gitCommit)
if (process.env.GITHUB_REF_TYPE === 'tag') {
  assert.equal(process.env.GITHUB_REF_NAME, tag, 'Tag must match the Script Studio preview package version')
  assert.equal(git('rev-parse', `refs/tags/${tag}^{commit}`), gitCommit)
}

if (mode === 'pack') {
  const clean = () => assert.equal(git('status', '--porcelain', '--untracked-files=all'), '', 'Preview requires a clean checkout')
  clean()
  await mkdir(output, { recursive: true })
  const report = packAdapter(output)
  assert.equal(report.filename, artifact)
  clean()
}

const bytes = await readFile(join(output, artifact))
const sha256 = createHash('sha256').update(bytes).digest('hex')
if (process.env.SCRIPT_STUDIO_EXPECTED_SHA256) assert.equal(sha256, process.env.SCRIPT_STUDIO_EXPECTED_SHA256, 'Tarball differs from the build job')
const manifest = {
  channel: 'github-prerelease', mode: 'local-memory', name: pkg.name, version: pkg.version,
  tag, gitCommit, workingTreeDirty: false, artifact, sha256, packedBytes: bytes.length,
  compatibility: { deepSeekHarness: pkg.dependencies['@deepseek-ai/dsh-host-webserver'], node: pkg.engines.node, profile: 'web' },
}
const sums = `${sha256}  ${artifact}\n`
if (mode === 'pack') {
  await writeFile(join(output, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  await writeFile(join(output, 'SHA256SUMS'), sums)
} else {
  assert.deepEqual(JSON.parse(await readFile(join(output, 'release-manifest.json'), 'utf8')), manifest, 'Manifest does not match this checkout and tarball')
  assert.equal(await readFile(join(output, 'SHA256SUMS'), 'utf8'), sums, 'SHA256SUMS does not match this tarball')
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `tarball=${artifact}\nsha256=${sha256}\n`)
console.log(`${mode}: ${sha256}  ${artifact} (${gitCommit})`)
