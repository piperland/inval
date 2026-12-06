import type { Node, InputNode, ComputedNode, NodeOptions, DependencyValues, InspectInfo, Explanation, InvalidationCause } from './types.js'

type Kind = 'set' | 'manual'
type State = {
  handle: Node
  seq: number
  kind: 'input' | 'computed'
  value: unknown
  dirty: boolean
  initial: boolean
  disposed: boolean
  count: number
  children: Set<State>
  parents: State[]
  keys: string[]
  compute: ((values: Record<string, unknown>) => unknown) | undefined
  causes: Set<string>
}
const states = new WeakMap<object, State>()
let nextId = 0
let evaluating = 0
let batchDepth = 0
let affected: Set<Node> | undefined
const pending = new Map<State, Set<string>>()

function guardEvaluation(): void {
  if (evaluating) throw new Error('Graph operations are not allowed during computation')
}
function stateOf(handle: Node): State {
  const state = typeof handle === 'object' && handle !== null ? states.get(handle) : undefined
  if (!state) throw new TypeError('Expected an Inval node')
  if (state.disposed) throw new Error('Node is disposed')
  return state
}
function sourceKey(state: State, kind: Kind): string { return `${state.handle.id}:${kind}` }
function schedule(state: State, kind: Kind): void {
  let keys = pending.get(state)
  if (!keys) pending.set(state, keys = new Set())
  keys.add(sourceKey(state, kind))
  if (!batchDepth) flush()
}
function flush(): void {
  if (!pending.size) return
  const events = new Map(pending)
  pending.clear()
  const reachable = new Set<State>()
  const queue = [...events.keys()]
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!
    if (reachable.has(current)) continue
    reachable.add(current)
    for (const child of current.children) queue.push(child)
  }
  const order = [...reachable].sort((a, b) => a.seq - b.seq)
  for (const current of order) {
    const causes = events.get(current)
    if (!causes) continue
    affected?.add(current.handle)
    if (current.kind === 'computed') {
      current.dirty = true
      for (const cause of causes) current.causes.add(cause)
    }
    for (const child of current.children) {
      let childCauses = events.get(child)
      if (!childCauses) events.set(child, childCauses = new Set())
      for (const cause of causes) childCauses.add(cause)
    }
  }
}
function assertSync(value: unknown): void {
  if (value !== null && (typeof value === 'object' || typeof value === 'function') && typeof (value as { then?: unknown }).then === 'function') {
    // Observe native Promise rejections without invoking arbitrary thenables.
    // The original result remains available to the caller through error.cause.
    try { Promise.prototype.then.call(value, undefined, () => undefined) } catch { /* Not a native Promise. */ }
    throw new TypeError('Async callbacks are not supported', { cause: value })
  }
}
function assertSyncFunction(fn: Function): void {
  const tag = Object.prototype.toString.call(fn)
  if (tag === '[object AsyncFunction]' || tag === '[object GeneratorFunction]' || tag === '[object AsyncGeneratorFunction]') {
    throw new TypeError('Async and generator callbacks are not supported')
  }
}
function read(state: State): unknown {
  if (state.kind === 'input' || !state.dirty) return state.value
  const stack: { state: State; next: number }[] = [{ state, next: 0 }]
  const visiting = new Set<State>([state])
  while (stack.length) {
    const frame = stack[stack.length - 1]!
    if (frame.next < frame.state.parents.length) {
      const parent = frame.state.parents[frame.next++]!
      if (parent.kind === 'computed' && parent.dirty) {
        if (visiting.has(parent)) throw new Error('Reentrant computation')
        visiting.add(parent)
        stack.push({ state: parent, next: 0 })
      }
      continue
    }
    const args: Record<string, unknown> = Object.create(null)
    for (let i = 0; i < frame.state.keys.length; i++) args[frame.state.keys[i]!] = frame.state.parents[i]!.value
    let result: unknown
    evaluating++
    try {
      result = frame.state.compute!(args)
      assertSync(result)
    } finally { evaluating-- }
    frame.state.value = result
    frame.state.count++
    frame.state.dirty = false
    frame.state.initial = false
    frame.state.causes.clear()
    visiting.delete(frame.state)
    stack.pop()
  }
  return state.value
}
function inspect<T>(s: State): InspectInfo<T> {
  return { id: s.handle.id, kind: s.kind, dirty: s.dirty, lastValue: s.value as T | undefined,
    computeCount: s.count, depCount: s.parents.length, childCount: s.children.size }
}
function dispose(s: State): void {
  guardEvaluation()
  if (s.disposed) return
  flush()
  if (s.children.size) throw new Error('Cannot dispose a node with live dependents')
  for (const parent of s.parents) parent.children.delete(s)
  s.parents = []; s.keys = []; s.compute = undefined; s.value = undefined
  s.causes.clear(); s.disposed = true
}
function makeState(kind: 'input' | 'computed', value: unknown, parents: State[], keys: string[], compute?: (values: Record<string, unknown>) => unknown): State {
  const seq = nextId++
  let s: State
  const common = {
    kind, id: `n${seq}`,
    get() { guardEvaluation(); flush(); return read(stateOf(s.handle)) },
    invalidate() { guardEvaluation(); schedule(stateOf(s.handle), 'manual') },
    isDirty() { guardEvaluation(); flush(); return stateOf(s.handle).dirty },
    inspect() { guardEvaluation(); flush(); return inspect(stateOf(s.handle)) },
    dispose() { dispose(s) },
  }
  const handle = kind === 'input' ? { ...common, kind: 'input' as const, set(newValue: unknown) {
    guardEvaluation(); const current = stateOf(s.handle)
    if (Object.is(current.value, newValue)) return
    current.value = newValue; schedule(current, 'set')
  } } : { ...common, kind: 'computed' as const }
  s = { handle, seq, kind, value, parents, keys, compute, children: new Set(),
    dirty: kind === 'computed', initial: kind === 'computed', disposed: false, count: 0, causes: new Set() }
  states.set(handle, s)
  for (const parent of parents) parent.children.add(s)
  Object.freeze(handle)
  return s
}
export function input<T>(value: T): InputNode<T> {
  guardEvaluation()
  return makeState('input', value, [], []).handle as InputNode<T>
}
export function node<D extends Record<string, Node>, T>(options: NodeOptions<T, D>): ComputedNode<T> {
  guardEvaluation(); flush()
  if (!options || typeof options !== 'object' || !options.dependsOn || typeof options.dependsOn !== 'object' || typeof options.compute !== 'function') throw new TypeError('Invalid node options')
  const compute = options.compute
  assertSyncFunction(compute)
  const entries = Object.entries(options.dependsOn)
  const parents = entries.map(([, dependency]) => stateOf(dependency))
  return makeState('computed', undefined, parents, entries.map(([key]) => key), args => compute(args as DependencyValues<D>)).handle as ComputedNode<T>
}
export function batch(fn: () => unknown): Set<Node> {
  guardEvaluation()
  if (typeof fn !== 'function') throw new TypeError('Expected a batch callback')
  assertSyncFunction(fn)
  const outer = batchDepth === 0
  if (outer) affected = new Set()
  batchDepth++
  try {
    const result = fn()
    assertSync(result)
    flush()
    return new Set(affected)
  } finally {
    batchDepth--
    if (outer) { try { flush() } finally { affected = undefined } }
  }
}
function walk(start: State, upstream: boolean, seen = new Set<State>()): State[] {
  const result: State[] = [], stack = [start]
  while (stack.length) {
    const current = stack.pop()!
    if (seen.has(current)) continue
    seen.add(current); result.push(current)
    const neighbors = upstream ? current.parents : [...current.children]
    for (let i = neighbors.length - 1; i >= 0; i--) stack.push(neighbors[i]!)
  }
  return result
}
export function ancestors(n: Node): Node[] { guardEvaluation(); flush(); return walk(stateOf(n), true).map(s => s.handle) }
export function descendants(n: Node): Node[] { guardEvaluation(); flush(); return walk(stateOf(n), false).map(s => s.handle) }
export function graphSize(n: Node): number { return ancestors(n).length }
export function why(n: Node): Explanation {
  guardEvaluation(); flush()
  const target = stateOf(n)
  const causeResults: InvalidationCause[] = []
  if (target.dirty && target.causes.size) {
    const upstream = walk(target, true)
    const allowed = new Set(upstream)
    const byId = new Map(upstream.map(s => [s.handle.id, s]))
    for (const key of target.causes) {
      const split = key.lastIndexOf(':')
      const source = key.slice(0, split), kind = key.slice(split + 1) as Kind
      const start = byId.get(source)
      if (!start) continue
      const reachable = new Set<State>(), queue = [start]
      for (let i = 0; i < queue.length; i++) {
        const cur = queue[i]!
        if (reachable.has(cur) || !allowed.has(cur)) continue
        reachable.add(cur)
        for (const child of cur.children) queue.push(child)
      }
      const ordered = [...reachable].sort((a, b) => a.seq - b.seq)
      const edges: [string, string][] = []
      for (const cur of ordered) for (const child of cur.children) if (reachable.has(child)) edges.push([cur.handle.id, child.handle.id])
      causeResults.push({ source, kind, nodes: ordered.map(s => s.handle.id), edges })
    }
  }
  return { dirty: target.dirty, initial: target.initial, causes: causeResults }
}
export function stats(nodes: Node[]): { nodeCount: number; inputCount: number; computedCount: number; edgeCount: number; totalComputeCalls: number } {
  guardEvaluation(); flush()
  const seen = new Set<State>()
  for (const n of nodes) walk(stateOf(n), true, seen)
  let inputCount = 0, computedCount = 0, edgeCount = 0, totalComputeCalls = 0
  for (const s of seen) {
    if (s.kind === 'input') inputCount++
    else { computedCount++; edgeCount += s.parents.length; totalComputeCalls += s.count }
  }
  return { nodeCount: seen.size, inputCount, computedCount, edgeCount, totalComputeCalls }
}
export function toDot(nodes: Node[]): string {
  guardEvaluation(); flush()
  const seen = new Set<State>(), lines = ['digraph inval {']
  for (const n of nodes) walk(stateOf(n), true, seen)
  for (const s of seen) {
    lines.push(`  "${s.handle.id}" [label="${s.handle.id} [${s.kind}]"];`)
    for (const parent of s.parents) lines.push(`  "${parent.handle.id}" -> "${s.handle.id}";`)
  }
  lines.push('}')
  return lines.join('\n')
}
