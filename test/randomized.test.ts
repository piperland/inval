import { test } from 'bun:test'
import { batch, input, node, type Node, type InputNode } from '../src/index.js'

type Formula = { kind: 'computed'; deps: number[]; weights: number[]; offset: number; live: boolean }
type Source = { kind: 'input'; value: number; live: boolean }
type Spec = Source | Formula

// The oracle evaluates the entire description from scratch on each read. It has
// no dirty flags, dependency subscriptions, cached outputs, or Inval reads.
function evaluate(specs: Spec[], target: number): number {
  const values: number[] = []
  for (let i = 0; i <= target; i++) {
    const spec = specs[i]!
    if (spec.kind === 'input') {
      values[i] = spec.value
    } else {
      let sum = spec.offset
      for (let j = 0; j < spec.deps.length; j++) sum += values[spec.deps[j]!]! * spec.weights[j]!
      values[i] = sum % 997
    }
  }
  return values[target]!
}

function generator(seed: number): (limit: number) => number {
  let state = seed >>> 0
  return limit => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state % limit
  }
}

const seeds = [1, 17, 42, 91, 1337, 4096, 65537, 0x12345678, 0xdeadbeef, 0xffffffff]

for (const seed of seeds) {
  test(`random DAG agrees with full recomputation (seed ${seed})`, () => {
    const next = generator(seed)
    const specs: Spec[] = []
    const nodes: Node<number>[] = []
    const actions: string[] = []
    let failingNode: number | undefined

    function addInput(value: number): void {
      specs.push({ kind: 'input', value, live: true })
      nodes.push(input(value))
    }

    function addFormula(): void {
      const candidates = specs.flatMap((s, i) => s.live ? [i] : [])
      const count = 1 + next(3)
      const deps = Array.from({ length: count }, () => candidates[next(candidates.length)]!)
      const weights = deps.map(() => next(5) - 2)
      const offset = next(21) - 10
      const id = specs.length
      const mapping: Record<string, Node<number>> = Object.create(null)
      deps.forEach((index, i) => { mapping[`d${i}`] = nodes[index]! })
      specs.push({ kind: 'computed', deps, weights, offset, live: true })
      nodes.push(node({
        dependsOn: mapping,
        compute: values => {
          if (failingNode === id) throw new Error('injected computation failure')
          let result = offset
          for (let i = 0; i < count; i++) result += values[`d${i}`]! * weights[i]!
          return result % 997
        },
      }))
    }

    function set(index: number, value: number): void {
      const spec = specs[index] as Source
      spec.value = value
      ;(nodes[index] as InputNode<number>).set(value)
    }

    function read(index: number): void {
      const expected = evaluate(specs, index)
      const actual = nodes[index]!.get()
      if (!Object.is(actual, expected)) {
        throw new Error(JSON.stringify({ seed, graph: specs, actions, target: index, expected, actual }, null, 2))
      }
    }

    for (let i = 0; i < 8; i++) addInput(next(41) - 20)
    for (let i = 0; i < 35; i++) addFormula()
    try {
    for (let step = 0; step < 200; step++) {
      const inputs = specs.flatMap((s, i) => s.live && s.kind === 'input' ? [i] : [])
      const live = specs.flatMap((s, i) => s.live ? [i] : [])
      const target = live[next(live.length)]!
      const operation = next(9)
      if (operation === 0 || operation === 1) {
        const source = inputs[next(inputs.length)]!
        const value = next(81) - 40
        actions.push(`set ${source} ${value}`)
        set(source, value)
      } else if (operation === 2) {
        actions.push(`invalidate ${target}`)
        nodes[target]!.invalidate()
      } else if (operation === 3) {
        const a = inputs[next(inputs.length)]!
        const b = inputs[next(inputs.length)]!
        const av = next(81) - 40
        const bv = next(81) - 40
        actions.push(`batch set ${a} ${av}; set ${b} ${bv}`)
        batch(() => { set(a, av); set(b, bv) })
      } else if (operation === 4) {
        actions.push(`read twice ${target}`)
        read(target)
        read(target)
      } else if (operation === 5) {
        const leaves = live.filter(i => specs[i]!.kind === 'computed' && !specs.some(s => s.live && s.kind === 'computed' && s.deps.includes(i)))
        if (leaves.length) {
          const leaf = leaves[next(leaves.length)]!
          actions.push(`dispose leaf ${leaf}`)
          nodes[leaf]!.dispose()
          specs[leaf]!.live = false
        }
      } else if (operation === 6) {
        actions.push('add formula')
        addFormula()
      } else if (operation === 7) {
        const source = inputs[next(inputs.length)]!
        const value = next(81) - 40
        actions.push(`nested batch set ${source} ${value}; read ${target}`)
        batch(() => {
          batch(() => set(source, value))
          read(target)
        })
      } else {
        const computed = live.filter(i => specs[i]!.kind === 'computed')
        if (computed.length) {
          const fail = computed[next(computed.length)]!
          actions.push(`invalidate and fail once ${fail}`)
          nodes[fail]!.invalidate()
          failingNode = fail
          let caught: unknown
          try { nodes[fail]!.get() } catch (error) { caught = error }
          finally { failingNode = undefined }
          if (!(caught instanceof Error) || caught.message !== 'injected computation failure') {
            throw new Error(`Expected injected computation failure at node ${fail}`)
          }
          read(fail)
        }
      }
      const current = specs.flatMap((s, i) => s.live ? [i] : [])
      const check = current[next(current.length)]!
      actions.push(`check ${check}`)
      read(check)
    }
    for (let i = 0; i < specs.length; i++) if (specs[i]!.live) read(i)
    } catch (error) {
      throw new Error(`Randomized graph failure: ${JSON.stringify({ seed, specs, actions })}`, { cause: error })
    }
  })
}
