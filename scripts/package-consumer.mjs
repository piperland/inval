import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build } from 'esbuild'

const root = resolve(import.meta.dirname, '..')
const tmp = mkdtempSync(join(tmpdir(), 'inval-consumer-'))
const npm = process.env.npm_execpath
if (!npm) throw new Error('Run using npm run test:package')
const runNpm = (args, cwd) => execFileSync(process.execPath, [npm, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
try {
  const packed = JSON.parse(runNpm(['pack', '--json', '--ignore-scripts', '--pack-destination', tmp], root))[0]
  assert.equal(packed.name, '@piperland/inval')
  assert.equal(packed.version, '0.2.0')
  const files = packed.files.map(file => file.path)
  assert(files.includes('dist/index.js') && files.includes('dist/index.cjs'))
  assert(files.includes('docs/SEMANTICS.md'), 'Published documentation must accompany the package')
  assert(['dashboard.mjs', 'graph.mjs', 'spreadsheet.mjs'].every(name => files.includes(`examples/${name}`)))
  assert(!files.some(file => /(^|\/)(\.agent|web|node_modules)(\/|$)/.test(file)))
  const consumer = join(tmp, 'consumer')
  mkdirSync(consumer)
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  runNpm(['install', '--ignore-scripts', '--no-audit', '--no-fund', join(tmp, packed.filename)], consumer)
  const installed = JSON.parse(readFileSync(join(consumer, 'node_modules/@piperland/inval/package.json'), 'utf8'))
  assert.equal(Object.keys(installed.dependencies ?? {}).length, 0)
  const treeShake = await build({ stdin: { contents: "import '@piperland/inval'", resolveDir: consumer }, bundle: true, format: 'esm', write: false, logLevel: 'silent' })
  assert.equal(treeShake.outputFiles[0].text.trim(), '', 'An unused package import should be tree-shaken')
  const esm = `import { input, node, batch, why } from '@piperland/inval'; import assert from 'node:assert/strict'; const a=input(2); const b=input(3); const c=node({dependsOn:{a,b},compute:({a,b})=>a*b}); assert.equal(c.get(),6); a.set(4); const explanation=why(c); assert.equal(explanation.dirty,true); assert.deepEqual(explanation.causes.map(cause=>cause.source),[a.id]); assert.equal(c.get(),12); batch(()=>{a.set(5);b.set(5)}); assert.equal(c.get(),25); assert.throws(()=>a.dispose()); c.dispose(); a.dispose(); assert.throws(()=>a.get()); b.dispose();`
  writeFileSync(join(consumer, 'consumer.mjs'), esm)
  writeFileSync(join(consumer, 'consumer.cjs'), `const {input,node}=require('@piperland/inval'); const a=input(2); const b=node({dependsOn:{a},compute:({a})=>a+1}); if(b.get()!==3) throw Error('CJS failed');`)
  execFileSync(process.execPath, ['consumer.mjs'], { cwd: consumer, stdio: 'inherit' })
  execFileSync(process.execPath, ['consumer.cjs'], { cwd: consumer, stdio: 'inherit' })
  for (const example of ['dashboard.mjs', 'graph.mjs', 'spreadsheet.mjs']) {
    execFileSync(process.execPath, [join('node_modules', '@piperland', 'inval', 'examples', example)], { cwd: consumer, stdio: 'inherit' })
  }
  const typeSource = `import {input,node} from '@piperland/inval'; const w=input(2); const h=input(3); const area=node({dependsOn:{w,h},compute:({w,h})=>w*h}); const n:number=area.get(); /* @ts-expect-error */\nconst s:string=area.get(); void n; void s;`
  writeFileSync(join(consumer, 'consumer.mts'), typeSource)
  writeFileSync(join(consumer, 'consumer.cts'), typeSource)
  const require = createRequire(import.meta.url)
  const tsc = require.resolve('typescript/bin/tsc')
  for (const file of ['consumer.mts', 'consumer.cts']) {
    execFileSync(process.execPath, [tsc, '--noEmit', '--strict', '--target', 'es2022', '--module', 'nodenext', '--moduleResolution', 'nodenext', file], { cwd: consumer, stdio: 'inherit' })
  }
  execFileSync(process.execPath, [tsc, '--noEmit', '--strict', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', 'consumer.mts'], { cwd: consumer, stdio: 'inherit' })
  if (process.argv.includes('--browser')) {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.INVAL_BROWSER_EXECUTABLE || undefined })
    try {
      const page = await browser.newPage()
      const bundle = readFileSync(join(consumer, 'node_modules/@piperland/inval/dist/inval.iife.js'), 'utf8')
      await page.addScriptTag({ content: bundle })
      const result = await page.evaluate(() => {
        const value = globalThis.inval.input(2)
        const doubled = globalThis.inval.node({ dependsOn: { value }, compute: ({ value }) => value * 2 })
        value.set(7)
        return doubled.get()
      })
      assert.equal(result, 14)
      console.log('Browser IIFE consumer passed in Chromium')
    } finally {
      await browser.close()
    }
  }
  console.log(`Packed artifact: ${packed.size} bytes packed, ${packed.unpackedSize} bytes unpacked; ESM, CJS and TypeScript consumers passed`)
} finally {
  if (!tmp.startsWith(join(tmpdir(), 'inval-consumer-'))) throw new Error('Unexpected temporary path')
  rmSync(tmp, { recursive: true, force: true })
}
