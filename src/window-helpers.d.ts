/**
 * Obsidian gives every window of its own, the pop-out ones included, its functions for making elements. Its typings
 * name them only as globals, which are the main window's. Called on an element's own window (`doc.win.createDiv()`),
 * they make the element in the document it is for.
 */
interface Window {
    createEl: typeof createEl;
    createDiv: typeof createDiv;
    createSpan: typeof createSpan;
    createSvg: typeof createSvg;
    createFragment: typeof createFragment;
}
