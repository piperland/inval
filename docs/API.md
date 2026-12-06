# API

All examples import from `@piperland/inval`. Nodes have stable generated `id` and `kind` properties. IDs identify nodes within the current runtime instance; they are not persistence keys.

- `input<T>(value)` creates a source. `get()` reads it; `set(value)` changes it using `Object.is`; `invalidate()` explicitly reports a mutation.
- `node({ dependsOn, compute })` creates a lazy computed node. `dependsOn` maps own enumerable string keys to live Inval nodes. The callback receives a null-prototype object with the corresponding values. Its result is inferred by TypeScript.
- Every node provides `get()`, `invalidate()`, `isDirty()`, `inspect()` and `dispose()`. Input nodes also provide `set(value)`. `inspect()` returns `id`, `kind`, `dirty`, `lastValue`, `computeCount`, `depCount` and `childCount`. `lastValue` is `undefined` before first computation or when that is the computed value.
- `batch(fn)` executes synchronous mutations and returns a `Set` of affected node handles. Nested batches and reads during a batch are supported. Mutations are not rolled back after an error.
- `why(node)` returns `{ dirty, initial, causes }`. Each cause has `source`, `kind`, `nodes` and `edges`. Edges are `[sourceId, targetId]` pairs; they represent all paths from the source to the inspected node without enumerating every path. A cause kind is `set` or `manual`. A clean node has no current causes; an initially dirty node has `initial: true`.
- `ancestors(node)` and `descendants(node)` include the supplied node. `graphSize(node)` counts its ancestors. `stats(nodes)` counts the union of upstream graphs. `toDot(nodes)` exports those graphs in Graphviz DOT format.

A disposed node rejects operations other than repeated `dispose()`. Disposal fails while live dependents exist. Callers must dispose leaves first. See [semantics](SEMANTICS.md) for equality, failure and batch details.
