# Comic Server — notes for Claude Code

Self-hosted comic and e-book server with its own apps. This file is the hand-over
between work sessions: where the project stands, how it builds, and the rules to follow.

## Layout

- `src/` — the server: ASP.NET Core 10, EF Core on Postgres, Hangfire jobs. Built and run in Docker only.
- `app/` — one Expo app (SDK 58, expo-router, NativeWind 4) for the website, the iPhone/iPad app and the Apple TV app.
  - `app/src/app/` routes, `screens/` pages, `components/` shared UI, `api/` server calls, `stores/` zustand state, `lib/` helpers.
- `comic-server-spec.md` — the original spec.
- `ref/` — local reference images (not in git).

## Where we are (2026-12-11)

- **Server + website MVP: done and released.** Libraries, nested folders and one-shots, reader, e-books, lists, phone/tablet/desktop layouts, PWA.
- **Reader settings per kind of device** (phone, tablet, desktop, TV), saved on the server (`ReaderDevice`).
- **Panel by panel reading** (spec 4.9): `src/Media/PanelDetector.cs` cuts pages along straight gutters (XY cut), run in the
  background on first use and stored with the book's cached pages (`panels-<version>.json`); the reader's Panels layout zooms
  into each panel in turn (`PagedView.tsx`). Pages without clear gutters are read whole. Fixing panels by hand: not planned yet.
- **Apple TV, step 1: done and pushed** (commit `6df11da`), not yet built on a Mac:
  - React Native is the TV edition: `"react-native": "npm:react-native-tvos@0.88.1-0"` plus the `@react-native-tvos/config-tv` Expo plugin.
    One project builds either the iPhone/iPad app or the TV app.
  - `app/.npmrc` has `legacy-peer-deps=true`: the `0.88.1-0` version suffix fails some libraries' peer ranges though it is the same release.
  - First launch asks for the server address (`src/app/server.tsx`), checked against `/api/v1/health`, stored in SecureStore (`src/lib/server.ts`).
  - Native login keeps access/refresh tokens in the keychain and sends them as Bearer headers on every request and image (`src/api/fetcher.ts`, `imageSource()` in `src/lib/server.ts`).
    `src/lib/nativeStorage.ts` gives native a `localStorage`/`sessionStorage` so shared web code keeps working.
  - TV opens on the large login card (as on desktop). Everyone logs in again on every launch: PIN, or password if the user has no PIN.
  - TV lock: the moment the app leaves the foreground it covers the screen and logs out (`useLockOnLeave` in `src/app/_layout.tsx`).
    It must never flash the previous screen. Coming back asks **"Picking back up?"** with the last user focused (`src/screens/WelcomeScreen.tsx`).
    Lock is TV only for now.
  - Info.plist: plain `http://` allowed (home servers) and the local network permission text (`app/app.json`).

### Current blocker

The first Xcode build on the Mac fails with **"Could not resolve package dependencies"** (shown at `app/ios/Pods/xcodebuild:1:1`).
The rest of the message (which package) is not known yet. Things to check:
- Open `app/ios/ComicServer.xcworkspace`, not the `.xcodeproj`.
- File → Packages → Reset Package Caches; clear `~/Library/Developer/Xcode/DerivedData`.
- Xcode is recent enough for React Native 0.88.
- Many yellow warnings from Pods are normal; only red errors matter.

## Building the TV app (Mac)

```
cd app
npm install
EXPO_TV=1 npx expo prebuild --clean          # generates app/ios as a tvOS project
cd ios
xcodebuild -workspace ComicServer.xcworkspace -scheme ComicServer \
  -destination 'platform=tvOS Simulator,name=Apple TV' build 2>&1 | grep -E "error:|BUILD"
```

- `app/ios/` (and `app/android/`) are generated: never hand-edit or commit them. Fix things in `app.json`, a config plugin or JS, then prebuild again.
- Without `EXPO_TV=1` prebuild makes the iPhone/iPad project instead.
- Bundle id: `app.comicserver`. Signing is local to the Mac (Xcode team setting); never commit signing keys or profiles.
- Simulator screenshots: `xcrun simctl io booted screenshot shot.png`.
- tvOS support of native modules: ExpoRouter, ExpoHaptics and the dom-webview pods are iOS-only;
  JS guards them (`Platform.isTV`; haptics are skipped on TV).
- Server for testing: any Comic Server the Mac can reach on the network (production listens on port 8080). Ask the user for the address and a test login.

## Next

1. **Get the TV build green** in the Apple TV simulator, then on a real Apple TV.
2. **TV step 2: the TV interface.** Plan it with the user before building:
   - The phone/tablet design fitted to TV.
   - Main navigation fixed at the top. Library becomes a dropdown.
   - Home as on phone/tablet, with Continue reading aligned left.
   - Clear focus styles for the remote on covers and buttons (`hasTVPreferredFocus`, Pressable `focused`, `TVFocusGuideView`).
   - Reader: left/right turns pages, the center button shows controls, Menu goes back.
   - Settings on TV only holds user and app options (plus Change server), no server administration.
3. Later: iPhone/iPad app builds, sign-in with a phone/QR on TV, e-books on TV.
4. Open web items: Home "New series" misses series inside parent folders; OPDS lists parent folders flat.

## Open bugs

### iPad: the e-book reader won't scroll in scroll mode

- Seen on: iPad, home screen app (PWA), portrait, e-book (EPUB) reader with Layout → Scroll, in the middle of a long chapter.
  Swiping up and down does nothing. Not yet checked: a Safari tab on the iPad, the iPhone.
- Can't be reproduced in Chromium (Playwright, iPad size with touch): touch scrolling works there, so it looks Safari/WebKit-only.
- Ruled out: our own reader touch handling (no handlers on the book's frame once the controls are hidden), Readium's navigation
  lock (we never call it), a short chapter (it happens mid-chapter).
- Worth checking: the home-screen-only zoom lock in `app/public/index.html` (`touch-action: manipulation` on `html`,
  `user-scalable=no`, `gesturestart` blocked); iPadOS Safari reporting itself as a Mac (Readium's `iPadOSPatch`);
  the book's iframe scrolling inside the absolutely placed box in `src/components/reader/EpubReader.web.tsx`.
- How to reproduce on the Mac: run the web app (or use a running server), open it in the iPad simulator's Safari, Share →
  Add to Home Screen, open a long e-book, Reader settings → Layout → Scroll. Debug with Safari → Develop → Simulator.

### Mac: Xcode "Could not resolve package dependencies"

See "Current blocker" above.

## Rules

- **Plan first.** For every change, reply with a short plan (what, which files, anything ambiguous) and wait for the user's go.
  Acting on the user's answer to your own question is fine.
- Short, plain answers. Explain what something does, not how it's built, unless asked.
- The project is open source under **GPL-3.0** (server and app). Only use libraries and models whose licences fit it
  (MIT, Apache, BSD, LGPL, GPL, AGPL are fine; non-commercial or proprietary ones are not).
- English everywhere. No personal names in code, comments or commits.
- **Commits: never add Co-Authored-By, Claude-Session or any Claude attribution.** Commit after each finished step; push only when the user says so.
- Never touch server databases directly. Use the API, logs and stats only.
- Never commit secrets (`.env` is ignored).
- C#: braces on every control-flow statement; no interfaces unless asked.
- App code: tabs, single quotes, no semicolons (the root `src/app/_layout.tsx` uses double quotes and semicolons; match the file you edit).
- Reuse the shared components; change a style at its source, no one-off variants. New features must also work on phones.
- Light testing: type-check (`npx tsc --noEmit` in `app/`) and look at screenshots; bigger tests only when asked or for risky changes.
