import { expect, test } from 'bun:test'
import { batch, input, node, why, type Node } from '../src/index.js'

test('invalid graph arguments fail without partially attaching dependencies', () => {
  const good = input(1)
  const fake = {} as Node
  expect(() => node({ dependsOn: { good, fake }, compute: () => 0 })).toThrow()
  expect(() => node({ dependsOn: { fake: null }, compute: () => 0 } as never)).toThrow()
  expect(good.inspect().childCount).toBe(0)
  expect(() => node(null as never)).toThrow()
  expect(() => node({ dependsOn: null, compute: () => 1 } as never)).toThrow()
  expect(() => node({ dependsOn: {}, compute: 3 } as never)).toThrow()
  expect(() => batch(null as never)).toThrow()
})

test('promise-valued results from synchronous callbacks are rejected', () => {
  const result = node({ dependsOn: {}, compute: () => Promise.resolve(1) })
  expect(() => result.get()).toThrow()
  expect(result.isDirty()).toBe(true)
  expect(() => batch(() => Promise.resolve())).toThrow()
})

test('an unrelated downstream branch is excluded from the causal explanation', () => {
  const source = input(1)
  const target = node({ dependsOn: { source }, compute: ({ source }) => source + 1 })
  const sibling = node({ dependsOn: { source }, compute: ({ source }) => source * 2 })
  target.get()
  sibling.get()
  source.set(2)
  const cause = why(target).causes[0]!
  expect(cause.nodes).toEqual([source.id, target.id])
  expect(cause.edges).toEqual([[source.id, target.id]])
  expect(cause.nodes).not.toContain(sibling.id)
})
