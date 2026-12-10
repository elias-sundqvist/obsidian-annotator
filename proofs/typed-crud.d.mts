// Types for typed-crud.mjs.
import type { StoredAnnotation, WriteResponse, LoadedAnnotation } from './typed-annotations.mjs';

/** How the visible line is written: each part on unless it is given as false. */
export interface WriteSettings {
    readonly includePrefix?: boolean;
    readonly includePostfix?: boolean;
    readonly highlightHighlightedText?: boolean;
}
/** A note with an annotation written into it, and what was written. */
export interface TypedWrite { source: string; response: WriteResponse; stored: StoredAnnotation; id: string }

/** Write a client's annotation payload as a new block (or over the block of its ID). `shown` is the passage as the reader shows it. */
export function createTypedAnnotation(source: string, payload: unknown, freshId: string, settings?: WriteSettings, shown?: string | null): TypedWrite;
export function updateTypedAnnotation(source: string, pathId: string, payload: unknown, freshId: string, settings?: WriteSettings): TypedWrite;
export function readTypedAnnotation(source: string, id: string): LoadedAnnotation | null;
export function deleteTypedAnnotation(source: string, id: string): { source: string; response: { $: 'DeleteResponse'; id: string; deleted: boolean } };
