# Qualification

CI runs the test suite and source/type checks on Linux, Windows and macOS across the declared Node.js versions. It builds the package and installs its tarball into a separate consumer for ESM, CommonJS and TypeScript checks. Chromium executes the IIFE bundle on Linux. The V8 coverage job measures statements and branches separately; branch gaps must be reviewed, not filled with meaningless assertions. Benchmarks run separately from CI thresholds.

The test suite includes fixed-seed randomized DAG comparisons against an independent full-recomputation evaluator. Failures include the seed, graph and operation history. Focused tests cover invalidation causes, batches, errors, lifecycle, type inference and large graphs. These tests provide evidence for exercised cases, not a proof of behavior under every workload or unlimited resource usage.

See the [Actions runs](https://github.com/piperland/inval/actions) for actual CI status and [benchmark report](BENCHMARKS.md) for the measured environment and results. Release qualification must be checked on the exact release commit. Public npm installation and registry metadata can only be verified after authorized publication.
