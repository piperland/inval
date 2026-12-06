import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { buildSync } from 'esbuild'

// Exercise unhandled rejection policy in a child process, so a failure cannot
// terminate the test runner. Bundle the current source, never a stale dist.
const bundled = buildSync({
  entryPoints: ['src/core.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
}).outputFiles[0]!.text

for (const kind of ['computed', 'batch'] as const) for (const realm of ['local', 'other'] as const) {
  test(`${kind} callback returning a rejected ${realm} promise does not crash the process`, () => {
    const promise = realm === 'local'
      ? "Promise.reject(new Error('original rejection'))"
      : "vm.runInNewContext(\"Promise.reject(new Error('original rejection'))\")"
    const invoke = kind === 'computed'
      ? 'node({ dependsOn: {}, compute: () => rejected }).get()'
      : 'batch(() => rejected)'
    const script = `import vm from 'node:vm';\n${bundled}\nconst rejected = ${promise};\ntry { ${invoke}; process.exitCode = 2 } catch (error) {
      if (!(error instanceof TypeError) || error.cause !== rejected) process.exitCode = 3;
    }
    setTimeout(() => console.log('survived'), 20);`
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 5000 })
    expect(result.error).toBe(undefined)
    if (result.status !== 0) throw new Error(`child exited ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`)
    expect(result.stdout).toContain('survived')
  })
}
