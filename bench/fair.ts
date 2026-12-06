import { cpus, platform, arch, totalmem } from 'node:os'
import { input, node, batch, why, ancestors, stats } from '../src/index.js'
import { signal as ps, computed as pc, batch as pb } from '@preact/signals-core'
import { signal as alienSignal, computed as ac, startBatch, endBatch } from 'alien-signals'

type Spec = { name: string; inputs: number; deps: number[][]; outputs: number[] }
type Runner = { set(i: number, value: number): void; read(): number; values(): number[]; batch(fn: () => void): void }
type Factory = (spec: Spec) => Runner
const work = (graph: Spec, values: number[], index: number): number => {
  // Dashboard: each input is a pre-tax amount in cents; derive tax and total.
  if (graph.name === 'dashboard') return (index - graph.inputs) % 2 === 0
    ? Math.round(values[0]! * 0.08)
    : values[0]! + values[1]!
  return values.reduce((v, x) => (v * 31 + x) % 1000003, index + 17)
}

function make(spec: Spec, strategy: 'direct' | 'memo' | 'inval' | 'preact' | 'alien'): Runner {
  if (strategy === 'inval') return makeInval(spec)
  const reads: (() => number)[] = []
  const setters: ((v: number) => void)[] = []
  const children: number[][] = strategy === 'memo' ? Array.from({ length: spec.inputs + spec.deps.length }, () => []) : []
  const dirty: boolean[] = []
  const cache: number[] = []
  const pending = new Set<number>()
  let batching = 0
  const flush = () => {
    if (!pending.size) return
    const queue = [...pending]; pending.clear(); const seen = new Set<number>(queue)
    for (let q = 0; q < queue.length; q++) {
      for (const index of children[queue[q]!]!) {
        dirty[index] = true
        if (!seen.has(index)) { seen.add(index); queue.push(index) }
      }
    }
  }
  for (let i = 0; i < spec.inputs; i++) {
    if (strategy === 'preact') {
      const n = ps(i + 1); reads.push(() => n.value); setters.push(v => { n.value = v })
    } else if (strategy === 'alien') {
      const n = alienSignal(i + 1); reads.push(() => n()); setters.push(v => { n(v) })
    } else {
      let value = i + 1
      reads.push(() => value)
      setters.push(v => {
        if (Object.is(v, value)) return
        value = v
        if (strategy === 'memo') {
          pending.add(i)
          if (!batching) flush()
        }
      })
    }
  }
  for (let j = 0; j < spec.deps.length; j++) {
    const id = spec.inputs + j; const deps = spec.deps[j]!
    if (strategy === 'memo') for (const d of deps) children[d]!.push(id)
    const calculate = () => work(spec, deps.map(d => reads[d]!()), id)
    if (strategy === 'preact') { const n = pc(calculate); reads.push(() => n.value) }
    else if (strategy === 'alien') { const n = ac(calculate); reads.push(() => n()) }
    else if (strategy === 'memo') {
      dirty[id] = true
      reads.push(() => { if (dirty[id]) { cache[id] = calculate(); dirty[id] = false }; return cache[id]! })
    } else reads.push(calculate)
  }
  return {
    set: (i, v) => setters[i]!(v),
    read: () => { flush(); return spec.outputs.reduce((sum, i) => (sum + reads[i]!()) % 1000003, 0) },
    values: () => { flush(); return spec.outputs.map(i => reads[i]!()) },
    batch: strategy === 'preact' ? fn => { pb(fn) } : strategy === 'alien' ? fn => { startBatch(); try { fn() } finally { endBatch() } } : strategy === 'memo' ? fn => { batching++; try { fn() } finally { batching--; if (!batching) flush() } } : fn => fn(),
  }
}

function makeInval(spec: Spec): Runner {
  const inputs = Array.from({ length: spec.inputs }, (_, i) => input(i + 1))
  const all: Array<{ get(): unknown }> = [...inputs]
  for (let j = 0; j < spec.deps.length; j++) {
    const id = spec.inputs + j
    const deps = Object.fromEntries(spec.deps[j]!.map((d, i) => [String(i), all[d]!]))
    const n = node({ dependsOn: deps as Record<string, ReturnType<typeof input<number>>>, compute: values => work(spec, Object.values(values), id) })
    all.push(n)
  }
  return { set: (i, v) => inputs[i]!.set(v), read: () => spec.outputs.reduce((sum, i) => (sum + Number(all[i]!.get())) % 1000003, 0), values: () => spec.outputs.map(i => Number(all[i]!.get())), batch: fn => { batch(fn) } }
}

// Independent iterative evaluator. It does not use adapter caches or graph traversal.
function oracleValues(spec: Spec, values: number[]): number[] {
  const a = values.slice()
  spec.deps.forEach((deps, j) => { a.push(work(spec, deps.map(d => a[d]!), spec.inputs + j)) })
  return spec.outputs.map(i => a[i]!)
}
function spec(name: string, inputs: number, deps: number[][], outputs: number[]): Spec { return { name, inputs, deps, outputs } }
const chain = spec('deep chain', 1, Array.from({ length: 100 }, (_, i) => [i]), [100])
const fanout = spec('wide fan-out', 1, Array.from({ length: 60 }, () => [0]), Array.from({ length: 60 }, (_, i) => i + 1))
const fanin = spec('wide fan-in', 60, [Array.from({ length: 60 }, (_, i) => i)], [60])
const diamond = spec('diamond', 1, [...Array.from({ length: 12 }, () => [0]), Array.from({ length: 12 }, (_, i) => i + 1)], [13])
const dashboardDeps: number[][] = []
for (let i = 0; i < 24; i++) { dashboardDeps.push([i]); dashboardDeps.push([i, 24 + i * 2]) }
const dashboard = spec('dashboard', 24, dashboardDeps, Array.from({ length: 24 }, (_, i) => 25 + i * 2))

type Case = { name: string; graph: Spec; changed: number[]; batched?: boolean }
const cases: Case[] = [
  { name: 'cached reads', graph: dashboard, changed: [] },
  { name: 'single update', graph: chain, changed: [0] },
  { name: 'sparse invalidation', graph: dashboard, changed: [0] },
  { name: 'dense invalidation', graph: dashboard, changed: Array.from({ length: 24 }, (_, i) => i) },
  { name: 'wide fan-out', graph: fanout, changed: [0] },
  { name: 'wide fan-in', graph: fanin, changed: [0] },
  { name: 'diamond', graph: diamond, changed: [0] },
  { name: 'shared dependency batch', graph: fanin, changed: Array.from({ length: 60 }, (_, i) => i), batched: true },
]
const factories: Record<string, Factory> = Object.fromEntries(['direct', 'memo', 'inval', 'preact', 'alien'].map(name => [name, (s: Spec) => make(s, name as Parameters<typeof make>[1])]))
const iterations = Number(process.env.BENCH_ITERATIONS ?? 300)
const warmup = Number(process.env.BENCH_WARMUP ?? 100)
const trials = Number(process.env.BENCH_TRIALS ?? 7)
function sequence(c: Case, run: Runner, start: number, count: number): number {
  let checksum = 0
  for (let t = start; t < start + count; t++) {
    const update = () => { for (const i of c.changed) run.set(i, (t + 1) * 7 + i) }
    if (c.batched) run.batch(update); else update()
    checksum = (checksum + run.read()) % 1000003
  }
  return checksum
}
function expected(c: Case): number {
  const values = Array.from({ length: c.graph.inputs }, (_, i) => i + 1)
  let checksum = 0
  for (let t = -warmup; t < iterations; t++) {
    for (const i of c.changed) values[i] = (t + 1) * 7 + i
    const value = oracleValues(c.graph, values).reduce((a, b) => (a + b) % 1000003, 0)
    if (t >= 0) checksum = (checksum + value) % 1000003
  }
  return checksum
}
function verify(c: Case, factory: Factory, name: string): void {
  const run = factory(c.graph)
  const values = Array.from({ length: c.graph.inputs }, (_, i) => i + 1)
  for (let t = -warmup; t < iterations; t++) {
    const update = () => { for (const i of c.changed) { values[i] = (t + 1) * 7 + i; run.set(i, values[i]!) } }
    if (c.batched) run.batch(update); else update()
    const actual = run.values(); const reference = oracleValues(c.graph, values)
    for (let i = 0; i < reference.length; i++) {
      if (!Object.is(actual[i], reference[i])) throw new Error(`${c.name}/${name}, step ${t}, output ${i}: expected ${reference[i]}, got ${actual[i]}`)
    }
  }
}
function summary(samples: number[]): string {
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length
  const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length)
  return `${mean.toFixed(3)} ± ${sd.toFixed(3)}`
}
console.log(JSON.stringify({ runtime: typeof Bun === 'undefined' ? `Node ${process.version}` : `Bun ${Bun.version}`, os: `${platform()} ${arch()}`, cpu: cpus()[0]?.model, ramBytes: totalmem(), iterations, warmup, trials, units: 'microseconds per operation; mean ± population standard deviation' }))
for (const c of cases) {
  const reference = expected(c)
  for (const [name, factory] of Object.entries(factories)) {
    verify(c, factory, name)
    const samples: number[] = []
    for (let trial = 0; trial < trials; trial++) {
      const run = factory(c.graph)
      sequence(c, run, -warmup, warmup)
      const start = performance.now(); const actual = sequence(c, run, 0, iterations); const elapsed = performance.now() - start
      if (actual !== reference) throw new Error(`${c.name}/${name}: expected checksum ${reference}, got ${actual}`)
      samples.push(elapsed * 1000 / iterations)
    }
    console.log(`${c.name}\t${name}\t${summary(samples)}`)
  }
}
console.log('Construction (graph only, no read)')
for (const [name, factory] of Object.entries(factories)) {
  const samples: number[] = []
  for (let trial = 0; trial < trials; trial++) {
    for (let i = 0; i < warmup; i++) factory(dashboard)
    const start = performance.now()
    for (let i = 0; i < iterations; i++) factory(dashboard)
    samples.push((performance.now() - start) * 1000 / iterations)
  }
  console.log(`construction\t${name}\t${summary(samples)}`)
}
const forceGc = (globalThis as { gc?: () => void }).gc
if (forceGc) {
  console.log('Approximate retained heap, bytes per initialized dashboard graph')
  let memoryAnchor: Runner[] = []
  for (const [name, factory] of Object.entries(factories)) {
    memoryAnchor = []
    forceGc()
    const before = process.memoryUsage().heapUsed
    memoryAnchor = Array.from({ length: 500 }, () => factory(dashboard))
    for (const graph of memoryAnchor) graph.read()
    forceGc()
    const after = process.memoryUsage().heapUsed
    console.log(`retained heap\t${name}\t${((after - before) / memoryAnchor.length).toFixed(0)}`)
    // Access every graph after the second collection so the optimizer retains it.
    let sanity = 0
    for (const graph of memoryAnchor) sanity += graph.read()
    if (!Number.isFinite(sanity)) throw new Error('memory setup failed')
  }
}

// These APIs do not have direct equivalents on the other implementations.
// Measure them separately; never treat these numbers as cross-library comparisons.
function diagnosticGraph() {
  const source = input(1)
  const branches = Array.from({ length: 30 }, () => node({ dependsOn: { source }, compute: ({ source }) => source * 2 }))
  const merge = node({ dependsOn: Object.fromEntries(branches.map((n, i) => [String(i), n])), compute: values => Object.values(values).reduce((a, b) => a + b, 0) })
  if (merge.get() !== 60) throw new Error('diagnostic setup failed')
  source.set(2)
  const explanation = why(merge)
  if (!explanation.dirty || explanation.causes.length !== 1 || explanation.causes[0]!.source !== source.id || explanation.causes[0]!.nodes.length !== 32 || explanation.causes[0]!.edges.length !== 60) {
    throw new Error('diagnostic explanation validation failed')
  }
  if (ancestors(merge).length !== 32 || stats([merge]).edgeCount !== 60) throw new Error('diagnostic graph validation failed')
  return { source, branches, merge }
}
console.log('Inval-specific introspection and explicit cleanup (no competitor comparison)')
for (const [name, action] of Object.entries({
  why: (g: ReturnType<typeof diagnosticGraph>) => why(g.merge),
  ancestors: (g: ReturnType<typeof diagnosticGraph>) => ancestors(g.merge),
  stats: (g: ReturnType<typeof diagnosticGraph>) => stats([g.merge]),
})) {
  const samples: number[] = []
  for (let trial = 0; trial < trials; trial++) {
    const graph = diagnosticGraph()
    for (let i = 0; i < warmup; i++) action(graph)
    const start = performance.now()
    for (let i = 0; i < iterations; i++) action(graph)
    samples.push((performance.now() - start) * 1000 / iterations)
  }
  console.log(`${name}\tinval\t${summary(samples)}`)
}
{
  const samples: number[] = []
  for (let trial = 0; trial < trials; trial++) {
    const graphs = Array.from({ length: iterations }, diagnosticGraph)
    const start = performance.now()
    for (const g of graphs) { g.merge.dispose(); for (const branch of g.branches) branch.dispose(); g.source.dispose() }
    samples.push((performance.now() - start) * 1000 / iterations)
  }
  console.log(`dispose 32 nodes\tinval\t${summary(samples)}`)
}
