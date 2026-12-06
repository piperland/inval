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

Windows 11 x64; Intel Core i5-11260H; 8,307,642,368 bytes RAM; Node v24.14.1; Preact Signals core 1.14.5; Alien Signals 3.2.1. Inval core was commit `bd22d7679ef2455facaccaf00c2df0488375e9c9`, with `src/core.ts` Git blob `d21588e0ba4f2a0e43ce7a7dc963e4c0057a424c` verified before and after execution. The graph engine may change in later commits. Measured on a shared workstation; fluctuations and large standard deviations matter.

| Case | Direct | Manual memo | Inval | Preact | Alien |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cached dashboard reads | 16.474 ± 5.468 | 3.489 ± 0.907 | 8.724 ± 2.686 | 4.462 ± 1.652 | 1.867 ± 0.541 |
| Chain update and read | 22.038 ± 3.339 | 45.907 ± 6.716 | 690.429 ± 80.070 | 43.235 ± 9.674 | 37.349 ± 13.177 |
| Sparse dashboard update | 8.999 ± 2.290 | 3.909 ± 0.944 | 26.990 ± 5.186 | 10.475 ± 3.026 | 5.991 ± 2.289 |
| Dense dashboard updates | 16.314 ± 9.320 | 48.985 ± 13.236 | 560.686 ± 104.505 | 46.873 ± 8.837 | 55.193 ± 18.588 |
| Wide fan-out | 24.648 ± 11.492 | 39.915 ± 17.423 | 517.522 ± 84.367 | 43.686 ± 7.118 | 33.778 ± 2.560 |
| Wide fan-in | 9.794 ± 1.007 | 14.774 ± 4.027 | 56.015 ± 4.452 | 12.455 ± 1.533 | 8.061 ± 0.878 |
| Diamond | 6.453 ± 0.229 | 12.690 ± 3.976 | 93.212 ± 9.663 | 12.532 ± 1.436 | 7.608 ± 1.708 |
| Shared dependency batch | 15.726 ± 2.717 | 33.398 ± 5.395 | 211.958 ± 32.961 | 29.017 ± 2.085 | 15.026 ± 3.589 |
| Dashboard graph construction | 18.180 ± 18.139 | 42.440 ± 8.427 | 852.452 ± 287.470 | 40.071 ± 65.096 | 89.053 ± 193.334 |

Approximate retained heap per initialized dashboard graph was 11,667 bytes direct, 26,233 bytes manual memo, 81,988 bytes Inval, 30,345 bytes Preact, 30,985 bytes Alien. For the separate Inval-only 32-node graph, `why` averaged 45.358 ± 9.349 µs, `ancestors` 8.186 ± 1.510 µs, `stats` 8.846 ± 2.189 µs, and leaf-first disposal 79.517 ± 48.134 µs per graph. Disposal has high variance in this sample.

Inval's cached dashboard read was faster than the direct recomputation in this sample, while the other cached approaches were faster still. Direct recomputation won or was competitive in several mutation cases because the formulas are cheap; Inval was slower on every measured update case and used more retained heap in this sample. These results do not isolate the cost of causal tracing from other implementation choices. Test with representative application computations before making a performance decision. The historical approximately 10× claim came from unequal workloads and has been removed.


## Causal bookkeeping stress

The following separate stress test exercises a many-source, shared-intermediate, many-output graph:

```sh
node node_modules/esbuild/bin/esbuild bench/cause-memory.ts --bundle --platform=node --format=esm --outfile=.agent/cause-memory.mjs
node --expose-gc .agent/cause-memory.mjs
```

On the same Windows and Node environment, 1,000 inputs fed one shared computed node feeding 1,000 outputs (2,001 nodes, 2,000 edges). After initializing all outputs, the script changed all inputs in one batch and checked the first output's 1,000 causes and the final output's value. The source graph contains 1,001,000 possible source/computed pairs. Forced-GC `heapUsed` was 6,263,528 bytes before and 26,822,728 after: a 20,559,200-byte process heap increase in this single run. The batch took 376.208 ms on a loaded workstation. This difference includes engine and runtime allocations, not just cause sets; V8 heap measurements and timing vary, and it is not a leak measurement.

Inval currently retains distinct pending causes per dirty computed node. A graph can have a sparse edge count but quadratically many distinct source/target cause pairs, as this example shows. Avoid relying on a fixed memory bound based only on node or edge count; measure this shape at application scale. `CAUSE_N` changes the input and output count.
