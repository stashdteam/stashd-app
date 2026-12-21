# stashdteam.github.io (domain root)

Files for the `stashdteam/stashdteam.github.io` repository. Apple only reads
`/.well-known/apple-app-site-association` at the root of the domain, so it can't live
in this project site (`/stashd-app/`). It tells iPhones to open Stashd links
(`?i=` item, `?b=` board, `?u=` profile) in the app when it's installed.
`.nojekyll` makes GitHub Pages publish the `.well-known` folder.
