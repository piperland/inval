import { expect, test } from 'bun:test'
import { batch, input, node, why } from '../src/index.js'

test('causes exclude unchanged inputs and preserve both branches of a diamond', () => {
  const a = input(1)
  const untouched = input(2)
  const left = node({ dependsOn: { a }, compute: ({ a }) => a + 1 })
  const right = node({ dependsOn: { a }, compute: ({ a }) => a * 2 })
  const end = node({ dependsOn: { left, right, untouched }, compute: ({ left, right, untouched }) => left + right + untouched })
  expect(end.get()).toBe(6)
  a.set(3)
  const explanation = why(end)
  expect(explanation.dirty).toBe(true)
  expect(explanation.initial).toBe(false)
  expect(explanation.causes).toHaveLength(1)
  const cause = explanation.causes[0]!
  expect(cause.source).toBe(a.id)
  expect(cause.kind).toBe('set')
  expect(new Set(cause.nodes)).toEqual(new Set([a.id, left.id, right.id, end.id]))
  expect(cause.edges).toContainEqual([a.id, left.id])
  expect(cause.edges).toContainEqual([a.id, right.id])
  expect(cause.edges).toContainEqual([left.id, end.id])
  expect(cause.edges).toContainEqual([right.id, end.id])
  expect(cause.nodes).not.toContain(untouched.id)
  left.get()
  expect(why(end).causes[0]!.nodes).toContain(a.id)
  expect(end.get()).toBe(12)
  expect(why(end).causes).toEqual([])
})

test('batch mutations retain independent causes and explicit invalidation is marked manual', () => {
  const a = input(1)
  const b = input(2)
  const left = node({ dependsOn: { a }, compute: ({ a }) => a * 2 })
  const sum = node({ dependsOn: { left, b }, compute: ({ left, b }) => left + b })
  sum.get()
  batch(() => { a.set(3); b.set(5) })
  const causes = why(sum).causes
  expect(causes.map(c => c.source).sort()).toEqual([a.id, b.id].sort())
  expect(causes.find(c => c.source === a.id)!.nodes).not.toContain(b.id)
  expect(causes.find(c => c.source === b.id)!.nodes).not.toContain(a.id)
  sum.get()
  left.invalidate()
  const manual = why(sum).causes
  expect(manual).toHaveLength(1)
  expect(manual[0]!.source).toBe(left.id)
  expect(manual[0]!.kind).toBe('manual')
  expect(manual[0]!.nodes).not.toContain(a.id)
})

test('failed computation retains pending causes until a successful retry', () => {
  const a = input(1)
  let fail = false
  const result = node({ dependsOn: { a }, compute: ({ a }) => { if (fail) throw new Error('failure'); return a } })
  result.get()
  a.set(2)
  fail = true
  expect(() => result.get()).toThrow('failure')
  expect(why(result).causes.map(c => c.source)).toEqual([a.id])
  fail = false
  expect(result.get()).toBe(2)
  expect(why(result).causes).toEqual([])
})
