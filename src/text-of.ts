/**
 * What `String(value)` makes of a value that is not typed: a string, a number
 * or a date from a note's properties, or anything else a hand-edited note
 * holds. An object says itself through its own `toString`, as `String` has it do.
 */
export function textOf(value: unknown): string {
    if ((typeof value === 'object' && value !== null) || typeof value === 'function')
        return (value as { toString(): string }).toString();
    return String(value);
}
