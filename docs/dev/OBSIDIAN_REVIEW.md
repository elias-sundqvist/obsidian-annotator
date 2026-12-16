# Obsidian's community review, 0.3.10

Obsidian's automated review failed every release from 0.3.4 to 0.3.9, so
Annotator was dropped from the community directory. This is what each finding
became.

`npm run lint` reports what the review's "Review branch" page reports, so a
release that would be flagged is seen first. It runs three things:

- `eslint.config.mjs`: the repo's own rules and the plugin's newest release.
- `eslint.review.config.mjs`: the rules of eslint-plugin-obsidianmd 0.4.2, the
  version whose findings match the review's line for line (checked against its
  list for ee1ae3b, 102 of 102 for prefer-create-el). Three rules are off there
  because the review does not report them.
- `stylelint.config.mjs`: stylelint-config-obsidianmd's rules as they are, but a
  `!important` is an error, and any warning fails the lint. A clean lint is a
  clean review. `no-descending-specificity` is off; the review does not report
  it.

## Errors

| Finding                                       | What it became                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Directive comments without a description      | Every `eslint-disable` and `@ts-expect-error` left says why, after `--`. Most went: the proofs' wrappers have declaration files now, so their imports need no `@ts-expect-error`.                                                                                                                                                               |
| `no-explicit-any` disabled                    | No `any` is left, and the rule is on. What comes from a web page, a player, JSON or the settings is read as `unknown` and narrowed by the checks that were already there. pdf.js, the proofs and the EPUB helpers have their real signatures.                                                                                                     |
| `createElement('script')` in main.js          | It came from jszip's prebuilt file, whose `setImmediate` polyfill makes script elements. jszip is bundled from its source with a `setImmediate` of our own (native, or a `MessageChannel` task), and the build stops if main.js could ever create a script element.                                                                            |

## Warnings

| Finding                                                    | What it became                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Obsidian" in the manifest description                     | Removed (manifest.json and manifest-beta.json).                                                                                                                                                                                                                                                                                                                                             |
| Build needs Bend | What Bend makes of the proofs is kept in `proofs/compiled`, with a record of the sources it came from. Without Bend the build uses it after checking the sources match; with Bend it compiles as before and CI fails if the kept copy is stale. Checked in a clean clone with Node 22 and no Bend, elan or Lean on `PATH`: `npm ci && npm run build` passes, and main.js is byte for byte the same. |
| Node built-ins | `fs` and `child_process` are loaded with `import()`, in functions that first throw unless `Platform.isDesktop`, with a plain message elsewhere. The build turns each `import()` into a `require` made at that moment, since Electron's window cannot `import('fs')`. The plugin-boundary test checks both sides. |
| Disclose filesystem, shell, vault list, clipboard          | README, "What it reaches outside your vault": the network, files outside the vault, the programs it runs (always directly, never through a shell), the vault's file list, the clipboard (written only on Copy) and the window's picture.                                                                                                                                                  |
| Function constructor                                       | Gone. The logic worker's code is bundled as a function and stringified into the worker's Blob (or called directly where no worker can be made). Checked running in worker mode on the desktop and on Android.                                                                                                                                                                             |
| prefer-create-el | The helpers of the element's own window: `doc.win.createDiv()`, `createSpan()`, `createEl()`, `createSvg()`, `createFragment()`. (`doc.createEl()` would put the element in the document itself and throws.) Where there is no such window, `createElementNS` with the XHTML namespace makes the same element: in the agent that runs inside a web page, and in parsed documents that are never shown, where a live window's element would start loading its pictures. The reader suite gives jsdom's windows the same helpers (`test/support/obsidian-dom.mjs`). |
| no-static-styles-assignment | Fixed values moved to classes in styles.css. A growing note field's height is cleared with `setCssStyles` and a value, not a literal in the code. A book's writing mode and SVG page size stay on the element, since publisher CSS must not override them. |
| Popout compatibility                                       | Timers and `requestAnimationFrame` are called on `window`. `process`, pdf.js's operator table and `crypto` are read from the window, not `globalThis`. A pane's own document is named `doc`, not `document`. The web page agent, which runs inside the page, reads that page's document.                                                                                                   |
| Unnecessary assertions, unbound methods, Promise misuse | Assertions the types already state are gone; an input event is asked what it is, not asserted. Methods taken off their objects are typed as function properties. A FictionBook chapter gives `Promise.all` a resolved promise, not `null` (the same thing to `Promise.all`). A listener that starts async work says `void`. |
| Detaching leaves in `onunload`                             | Removed. Obsidian restores the reader tabs when the plugin loads again (CHANGELOG notes it: turning Annotator off now leaves its tabs open).                                                                                                                                                                                                                                                |
| `FileManager.trashFile`                                    | Used for every delete; the fallback is gone, since every supported Obsidian has it.                                                                                                                                                                                                                                                                                                         |
| Plugin name in settings headings | The heading for what came from 0.2 held it; it is "Coming from version 0.2" now. |
| `getSettingDefinitions()` | Done. The settings are one list of sections and rows. Obsidian 1.13 and later draws it itself and finds its rows in the search of all settings; before 1.13 `display()` draws the same list, so 1.11.4 is still supported. Checked in Obsidian 1.15.1. |
| `keyCode`                                                  | One helper (`src/input-method.ts`) reads it for keyCode 229, the input-method key. Safari on iPhone and iPad sends the key that ends a composition with `isComposing` already false, and nothing else says it, so it stays, in one place, typed without the deprecated member.                                                                                                              |
| Deprecated `querySelectorAll`                              | The overload for old tags (when cleaning Kindle books) is no longer chosen.                                                                                                                                                                                                                                                                                                                 |
| `navigator.platform`                                       | Mac and iPhone are told apart by `Platform`.                                                                                                                                                                                                                                                                                                                                                |
| Regex lookbehind (iOS before 16.4)                         | Citation years check the character before a match after it is found. Same matches: what a rejected match holds can't start an allowed one.                                                                                                                                                                                                                                                 |

## CSS (styles.css, site/style.css)

The rules count every iPhone, iPad and desktop that Obsidian supports, so a
property that an old web view knows only in part is reported. 99 warnings
became 12.

| Finding                     | What it became |
| --------------------------- | -------------- |
| text-decoration (longhands) | The shorthand, with the line in a custom property. An iOS web view that does not know the whole shorthand takes it as `-webkit-text-decoration`, without a thickness: there, and only there, an underline or strike-out in a web page copy or a card's quote is now as thick as the web view likes. |
| clip-path                   | Words only for a screen reader are a 1 px box with `opacity: 0`. An area's frame was one shape cut out with `clip-path`; it is four edge elements, pressed the same, with the page inside still free. |
| Multicolumn                 | `gap` where it was a grid's. A book read in pages gets its columns from epub.ts, which already laid them out. |
| Extended system fonts       | The two stacks are custom properties. They still begin with `ui-serif` and `ui-sans-serif`. |
| Duplicate `width`           | One `width`; the container-unit one is behind `@supports`. `-webkit-fit-content` went; every web view Obsidian runs in knows `fit-content`. |
| `:has()`                    | Classes the code sets: `has-hovered-reply`, `has-focused-reply`, `has-area`, `is-by-ink` and `is-audio`. |
| `!important`                | All 53 went. Where a theme's or Obsidian's rule is to be beaten, the selector ends in `:not(#annotator)`, which matches everything and weighs as much as an id. The selection bar and the page appearance card get their place as custom properties, so a phone's rules can override them. |

The last 12 fought the styles a book gives its own elements. Annotator writes
those inline (that is how they are kept inside the book), and no selector beats
an inline style. So while the reader's own choice stands in for one, it is not
written: `readerDecides()` in epub.ts says which, and `rehold()` in
publisher-styles.ts asks again when a choice changes. The book's value is kept
and comes back when the choice is undone. This is for:

- a chosen typeface, line spacing and Justify paragraphs. Code, mathematics and
  drawings keep their faces, and fixed pages keep everything;
- the outline of a picture while pictures are offered for choosing;
- the padding of a chapter with paper of its own.

The selectors in `readerDecides()` are those of the rules in styles.css, and a
test compares them. What a book marks `!important` itself still wins over the
reader's choice, as it did before.

One thing to know: a theme that itself uses `!important` on these elements now
wins over Annotator, where before the later rule won.

Compared in Obsidian 1.15.1: the old and the new stylesheet swapped
in the running app, and the computed style of every element and pseudo-element
compared, at desktop, phone and tablet classes and with reduced motion. States:
PDF marks in all four styles, replies, filters, areas, text boxes, drawing and
eraser, page appearance, full screen, a book in scroll and pages with every
typeface, finding, choosing a picture, video, audio, canvas and an embed. No
visible difference.

For the last 12, the builds before and after were compared on books that set
their type inline, in a stylesheet, as conversion tools write it, and on fixed
pages, with each choice made and undone. On the desktop 1,720 computed styles
and places were the same, and so were 50 pictures of the page, pixel for pixel.
On the Android emulator 684 were the same, and 27 pictures but for the tip of
the progress bar in six.

The same with a published book, Project Gutenberg's illustrated Alice (28885),
which sets white paper, padding and alignment both in its sheet and inline: four
chapters on the desktop (8,399 boxes, 36 pictures) and three on the emulator
(6,144 boxes, 27 pictures), all the same. The book is not in the repository.

## Releases

- `actions/attest-build-provenance` attests main.js and styles.css.
- A release holds only main.js, manifest.json and styles.css. The licences of
  the bundled css-tree, mdn-data, tesseract-wasm and entities are a `/*! … */`
  comment at the end of main.js, which minifiers keep. The extra
  `*_LICENSE.txt` files and the zip are gone. The README says where the
  licences are.

## Checked

tsc, `npm run lint`, format:check, build, build:release, the reader suite,
`BEND_VERDICT=1 npm run proofs`, and the clean Node 22 clone build without Bend.
Desktop test Obsidian: PDF, EPUB, web page, video and a plain note (open,
highlight, save), the settings tab and a PDF in a window of its own. Android emulator: the same but the window
(a web page as a reading copy).

Seen on Android, and on master too, so not from this work: after a PDF is
opened, a highlight is sometimes refused ("Quote could not be located"), most
often soon after Obsidian or the phone has started. In 24 openings each, the
page's text layer was doubled twice with this build and once with the one
before the second round. The layer then holds part of an earlier render
ahead of the current one, so the selection's offset in the layer is wrong and
the anchor fails verification. Nothing wrong is saved. A fix belongs in
`capture()` (take the offset from the page's text, not the layer's) and is a
separate change.
