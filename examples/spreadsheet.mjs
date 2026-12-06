import assert from 'node:assert/strict'
import { input, node, batch, why } from '../dist/index.js'

const price = input(12)
const quantity = input(3)
const taxRate = input(0.1)
const subtotal = node({ dependsOn: { price, quantity }, compute: ({ price, quantity }) => price * quantity })
const total = node({ dependsOn: { subtotal, taxRate }, compute: ({ subtotal, taxRate }) => subtotal * (1 + taxRate) })
assert.equal(total.get(), 39.6)
batch(() => { price.set(15); quantity.set(2) })
assert.deepEqual(new Set(why(total).causes.map(c => c.source)), new Set([price.id, quantity.id]))
assert.equal(total.get(), 33)
console.log('total:', total.get())
