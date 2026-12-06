# Architecture

Public handles are frozen objects; graph state is stored privately in a WeakMap. Each node stores its fixed parents and a set of children. A node can only depend on existing live nodes, so adding it cannot introduce a cycle. Dependency keys and the computation callback are captured at construction.

A changed input or manual invalidation queues a source and cause kind. The batch flush collects reachable nodes once, orders them by creation order, and propagates source IDs through the static DAG. Dirty nodes store only distinct pending source/kind pairs. `why` reconstructs the relevant subgraph from the declared edges. The representation is bounded by the number of nodes, edges and distinct currently pending source/kind pairs, though a graph with many sources and descendants can require substantial memory.

Reads evaluate dirty ancestors using an explicit stack. A computation commits its cache only after returning successfully. Graph methods reject access during a callback, enforcing the pure declared-dependency model where detectable. Leaf-first disposal removes links and clears cached values and callbacks. The state registry does not itself hold strong references to unreachable handles.

This design uses conservative invalidation: it does not compare computed results to suppress downstream work. Causal bookkeeping and graph construction are not free; consult the measured workloads in [BENCHMARKS.md](BENCHMARKS.md).
