import { test, expect } from 'bun:test'
import { input, node, batch, why } from '../src/index.js'

test('async callbacks are rejected before running their synchronous body', () => {
  let ran = false
  expect(() => batch(async () => { ran = true })).toThrow()
  expect(ran).toBe(false)
  expect(() => node({ dependsOn: {}, compute: async () => { ran = true; return 1 } })).toThrow()
  expect(ran).toBe(false)
})

test('manual and set causes accumulate without losing either', () => {
  const a = input(1)
  const b = node({ dependsOn: { a }, compute: ({ a }) => a * 2 })
  b.get()
  batch(() => { a.set(2); a.invalidate(); b.invalidate() })
  expect(why(b).causes.map(c => [c.source, c.kind])).toContainEqual([a.id, 'set'])
  expect(why(b).causes.map(c => [c.source, c.kind])).toContainEqual([a.id, 'manual'])
  expect(why(b).causes.map(c => [c.source, c.kind])).toContainEqual([b.id, 'manual'])
})

test('generator callbacks are rejected before invocation', () => {
  function* generator() { yield 1 }
  async function* asyncGenerator() { yield 1 }
  expect(() => node({ dependsOn: {}, compute: generator })).toThrow()
  expect(() => node({ dependsOn: {}, compute: asyncGenerator })).toThrow()
  expect(() => batch(generator)).toThrow()
  expect(() => batch(asyncGenerator)).toThrow()
})
