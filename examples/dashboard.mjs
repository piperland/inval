import assert from 'node:assert/strict'
import { input, node } from '../dist/index.js'

const orders = input([10, 20, 30])
const visits = input(100)
const revenue = node({ dependsOn: { orders }, compute: ({ orders }) => orders.reduce((a, b) => a + b, 0) })
const conversion = node({ dependsOn: { orders, visits }, compute: ({ orders, visits }) => orders.length / visits })
assert.equal(revenue.get(), 60)
assert.equal(conversion.get(), 0.03)
visits.set(150)
assert.equal(revenue.isDirty(), false)
assert.equal(conversion.get(), 0.02)
console.log('revenue:', revenue.get(), 'conversion:', conversion.get())
