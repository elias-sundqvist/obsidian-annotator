// Types for citations.mjs. Every string the caller compares is handed over as a whole number (0 for none).

export const MOST: 5000;
/** A token of a bracket's inside: a number, a label, a dash or a separator; anything else refuses the bracket. */
export type BracketToken = { readonly num: number } | { readonly label: number } | 'dash' | 'sep';
/** What a citation's own text says: a label, a bare label, or a first author, the others and a year. */
export type ItemKey = { readonly label: number } | { readonly bare: number } | { readonly first: number; readonly others: readonly number[]; readonly year?: number };
/** What an entry of a reference list says of itself. */
export interface EntryTraits { readonly label?: number; readonly first?: number; readonly others?: readonly number[]; readonly years?: readonly number[] }
export interface EntryKey extends EntryTraits { readonly id: number }
export type Verdict = { named: number } | { conflict: [number, number] } | { several: number[] } | { none: true };
/** What a reference note says of its work. */
export interface WorkKey { readonly doi?: number; readonly cut?: boolean; readonly title?: number; readonly long?: boolean; readonly year?: number; readonly first?: number }

export function bracketItems(tokens: readonly unknown[]): number[] | null;
export function fits(what: ItemKey, key: EntryTraits): boolean;
export function decideItem(what: ItemKey, entries: readonly EntryKey[], link?: number | null, trusted?: boolean): Verdict;
export function linksTrusted(agree: number, disagree: number): boolean;
export function listFor(page: number, lists: readonly { readonly start: number; readonly end: number }[]): number | null;
export function labelSequence(labels: readonly number[]): { complete: true } | { missing: number[] } | { wrong: true };
export function splitEntries(starts: readonly boolean[]): { lead: number; entries: number[][] };
export function pageWorks(ids: readonly number[]): { id: number; count: number }[];
export function noteName(words: unknown): string;
export function sameWork(a: WorkKey, b: WorkKey): boolean;
export function addSource(sources: readonly number[], source: number): number[];
