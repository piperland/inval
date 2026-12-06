import { input, node, batch, why } from '../src/index.js'

const gc = (globalThis as { gc?: () => void }).gc
if (!gc) throw new Error('Run Node with --expose-gc')
const count = Number(process.env.CAUSE_N ?? 1000)
if (!Number.isSafeInteger(count) || count < 1) throw new Error('CAUSE_N must be a positive integer')
const sources = Array.from({ length: count }, (_, i) => input(i))
const shared = node({
  dependsOn: Object.fromEntries(sources.map((source, i) => [String(i), source])),
  compute: values => Object.values(values).reduce((sum, value) => sum + value, 0),
})
const leaves = Array.from({ length: count }, () => node({ dependsOn: { shared }, compute: ({ shared }) => shared }))
const expectedBefore = count * (count - 1) / 2
for (const leaf of leaves) if (leaf.get() !== expectedBefore) throw new Error('initial output mismatch')
gc()
const before = process.memoryUsage().heapUsed
const start = performance.now()
batch(() => { for (let i = 0; i < count; i++) sources[i]!.set(i + 1) })
const milliseconds = performance.now() - start
gc()
const after = process.memoryUsage().heapUsed
const explanation = why(leaves[0]!)
if (explanation.causes.length !== count) throw new Error('incorrect number of causes')
if (leaves[count - 1]!.get() !== expectedBefore + count) throw new Error('final output mismatch')
console.log(JSON.stringify({ runtime: process.version, inputs: count, computedNodes: count + 1, edges: 2 * count, nominalCausePairs: count * (count + 1), beforeHeapBytes: before, afterHeapBytes: after, heapDeltaBytes: after - before, milliseconds, targetCauseCount: explanation.causes.length }))
