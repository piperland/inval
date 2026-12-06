import { expect, test } from 'bun:test'
import { input, node } from '../src/index.js'

test('dependency keys cannot alter the callback argument prototype', () => {
  const value = input(7)
  const deps = Object.create(null) as Record<string, typeof value>
  deps.__proto__ = value
  deps.constructor = value
  const computed = node({
    dependsOn: deps,
    compute: args => [Object.getPrototypeOf(args), Object.hasOwn(args, '__proto__'), args.__proto__, args.constructor],
  })
  expect(computed.get()).toEqual([null, true, 7, 7])
})
