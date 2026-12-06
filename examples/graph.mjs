import assert from 'node:assert/strict'
import { input, node, ancestors, why } from '../dist/index.js'

const temperature = input(20)
const humidity = input(50)
const fahrenheit = node({ dependsOn: { temperature }, compute: ({ temperature }) => temperature * 9 / 5 + 32 })
const label = node({ dependsOn: { fahrenheit, humidity }, compute: ({ fahrenheit, humidity }) => `${fahrenheit} F, ${humidity}% humidity` })
assert.equal(label.get(), '68 F, 50% humidity')
humidity.set(60)
assert.equal(fahrenheit.isDirty(), false)
assert.deepEqual(why(label).causes.map(c => c.source), [humidity.id])
assert.equal(ancestors(label).length, 4)
console.log(label.get())
