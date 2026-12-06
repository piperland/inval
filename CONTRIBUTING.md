# Contributing

Use Node.js 22 or newer and Bun 1.4.2. Clone `https://github.com/piperland/inval` and run `npm ci`.

```sh
npm run typecheck
npm run test:types
npm test
npm run build
npm run test:package
npm run bench:fair
```

For browser qualification, install Playwright Chromium and run `npm run test:browser`. The package consumer checks install a tarball into an isolated temporary project. Benchmarks are measurements, not CI pass/fail speed thresholds. Run examples after the build.

Keep runtime dependencies at zero. Add regression tests for behavior changes, preserve reproducible seeds for randomized tests, and explain measured tradeoffs. Follow [semantics](docs/SEMANTICS.md) and update the migration guide for breaking changes.
