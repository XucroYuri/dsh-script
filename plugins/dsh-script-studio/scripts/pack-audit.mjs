import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNpm } from '../../../packages/bundle/scripts/npm-cli.mjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const expected = [
  'README.md',
  'cordis.patch.yml',
  'lib/adapter.d.ts', 'lib/adapter.js', 'lib/adapter.js.map',
  'lib/client.d.ts', 'lib/client.js', 'lib/client.js.map',
  'lib/index.d.ts', 'lib/index.js', 'lib/index.js.map',
  'package.json',
].sort()

export function packAdapter(destination) {
  const args = destination ? ['--pack-destination', destination] : ['--dry-run', '--ignore-scripts']
  const result = runNpm(['pack', '--json', ...args], { cwd: root, encoding: 'utf8' })
  if (result.status !== 0) throw result.error || new Error(result.stderr || result.stdout || 'npm pack failed')
  const [report] = JSON.parse(result.stdout)
  const paths = report.files.map(file => file.path).sort()
  if (JSON.stringify(paths) !== JSON.stringify(expected)) throw new Error(`Packed files differ. expected=${expected.join(', ')} actual=${paths.join(', ')}`)
  if (report.name !== '@script-studio/dsh-adapter' || report.version !== packageJson.version) throw new Error(`Unexpected preview package ${report.id}`)
  if (packageJson.types !== './lib/index.d.ts' || packageJson.exports?.['./client']?.types !== './lib/client.d.ts') throw new Error('Packed TypeScript entry points are incomplete')
  if (!readFileSync(join(root, 'cordis.patch.yml'), 'utf8').includes(`name: '${packageJson.name}'`)) throw new Error('Bundle patch package name does not match package.json')
  if (!readFileSync(join(root, 'lib', 'client.js'), 'utf8').includes(`id:${JSON.stringify(packageJson.name)}`)) throw new Error('Client module id does not match package.json')
  if (!readFileSync(join(root, 'lib', 'index.js'), 'utf8').includes('script_studio_capabilities')) throw new Error('Host bundle does not contain the registered Script Studio tool')
  return report
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = packAdapter()
  console.log(JSON.stringify({ ok: true, package: report.id, files: report.files.map(file => file.path), packedBytes: report.size, unpackedBytes: report.unpackedSize }, null, 2))
}
