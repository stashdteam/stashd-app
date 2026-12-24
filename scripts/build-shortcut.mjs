// Makes shortcut.js (the iPhone Safari Shortcut script) from the shared page reader in
// mobile/src/lib/page-core.ts, so the Shortcut and the phone app always read pages the same way.
// Run: node scripts/build-shortcut.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../mobile/src/lib/page-core.ts', import.meta.url), 'utf8');
const core = src.slice(src.indexOf('String.raw`') + 11, src.lastIndexOf('`'));
const out = `/* Stashd: "Run JavaScript on Web Page" script for the iPhone Shortcut.
   Runs inside the store page in your own Safari and returns a Stashd link with the product details.
   The Shortcut's next action, "Open URLs", opens that link.
   MADE BY scripts/build-shortcut.mjs from mobile/src/lib/page-core.ts: edit that file, not this one. */
var STASHD = 'https://stashdteam.github.io/stashd-app/';
${core}
var r = stashdRead();
delete r.vis;
completion(STASHD + '?d=' + encodeURIComponent(JSON.stringify(r)));
`;
writeFileSync(new URL('../shortcut.js', import.meta.url), out);
console.log('shortcut.js written', out.length, 'chars');
