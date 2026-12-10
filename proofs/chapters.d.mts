// Types for chapters.mjs.

/** What a piece of a book does: opens a chapter, waits for the next one, or follows the one before. */
export type PieceKind = 'opens' | 'waits' | 'follows';
/** A chapter, by the pieces' positions in the row: those before its opening piece, that piece, those after. */
export interface GatheredChapter { lead: number[]; open: number; tail: number[] }

/** The row gathered into chapters; `loose` holds every piece of a row in which nothing opens. Null for what is not such a row. */
export function gatherChapters(kinds: readonly unknown[]): { chapters: GatheredChapter[]; loose: number[] } | null;
