// Types for bridge.mjs: the values of recognizer.bend, crud.bend, document.bend and segments.bend it hands over,
// and what it builds from them.
import type { List, Maybe } from './lists.mjs';
import type { NativeJson } from './typed-annotations.mjs';

// ── recognizer.bend ────────────────────────────────────────────────────────
/** The fields of an annotation block as the recognizer read them; a field the block leaves out is `None`. */
export interface LegacyFields {
    readonly $: 'Legacy';
    readonly json: string;
    readonly display: List<string>;
    readonly link: Maybe<string>;
    readonly comment: Maybe<List<string>>;
    readonly tags: Maybe<string>;
}
export type Part =
    | { readonly $: 'RawPart'; readonly raw: string }
    | { readonly $: 'AnnotationPart'; readonly id: string; readonly raw: string; readonly fields: LegacyFields; readonly line: number }
    | { readonly $: 'CandidateError'; readonly raw: string; readonly message: string; readonly line: number };
export type Mode =
    | { readonly $: 'Neutral' } | { readonly $: 'AfterAnnotation' }
    | { readonly $: 'Opening'; readonly raw: string; readonly line: number }
    | { readonly $: 'Candidate'; readonly raw: string; readonly reversed: List<string>; readonly line: number; readonly formatted: boolean }
    | { readonly $: 'Fence'; readonly char: string; readonly size: number; readonly quoted: boolean }
    | { readonly $: 'HtmlComment' } | { readonly $: 'ObsidianComment' } | { readonly $: 'Frontmatter' } | { readonly $: 'OpaqueHtml' } | { readonly $: 'ListBody' };
export interface ScanState { readonly $: 'ScanState'; readonly mode: Mode; readonly reversed: List<Part>; readonly line: number }
export interface Scan { readonly $: 'Scan'; readonly parts: List<Part>; readonly closed: boolean }

// ── crud.bend and document.bend ────────────────────────────────────────────
/** A stretch of a note as the positional operations keep it: plain text, or one annotation's lines. */
export type Segment =
    | { readonly $: 'Raw'; readonly text: string }
    | { readonly $: 'Annotation'; readonly id: string; readonly lines: List<string> };
/** A line of the note and the character that ends it, if one does. */
export interface Line { readonly $: 'Line'; readonly body: string; readonly ending: Maybe<string> }
export type Receipt =
    | { readonly $: 'Created'; readonly index: number }
    | { readonly $: 'Updated'; readonly index: number; readonly original: Segment }
    | { readonly $: 'Deleted'; readonly index: number; readonly original: Segment }
    | { readonly $: 'Unchanged' };

// ── segments.bend ──────────────────────────────────────────────────────────
/** A stretch of a note as Bend scanned it: the first of a note or a later one. Only what Bend made is accepted back. */
export interface Stretch {
    readonly $: 'First' | 'Later';
    readonly text: string;
    readonly state: ScanState;
    readonly ends: Maybe<unknown>;
}

// ── What this module builds ────────────────────────────────────────────────
/** An annotation block's visible syntax. */
export interface BlockSyntax {
    readonly $: 'Block';
    readonly json: string;
    readonly display: string;
    readonly link: string;
    readonly comment: List<string>;
    readonly tags: string;
}
/** An annotation block of a note, frozen. */
export interface Block {
    readonly id: string;
    readonly syntax: BlockSyntax;
    /** Its annotation-json, parsed: always an object. */
    readonly json: { readonly [key: string]: NativeJson };
    readonly raw: string;
    readonly segmentIndex: number;
    /** Where its text starts and ends in the note. */
    readonly start: number;
    readonly end: number;
    readonly eol: string;
    readonly ending: string;
    readonly presence: { readonly link: boolean; readonly comment: boolean; readonly tags: boolean };
    readonly fields: LegacyFields;
}
/** Something that could not be read, and its line (from 1). */
export interface Diagnostic { readonly line: number; readonly message: string }
/** A note, read. Frozen, and shared by every caller that asks about the same text. */
export interface InspectedDocument {
    readonly tree: List<Line>;
    readonly segments: List<Segment>;
    readonly blocks: readonly Block[];
    readonly diagnostics: readonly Diagnostic[];
    readonly recognized: Scan;
}
/** The changes `updateAnnotation` and `cycleAnnotation` take: any of a block's visible fields. */
export interface BlockPatch {
    readonly json?: string;
    readonly display?: string;
    readonly link?: string;
    readonly comment?: readonly string[];
    readonly tags?: string;
}
export interface CrudSession {
    readonly segments: List<Segment>;
    readonly receipts: readonly { readonly core: Receipt; readonly boundaryIndex: number | null; readonly suffixRestore: { readonly index: number; readonly text: string } | null }[];
}
export type CrudRequest =
    | { readonly kind: 'create'; readonly id: string; readonly fields?: BlockPatch }
    | { readonly kind: 'read'; readonly id: string }
    | { readonly kind: 'update'; readonly id: string; readonly patch?: BlockPatch }
    | { readonly kind: 'delete'; readonly id: string };
export interface ReadBlock { readonly id: string; readonly syntax: BlockSyntax; readonly json: Block['json']; readonly raw: string }

/** The bridge's counters, and its two switches (both on as shipped). */
export const inspections: { whole: number; windowed: number; operated: number; windows: boolean; operations: boolean };

export function toList<T>(items: readonly T[]): List<T>;
export function fromList<T>(list: List<T>): T[];
export function forgetInspections(): void;
export function inspectDocument(source: string): InspectedDocument;
export function inspectSource(source: string): InspectedDocument;
export function inspectPieces(source: string, pieces: readonly string[]): InspectedDocument | null;
export function segmentFor(text: string, first: boolean): Stretch | null;
export function inspectSegments(source: string, segments: readonly Stretch[]): InspectedDocument | null;
export function segmentsOf(result: InspectedDocument): readonly Stretch[] | undefined;
/** The note read, or an error when anything in it cannot be read safely. */
export function parseDocument(source: string): InspectedDocument;
export function printDocument(document: InspectedDocument): string;
export function normalizeBoundary(source: string): string;
export function cycleAnnotation(source: string, id: string, fields?: BlockPatch): string;
export function openCrudSession(source: string): CrudSession;
export function sessionText(session: CrudSession): string;
export function applyCrud(session: CrudSession, request: CrudRequest): { session: CrudSession; value: ReadBlock | null };
export function undoCrud(session: CrudSession): CrudSession;
export function createAnnotation(source: string, id: string, fields?: BlockPatch): string;
export function readAnnotation(source: string, id: string): ReadBlock | null;
export function updateAnnotation(source: string, id: string, patch: BlockPatch): string;
export function deleteAnnotation(source: string, id: string): string;
