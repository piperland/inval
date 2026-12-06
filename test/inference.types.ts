import { input, node } from '../src/index.js'

const width = input(800)
const height = input(600)
const area = node({ dependsOn: { width, height }, compute: ({ width, height }) => width * height })
const result: number = area.get()
const label = input<string | undefined>(undefined)
const mixed = node({ dependsOn: { area, label }, compute: ({ area, label }) => label?.repeat(area) ?? '' })
const text: string = mixed.get()
node({ dependsOn: { width }, compute: ({ width }) => {
  // @ts-expect-error numbers have no toUpperCase
  return width.toUpperCase()
} })
// @ts-expect-error dependency must be a node
node({ dependsOn: { bad: 42 }, compute: () => 0 })
void result
void text
