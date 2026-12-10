// Types for reader.mjs.

/** A highlight ink, as stored in an annotation's `color` member. */
export type InkKey = 'yellow' | 'orange' | 'pink' | 'purple' | 'blue' | 'green';
/** The size a note is shown at on its page; "" where it is not shown. */
export type PageTextKey = 'small' | 'medium' | 'large';
/** A region of a page, in page units (hundredths of a percent); pages from 1. */
export interface PageRegion { page: number; x: number; y: number; w: number; h: number }
export type AreaWay = 'left' | 'right' | 'up' | 'down';
/** An entry of the annotation list. */
export interface ShelfRow { readonly id?: unknown; readonly section?: unknown; readonly color?: unknown; readonly quoted?: unknown }
/** A word a recogniser saw: how sure it is (0 to 100) and two opposite corners of its box, in page units. */
export interface SeenWord { readonly sure: number; readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number }

export function inkKey(value: unknown): InkKey;
export function inkShortcut(position: number): InkKey | null;
export function storedInk(json: string): InkKey;
export function recolorJson(json: string, color: unknown): string;

export function pageTextKey(value: unknown): PageTextKey | '';
export function storedPageText(json: string): PageTextKey | '';
export function pageTextJson(json: string, size: string | null): string;

export function tabs(rows: readonly ShelfRow[]): { annotations: string[]; notes: string[] };
export function arrange(rows: readonly ShelfRow[], colors?: readonly unknown[], grouped?: boolean): ({ header: string } | { card: string })[];

export function exportBlock(kind: unknown, title: unknown, quote: unknown, comment: unknown): string[];
export function exportTitle(value: unknown): string;
export function importBlock(kind: unknown, block: readonly string[]): string[] | null;

export const AREA_FULL: 10000, AREA_LEAST: 150;
export function areaFit(page: number, ax: number, ay: number, bx: number, by: number): PageRegion | null;
export function areaValid(area: unknown): boolean;
export function areaMove(area: PageRegion, way: string, by: number): PageRegion | null;
export function spanShift(full: number, start: number, size: number, by: number, later: boolean): number | null;
export function areaResize(area: PageRegion, way: string, by: number): PageRegion | null;

export function strokeHeld(wide: number, tall: number, x: number, y: number): [x: number, y: number] | null;
export function strokeThin(points: readonly number[], least: number): number[] | null;
export function strokeBox(points: readonly number[]): { left: number; top: number; right: number; bottom: number } | null;

export function bookTotal(lengths: readonly number[]): number | null;
export function bookPlace(lengths: readonly number[], at: number): { chapter: number; offset: number } | null;
export function bookBefore(lengths: readonly number[], chapter: number, offset: number): number | null;

export const SCAN_MOST: 20000, SCAN_BOXES: 1000, SCAN_SURE: 100;
export function scanWords(page: number, floor: number, seen: readonly SeenWord[], boxes?: readonly PageRegion[]): ({ index: number; sure: number } & PageRegion)[] | null;
