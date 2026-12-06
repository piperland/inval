import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })
const entry = join(root, 'src', 'index.ts')
await Promise.all([
  build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'neutral', outfile: join(dist, 'index.js') }),
  build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'neutral', outfile: join(dist, 'index.cjs') }),
  build({ entryPoints: [entry], bundle: true, format: 'iife', platform: 'browser', globalName: 'inval', outfile: join(dist, 'inval.iife.js') }),
])
const require = createRequire(import.meta.url)
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--emitDeclarationOnly', '--outDir', dist], { cwd: root, stdio: 'inherit' })
// NodeNext needs declarations in the same module format as each runtime entry.
for (const file of readdirSync(dist).filter(name => name.endsWith('.d.ts'))) {
  const contents = readFileSync(join(dist, file), 'utf8').replace(/(from\s+['"]\.\/[^'"]+)\.js(['"])/g, '$1.cjs$2')
  writeFileSync(join(dist, file.replace(/\.d\.ts$/, '.d.cts')), contents)
}
