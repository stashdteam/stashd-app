# Stashd iOS build – 1 Jan 2027 (first build after build 27)

## STABILITY + SPEED (crash fix)
- Fixes the crash from all 7 crash files (25 and 28 Dec): iOS closed Stashd when you left the app, because big store photos were being shrunk on the screen's thread for over 10 seconds.
- Every store photo is now decoded at card size in the background: no freeze, about 1/20 of the memory per big photo (it reached 1.1 GB before).
- Grid only redraws cards that changed and loads fewer cards at once; item gallery loads only the photo on screen and its neighbours.
- The hidden page reader stops when you leave the app, and closes safely if its browser part crashes.
- Expo bug-fix updates (one fixes a crash in release builds).
- "Oops, something went wrong" screen (Try again · Go to my stash) instead of closing, and app errors are logged so Claude can see them (run `supabase/021_app_errors.sql` first).
- Test (web version, 300 items, slowed-down phone): tab switches 1.4 s → 0.5 s of freezing, scrolling 49 → 57 frames a second, memory 34 → 21 MB.

## CONNECTED STORES (Shein / Temu)
- Tips per store: Shein = pick your country, no sign-in needed; Temu = sign in with email or phone (Google/Apple/Facebook sign-in don't work inside the app).
- "Done" checks it really worked before saying Connected; if not: Try again / Skip for now.
- Pop-ups open in the same page.
- Phone reader waits longer for stores with country prices.

## PRICE + PHOTO READING
- Temu: always the clean product photo, never the orange "Shop on Temu" promo card (only used if there's no other photo). Temu links always keep a photo, even on Temu's sign-in page.
- noon: reads the real price (19,756, was 25,000). A price box named "old and new prices" no longer counts as crossed out, and ad prices ("Ad", "Sponsored") are skipped.
- Prices inside cards for other products (ads, "market" tiles, related products) never count.
- H&M: waits until the sale price and gallery have loaded.
- Old price only counts if it's higher than the shown price.
- Breadfast: Add says "Breadfast only shows prices in its app, so add the price below".

## FIXES FROM BUILD 27 TESTING
- Store pages and website links close with an X (iOS 26 showed a ✓).
- Grid card photo swipe: each photo fills the card exactly, up to 5 photos, dots on top (current one wider), loads only nearby photos.

## TOTALS (same as website)
- "To buy" / "Spent" instead of "Left to spend" for planned items.
- Notes: "N excluded", "N without a EGP price", "Not in your totals".
- "+ Add a budget" on boards with Budget on but no amount; tap the budget card to edit it.
- "Left" only on the budget card.

## SHARED PRICE UPDATES + CHECK ON OPEN
- When someone's phone reads a new price for a product, everyone who saved the same product (same currency) gets it.
- On opening the app (every 4 h max), Stashd re-checks up to 5 items from stores that block automatic checks.
- Item screen explains when a store blocks automatic checks.

## REPORTS
- "Wrong price or photos? Tell us" on Add and the item screen: pick the problem, what the store shows, a note; the page report is attached automatically.
- Reports tracker: "Reports you sent" in Settings; team (@stashd) sees all reports with status, priority, age, High, Same product as, Fixed in, Claude's notes.

## LAYOUT
- Add and Stash screens scroll clear of the floating tab bar.

## SECURITY (from the security review)
- Connected stores belong to one Stashd account: Shein/Temu sign-ins are wiped on sign out, account delete, or when another account signs in on the same phone.
- After installing, Shein/Temu need connecting once more (the old sign-ins are wiped once, since we can't tell whose they were).
- Sign-in is kept encrypted, with the key in the iPhone keychain (you stay signed in through the update).
- Deleting your account also deletes every photo you uploaded.
- Photos: images only, up to 5 MB.
- Too many reports in an hour: "You've sent a lot of reports this hour. Please try again later."
- Not included: the shared-price safety check (waiting for your decision).

## TO TEST AFTER INSTALLING
- Still signed in after the update. Sign out, sign in with a 2nd account: Settings > Connected stores shows nothing connected.
- Use the app with lots of photos, then switch to another app and back several times: no crash.
- noon item → Refresh price → EGP 19,756, was 25,000.
- Temu link → first photo is the clean product photo.
- Send one test report from the app (check the page report arrives).

## NOTE
- Expo free plan: 15 iOS builds a month (resets 1 Jan). Claude asks before starting the build.
