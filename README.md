# Inval

Incremental computation with explicit dependency graphs for TypeScript and JavaScript.

## Install

```sh
npm install @piperland/inval
```

## Example

```ts
import { input, node, batch, why } from '@piperland/inval'

const width = input(800)
const height = input(600)
const area = node({
  dependsOn: { width, height },
  compute: ({ width, height }) => width * height,
})

area.get() // 480000; computed lazily and cached
batch(() => {
  width.set(1000)
  height.set(500)
})
why(area).causes.map(cause => cause.source) // IDs of width and height
area.get() // 500000
```

## Why explicit dependencies?

For computations with shared, slowly changing inputs, a dependency graph can avoid repeating unaffected work. Inval makes edges explicit at construction. It can explain which inputs or manual invalidations made a cached result dirty, including paths through shared intermediate nodes. Direct calculation is often simpler and faster for inexpensive work.

## Core concepts

An `input(value)` holds a value that callers can change with `set`. A `node({ dependsOn, compute })` is a synchronous, lazy cached calculation. Dependency names determine the properties passed to `compute`; TypeScript infers their values. `set` compares using `Object.is`, and changes conservatively invalidate downstream computations. Call `invalidate()` to signal an in-place mutation or force recomputation.

`batch(fn)` groups synchronous mutations and returns the affected nodes. Reads inside a batch see earlier mutations. Batches can nest and are not transactions: changes made before an exception remain. `why(node)` describes current pending causes as source IDs and graph edges. `inspect()`, `ancestors()`, `descendants()`, `graphSize()`, `stats()` and `toDot()` inspect the graph. Dispose dependents before their dependencies; using a disposed node throws.

See [API](docs/API.md), [semantics](docs/SEMANTICS.md), [architecture](docs/ARCHITECTURE.md), [migration](docs/MIGRATION.md), and [benchmarks](docs/BENCHMARKS.md).

## Examples

Run `node examples/graph.mjs`, `node examples/spreadsheet.mjs` or `node examples/dashboard.mjs` after `npm run build`. These examples cover formulas and independent derived metrics; Inval does not perform DOM measurement, rendering, or scheduling.

## Comparison and performance

Preact Signals and Alien Signals automatically track dependencies and offer lazy computed values and batching. MobX provides automatic tracking, configurable equality and a broader state-management ecosystem. Reselect also supports explicit dependencies. Inval's choice is a small, fixed graph with causal inspection; graph construction and diagnostics have costs. See [competitive research](docs/COMPETITORS.md) and [benchmark methodology and results](docs/BENCHMARKS.md). Results are workload-specific, not a universal speed claim.

## Limitations

Computations and batches are synchronous. Computations must be pure and use their declared arguments; dynamic dependencies, effects, asynchronous execution and scheduling are not supported. In-place object changes require `invalidate()`. Computed equality does not stop downstream invalidation. The engine retains graph connections until nodes are disposed or the entire graph becomes unreachable. Use leaf-first disposal when explicit cleanup is needed.

## License

[MIT](LICENSE).

