// Run after building with: node --expose-gc test/memory.consumer.mjs
// This is an empirical reclamation check, not a guarantee about GC timing.
import assert from 'node:assert/strict'
import { input, node } from '../dist/index.js'

assert.equal(typeof globalThis.gc, 'function', 'run Node with --expose-gc')

function disposeInput() {
  const payload = { data: new Uint8Array(1024 * 1024) }
  const source = input(payload)
  const ref = new WeakRef(payload)
  source.dispose()
  return { ref, retainedHandle: source }
}

function disposeComputed() {
  const payload = { data: new Uint8Array(1024 * 1024) }
  const derived = node({ dependsOn: {}, compute: () => payload })
  const ref = new WeakRef(payload)
  derived.get()
  derived.dispose()
  return { ref, retainedHandle: derived }
}

function disconnectChild() {
  const source = input(1)
  const derived = node({ dependsOn: { source }, compute: ({ source: value }) => value + 1 })
  const ref = new WeakRef(derived)
  derived.get()
  derived.dispose()
  assert.equal(source.inspect().childCount, 0)
  return { ref, retainedHandle: source }
}

const probes = [disposeInput(), disposeComputed(), disconnectChild()]
let reclaimed = 0
for (let attempt = 0; attempt < 50 && reclaimed < probes.length; attempt++) {
  // WeakRef targets are kept alive until the end of the current job.
  await new Promise(resolve => setTimeout(resolve, 0))
  globalThis.gc()
  reclaimed = probes.filter(probe => probe.ref.deref() === undefined).length
}
assert.equal(reclaimed, probes.length, 'disposed handles retained one or more payloads, or GC did not collect them during this run')
assert.equal(probes.length, 3) // Keep the handles alive until after the check.
console.log('Disposed payloads and the disconnected node were reclaimed while their handles or parent remained reachable.')
