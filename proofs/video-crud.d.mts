// Types for video-crud.mjs.

/** A timestamped note of a video note, as read. */
export interface VideoBlock {
    kind: 'video';
    id: string;
    title: string;
    comment: string;
    timestamp: string;
    seconds: number;
    seekable: boolean;
    raw: string;
    start: number;
    end: number;
}
/** Something that could not be read; a problem block has its line (from 1) and text. */
export interface VideoDiagnostic { line?: number; message: string; raw?: string }

export function inspectVideoDocument(source: string): { blocks: VideoBlock[]; diagnostics: VideoDiagnostic[]; safe: boolean };
export function createVideoAnnotation(source: string, input: { id: string; title: string; comment: string; seconds: number }): string;
export function updateVideoAnnotation(source: string, key: string, expectedRaw: string, patch: { title?: string; comment?: string; seconds?: number }): string;
export function deleteVideoAnnotation(source: string, key: string, expectedRaw: string): string;
