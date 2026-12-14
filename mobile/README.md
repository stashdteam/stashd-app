# Stashd phone app (iPhone + Android)

Expo SDK 58 · Expo Router · TypeScript. Screens live in `src/app/` (one file per screen).

- `src/app/_layout.tsx`: theme + bottom tabs (`src/components/app-tabs.tsx`: Stash · Explore · Add · Profile)
- `src/components/screen.tsx`: page frame with the Stashd logo header
- `src/constants/theme.ts`: colours (same as the website's `theme.css`)
- `assets/images/`: app icon, Android adaptive icon, splash, logo, tab icons, all made from `../brand/`

Check before committing: `npx tsc --noEmit`.
Builds go through EAS (cloud): `npx eas-cli@latest build`. The App ID (bundle identifier / package name) is set in `app.json` before the first build.
