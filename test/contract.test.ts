import { expect, test } from 'bun:test'
import { batch, input, node } from '../src/index.js'

test('disposal refuses to detach a dependency with live children', () => {
  const source = input(1)
  const child = node({ dependsOn: { source }, compute: ({ source }) => source * 2 })
  expect(child.get()).toBe(2)
  expect(() => source.dispose()).toThrow()
  source.set(4)
  expect(child.get()).toBe(8)
  child.dispose()
  child.dispose()
  source.dispose()
  source.dispose()
  expect(() => source.get()).toThrow()
  expect(() => source.set(3)).toThrow()
  expect(() => source.invalidate()).toThrow()
  expect(() => child.get()).toThrow()
  expect(() => child.invalidate()).toThrow()
  expect(() => node({ dependsOn: { source }, compute: ({ source }) => source })).toThrow()
})

test('nested batch reads see writes and its result includes all affected nodes', () => {
  const a = input(1)
  const b = input(2)
  const sum = node({ dependsOn: { a, b }, compute: ({ a, b }) => a + b })
  expect(sum.get()).toBe(3)
  const changed = batch(() => {
    a.set(4)
    expect(sum.get()).toBe(6)
    batch(() => { b.set(8); expect(sum.get()).toBe(12) })
    a.set(4)
  })
  expect(changed.has(a)).toBe(true)
  expect(changed.has(b)).toBe(true)
  expect(changed.has(sum)).toBe(true)
  expect(sum.get()).toBe(12)
})

test('a failed batch keeps prior writes, flushes invalidation, and clears batch state', () => {
  const a = input(1)
  const twice = node({ dependsOn: { a }, compute: ({ a }) => a * 2 })
  expect(twice.get()).toBe(2)
  expect(() => batch(() => { a.set(5); throw new Error('batch failure') })).toThrow('batch failure')
  expect(twice.get()).toBe(10)
  const affected = batch(() => a.set(7))
  expect(affected.has(a)).toBe(true)
  expect(affected.has(twice)).toBe(true)
  expect(twice.get()).toBe(14)
})

test('failed computation remains dirty and retries without caching a failed result', () => {
  const a = input(3)
  let fail = false
  let calls = 0
  const result = node({ dependsOn: { a }, compute: ({ a }) => {
    calls++
    if (fail) throw new Error('compute failure')
    return a * 2
  } })
  expect(result.get()).toBe(6)
  a.set(4)
  fail = true
  expect(() => result.get()).toThrow('compute failure')
  expect(result.isDirty()).toBe(true)
  fail = false
  expect(result.get()).toBe(8)
  expect(calls).toBe(3)
})

test('mutation during a computation and self-reentrant reads fail predictably', () => {
  const a = input(1)
  const mutation = node({ dependsOn: { a }, compute: ({ a: value }) => { a.set(value + 1); return value } })
  expect(() => mutation.get()).toThrow()
  expect(a.get()).toBe(1)
  let reentrant: { get(): number }
  reentrant = node({ dependsOn: {}, compute: () => reentrant.get() })
  expect(() => reentrant.get()).toThrow()
})

test('Object.is controls input no-op updates including NaN and signed zero', () => {
  const value = input(NaN)
  let calls = 0
  const result = node({ dependsOn: { value }, compute: ({ value }) => { calls++; return value } })
  expect(Number.isNaN(result.get())).toBe(true)
  value.set(NaN)
  result.get()
  expect(calls).toBe(1)
  value.set(0)
  expect(Object.is(result.get(), 0)).toBe(true)
  value.set(-0)
  expect(Object.is(result.get(), -0)).toBe(true)
  expect(calls).toBe(3)
})
