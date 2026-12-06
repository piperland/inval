import { input, node, type Node } from '../src/index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Assert<T extends true> = T
type IsAny<T> = 0 extends 1 & T ? true : false

const count = input(2)
const text = input<string | undefined>(undefined)
const entries = input<readonly string[]>(['a', 'b'])
const object = input<{ readonly enabled: boolean }>({ enabled: true })
const nullable = input<number | null>(null)
const literal = input<'on' | 'off'>('on')
const mixed = node({
  dependsOn: { count, text, entries, object, nullable, literal },
  compute: values => {
    type _CountIsNumber = Assert<Equal<typeof values.count, number>>
    type _TextIsOptional = Assert<Equal<typeof values.text, string | undefined>>
    type _EntriesAreReadonly = Assert<Equal<typeof values.entries, readonly string[]>>
    type _ObjectIsReadonly = Assert<Equal<typeof values.object, { readonly enabled: boolean }>>
    type _Nullable = Assert<Equal<typeof values.nullable, number | null>>
    type _Literal = Assert<Equal<typeof values.literal, 'on' | 'off'>>
    type _NotAny = Assert<Equal<IsAny<typeof values.count>, false>>
    // @ts-expect-error readonly array cannot be mutated
    values.entries.push('c')
    // @ts-expect-error number is not a string
    values.count.toUpperCase()
    // @ts-expect-error dependency object value is readonly
    values.object.enabled = false
    return values.text?.repeat(values.count) ?? values.entries.join('')
  },
})
const result: string = mixed.get()
const nested = node({ dependsOn: { mixed }, compute: ({ mixed }) => mixed.length })
type _NestedResult = Assert<Equal<ReturnType<typeof nested.get>, number>>
const empty = node({ dependsOn: {}, compute: () => 123 })
type _EmptyResult = Assert<Equal<ReturnType<typeof empty.get>, number>>

function pair<T>(value: Node<T>) {
  return node({ dependsOn: { value }, compute: ({ value }) => [value, value] as readonly [T, T] })
}
const generic = pair(count)
type _GenericResult = Assert<Equal<ReturnType<typeof generic.get>, readonly [number, number]>>
// @ts-expect-error dependencies must be Inval nodes
node({ dependsOn: { invalid: 12 }, compute: () => 0 })
// @ts-expect-error computed string result is not a number
const wrong: number = mixed.get()
void [result, wrong]
