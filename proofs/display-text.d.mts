// Types for display-text.mjs. Each takes any value and reads it as text (`null` and `undefined` as none).
export function displayText(text: unknown): string;
export function squashed(text: unknown): string;
export function shownPassage(exact: unknown, shown: unknown): string;
export function readDisplayText(text: unknown): string;
