# The Apple TV app

The TV app is the same Expo app as the website and the phone app, built with `EXPO_TV=1` (see the root CLAUDE.md for building).

## TV-only files: `Name.tv.tsx`

- A TV build takes `Name.tv.tsx` over `Name.tsx` (`metro.config.js`). The website and the phone app never see `.tv.tsx` files,
  so TV-only APIs (`TVFocusGuideView`, `PlatformColor`, `TVEventControl`, …) go there and can't break them.
- Shared things stay shared: server calls (`api/`), state (`stores/`), helpers (`hooks/`, `lib/`) and plain components.
  TV-shaped screens and components get their own `.tv.tsx`, step by step, when they are worked on.
- Both files export the same names with the same props; the type check only sees them through the shared name.
- Only in `components/`, `screens/`, `lib/` and `hooks/`, never in `src/app/`: Expo Router would take a `.tv.tsx` route file
  for a page of its own.
- A TV-only API still used in a shared file must be reached only behind `Platform.isTV`, inside a function, never at
  module level. `npx expo export --platform web` doesn't catch these (the website only fails when it runs).
- Switching between a TV and a web/phone bundler, or adding a new `.tv.tsx` next to an existing file, needs a bundler
  restart with `--clear` (the bundler caches which file it picked).
