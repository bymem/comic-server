# Comic Server — Specification

Working name: **Comic Server** (final name TBD).

A self-hosted comics, manga and e-book server with one client app for phone,
tablet, Apple TV and web. Stump is the stepping stone: we copy what it does
well, fix what it doesn't, and reuse its mobile code where it saves time.

The spec is written in parts. Each part is reviewed and agreed before the
next one starts.

| Part | Topic | Status |
|---|---|---|
| 1 | Design & client foundation | **Agreed** |
| 2 | Server architecture & data model | **Agreed** (base-project fit pending) |
| 3 | Library scanning & file formats (incl. image folders) | **Agreed** |
| 4 | Readers (image pages, EPUB via Readium, PDF) | **Agreed** |
| 5 | Users, auth & permissions | **Agreed** |
| 6 | Collections: tags, favorites, want to read, smart lists, reading lists | **Agreed** |
| 7 | Offline & sync (app only) | **Agreed** |
| 8 | OPDS & external readers | **Agreed** |
| 9 | Deployment (Docker) & app builds | **Agreed** |

## Build approach

**Web first.** The website and the app are the same Expo code, so
development happens mostly in the browser (including Safari on the phone,
which shows the real touch layout). Native builds come in at fixed points:

1. **Early native check** — get the app running on the iPhone once, early
   (Xcode + free Apple ID), while the app is still small.
2. **Native check at the end of each big area** — catches differences in the
   e-book web view, gestures, scrolling, image caching and file storage.
3. **Native-only features last** — offline downloads, offline mode, device
   PIN storage.

**Rough build order** (to be planned properly after reviewing the base
project):

1. Server basics — setup, login, libraries, scanning
2. Browsing UI (early native check here)
3. Readers
4. Collections
5. Admin screens
6. OPDS
7. Offline & native polish

---

## Part 1 — Design & client foundation

### 1.1 Goals

1. **Feel native first.** On iPhone/iPad it should be indistinguishable from a
   well-made native app: native navigation, sheets, menus, haptics, scrolling.
2. **One client codebase** for iPhone, iPad, Android, Apple TV and web.
3. **No feature gap between platforms.** Every feature reachable on the web is
   reachable on the phone (unlike Stump, where the app lacks many web features).
   Admin-heavy screens may be *laid out* differently, but must exist.
4. **Fast.** Smooth 60/120 fps scrolling through large libraries, instant
   navigation back, images that never pop in blank when cached.
5. **Keep it simple.** Few dependencies, no custom design system beyond what
   we need, no speculative features.

### 1.2 Stack

| Concern | Choice | Why |
|---|---|---|
| App framework | **Expo (React Native)**, "universal" app | Native UI on iOS/Android, tvOS support, web via react-native-web — one codebase |
| Navigation | **Expo Router** (file-based) | Native stack/tabs on device, URLs on web, same routes everywhere |
| Styling | **NativeWind** (Tailwind for RN) | Same token/class approach as Stump's web + app |
| Components | **React Native Reusables** (shadcn port) on **@rn-primitives** | shadcn look, accessible primitives; Stump's app already uses it |
| Lists | **FlashList** | Recycling lists/grids for big libraries |
| Images | **expo-image** | Disk + memory cache, blurhash/thumbhash placeholders, fast decoding |
| Server data | **TanStack Query** | Caching, background refresh, optimistic updates |
| Local state | **Zustand** | Small, already used by Stump |
| Icons | **lucide-react-native** + SF Symbols on iOS where native menus need them | Consistent with Stump |
| TV | Expo TV support (`react-native-tvos`) | Apple TV + Android TV from the same code |

**One UI, identical everywhere.** The app and the website (including Safari
on a phone) look and behave the same. Every screen, feature and component is
written once; there are **no platform-specific UI components** (no liquid
glass, no SwiftUI menus, no native-only sheets). We accept a slightly less
"iOS" look in exchange for:

- **No lock-in to the app.** If the app can't be released or installed, the
  website on the phone is the full product.
- **No feature gap**, unlike Stump, which has two separate apps (React web +
  React Native) with separate screens.

**What the native app adds** on top of the identical UI:
- **Offline reading** (downloads to real app storage that iOS won't purge).
- Native scrolling, screen transitions and swipe-back (these come from the
  OS for free, without changing the look).
- The native Readium reader for EPUB/PDF (same reader UI, better engine).
- Later: the Apple TV app from the same codebase.

The only app-only screen is **Settings → Offline storage** (see 1.6).
Platform-specific *code* (not UI) is allowed where unavoidable, e.g. file
storage for downloads.

**Reuse from Stump's app (GPL-3.0 — so our `app/` is GPL-3.0 too; the rest of
the Stump repo is MIT):** theme tokens, `components/ui/*`, list/grid
item components, book menu patterns, and the native Readium module
(`apps/expo/modules/readium`). We copy and adapt — we do not keep Stump's API
client, it talks to our new server instead.

### 1.3 Platforms & form factors

**Supported in MVP:** iPhone, iPad and web. **Android** stays in the codebase
(nothing iOS-only without a fallback) but is untested and unsupported until
there is a device to test on. **Apple TV** comes after the MVP; to keep it a
small step, every component is built focus-aware from day one (no hover-only
or gesture-only actions — everything also reachable by focus + select).

| Form factor | Navigation | Layout notes |
|---|---|---|
| **Phone** (portrait first) | Bottom tab bar | 2–3 column grids, sheets for actions, full-screen reader |
| **Tablet** (iPad) | Same tab bar as the phone, portrait and landscape | The phone design made bigger — see below |
| **Desktop web** | Persistent left sidebar | Wider grids, hover states, keyboard shortcuts, table views for admin |
| **Apple TV** | Top tab bar (tvOS standard) | 10-foot UI: large cards, focus-driven, no text-heavy screens |

**iPad is the phone design made bigger, not the desktop made smaller.** It
keeps the phone's touch interactions (bottom sheets, long-press menus, swipe
actions) and navigation, and uses the extra space for: more grid columns and
larger covers, sheets shown as wider centred panels instead of full width,
and two-page spreads in the reader. Equally important as the phone.

**Layout is chosen by input type, not width.** Touch devices (phone, iPad —
in the app *and* in Safari) get the touch layout, scaled to the screen; devices
with a mouse/trackpad as primary pointer (desktop browsers) get the desktop
layout. Width only decides column counts within a layout. (A width-only rule
would wrongly give iPad landscape the desktop layout.) TV is detected by
platform.

**Desktop extras (to be decided case by case).** Core features must exist on
every device. Desktop web *may* later get more advanced versions of some tools
where they don't work well on touch — e.g. a full filter builder or table
views. Each one is decided when we get there.

### 1.4 Navigation structure

Primary tabs (phone, iPad, TV) = sidebar entries (desktop web):

1. **Home** — Continue reading, recently added, "On deck" (next unread in
   series you're reading), pinned smart lists.
2. **Library** — Libraries → series → books. Filter + sort on every list.
3. **Search** — Global search across series, books, authors, tags.
4. **Lists** — Smart lists and reading lists.
5. **Settings** — Account, app preferences, offline storage (app only),
   reading stats, and (for admins) **full server
   administration**: users, libraries, scans, server settings, logs. The
   server never requires a computer to set up or manage — a selling point.
   The first-run setup (create admin, add first library) also works from the
   phone.

Book and series pages push onto the stack from anywhere. The reader is always
full screen (modal) and hides all navigation.

### 1.5 Design tokens & theming

- **Semantic tokens**, same naming scheme as Stump's app (`background`,
  `background-surface`, `edge`, `fill-brand`, `foreground-muted`, …) so
  copied components work unchanged.
- **Light, dark, and follow-system.** Dark mode is a first-class theme, not an
  inversion. Readers get their own themes (white / sepia / dark / black).
- **One accent colour** (brand), user-changeable later — not in MVP.
- **Typography:** system fonts (SF Pro on Apple, Roboto on Android, system
  stack on web). Respect iOS Dynamic Type / Android font scale.
- **Shape:** one corner-radius scale; book covers use a fixed 2:3 aspect ratio
  with a subtle radius.
- **Materials:** the same everywhere — solid surfaces, translucent bars with
  backdrop blur. No platform-specific materials (no iOS liquid glass).

### 1.6 Core screens (MVP)

| Screen | Content | Key interactions |
|---|---|---|
| Server connect / login | Server URL, username + password | Remember multiple servers |
| Home | Rows: continue reading, on deck, recently added, pinned lists | Horizontal scrolling rows; pull to refresh |
| Libraries | Library cards with counts | Tap → series grid |
| Series grid / list | Covers, unread badge, progress | Filter + sort (saved per list), grid/list toggle |
| Series detail | Cover, metadata, books in reading order | "Continue" button, mark all read, download all |
| Book detail | Cover, metadata, progress, tags, download state (app only) | Read, download / remove download (app only), mark read/unread, **mark for deletion** (admin), add to list |
| Search | Results grouped by type | Recent searches |
| Smart list | Books (grouped or flat) using the list's saved sort | Edit filters, grouping and sort — on phone too |
| Settings → Marked for deletion (admin) | All books flagged for deletion | Unmark, open, delete (asks: delete file from disk, or remove from server only) |
| Settings → Offline storage (app only) | Downloaded books, size per book, total used | Delete one, purge all |
| Reading stats | Time read, books/pages finished, per-day activity, per-book history | Period picker (week/month/year/all) |
| Settings | Account, appearance, reader defaults, full server admin | Admin screens use tables on web, lists on phone — same features |
| First-run setup | Create admin account, add first library, start scan | Works from phone or web |
| Reader | Full-screen (detailed in Part 4) | Tap zones, swipe, pinch, settings sheet |

### 1.7 Interaction & native feel

- **Touch targets** ≥ 44 pt. **Haptics** on toggles, long-press, and page-turn
  boundaries.
- **Long-press** any cover → context menu (read, download in app, mark read,
  mark for deletion (admin), add to list). Same menu component on every platform.
- **Bottom sheets** (one shared component with snap points) for filters,
  sort, book actions and reader settings — never full-page forms on phone.
- **Swipe actions** on list rows (mark read; remove download in the app).
- **Pull to refresh** on all server-backed lists.
- **Optimistic updates** for marks, tags and progress — UI changes instantly,
  rolls back with a toast on failure.
- **Back navigation** restores scroll position and cached data instantly.
- **Web:** hover states, right-click = context menu, keyboard shortcuts
  (`/` search, arrows in reader, `esc` close).
- **TV:** native focus engine, focus scale/glow on cards, remote swipe/click to
  turn pages, Menu button = back.

### 1.8 Performance budget

- Library grid of **10,000+ books** scrolls without dropped frames (FlashList,
  fixed item sizes, server-provided thumbnail dimensions).
- **Thumbnails** served in 2 sizes (grid + detail), WebP, with a thumbhash for
  instant placeholders.
- **Cold start to Home** < 1.5 s on a recent iPhone with cached data shown
  first, refreshed in background.
- **Pagination** everywhere (cursor-based), never "load all".
- Reader pre-fetches the next N pages (configurable) and keeps a small decoded
  cache.

### 1.9 Accessibility & language

- VoiceOver / TalkBack labels on every control; covers labelled with title.
- Contrast ≥ WCAG AA in both themes.
- English only for MVP; strings kept in one file so translation can be added
  later.

### 1.10 Visual direction

Start from **Stump's look**: its simplified, stylised UI, semantic tokens and
colour palette (copied from its app's `global.css`). A different visual
identity can come later; because everything uses semantic tokens, a re-theme
is a token change, not a rewrite.

### 1.11 Out of scope for MVP

- Book clubs, Kobo/KOReader sync, OIDC login, metadata fetching from online
  sources, email-to-device, custom accent colours, translations, Apple TV app,
  Android support.
- Reading sessions **are** recorded from day one (needed for progress anyway),
  so stats are in the MVP and richer stats (streaks, charts per series) are an
  easy later addition.

### 1.12 Decisions made

| Question | Decision |
|---|---|
| Admin on phone | Full server administration on every platform |
| Android | Kept compatible, not tested or supported in MVP |
| Apple TV | After MVP; components focus-aware from day one |
| Visual direction | Stump's look and tokens as the starting point |
| Reading stats | In MVP: totals per period, activity per day, per-book history — under Settings only |
| iPad side-by-side (landscape) | Deferred — decided when we build the iPad layouts |
| iPad | The phone design made bigger; same tab bar and touch interactions |
| Layout choice | By input type (touch vs mouse), not width |
| Desktop extras | Core features everywhere; more advanced desktop-only versions decided case by case |
| App vs Safari | Identical UI; the app only adds offline, native feel, native reader, TV later |
| Downloads | Per book, like Stump (button + state on the book); app-only Offline storage page in Settings to delete/purge |
| Mark for deletion | Internal flag on the book (not a visible tag). Only admins can mark/unmark. Hidden for **everyone** everywhere (library, search, Home, smart lists, OPDS); already-downloaded copies stay readable until removed. Managed in Settings → Marked for deletion; deleting **asks each time**: delete the file from disk, or remove from the server only (remembered, so a rescan doesn't add it back) |
| Tabs | Five: Home, Library, Search, Lists, Settings |


---

## Part 2 — Server architecture & data model

### 2.1 Goals

1. **Simple to run:** one server container + one Postgres container.
2. **Fast on large libraries** stored on network mounts (NAS via SMB/NFS).
3. **Easy to maintain:** plain ASP.NET Core, few abstractions, no interfaces
   unless there is a real need (per the house style).
4. **The API is the product:** every feature in the app is a documented REST
   endpoint, so the web, the app and later Apple TV share it.

### 2.2 Project structure

Fits into the existing C# base project (to be reviewed when its code is
here — anything below that conflicts with it gets adapted to the base).

- `Program.cs` → uses `Startup.cs`, which configures services and the pipeline.
- Folders:
  - `Controllers/` — thin REST controllers, one per area (Libraries, Series,
    Books, Reader, Lists, Users, Admin, Stats, Jobs).
  - `Services/` — the actual logic (scanning, reading progress, search, …).
  - `Models/ModelsDal/` — EF Core entities (database tables).
  - `Models/ModelsDto/` — request/response shapes; entities are never
    returned directly.
  - `Data/` — `DbContext`, EF configurations, migrations.
  - `Media/` — file readers (CBZ, CBR, EPUB, PDF, image folder) — Part 3.
  - `Jobs/` — background work (scans, thumbnails) — see 2.6.
- `launchSettings.json` for local runs.

### 2.3 API

- **REST + OpenAPI** (built-in ASP.NET Core OpenAPI document).
- **App client is generated** from the OpenAPI document, including TanStack
  Query hooks (e.g. with Orval), so the app never hand-writes API calls and a
  server change shows up as a type error in the app.
- Versioned under `/api/v1`.
- **Paging:** cursor-based (`?after=<cursor>&limit=50`) on every list; never
  "return all".
- **Errors:** standard ProblemDetails responses.
- **Images** (thumbnails, pages) are plain GET URLs with long-lived cache
  headers + ETag, so the app's image cache and the browser cache just work.
- **Job progress** (scans, thumbnails): the app **polls** a job-status
  endpoint every ~2 s while a job runs, and not at all otherwise. No SignalR /
  WebSockets (no extra client library, no reconnect handling, no proxy
  changes). Can be added later if a feature truly needs live push.
- Auth is Part 5; every endpoint assumes an authenticated user except login
  and first-run setup.

### 2.4 Database

- **Postgres** via **EF Core (Npgsql)**, schema managed by EF migrations.
- **IDs:** `Guid` (version 7 — time-ordered, so indexes stay efficient).
- **Times:** `timestamptz`, always UTC.
- **Flexible data** (smart-list filters, reader locators) stored as `jsonb`.
- **Search:** Postgres trigram index (`pg_trgm`) on titles/names for fast
  "contains" search without an extra search engine.

### 2.5 Tables

Main columns only; details are refined in the part that owns each area.

**Library content**

| Table | Key columns | Notes |
|---|---|---|
| `Library` | Id, Name, Path, Source (Files/ImageFolders — fixed after creation), Type (Comic/Manga/Book/Mixed), ScanSchedule (Off/EveryHours/Daily/Weekly), ScanInterval, ScanTimeOfDay, IsWritable, CreatedAt, LastScannedAt | One root folder per library; own scan schedule; IsWritable checked on add + each scan (Part 9.3) |
| `Series` | Id, LibraryId, Name, SortName, Path, Summary, CreatedAt, UpdatedAt | Hidden when all its books are flagged for deletion |
| `Book` | Id, LibraryId, SeriesId, Path (unique), Kind (Cbz/Cbr/Epub/Pdf/ImageFolder), SizeBytes, PageCount, FileModifiedAt, Status (Ready/Missing/Error), CreatedAt (= date added), UpdatedAt | `ImageFolder` = a folder of images treated as one book (Part 3) |
| `Book` (deletion) | MarkedForDeletionAt, MarkedForDeletionByUserId | Null = visible. See 2.7 |
| `Book` (thumbnail) | ThumbnailGeneratedAt, HasThumbnail, ThumbWidth, ThumbHeight, Thumbhash | Files live at a fixed path per book id; ThumbnailGeneratedAt (null = needs one) is also the cache version in the image URL/ETag. Dimensions + thumbhash let the app lay out grids before images load |
| `BookMetadata` | BookId (1:1), Title, SortTitle, Number, Volume, Summary, Year, Month, Day, Publisher, Imprint, Writers[], Pencillers[], Inkers[], Colorists[], Letterers[], CoverArtists[], Editors[], Characters[], Teams[], Genres[], Language, AgeRating, Isbn | From ComicInfo.xml / EPUB OPF (Part 3) |
| `RemovedBook` | LibraryId, Path, RemovedAt, RemovedByUserId | "Remove from server only" — scanner skips these paths |

**Reading**

| Table | Key columns | Notes |
|---|---|---|
| `ReadingSession` | Id, UserId, BookId (null once the book is deleted), BookTitle, Status (Reading/Finished), Page (image books), Locator (jsonb Readium locator — added with the EPUB reader), Percentage, StartedAt, LastReadAt, FinishedAt, ElapsedSeconds, ReadthroughNumber, DeviceId | One per read-through; drives "continue reading" and finished state |
| `ReadingActivityDay` | UserId, BookId, Date, Seconds, PagesRead | Updated with each progress save; makes per-day stats cheap |

**Collections** (behaviour in Part 6)

| Table | Key columns |
|---|---|
| `Tag`, `BookTag`, `SeriesTag` | Tag: Id, Name (unique) |
| `SmartList` | Id, Name, Description, OwnerUserId, Filters (jsonb), Grouping, SortBy, SortDescending — private to the owner |
| `SmartListPin` | UserId, SmartListId, Position (pinned to Home) |
| `ReadingList`, `ReadingListItem` | List: Id, Name, OwnerUserId — private; Item: ListId, BookId, Position |
| `Favorite` | UserId, BookId or SeriesId, CreatedAt |
| `WantToRead` | UserId, BookId or SeriesId, CreatedAt |

**System**

| Table | Key columns |
|---|---|
| `User` | Id, Username, PasswordHash, IsAdmin, CreatedAt — the rest in Part 5 |
| `Job` | Id, Type (Scan/Thumbnails/…), LibraryId, Status, Progress, Message, StartedAt, FinishedAt |
| `ServerSetting` | Key, Value — server-wide settings editable from the app |

### 2.6 Background jobs

- **Hangfire with Postgres storage** (`Hangfire.PostgreSql`, its own
  `hangfire` schema in the same database), running inside the server. Jobs
  survive restarts; per-library scan schedules are Hangfire recurring jobs;
  thumbnails run on a low-priority queue. No external queue or scheduler
  service. The Hangfire dashboard is a debug tool only — the app has its own
  jobs screen.
- One scan per library at a time; jobs stored in our own `Job` table so the
  app can show history, progress and the scan summary (the app polls for
  progress).
- **Scans run on a per-library schedule + on demand.** The admin sets each
  library's schedule in Settings → Libraries: off, every X hours, daily at a
  set time, or weekly. Default: **daily at 03:00**. A "Scan now" button is
  always available. File-system
  watching is **not** relied on: change notifications don't work reliably on
  network mounts (SMB/NFS), which is where the libraries live.
- Thumbnails are generated in a separate low-priority job after a scan, so new
  books appear immediately and covers fill in shortly after.

### 2.7 The deletion flag in the data layer

- An **EF Core global query filter** on `Book` (`MarkedForDeletionAt == null`)
  hides flagged books from **every** query by default — library, search,
  Home, smart lists, OPDS — without each feature having to remember it.
- Only the admin "Marked for deletion" screen and the delete/unmark endpoints
  bypass the filter.
- **Delete** (asks each time):
  - *Delete file* → removes the file/folder from disk, then the `Book` row.
    Only offered when the library folder is writable (Part 9.3).
  - *Remove from server only* → deletes the `Book` row and adds a
    `RemovedBook` entry, so the next scan doesn't add it back.
- **Reading history is kept** when a book is deleted (sessions/activity keep
  the book's title and are shown as "deleted book" in stats). It costs
  roughly 100–200 KB per user per year, so there is no reason to drop it.
- **A series is hidden** when all its books are flagged for deletion.

### 2.8 Performance rules

- **Read endpoints project straight to DTOs** (`Select(...)`) with
  `AsNoTracking` — no loading full entities to throw most of it away.
- **Indexes** on: `Book(SeriesId, sort order)`, `Book(LibraryId)`,
  `Book(Path)` unique, `Book(CreatedAt)`, `ReadingSession(UserId, BookId)`,
  `ReadingSession(UserId, LastReadAt)`, trigram on names/titles.
- **Keyset paging** (cursor) instead of `OFFSET`, so page 200 is as fast as
  page 1.
- **Thumbnails** stored on disk (in the config volume), served as static files
  with cache headers; never generated on request.
- **Pages** streamed directly from the archive/folder; the reader pre-fetches.
- **Scans avoid re-reading unchanged files:** compare size + modified time
  first, only open files that changed (important on a NAS).

### 2.9 Decisions made

| Question | Decision |
|---|---|
| Database | Postgres (EF Core) |
| API | REST + OpenAPI, generated app client |
| Base project fit | Reviewed in a follow-up once its code is here |
| Reading history after delete | Kept, shown as "deleted book" |
| Scan schedule | Per library, set by admin; default daily 03:00; manual scan always available |
| Live updates | Polling while a job runs; no SignalR |
| Series of deleted books | Hidden when all its books are flagged |

---

## Part 3 — Library scanning & file formats

### 3.1 Goals

1. **Lean and predictable scanner** — simple rules, no guessing.
2. **Fast on a NAS** — only open files that changed.
3. **Never lose reading data** because of a scan.
4. **One bad file never stops a scan.**

### 3.2 Library source (chosen when the library is created)

Each library has a **Source**, picked by the admin when adding the library and
**fixed afterwards** (changing it would mean rebuilding every book; to change
it, create a new library). Each source has its own small scanner.

| Source | Books are | Series are |
|---|---|---|
| **Files** | CBZ/ZIP, CBR/RAR, EPUB, PDF files | Any folder (at any depth) that **directly** contains book files. Book files lying directly in the library root make the root a series. (Stump's "series-based" rule.) |
| **Image folders** | A folder that **directly** contains images (JPG/JPEG, PNG, WebP, GIF) | The folder above the book folder. Expected layout: `root / series / issue / images`. |

Image-folder rules:
- Images lying **directly in a series folder** (no issue folder) are
  **skipped**.
- Folders that don't match the layout are skipped and counted in the scan
  summary.
- Image folders replace the FUSE CBZ bridge used with Stump.

The library's **Type** (Comic/Manga/Book/Mixed, Part 2) is separate and only
sets reader defaults (e.g. right-to-left for manga).

Not in MVP (Stump has them, can be added later): collection-based series,
a one-shots folder, series built from metadata instead of folders, per-library
ignore patterns.

### 3.3 What gets ignored

- Hidden files and folders (starting with `.`), `.DS_Store`, `Thumbs.db`,
  `desktop.ini`, `__MACOSX`, and NAS housekeeping folders (`@eaDir`, `#recycle`).
- Any file that isn't a supported book file (Files source) or image (Image
  folders source) — e.g. `.txt`, `.docx`, `.nfo`, videos.

### 3.4 Pages

- **Natural sort order** by file name (`2.jpg` before `10.jpg`), for image
  folders and for images inside CBZ/CBR.
- Non-image entries inside archives are ignored (except `ComicInfo.xml`).
- Page count is stored on the book; per-page sizes are handled by the reader
  (Part 4).

### 3.5 Metadata

| Source | Read from | Fallback |
|---|---|---|
| CBZ/CBR | `ComicInfo.xml` inside the archive | File name (e.g. "Issue 01" → number 1) |
| EPUB | OPF package metadata (title, author, publisher, language, ISBN, cover) | File name |
| PDF | PDF document info (title, author) | File name |
| Image folder | — | Folder name (number parsed the same way) |

Metadata is only read when a book is added or its file changed.

### 3.6 Change detection — the Stump way

Matching is **by path only**:

| Situation on disk | Result |
|---|---|
| New path | New book |
| Same path, size or modified time changed | Book re-read (metadata, page count, thumbnail) |
| Same path, unchanged | Not opened at all |
| Path gone | Book marked **Missing** — kept with all its reading progress, tags and list entries |
| Missing book's path is back | Book **restored** (status back to Ready) |
| File moved or renamed | Treated as above: old book Missing, new book at the new path |

A library root that is unreachable (e.g. NAS offline) **aborts the scan**
instead of marking every book missing. So does a root that is **empty while
the library has books** — that is what an unmounted share looks like.

**Improvement over Stump — Settings → Libraries → Missing books** (admin):
lists missing books per library with **Remove** per book and **Remove all**.
Removing deletes the book row; its reading history is kept as "deleted book"
in stats (same rule as the deletion flag, Part 2).

### 3.7 Broken files

- A file that can't be read (corrupt archive, broken EPUB, unreadable PDF,
  or an archive with no images) is stored with status **Error** and the error
  message.
- The scan continues; the scan summary shows the count.
- Admins see them in **Settings → Libraries → Problems**, with the error per
  file and a "rescan this file" action.
- Books with status Error are hidden from normal views (like Missing).

### 3.8 Thumbnails

- Taken from the **first page** (comics, image folders), the **EPUB cover**
  (first image if none declared), or the **first PDF page**.
- Two sizes (grid + detail), **WebP**, plus a **thumbhash** placeholder and
  the image dimensions (Part 2).
- Generated in a low-priority job **after** the scan, so new books appear
  immediately and covers fill in shortly after.
- Regenerated only when the book's file changed.

### 3.9 Scan summary

Every scan stores a summary in its `Job` row, shown in the app: books added,
updated, missing, restored, errors, skipped folders, duration.

---

## Part 4 — Readers

### 4.1 Goals

1. **Reading must feel great** on phone and iPad — this is the core of the
   product (and where Stump beats Kavita for e-books).
2. **Same reader on app and web:** one implementation, identical behaviour.
3. **Never lose your place,** across devices.

### 4.2 Reader shell (shared by all readers)

- Full screen; status bar and navigation hidden.
- Tap the middle to show/hide: **top bar** (back, title, bookmark, settings)
  and **bottom bar** (position slider, page/percentage, chapter for EPUB).
- **Settings** open in a bottom sheet.
- Screen kept awake while reading (app).
- Keyboard on web: arrows / space to turn, `esc` to close.

### 4.3 Image reader — CBZ, CBR, image folders (and PDF, see 4.5)

| Setting | Options |
|---|---|
| Mode | **Paged**, **vertical scroll** (webtoon), **horizontal scroll** |
| Direction | Left-to-right / right-to-left (default from library type: manga = RTL) |
| Fit | Height, width, auto, original |
| Spreads | Two-page spreads on iPad landscape and desktop; a wide page counts as a spread on its own |

- **Zoom:** pinch and double-tap.
- **Navigation:** tap zones (left/right turn pages, middle = menu; flipped for
  RTL), swipe, page slider with thumbnail preview.
- **Preloading:** next pages (default 3) fetched ahead.
- **No layout jumps:** the server returns every page's width/height with the
  page list, so pages are laid out before images load. Sizes are read from
  image headers when a book is first opened and stored on the book.
- **Panel mode (reserved, first feature after MVP):** the image reader has a
  slot for a "panel by panel" mode, and the data model has a place for panel
  rectangles per page (see 4.9). Nothing is built for it in the MVP.

### 4.4 E-book reader — EPUB

- **One engine everywhere: Readium's TypeScript toolkit** (`@readium/navigator`,
  as used by Stump's web reader). In the app it runs inside an embedded web
  view; on the web it runs directly. Same behaviour on app and Safari.
- The server builds a **Readium publication manifest** per EPUB and serves the
  book's resources (chapters, images, CSS) straight from the EPUB file.
- **Settings:** font size, font family, line spacing, margins, theme
  (white / sepia / dark / black), paged or scrolled.
- **Table of contents** sheet; bottom bar shows chapter and overall progress.

### 4.5 PDF

- The server **renders PDF pages to WebP images** (PDFium) and they are shown
  in the **image reader** — same reader, same behaviour everywhere.
- Rendered pages are cached on disk; DPI is a server setting.
- **Offline PDF reading is not in the MVP.**

### 4.6 Progress

- Position saved on every page turn / position change (debounced ~2 s) and
  when the reader closes.
- **Position format:** page number (image reader, PDF) or a Readium locator
  (EPUB) — stored in the reading session (Part 2).
- **Finished** when the last page is reached (image/PDF) or ≥ 99 % (EPUB).
- **Reading on two devices:** when a book is opened and the server has a newer
  position from another device, the app **asks**: "Continue from page 42 (read
  on iPad)?" — Yes jumps there, No keeps the local position.
- **Reading time for stats** counts only while the reader is open, in the
  foreground, and the user interacted within the last 5 minutes.
- Offline progress is queued and synced later (Part 7).

### 4.7 Reader settings

- Saved **per user, per library**. A new library starts from defaults based on
  its type (e.g. Manga → RTL paged; Book → EPUB defaults).
- Changing settings in the reader updates **that library's** defaults for the
  user — no per-book or per-series settings.
- New table: `ReaderPreference` (UserId, LibraryId, Settings jsonb).

### 4.8 Bookmarks (MVP)

- Bookmark button in the top bar; works for page-based books (page) and EPUB
  (Readium locator).
- Bookmarks sheet in the reader: list, jump to, delete, optional label.
- New table: `Bookmark` (Id, UserId, BookId, Locator jsonb, Label, CreatedAt).

### 4.9 After MVP

1. **Panel mode** (first feature after MVP): the server detects panels per
   page (gutter detection, the approach of the open-source Kumiko tool, built
   in C# with OpenCvSharp) as a low-priority job or on first use, stores the
   panel rectangles in reading order (LTR/RTL from library type), and the
   image reader zooms panel by panel, falling back to the full page where
   detection fails. Expect good results on standard comics with clear
   gutters; weaker on borderless or irregular layouts.
2. **Highlights and notes** for EPUB.

---

## Part 5 — Users, auth & permissions

The C# base project already has much of this. This part lists the
**requirements**; how they are built follows the base project's existing auth
once its code has been reviewed.

### 5.1 First-run setup

- A fresh server with no users shows a setup screen: the first person creates
  the **admin** account, then adds the first library.
- Works from the phone or the web.

### 5.2 Login & devices

- Username + password.
- Users stay logged in (long-lived sessions that refresh themselves).
- **Settings → Devices:** every logged-in device (name, platform, last seen);
  each can be logged out.

### 5.3 PIN login (MVP)

- After a normal password login on a device, the user can set a **4–6 digit
  PIN for that device**.
- On launch, the app shows **"Who's reading?"**: everyone who has set a PIN on
  this device (name + avatar). Tap a user, enter the PIN.
- **Device-bound:** a PIN only works on the device it was set on; on a new
  device the password is required.
- **5 wrong attempts** → the PIN is disabled for that device and the password
  is required.
- Logging a device out (5.2) also removes its PIN.
- Most useful on shared iPads and (later) Apple TV; also available on the web.

### 5.4 Roles & permissions

| Role / toggle | Can |
|---|---|
| **Admin** | Everything: users, libraries, scans, server settings, mark/delete books, missing books, problems |
| **User** | Browse, read, own progress, own smart lists / reading lists / bookmarks |
| Toggle: **Can download** | Download books for offline reading (app) |
| Toggle: **Can edit metadata & tags** | Edit book/series metadata and tags |

- There must always be at least one admin (the last admin can't be deleted or
  demoted).

### 5.5 Library access

- The admin can **hide libraries per user**.
- Hidden libraries are hidden everywhere for that user — library list,
  search, Home, smart lists, OPDS — using the same global-filter approach as
  the deletion flag (Part 2).

### 5.6 Age restrictions

- **Rating sources (MVP):** the rating inside the file (ComicInfo `AgeRating`,
  EPUB metadata), and an **admin override per series** that wins over the
  file. Online lookup comes later (5.9).
- The admin can set an **age limit per user**; books rated above it are hidden
  everywhere for that user (same global filter).
- Next to the age limit: **"Also hide books without a rating"** — unticked by
  default (unrated books shown). Tick it for young children.

### 5.7 Account management

- Only the admin creates users — no invite links, no self-registration.
- The admin can edit, delete and reset passwords for users.
- Users can change their own password.
- **Avatars:** users can upload a profile picture (from photos/files in the
  app or web). It is cropped square, resized to 256 px WebP and stored on
  disk; users without one get an initials avatar. Shown in "Who's
  reading?", the devices list and user admin.
- No email in the MVP, so no "forgot password" emails.

### 5.8 External readers (OPDS)

- Users create **app passwords** in Settings (name, e.g. "Panels on iPhone").
  An OPDS reader logs in with the username + an app password.
- Each app password can be revoked on its own; the main password is never
  stored in third-party apps.

### 5.9 Planned after MVP

- **Apple TV code sign-in** (with the TV app): the TV shows a short code + QR;
  the user approves it on a phone where they're logged in. After that the TV
  uses the PIN "Who's reading?" screen.
- **Online metadata lookup** (e.g. Comic Vine), with a **per-library switch to
  turn it off**. Can also fill in missing age ratings.

### 5.10 Data model additions

| Table / column | Purpose |
|---|---|
| `User`: CanDownload, CanEditMetadata, AgeLimit, HideUnrated, AvatarPath, OpdsPageProgress | Toggles, age restriction, avatar, OPDS progress setting (Part 8) |
| `UserHiddenLibrary` (UserId, LibraryId) | Libraries hidden per user |
| `Device` (Id, UserId, Name, Platform, LastSeenAt, PinHash, FailedPinAttempts) | Logged-in devices and device PINs |
| `AppPassword` (Id, UserId, Name, Hash, CreatedAt, LastUsedAt) | OPDS app passwords |
| `Series`: AgeRatingOverride | Admin's manual rating |
| `Library`: OnlineMetadataEnabled | Per-library switch (used after MVP) |

---

## Part 6 — Collections

All lists are **private** to the user who made them — no public or shared
lists.

### 6.1 Tags

- On **books and series**.
- Users with **Can edit metadata & tags** add/remove tags from the book/series
  page, the long-press menu, and select mode (6.6).
- **Settings → Tags** (admin): rename, merge and delete tags.

### 6.2 Favorites

- A **heart** on books and series (book page, series page, long-press menu,
  select mode).
- A built-in **Favorites** list.

### 6.3 Want to read

- A **"Want to read"** button on books and series (same places as favorites).
- A built-in **Want to read** list. Replaces the tag-based "Wanna read" smart
  list used in Stump.

### 6.4 Smart lists

Saved filters, like Stump's (including the reading-status fix and the sort
order added to the Stump fork).

**Filter fields** — Stump's set minus technical fields, plus favorites/want to
read:

| Source | Fields |
|---|---|
| Book | Name, size, file type, date added, date updated, status, page count, tags, reading status, **favorite**, **want to read** |
| Book metadata | Title, summary, genres, writers, pencillers, inkers, colorists, letterers, cover artists, editors, publisher, imprint, characters, teams, age rating, year, month, day |
| Series | Name, tags, favorite, want to read |
| Library | Name |

**Operators:** text — is, is not, contains, doesn't contain; lists — any of,
none of; numbers/dates — =, ≠, >, ≥, <, ≤, range; yes/no fields — is / is not.

**Combining:** rules in groups joined by AND / OR / NOT; groups joined by
AND / OR (Stump's model). The same rule builder on every device — in a bottom
sheet on the phone.

**Grouping:** none, by series, by library (groups ordered by name).

**Sort:** name, date added, release date, series + number, page count;
ascending or descending — applied by the server, so every client gets it.

**Pin to Home:** pinned smart lists appear as rows on Home, in the user's
chosen order.

### 6.5 Reading lists

- Hand-made, **ordered lists of books** (books only, not whole series).
- Add from the book menu or with select mode; drag to reorder; remove.
- **"Continue"** opens the first unfinished book in list order.

### 6.6 Select mode

- Every book grid/list has a **Select** button. Tap books to select them, or
  "select all".
- Actions on the selection: add to reading list, mark read / unread,
  favorite, want to read, add/remove tags (with permission), and (admins)
  mark for deletion.

### 6.7 Where they live

- **Lists tab:** Favorites and Want to read at the top, then smart lists, then
  reading lists.
- **Home:** a "Want to read" row next to Continue reading, plus pinned smart
  lists.

---

## Part 7 — Offline & sync (app only)

Offline is the main reason to use the app instead of the website.

### 7.1 Downloading

- From the book page, the long-press menu, or select mode. Requires the
  **Can download** permission.
- **Image books** (CBZ, CBR, image folders): the server sends every format the
  same way — one package of pages — and the app stores the pages unpacked, so
  the reader opens them as local images. (The FUSE bridge's trick, built in.)
- **EPUB:** downloaded and unpacked so the Readium reader opens it offline.
- **PDF:** not available offline in the MVP.
- Stored with each download: cover, metadata and page sizes, so the book page
  looks normal offline.
- Downloads continue in the background and resume after a lost connection.
- **Bulk downloads (MVP):**
  - **Download series** — all books in a series.
  - **Download next X unread** — in a series; X set in settings (default 3).

### 7.2 Offline mode

When there is no connection to the server:

- A **banner** at the top: "You're offline — showing downloaded books only".
- The app keeps its normal layout but shows **only what's on the device**:
  Home (continue reading from downloads), Library (downloads grouped by
  series), Lists (only their downloaded books).
- Features that need the server (search, admin, editing lists) are hidden or
  greyed out.
- When the connection returns, the banner disappears and everything comes
  back automatically.

### 7.3 Syncing changes

- Changes made offline — progress, bookmarks, reading time, favorites, want
  to read — are saved on the device and **queued**.
- Back online, the queue is sent to the server **in order**.
- If another device has read further in the meantime, the "Continue from
  page X (read on …)?" question from Part 4 applies.

### 7.4 Server-side changes

- A downloaded book that is deleted or flagged on the server **stays readable
  locally** until the user removes it.
- If the book's file changed on the server (size/date), the book page shows
  **"Update available"** to re-download it.

### 7.5 Settings → Offline storage

- Downloaded books with size per book and total used; delete one; purge all.
- **Download on Wi-Fi only** (switch).
- **Storage limit:** when reached, the oldest **finished** downloads are
  removed first.
- **Remove downloads automatically when finished** (switch, off by default).
- **"Next X unread"** count for bulk downloads.

### 7.6 After MVP

- Auto-download "Want to read".
- Offline PDF.

---

## Part 8 — OPDS & external readers

OPDS lets external reader apps browse and download from the server. Its main
purpose here: **e-readers** (KOReader on Kobo/PocketBook etc.) where our app
can't run. A basic version is in the MVP.

### 8.1 Version

- **OPDS 1.2 with Page Streaming (PSE)** — supported by nearly every reader;
  PSE lets readers fetch single pages instead of the whole file.
- **OPDS 2.0** after MVP.

### 8.2 Login

- **Username + app password** (Part 5.8), via HTTP Basic auth.

### 8.3 Catalogue

- Libraries → series → books.
- Recently added, Continue reading, Want to read, Favorites.
- The user's smart lists and reading lists.
- Search.
- All existing rules apply: deleted/flagged books, hidden libraries and age
  limits are filtered out; downloading requires **Can download**.

### 8.4 Formats

- **EPUB, PDF, CBZ:** sent as-is.
- **CBR and image folders:** packaged as **CBZ on the fly** (no copy stored),
  so readers that only understand CBZ can read them.
- **Page streaming:** available for every image-based book.

### 8.5 Progress

- The PSE feed tells the reader the user's last-read page, so it opens there.
- **"Count OPDS page views as progress"** — a **per-user setting, off by
  default**. When on, fetching page N through page streaming updates the
  user's progress (so reading in Panels/KOReader moves progress in our app
  too). Off by default because simply browsing pages would also move it.

### 8.6 Setup help (on the app password screen)

When a user creates an app password (Settings → App passwords), the screen
shows everything needed to set up a reader:

- The **OPDS address** (e.g. `https://<server>/opds/v1.2/catalog`) with a copy
  button.
- The **username**.
- The **new password — shown once** — with a copy button.
- A **QR code** of the address, for readers that can scan it.
- Short steps: *"In your reader: Add catalogue → OPDS → paste the address →
  log in with your username and this password."*

---

## Part 9 — Deployment & app builds

Much of this follows the C# base project's existing setup; this part lists the
requirements, to be matched to the base project when its code is reviewed.

### 9.1 Server containers

- **Two containers** in one compose file: the **server** and **Postgres**, on
  the existing `proxy` network behind nginx.
- The server image is built from the repo (as with the Stump fork today).
- The **website is served by the server itself** — no separate web container.
- **Database migrations run automatically** on startup.
- **Updating:** rebuild and restart.

### 9.2 Volumes

| Volume | Contents |
|---|---|
| Config | Thumbnails, rendered PDF pages, avatars, logs, backups |
| Postgres data | The database |
| Media | Library folders (writable or read-only — see 9.3) |

### 9.3 Media write access — checked, not assumed

- The server **checks whether each library's folder is writable** (when the
  library is added and on every scan) and stores the result on the library.
- **"Delete file from disk"** is only offered when the folder is writable;
  otherwise the delete dialog only offers **"Remove from server"**, with a
  short note why.
- Media can therefore be mounted read-only (safest) or writable — the
  interface adapts.

### 9.4 Backups

- A **nightly Postgres dump** into the config volume, **keeping the last 7**.
- Backing up the config volume (thumbnails etc. can be regenerated; the dumps
  can't) is left to the host's normal backup.

### 9.5 App builds

- **iPhone / iPad:** built on the Mac with Xcode, or with Expo's cloud build
  service.
- **No Apple developer account yet:** during development the app is installed
  from Xcode with a free Apple ID (expires after 7 days, re-install from
  Xcode). The **paid account ($99/year)** is needed for TestFlight and
  non-expiring installs — buy it when the app is ready for daily use. The
  website works on the phone regardless (Part 1).
- **Android:** an APK can be built in Docker; untested (Part 1).

### 9.6 Not included

- **No import from Stump** — everyone starts fresh.
