# Qualification

CI runs the test suite and source/type checks on Linux, Windows and macOS across the declared Node.js versions. It builds the package and installs its tarball into a separate consumer for ESM, CommonJS and TypeScript checks. Chromium executes the IIFE bundle on Linux. The V8 coverage job measures statements and branches separately; branch gaps must be reviewed, not filled with meaningless assertions. Benchmarks run separately from CI thresholds.

The test suite includes fixed-seed randomized DAG comparisons against an independent full-recomputation evaluator. Failures include the seed, graph and operation history. Focused tests cover invalidation causes, batches, errors, lifecycle, type inference and large graphs. These tests provide evidence for exercised cases, not a proof of behavior under every workload or unlimited resource usage.

See the [Actions runs](https://github.com/piperland/inval/actions) for actual CI status and [benchmark report](BENCHMARKS.md) for the measured environment and results. Release qualification must be checked on the exact release commit. Public npm installation and registry metadata can only be verified after authorized publication.

## Native evidence

On Windows 11 x64 with Node 24.14.1 and Bun 1.4.2, the V8-instrumented run passed 108 tests and measured 98.4% core statement coverage (246/250) and 96.55% branch coverage (84/87). The remaining branches are defensive paths for an unreachable propagation event, a cycle in the fixed graph, and a missing causal ancestor after lifecycle validation. An opt-in `node --expose-gc test/memory.consumer.mjs` run observed reclamation of cached input and computed payloads and a disposed child while their handles or parent stayed reachable. Garbage collection timing is nondeterministic, so this probe is not a CI threshold.

The randomized evaluator uses seeds 1, 17, 42, 91, 1337, 4096, 65537, 305419896, 3735928559 and 4294967295, with 200 operations per seed. The native package checks exercise the packed artifact; the final Actions run and package integrity must be verified independently for the release commit.
