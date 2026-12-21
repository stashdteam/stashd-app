# Stashd: project brief

## What Stashd is
A mobile app (iPhone and Android) where you save products you spot in social media ads and online stores, sort them into boards like Pinterest, and mark them as bought. Tagline: "Like it. Stash it. Buy it."

**The problem:** the founder sees products in ads across many platforms and saves them, but they get lost. She ends up sending links to her own WhatsApp chat.

**Who it is for (assumption, to confirm with 10 interviews):** women who shop from Instagram, TikTok, and online fashion stores. Start with one country.

**How it differs from Moonsift and similar apps:** personal shopping instead of gift lists; marks items as bought and shows what is left to spend; back-in-stock alerts for sold-out items; works with local stores and currencies (to be tested).

## MVP (version 1)
- Save a link, by pasting it or from the iPhone and Android share menu.
- Auto-fill photo, title, store, price, old price, and sold-out status.
- Boards, and a Pinterest-style two-column photo grid.
- To buy and Bought tabs; "left to spend" total.
- Tags on cards: Sold out, percent off.
- Item screen: photo, price, size, note, board, sold-out switch, Mark as bought, Open store page.

**Later (version 2):** price tracking and drop alerts, back-in-stock alerts, push notifications, shared boards, a Pro plan.

## Example item used in the prototype
Nesaa, "Embroidered Gabardine Pants in Beige": EGP 2,699 (was 2,850, 5% off), sold out. Page: https://www.nesaaonline.com/products/embroidered-gabardine-pants-in-beige

## Brand and design
- Logo (chosen Dec 2026): folded-ribbon "S" mark + "Stashd." wordmark (Lexend Bold, plum #651043). Vector masters in `brand/` (SVG + PDF + PNG: logo, logo-white, mark, mark-light, wordmark, app icon, profile picture). The app header and sign-in screens show `brand/stashd-logo.svg` (light mode) / `stashd-logo-white.svg` (dark mode) via `LOGO` in `app.js`; favicon and home-screen icons in `icons/` are made from `brand/stashd-app-icon.svg` (gradient #A02C3E → #4F124C).
- Theme (chosen Dec 2026, "option 2"): white background with shades of burgundy, editorial style. Light: background #FFFFFF, surface #FBF6F7, text #3A1118, burgundy (buttons, active tabs) #7A1F2E, rose highlight #A8445A, lines #EEDFE2. Dark: background #1A0D10, surface #26141A, text #F7ECEE, accent #C25466, buttons #9E2B3D, lines #3E2328. No pink.
- Style (in `theme.css`, loaded after `app.css`): square corners, hairline borders, serif headings (New York / ui-serif), small uppercase spaced labels for short text only (tabs, buttons, labels; never names, notes or messages), photos edge to edge in an even grid (same 3:4 photo shape, rows aligned, titles max 2 lines), underlined text tabs, solid square burgundy buttons. Tab bar: equal columns, each a 24px icon + one label (Stash · Explore · Add · Profile). To buy / Bought and Create account / Sign in are 50/50 tabs. Accessibility: grey text ≥ 4.5:1, text ≥ 10–11px, tap targets ≥ 44px, visible focus outline.
- Tone: friendly, short, a little cheeky.

## Tech plan
- App: Expo (React Native, TypeScript, Expo Router), one codebase for iOS and Android.
- Backend: Supabase (login, Postgres, photo storage, edge functions). Row-level security so users see only their own data.
- Builds: Expo EAS cloud builds; test on iPhone through TestFlight.
- Building with: Claude Code on the web (claude.ai/code or the Claude app Code tab), connected to the private GitHub repository `stashd-app`. The founder works from an iPad and tests on an iPhone.

**Data model:**
- boards: id, user_id, name
- items: id, user_id, board_id, url, title, brand, image_url, price, was_price, currency, size, note, sold_out, bought, created_at

## Plan and milestones (start 30 Nov 2026; edit in the workbook)
1. Ready to build: 13 Dec 2026
2. Working MVP on the phone: 17 Jan 2027
3. Beta approved by testers: 7 Feb 2027
4. Approved in both stores: 21 Feb 2027
5. Public launch: 28 Mar 2027
6. Version 2 live: 9 May 2027

Marketing milestones: accounts live (13 Dec), waitlist reached (7 Feb), beta testers recruited (31 Jan), launch kit ready (28 Feb), launch week done (14 Mar), first 30 days reviewed (9 May).

## Accounts
Stashd Gmail (2-step on), Instagram (Professional), TikTok, Apple Developer Program (individual), Google Play Console, GitHub, Expo, Supabase. Claude Pro is subscribed.

## Status so far
Done: web prototype, UX flow, brand direction, launch plan workbook, accounts set up. Next: Apple and Google enrollment, then Prompt 1 in Claude Code (see the Prompts sheet).

## Open questions
- Is the handle "stashd" free on Instagram and TikTok, and is the name clear of trademarks in the founder's region?
- How many testers and days does Google Play currently require for a new personal account?
- Does link import work with Egyptian stores and EGP prices? (Test with Nesaa.)
- App icon: still to be decided.

## How Claude should work in this project
- Answer in short, mobile-friendly messages; lead with the answer.
- Ask before big decisions; do not assume a store, price, or rule that may have changed. Check current official docs.
- Label estimates, and never present a guess as a verified price.
- Keep the white + burgundy editorial theme (`theme.css`), and the "Stashd." logo from `brand/` in the header.
- When writing code, keep changes small and explain each step briefly.

## The phone app: `mobile/`
- Expo SDK 58 (latest stable on npm, Dec 2026), Expo Router, TypeScript, React Native 0.88. Created with `create-expo-app` (default template), sample screens removed. `mobile/AGENTS.md` has Expo's own rules (use `npx expo install`, check versioned docs).
- So far: app name "Stashd", URL scheme `stashd://`, app icon / Android adaptive icon / splash (light + dark) from `brand/`, Stashd colours in `src/constants/theme.ts`, native bottom tabs Stash · Explore · Add · Profile, placeholder screens with the logo header.
- App ID (chosen 14 Dec 2026, permanent): `app.stashd` for both the iOS bundle identifier and the Android package (`mobile/app.json`).
- Sign-in (14 Dec 2026): same Supabase project as the website (`src/lib/config.ts`, `src/lib/supabase.ts` with AsyncStorage, `src/lib/auth.tsx` `useAuth()`). Profile tab shows Create account / Sign in (same password rules as the web, `src/lib/validate.ts`), "Check your inbox", Forgot password, Sign out. Email links open the website.
- Set up your profile (`src/components/setup-profile.tsx`): shown instead of the app when signed in without a username (name, @username with live `username_available` check, currency chips).
- Routes: `src/app/(tabs)/` = index (Stash), explore, add, profile; `src/app/item/[id].tsx` item screen (root Stack).
- Stash: board chips, To buy / Bought tabs with counts, "Left to spend" row or budget card (board with budget), 2-column 3:4 grid (`item-card.tsx`: Sold out / −% tags, ↓ Price dropped 14 days), pull to refresh (`src/lib/data.ts` `useStash`, `useHomeAmount`).
- Item screen: photo gallery with dots, price / old price / % off, Sold out switch, size chips or field, note, board chips (move), Mark as bought / Move back, Open store page, Delete.
- Add: paste link (finds the URL inside pasted text) → `clever-worker` reader (`src/lib/reader.ts`) → preview, edit name/price/currency, pick or create a board → Stash it. Converts to my currency at save time (`src/lib/rates.ts`, same sources as web; attribution link on Profile).
- Share menu (15 Dec 2026): `expo-sharing` (Expo's own module, receive-share is marked experimental) with its config plugin in `app.json`: iOS Share Extension (`app.stashd.expo-sharing-extension`, app group `group.app.stashd`, text + 1 web URL/page) and Android SEND text/plain. Both open `stashd://expo-sharing` → `src/app/expo-sharing.tsx` takes the link (or the link inside shared text), saves it (`src/lib/pending.ts`, kept if signed out) and opens Add, which reads it right away. Needs a real build (not Expo Go).
- Store apps (Zara, The RealReal, Farfetch, H&M, Selfridges…) share a URL, text with a link (sometimes without https://), or a photo + link: the iOS rule also accepts 1 image so mixed shares still list Stashd; only the text/URL parts are used. `findUrl()` prefers a store link over Instagram/TikTok/short links; `titleFromText()` fills the name from shared text when the page can't be read.
- Reading order on Add: server reader (`clever-worker`) → if blocked or no price, on-phone reader (`src/components/page-reader.tsx`: invisible `react-native-webview` loads the page with the phone's own browser engine, `src/lib/page-script.ts` = shortcut.js logic, 20 s timeout) → manual name/price. `parsePriceText()` handles £/€/$/EGP/LE/AED/SAR/KWD/QAR and 1.234,50 vs 1,234.50.
- Boards (`src/app/board-edit.tsx`, modal): "+ Board" chip on Stash creates; board header (name + 🔒 if secret) has Edit: name, "Keep this board secret" (`visibility`), "Count in my budget" (`in_budget`), budget amount in my currency, Delete board (items stay, under All).
- Profile tab (signed in): avatar initial, name, @username, Settings. `src/app/settings.tsx`: name, currency (also saved to auth metadata), sign out, privacy policy (website), rates credit, Delete account (`delete_my_account()`). Username rule (decided 15 Dec 2026): name any time; @username once every 30 days, with a confirm step; the old name is reserved for its owner for 14 days. Enforced in the database by `supabase/010_username_rules.sql` (`profiles.username_changed_at`, `username_holds`, trigger `enforce_username_rules`, `username_available()` now respects holds); first username doesn't count. Same rule and messages in the phone app (`src/lib/username.ts`, Settings) and the website (`openEditProfile`).
- Totals convert other currencies at today's rate when no saved `home_price` matches (`useHomeAmount`).
- `src/app/expo-sharing.web.tsx` redirects home so the web preview export works.
- Price checks (15 Dec 2026): item screen "Checked … ago" + "↻ Refresh price" (`src/lib/refresh.ts`: server `{action:'refresh'}` first; if the store blocks it, the on-phone reader reads the page and `applyPhoneRead()` saves the same way), Price history list, Mark as bought re-checks the price first. 🔔 in the Stash header with unread count (`src/lib/notifications.ts` `useUnread`) opens `src/app/notifications.tsx` (newest 50, marks all read, tap opens the item).
- Social (15 Dec 2026, same tables as the website, `src/lib/social.ts`): Explore tab (search people + public boards, popular boards by `save_count` with 3-photo tiles, `social-ui.tsx`); `u/[username]` profiles and the Profile tab use `profile-view.tsx` (followers/following counts → `follows.tsx`, Follow, Edit/Share profile, Your boards with 🔒 Secret, Shared with you, Saved boards); `b/[id]` board page via `shared_board()` (Save / ✓ Saved, Share, owner link); `look/[id]` read-only item with "Save to my board" (`copyItem`, notes not copied). Stash shows boards shared with me as dashed 👥 chips (their items, not in my totals, Leave); All = my own boards only. Own board header has Share → `board-share.tsx` (Send link, "Anyone with the link can view" = `link_token` from `expo-crypto` `randomUUID`, collaborators Can add / View only, invite search with people you follow first). Add lists shared boards where I can add. Links point to the website (`?u=`, `?b=&k=`). Item screen: "Set as cover photo" on photos after the first.
- Push notifications (15 Dec 2026): `expo-notifications` (plugin in `app.json`, white mark icon `assets/images/notification-icon.png`, colour #7A1F2E). `src/lib/push.ts`: asks only from Settings ("Price drops and restocks" switch) or the card on the 🔔 list; saves the Expo push token with `register_push_token()` (`supabase/011_push.sql`, table `push_tokens`, no direct access); sign out removes it. `PushBridge` in `_layout.tsx` refreshes the token and opens the item when a notification is tapped. The hourly check (`clever-worker` `sendPush()`) posts to Expo's push service (`exp.host/--/api/v2/push/send`) and deletes tokens reported `DeviceNotRegistered`. Needs: the EAS project id in `app.json` (`extra.eas.projectId`, added by `eas init`), APNs key (EAS sets it up on the first iOS build) and FCM credentials for Android.
- EAS: `mobile/eas.json` (preview = internal / APK, production = autoIncrement, remote app version). `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` (HTTPS only) skips the TestFlight export question.
- TestFlight (15 Dec 2026): Expo project @stashdteams/stashd (`15e14d23-…`), Apple team `6CV9MFU9K2`, App Store Connect app ID `6847838400` (`eas.json` submit), App Store name must differ from "Stashd" (taken). App Group `group.app.stashd` must be linked on both App IDs (`app.stashd`, `app.stashd.expo-sharing-extension`) on developer.apple.com (EAS can't sync it with an API key). ASC key `4HSM732GAS` is set on Expo for submissions. First build (no. 13) uploaded to TestFlight. APNs push key `Z827AQL8WZ` uploaded and linked to `app.stashd` (21 Dec 2026). Still to do: Android FCM.
- Feedback round 1 (16 Dec 2026, from TestFlight build 13): no "No board" anywhere: every item goes on a board (`src/lib/boards.ts` + `board-picker.tsx`; remembers the last board; first board defaults to "My wishlist"). Foreign-currency prices show "≈ EGP …" (my currency) on cards, item, look and Add. No emojis: line icons via `src/components/icon.tsx` (SF Symbols / Material Symbols). Budget card: big left/over, bar scaled to total with a budget marker when over, key with Spent / Planned / Budget amounts. Add reads with the server and the on-phone reader at the same time (first with a price wins); the page script reports as soon as a price appears instead of waiting for the full page load.
- Sign in with Apple + Google (20 Dec 2026, `src/lib/oauth.ts`, buttons on top of `auth-form.tsx`): Apple = native `expo-apple-authentication` sheet (iPhone only, `ios.usesAppleSignIn`), `signInWithIdToken` with a SHA-256 nonce, keeps Apple's first-time name in `full_name` for Set up your profile. Google = `signInWithOAuth` + `WebBrowser.openAuthSessionAsync`, returns to `stashd://auth-callback` (`src/app/auth-callback.tsx`; handles a code or tokens). Needs: App ID `app.stashd` with the Sign in with Apple capability; Supabase Apple provider on with Client ID `app.stashd`; Supabase Redirect URLs include `stashd://**`.
- Share one item + Add it yourself (20 Dec 2026, app + website): `supabase/012_item_links.sql` adds `items.share_token` (uuid) and `shared_item(iid, k)` (no note/home price; works without a key if the board is public). Links `?i=<item>&k=<key>` (`itemLink()` in `src/lib/social.ts` and `app.js`). App item screen: Share (top right) makes the key and opens the share sheet; "Link is on … Stop" turns it off. Website item sheet: Share item / Stop sharing; `renderItemPage()` shows the item to anyone with the link (Open store page, Save to my board or Sign up, Share). Add tab "No link? Add it yourself": photo (camera or library via `expo-image-picker`, shrunk to 1200 px with `expo-image-manipulator`, uploaded to `photos/<uid>/` by `src/lib/photo.ts`), name (needed), store, price, currency, link, board, note. The link preview's photo tile also lets you add or change a photo. Website: same "Add it yourself" card (`manualForm()`), boards can't be deselected (every item on a board).
- Show password (21 Dec 2026): `Field` `password` prop adds Show/Hide (app sign-in/up); website sign-up and Set a new password have Show. Set up your profile currency chips wrap (`Chips wrap`).
- Share any item + Sort / Store filter (21 Dec 2026, app + website): `supabase/013_share_any_item.sql` adds `item_share_key(iid)` (security definer): anyone signed in who can see the item (own, board shared with them as Can add or View only, or a public board) gets its link key, made if missing; only the item's owner, the board owner or a Can add member sees "Stop". Share is on the app item screen, the read-only `look/[id]` view and the website item sheets; signed-out visitors can share items on public boards (no key needed). If 013 isn't run, own items fall back to the old direct update. Stash and board pages have a Sort (Newest / Oldest / Price low→high / high→low, in my currency, no price last; remembered per device) and Store filter (brand, or the shop's web address when there's no brand; "Zara"/"zara" merged; "2 of 5 from Zara · Clear"). Totals and budget stay for the whole board. App: `src/lib/sort.ts`, `src/components/sort-filter.tsx` (bottom sheet lists); website: native selects (`sortBarHtml`, `sortFilter`), `.sortbar` in `theme.css`.
- Links open the app (21 Dec 2026): `src/app/+native-intent.tsx` maps website links (`?i=` item, `?b=` board, `?u=` profile) to app screens; `src/app/i/[id].tsx` opens a shared item (full item screen if I can edit it, else `shared_item()` → read-only `look/[id]`). iOS Universal Links: `ios.associatedDomains: ["applinks:stashdteam.github.io"]`; Apple reads the file only at the domain root, so `domain-root/` holds the files for the separate repo `stashdteam/stashdteam.github.io` (`.well-known/apple-app-site-association` + `.nojekyll`). Needs the Associated Domains capability on App ID `app.stashd` (enable on developer.apple.com; EAS can't sync it with the API key). Repo `stashdteam/stashdteam.github.io` created and live (21 Dec 2026, root `index.html` redirects to `/stashd-app/`); build 18 is the first with Associated Domains. Website item page also shows "Open in the Stashd app" (`stashd://i/<id>?k=`) on phones. Android App Links: not yet.
- Activity notifications + @stashd (21 Dec 2026): `supabase/015_social_notifications.sql` adds `notifications.actor_id / board_id / role` and kinds `follow`, `board_save`, `board_invite`, made by triggers on `follows`, `board_saves`, `board_members` (re-follow/re-save replaces the old one). Push for these goes straight from the database (`push_social()` trigger → `net.http_post` to Expo, data `{path}`; `PushBridge` opens it). Notifications screen (app `notifications.tsx`, website `openNotes(tab)`) has two tabs: Prices & stock | Activity (unread counts; opens the tab with news). `supabase/014_brand_username.sql`: trigger `profiles_brand_username` gives the official account (stashd.team Gmail) the reserved @stashd, even if the account is made again. Reserved names say "is reserved" (app `RESERVED` in `src/lib/username.ts`, website `usernameError`).
- Web preview note: pre-rendered pages keep a white background in dark mode (web only, not the phone). Not set up yet: EAS project (`eas init`). Testing plan: TestFlight builds only (founder's choice), which needs the Apple Developer Program enrollment (not started as of 14 Dec 2026).
- `_config.yml` keeps `mobile/` off GitHub Pages.

## Files and links
- stashd-launch-plan.xlsx: Gantt, milestones, social setup, marketing, budget, prompts (budget is kept out of this repo)
- UX flow: https://claude.ai/artifact/Aiw3qfrvriAXSXYWGgc1me
- Working prototype: https://claude.ai/artifact/KhPyTqo4vY1C7aN3DgNq7h

## What's in this repository now: the web app
A plain HTML/CSS/JS web version of the MVP, published with GitHub Pages, for testing the flow on a phone before the Expo app exists.
- `index.html`, `app.css`, `app.js`: the app (sign up / sign in, boards, grid, To buy / Bought, left to spend, item screen, Save to Stashd sheet).
- `config.js`: Supabase project URL (https://fmwwzixstqlytalqwuda.supabase.co) and publishable key. With no key, the app runs in local test mode (localStorage).
- `supabase/schema.sql`: tables `boards` and `items` (as in the data model, plus `sizes text[]` for size chips), row-level security, a public `photos` storage bucket with per-user folders, and `delete_my_account()`. Run it in the Supabase SQL editor.
- Supabase JS is loaded from jsDelivr, pinned to @supabase/supabase-js@2.118.0.
- `manifest.webmanifest`, `icons/`: installable on Android; `share_target` puts Stashd in the Android share menu. iPhone sharing uses a Shortcut that opens `?url=<link>`.
- Link reading + price checks: Supabase Edge Function shown as `read-link` in the dashboard but whose URL slug is **`clever-worker`** (it was created under that name). The app calls `CFG.readerFunction` from `config.js`; the hourly job URL is set in `supabase/009_cron_address.sql`. Function code: (`supabase/functions/read-link/index.ts`, deployed from the dashboard editor with **Verify JWT OFF**; it checks the caller itself). Actions: `{url}` read a link (signed-in user); `{action:'refresh', item_id}` re-check one item now (owner/editor); `{action:'cron'}` hourly batch from pg_cron + pg_net with header `x-cron-secret` (value in `public.app_secrets`, readable only by the service role): up to 40 unbought items not checked for 20 h. Reading: Shopify `.js`, JSON-LD / Open Graph, microdata, in-page price data; SSRF guards. `planUpdate()` never changes the price when the store blocks reading; if the store shows a different currency it saves the new price in that currency, recalculates `home_price` in the owner's profile currency (`profiles.currency`), and only alerts on a > 2 % move in that currency. Old price rule: the store's pre-sale price when it shows a sale, otherwise the price before the last update (ⓘ next to Old price explains this). Changes write `price_history` and (scheduled runs only) `notifications`. If the function isn't deployed, the browser falls back to Shopify `.js`, page meta and Microlink.
- iPhone Safari Shortcut (2 actions: Run JavaScript on Web Page → Open URLs): `shortcut.js` runs in the user's own Safari (so bot-protected stores like Zara still work) and returns the full link `STASHD + '?d=' + <url-encoded JSON {u,t,b,i,p,c,s,pt,wt}>`; the app's Copy script button swaps in this site's address. The app parses `?d=` (`fromShortcut`) and only calls the reader if the price is missing. Instagram/TikTok: Copy link → + → Paste. Steps live in the app's "Share to Stashd" sheet.
- Sign-up rules (client side, mirror them in Supabase Auth settings): password 8–72 characters, letters and a number, not a common password or the email name; live checklist and strength bar; email typo suggestions; existing emails detected via empty `identities` from `signUp`; "Check your inbox" screen with resend.
- Social (cloud only): `profiles` (unique lowercase username, made by a trigger on sign-up; Google users pick one after first sign-in), `follows` (anyone can follow; follows are public), boards have `visibility` private/public and `link_token` ("anyone with the link can view"), `board_members` with role `viewer` ("View only") or `editor` ("Can add"). Policies use security-definer helpers `board_role()` / `board_is_public()`; `shared_board(bid, k)` serves link views without notes. Existing projects run `supabase/002_social.sql`; `schema.sql` is the full setup.
- UI: bottom tab bar (Stash · Explore · + · Profile). Minimal budget card: big "X left" (whole numbers), thin bar (solid = spent, striped = planned), one line "Spent · Planned · of budget"; the To buy total row is hidden when the board has a budget.
- Budget on/off: header pill "Budget" toggles `boards.in_budget`; off = no budget card and not counted in totals; the Edit board sheet shows the amount only when Budget is on.
- Photos (`supabase/008_photos.sql`): `items.images text[]` keeps up to 10 product photos (cover stays in `image_url`). The reader collects Shopify `images`, JSON-LD images and every og:image (deduped, no logos/icons); the Safari script sends `im`. Item screens show a swipeable gallery with dots and "Set as cover photo".
- Explore (`?explore=1`, `supabase/007_explore.sql`): popular public boards ranked by `boards.save_count` (kept in sync by a trigger on `board_saves`), 3-photo collage tiles, search for people and public boards. Public board pages have Save / ✓ Saved (not for your own boards); saved boards show on your profile.
- Old UI notes: Board header is Pinterest-style: name + lock if secret, collaborator avatars with +, "In my budget" pill, Share and ⋯ (edit). Create/Edit board sheet: name, "Keep this board secret", "Count in my budget", collaborators. Share sheet: copy link, WhatsApp, more, "Anyone with the link can view". Invite sheet: Can add / View only, people you follow first, search.
- Sign-up asks only email + password; name + username come next in "Set up your profile" (same step for Google).
- Budget: `boards.in_budget` and `items.in_budget` (both default true). Left to spend counts an item only if both are on and the board is yours. Existing projects run `supabase/003_budget.sql`.
- Currency: never hard-coded. Each person's currency is on their profile (`profiles.currency`, `supabase/006_profile_currency.sql`, also in auth metadata). New accounts get a suggestion from the phone's time zone / language (`defaultCurrency()`), chosen in "Set up your profile" and changeable in Settings. All conversions, totals and budgets use it (`myCurrency()`).
- Money (`supabase/004_money.sql`): `boards.budget` (in the owner's currency) shows a budget card in the board header: Left = budget − spent (bought) − to buy (planned); "over" when negative. Items keep the original `price`/`currency` plus `home_price`/`home_currency` (converted at save time, editable). Rates: ExchangeRate-API open access `open.er-api.com/v6/latest/<HOME>` (attribution link "Rates By Exchange Rate API" required), backup `latest.currency-api.pages.dev`, cached per device for 12 h. Totals use `homeAmt()`. Currency guessed from the store address (e.g. .co.uk → GBP) when the page doesn't say. "Private" switch = `visibility`; "Include in my totals" = `boards.in_budget`.
- Price checks UI (`supabase/005_price_checks.sql`): item screen has "Refresh price", "Checked … ago" and Price history; Mark as bought re-checks the price first; cards show "↓ Price dropped" for 14 days; 🔔 in the header lists notifications (price drop/up, back in stock, sold out) and marks them read. Push notifications come with the Expo app.
- Copy / move: item screen board chips move the item; "Copy to another board" and "Save to my board" (from public/shared boards) copy it without re-reading the link (`copyItem`).
- Profiles show public boards plus secret boards you were invited to ("Shared with you").
- Routes: `?u=<username>` profile, `?b=<board>[&k=<link key>]` board link, `?url=` incoming share. Lists shared with you appear as dashed chips and don't count in your own All / left to spend.
- Google / Apple sign-in buttons are built in and switched on with `providers` in `config.js` once each provider is configured in Supabase.
- Newsletter opt-in on sign-up posts to the Brevo form (address is in `app.js`).
- `index.html` loads `app.css`, `config.js` and `app.js` with `?v=<version>`: bump it on every change so phones don't run a cached copy.
- `privacy.html`: draft; contact email and date still to fill in.
- `_config.yml` stops GitHub Pages from publishing this file.
