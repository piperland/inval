# Benchmarks

The benchmark compares equivalent declared graph shapes, inputs, mutation sequences and output reads. It tests direct recursive recomputation, a hand-written dirty-cache implementation, Inval, the actual `@preact/signals-core` package and the actual `alien-signals` package. The hand-written cache deduplicates shared downstream traversal in batches. These alternatives have different semantics and features; for example, signals track dependencies dynamically and Inval records invalidation causes. The benchmark does not claim that any implementation wins in every application.

Run `npm ci` then `npm run bench:fair`. To reproduce the Node run below, bundle the TypeScript harness and source with the pinned esbuild, keep the competitor packages external, then run with explicit garbage collection:

```sh
node node_modules/esbuild/bin/esbuild bench/fair.ts --bundle --platform=node --format=esm --packages=external --outfile=.agent/fair-benchmark.mjs
node --expose-gc .agent/fair-benchmark.mjs
```

Create `.agent/` first if needed. `BENCH_ITERATIONS`, `BENCH_WARMUP`, and `BENCH_TRIALS` override the defaults. The Node command is useful for a Node measurement; the npm script uses Bun. Neither result establishes browser performance.

The harness builds fresh graphs per trial. Each case warms up 100 operations and times 300 operations, repeated in seven trials. Tables report mean and population standard deviation in microseconds per operation. Graph construction is measured separately. Every case checks each output at every mutation step against a separate iterative evaluator before timing; timed operations also check a checksum. The evaluator recomputes from input values and does not use any tested cache. This is a correctness check for these generated cases, not a substitute for the randomized correctness suite.

Shapes: a 100-node chain; 60-way fan-out and fan-in; a 12-branch diamond; and a dashboard of 24 independent input, tax and total calculations. Sparse and dense dashboard tests change one or all inputs, respectively, and read all outputs. The batched fan-in changes 60 inputs before reading the one shared dependent. All tests use numeric values and synchronous computations. The formulas are intentionally small, so framework and graph bookkeeping can dominate. Dynamic dependency changes, asynchronous work, renderer effects and network activity are outside the benchmark.

Construction does not force an initial read. This is deliberately reported separately: Inval establishes its static graph at construction, whereas automatically tracked libraries may establish dependency links on a later read. Explicit disposal and introspection have no matching operations in every alternative, so they are measured only for Inval rather than presented as competitive ratios. The retained-heap figures force collection around 500 initialized graphs and divide the heap difference by graph count; they are rough, single-process V8 heap snapshots, include the benchmark's adapter closures, and are not allocation rates or a leak test.

## Measured sample

Windows 11 x64; Intel Core i5-11260H; 8,307,642,368 bytes RAM; Node v24.14.1; Preact Signals core 1.14.5; Alien Signals 3.2.1. Inval core was commit `cbebdfa0e527b34817382d6df2f16020352013d1`, with `src/core.ts` Git blob `5f8dfd175091551fad26f5816c6a197a5776bfa4` verified before and after execution. The graph engine may change in later commits. Measured on a shared workstation; fluctuations and large standard deviations matter.

| Case | Direct | Manual memo | Inval | Preact | Alien |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cached dashboard reads | 4.693 ± 1.902 | 1.020 ± 0.216 | 1.877 ± 1.108 | 1.687 ± 0.620 | 0.432 ± 0.102 |
| Chain update and read | 4.442 ± 0.835 | 9.310 ± 0.255 | 121.832 ± 10.800 | 10.070 ± 1.541 | 9.698 ± 2.288 |
| Sparse dashboard update | 1.992 ± 0.241 | 1.079 ± 0.357 | 9.751 ± 2.147 | 4.214 ± 0.940 | 1.318 ± 0.221 |
| Dense dashboard updates | 3.909 ± 0.697 | 11.947 ± 3.620 | 110.869 ± 24.934 | 9.458 ± 3.152 | 9.011 ± 1.408 |
| Wide fan-out | 3.126 ± 0.432 | 5.377 ± 0.719 | 108.362 ± 25.001 | 10.838 ± 2.117 | 6.355 ± 1.006 |
| Wide fan-in | 1.939 ± 0.222 | 2.844 ± 0.603 | 10.594 ± 0.948 | 2.793 ± 0.359 | 1.928 ± 0.238 |
| Diamond | 1.146 ± 0.106 | 3.803 ± 2.024 | 18.206 ± 1.489 | 2.516 ± 0.633 | 2.344 ± 0.161 |
| Shared dependency batch | 5.480 ± 1.305 | 8.728 ± 2.886 | 51.364 ± 16.493 | 9.515 ± 8.824 | 3.439 ± 0.828 |
| Dashboard graph construction | 2.475 ± 0.541 | 12.143 ± 8.591 | 257.164 ± 120.332 | 34.005 ± 70.946 | 4.061 ± 0.752 |

Approximate retained heap per initialized dashboard graph was 11,689 bytes direct, 26,249 manual memo, 81,944 Inval, 30,643 Preact and 30,879 Alien. For the separate Inval-only 32-node graph, `why` averaged 16.128 ± 2.899 µs, `ancestors` 2.802 ± 0.877 µs, `stats` 3.297 ± 0.589 µs, and leaf-first disposal 27.988 ± 23.233 µs per graph. Disposal has high variance in this sample.

Inval's cached dashboard read was faster than the direct recomputation in this sample, while the other cached approaches were faster still. Direct recomputation won or was competitive in several mutation cases because the formulas are cheap; Inval was slower on every measured update case and used more retained heap in this sample. These results do not isolate the cost of causal tracing from other implementation choices. Test with representative application computations before making a performance decision. The historical approximately 10× claim came from unequal workloads and has been removed.
