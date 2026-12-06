import { expect, test } from 'bun:test'
import { ancestors, descendants, graphSize, input, node, stats, toDot, type Node } from '../src/index.js'

test('a deep chain supports construction, evaluation, traversal and disposal', () => {
  const depth = 6000
  const source = input(0)
  const chain: Node<number>[] = [source]
  for (let i = 0; i < depth; i++) {
    const previous = chain[chain.length - 1]!
    chain.push(node({ dependsOn: { previous }, compute: ({ previous }) => previous + 1 }))
  }
  const leaf = chain[depth]!
  expect(leaf.get()).toBe(depth)
  source.set(2)
  expect(leaf.get()).toBe(depth + 2)
  expect(ancestors(leaf).length).toBe(depth + 1)
  expect(descendants(source).length).toBe(depth + 1)
  expect(graphSize(leaf)).toBe(depth + 1)
  expect(stats([leaf]).nodeCount).toBe(depth + 1)
  expect(toDot([leaf])).toContain(source.id)
  // Passing every handle is common for a graph export. Shared ancestors must
  // still be counted once, and the DOT output must contain each edge once.
  expect(stats(chain)).toEqual({ nodeCount: depth + 1, inputCount: 1, computedCount: depth, edgeCount: depth, totalComputeCalls: depth * 2 })
  expect(toDot(chain).split('\n').filter(line => line.includes(' -> ')).length).toBe(depth)
  for (let i = depth; i >= 0; i--) chain[i]!.dispose()
}, 30000)
