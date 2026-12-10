# What Bend makes of the proofs

The ES modules here are Bend 2's output for the Bend modules the plugin is built
from, and `manifest.json` records the Bend version, a checksum of every `.bend`
source in `proofs/`, and a checksum of each module.

They are generated: do not edit them. Where Bend is installed, `npm run build`
compiles the sources and rewrites these files when they differ, and CI fails if a
build changed them. Where Bend is not installed (Obsidian's review of a release,
for one), the build uses these files, after checking that they were made from
exactly the `.bend` sources in the checkout.
