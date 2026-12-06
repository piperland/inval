import { test, expect } from 'bun:test'
import { input, node, batch, why, ancestors } from '../src/index.js'

test('causes identify only changed sources and survive intermediate reads', () => {
  const a = input(1), b = input(2)
  const mid = node({ dependsOn: { a }, compute: ({ a }) => a * 2 })
  const out = node({ dependsOn: { mid, b }, compute: ({ mid, b }) => mid + b })
  out.get(); a.set(3); mid.get()
  const explanation = why(out)
  expect(explanation.dirty).toBe(true)
  expect(explanation.causes.map(c => c.source)).toEqual([a.id])
  expect(explanation.causes[0].edges).toEqual([[a.id, mid.id], [mid.id, out.id]])
  expect(out.get()).toBe(8)
  expect(why(out).causes).toEqual([])
})

test('disposal rejects live dependents and prevents reads or mutation', () => {
  const a = input(1), b = node({ dependsOn: { a }, compute: ({ a }) => a + 1 })
  expect(() => a.dispose()).toThrow()
  expect(b.get()).toBe(2)
  b.dispose(); b.dispose(); a.dispose()
  expect(() => a.get()).toThrow()
  expect(() => a.set(2)).toThrow()
  expect(() => b.get()).toThrow()
  expect(() => node({ dependsOn: { a }, compute: ({ a }) => a })).toThrow()
})

test('batch reads, nesting and errors retain correct state', () => {
  const a = input(1), b = input(2)
  const sum = node({ dependsOn: { a, b }, compute: ({ a, b }) => a + b })
  sum.get()
  const affected = batch(() => {
    a.set(4)
    expect(sum.get()).toBe(6)
    batch(() => b.set(5))
  })
  expect(sum.get()).toBe(9)
  expect(affected.has(sum)).toBe(true)
  expect(() => batch(() => { a.set(9); throw Error('failure') })).toThrow('failure')
  expect(sum.get()).toBe(14)
})

test('pure computation and retries are enforced', () => {
  const a = input(1)
  let fail = true
  const b = node({ dependsOn: { a }, compute: ({ a }) => { if (fail) throw Error('failure'); return a } })
  expect(() => b.get()).toThrow('failure')
  expect(b.isDirty()).toBe(true)
  fail = false
  expect(b.get()).toBe(1)
  const c = node({ dependsOn: { a }, compute: () => { a.set(3); return 1 } })
  expect(() => c.get()).toThrow()
  expect(a.get()).toBe(1)
})

test('deep graph evaluation and inspection are iterative', () => {
  const a = input(0)
  let current = a as import('../src/index.js').Node<number>
  for (let i = 0; i < 12000; i++) {
    const previous = current
    current = node({ dependsOn: { previous }, compute: ({ previous }) => previous + 1 })
  }
  expect(current.get()).toBe(12000)
  a.set(1)
  expect(current.get()).toBe(12001)
  expect(ancestors(current).length).toBe(12001)
})
