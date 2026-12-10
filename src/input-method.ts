/**
 * Whether a key belongs to an input method (Chinese, Japanese, Korean and others) rather than to the reader: its
 * keyCode is 229. Safari, which Obsidian runs in on iPhone and iPad, sends the key that ends a composition with
 * `isComposing` already false, so `isComposing` alone would take that Enter or Escape as the reader's own. keyCode is
 * deprecated, and there is nothing else that says this, so it is read here, in one place.
 */
export function inputMethodKey(event: KeyboardEvent): boolean {
    return (event as { keyCode?: number }).keyCode === 229;
}
