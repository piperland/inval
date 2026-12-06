# Changelog

## 0.2.0 (release candidate)

- Move the package namespace to `@piperland/inval` and repository to `piperland/inval`.
- Infer computed callback dependency values and result types.
- Track actual pending invalidation sources and relevant graph edges; `why()` now returns an explanation object.
- Reject disposal of nodes with live dependents and reject operations on disposed nodes. Dispose leaves first.
- Support nested synchronous batches and correct reads inside a batch. Batches are not transactions.
- Hide graph internals, use iterative traversal and evaluation, and reject invalid dependencies and graph operations during computation.
- Remove unsafe internal exports, the dedicated website, and the unsupported performance comparison.
- Require Node.js 22 or newer. Keep ESM, CommonJS and browser bundle builds with zero runtime dependencies.

See [migration](docs/MIGRATION.md) for breaking changes and [semantics](docs/SEMANTICS.md) for the contract.

## 0.1.0

Initial release under `@blu3ph4ntom/inval`.
