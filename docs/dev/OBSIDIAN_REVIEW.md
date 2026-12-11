# Obsidian's community review, 0.3.10

Obsidian's automated review failed every release from 0.3.4 to 0.3.9, so
Annotator was dropped from the community directory. This is what each finding
became. `npm run lint` now runs the same rules
(`eslint-plugin-obsidianmd` recommended, type-checked, and
`stylelint-config-obsidianmd`), so a release that would fail is seen first.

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
| Build needs Bend                                           | What Bend makes of the proofs is kept in `proofs/compiled`, with a record of the sources it came from. Without Bend the build uses it after checking the sources match; with Bend it compiles as before and CI fails if the kept copy is stale. Checked in a clean clone with Node 22 and no Bend, elan or Lean on `PATH`: `npm ci && npm run build` passes, and main.js is byte for byte the same. |
| Node built-ins                                             | `fs`, `child_process` and the Open with installer are required only after `Platform.isDesktopApp`, with a plain message elsewhere. The plugin-boundary test checks both sides.                                                                                                                                                                                                               |
| Disclose filesystem, shell, vault list, clipboard          | README, "What it reaches outside your vault": the network, files outside the vault, the programs it runs (always directly, never through a shell), the vault's file list, the clipboard (written only on Copy) and the window's picture.                                                                                                                                                  |
| Function constructor                                       | Gone. The logic worker's code is bundled as a function and stringified into the worker's Blob (or called directly where no worker can be made). Checked running in worker mode on the desktop and on Android.                                                                                                                                                                             |
| prefer-create-el                                           | `createDiv`, `createSpan` and `createEl` throughout.                                                                                                                                                                                                                                                                                                                                         |
| no-static-styles-assignment                                | Fixed values moved to classes in styles.css. What has to stay on the element (a book's writing mode and SVG page size, which publisher CSS must not override, and a growing note field's height) is set with `setCssStyles`.                                                                                                                                                                |
| Popout compatibility                                       | Timers and `requestAnimationFrame` are called on `window`. `process`, pdf.js's operator table and `crypto` are read from the window, not `globalThis`. A pane's own document is named `doc`, not `document`. The web page agent, which runs inside the page, reads that page's document.                                                                                                   |
| Unnecessary assertions, unbound methods, Promise misuse    | Assertions the types already state are gone. Methods taken off their objects are typed as function properties. A FictionBook chapter gives `Promise.all` a resolved promise, not `null` (the same thing to `Promise.all`). The type-checked promise rules pass.                                                                                                                |
| Detaching leaves in `onunload`                             | Removed. Obsidian restores the reader tabs when the plugin loads again (CHANGELOG notes it: turning Annotator off now leaves its tabs open).                                                                                                                                                                                                                                                |
| `FileManager.trashFile`                                    | Used for every delete; the fallback is gone, since every supported Obsidian has it.                                                                                                                                                                                                                                                                                                         |
| Plugin name in settings headings                           | None was left on master; the rule passes.                                                                                                                                                                                                                                                                                                                                                   |
| `getSettingDefinitions()`                                  | Not done. It is Obsidian 1.13's declarative settings and needs 1.13's typings, but Annotator supports 1.11.4. Its settings tab is also drawn by hand in groups that open and close, which the declarative form would redraw. `obsidianmd/settings-tab/prefer-setting-definitions` is off in eslint.config.mjs with that reason (the plugin's rules can't be disabled inline). Revisit when `minAppVersion` reaches 1.13. |
| `keyCode`                                                  | One helper (`src/input-method.ts`) reads it for keyCode 229, the input-method key. Safari on iPhone and iPad sends the key that ends a composition with `isComposing` already false, and nothing else says it, so it stays, in one place, typed without the deprecated member.                                                                                                              |
| Deprecated `querySelectorAll`                              | The overload for old tags (when cleaning Kindle books) is no longer chosen.                                                                                                                                                                                                                                                                                                                 |
| `navigator.platform`                                       | Mac and iPhone are told apart by `Platform`.                                                                                                                                                                                                                                                                                                                                                |
| Regex lookbehind (iOS before 16.4)                         | Citation years check the character before a match after it is found. Same matches: what a rejected match holds can't start an allowed one.                                                                                                                                                                                                                                                 |

## CSS (styles.css, site/style.css)

The lint targets Obsidian 1.11.4's Electron 39 and ignores partial support,
which clears text-decoration, clip-path and multicolumn: Electron 39 has them.
site/style.css has no warnings left. Removed with no visible change: eight
`!important` that win without it, and a duplicate `row-gap` that `gap` already
set. What stays in styles.css, and why:

- **53 `!important`.** Each beats something we don't control the order of:
  - inline styles from our own code or Obsidian's (selection bar position,
    menu positions, animation delays);
  - a book's own styles, which are applied inline and sometimes as important
    (reader font, line height, alignment, chapter padding, fixed-layout pages);
  - Obsidian's more specific core rules (pdf.js text layer cursor and
    selection, button padding in modals and on phones, phone editor padding);
  - Obsidian chrome that themes restyle (mobile toolbar, view header and
    content, the PDF page background);
  - `[hidden]` and reduced motion, which must beat later, more specific rules
    in styles.css itself.

  These were checked against Obsidian 1.15.1's app.css. Two are worth a look
  later but don't affect looks today: line 1598 cancels its own hover
  background, and line 1431 makes disabled video actions fully opaque.
- **11 `:has()`.** Card hover and focus states, the ink filter, and audio-only
  video. Electron 39 has `:has()`; the review warns because it can be slow, and
  each one here is scoped to a small subtree.
- **2 extended system fonts** (`ui-serif`, `ui-sans-serif`), the reader's Serif
  and Sans choice on iOS. Other platforms fall through to the next font.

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
highlight, save). Android emulator: the same (a web page as a reading copy).

Seen on Android, and on master too, so not from this work: on the first open
of a PDF after a cold boot, a highlight is sometimes refused ("Quote could not
be located"). The page's text layer briefly holds part of an earlier render
ahead of the current one, so the selection's offset in the layer is wrong and
the anchor fails verification. Nothing wrong is saved. A fix belongs in
`capture()` (take the offset from the page's text, not the layer's) and is a
separate change.
