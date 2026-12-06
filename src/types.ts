export interface InspectInfo<T = unknown> {
  id: string
  kind: 'input' | 'computed'
  dirty: boolean
  lastValue: T | undefined
  computeCount: number
  depCount: number
  childCount: number
}

export interface InputNode<T = unknown> {
  readonly kind: 'input'
  readonly id: string
  get(): T
  set(value: T): void
  invalidate(): void
  isDirty(): boolean
  inspect(): InspectInfo<T>
  dispose(): void
}

export interface ComputedNode<T = unknown> {
  readonly kind: 'computed'
  readonly id: string
  get(): T
  invalidate(): void
  isDirty(): boolean
  inspect(): InspectInfo<T>
  dispose(): void
}

export type Node<T = unknown> = InputNode<T> | ComputedNode<T>
export type DependencyValues<D extends Record<string, Node>> = {
  [K in keyof D]: D[K] extends Node<infer T> ? T : never
}
export interface NodeOptions<T = unknown, D extends Record<string, Node> = Record<string, Node>> {
  dependsOn: D
  compute: (deps: DependencyValues<D>) => T
}
export interface InvalidationCause {
  source: string
  kind: 'set' | 'manual'
  nodes: string[]
  edges: [string, string][]
}
export interface Explanation {
  dirty: boolean
  initial: boolean
  causes: InvalidationCause[]
}
