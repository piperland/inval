# Migrating from 0.1.x

Install `@piperland/inval` and change imports from `@blu3ph4ntom/inval`. The previous package remains a separate distribution. Do not assume the new package is available until it is published.

Version 0.2 changes the contract:

- `why()` returns an explanation object containing current causes and graph edges, rather than an array of IDs. A cause records an actual input change or manual invalidation; clean unrelated inputs are excluded.
- Disposing a node with live dependents throws. Dispose dependents first. Disposed nodes cannot be read or mutated; repeated disposal is safe.
- Batches can nest, are synchronous and are not transactions. Reads see earlier mutations. The returned set includes affected nodes, even if subsequently read in the batch.
- Computation callbacks must be pure and synchronous, using declared values. Node reads and graph mutations during computation are rejected. Async callbacks and promise results are unsupported.
- Computation argument objects have a null prototype. Use `Object.hasOwn(values, key)` rather than an inherited `hasOwnProperty` method.
- Internal underscore fields, `resetIdCounter`, `checkForCycles` and `InvalCycleError` are no longer public. Use `inspect` and graph inspection functions. Static graph construction only accepts live Inval dependencies.
- Node.js 22 or newer is supported. Browser bundles and CommonJS are included; see the qualification document for actual test evidence.

Inval conservatively propagates invalidation without comparing computed outputs. For mutable objects, replace the reference or call `invalidate()` after changing it.
