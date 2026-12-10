// Types for lists.mjs, and for the two Bend value shapes every wrapper hands over: a list and an optional value.
// In compiled Bend a value is an object whose `$` names its constructor; its fields are the constructor's fields.

/** A Bend list: `Con` cells ending in `Nil`. */
export type List<T> = { readonly $: 'Con'; readonly head: T; readonly tail: List<T> } | { readonly $: 'Nil' };
/** A Bend `Maybe`: a value, or none. */
export type Maybe<T> = { readonly $: 'Some'; readonly value: T } | { readonly $: 'None' };

export function list<T>(values: readonly T[]): List<T>;
/** The items of a Bend list, in a new array. Throws for what is not a Bend list. */
export function array<T>(values: List<T>): T[];
